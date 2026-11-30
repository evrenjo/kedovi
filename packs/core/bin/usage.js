#!/usr/bin/env node
// 주간 사용량 속도 · 오늘 몫 보기. 실행: kedovi usage [--json] · kedovi usage continue [<%>] (오늘 몫을 더 허용, 기본 vars.usage.dailyStep)
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../lib/usagepace');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const ws = JSON.parse(fs.readFileSync(path.join(ROOT, 'workspace.json'), 'utf8'));
const kit = require(path.join(ROOT, 'bin', 'kit.js'));
const r = kit.resolveModels(ROOT, kit.loadWorkspace(ROOT));
if (process.argv[2] === 'continue') {
  const d = P.extend(ws, process.argv[3]);
  if (!d) { console.error('✖ 사용량 기록이 없습니다 (대화형 Claude Code 세션의 상태 줄이 첫 응답 뒤 적는다)'); process.exit(1); }
  console.log(`✔ 오늘 몫을 더 허용했습니다: ${P.dayLine(d)}`);
  process.exit(0);
}
const s = P.state(ws);
const lv = (r.enforce || {}).usagePace || 'block';
const applied = lv === 'block' && s.known ? s.level : 0;
const after = P.limitsFor(r.limits || {}, applied);
const show = (l) => `리더 ${l.leaders} × 팀원 ${l.members} · 메인 동시 ${l.parallel} · 요청당 ${l.total}`;
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ state: s, enforce: lv, plan: (r.limits || {}).room || null, limits: r.limits, applied: after }, null, 2));
  process.exit(0);
}
console.log(`요금제: ${((r.limits || {}).room || {}).label || '모름'} · 조절 수준: ${lv} (kedovi team-mode enforce pace)`);
console.log(P.line(s));
if (s.known) {
  const d = new Date(s.resetsAt);
  if (s.day) console.log(`${P.dayLine(s.day)} · 다음 몫 ${P.hhmm(s.day.end)} · 남은 ${s.day.daysLeft}일에 고르게 (다 쓰면 한 번 멈춤, 「계속」 · kedovi usage continue 로 더 허용)`);
  else console.log('오늘 몫: 끔 (vars.usage.daily off)');
  console.log(`주간 초기화: ${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}${s.five ? ` · 5시간 창 ${Math.round(s.five.used)}%` : ' · 5시간 창 값 없음'}`);
} else console.log('값은 대화형 Claude Code 세션의 상태 줄이 첫 응답 뒤 적는다 (구독 계정만)');
console.log(`상한: ${show(r.limits || {})}${applied >= 2 ? ` → 지금 ${show(after)}` : ''}`);
if (applied === 3) console.log('절약 단계: implementer-deep 밖의 에이전트는 Opus 없이 부른다');
