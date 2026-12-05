// 스피커 음성 보고: 켠 세션의 답변 중 줄머리 「[보고]」 줄(또는 고른 범위)을 이 PC 스피커로 바로 읽는다. 모델 호출 없음
/*
 * 쓰는 곳: hooks/voice-report.js (켜고 끄기 · 답변 규칙 · 읽기) · bin/notify.js (kedovi voice …)
 * 세션 상태 = <stateDir>/voice/<session_id> (있으면 켜짐, 기본 꺼짐). 「모두 끄기」 는 파일을 모두 지운다
 * 설정 = .agents/local.json notify.speaker { scope, name, rate, prefix, tail } (이 PC). tail = 글 끝 무음 ms (기본 700, 0 = 끔): 블루투스 출력이 마지막 음절을 자르지 않게. 목소리 기본은 텔레그램 음성과 같은 notify.voice.name(Yuna)
 * 재생: macOS say -v <목소리> [-r <속도>] (끝 무음 [[slnc ms]]) · 그 밖은 espeak-ng -v ko -m 이 있을 때만 (끝 무음 SSML <break>). 파일을 만들지 않고 바로 읽는다
 * 겹침 막기: 이 PC 에서 한 번에 하나 (잠금 폴더, 다른 세션이 읽는 중이면 기다림). 훅이 기다리지 않게 떼어 낸 프로세스가 읽는다
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCOPES = ['report', 'done', 'decisions', 'all'];
const SCOPE_LABEL = { report: '[보고] 줄만', done: '[보고] 줄 + 끝남 보고', decisions: '[보고] 줄 + 결정 질문', all: '[보고] 줄 + 끝남 보고 + 결정 질문' };
const TAG = '[보고]';
const MAX_LINES = 3;
const MAX_CHARS = 400;
const LOCK_STALE_MS = 75000; // 잠금이 이보다 오래되면 앞 재생이 멈춘 것으로 보고 치운다 (재생 상한 60초 + 여유)
const TAIL_MS = 700; // 끝 무음 기본: 블루투스 스피커 · 이어폰이 소리 끝을 자르는 만큼
const TAIL_MAX = 3000;
/** 재생 상한: 글 길이 + 끝 무음 (소리 장치가 멈춰도 다른 세션이 오래 기다리지 않게) */
const playLimit = (text, tail = 0) => Math.min(60000, 8000 + String(text || '').length * 150) + (tail || 0);
/** 끝 무음을 붙인 재생 인자 → [명령, 인자들] */
function playArgs(tool, { text, name, rate, tail = 0 }) {
  if (tool === 'say') return ['say', ['-v', name, ...(rate ? ['-r', String(rate)] : []), tail ? `${text} [[slnc ${tail}]]` : text]];
  if (!tail) return ['espeak-ng', ['-v', 'ko', ...(rate ? ['-s', String(rate)] : []), text]];
  const esc = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return ['espeak-ng', ['-v', 'ko', '-m', ...(rate ? ['-s', String(rate)] : []), `<speak>${esc}<break time="${tail}ms"/></speak>`]];
}

const safe = (id) => String(id || '').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 128);

function stateDirOf(root) {
  try { return require('./workspace').stateDir(root); } catch { return path.join(root, '.agents', 'state'); }
}
const dirOf = (root) => path.join(stateDirOf(root), 'voice');
const fileOf = (root, sid) => path.join(dirOf(root), safe(sid));

/** 이 세션이 켜져 있나 (파일 하나 확인만: 꺼진 세션은 바로 끝난다) */
const isOn = (root, sid) => !!sid && fs.existsSync(fileOf(root, sid));

function setOn(root, sid, on) {
  if (!sid) return false;
  const f = fileOf(root, sid);
  if (on) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `${new Date().toISOString()}\n`); } else fs.rmSync(f, { force: true });
  return true;
}

/** 모든 세션 끄기 → 끈 수 */
function offAll(root) {
  let n = 0;
  try { for (const f of fs.readdirSync(dirOf(root))) { if (f.startsWith('.')) continue; fs.rmSync(path.join(dirOf(root), f), { force: true }); n++; } } catch { /* 없음 */ }
  return n;
}

/** 켜진 세션 수 */
function onCount(root) {
  try { return fs.readdirSync(dirOf(root)).filter((f) => !f.startsWith('.')).length; } catch { return 0; }
}

/** 이 PC 설정 { scope, name, rate, prefix, tail } */
function settingsOf(root) {
  let n = {};
  try { n = JSON.parse(fs.readFileSync(path.join(root, '.agents', 'local.json'), 'utf8')).notify || {}; } catch { /* 없음 */ }
  const s = n.speaker || {};
  const rate = Number(s.rate);
  const tail = s.tail === undefined || s.tail === null ? TAIL_MS : Number(s.tail);
  return {
    scope: SCOPES.includes(s.scope) ? s.scope : 'report',
    name: s.name || (n.voice || {}).name || 'Yuna',
    rate: Number.isFinite(rate) && rate >= 80 && rate <= 400 ? rate : null,
    prefix: s.prefix === true,
    tail: Number.isFinite(tail) && tail >= 0 ? Math.min(TAIL_MAX, Math.round(tail)) : TAIL_MS,
  };
}

/** 답변에서 줄머리 [보고] 줄만 → [글] (코드 블록 안은 뺀다, 3줄 · 400자까지) */
function extractReport(text, { maxLines = MAX_LINES, maxChars = MAX_CHARS } = {}) {
  const out = [];
  let fence = false;
  for (const raw of String(text || '').split('\n')) {
    if (/^\s*(```|~~~)/.test(raw)) { fence = !fence; continue; }
    if (fence) continue;
    const m = raw.match(/^\s*(?:[-*+>]\s+|\d+[.)]\s+)?(?:\*\*)?\[보고\](?:\*\*)?\s*[:：]?\s*(.+)$/);
    if (m && m[1].trim()) out.push(m[1].trim());
  }
  let more = out.length > maxLines;
  const picked = out.slice(0, maxLines);
  let joined = picked.join('\n');
  if (joined.length > maxChars) { joined = joined.slice(0, maxChars); more = true; }
  return { lines: joined ? joined.split('\n') : [], more };
}

/** 답변 · 범위 → 읽을 문장 (없으면 '') */
function speechFor(text, scope, { prefix = '' } = {}) {
  const N = require('./notify');
  const { lines, more } = extractReport(text);
  const parts = lines.map((l) => N.speakable(l, MAX_CHARS)).filter((s) => s.length > 1).map((s) => (/[.?!]$/.test(s) ? s : `${s}.`));
  if (!parts.length && (scope === 'done' || scope === 'all')) {
    const d = N.doneSpeech(text);
    if (d) parts.push(d);
  }
  if (!parts.length) return '';
  return `${prefix ? `${prefix}. ` : ''}${parts.join(' ')}${more ? ' 이하 생략.' : ''}`;
}

/** 결정 질문 도구 입력 → 첫 질문 한 줄 */
function questionSpeech(toolInput, { prefix = '' } = {}) {
  const q = ((toolInput && toolInput.questions) || [])[0];
  if (!q || !q.question) return '';
  const s = require('./notify').speakable(q.question, 200);
  return s ? `${prefix ? `${prefix}. ` : ''}결정 질문. ${s}` : '';
}

/** 읽을 도구: macOS say · 그 밖 espeak-ng. 없으면 null */
function player() {
  if (process.platform === 'darwin') return 'say';
  try { require('child_process').execFileSync('espeak-ng', ['--version'], { stdio: 'ignore', timeout: 3000 }); return 'espeak-ng'; } catch { return null; }
}

/** 지금 읽기 (기다리지 않음): 떼어 낸 프로세스가 잠금을 잡고 읽는다. 반환 { ok, error } */
function speakNow(text, { name = 'Yuna', rate = null, root = null, tail } = {}) {
  if (!text) return { ok: false, error: '읽을 글이 없습니다' };
  if (tail === undefined) tail = root ? settingsOf(root).tail : TAIL_MS;
  if (process.env.KEDOVI_SPEAKER_DRY) { // 시험: 읽지 않고 기록만
    fs.appendFileSync(process.env.KEDOVI_SPEAKER_DRY, `${JSON.stringify({ text, name, rate, tail })}\n`);
    return { ok: true };
  }
  const tool = player();
  if (!tool) return { ok: false, error: '읽을 도구가 없습니다 (macOS say · espeak-ng)' };
  if (tool === 'say') {
    const list = require('./notify').voiceList();
    if (list.length && !list.some((v) => v.name === name || v.name.startsWith(`${name} (`))) return { ok: false, error: `목소리 '${name}' 가 이 Mac 에 없습니다. 한국어: ${list.filter((v) => v.lang === 'ko_KR').map((v) => v.name.replace(/ \(.*$/, '')).join(', ') || '없음'}` };
  }
  const lock = path.join(root ? stateDirOf(root) : os.tmpdir(), 'voice-speaking.lock');
  const { spawn } = require('child_process');
  const child = spawn(process.execPath, [__filename, 'play', JSON.stringify({ text, name, rate, tail, tool, lock })], { detached: true, stdio: 'ignore' });
  child.unref();
  return { ok: true };
}

/** (떼어 낸 프로세스) 잠금을 잡고 읽는다. 다른 세션이 읽는 중이면 기다린다 */
function play({ text, name, rate, tail = 0, tool, lock }) {
  const { execFileSync } = require('child_process');
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  const until = Date.now() + LOCK_STALE_MS;
  for (;;) {
    try { fs.mkdirSync(lock); break; } catch {
      try { if (Date.now() - fs.statSync(lock).mtimeMs > LOCK_STALE_MS) { fs.rmSync(lock, { recursive: true, force: true }); continue; } } catch { continue; }
      if (Date.now() > until) return;
      sleep(300);
    }
  }
  try {
    const [cmd, args] = playArgs(tool, { text, name, rate, tail });
    execFileSync(cmd, args, { stdio: 'ignore', timeout: playLimit(text, tail) });
  } catch { /* 읽기 실패: 조용히 */ } finally { fs.rmSync(lock, { recursive: true, force: true }); }
}

/** 켠 세션에 넣는 답변 규칙 (한 번 짧게) */
const RULE = `🔊 이 세션은 음성 보고가 켜져 있다: 사용자에게 꼭 들려줄 결론 · 결정 요청 · 실패만 줄머리 ${TAG} 로 1~3줄 쓴다 (한 줄에 한 문장, 숫자 · 기호 적게, 코드 · 경로 · 표 없이). 나머지 답은 평소대로. 끄기: 「스피커 꺼」`;

if (require.main === module && process.argv[2] === 'play') {
  try { play(JSON.parse(process.argv[3] || '{}')); } catch { /* 조용히 */ }
}

module.exports = { SCOPES, SCOPE_LABEL, TAG, RULE, MAX_LINES, MAX_CHARS, dirOf, fileOf, isOn, setOn, offAll, onCount, settingsOf, extractReport, speechFor, questionSpeech, player, speakNow, playArgs, playLimit, TAIL_MS };
