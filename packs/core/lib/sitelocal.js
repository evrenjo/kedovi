// 문서 사이트의 「기록」 탭 (이 PC 서버 전용): 보고(.agents/reports) · 요청 장부 · 로드맵 · 핸드오프(handoffs/)를 그때그때 읽어 준다.
// 사이트 빌드에는 넣지 않는다: 보고는 이 PC 에만 있고(커밋 안 함), handoffs/ 는 커밋하는 기록이지만 세션마다 바뀌어 작업 폴더를 그때그때 읽는다. 쓰는 곳: lib/siteserver.js (/_api/local/… · 옛 보고 주소 넘기기)
// Node 기본 모듈만.
'use strict';
const fs = require('fs');
const path = require('path');

/** 종류 → 워크스페이스 안 폴더 */
const KINDS = { reports: path.join('.agents', 'reports'), handoffs: 'handoffs' };
const VIEW = { reports: '_/reports.html', handoffs: '_/handoffs.html', requests: '_/requests.html', request: '_/request.html' };
const MAX_LIST = 500;

const posix = (p) => p.split(path.sep).join('/');

/** 종류 · 상대 경로 → 절대 경로 (그 폴더 안의 .md 만. 아니면 null) */
function fileOf(root, kind, rel) {
  const base = KINDS[kind];
  if (!base || typeof rel !== 'string' || !rel || rel.includes('\0') || !/\.md$/i.test(rel)) return null;
  const dir = path.resolve(root, base);
  const abs = path.resolve(dir, rel);
  if (!abs.startsWith(dir + path.sep)) return null;
  try { return fs.statSync(abs).isFile() ? abs : null; } catch { return null; }
}

/** 보고 틀의 자리 글(「<결론 · 요청 한두 줄…>」)이 남았나: 틀만 만들고 채우지 않은 보고 */
function isDraft(text) {
  try {
    const D = require('./draft');
    return D.check(String(text), { type: 'report' }).some((h) => /^빈칸 자리표시자/.test(h.kind));
  } catch { return /^\s*(?:[-*]\s+)?<[^<>\n]*[가-힣][^<>\n]*>\s*$/m.test(String(text)); }
}

const titleOf = (text, fallback) => ((/^#\s+(.+)$/m.exec(text) || [])[1] || fallback).trim();

function walk(dir, skip = () => false) {
  const out = [];
  (function go(d, rel) {
    let es = [];
    try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.')) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!skip(r)) go(path.join(d, e.name), r); } else if (/\.md$/i.test(e.name)) out.push(r);
    }
  })(dir, '');
  return out;
}

/** 요청 장부 파일인가 (전용 화면이 따로 있어 핸드오프 목록에서는 뺀다) */
const isLedger = (rel) => /(^|\/)topics\/요청-목록\.md$/.test(rel);

/**
 * 목록.
 * reports → [{ rel, title, at(ISO), day, draft }] 최근 것 먼저
 * handoffs → [{ rel, title, at, group }] group = '공용'(handoffs 맨 위 파일) 또는 사람 아이디. 보관(archive/)과 요청 장부는 뺀다
 */
function list(root, kind) {
  const base = KINDS[kind];
  if (!base) return [];
  const dir = path.join(root, base);
  const rels = walk(dir, (r) => kind === 'handoffs' && /(^|\/)archive$/.test(r)).filter((r) => !(kind === 'handoffs' && isLedger(r)));
  const out = [];
  for (const rel of rels) {
    const abs = path.join(dir, rel);
    let st, text = '';
    try { st = fs.statSync(abs); text = fs.readFileSync(abs, 'utf8'); } catch { continue; }
    const item = { rel, title: titleOf(text, path.basename(rel, '.md')), at: new Date(st.mtimeMs).toISOString() };
    if (kind === 'reports') { item.day = rel.includes('/') ? rel.split('/')[0] : ''; item.draft = isDraft(text); } else item.group = rel.includes('/') ? rel.split('/')[0] : '공용';
    out.push(item);
  }
  if (kind === 'reports') out.sort((a, b) => (a.at < b.at ? 1 : -1));
  else out.sort((a, b) => a.rel.localeCompare(b.rel));
  return out.slice(0, MAX_LIST);
}

/** md 한 건 → { title, html, toc } (문서 사이트와 같은 생성기로. 같은 폴더의 다른 기록으로 가는 링크는 이 화면 주소로 바꾼다) */
function render(root, kind, rel, text) {
  const { build } = require('./mdsite');
  const key = `x/${rel}`;
  const res = build({ [key]: text }, { config: { groups: [] }, prefixes: [] });
  const page = res.pages[key.replace(/\.md$/i, '.html')] || '';
  const m = /<div class="ds-body">\n?([\s\S]*?)\n?<\/div>\n<\/article>/.exec(page);
  let meta = {};
  try { meta = JSON.parse((/<script type="application\/json" id="ds-page">([\s\S]*?)<\/script>/.exec(page) || [])[1] || '{}'); } catch { /* 틀이 바뀜 */ }
  let html = m ? m[1] : '';
  // 사이트에 없는 md 로 가는 링크(생성기가 글자로만 남긴 것): 같은 종류 안의 기록이면 이 화면으로
  html = html.replace(/<span class="ds-nolink" title="([^"]+)">([\s\S]*?)<\/span>/g, (all, href, label) => {
    const [p, hash] = href.replace(/&amp;/g, '&').split('#');
    if (/^[a-z][a-z0-9+.-]*:/i.test(p) || !/\.md$/i.test(p)) return all;
    const to = posix(path.posix.normalize(path.posix.join(path.posix.dirname(rel), p)));
    if (to.startsWith('..') || !fileOf(root, kind, to)) return all;
    return `<a href="${path.posix.basename(VIEW[kind])}?f=${encodeURIComponent(to)}${hash ? `#${encodeURIComponent(hash)}` : ''}">${label}</a>`;
  });
  return { title: meta.title || titleOf(text, path.basename(rel, '.md')), html, toc: meta.toc || [] };
}

/** 한 건 → { rel, title, html, toc, at, draft, file(워크스페이스 기준 경로) } | null */
function doc(root, kind, rel) {
  const abs = fileOf(root, kind, rel);
  if (!abs) return null;
  const text = fs.readFileSync(abs, 'utf8');
  const r = render(root, kind, posix(rel), text);
  return { rel: posix(rel), ...r, at: new Date(fs.statSync(abs).mtimeMs).toISOString(), draft: kind === 'reports' ? isDraft(text) : false, file: posix(path.relative(root, abs)) };
}

/** 요청 장부 (이 PC 사용자의 것) → { id, file, rows: [{ no, at, label, text, title, agent, status, pct, units, stale, result, open, work }] } | null */
function requests(root) {
  let id = '';
  try { id = require('./workspace').devId(root) || ''; } catch { /* 없음 */ }
  if (!id) return null;
  const L = require('./requests');
  const rows = L.withPct(L.read(root, id)).map((r) => ({
    no: r.no, at: r.at, label: L.label(r), text: r.text, title: r.title || '', agent: r.agent, status: r.status,
    pct: r.pct == null ? null : r.pct, units: r.units || '', stale: r.stale || 0, result: r.result || '', open: L.isOpen(r), work: L.isWork(r),
  }));
  return { id, file: posix(path.relative(root, L.fileOf(root, id))), rows };
}

/** 요청 하나의 묶음 (코드 · 실행 흐름 · 진행): lib/reqlinks.js bundle. 없으면 null */
function request(root, no) {
  const W = require('./workspace');
  const id = W.devId(root) || '';
  if (!id) return null;
  return require('./reqlinks').bundle(root, W.load(root), id, Number(no));
}
/** 그 묶음의 차이 글: { repo, sha } (커밋) | { repo, dir } (작성 중) → { text, cut } | null */
function requestDiff(root, q) {
  return require('./reqlinks').diff(root, require('./workspace').load(root), q);
}

/**
 * 옛 주소 → 새 주소 (사이트 맨 위 기준, 없으면 null).
 * 보고 서버 때의 주소: /reports/<날짜>/<시각>.html · /handoffs/<…>.html · /traces/<…> · / · /index.html · /설정.html
 */
function legacyPath(pathname) {
  let p;
  try { p = decodeURIComponent(String(pathname || '/')); } catch { return null; }
  p = p.replace(/^\/+/, '');
  const q = (view, rel) => `/${view}?f=${encodeURIComponent(rel.replace(/\.html$/i, '.md'))}`;
  if (/^reports\/.+\.html$/i.test(p)) return q(VIEW.reports, p.slice('reports/'.length));
  if (/^reports\/?$/.test(p)) return `/${VIEW.reports}`;
  if (/^handoffs\/.+\/topics\/요청-목록\.html$/.test(p)) return `/${VIEW.requests}`;
  if (/^handoffs\/.+\.html$/i.test(p)) return q(VIEW.handoffs, p.slice('handoffs/'.length));
  if (/^handoffs\/?/.test(p)) return `/${VIEW.handoffs}`;
  if (/^traces\/.+/.test(p)) return `/_trace/${p.slice('traces/'.length).split('/').map(encodeURIComponent).join('/')}`;
  return null;
}

module.exports = { KINDS, VIEW, fileOf, isDraft, list, doc, requests, request, requestDiff, legacyPath };
