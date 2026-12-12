#!/usr/bin/env node
// PreToolUse(Bash) 훅 (Claude Code): 코드 repo 에서 git commit 하기 전에 새 진입 파일 중 기획 ID(@spec) 가 없는 것 · 화면 진입 파일(@spec SCR-…)이 바뀌었는데 정본 요소 체크리스트 판정이 없는 것을 알린다. 막지 않는다. 항상 exit 0
/*
 * 계산은 docs-site.js trace --new (커밋 안 한 파일 + push 안 한 커밋의 진입 파일). 기획 repo 가 없거나 vars.docs.traceOnCommit 이 off 면 조용하다.
 * 화면 이름 대조: backend.layout = component-web 이고 vars.backend.viewsOnCommit 이 off 가 아니면, 화면 폴더(views · pages)가 바뀐 커밋에 kedovi views check 의 어긋남을 알린다 (기획 repo 없어도).
 * AI 티: screens 팩이 켜져 있고 vars.screens.slopOnCommit 이 off 가 아니면, 바뀐 화면 파일(기획 repo 는 prototype/ 아래만)을 kedovi screens slop 으로 본다.
 * 화면 체크리스트: screens 팩이 켜져 있고 vars.screens.checklistOnCommit 이 off 가 아니면, 바뀐 파일 머리 30줄의 @spec 화면 ID 마다 handoffs/<사람>/screens/<화면 ID>.md 를 본다.
 * 시험 케이스: 케이스 문서가 있고 vars.cases.onCommit 이 off 가 아니면, 바뀐 대상(기능 · API · 화면 ID) 중 케이스 없는 것을 알린다 (kedovi cases new, 워크스페이스 · 기획 · 코드 repo 커밋 모두).
 * 배포 뒤 수정: 커밋 메시지가 fix 로 시작하고, 고치는 줄을 넣은 커밋(원인)이 이미 배포 브랜치에 있으면 결함 기록 초안(kedovi defects draft --write)을 알린다 (lib/fixtrace.js. 끄기: vars.defects.onCommit off)
 * 명령 문자열에서 git commit 과 폴더(cd <폴더> && · git -C <폴더>)를 찾는다 (review-gate.js 와 같은 방식). 알아보지 못하면 조용히 통과한다.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { run, readInput, note, root } = require('../lib/hook');

const GIT = /(?:^|[;&|(]\s*)(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*git((?:\s+-C\s+(?:"[^"]+"|'[^']+'|\S+)|\s+-c\s+\S+|\s+--(?:no-pager|git-dir|work-tree)(?:=\S+)?)*)\s+commit\b([^;&|]*)/;
const unquote = (s) => String(s || '').replace(/^["']|["']$/g, '');

run(() => {
  const input = readInput();
  if (String(input.tool_name || '') !== 'Bash') return;
  const cmd = String((input.tool_input || {}).command || '');
  const m = cmd.match(GIT);
  if (!m || /\s--dry-run\b|\s--help\b|\s-h\b/.test(m[2])) return;
  const ROOT = root();
  const ws = require('../lib/workspace').load(ROOT);
  const hasDocs = ws.repos.some((r) => r.kind === 'docs');
  let dir = input.cwd || ROOT;
  const cds = [...cmd.slice(0, m.index + 1).matchAll(/(?:^|[;&|(]\s*)cd\s+("[^"]+"|'[^']+'|[^\s;&|]+)/g)];
  if (cds.length) dir = path.resolve(dir, unquote(cds[cds.length - 1][1]));
  const c = m[1].match(/-C\s+("[^"]+"|'[^']+'|\S+)/);
  if (c) dir = path.resolve(dir, unquote(c[1]));
  const inside = (r) => (path.resolve(dir) + path.sep).startsWith(path.resolve(r.dir) + path.sep);
  const docsRepo = ws.repos.find((r) => r.kind === 'docs' && inside(r));
  if (docsRepo) { const s = [slopNote(ws, docsRepo, /(^|[\\/])prototype[\\/]/), casesNote(ws, ROOT)].filter(Boolean).join('\n'); if (s) note(s); return; }
  const repo = ws.repos.find((r) => r.kind === 'code' && inside(r));
  if (!repo) { // 워크스페이스 자체 커밋 (docs-site/ 기획 문서)
    if ((path.resolve(dir) + path.sep).startsWith(path.resolve(ROOT) + path.sep) && !ws.repos.some(inside)) { const c = casesNote(ws, ROOT); if (c) note(c); }
    return;
  }
  const notes = [];
  const cn = casesNote(ws, ROOT);
  if (cn) notes.push(cn);
  if (hasDocs && String(((ws.vars || {}).docs || {}).traceOnCommit || 'warn') !== 'off') {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'packs', 'core', 'bin', 'docs-site.js'), 'trace', '--new'], { cwd: ROOT, encoding: 'utf8', timeout: 20000 });
    const out = String(r.stdout || '');
    const files = /기획 ID 가 없는 새 진입 파일/.test(out) ? out.split('\n').map((l) => l.trim()).filter((l) => l.startsWith(`${repo.name}/`)) : [];
    if (files.length) notes.push(`⚠ 기획 ID(@spec) 가 없는 새 진입 파일 ${files.length}개: ${files.slice(0, 8).join(', ')}${files.length > 8 ? ` 외 ${files.length - 8}개` : ''}. 커밋 전에 머리 주석에 // @spec <기능 ID> 를 달거나, 기획에 없는 기능이면 사용자에게 확인한다 (끄기: vars.docs.traceOnCommit off)`);
  }
  const screen = hasDocs ? screenChecklistNote(ws, repo) : '';
  if (screen) notes.push(screen);
  const views = viewsNote(ws, repo);
  if (views) notes.push(views);
  const slop = slopNote(ws, repo);
  if (slop) notes.push(slop);
  const defect = defectNote(ws, repo, cmd.slice(m.index));
  if (defect) notes.push(defect);
  if (notes.length) note(notes.join('\n'));
});

/** fix 커밋인데 원인 커밋이 이미 배포 브랜치에 있으면 결함 기록 초안을 알린다 */
function defectNote(ws, repo, text) {
  if (String(((ws.vars || {}).defects || {}).onCommit || 'warn') === 'off') return '';
  if (!/(?:^|["'\n=\s])(?:fix|hotfix|bugfix)(?:\([^)\n]*\))?!?\s*:/i.test(text)) return '';
  try {
    const F = require('../lib/fixtrace');
    const t = F.traceStaged(repo.dir, F.deployRef(repo.dir, ((ws.vars || {}).defects || {}).deployBranch || ''));
    if (!t || !t.afterDeploy) return '';
    return `ℹ 배포 뒤 수정입니다: 고치는 줄을 넣은 커밋 ${t.cause.sha.slice(0, 7)}(${t.cause.subject.slice(0, 60)})이 이미 배포 브랜치에 있습니다${t.cause.isFix ? ' (앞선 수정이 만든 문제)' : ''}. 커밋 뒤 \`kedovi defects draft --write\` 로 결함 기록 초안을 만들고 「왜 못 잡았나 · 같은 모양을 찾은 결과 · 막는 장치」 를 채웁니다 (끄기: vars.defects.onCommit off)`;
  } catch { return ''; }
}

/** 바뀐 대상(기능 · API · 화면 ID) 중 시험 케이스가 없는 것 (kedovi cases new). 케이스 문서가 하나도 없거나 vars.cases.onCommit 이 off 면 조용 */
function casesNote(ws, ROOT) {
  if (String(((ws.vars || {}).cases || {}).onCommit || 'warn') === 'off') return '';
  let C;
  try { C = require('../lib/cases'); } catch { return ''; }
  try { if (!C.readDocs(ws).cases.length) return ''; } catch { return ''; }
  const r = spawnSync(process.execPath, [path.join(ROOT, 'packs', 'core', 'bin', 'cases.js'), 'new', '--json'], { cwd: ROOT, encoding: 'utf8', timeout: 20000 });
  let list = [];
  try { list = JSON.parse(String(r.stdout || '{}')).missing || []; } catch { return ''; }
  if (!list.length) return '';
  return `⚠ 시험 케이스가 없는 바뀐 대상 ${list.length}개: ${list.slice(0, 10).join(', ')}${list.length > 10 ? ` 외 ${list.length - 10}개` : ''}. docs-site/테스트/케이스/ 에 케이스를 더하거나(규칙: 시험 케이스 쓰기), 이번 작업 범위가 아니면 사용자에게 알린다 (끄기: vars.cases.onCommit off)`;
}

/** 바뀐 화면 파일의 AI 티 (screens 팩 kedovi screens slop --changed). only = 이 경로 모양만 (기획 repo 는 prototype/ 아래) */
function slopNote(ws, repo, only) {
  if (!(ws.packs || []).includes('screens')) return '';
  if (String(((ws.vars || {}).screens || {}).slopOnCommit || 'warn') === 'off') return '';
  let U;
  try { U = require(path.join(ws.root, 'packs', 'screens', 'bin', 'ui-slop.js')); } catch { return ''; }
  const files = U.changedFiles(repo.dir).filter((f) => !only || only.test(path.relative(repo.dir, f))).slice(0, 300);
  if (!files.length) return '';
  const r = U.scan(files);
  if (!r.hits.length) return '';
  const where = [...new Set(r.hits.map((h) => `${path.relative(repo.dir, h.file)}:${h.line}`))];
  return `⚠ 바뀐 화면 파일에 AI 티 ${r.hits.length}개: ${U.summary(r.hits)} (${where.slice(0, 6).join(', ')}${where.length > 6 ? ` 외 ${where.length - 6}곳` : ''}). 자세히: kedovi screens slop --changed. 정본 · 브랜드라서 일부러 쓴 줄은 slop-ok 주석. 화면 전체를 다듬을 일이면 프로토타입에서 (「AI 티 없는 화면」 규칙). 끄기: vars.screens.slopOnCommit off`;
}

/** component-web: 바뀐 파일이 화면 폴더(views)에 있고 프론트 · 백엔드 화면 이름이 어긋나면 알릴 말 (backend 팩 kedovi views check) */
function viewsNote(ws, repo) {
  const v = ws.vars || {};
  if (((v.backend || {}).layout) !== 'component-web' || ((v.backend || {}).viewsOnCommit || 'warn') === 'off') return '';
  const st = spawnSync('git', ['-C', repo.dir, 'status', '--porcelain', '-uall'], { encoding: 'utf8', timeout: 8000 });
  if (!String(st.stdout || '').split('\n').some((l) => /(^|\/)(views|pages)\//.test(l.slice(3)))) return '';
  let V;
  try { V = require(path.join(ws.root, 'packs', 'backend', 'bin', 'check-views.js')); } catch { return ''; }
  const r = V.compare(ws);
  if (!r.frontRoots.length || !r.backRoots.length) return '';
  const odd = [...r.onlyFront.map((x) => `프론트에만 ${x.rel}`), ...r.onlyBack.map((x) => `백엔드에만 ${x.at}`)];
  if (!odd.length) return '';
  return `⚠ 화면 이름이 어긋납니다 (component-web): ${odd.slice(0, 6).join(' · ')}${odd.length > 6 ? ` 외 ${odd.length - 6}개` : ''}. 프론트 화면 폴더와 백엔드 web/views/<화면> 이름을 맞추거나 vars.backend.viewsIgnore 에 넣는다 (kedovi views check, 끄기: vars.backend.viewsOnCommit off)`;
}

/** 바뀐 화면 진입 파일(@spec 화면 ID)에 정본 요소 체크리스트 판정이 없으면 알릴 말 */
function screenChecklistNote(ws, repo) {
  if (!(ws.packs || []).includes('screens')) return '';
  if (String(((ws.vars || {}).screens || {}).checklistOnCommit || 'warn') === 'off') return '';
  let S;
  try { S = require(path.join(ws.root, 'packs', 'screens', 'bin', 'screens-inventory.js')); } catch { return ''; }
  const st = spawnSync('git', ['-C', repo.dir, 'status', '--porcelain', '-uall'], { encoding: 'utf8', timeout: 8000 });
  const changed = String(st.stdout || '').split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''));
  if (!changed.length) return '';
  const known = new Set(S.screenIds(ws));
  if (!known.size) return '';
  const ids = new Set();
  for (const f of changed.slice(0, 400)) {
    let head = '';
    try { head = fs.readFileSync(path.join(repo.dir, f), 'utf8').split('\n').slice(0, 30).join('\n'); } catch { continue; }
    for (const mm of head.matchAll(/@spec\s+([^\n]*)/g)) for (const id of mm[1].split(/[^A-Za-z0-9_-]+/)) if (known.has(id)) ids.add(id);
  }
  const gaps = [];
  for (const id of ids) {
    const f = S.findChecklist(ws, id);
    if (!f) { gaps.push(`${id} 체크리스트 없음`); continue; }
    const ck = S.checkChecklist(f, ws, id);
    const left = ck.missingVerdict.length + ck.badVerdict.length;
    if (ck.empty) gaps.push(`${id} 요소 0개`);
    else if (left) gaps.push(`${id} 판정 없음 ${left}개`);
    if (ck.undecided && ck.undecided.length) gaps.push(`${id} 결정 없는 다름 ${ck.undecided.length}개`);
    if (!ck.empty && !left && !ck.compareDone) gaps.push(`${id} 비교 미실행`);
  }
  if (!gaps.length) return '';
  return `⚠ 화면 진입 파일이 바뀌었는데 정본 요소 판정이 덜 됐습니다: ${gaps.join(' · ')}. 판정(구현 · 다름 (이유) · 뺌 (결정 ID) · 보류 (후속: 위치))을 채우고 kedovi screens checklist <화면 ID>. 「결정 없는 다름」 은 계약 · 원천 · 범위 때문에 정본과 다르게 한 것이라 사용자에게 물어 결정 ID 를 받는다. 작업 중 커밋이면 그대로 진행해도 된다 (끄기: vars.screens.checklistOnCommit off)`;
}
