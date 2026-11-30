#!/usr/bin/env node
// 사용량 알림 (Claude Code): 주간 속도가 빠르면 메인에 알리고, 맥락이 커진 리더 · 팀원에게 인계를 알린다. 막지 않는다 (막는 것은 agent-budget.js). 항상 exit 0
/*
 * UserPromptSubmit (메인): 단계 1 이상이면 지금 단계 · 상한을 넣는다. 단계가 오를 때와 1시간마다 (agents.enforce.usagePace, off 면 끔). block 이면 「줄였다」, warn 이면 「줄이지 않음 · 권장」 으로 실제 적용과 맞춘다
 * 하루 몫(lib/usagepace.js, vars.usage.daily)을 다 쓰면 block 수준에서 메인 요청을 한 번 멈추고(요청은 보관) 사용자에게 알린다. warn 이면 알림만
 *   멈춘 뒤 다음 말: 그만두자는 말(그만 · 멈춰 · 내일 · 나중에 · stop)이면 더 허용하지 않고 보관한 요청을 그대로 둔다. 그 밖의 말은 모두 통과시키고 오늘 몫을 vars.usage.dailyStep% 더 허용한다.
 *   말뜻(이어 가자 · 질문 · 새 요청)은 훅이 판단하지 않고 에이전트에게 보관한 요청과 함께 넘긴다 (「무시하고 하던대로 해」 같은 말도 이어 감)
 * PreToolUse (서브에이전트 · 팀원 안): 맥락이 vars.team.memberContextK(기본 200, 0 이면 끔)와 맥락 창의 vars.session.renewContextPct(기본 70)% 중 작은 것을 넘으면
 *   인계 파일 틀(.agents/reports/<날짜>/<시각>-handoff-<역할>.md: 작업 폴더 · 브랜치 · 바뀐 파일 · push 전 커밋 · 진행판 단계)을 만들고 지금 변경을 마치고 인계하라고 알린다. 5만 토큰 늘 때마다 다시
 *   큰 맥락은 호출마다 다시 읽혀 주간 한도를 빠르게 쓴다
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { readInput, run, root, note, context, safeId, isTeammate } = require('../lib/hook');
const { stateDir } = require('../lib/workspace');
const P = require('../lib/usagepace');

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const save = (f, v) => { try { fs.writeFileSync(f, JSON.stringify(v)); } catch { /* 기록 실패 */ } };

/** 이 에이전트의 대화 기록: 서브에이전트 = <세션>/subagents/agent-<id>.jsonl · 팀원 = 자기 기록 */
function transcriptOf(input) {
  if (input.agent_transcript_path) return input.agent_transcript_path;
  const t = String(input.transcript_path || '');
  if (!input.agent_id || !t) return t;
  return path.join(t.replace(/\.jsonl$/, ''), 'subagents', `agent-${input.agent_id}.jsonl`);
}

const STOP = /(그만|멈춰|멈추|중단|중지|내일|나중에|다음에|쉬자|하지\s*마|stop|later)/i;

function mainNote(ROOT, input, ws) {
  const kit = require(path.join(ROOT, 'bin', 'kit.js'));
  const r = kit.resolveModels(ROOT, kit.loadWorkspace(ROOT));
  const lv = (r.enforce || {}).usagePace || 'block';
  if (lv === 'off') return;
  let s = P.state(ws);
  if (!s.known) return;
  const f = path.join(stateDir(ROOT), `${safeId(input.session_id)}.pace.json`);
  const st = readJson(f);
  const prompt = String(input.prompt || '');
  // 하루 몫: 다 쓴 뒤 「계속」 이면 더 허용하고 멈춘 요청을 이어 간다
  // 멈춘 뒤 다음 말: 그만두자는 말이면 그대로 두고, 아니면 더 허용하고 뜻은 에이전트가 판단한다
  if (s.day && st.held && !st.held.answered) {
    const held = st.held;
    if (STOP.test(prompt) && prompt.length < 40) {
      save(f, { ...st, held: { ...held, answered: true } });
      return context(`사용자가 오늘 사용량 몫을 넘겨 쓰지 않기로 했다 (${P.dayLine(s.day)}). 새 작업 · 에이전트를 시작하지 말고, 보관한 요청(「${String(held.prompt || '').slice(0, 300)}」)은 다음 몫(${P.hhmm(s.day.end)})에 이어 가자고 한 줄로 답한다`);
    }
    const d = P.extend(ws);
    delete st.held;
    save(f, { ...st, at: 0 });
    const was = held.prompt ? ` 멈췄던 요청: 「${held.prompt.slice(0, 2000)}」.` : '';
    return context(`오늘 사용량 몫을 다 써 앞 요청을 멈췄고, 사용자가 이어서 말해 몫을 더 허용했다 (${d ? P.dayLine(d) : '기록 없음'}).${was} 지금 사용자 말의 뜻대로 한다: 이어 가자는 뜻(계속 · 무시하고 해 · 하던대로 · 상관없어 등)이면 멈췄던 요청을 처음부터 처리하고, 새 요청이면 그것을, 멈춘 이유를 묻는 질문이면 짧게 답한 뒤 멈췄던 요청을 이어 갈지 묻는다. 다시 다 쓰면 훅이 또 멈춘다`);
  }
  if (s.dayOut && lv === 'block') {
    // 그만두기로 한 뒤 새 요청이 오면 앞 요청 뒤에 붙여 보관한다 (앞 요청을 잃지 않게)
    const prev = st.held && st.held.prompt && st.held.prompt !== prompt ? `${st.held.prompt}\n(그 뒤 요청) ` : '';
    st.held = { prompt: `${prev}${prompt}`.slice(-4000), at: Date.now() };
    save(f, st);
    const c = P.settings(ws);
    return process.stdout.write(JSON.stringify({ decision: 'block', reason: `오늘 사용량 몫을 다 썼습니다: ${P.dayLine(s.day)} · 주간 ${Math.round(s.used)}%. 남은 주간 한도를 초기화까지 고르게 나눈 값이며, 다음 몫은 ${P.hhmm(s.day.end)} 부터입니다. 이 요청은 아직 처리하지 않고 보관했습니다. 이어서 하려면 아무 말이나 보내 주세요 (「계속」 · 「무시하고 해」 등, 오늘 몫 +${c.dailyStep}%, 보관한 요청부터). 그만두려면 「그만」 · 「내일 하자」. 끄기: workspace.json vars.usage.daily off · 보기: kedovi usage` }));
  }
  if (!s.level) return;
  if (s.level <= (st.level || 0) && st.lv === lv && Date.now() - (st.at || 0) < 3600000) return; // 수준을 바꾸면 바로 다시 알린다
  save(f, { level: s.level, lv, at: Date.now() });
  context(`주간 사용량 속도 경고: ${P.line(s)}. ${action(s.level, lv, P.limitsFor(r.limits || {}, s.level), ((r.teamEnforce || {}).usagePace) || lv)}. 자세히: kedovi usage`);
}

/** 단계 · 실제 수준(lv)에 맞는 조치 문구. block 일 때만 「줄였다 · 바꿔 띄운다」. 팀 값보다 센 이 PC 값이 적용 중이면 출처를 붙인다 */
function action(level, lv, l, teamLv) {
  if (level === 1) return '새 병렬 작업을 늘리지 말고 급하지 않은 일은 뒤로 미룬다';
  const cap = `리더 ${l.leaders} × 팀원 ${l.members} · 요청당 ${l.total}`;
  if (lv !== 'block') return `상한은 줄이지 않았다 (알림만, agents.enforce.usagePace=${lv}). 권장: 상한 ${cap}${level === 3 ? ', implementer-deep 밖의 에이전트는 호출에 model: sonnet' : ''}`;
  const from = teamLv !== lv ? ` (팀 값은 ${teamLv} 이지만 이 PC 값 .agents/local.json agents.enforce.usagePace=${lv} 이 적용 중. 바꾸기: kedovi team-mode enforce pace ${teamLv})` : '';
  return `상한을 ${cap} 으로 줄였다${level === 3 ? '. implementer-deep 밖의 Opus 호출은 훅이 Sonnet 으로 바꿔 띄운다' : ''}${from}`;
}

/** 마지막 호출의 맥락 크기 · 모델 (대화 기록 끝에서) → { tokens, model } | null */
function lastUsage(file) {
  let tail = '';
  try {
    const fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, 256 * 1024);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    fs.closeSync(fd);
    tail = buf.toString('utf8');
  } catch { return null; }
  for (const l of tail.split('\n').reverse()) {
    if (!l.includes('"usage"')) continue;
    try {
      const m = JSON.parse(l).message || {};
      const u = m.usage;
      if (u) return { tokens: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), model: String(m.model || '') };
    } catch { /* 잘린 줄 */ }
  }
  return null;
}

/** 인계 기준 (K 토큰): vars.team.memberContextK(기본 200, 0 이면 끔)와 맥락 창의 vars.session.renewContextPct(기본 70)% 중 작은 것 */
function handoffLimit(ROOT, ws, use) {
  const num = (v, d) => { const n = Number(v); return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : d; };
  const costK = num(((ws.vars || {}).team || {}).memberContextK, 200);
  if (!costK) return null;
  const pct = num(((ws.vars || {}).session || {}).renewContextPct, 70);
  let big = false;
  try { big = require(path.join(ROOT, 'bin', 'kit.js')).window1m(use.model); } catch { /* 옛 워크스페이스 */ }
  const windowK = big || use.tokens > 200000 ? 1000 : 200;
  const pctK = pct ? Math.round((windowK * pct) / 100) : Infinity;
  return pctK < costK ? { k: pctK, why: `맥락 창 ${windowK}K 의 ${pct}%, vars.session.renewContextPct` } : { k: costK, why: 'vars.team.memberContextK' };
}

/** 인계 파일 틀: 바뀐 파일 · 브랜치 · 작업 폴더 · 진행판 최근 단계를 채워 .agents/reports/ 에 만든다 → 파일 경로 */
function handoffFile(ROOT, input, k) {
  const R = require('../lib/reports');
  const { execFileSync } = require('child_process');
  const cwd = input.cwd || ROOT;
  const git = (...a) => { try { return execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim(); } catch { return ''; } };
  const top = git('rev-parse', '--show-toplevel');
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  const changed = git('status', '--porcelain').split('\n').filter(Boolean);
  const ahead = git('log', '--oneline', '-5', '@{upstream}..HEAD').split('\n').filter(Boolean);
  let units = [];
  try { units = require('../bin/lead-board').units().filter((u) => !u.endedAt).slice(0, 3); } catch { /* 진행판 없음 */ }
  const role = String(input.agent_type || '에이전트');
  const { file, day, time } = R.newFile(ROOT, `handoff-${role}`);
  const rel = (p) => path.relative(ROOT, p) || '.';
  const L = [`# 인계: ${role} (${day} ${time}, 맥락 약 ${k}K)`, '',
    '> 맥락 기준을 넘어 훅이 만든 틀이다. 채운 칸은 사실이고, 「채울 것」 만 에이전트가 쓴다. 새 에이전트는 이 파일만 읽고 이어 간다.', '',
    '## 위치', '', '| 항목 | 값 |', '|---|---|',
    `| 작업 폴더 | \`${top ? rel(top) : rel(cwd)}\` |`, `| 브랜치 | ${branch || '-'} |`, `| 에이전트 | ${role} (${String(input.agent_id || '-')}) |`, ''];
  L.push(`## 바뀐 파일 (${changed.length}개, 커밋 전)`, '', ...(changed.length ? changed.slice(0, 40).map((x) => `- \`${x}\``) : ['- 없음']), ...(changed.length > 40 ? [`- 외 ${changed.length - 40}개`] : []), '');
  if (ahead.length) L.push('## push 전 커밋', '', ...ahead.map((x) => `- ${x}`), '');
  if (units.length) L.push('## 진행판 최근 단계', '', ...units.map((u) => `- ${u.unit} · ${u.stage || '-'}${u.done ? ` · 끝난 것: ${u.done}` : ''}${u.next ? ` · 다음: ${u.next}` : ''}`), '');
  L.push('## 채울 것', '', '- 끝난 것: ', '- 남은 것 (순서대로): ', '- 정한 것 · 근거: ', '- 검사 명령과 마지막 결과: ', '- 주의 (건드리면 안 되는 것 · 막힌 것): ', '');
  fs.writeFileSync(file, L.join('\n'));
  return rel(file);
}

function memberNote(ROOT, input, ws) {
  const file = transcriptOf(input);
  let size = 0;
  try { size = fs.statSync(file).size; } catch { return; }
  const id = safeId(input.agent_id || input.session_id);
  const f = path.join(stateDir(ROOT), `${safeId(input.session_id)}.ctx-${id}.json`);
  const st = readJson(f);
  if (size - (st.size || 0) < 50 * 1024) return; // 기록이 조금 늘었으면 다시 읽지 않는다
  st.size = size;
  const use = lastUsage(file);
  if (!use) return save(f, st);
  const lim = handoffLimit(ROOT, ws, use);
  const k = Math.round(use.tokens / 1000);
  if (!lim || k < lim.k || k < (st.warned || 0) + 50) return save(f, st);
  st.warned = k;
  if (!st.handoff || !fs.existsSync(path.join(ROOT, st.handoff))) {
    try { st.handoff = handoffFile(ROOT, input, k); } catch { st.handoff = null; }
  }
  save(f, st);
  const lead = String(input.agent_type || '') === 'lead';
  const doc = st.handoff ? ` 인계 파일 틀을 만들었다: ${st.handoff} (위치 · 바뀐 파일 · 진행판은 채워 둠). 「채울 것」 만 쓰고 보고 끝에 「자세히: ${st.handoff}」 를 붙인다.` : '';
  return (`맥락이 약 ${k}K 토큰입니다 (기준 ${lim.k}K, ${lim.why}). 호출마다 다시 읽혀 주간 사용량을 빠르게 쓰고, 더 크면 자동 압축으로 앞 내용을 잃습니다.${doc} ${lead ? '지금 단계를 마치면 진행판에 적고, 남은 단계 · 결정 · 검사 명령을 메인에게 인계해 새 리더로 잇게 한다' : '지금 변경을 검사가 통과하는 지점까지 마치고, 바뀐 것 · 남은 것 · 검사 명령을 보고하고 끝낸다. 남은 일은 부른 쪽이 새 에이전트에게 맡긴다'}`);
}

/** 리더 · 팀원 안: 오늘 몫을 알려 범위를 맞추게 한다. 리더는 처음 한 번 + 단계가 바뀔 때, 팀원은 줄임 이상일 때 */
function budgetNote(ROOT, input, ws) {
  let lv = 'block';
  let limits = {};
  try { const kit = require(path.join(ROOT, 'bin', 'kit.js')); const r = kit.resolveModels(ROOT, kit.loadWorkspace(ROOT)); lv = (r.enforce || {}).usagePace || lv; limits = r.limits || {}; } catch { /* 옛 워크스페이스 */ }
  if (lv === 'off') return '';
  const s = P.state(ws);
  if (!s.known || !s.day) return '';
  const lead = String(input.agent_type || '') === 'lead';
  const key = s.dayOut ? 'out' : String(s.dayLevel);
  const f = path.join(stateDir(ROOT), `${safeId(input.session_id)}.day-${safeId(input.agent_id || 'team')}.json`);
  const st = readJson(f);
  if (st.key === key || (!lead && !s.dayOut && s.dayLevel < 2)) return '';
  save(f, { key });
  const head = `오늘 사용량 몫: ${P.dayLine(s.day)} · 주간 ${Math.round(s.used)}% · 다음 몫 ${P.hhmm(s.day.end)}.`;
  if (s.dayOut) return `${head} 다 썼다. 새 팀원을 부르지 말고, 지금 변경을 검사가 통과하는 지점까지 마치고 끝난 것 · 남은 것 · 검사 명령을 ${lead ? '진행판에 적고 메인에게' : '부른 쪽에'} 보고하고 끝낸다`;
  const l = lv === 'block' ? P.limitsFor(limits, s.level) : limits;
  if (!lead) return `${head} 남은 몫이 적다. 맡은 변경만 마치고 넓히지 않는다`;
  const how = s.dayLevel >= 3 ? '4분의 1 아래: 지금 단계만 마치고 진행판에 남긴 뒤 보고한다. 새 단계는 시작하지 않는다'
    : s.dayLevel === 2 ? '절반 아래: 팀원은 꼭 필요한 만큼만(병렬 줄임), 큰 일은 단계로 나눠 단계마다 진행판에 남긴다'
      : '넉넉함: 계획대로 하되, 큰 일은 단계마다 진행판에 남겨 몫이 떨어져도 이어 갈 수 있게 한다';
  return `${head} 지금 상한 팀원 ${l.members || '-'}명. ${how}`;
}

run(() => {
  const input = readInput();
  const ev = String(input.hook_event_name || '');
  const ROOT = root();
  const ws = readJson(path.join(ROOT, 'workspace.json'));
  if (ev === 'UserPromptSubmit' && !input.agent_id) return mainNote(ROOT, input, ws);
  if (ev === 'PreToolUse' && (input.agent_id || isTeammate(input))) {
    const t = [budgetNote(ROOT, input, ws), memberNote(ROOT, input, ws)].filter(Boolean);
    if (t.length) note(t.join('\n'));
  }
}, { teammateEvents: ['PreToolUse'] });
