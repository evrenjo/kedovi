// 자동 기록: 리뷰 · 테스트가 끝나면 바뀐 코드가 지나는 테스트를 몇 건 골라 뒤에서 기록한다 (kedovi trace auto). 모델 호출 없음. Node 기본 모듈만
/*
 * kedovi trace auto                      상태 (켜짐 · 건수 · 진행 중)
 * kedovi trace auto on|off               켜기 · 끄기 (이 PC, 기본 켬). 끄면 훅 · 리뷰가 부르지 않는다
 * kedovi trace auto run [--from review|test|done] [--req <요청 번호>] [--max 3] [--cwd <폴더>] [--repo <이름>] [--dry-run] [--wait]
 *   --req: 그 요청의 커밋이 바꾼 코드로 고르고(없으면 지금 git 차이) 기록에 요청 번호를 붙인다. 요청을 완료로 닫을 때 kedovi requests 가 --from done 으로 부른다
 *   고르기: 워크스페이스 코드 repo 마다 git 차이(store.changes) → 바뀐 테스트 파일의 바뀐 테스트 > 바뀐 소스 이름이 든 테스트 파일 (이름 짝 · 바뀐 함수 이름을 부르는 테스트 먼저)
 *   같은 바뀐 내용(지문) · 같은 테스트는 다시 기록하지 않는다 (auto-done.json). 한 번에 하나만 돌고(auto.lock), 도는 중에 또 부르면 끝난 뒤 한 번 더 본다
 *   기본은 떼어 낸 프로세스로 돌고 바로 끝난다 (--wait = 이 자리에서). 기록 로그 = .agents/traces/auto.log
 *   --cwd: 팀원 worktree 처럼 repo 의 다른 작업 폴더면 그 폴더의 차이를 본다
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const store = require('./store');

const SKIP = new Set(['.git', 'node_modules', 'build', 'target', 'out', '.gradle', '.idea', 'bin', 'dist', '.next', '.venv', 'venv', '__pycache__', 'coverage']);
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function filesUnder(dir, re, out = [], depth = 0) {
  if (depth > 14 || out.length > 5000) return out;
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    if (e.isDirectory()) { if (!SKIP.has(e.name) && !e.name.startsWith('.')) filesUnder(path.join(dir, e.name), re, out, depth + 1); } else if (re.test(e.name)) out.push(path.join(dir, e.name));
  }
  return out;
}

/** 바뀐 줄에서 부른 · 정의한 함수 이름들 (테스트가 그 이름을 부르면 먼저 고른다) */
function namesIn(text, lines) {
  const src = text.split('\n');
  const out = new Set();
  const skip = /^(if|for|while|switch|catch|return|function|super|this|new|print|assert|expect|describe|it|test|def|class)$/;
  // 바뀐 줄을 품은 함수 이름 (위로 올라가며 첫 선언)
  const DECL = /^\s*(?:(?:async\s+)?def\s+([A-Za-z_]\w*)|(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:export\s+)?(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(|(?:(?:public|protected|private|static|final|synchronized|override|suspend|open|internal)\s+)*(?:fun\s+|[\w<>[\],.?]+\s+)([A-Za-z_]\w*)\s*\([^;]*$)/;
  for (const n of lines) {
    for (let k = n - 1; k >= Math.max(0, n - 200); k--) {
      const m = String(src[k] || '').match(DECL);
      const name = m && (m[1] || m[2] || m[3] || m[4]);
      if (name && !skip.test(name)) { out.add(name); break; }
    }
  }
  for (const n of lines) for (const m of String(src[n - 1] || '').matchAll(/([A-Za-z_$][\w$]{2,})\s*\(/g)) if (!skip.test(m[1])) out.add(m[1]);
  return out;
}

// ───────── 언어별 테스트 찾기 ─────────
// 언어마다: 소스 파일 · 테스트 파일 · 테스트 목록 · 「이 파일이 저 파일을 쓰나」. 고르기는 공통(pick):
//   1. 바뀐 테스트 파일이면 바뀐 줄이 든 테스트 (30점)
//   2. 바뀐 소스를 쓰는 테스트 → 없거나 적으면 그 소스를 쓰는 소스를 따라 올라가며(서비스 ← 라우터 ← 앱, 4단계까지) 그것을 쓰는 테스트
//      점수 = 거리(가까울수록) + 이름 짝(OrderService ↔ OrderServiceTest) + 바뀐 함수를 부름 + 이름 낱말 겹침(order ↔ test_place_order)

function endOf(lines, start) { // 중괄호로 함수 끝 (대략)
  let depth = 0; let seen = false;
  for (let k = start; k < lines.length; k++) {
    for (const ch of lines[k]) { if (ch === '{') { depth++; seen = true; } else if (ch === '}') depth--; }
    if (seen && depth <= 0) return k + 1;
  }
  return lines.length;
}
const words = (s) => new Set(String(s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9가-힣]+/).filter((w) => w.length >= 3 && !/^(test|tests|spec|src|main|java|kotlin|app|lib|index|the|and|should|when|returns?)$/.test(w)).map((w) => w.replace(/(ies|s)$/, (m) => (m === 'ies' ? 'y' : ''))));

const JAVA = {
  src: /\.(java|kt)$/,
  isTest: (rel) => /(^|\/)src\/test\//.test(rel) || /(Test|Tests|IT|Spec)\.(java|kt)$/.test(rel),
  stem: (rel) => path.basename(rel).replace(/\.(java|kt)$/, ''),
  tests(file, text) {
    const out = [];
    const lines = text.split('\n');
    const isKt = file.endsWith('.kt');
    for (let i = 0; i < lines.length; i++) {
      if (!/^\s*@(Test|ParameterizedTest|RepeatedTest)\b/.test(lines[i])) continue;
      for (let j = i + 1; j < Math.min(lines.length, i + 8); j++) {
        const m = isKt ? lines[j].match(/\bfun\s+([A-Za-z_]\w*)\s*\(/) : lines[j].match(/\bvoid\s+([A-Za-z_]\w*)\s*\(/);
        if (m) { out.push({ name: m[1], line: j + 1, end: endOf(lines, j) }); break; }
        if (isKt && /\bfun\s+`/.test(lines[j])) break; // 백틱 이름은 기록기가 못 찾는다
      }
    }
    return out;
  },
  uses: (fromText, toRel) => new RegExp(`\\b${esc(JAVA.stem(toRel))}\\b`).test(fromText),
  id: (dir, file, t) => `${JAVA.stem(file)}#${t.name}`,
};

const PY = {
  src: /\.py$/,
  isTest: (rel) => /^(test_.*|.*_test)\.py$/.test(path.basename(rel)) || /(^|\/)conftest\.py$/.test(rel),
  stem: (rel) => path.basename(rel, '.py'),
  tests(file, text) {
    const out = [];
    const lines = text.split('\n');
    let cls = null; let clsIndent = -1;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const ind = l.match(/^\s*/)[0].length;
      if (cls && l.trim() && ind <= clsIndent) cls = null;
      const c = l.match(/^(\s*)class\s+(Test\w*)\b/);
      if (c) { cls = c[2]; clsIndent = c[1].length; continue; }
      const f = l.match(/^(\s*)(?:async\s+)?def\s+(test\w*)\s*\(/);
      if (!f) continue;
      let end = lines.length;
      for (let k = i + 1; k < lines.length; k++) if (lines[k].trim() && lines[k].match(/^\s*/)[0].length <= f[1].length && !/^\s*[)#@]/.test(lines[k])) { end = k; break; }
      out.push({ name: cls && f[1].length > clsIndent ? `${cls}::${f[2]}` : f[2], line: i + 1, end });
    }
    return out;
  },
  uses(fromText, toRel) {
    const mod = PY.stem(toRel) === '__init__' ? path.basename(path.dirname(toRel)) : PY.stem(toRel);
    return new RegExp(`(^|\\n)\\s*(from\\s+[\\w.]*\\b${esc(mod)}\\b[\\w.]*\\s+import|from\\s+[\\w.]+\\s+import\\s+[^\\n]*\\b${esc(mod)}\\b|import\\s+[\\w.]*\\b${esc(mod)}\\b)`).test(fromText);
  },
  id: (dir, file, t) => `${path.relative(dir, file).split(path.sep).join('/')}::${t.name}`,
};

const JS = {
  src: /\.([cm]?[jt]sx?|vue|svelte)$/,
  isTest: (rel) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(rel) || /(^|\/)(__tests__|e2e)\//.test(rel),
  stem: (rel) => path.basename(rel).replace(/\.([cm]?[jt]sx?|vue|svelte)$/, ''),
  tests(file, text) {
    const out = [];
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^\s*(?:it|test)(?:\.only)?\s*\(\s*(['"`])((?:(?!\1)[^\\]|\\.)+)\1/);
      if (!m || m[1] === '`' && m[2].includes('${')) continue;
      out.push({ name: m[2], line: i + 1, end: endOf(lines, i) });
    }
    return out;
  },
  uses(fromText, toRel) {
    const stem = JS.stem(toRel) === 'index' ? path.basename(path.dirname(toRel)) : JS.stem(toRel);
    return new RegExp(`(from|require\\(|import\\()\\s*['"][^'"]*[/'"@]${esc(stem)}(\\.[\\w]+)?(/index)?['"]`).test(fromText);
  },
  id: (dir, file, t) => `${path.relative(dir, file).split(path.sep).join('/')}::${t.name}`,
};

/** 공통 고르기 → [{ id, score, why }] */
function pick(dir, ch, L) {
  const changed = Object.keys(ch.files).filter((f) => L.src.test(f) && !/\.d\.ts$/.test(f));
  if (!changed.length) return [];
  const all = filesUnder(dir, L.src).map((f) => path.relative(dir, f).split(path.sep).join('/')).filter((f) => !/\.d\.ts$/.test(f));
  const cache = new Map();
  const text = (rel) => { if (!cache.has(rel)) cache.set(rel, read(path.join(dir, rel))); return cache.get(rel); };
  const testFiles = all.filter(L.isTest);
  const srcFiles = all.filter((f) => !L.isTest(f));
  const out = [];
  for (const rel of changed) {
    const t0 = text(rel);
    if (L.isTest(rel)) { // 바뀐 테스트
      const ls = ch.files[rel];
      for (const t of L.tests(path.join(dir, rel), t0)) if (ls.some((n) => n >= t.line - 3 && n <= t.end)) out.push({ id: L.id(dir, path.join(dir, rel), t), score: 30, why: `바뀐 테스트 ${t.name}` });
      continue;
    }
    const names = namesIn(t0, ch.files[rel]);
    const key = words(`${rel} ${[...names].join(' ')}`);
    let frontier = [rel];
    const seen = new Set(frontier);
    let found = 0;
    for (let depth = 0; depth < 4 && frontier.length && found < 6; depth++) {
      for (const tf of testFiles) {
        const tt = text(tf);
        const via = frontier.find((f) => L.uses(tt, f));
        if (!via) continue;
        const pair = depth === 0 && L.stem(tf).replace(/^test_|_test$|(Test|Tests|IT|Spec)$|\.(test|spec)$/g, '') === L.stem(rel);
        const tl = tt.split('\n');
        for (const t of L.tests(path.join(dir, tf), tt)) {
          const body = tl.slice(t.line - 1, t.end).join('\n');
          const calls = [...names].filter((n) => new RegExp(`\\b${esc(n)}\\s*\\(`).test(body)).length;
          const tw = words(`${t.name} ${body}`);
          const overlap = [...key].filter((w) => tw.has(w)).length;
          out.push({ id: L.id(dir, path.join(dir, tf), t), score: 10 - depth * 2 + (pair ? 6 : 0) + Math.min(calls, 4) * 3 + Math.min(overlap, 4) * 2, why: depth ? `${L.stem(rel)} 를 ${L.stem(via)} 거쳐 쓰는 테스트` : `${L.stem(rel)} 를 쓰는 테스트` });
          found += 1;
        }
      }
      // 한 단계 위: 지금 단계를 쓰는 소스
      const next = [];
      for (const sf of srcFiles) { if (seen.has(sf) || next.length > 60) continue; if (frontier.some((f) => L.uses(text(sf), f))) { next.push(sf); seen.add(sf); } }
      frontier = next;
    }
  }
  return out;
}
const javaCandidates = (dir, ch) => pick(dir, ch, JAVA);
const pyCandidates = (dir, ch) => pick(dir, ch, PY);
const jsCandidates = (dir, ch) => pick(dir, ch, JS);

/** 워크스페이스 repo 마다 고른 테스트 → [{ repo, dir, lang, id, score, why, key }] (점수 높은 것 먼저) */
/**
 * 요청(장부 #번호)의 커밋들이 바꾼 줄 → store.changes 와 같은 모양 { files: { 폴더 기준 경로: [줄] }, key } (커밋이 없으면 null)
 * 줄 번호는 커밋마다의 것이라 뒤 커밋이 줄을 밀었으면 조금 어긋난다. 테스트 고르기(어느 테스트 파일 · 함수인가)에는 충분하다
 */
function reqChanges(root, ws, r, pdir, req) {
  let R;
  try { R = require(path.join(__dirname, '..', '..', 'core', 'lib', 'reqlinks.js')); } catch { return null; }
  const commits = R.commitsOf(root, r, req);
  if (!commits.length) return null;
  const g = (args) => { const x = spawnSync('git', ['-C', r.dir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 20000 }); return x.status === 0 ? x.stdout : ''; };
  const top = g(['rev-parse', '--show-toplevel']).trim();
  let rel = '';
  try { rel = path.relative(fs.realpathSync(top), fs.realpathSync(pdir)).split(path.sep).join('/'); } catch { /* 같은 폴더 */ }
  if (rel.startsWith('..')) rel = path.relative(r.dir, pdir).split(path.sep).join('/'); // worktree: repo 안의 같은 자리
  const files = {};
  for (const c of commits) {
    for (const [f, lines] of Object.entries(store.parseDiff(g(['show', '-U0', '--no-color', '--no-ext-diff', '--no-renames', '--format=', c.sha])))) {
      if (rel && !f.startsWith(`${rel}/`)) continue;
      const k = rel ? f.slice(rel.length + 1) : f;
      if (!fs.existsSync(path.join(pdir, k))) continue; // 그 뒤 지워진 파일
      files[k] = [...new Set([...(files[k] || []), ...lines])].sort((a, b) => a - b);
    }
  }
  return { files, key: `req${req}:${commits.map((c) => c.short).join('.')}`.slice(0, 120) };
}

function candidates(root, { cwd = null, repo = null, req = null } = {}) {
  const T = require('./trace');
  let ws = null;
  try { ws = require(path.join(__dirname, '..', '..', 'core', 'lib', 'workspace.js')).load(root); } catch { return []; }
  const out = [];
  // --cwd 가 repo 의 다른 작업 폴더(worktree)면 그 폴더를 본다
  const common = (d) => { const r = spawnSync('git', ['-C', d, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : ''; };
  const top = (d) => { const r = spawnSync('git', ['-C', d, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : ''; };
  const cwdTop = cwd ? top(cwd) : '';
  const cwdCommon = cwdTop ? common(cwdTop) : '';
  for (const r of ws.repos || []) {
    if (!r.dir || !fs.existsSync(r.dir) || r.kind === 'docs' || (repo && r.name !== repo)) continue;
    let dir = r.dir;
    if (cwdCommon && common(r.dir) === cwdCommon) dir = cwdTop;
    const lang = T.dirLang(dir);
    if (!lang) continue;
    const pdir = lang === 'node' ? T.jsDir(dir) || dir : dir;
    const ch = (req && reqChanges(root, ws, r, pdir, Number(req))) || store.changes(pdir);
    if (!ch || !Object.keys(ch.files).length) continue;
    const list = lang === 'java' ? javaCandidates(pdir, ch) : lang === 'python' ? pyCandidates(pdir, ch) : jsCandidates(pdir, ch);
    const seen = new Set();
    for (const c of list.sort((a, b) => b.score - a.score)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push({ repo: r.name, dir, lang, id: c.id, score: c.score, why: c.why, key: `${r.name}:${ch.key}:${c.id}` });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// ───────── 돌리기 ─────────

const lockOf = (root) => path.join(store.baseOf(root), 'auto.lock');
const doneOf = (root) => path.join(store.baseOf(root), 'auto-done.json');
const logOf = (root) => path.join(store.baseOf(root), 'auto.log');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
function running(root) {
  try { const l = JSON.parse(fs.readFileSync(lockOf(root), 'utf8')); return l.pid && alive(l.pid) ? l : null; } catch { return null; }
}
function log(root, msg) {
  try { fs.mkdirSync(store.baseOf(root), { recursive: true }); fs.appendFileSync(logOf(root), `${new Date().toISOString()} ${msg}\n`); } catch { /* 기록 실패 */ }
}

/** 이 자리에서 고르고 차례로 기록 → 기록한 수 */
function runHere(root, opts) {
  const base = store.baseOf(root);
  fs.mkdirSync(base, { recursive: true });
  const cur = running(root);
  if (cur && cur.pid !== process.pid) { // 도는 중: 끝나면 한 번 더 보게 표시만
    try { fs.writeFileSync(path.join(base, 'auto.again'), opts.from || ''); } catch { /* 표시 실패 */ }
    return -1;
  }
  fs.writeFileSync(lockOf(root), JSON.stringify({ pid: process.pid, at: new Date().toISOString(), from: opts.from || '' }));
  let n = 0;
  try {
    for (let round = 0; round < 3; round++) {
      try { fs.rmSync(path.join(base, 'auto.again'), { force: true }); } catch { /* 없음 */ }
      const s = store.settings(root);
      const max = Number(opts.max) || s.max;
      let done = [];
      try { done = JSON.parse(fs.readFileSync(doneOf(root), 'utf8')); } catch { /* 처음 */ }
      const doneSet = new Set(done);
      const picks = candidates(root, { cwd: opts.cwd, repo: opts.repo, req: opts.req }).filter((c) => !doneSet.has(c.key)).slice(0, max);
      if (!picks.length) { log(root, `${opts.from || '직접'}: 새로 기록할 테스트 없음`); }
      for (const c of picks) {
        log(root, `${opts.from || '직접'}: ${c.repo} ${c.id} (${c.why}) 기록 시작`);
        // 뒤에서 도는 기록이라 우선순위를 낮춘다 (사람이 돌리는 빌드 · 시험을 밀어내지 않게). nice 가 없는 곳(Windows)은 그대로
        const traceArgs = [path.join(__dirname, 'trace.js'), 'run', '--test', c.id, '--dir', c.dir, '--timeout', String(opts.timeout || 600)];
        const heavy = path.join(__dirname, '..', '..', 'core', 'bin', 'heavy.js');
        let argv = [...(process.platform === 'win32' ? [process.execPath] : ['nice', '-n', '10', process.execPath]), ...traceArgs];
        // 요청을 닫을 때의 기록은 급하지 않다: 무거운 시험 줄(kedovi heavy)에 서서 다른 시험 · 빌드와 겹치지 않게
        const queued = opts.from === 'done' && fs.existsSync(heavy);
        if (queued) argv = [process.execPath, heavy, 'run', '--name', '실행 흐름 자동 기록', '--no-mise', '--', ...argv];
        const r = spawnSync(argv[0], argv.slice(1), {
          cwd: root, encoding: 'utf8', timeout: (Number(opts.timeout) || 600) * 1000 + (queued ? 1800000 : 60000), maxBuffer: 32 * 1024 * 1024,
          env: { ...process.env, KEDOVI_TRACE_ORIGIN: JSON.stringify({ from: opts.from || 'manual', why: c.why, test: c.id }), ...(opts.req ? { KEDOVI_TRACE_REQ: String(opts.req) } : {}) },
        });
        const out = `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n').slice(-6).join(' | ');
        log(root, `  → ${r.status === 0 ? '됨' : `실패(${r.status})`}: ${out}`);
        if (r.status === 0) n += 1;
        done.push(c.key); // 실패해도 같은 내용은 다시 돌리지 않는다 (코드가 바뀌면 지문이 바뀐다)
      }
      fs.writeFileSync(doneOf(root), JSON.stringify(done.slice(-500)));
      if (!fs.existsSync(path.join(base, 'auto.again'))) break;
    }
  } finally {
    try { const l = JSON.parse(fs.readFileSync(lockOf(root), 'utf8')); if (l.pid === process.pid) fs.rmSync(lockOf(root), { force: true }); } catch { /* 없음 */ }
  }
  return n;
}

/** 떼어 낸 프로세스로 (훅 · 리뷰가 기다리지 않게) */
function runDetached(root, opts) {
  const args = [__filename, 'detached', JSON.stringify({ root, opts })];
  const child = spawn(process.execPath, args, { cwd: root, detached: true, stdio: 'ignore' });
  child.unref();
}

/** 이 워크스페이스에서 trace 팩이 켜져 있나 (workspace.json packs. 워크스페이스 밖이면 켜진 것으로 본다) */
function packOn(root) {
  try { const w = JSON.parse(fs.readFileSync(path.join(root, 'workspace.json'), 'utf8')); return !Array.isArray(w.packs) || w.packs.includes('trace'); } catch { return true; }
}

function main(root, args, opts) {
  const sub = args[0];
  const s = store.settings(root);
  if (!sub || sub === 'status') {
    const cur = running(root);
    // 팩이 꺼져 있으면 훅이 등록되지 않아 설정이 켜져 있어도 아무것도 기록되지 않는다
    if (!packOn(root)) {
      console.log(`자동 기록: 동작 안 함 (trace 팩이 꺼져 있어 훅이 등록되지 않았습니다. 이 PC 설정은 ${s.auto ? '켜짐' : '꺼짐'})`);
      console.log('켜기: kedovi upgrade --add trace (팀 설정 workspace.json 이 바뀝니다) · 손으로 한 건: kedovi trace run --test <테스트>');
      return;
    }
    console.log(`자동 기록: ${s.auto ? '켜짐' : '꺼짐'} (리뷰 · 테스트가 끝나면 바뀐 코드의 테스트 ${s.max}건까지) · 보관 ${s.keep}건 · ${s.keepMB}MB${cur ? ` · 지금 기록 중 (${cur.from || '직접'})` : ''}`);
    console.log(`로그: ${path.relative(root, logOf(root))} · 켜기 · 끄기: kedovi trace auto on|off · 지금 돌리기: kedovi trace auto run`);
    return;
  }
  if (sub === 'on' || sub === 'off') {
    store.setSettings(root, { auto: sub === 'on', ...(opts.max ? { max: Number(opts.max) } : {}) });
    console.log(sub === 'on' ? '✔ 자동 기록 켬: 리뷰 · 테스트가 끝나면 바뀐 코드의 테스트를 뒤에서 기록' : '✔ 자동 기록 끔');
    return;
  }
  if (sub !== 'run') { console.error('✖ 사용법: kedovi trace auto [on|off|run] [--from review|test|done] [--req <요청 번호>] [--max 3] [--dry-run] [--wait]'); process.exitCode = 1; return; }
  if (opts.from && !['review', 'test', 'done', 'manual'].includes(opts.from)) { console.error('✖ --from 은 review · test · done · manual'); process.exitCode = 1; return; }
  // 훅 · 리뷰가 부를 때(--from)는 꺼져 있으면 조용히 끝난다. 사람이 직접 부르면 꺼져 있어도 돈다
  if (opts.from && opts.from !== 'manual' && !s.auto) return;
  if (opts.dryRun) {
    const list = candidates(root, { cwd: opts.cwd, repo: opts.repo, req: opts.req });
    if (!list.length) { console.log('바뀐 코드가 지나는 테스트를 찾지 못했습니다 (git 차이 없음 · 테스트 없음)'); return; }
    for (const c of list.slice(0, Number(opts.max) || s.max)) console.log(`${c.repo} · ${c.id} · ${c.why}`);
    if (list.length > (Number(opts.max) || s.max)) console.log(`(후보 ${list.length}개 중 ${Number(opts.max) || s.max}개)`);
    return;
  }
  if (opts.wait) {
    const n = runHere(root, opts);
    if (n < 0) console.log('이미 기록 중입니다. 끝나면 한 번 더 봅니다');
    else console.log(`✔ 자동 기록 ${n}건. 보기: 문서 사이트 「테스트 › 디버깅 기록」 · kedovi trace list`);
    return;
  }
  runDetached(root, opts);
  console.log(`🎞 바뀐 코드의 테스트를 뒤에서 기록합니다 (${s.max}건까지). 보기: 문서 사이트 「테스트 › 디버깅 기록」 · kedovi trace list`);
}

if (require.main === module && process.argv[2] === 'detached') {
  try { const { root, opts } = JSON.parse(process.argv[3] || '{}'); runHere(root, opts || {}); } catch (e) { /* 조용히 */ }
}

module.exports = { main, packOn, reqChanges, candidates, namesIn, words, runHere, JAVA, PY, JS };
