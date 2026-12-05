#!/usr/bin/env node
// 스피커 음성 보고 설정 (이 PC). 실행: kedovi voice <명령>
/*
 * 명령
 *   (없음) · status                          이 PC 설정 · 켜진 세션 수 · 이 세션 상태
 *   here on|off [--session <id>]             이 세션만 켜기 · 끄기 (Claude Code 안에서는 세션 id 를 스스로 안다. 채팅 「스피커 켜」 · 「스피커 꺼」 와 같음)
 *   off --all                                모든 세션 끄기
 *   scope report|done|decisions|all         읽을 범위 (기본 report = [보고] 줄만 · done = + 끝남 보고 · decisions = + 결정 질문 · all = 모두)
 *   name <목소리>                            목소리 (macOS: say -v '?' 의 한국어 목소리, 기본 Yuna)
 *   rate <80~400>|off                       속도 (낱말/분, off = 기본 속도)
 *   prefix on|off                            읽기 앞에 워크스페이스 이름 (여러 세션 구분)
 *   tail <0~3000>|off                        글 끝 무음 ms (기본 700, off = 0). 블루투스 스피커 · 이어폰이 마지막 음절을 자르면 늘린다
 *   test [글]                                지금 읽어 보기
 * 텔레그램 음성 파일(kedovi notify my voice)과 따로다. 끝 코드: 0 = 됨 · 1 = 인자 · 읽지 못함
 */
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('../lib/speaker');

const ROOT = require('../lib/workspace').root();
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const has = (k) => argv.includes(`--${k}`);
const pos = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--session');
const die = (m) => { console.error(`✖ ${m}`); process.exit(1); };

const LOCAL = path.join(ROOT, '.agents', 'local.json');
function setSpeaker(patch) {
  let l = {};
  try { l = JSON.parse(fs.readFileSync(LOCAL, 'utf8')); } catch { /* 처음 */ }
  l.notify = { ...(l.notify || {}), speaker: { ...((l.notify || {}).speaker || {}), ...patch } };
  for (const [k, v] of Object.entries(l.notify.speaker)) if (v === null) delete l.notify.speaker[k];
  fs.mkdirSync(path.dirname(LOCAL), { recursive: true });
  fs.writeFileSync(LOCAL, `${JSON.stringify(l, null, 2)}\n`);
}
const sessionId = () => opt('session') || process.env.CLAUDE_CODE_SESSION_ID || '';

function status() {
  const s = S.settingsOf(ROOT);
  const sid = sessionId();
  console.log(`스피커 음성 보고 (이 PC, 세션마다 켬 · 기본 꺼짐)`);
  console.log(`  범위     ${s.scope} (${S.SCOPE_LABEL[s.scope]})`);
  console.log(`  목소리   ${s.name}${s.rate ? ` · 속도 ${s.rate}` : ''}${s.prefix ? ' · 앞에 워크스페이스 이름' : ''} · 끝 무음 ${s.tail ? `${s.tail}ms` : '없음'}`);
  console.log(`  켜진 세션 ${S.onCount(ROOT)}개${sid ? ` · 이 세션 ${S.isOn(ROOT, sid) ? '켜짐' : '꺼짐'}` : ''}`);
  console.log(`  읽는 도구 ${S.player() || '없음 (macOS say · espeak-ng)'}`);
  console.log('켜기 · 끄기: 채팅에 「스피커 켜」 · 「스피커 꺼」 (또는 kedovi voice here on|off). 텔레그램 음성 파일은 따로: kedovi notify my voice');
}

const [cmd, arg] = pos;
if (!cmd || cmd === 'status') status();
else if (cmd === 'here') {
  if (!['on', 'off'].includes(arg)) die('사용: kedovi voice here on|off [--session <id>]');
  const sid = sessionId();
  if (!sid) die('세션을 모릅니다. Claude Code 채팅에서 「스피커 켜」 라고 하거나 --session <id> 를 준다');
  S.setOn(ROOT, sid, arg === 'on');
  console.log(arg === 'on' ? '🔊 이 세션 음성 보고 켜짐' : '🔇 이 세션 음성 보고 꺼짐');
} else if (cmd === 'off') {
  if (!has('all')) die('사용: kedovi voice off --all (이 세션만이면 kedovi voice here off)');
  console.log(`🔇 모든 세션 음성 보고 끔 (${S.offAll(ROOT)}개)`);
} else if (cmd === 'scope') {
  if (!S.SCOPES.includes(arg)) die(`사용: kedovi voice scope ${S.SCOPES.join('|')}`);
  setSpeaker({ scope: arg });
  console.log(`✔ 읽을 범위: ${S.SCOPE_LABEL[arg]}`);
} else if (cmd === 'name') {
  if (!arg) die('사용: kedovi voice name <목소리> (macOS: say -v \'?\' | grep ko_KR)');
  const list = require('../lib/notify').voiceList();
  if (list.length && !list.some((v) => v.name === arg || v.name.startsWith(`${arg} (`))) die(`목소리 '${arg}' 가 이 Mac 에 없습니다. 한국어: ${list.filter((v) => v.lang === 'ko_KR').map((v) => v.name.replace(/ \(.*$/, '')).join(', ') || '없음'}`);
  setSpeaker({ name: arg });
  console.log(`✔ 목소리: ${arg}`);
} else if (cmd === 'rate') {
  const n = Number(arg);
  if (arg !== 'off' && !(n >= 80 && n <= 400)) die('사용: kedovi voice rate <80~400>|off');
  setSpeaker({ rate: arg === 'off' ? null : n });
  console.log(`✔ 속도: ${arg === 'off' ? '기본' : n}`);
} else if (cmd === 'prefix') {
  if (!['on', 'off'].includes(arg)) die('사용: kedovi voice prefix on|off');
  setSpeaker({ prefix: arg === 'on' });
  console.log(`✔ 앞에 워크스페이스 이름: ${arg === 'on' ? '읽음' : '안 읽음'}`);
} else if (cmd === 'tail') {
  const n = arg === 'off' ? 0 : Number(arg);
  if (!(Number.isInteger(n) && n >= 0 && n <= 3000)) die('사용: kedovi voice tail <0~3000>|off (글 끝 무음 ms, 기본 700)');
  setSpeaker({ tail: n });
  console.log(`✔ 끝 무음: ${n ? `${n}ms` : '없음'}`);
} else if (cmd === 'test') {
  const s = S.settingsOf(ROOT);
  const text = pos.slice(1).join(' ') || `음성 보고 시험입니다. 목소리는 ${s.name} 입니다.`;
  const r = S.speakNow(require('../lib/notify').speakable(text, S.MAX_CHARS), { name: s.name, rate: s.rate, root: ROOT });
  if (!r.ok) die(r.error);
  console.log('🔊 읽는 중 (다른 세션이 읽고 있으면 끝난 뒤에)');
} else {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(3, 14).map((l) => l.replace(/^ \* ?/, '')).join('\n'));
  process.exit(1);
}
