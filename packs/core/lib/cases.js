// 시험 케이스 관리: 케이스 문서 · 관점표 · 대응표를 읽어 대상(기능 · API · 화면) → 케이스 → 자동 시험을 두 방향으로 대조하고 판정을 센다.
// kedovi cases (bin/cases.js) · 문서 사이트 「시험 케이스」(sitedb) · 커밋 전 알림(hooks/spec-commit.js)이 같이 쓴다. Node 기본 모듈만.
/*
 * 케이스 문서: 기획 문서(워크스페이스 docs-site/ · 기획 repo) 안의 md 표 중 머리에 「ID」 와 「케이스」 가 있는 것. _ 로 시작하는 파일(견본)은 뺀다
 *   칸: ID · 케이스 · 근거(대상 ID · 작업 번호 · API 경로 · 규격 장) · 관점 · 기대 · 우선 · 층 · 시험(선택) · 판정(선택, 수동 케이스)
 *   케이스 ID 머리말 = vars.cases.ids (기본 TC). ID 는 한 번 정하면 바꾸지 않는다
 * 관점표: 파일 이름이 「관점표」 로 시작하는 md 의 표. 머리 = 관점 | <대상 종류>… , 칸 = 필수 · 권장 · 해당 없음(이유). 분야 프로필이 관점표-<분야>.md 로 줄을 더한다
 * 대상 종류 ↔ ID 머리말 = vars.cases.targets (기본 기능=FN,API=API,화면=SCR)
 * 시험과 잇기 = vars.cases.link (쉼표, 기본 spec,map,auto)
 *   spec = 시험 코드에 케이스 ID (주석 · 이름 · 태그) · map = 대응표(파일 이름이 「대응표」 로 시작하는 md 의 「케이스 | 시험」 표, 또는 케이스 표의 「시험」 칸)
 *   auto = 코드에 ID 를 못 다는 프로젝트용 자동 근거: ① 근거의 API 경로를 부르는 시험 파일 ② 근거의 작업 번호(#123)가 든 커밋이 고친 시험 파일 ③ 화면 케이스는 화면 품질 점검
 * 판정 = 통과 · 실패 · 미실행 · 해당 없음. 시험 결과는 코드 repo 의 JUnit XML 보고서(Gradle · Maven · pytest · Jest · Vitest · Playwright). 건너뛴 시험 · 결과 없음 = 미실행
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const VERDICTS = ['통과', '실패', '미실행', '해당 없음'];
const BASE_VIEWS = ['정상', '입력 검증', '권한', '중복 제출', '빈 상태', '대량', '세션', '동시 수정', 'DB 전환 중', '외부 장애', '날짜 경계', '일부 실패', '동시 실행', '외부 응답 이상'];
// 바뀐 대상에는 관점표에 없어도 필수로 보는 관점 (배포 뒤에 자주 발견되는 것). 바꾸기: vars.cases.changedViews (쉼표, 'none' = 끔). 기능 · API 대상에만
const CHANGED_VIEWS = ['날짜 경계', '일부 실패', '동시 실행', '외부 응답 이상'];
const TEST_FILE = /(^|\/)(tests?|__tests__|androidTest|testing|e2e|cypress|playwright)\/|\.cy\.[jt]sx?$|[._-](test|spec)\.[a-z]+$|[a-z0-9](Test|Tests|IT)\.(java|kt|swift|cs|scala|php)$|[a-z0-9]Spec\.(kt|scala)$|_test\.(go|py|dart)$|(^|\/)test_[^/]*\.py$/;
const SKIP = new Set(['.git', 'node_modules', '.gradle', '.idea', '.venv', 'venv', '__pycache__', '.next', 'coverage', 'dist']);

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => String(s || '').replace(/\*\*|`/g, '').trim();

/** 설정 { ids: ['TC'], targets: { 기능: 'FN', … }, link: Set } */
function config(ws) {
  const c = ((ws && ws.vars) || {}).cases || {};
  const list = (v, d) => String(v === undefined || v === '' ? d : v).split(',').map((x) => x.trim()).filter(Boolean);
  const targets = {};
  for (const kv of list(c.targets, '기능=FN,API=API,화면=SCR')) { const [k, v] = kv.split('='); if (k && v) targets[k.trim()] = v.trim(); }
  const cv = String(c.changedViews === undefined ? '' : c.changedViews).trim();
  return { ids: list(c.ids, 'TC'), targets, link: new Set(list(c.link, 'spec,map,auto')), onCommit: String(c.onCommit || 'warn'), changedViews: cv === 'none' ? [] : cv ? list(cv, '') : CHANGED_VIEWS };
}

// ───────── md 표 ─────────

function splitRow(l) { return l.trim().replace(/^\|/, '').replace(/(?<!\\)\|\s*$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|')); }
/** md 의 표들 → [{ head: [칸], rows: [{ cells, line }] }] (코드 블록 안 제외) */
function tables(text) {
  const lines = String(text).split('\n');
  const out = [];
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { fence = !fence; continue; }
    if (fence || !/^\s*\|/.test(lines[i]) || !/^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) continue;
    const head = splitRow(lines[i]).map(norm);
    const rows = [];
    let j = i + 2;
    for (; j < lines.length && /^\s*\|/.test(lines[j]); j++) rows.push({ cells: splitRow(lines[j]), line: j + 1 });
    out.push({ head, rows });
    i = j - 1;
  }
  return out;
}

function listMd(dir, rel = '', out = []) {
  let es = [];
  try { es = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    if (e.name.startsWith('.') || SKIP.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) listMd(dir, r, out); else if (/\.md$/i.test(e.name)) out.push(r);
  }
  return out;
}

/** 기획 문서 원본들의 md [{ src, rel, text }] */
function docFiles(ws) {
  let S;
  try { S = require('./site'); } catch { return []; }
  const out = [];
  for (const d of S.docSources(ws)) for (const rel of listMd(d.dir)) out.push({ src: d.name, dir: d.dir, rel, text: read(path.join(d.dir, rel)) });
  return out;
}

const col = (head, ...names) => head.findIndex((h) => names.some((n) => h === n || h.startsWith(`${n} `) || h.startsWith(`${n}(`)));

/** 케이스 · 관점표 · 대응표 읽기 */
function readDocs(ws, cfg = config(ws)) {
  const idRe = new RegExp(`^(${cfg.ids.map(esc).join('|')})-[A-Z0-9][A-Z0-9-]*$`);
  const cases = [];
  const views = new Map(); // 관점 → { 종류: 필수 | 권장 | 해당 없음 }
  const maps = []; // { id, test }
  const dup = [];
  for (const f of docFiles(ws)) {
    const base = path.basename(f.rel);
    if (base.startsWith('_')) continue;
    for (const t of tables(f.text)) {
      if (/^관점표/.test(base) && t.head[0] === '관점') {
        for (const r of t.rows) {
          const v = norm(r.cells[0]);
          if (!v) continue;
          const cur = views.get(v) || {};
          t.head.slice(1).forEach((k, i) => { const c = norm(r.cells[i + 1]); cur[k] = /^필수/.test(c) ? '필수' : /^권장/.test(c) ? '권장' : /^해당\s*없음/.test(c) ? '해당 없음' : c || ''; });
          views.set(v, cur);
        }
        continue;
      }
      const iId = col(t.head, 'ID', '케이스 ID');
      const iCase = col(t.head, '케이스');
      const iTest = col(t.head, '시험', '자동 시험');
      if (/^대응표/.test(base) && iTest >= 0) {
        const k = iCase >= 0 && iCase !== iId ? (iId >= 0 ? iId : iCase) : iId;
        for (const r of t.rows) { const id = norm(r.cells[k]); if (idRe.test(id)) for (const x of norm(r.cells[iTest]).split(/<br>|,|;/).map((s) => s.trim()).filter(Boolean)) maps.push({ id, test: x.replace(/^`|`$/g, '') }); }
        continue;
      }
      if (iId < 0 || iCase < 0 || iId === iCase) continue;
      const get = (r, ...n) => { const i = col(t.head, ...n); return i >= 0 ? norm(r.cells[i]) : ''; };
      for (const r of t.rows) {
        const id = norm(r.cells[iId]);
        if (!idRe.test(id)) continue;
        if (cases.some((c) => c.id === id)) { dup.push(id); continue; }
        const c = { id, title: norm(r.cells[iCase]), basis: get(r, '근거'), view: get(r, '관점'), expect: get(r, '기대'), prio: get(r, '우선'), layer: get(r, '층'), test: get(r, '시험', '자동 시험'), manual: get(r, '판정', '결과'), src: f.src, rel: f.rel, line: r.line };
        if (c.test) for (const x of c.test.split(/<br>|,|;/).map((s) => s.trim().replace(/^`|`$/g, '')).filter(Boolean)) maps.push({ id, test: x });
        cases.push(c);
      }
    }
  }
  return { cases, views, maps, dup };
}

// ───────── 대상 ─────────

/** 대상 ID [{ id, kind, rel, src }] (동결 · 다음 스프린트 제외) */
function targetsOf(ws, cfg = config(ws)) {
  const pre = Object.values(cfg.targets);
  if (!pre.length) return [];
  let DR;
  try { DR = require('./docsref'); } catch { return []; }
  const re = DR.prefixRe(pre);
  const kindOf = (id) => Object.keys(cfg.targets).find((k) => id.startsWith(`${cfg.targets[k]}-`)) || '';
  const out = new Map();
  let S;
  try { S = require('./site'); } catch { return []; }
  for (const t of S.docSources(ws)) {
    for (const d of DR.listDocs(t.dir)) {
      if (path.basename(d.rel).startsWith('_')) continue;
      const frozen = !d.sheet && DR.isFrozen(d.text);
      for (const x of DR.defIdsIn(d, re)) if (!out.has(x.id) && !frozen && !x.later) out.set(x.id, { id: x.id, kind: kindOf(x.id), rel: d.rel, src: t.name });
    }
  }
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

// ───────── 시험 결과 (JUnit XML) ─────────

function walkFiles(dir, want, out = [], depth = 0) {
  if (depth > 12 || out.length > 3000) return out;
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP.has(e.name) && !(e.name.startsWith('.') && e.name !== '.pytest_cache')) walkFiles(p, want, out, depth + 1); } else if (want(p)) out.push(p);
  }
  return out;
}
const REPORT = /([\\/](test-results|surefire-reports|failsafe-reports|junit|reports?)[\\/].*\.xml$|[\\/](junit|TEST-|results)[^\\/]*\.xml$)/i;
const unxml = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** 코드 repo 들의 시험 결과 [{ repo, name, cls, file, verdict, at }] */
function results(repos) {
  const out = [];
  for (const r of repos) {
    if (!r.dir || !fs.existsSync(r.dir)) continue;
    for (const f of walkFiles(r.dir, (p) => REPORT.test(p))) {
      const x = read(f);
      if (!/<testcase\b/.test(x)) continue;
      let at = null;
      try { at = fs.statSync(f).mtime.toISOString(); } catch { /* 없음 */ }
      for (const m of x.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
        const attr = (k) => { const a = m[1].match(new RegExp(`\\b${k}="([^"]*)"`)); return a ? unxml(a[1]) : ''; };
        const body = m[3] || '';
        const verdict = /<(failure|error)\b/.test(body) ? '실패' : /<skipped\b/.test(body) ? '미실행' : '통과';
        out.push({ repo: r.name, name: attr('name'), cls: attr('classname'), file: attr('file'), verdict, at });
      }
    }
  }
  return out;
}

/** 시험 지정(「repo/경로::이름」 · 「클래스#메서드」 · 「경로」 · 「이름」) → 맞는 결과들 */
function resultsFor(spec, res) {
  const s = String(spec).trim();
  let file = ''; let name = '';
  if (s.includes('::')) { [file, name] = [s.split('::')[0], s.split('::').slice(1).join('::')]; } else if (/#/.test(s)) { [file, name] = s.split('#'); } else if (/[/\\.]/.test(s)) file = s; else name = s;
  const stem = file ? path.basename(file).replace(/\.[^.]+$/, '') : '';
  const lastName = name.split('::').pop();
  return res.filter((x) => {
    if (lastName && !(x.name === lastName || x.name.endsWith(` ${lastName}`) || x.name.endsWith(`.${lastName}`) || x.name.startsWith(`${lastName}(`) || x.name.split(' › ').pop() === lastName)) return false;
    if (stem && !(x.cls.split('.').pop() === stem || x.cls.endsWith(stem) || (x.file && x.file.replace(/\.[^.]+$/, '').endsWith(file.replace(/\.[^.]+$/, '').split('/').slice(-2).join('/'))) || x.cls.includes(stem.replace(/\.(test|spec)$/, '')))) return false;
    return true;
  });
}
/** 결과 여럿 → 하나 (실패 > 미실행 > 통과) */
function fold(list) {
  if (!list.length) return null;
  if (list.some((x) => x.verdict === '실패')) return '실패';
  if (list.some((x) => x.verdict === '미실행')) return '미실행';
  return '통과';
}

// ───────── 시험과 잇기 ─────────

function gitOut(dir, args) {
  try { return execFileSync('git', ['-C', dir, '-c', 'core.quotePath=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024, timeout: 20000 }); } catch { return ''; }
}
/** 시험 파일의 그 줄이 속한 시험 이름: 바로 아래(주석 · 애너테이션 · 태그 다음 줄) 선언을 먼저, 없으면 위로 가장 가까운 선언 */
function testNameAt(text, line) {
  const ls = String(text).split('\n');
  const decl = (l) => {
    let m = l.match(/^\s*(?:it|test)(?:\.\w+)?\s*\(\s*(['"`])((?:(?!\1).)+)\1/); if (m) return m[2];
    m = l.match(/^\s*(?:async\s+)?def\s+(test\w*)\s*\(/); if (m) return m[1];
    m = l.match(/\b(?:void|fun)\s+([A-Za-z_]\w*)\s*\(/); return m ? m[1] : '';
  };
  const here = ls[line - 1] || '';
  if (/^\s*(\/\/|#|\*|\/\*|@)/.test(here)) { // 주석 · 애너테이션 줄이면 아래 선언
    for (let i = line; i < Math.min(ls.length, line + 5); i++) { if (decl(ls[i])) return decl(ls[i]); if (!/^\s*(\/\/|#|\*|\/\*|@|$)/.test(ls[i])) break; }
  }
  for (let i = Math.min(line, ls.length) - 1; i >= Math.max(0, line - 60); i--) { const d = decl(ls[i]); if (d) return d; }
  return '';
}

/** 케이스 → 이은 시험 [{ how, test, repo }] */
function links(ws, cfg, docs, code) {
  const out = new Map(docs.cases.map((c) => [c.id, []]));
  const add = (id, l) => { if (out.has(id) && !out.get(id).some((x) => x.test === l.test && x.repo === l.repo)) out.get(id).push(l); };
  if (cfg.link.has('map')) for (const m of docs.maps) { const [repo, ...rest] = m.test.split('/'); const known = code.find((r) => r.name === repo); add(m.id, { how: '대응표', test: known ? rest.join('/') : m.test, repo: known ? repo : '' }); }
  if (cfg.link.has('spec') && docs.cases.length) {
    const pat = `(${cfg.ids.map(esc).join('|')})-[A-Z0-9][A-Z0-9-]*`;
    for (const r of code) {
      if (!fs.existsSync(r.dir)) continue;
      for (const l of gitOut(r.dir, ['grep', '--untracked', '-n', '-I', '-E', '-e', pat, '--', '.']).split('\n')) {
        const m = /^(.*?):(\d+):(.*)$/.exec(l);
        if (!m || !TEST_FILE.test(m[1])) continue;
        for (const [id] of m[3].matchAll(new RegExp(`${pat}\\b`, 'g'))) {
          if (!out.has(id)) continue;
          const name = testNameAt(read(path.join(r.dir, m[1])), Number(m[2]));
          add(id, { how: '코드 표시', test: name ? `${m[1]}::${name}` : m[1], repo: r.name });
        }
      }
    }
  }
  if (cfg.link.has('auto') && docs.cases.length) {
    // ① API 경로: 근거 · 케이스에 「METHOD /경로」 나 /경로 가 있으면 그 경로를 부르는 시험 파일
    const tests = [];
    for (const r of code) for (const f of walkFiles(r.dir, (p) => TEST_FILE.test(path.relative(r.dir, p).split(path.sep).join('/')) && /\.(java|kt|py|[cm]?[jt]sx?|go|cs|rb|php)$/.test(p))) tests.push({ repo: r.name, rel: path.relative(r.dir, f).split(path.sep).join('/'), text: null, abs: f });
    const textOf = (t) => { if (t.text === null) t.text = read(t.abs); return t.text; };
    for (const c of docs.cases) {
      const paths = [...`${c.basis} ${c.title}`.matchAll(/(?:\b(?:GET|POST|PUT|PATCH|DELETE)\s+)?(\/[A-Za-z0-9_{}:.-]+(?:\/[A-Za-z0-9_{}:.-]+)+)/g)].map((m) => m[1]);
      for (const p of paths) {
        const re = new RegExp(`['"\`]${p.split('/').map((seg) => (/^[{:]/.test(seg) ? '[^/\'"`]*' : esc(seg))).join('/')}(?:[?'"\`/])`);
        for (const t of tests) if (re.test(textOf(t))) add(c.id, { how: 'API 경로', test: t.rel, repo: t.repo });
      }
    }
    // ② 작업 번호: 근거의 #123 이 든 커밋이 고친 시험 파일
    for (const c of docs.cases) {
      for (const [, n] of c.basis.matchAll(/(?:^|[^\w&])#(\d+)\b/g)) {
        for (const r of code) {
          for (const f of gitOut(r.dir, ['log', '--all', '-E', `--grep=(^|[^0-9&])#${n}([^0-9]|$)`, '--name-only', '--format=', '-n', '50']).split('\n').map((x) => x.trim()).filter(Boolean)) {
            if (TEST_FILE.test(f) && fs.existsSync(path.join(r.dir, f))) add(c.id, { how: `작업 #${n}`, test: f, repo: r.name });
          }
        }
      }
    }
  }
  return out;
}

// ───────── 모으기 ─────────

/**
 * 전체 대조. 반환 {
 *   cases: [{ …케이스, links, verdict, why }], targets: [{ id, kind, cases: [케이스 ID] }], views: [{ view, kinds }],
 *   holes: { noCase: [대상], views: [{ id, kind, view }], unlinked: [케이스 ID], unknownBasis: [{ case, id }] }, counts: { 통과, … }, dup, reportAt
 * }
 */
function analyze(ws, opts = {}) {
  const cfg = config(ws);
  const docs = readDocs(ws, cfg);
  const code = ((ws && ws.repos) || []).filter((r) => (r.kind || 'code') === 'code' && r.dir);
  const targets = targetsOf(ws, cfg);
  const res = opts.results || results(code);
  const L = links(ws, cfg, docs, code);
  const tIds = new Set(targets.map((t) => t.id));
  const allPre = Object.values(cfg.targets);
  const idIn = (s) => { if (!allPre.length) return []; const re = new RegExp(`\\b(?:${allPre.map(esc).join('|')})-[A-Z0-9][A-Z0-9-]*\\b`, 'g'); return [...String(s).matchAll(re)].map((m) => m[0]); };
  let quality = [];
  try { quality = require('./sitedb').screenQuality(ws.root); } catch { quality = []; }
  const unknownBasis = [];
  const cases = docs.cases.map((c) => {
    const ls = L.get(c.id) || [];
    const basisIds = idIn(`${c.basis} ${c.title}`);
    for (const id of basisIds) if (!tIds.has(id)) unknownBasis.push({ case: c.id, id });
    let verdict = null; let why = '';
    if (/^해당\s*없음/.test(c.manual)) { verdict = '해당 없음'; why = c.manual; }
    if (!verdict && ls.length) {
      const got = ls.map((l) => fold(resultsFor(l.test, res.filter((x) => !l.repo || x.repo === l.repo)))).filter(Boolean);
      if (got.length) { verdict = got.includes('실패') ? '실패' : got.includes('미실행') ? '미실행' : '통과'; why = '시험 결과'; }
    }
    // ③ 화면 케이스: 화면 품질 점검 (필수 실패 → 실패, 필수 모두 통과 · 자동 측정 → 통과)
    if (!verdict && cfg.link.has('auto') && /화면|e2e|E2E|UI/.test(`${c.layer} ${c.view}`)) {
      const q = quality.find((x) => basisIds.includes(x.id));
      if (q) { verdict = q.fail ? '실패' : q.req && q.reqOk === q.req && q.measured ? '통과' : '미실행'; why = `화면 품질 ${q.id}`; }
    }
    if (!verdict && c.manual) { const m = VERDICTS.find((v) => c.manual.startsWith(v)); if (m) { verdict = m; why = '수동 판정'; } }
    return { ...c, targets: basisIds, links: ls, verdict: verdict || '미실행', why: why || (ls.length ? '결과 없음' : '시험 없음') };
  });
  const byTarget = new Map(targets.map((t) => [t.id, { ...t, cases: [] }]));
  for (const c of cases) for (const id of c.targets) if (byTarget.has(id)) byTarget.get(id).cases.push(c.id);
  const views = [...docs.views].map(([view, kinds]) => ({ view, kinds }));
  const viewHoles = [];
  for (const t of byTarget.values()) {
    if (!t.cases.length) continue;
    const mine = cases.filter((c) => t.cases.includes(c.id));
    for (const v of views) if (v.kinds[t.kind] === '필수' && !mine.some((c) => c.view.split(/[,·]/).map((x) => x.trim()).includes(v.view))) viewHoles.push({ id: t.id, kind: t.kind, view: v.view });
  }
  const manualLayer = (c) => /수동|사람|manual/i.test(c.layer);
  const counts = Object.fromEntries(VERDICTS.map((v) => [v, cases.filter((c) => c.verdict === v).length]));
  const reportAt = res.reduce((a, x) => (x.at && (!a || x.at > a) ? x.at : a), null);
  return {
    config: { ids: cfg.ids, targets: cfg.targets, link: [...cfg.link] }, cases, targets: [...byTarget.values()], views,
    holes: { noCase: [...byTarget.values()].filter((t) => !t.cases.length).map((t) => t.id), views: viewHoles, unlinked: cases.filter((c) => !c.links.length && !manualLayer(c) && c.verdict !== '해당 없음' && !/화면 품질|수동/.test(c.why)).map((c) => c.id), unknownBasis },
    counts, dup: docs.dup, reportAt, results: res.length,
  };
}

/**
 * 바뀐 대상만 본 구멍 (kedovi cases check --changed). ids = 이번 diff 에 나온 대상 ID.
 * 반환 { targets = 바뀐 대상, noCase, views = 필수 관점 구멍(관점표의 필수 + 바뀐 대상 필수 관점), backlog = 바뀌지 않은 대상의 밀린 구멍 수 }
 * 바뀐 대상 필수 관점은 종류가 기능 · API 인 대상에만 본다. 그 관점의 케이스 판정이 「해당 없음 (이유)」 여도 케이스가 있는 것으로 센다
 */
function changedHoles(a, ids, ws) {
  const cfg = config(ws);
  const set = new Set(ids);
  const targets = a.targets.filter((t) => set.has(t.id));
  const noCase = targets.filter((t) => !t.cases.length).map((t) => t.id);
  const views = a.holes.views.filter((h) => set.has(h.id));
  const kinds = Object.keys(cfg.targets);
  const extraKinds = new Set(kinds.filter((k) => /기능|API/i.test(k)));
  for (const t of targets) {
    if (!t.cases.length || !extraKinds.has(t.kind)) continue;
    const mine = a.cases.filter((c) => t.cases.includes(c.id));
    for (const v of cfg.changedViews) {
      const table = a.views.find((x) => x.view === v);
      if (table && /^해당\s*없음/.test(table.kinds[t.kind] || '')) continue; // 관점표가 이 종류에는 해당 없음이라고 정했다
      if (views.some((h) => h.id === t.id && h.view === v)) continue;
      if (!mine.some((c) => c.view.split(/[,·]/).map((x) => x.trim()).includes(v))) views.push({ id: t.id, kind: t.kind, view: v });
    }
  }
  return { targets: targets.map((t) => t.id), noCase, views, backlog: { noCase: a.holes.noCase.filter((id) => !set.has(id)).length, views: a.holes.views.filter((h) => !set.has(h.id)).length } };
}

module.exports = { CHANGED_VIEWS, changedHoles, VERDICTS, BASE_VIEWS, config, tables, readDocs, targetsOf, results, resultsFor, fold, testNameAt, links, analyze };
