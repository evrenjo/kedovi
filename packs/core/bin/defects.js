#!/usr/bin/env node
// 운영 결함 기록 검사 · 월간 집계. 실행: node packs/core/bin/defects.js <check|report> … (kedovi defects 가 이 도구를 부른다)
/*
 *   check [--id <id>]          작업별 기록 중 운영 결함(머리 「종류:」 가 vars.defects.kinds)의 빈 칸 · 잘못된 분류를 알린다 (있으면 exit 1). 기본: 모든 사람의 기록
 *   report [--month YYYY-MM]   그 달(발견 시각 기준) 결함 수 · 분류별 잠복 · 해소 시간 중앙값 (기본: 이번 달). --json 이면 JSON
 *   trend [--days 14] [--repo R] [--json]   코드 repo 의 최근 수정(fix) 커밋 집계: 수정 비율 · 배포 뒤 수정(원인 커밋이 수정 전에 이미 배포 브랜치에 있던 것) · 수정이 만든 문제의 수정 · 원인 분류.
 *                              원인 커밋은 git blame 으로 추정한다. 배포 브랜치: vars.defects.deployBranch (없으면 deploy · production · release · main · master 중 있는 것)
 *   draft [--days 14] [--repo R] [--write]   배포 뒤 수정 가운데 결함 기록이 없는 것의 초안. --write 면 handoffs/<id>/topics/결함-<repo>-<커밋>.md 로 쓴다
 * 결함 기록 형식은 ticket 스킬. 잠복 = 원인 커밋(또는 발생:) 시각부터 발견까지, 해소 시간 = 발견부터 해소까지.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { load } = require('../lib/workspace');
const D = require('../lib/defects');
const F = require('../lib/fixtrace');

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const ws = load();
const ROOT = ws.root;
const cfg = D.settings(ws);
const usage = () => { console.error('사용: node packs/core/bin/defects.js check [--id <id>] · report [--month YYYY-MM] [--json] · trend [--days 14] [--repo R] [--json] · draft [--days 14] [--repo R] [--write]'); process.exit(3); };

/** handoffs/<id>/topics/*.md (archive 포함) 중 결함 기록 */
function records(only) {
  const out = [];
  const h = path.join(ROOT, 'handoffs');
  let ids = [];
  try { ids = fs.readdirSync(h, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { /* 없음 */ }
  for (const id of ids.filter((x) => !only || x === only)) {
    for (const sub of ['topics', path.join('archive', 'topics')]) {
      const dir = path.join(h, id, sub);
      let names = [];
      try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.md') && n !== 'INDEX.md'); } catch { continue; }
      for (const n of names) {
        const file = path.join(dir, n);
        let text = '';
        try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
        const defect = D.parseDefect(text, cfg);
        if (defect) out.push({ file: path.relative(ROOT, file), defect });
      }
    }
  }
  return out;
}

if (cmd === 'check') {
  const rs = records(opt('id'));
  let n = 0;
  for (const r of rs) for (const p of D.problems(r.defect, cfg)) { console.log(`✖ ${r.file}: ${p}`); n++; }
  if (n) { console.log(`✖ 결함 기록 ${n}건을 고친다 (형식: ticket 스킬 「결함 기록」)`); process.exit(1); }
  console.log(`✔ 결함 기록 ${rs.length}건: 발견 · 분류 · 해소 칸 이상 없음`);
} else if (cmd === 'report') {
  const month = opt('month') || D.monthOf(Date.now());
  if (!/^\d{4}-\d{2}$/.test(month)) usage();
  const dirs = [ROOT, ...((ws.repos || []).map((r) => r.dir).filter((d) => d && fs.existsSync(d)))];
  const r = D.report(records(), month, { dirs });
  if (argv.includes('--json')) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  console.log(`운영 결함 ${month}: ${r.count}건 (해소 안 됨 ${r.open}) · 잠복 중앙값 ${D.span(r.latency)} (${r.latencyN}건) · 해소 시간 중앙값 ${D.span(r.resolve)} (${r.resolveN}건)`);
  if (r.byCategory.length) {
    console.log('| 분류 | 건수 | 잠복 중앙값 | 해소 시간 중앙값 | 해소 시간 합 |');
    console.log('|---|---|---|---|---|');
    for (const c of r.byCategory) console.log(`| ${c.category} | ${c.count} | ${D.span(c.latency)} | ${D.span(c.resolve)} | ${D.span(c.resolveSum || null)} |`);
  }
  if (r.missing) console.log(`⚠ 발견 시각이 없어 뺀 기록 ${r.missing}건: node packs/core/bin/defects.js check`);
} else if (cmd === 'trend' || cmd === 'draft') {
  const days = Number(opt('days') || 14);
  if (!(days > 0)) usage();
  const only = opt('repo');
  const repos = (ws.repos || []).filter((r) => (r.kind || 'code') === 'code' && r.dir && fs.existsSync(path.join(r.dir, '.git')) && (!only || r.name === only));
  if (only && !repos.length) { console.error(`✖ workspace.json repos 에 코드 repo '${only}' 가 없거나 받지 않았습니다`); process.exit(1); }
  const want = ((ws.vars || {}).defects || {}).deployBranch || '';
  const per = repos.map((r) => ({ repo: r.name, ...F.trend(r.dir, { days, deployRef: F.deployRef(r.dir, want) }) }));
  const sum = (k) => per.reduce((n, x) => n + x[k], 0);
  const fixes = per.flatMap((x) => x.fixes.map((f) => ({ ...f, repo: x.repo })));
  const cats = new Map();
  for (const f of fixes) { const c = cats.get(f.category) || { category: f.category, fixes: 0, afterDeploy: 0 }; c.fixes += 1; if (f.afterDeploy) c.afterDeploy += 1; cats.set(f.category, c); }
  const byCategory = [...cats.values()].sort((a, b) => b.fixes - a.fixes);
  const since = Date.now() - days * 86400000;
  const recs = records();
  const recorded = recs.filter((r) => { const t = D.parseTime(r.defect.found); return t != null && t >= since; }).length;
  if (cmd === 'trend') {
    const total = { days, repos: per.map((x) => ({ repo: x.repo, deployRef: x.deployRef, commits: x.commits, fixes: x.fixes.length, traced: x.traced, afterDeploy: x.afterDeploy, fixOfFix: x.fixOfFix })), commits: sum('commits'), fixes: fixes.length, traced: sum('traced'), afterDeploy: sum('afterDeploy'), fixOfFix: sum('fixOfFix'), byCategory, recorded };
    if (argv.includes('--json')) { console.log(JSON.stringify(total, null, 2)); process.exit(0); }
    if (!repos.length) { console.log('받아 둔 코드 repo 가 없습니다 (workspace.json repos, kind code)'); process.exit(0); }
    console.log(`최근 ${days}일 · repo ${per.length}개: 커밋 ${total.commits}건 중 수정(fix) ${total.fixes}건 (${F.pct(total.fixes, total.commits)}%)`);
    console.log(`원인 커밋을 찾은 ${total.traced}건 기준: 배포 뒤 수정 ${total.afterDeploy}건 (${F.pct(total.afterDeploy, total.traced)}%) · 수정이 만든 문제의 수정 ${total.fixOfFix}건 (${F.pct(total.fixOfFix, total.traced)}%)`);
    if (byCategory.length) {
      console.log('| 원인 | 수정 | 배포 뒤 수정 |');
      console.log('|---|---|---|');
      for (const c of byCategory) console.log(`| ${c.category} | ${c.fixes} | ${c.afterDeploy} |`);
    }
    for (const c of byCategory.filter((x) => x.afterDeploy >= 3 && x.category !== F.OTHER)) console.log(`→ 검사 · 린트 후보: 「${c.category}」 가 배포 뒤에 ${c.afterDeploy}건. 같은 모양을 잡는 시험 · 검사를 만들지 정한다`);
    console.log(`결함 기록: 같은 기간 ${recorded}건${total.afterDeploy > recorded ? ` (배포 뒤 수정 ${total.afterDeploy}건보다 적다. 초안: kedovi defects draft)` : ''}`);
    const noRef = per.filter((x) => !x.deployRef).map((x) => x.repo);
    if (noRef.length) console.log(`⚠ 배포 브랜치를 찾지 못한 repo: ${noRef.join(', ')} (vars.defects.deployBranch). 배포 뒤 수정을 세지 못했다`);
    console.log('  원인 커밋은 git blame 추정, 분류는 커밋 제목 추정이다. 수정이 모두 버그는 아니다 (리뷰 반영 · 문구 포함)');
    process.exit(0);
  }
  // draft
  const known = recs.map((r) => { try { return fs.readFileSync(path.join(ROOT, r.file), 'utf8'); } catch { return ''; } }).join('\n');
  const todo = fixes.filter((f) => f.afterDeploy && f.cause && !known.includes(f.sha.slice(0, 7)));
  if (!todo.length) { console.log(`✔ 최근 ${days}일의 배포 뒤 수정 가운데 결함 기록이 없는 것이 없습니다`); process.exit(0); }
  const me = require('../lib/workspace').devId(ROOT);
  const write = argv.includes('--write');
  if (write && !me) { console.error('✖ git user.name 이 없어 기록할 폴더를 정하지 못했습니다'); process.exit(1); }
  console.log(`배포 뒤 수정 가운데 결함 기록이 없는 것 ${todo.length}건${write ? '' : ' (초안 쓰기: --write)'}:`);
  for (const f of todo) {
    const rel = path.join('handoffs', me || '<id>', 'topics', `결함-${f.repo}-${f.sha.slice(0, 7)}.md`);
    console.log(`  ${f.repo}@${f.sha.slice(0, 7)} ${f.subject}  ← 원인 ${f.cause.sha.slice(0, 7)} ${f.cause.subject} · 분류 추정 「${f.category}」${write ? `\n    → ${rel.split(path.sep).join('/')}` : ''}`);
    if (write) { const file = path.join(ROOT, rel); fs.mkdirSync(path.dirname(file), { recursive: true }); if (!fs.existsSync(file)) fs.writeFileSync(file, D.draftOf(f, f.repo)); }
  }
  if (write) console.log('  초안마다 「왜 못 잡았나 · 같은 모양을 찾은 결과 · 막는 장치」 를 채우고 분류 · 시각을 확인한다');
} else usage();
