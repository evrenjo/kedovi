// 실행 흐름 기록 보관소: 목록(색인) · 바뀐 줄(git) · 핀 · 보관 상한 · 설정. trace.js · auto.js · 문서 사이트 서버(core lib/siteserver.js)가 같이 쓴다. Node 기본 모듈만
/*
 * 자리: <워크스페이스>/.agents/traces/ (이 PC 에만, gitignore)
 *   <날짜>/<시분>-<이름>.json   기록 묶음 { meta, trace, files }
 *   index.json                   목록 [{ rel, title, at, … }] (없거나 깨지면 묶음을 읽어 다시 만든다)
 *   pins.json                    핀 단 기록 [rel] (보관 정리에서 빠진다)
 * 설정: .agents/local.json trace { auto: true|false (기본 켬), max: 3, keep: 200, keepMB: 500 }
 * 바뀐 줄: 기록한 repo 의 git 차이 (기본 브랜치에서 갈라진 곳 기준, 기본 브랜치 위면 커밋 안 한 것 · 없으면 마지막 커밋) → files[src].changed = [줄]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const DIR = path.join('.agents', 'traces');
const DEFAULTS = { auto: true, max: 3, keep: 200, keepMB: 500 };

const baseOf = (root) => path.join(root, DIR);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const relOf = (root, file) => path.relative(baseOf(root), file).split(path.sep).join('/');

/** 설정 (이 PC) */
function settings(root) {
  const t = (readJson(path.join(root, '.agents', 'local.json'), {}) || {}).trace || {};
  const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : d; };
  return { auto: t.auto !== false, max: num(t.max, 1, 10, DEFAULTS.max), keep: num(t.keep, 10, 5000, DEFAULTS.keep), keepMB: num(t.keepMB, 50, 20000, DEFAULTS.keepMB) };
}
function setSettings(root, patch) {
  const f = path.join(root, '.agents', 'local.json');
  const l = readJson(f, {}) || {};
  l.trace = { ...(l.trace || {}), ...patch };
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, `${JSON.stringify(l, null, 2)}\n`);
  return settings(root);
}

// ───────── git: 바뀐 줄 ─────────

const git = (dir, args) => {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 20000 });
  return r.status === 0 ? r.stdout : null;
};
const line1 = (s) => (s == null ? '' : String(s).trim().split('\n')[0]);

/** 기본 브랜치 이름 (origin/HEAD → main · master · develop 중 있는 것) */
function defaultBranch(dir) {
  const o = line1(git(dir, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']));
  if (o) return o;
  for (const b of ['main', 'master', 'develop']) if (git(dir, ['rev-parse', '--verify', '--quiet', b]) != null) return b;
  return '';
}

/** 통합 diff(-U0) → { 파일(repo 맨 위 기준): [바뀐 줄] } */
function parseDiff(text) {
  const out = {};
  let cur = null;
  for (const l of String(text || '').split('\n')) {
    if (l.startsWith('+++ ')) { const p = l.slice(4).trim(); cur = p === '/dev/null' ? null : p.replace(/^b\//, ''); if (cur && !out[cur]) out[cur] = []; continue; }
    const m = cur && l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (m) { const a = Number(m[1]); const n = m[2] === undefined ? 1 : Number(m[2]); for (let i = 0; i < n; i++) out[cur].push(a + i); }
  }
  for (const k of Object.keys(out)) if (!out[k].length) delete out[k];
  return out;
}

/**
 * 폴더(repo 또는 그 안)의 바뀐 줄. 반환 null(git 아님) | { top, rel(폴더의 repo 안 위치), branch, commit, base, against, dirty, files: { 폴더 기준 경로: [줄] }, key(바뀐 내용 지문) }
 * 기준: 기본 브랜치가 아니면 갈라진 곳(merge-base)부터 지금 작업 폴더까지. 기본 브랜치 위면 커밋 안 한 것, 그것도 없으면 마지막 커밋
 */
function changes(dir) {
  const top = line1(git(dir, ['rev-parse', '--show-toplevel']));
  if (!top) return null;
  const branch = line1(git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']));
  const commit = line1(git(dir, ['rev-parse', '--short', 'HEAD']));
  const dirty = !!String(git(dir, ['status', '--porcelain', '--untracked-files=normal']) || '').trim();
  const def = defaultBranch(dir);
  let base = '';
  let against = '';
  const onDefault = def && (def === branch || def.replace(/^origin\//, '') === branch);
  if (def && !onDefault) { base = line1(git(dir, ['merge-base', def, 'HEAD'])); against = def; }
  if (!base && dirty) { base = 'HEAD'; against = '커밋 안 한 것'; }
  if (!base && git(dir, ['rev-parse', '--verify', '--quiet', 'HEAD~1']) != null) { base = 'HEAD~1'; against = '마지막 커밋'; }
  const diff = base ? git(dir, ['diff', '-U0', '--no-color', '--no-ext-diff', '--no-renames', base, '--']) || '' : '';
  const all = parseDiff(diff);
  // 아직 git 에 없는 새 파일: 전부 바뀐 줄
  const untracked = String(git(dir, ['ls-files', '--others', '--exclude-standard', '--full-name', '--', top]) || '').split('\n').filter(Boolean);
  for (const f of untracked) {
    if (all[f]) continue;
    let n = 0;
    try { const st = fs.statSync(path.join(top, f)); if (st.size > 2 * 1024 * 1024) continue; n = fs.readFileSync(path.join(top, f), 'utf8').split('\n').length; } catch { continue; }
    all[f] = Array.from({ length: n }, (_, i) => i + 1);
  }
  const rel = path.relative(fs.realpathSync(top), fs.realpathSync(dir)).split(path.sep).join('/');
  const files = {};
  for (const [f, lines] of Object.entries(all)) {
    if (rel && !f.startsWith(`${rel}/`)) continue;
    files[rel ? f.slice(rel.length + 1) : f] = lines;
  }
  const key = require('crypto').createHash('sha1').update(`${commit}\n${diff}\n${untracked.join('\n')}`).digest('hex').slice(0, 16);
  return { top, rel, branch, commit, base: base === 'HEAD' || base === 'HEAD~1' ? base : line1(git(dir, ['rev-parse', '--short', base])), against, dirty, files, key };
}

/** 기록에 바뀐 줄 붙이기: files[src].changed · meta.git · meta.changed { files, lines, run } (run = 실행된 바뀐 줄) */
function annotate(bundle, dir) {
  let ch = null;
  try { ch = dir ? changes(dir) : null; } catch { ch = null; }
  if (!ch) return bundle;
  const ran = new Map();
  for (const s of (bundle.trace && bundle.trace.steps) || []) if (s.k === 'line' && s.src) { if (!ran.has(s.src)) ran.set(s.src, new Set()); ran.get(s.src).add(s.ln); }
  let files = 0; let lines = 0; let run = 0; // 기록에 든 파일 기준
  for (const [src, f] of Object.entries(bundle.files || {})) {
    const lns = ch.files[f.path];
    if (!lns || !lns.length) continue;
    f.changed = lns;
    files += 1; lines += lns.length;
    const r = ran.get(src);
    if (r) run += lns.filter((n) => r.has(n)).length;
  }
  bundle.meta.git = { branch: ch.branch, commit: ch.commit, base: ch.base, against: ch.against, dirty: ch.dirty, key: ch.key };
  // lines = 이 폴더의 바뀐 줄 전부 (기록에 안 든 파일 포함: 안 돈 바뀐 코드도 보이게) · files = 그중 기록에 든 파일 수
  const total = Object.values(ch.files).reduce((n, l) => n + l.length, 0);
  bundle.meta.changed = { files, lines: Math.max(lines, total), run, repoFiles: Object.keys(ch.files).length };
  return bundle;
}

// ───────── 목록 ─────────

function summaryOf(b) {
  const st = (b.trace && b.trace.steps) || [];
  return { calls: st.filter((s) => s.call).length, sql: st.filter((s) => s.k === 'sql').reduce((n, s) => n + ((s.x && s.x.qs) || []).length, 0), net: st.filter((s) => s.k === 'net').length, ex: st.filter((s) => s.k === 'ex').length };
}
/** 묶음 → 목록 한 줄 */
function entryOf(root, file, b) {
  const m = b.meta || {};
  let size = 0;
  try { size = fs.statSync(file).size; } catch { /* 없음 */ }
  return {
    rel: relOf(root, file), title: m.title || path.basename(file, '.json'), at: m.at || null, mode: m.mode || '', lang: m.lang || '', repo: m.repo || '', entry: m.entry || (m.request ? `${m.request.method} ${m.request.url}` : ''),
    origin: m.origin || { from: 'manual' }, git: m.git || null, changed: m.changed || null, counts: summaryOf(b), truncated: !!(b.trace && b.trace.truncated),
    status: m.response ? (m.response.status || m.response.error || null) : null, size,
    ...(Array.isArray(m.req) && m.req.length ? { req: m.req } : {}),
    ...(tpOf(b) ? { tp: tpOf(b) } : {}),
  };
}

// ───────── 여러 서버 흐름 (W3C traceparent) ─────────
// 기록기는 나가는 로컬 호출에 traceparent 를 붙이고(net 단계 x.tp { trace, span }) 들어온 요청의 것을 읽는다(trace.tp.in [{ trace, parent, method, path, i, t }]).
// 목록에는 줄여서 둔다: tp { id(흐름), in: [{ trace, parent, method, path }], out: [{ span, method, path }] }

const pathOf = (u) => { try { return new URL(String(u), 'http://x').pathname; } catch { return String(u || '').split('?')[0]; } };
function tpOf(b) {
  const t = (b && b.trace) || {};
  const m = (b && b.meta) || {};
  const tp = t.tp || {};
  const id = String(m.flow || tp.id || '');
  const ins = (Array.isArray(tp.in) ? tp.in : []).slice(0, 50).map((x) => ({ trace: String(x.trace || ''), parent: x.parent || null, method: String(x.method || ''), path: pathOf(x.path) }));
  const out = (t.steps || []).filter((s) => s.k === 'net' && s.x && s.x.tp && s.x.tp.span).slice(0, 200).map((s) => ({ span: s.x.tp.span, trace: s.x.tp.trace || '', method: String(s.x.method || ''), path: pathOf(s.x.url) }));
  if (!/^[0-9a-f]{32}$/.test(id) && !ins.length && !out.length) return null;
  return { id: /^[0-9a-f]{32}$/.test(id) ? id : '', in: ins, out };
}

/**
 * 목록 항목들 → 흐름 [{ id, items: [{ rel, repo, title, at, parent(부른 기록 rel | null), via(이은 호출 「GET /x」), how('헤더' | '주소') }] }] (기록이 둘 이상인 흐름만, 시간순)
 * 잇는 법: ① 들어온 요청의 parent 가 다른 기록이 보낸 호출의 span 과 같다 (traceparent) ② 헤더가 없으면 같은 흐름 안에서 보낸 호출과 들어온 요청의 메서드 · 경로가 같다
 */
function flows(entries) {
  const by = new Map();
  for (const e of entries || []) {
    if (!e.tp) continue;
    const ids = new Set([e.tp.id, ...e.tp.in.map((x) => x.trace), ...e.tp.out.map((x) => x.trace)].filter(Boolean));
    for (const id of ids) { if (!by.has(id)) by.set(id, []); if (!by.get(id).includes(e)) by.get(id).push(e); }
  }
  const out = [];
  const seen = new Set();
  for (const [id, list] of by) {
    if (list.length < 2) continue;
    const key = list.map((e) => e.rel).sort().join('|');
    if (seen.has(key)) continue; // 같은 기록 묶음이 다른 id 로 또 잡힌 것
    seen.add(key);
    const items = [...list].sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))).map((e) => {
      let parent = null; let via = ''; let how = '';
      for (const inn of e.tp.in) {
        const p = inn.parent && list.find((o) => o !== e && o.tp.out.some((x) => x.span === inn.parent));
        if (p) { parent = p.rel; via = `${inn.method} ${inn.path}`.trim(); how = '헤더'; break; }
      }
      if (!parent) {
        for (const inn of e.tp.in) {
          const p = list.find((o) => o !== e && o.tp.out.some((x) => x.method === inn.method && x.path === inn.path));
          if (p) { parent = p.rel; via = `${inn.method} ${inn.path}`.trim(); how = '주소'; break; }
        }
      }
      return { rel: e.rel, repo: e.repo, title: e.title, at: e.at, lang: e.lang, parent, via, how };
    });
    out.push({ id, items });
  }
  return out;
}
function walk(base) {
  const out = [];
  (function w(d) {
    let es = [];
    try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'tmp') w(p); } else if (e.name.endsWith('.json') && d !== base) out.push(p);
    }
  })(base);
  return out;
}
const sortNew = (a, b) => String(b.at || '').localeCompare(String(a.at || '')) || String(b.rel).localeCompare(String(a.rel));

/** 목록 (새것 먼저). 색인이 묶음 파일과 어긋나면 다시 만든다 */
function index(root) {
  const base = baseOf(root);
  const files = walk(base);
  const have = new Set(files.map((f) => relOf(root, f)));
  let idx = readJson(path.join(base, 'index.json'), null);
  const ok = Array.isArray(idx) && idx.length === have.size && idx.every((e) => e && have.has(e.rel));
  if (!ok) {
    const old = new Map((Array.isArray(idx) ? idx : []).filter((e) => e && have.has(e.rel)).map((e) => [e.rel, e]));
    idx = files.map((f) => old.get(relOf(root, f)) || (() => { const b = readJson(f, null); return b && b.meta ? entryOf(root, f, b) : null; })()).filter(Boolean);
    writeIndex(root, idx);
  }
  const pins = new Set(readJson(path.join(base, 'pins.json'), []) || []);
  return idx.map((e) => ({ ...e, pin: pins.has(e.rel) })).sort(sortNew);
}
function writeIndex(root, idx) {
  const base = baseOf(root);
  fs.mkdirSync(base, { recursive: true });
  const tmp = path.join(base, `.index-${process.pid}.json`);
  fs.writeFileSync(tmp, JSON.stringify([...idx].sort(sortNew)));
  fs.renameSync(tmp, path.join(base, 'index.json'));
}

/** 새 기록을 목록에 더하고 보관 상한을 넘은 옛 기록을 지운다 → 지운 수 */
function added(root, file, bundle) {
  const idx = index(root).filter((e) => e.rel !== relOf(root, file)).map(({ pin, ...e }) => e);
  idx.push(entryOf(root, file, bundle));
  writeIndex(root, idx);
  return prune(root).removed;
}

/** 보관 정리: 핀 없는 기록을 오래된 것부터, 건수 · 크기 상한 안으로. 반환 { removed, kept, bytes } */
function prune(root, s = settings(root)) {
  const list = index(root);
  const keep = [];
  const drop = [];
  let n = 0; let bytes = 0;
  for (const e of list) { // 새것부터
    if (e.pin) { keep.push(e); continue; } // 핀 단 기록은 상한 건수 · 크기에 들지 않는다
    if (n >= s.keep || bytes + e.size > s.keepMB * 1024 * 1024) { drop.push(e); continue; }
    keep.push(e); n += 1; bytes += e.size;
  }
  for (const e of drop) {
    const f = path.join(baseOf(root), e.rel);
    try { fs.rmSync(f, { force: true }); } catch { /* 없음 */ }
    try { const d = path.dirname(f); if (d !== baseOf(root) && !fs.readdirSync(d).length) fs.rmdirSync(d); } catch { /* 남은 파일 */ }
  }
  if (drop.length) {
    writeIndex(root, keep.map(({ pin, ...e }) => e));
    const gone = new Set(drop.map((e) => e.rel));
    setPins(root, (readJson(path.join(baseOf(root), 'pins.json'), []) || []).filter((r) => !gone.has(r)));
  }
  return { removed: drop.length, kept: keep.length, bytes };
}

function setPins(root, list) {
  fs.mkdirSync(baseOf(root), { recursive: true });
  fs.writeFileSync(path.join(baseOf(root), 'pins.json'), JSON.stringify([...new Set(list)].sort()));
}
/** 핀 달기 · 떼기 (rel = 목록의 rel) */
function pin(root, rel, on) {
  if (!index(root).some((e) => e.rel === rel)) return false;
  const cur = readJson(path.join(baseOf(root), 'pins.json'), []) || [];
  setPins(root, on ? [...cur, rel] : cur.filter((r) => r !== rel));
  return true;
}

/** 목록의 rel → 묶음 파일 (보관소 밖이면 null) */
function fileOf(root, rel) {
  const base = baseOf(root);
  const f = path.resolve(base, String(rel || ''));
  if (!f.startsWith(base + path.sep) || !f.endsWith('.json') || /[\\/]\./.test(path.relative(base, f))) return null;
  return fs.existsSync(f) ? f : null;
}

module.exports = { DIR, DEFAULTS, baseOf, relOf, settings, setSettings, defaultBranch, parseDiff, changes, annotate, entryOf, tpOf, flows, index, added, prune, pin, fileOf };
