#!/usr/bin/env node
// 시험 케이스 대조: 대상(기능 · API · 화면) → 케이스 → 자동 시험을 두 방향으로 보고 판정을 센다. 실행: kedovi cases [명령]
/*
 * 명령
 *   (없음) · check [--all] [--strict]   요약 + 구멍: 케이스 없는 대상 · 필수 관점 구멍 · 시험과 잇지 못한 케이스 · 실패 케이스 · 기획에 없는 근거 ID
 *   check --changed [--strict]        이번에 바뀐 대상(커밋 안 한 것 · push 안 한 것)만: 케이스 없음 · 필수 관점 구멍. 밀린 구멍은 수만 보이고 막지 않는다.
 *                                     바뀐 기능 · API 는 날짜 경계 · 일부 실패 · 동시 실행 · 외부 응답 이상 관점도 필수 (vars.cases.changedViews, none = 끔)
 *   md                                추적표 (대상 → 케이스 → 시험 → 판정). 문서로 두려면 > docs-site/테스트/추적표.md
 *   list [--verdict 실패|미실행|통과|해당 없음]   케이스 목록
 *   new [--quiet]                     바뀐 대상(커밋 안 한 것 · push 안 한 것) 중 케이스 없는 것 (커밋 전 알림이 쓴다)
 *   --json                            위 결과를 JSON 으로
 * 규칙: 시험 케이스 쓰기 (rules/46-test-cases.md). 설정: vars.cases.ids · targets · link · onCommit. 끝 코드: 0 · --strict 에서 구멍이나 실패가 있으면 1
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const C = require('../lib/cases');

const argv = process.argv.slice(2);
const has = (k) => argv.includes(`--${k}`);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const cmd = argv.find((a, i) => !a.startsWith('--') && !['--verdict'].includes(argv[i - 1])) || 'check';
const ws = require('../lib/workspace').load();
const many = (list, n) => (has('all') || list.length <= n ? list : [...list.slice(0, n), `… 외 ${list.length - n}개 (모두: --all)`]);

function check(a) {
  const n = a.cases.length;
  if (!n && !a.targets.length) { console.log('시험 케이스도 대상도 없습니다. 틀: docs-site/테스트/README.md · 관점표.md · 케이스/_template.md (규칙: 시험 케이스 쓰기)'); return 0; }
  const c = a.counts;
  console.log(`시험 케이스 ${n}건 · 통과 ${c['통과']} · 실패 ${c['실패']} · 미실행 ${c['미실행']} · 해당 없음 ${c['해당 없음']}${a.results ? ` (시험 결과 ${a.results}건${a.reportAt ? `, 최근 ${a.reportAt.slice(0, 16).replace('T', ' ')}` : ''})` : ' (시험 결과 보고서 없음: JUnit XML)'}`);
  console.log(`대상 ${a.targets.length}개 (${Object.entries(a.config.targets).map(([k, v]) => `${k} ${v}-`).join(' · ')}) · 잇기 ${a.config.link.join(' · ')}`);
  let bad = 0;
  const fail = a.cases.filter((x) => x.verdict === '실패');
  if (fail.length) { bad++; console.log(`✖ 실패 ${fail.length}건:`); for (const x of many(fail, 15)) console.log(typeof x === 'string' ? `  ${x}` : `  ${x.id} ${x.title} (${x.why})`); }
  if (a.holes.noCase.length) { bad++; console.log(`⚠ 케이스 없는 대상 ${a.holes.noCase.length}개:`); for (const id of many(a.holes.noCase, 20)) console.log(`  ${id}`); }
  if (a.holes.views.length) { bad++; console.log(`⚠ 필수 관점에 케이스 없음 ${a.holes.views.length}곳 (관점표):`); for (const h of many(a.holes.views, 20)) console.log(typeof h === 'string' ? `  ${h}` : `  ${h.id} × ${h.view}`); }
  if (a.holes.unlinked.length) { bad++; console.log(`⚠ 자동 시험과 잇지 못한 케이스 ${a.holes.unlinked.length}건 (시험에 케이스 ID · 대응표 · 근거에 API 경로나 작업 번호):`); for (const id of many(a.holes.unlinked, 20)) console.log(`  ${id}`); }
  if (a.holes.unknownBasis.length) console.log(`⚠ 근거의 ID 가 기획에 없음 ${a.holes.unknownBasis.length}곳: ${a.holes.unknownBasis.slice(0, 8).map((x) => `${x.case} → ${x.id}`).join(', ')}`);
  if (a.dup.length) { bad++; console.log(`✖ 같은 케이스 ID 가 두 번: ${[...new Set(a.dup)].join(', ')} (ID 는 하나에 한 케이스)`); }
  if (!a.views.length) console.log('  관점표가 없습니다 (docs-site/테스트/관점표.md). 필수 관점 구멍은 세지 않았습니다');
  if (!bad) console.log('✔ 구멍 없음');
  return bad;
}

function md(a) {
  const cell = (s) => String(s || '').replace(/\|/g, '\\|');
  const rows = [];
  const byCase = new Map(a.cases.map((c) => [c.id, c]));
  for (const t of a.targets) {
    if (!t.cases.length) { rows.push(`| ${t.id} | ${t.kind} | 없음 | | | 케이스 없음 |`); continue; }
    for (const id of t.cases) { const c = byCase.get(id); rows.push(`| ${t.id} | ${t.kind} | ${c.id} ${cell(c.title)} | ${cell(c.view)} | ${c.links.map((l) => `${l.repo ? `${l.repo}/` : ''}${cell(l.test)} (${l.how})`).join('<br>') || '없음'} | ${c.verdict} |`); }
  }
  const free = a.cases.filter((c) => !c.targets.length);
  for (const c of free) rows.push(`| (대상 없음) | | ${c.id} ${cell(c.title)} | ${cell(c.view)} | ${c.links.map((l) => `${l.repo ? `${l.repo}/` : ''}${cell(l.test)} (${l.how})`).join('<br>') || '없음'} | ${c.verdict} |`);
  console.log(['# 시험 추적표', '', `> 생성: kedovi cases md. 손으로 고치지 않는다. 판정 = 통과 · 실패 · 미실행 · 해당 없음 (건너뛴 시험 · 결과 없음은 미실행)`, '', `케이스 ${a.cases.length}건 · 통과 ${a.counts['통과']} · 실패 ${a.counts['실패']} · 미실행 ${a.counts['미실행']} · 해당 없음 ${a.counts['해당 없음']} · 케이스 없는 대상 ${a.holes.noCase.length}개`, '', '| 대상 | 종류 | 케이스 | 관점 | 자동 시험 | 판정 |', '|---|---|---|---|---|---|', ...rows, ''].join('\n'));
}

/** 바뀐 대상 ID: 기획 문서 · 코드 repo 의 커밋 안 한 것 + push 안 한 커밋에서 정의 · 표시된 대상 ID */
function changedIds(a) {
  const pre = Object.values(a.config.targets);
  if (!pre.length) return new Set();
  const re = new RegExp(`\\b(?:${pre.join('|')})-[A-Z0-9][A-Z0-9-]*\\b`, 'g');
  const dirs = [];
  try { for (const d of require('../lib/site').docSources(ws)) dirs.push(d.dir); } catch { /* 없음 */ }
  for (const r of ws.repos || []) if ((r.kind || 'code') === 'code' && r.dir) dirs.push(r.dir);
  const ids = new Set();
  for (const d of dirs) {
    const git = (...x) => { try { return execFileSync('git', ['-C', d, '-c', 'core.quotePath=false', ...x], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 }); } catch { return ''; } };
    const remote = git('for-each-ref', '--count=1', '--format=%(refname)', 'refs/remotes').trim();
    const diff = `${git('diff', 'HEAD', '-U0', '--', '.')}\n${remote ? git('log', '-p', '-U0', 'HEAD', '--not', '--remotes', '--', '.') : ''}`;
    for (const l of diff.split('\n')) if (/^\+(?!\+\+)/.test(l)) for (const [id] of l.matchAll(re)) ids.add(id);
    for (const f of git('ls-files', '--others', '--exclude-standard', '--', '.').split('\n').filter((x) => /\.(md|java|kt|py|[cm]?[jt]sx?|go|cs|vue|svelte|dart|swift)$/.test(x))) {
      try { for (const [id] of fs.readFileSync(path.join(d, f), 'utf8').matchAll(re)) ids.add(id); } catch { /* 못 읽음 */ }
    }
  }
  return ids;
}

/** 바뀐 대상 중 케이스 없는 것 */
function changedTargets(a) {
  const ids = changedIds(a);
  return a.targets.filter((t) => ids.has(t.id) && !t.cases.length).map((t) => t.id);
}

/** check --changed: 바뀐 대상의 구멍만 세고, 밀린 구멍은 수만 보인다 */
function checkChanged(a) {
  const h = C.changedHoles(a, [...changedIds(a)], ws);
  if (has('json')) { console.log(JSON.stringify(h, null, 1)); return h.noCase.length + h.views.length; }
  console.log(`바뀐 대상 ${h.targets.length}개${h.targets.length ? `: ${many(h.targets, 12).join(', ')}` : ' (커밋 안 한 것 · push 안 한 커밋 기준)'}`);
  if (h.noCase.length) { console.log(`⚠ 케이스 없는 바뀐 대상 ${h.noCase.length}개:`); for (const id of many(h.noCase, 20)) console.log(`  ${id}`); }
  if (h.views.length) { console.log(`⚠ 바뀐 대상의 필수 관점에 케이스 없음 ${h.views.length}곳:`); for (const v of many(h.views, 20)) console.log(typeof v === 'string' ? `  ${v}` : `  ${v.id} × ${v.view}`); console.log('  그 관점이 이 대상에 맞지 않으면 케이스 행을 두고 판정에 「해당 없음 (이유)」 를 적는다'); }
  if (!h.noCase.length && !h.views.length) console.log('✔ 바뀐 대상에 구멍 없음');
  if (h.backlog.noCase || h.backlog.views) console.log(`  밀린 구멍 (막지 않음): 케이스 없는 대상 ${h.backlog.noCase}개 · 필수 관점 ${h.backlog.views}곳. 보기: kedovi cases check`);
  return h.noCase.length + h.views.length;
}

try {
  const a = C.analyze(ws);
  if (cmd === 'new') {
    const list = changedTargets(a);
    if (has('json')) { console.log(JSON.stringify({ missing: list })); process.exit(0); }
    if (!list.length) { if (!has('quiet')) console.log('✔ 바뀐 대상에 케이스가 모두 있습니다'); process.exit(0); }
    console.log(`⚠ 케이스 없는 바뀐 대상 ${list.length}개: ${list.slice(0, 12).join(', ')}${list.length > 12 ? ` 외 ${list.length - 12}개` : ''}`);
    process.exit(has('strict') ? 1 : 0);
  }
  if (cmd === 'check' && has('changed')) { const n = checkChanged(a); process.exit(n && has('strict') ? 1 : 0); }
  if (has('json')) { console.log(JSON.stringify(a, null, 1)); process.exit(0); }
  if (cmd === 'md') { md(a); process.exit(0); }
  if (cmd === 'list') {
    const v = opt('verdict');
    if (v && !C.VERDICTS.includes(v)) throw new Error(`판정은 ${C.VERDICTS.join(' · ')}`);
    for (const c of a.cases.filter((x) => !v || x.verdict === v)) console.log(`${c.id}  ${c.verdict.padEnd(5)}  ${c.title}${c.view ? ` · ${c.view}` : ''}${c.layer ? ` · ${c.layer}` : ''}  (${c.why}${c.links.length ? `: ${c.links.map((l) => l.test).slice(0, 2).join(', ')}` : ''})`);
    process.exit(0);
  }
  if (cmd !== 'check') throw new Error('사용법: kedovi cases [check [--changed]|md|list|new] [--all] [--strict] [--json]');
  const bad = check(a);
  if (bad && has('strict')) process.exitCode = 1;
} catch (e) {
  console.error(`✖ ${e.message}`);
  process.exitCode = 1;
}
