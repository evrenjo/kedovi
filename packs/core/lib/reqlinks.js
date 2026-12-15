// 요청(장부 #번호) ↔ 커밋 · 실행 흐름 기록 · 작성 중인 변경을 잇는다. 쓰는 곳: hooks/request-commit.js (커밋 때 기록) · bin/requests.js (kedovi requests code) · 문서 사이트 「요청작업 › 코드 · 실행 흐름」. Node 기본 모듈만
/*
 * 자리: .agents/requests/links.json (이 PC 에만) { commits: [{ req: [번호], repo, sha, at(ms), subject, by(에이전트) }] }
 * 요청의 커밋 = ① 커밋할 때 훅이 적어 둔 것 (메시지에 번호가 없어도 남는다) + ② 메시지에 「#번호」 가 든 커밋 (요청을 받은 때 뒤의 것만: 이슈 번호와 겹치는 옛 커밋을 뺀다)
 * 지금 요청(current): 글(커밋 메시지 등)의 #번호 → 그 에이전트의 진행판 단위에 적힌 요청 번호 → 맡은 에이전트가 같은 열린 업무 → 진행 중인 업무가 하나뿐이면 그것. 여럿이면 잇지 않는다 (틀린 연결보다 빈 것이 낫다)
 * 작성 중(wip): 열린 요청일 때 repo 와 그 worktree 의 커밋 안 한 변경. 열린 요청이 여럿이면 어느 요청의 것인지 가르지 못해 그대로 보이고, 화면이 그 사실을 알린다
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const REL = path.join('.agents', 'requests', 'links.json');
const KEEP = 3000;
const DIFF_MAX = 400 * 1024;
const norm = (x) => String(x || '').toLowerCase().replace(/[\s_]+/g, '-');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const git = (dir, args, max = 16) => {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: max * 1024 * 1024, timeout: 20000 });
  return r.status === 0 ? r.stdout : null;
};
const line1 = (s) => (s == null ? '' : String(s).trim().split('\n')[0]);
const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

/** 글에 든 요청 번호 (#12 · (#12) · #12,#13). MR(!12) · 색(#fff) · 머리글(# 제목)은 아니다 */
function refs(text) {
  const out = [];
  for (const m of String(text || '').matchAll(/(?:^|[^\w&#])#(\d{1,6})(?![\w-])/g)) { const n = Number(m[1]); if (n > 0 && !out.includes(n)) out.push(n); }
  return out;
}

function L() { return require('./requests'); }
function rowsOf(root, id) { try { return L().read(root, id); } catch { return []; } }

/** 지금 이 일(글 · 에이전트)이 속한 요청 번호들. 못 정하면 [] */
function current(root, id, { text = '', agent = '', units = null } = {}) {
  const rows = rowsOf(root, id);
  if (!rows.length) return [];
  const known = new Set(rows.filter((r) => L().isWork(r)).map((r) => r.no));
  const named = refs(text).filter((n) => known.has(n));
  if (named.length) return named;
  const open = rows.filter((r) => L().isOpen(r) && L().isWork(r));
  const a = norm(agent);
  if (a && a !== norm('메인')) {
    let us = units;
    if (!us) { try { us = require('../bin/lead-board').units(); } catch { us = []; } }
    const mine = (us || []).filter((u) => !u.endedAt && u.req && (norm(u.unit) === a || norm(u.agent) === a || norm(u.lead) === a));
    const byUnit = [...new Set(mine.map((u) => Number(u.req)).filter((n) => known.has(n)))];
    if (byUnit.length) return byUnit;
    const byAgent = open.filter((r) => norm(r.agent) === a).map((r) => r.no);
    if (byAgent.length) return byAgent.slice(-1);
  }
  const doing = open.filter((r) => r.status === '진행');
  return doing.length === 1 ? [doing[0].no] : [];
}

function read(root) {
  const j = readJson(path.join(root, REL), null);
  return j && Array.isArray(j.commits) ? j : { commits: [] };
}
function write(root, j) {
  const f = path.join(root, REL);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ commits: j.commits.slice(-KEEP) }));
  fs.renameSync(tmp, f);
}

/** 커밋 한 건을 요청에 잇는다 (같은 커밋이면 번호를 합친다) */
function addCommit(root, { req, repo, sha, at = Date.now(), subject = '', by = '' }) {
  const nums = [...new Set((req || []).map(Number).filter((n) => n > 0))];
  if (!nums.length || !repo || !/^[0-9a-f]{7,40}$/.test(String(sha))) return false;
  const j = read(root);
  const hit = j.commits.find((c) => c.repo === repo && c.sha === sha);
  if (hit) hit.req = [...new Set([...(hit.req || []), ...nums])];
  else j.commits.push({ req: nums, repo, sha, at, subject: String(subject).slice(0, 200), by: String(by || '').slice(0, 60) });
  write(root, j);
  return true;
}

/** 폴더(작업 폴더 · worktree)가 속한 워크스페이스 repo. 없으면 null */
function repoOf(ws, dir) {
  const common = (d) => { const c = line1(git(d, ['rev-parse', '--git-common-dir'])); return c ? real(path.resolve(d, c)) : ''; };
  const mine = common(dir);
  if (!mine) return null;
  return (ws.repos || []).find((r) => r.dir && fs.existsSync(r.dir) && common(r.dir) === mine) || null;
}

/** 요청을 받은 때 (장부의 「MM-DD HH:MM」, 해는 지금 기준) → ms. 모르면 0 */
function receivedMs(row) {
  try { return L().atMs(row.at) || 0; } catch { return 0; }
}

function statOf(dir, sha) {
  const out = git(dir, ['show', '--numstat', '--format=', '--no-renames', sha]) || '';
  return out.split('\n').filter(Boolean).map((l) => { const [a, d, p] = l.split('\t'); return { path: p, add: a === '-' ? null : Number(a), del: d === '-' ? null : Number(d) }; }).filter((f) => f.path);
}

/** 한 repo 에서 이 요청의 커밋 (새것 먼저) */
function commitsOf(root, repo, no, { since = 0, links = read(root) } = {}) {
  const dir = repo.dir;
  if (!dir || !fs.existsSync(dir)) return [];
  const found = new Map();
  const take = (sha, by) => {
    const full = line1(git(dir, ['rev-parse', '--verify', '--quiet', `${sha}^{commit}`]));
    if (!full || found.has(full)) return;
    const meta = line1(git(dir, ['show', '-s', '--format=%ct%x1f%an%x1f%s', full])).split('\x1f');
    found.set(full, { sha: full, short: full.slice(0, 8), at: Number(meta[0]) * 1000 || 0, author: meta[1] || '', subject: meta[2] || '', by });
  };
  for (const c of links.commits) if (c.repo === repo.name && (c.req || []).includes(no)) take(c.sha, '기록');
  const log = git(dir, ['log', '--all', '-E', `--grep=#${no}([^0-9A-Za-z_-]|$)`, '--format=%H%x1f%ct', '-n', '300']) || '';
  for (const l of log.split('\n').filter(Boolean)) {
    const [sha, ct] = l.split('\x1f');
    if (since && Number(ct) * 1000 < since - 86400000) continue; // 요청을 받기 전의 커밋: 다른 번호 체계(이슈)와 겹친 것
    take(sha, '메시지');
  }
  return [...found.values()].sort((a, b) => b.at - a.at).map((c) => ({ ...c, files: statOf(dir, c.sha) }));
}

/** repo 와 그 worktree 의 커밋 안 한 변경 → [{ dir(워크스페이스 기준), branch, files: [{ path, add, del, new }] }] */
function wipOf(root, repo) {
  if (!repo.dir || !fs.existsSync(repo.dir)) return [];
  const dirs = [];
  for (const b of String(git(repo.dir, ['worktree', 'list', '--porcelain']) || '').split('\n\n')) { const m = b.match(/^worktree (.+)$/m); if (m && !/^bare$/m.test(b) && fs.existsSync(m[1])) dirs.push(m[1]); }
  if (!dirs.length) dirs.push(repo.dir);
  const out = [];
  for (const d of dirs) {
    const files = [];
    for (const l of String(git(d, ['diff', '--numstat', '--no-renames', 'HEAD']) || '').split('\n').filter(Boolean)) { const [a, x, p] = l.split('\t'); if (p) files.push({ path: p, add: a === '-' ? null : Number(a), del: x === '-' ? null : Number(x) }); }
    for (const p of String(git(d, ['ls-files', '--others', '--exclude-standard']) || '').split('\n').filter(Boolean).slice(0, 200)) files.push({ path: p, add: null, del: null, new: true });
    if (files.length) out.push({ dir: path.relative(real(root), real(d)).split(path.sep).join('/') || '.', branch: line1(git(d, ['rev-parse', '--abbrev-ref', 'HEAD'])), files });
  }
  return out;
}

/** 요청 하나의 묶음: 행 · repo 별 커밋과 작성 중 · 실행 흐름 기록 · 진행판 단위 */
function bundle(root, ws, id, no) {
  const all = rowsOf(root, id);
  const row = all.find((r) => r.no === no);
  if (!row) return null;
  const Lq = L();
  const open = Lq.isOpen(row);
  const since = receivedMs(row);
  const links = read(root);
  const repos = [];
  for (const r of ws.repos || []) {
    if (!r.dir || !fs.existsSync(r.dir)) continue;
    const commits = commitsOf(root, r, no, { since, links });
    const wip = open ? wipOf(root, r) : [];
    if (commits.length || wip.length) repos.push({ name: r.name, kind: r.kind || 'code', commits, wip });
  }
  let traces = [];
  let flows = [];
  let traceOn = false;
  try {
    const T = require(path.join(__dirname, '..', '..', 'trace', 'bin', 'store.js'));
    traceOn = (ws.packs || []).includes('trace');
    traces = T.index(root).filter((e) => (e.req || []).includes(no));
    flows = T.flows ? T.flows(traces) : [];
  } catch { /* trace 팩 없음 */ }
  let units = [];
  try {
    const B = require('../bin/lead-board');
    units = Lq.unitsOf(row, B.units({ all: true })).map((u) => ({ unit: u.unit, stage: u.stage || '', steps: (u.steps || []).map((s) => (typeof s === 'string' ? s : s.kind || '')).filter(Boolean), left: u.left || '', end: u.end || '', endedAt: u.endedAt || 0, updatedAt: u.updatedAt || 0, next: u.next || '' }));
  } catch { /* 진행판 없음 */ }
  const [withPct] = Lq.withPct([row]);
  return {
    no, at: row.at, label: Lq.label(row), text: row.text || '', agent: row.agent, status: row.status, result: row.result || '', pct: withPct.pct == null ? null : withPct.pct, open,
    others: open ? all.filter((r) => r.no !== no && Lq.isOpen(r) && Lq.isWork(r) && r.status === '진행').length : 0,
    repos, traces, flows, traceOn, units,
  };
}

/** 차이 글 (통합 diff). sha = 커밋 · wip = 작성 중(dir = wipOf 의 dir). 너무 크면 잘라 알린다 */
function diff(root, ws, { repo, sha, dir }) {
  const r = (ws.repos || []).find((x) => x.name === repo);
  if (!r || !r.dir) return null;
  let text;
  if (sha) {
    if (!/^[0-9a-f]{7,40}$/.test(sha)) return null;
    text = git(r.dir, ['show', '--format=', '--no-color', '--no-ext-diff', sha], 64);
  } else {
    const d = path.resolve(root, String(dir || ''));
    const own = repoOf(ws, d);
    if (!own || own.name !== r.name) return null;
    text = git(d, ['diff', '--no-color', '--no-ext-diff', 'HEAD'], 64) || '';
    for (const p of String(git(d, ['ls-files', '--others', '--exclude-standard']) || '').split('\n').filter(Boolean).slice(0, 50)) {
      let body = '';
      try { const st = fs.statSync(path.join(d, p)); if (st.size > 200 * 1024) continue; body = fs.readFileSync(path.join(d, p), 'utf8'); } catch { continue; }
      if (body.includes('\u0000')) continue;
      const ls = body.replace(/\n$/, '').split('\n');
      text += `diff --git a/${p} b/${p}\nnew file\n--- /dev/null\n+++ b/${p}\n@@ -0,0 +1,${ls.length} @@\n${ls.map((x) => `+${x}`).join('\n')}\n`;
    }
  }
  if (text == null) return null;
  const cut = text.length > DIFF_MAX;
  return { text: cut ? text.slice(0, DIFF_MAX) : text, cut };
}

module.exports = { REL, refs, current, read, addCommit, repoOf, commitsOf, wipOf, bundle, diff, receivedMs };
