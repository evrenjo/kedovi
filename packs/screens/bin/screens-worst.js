#!/usr/bin/env node
// 화면 최악값 검사: 프로젝트가 정한 가장 긴 값을 넣고 폭 경계마다 글자 잘림 · 겹침 · 안쪽 가로 스크롤 · 높이 0 을 잰다. 실행: kedovi screens worst
/*
 * kedovi screens worst <화면 ID> [--impl 주소|/경로] [--mock 픽스처] [--widths 1280,390] [--storage 상태.json] [--wait CSS]
 *     결과 handoffs/<나>/screens/<화면 ID>.worst.md (폭마다 네 판정 + 화면 파일 지문), 스크린샷 .agents/screens/<화면 ID>/worst/
 * kedovi screens worst --check [--repo R] [--base <브랜치>] [--all] [--strict] [--json]
 *     바뀐 화면 파일(@spec 화면 ID 가 있는 파일)의 화면마다 결과가 없거나 · 낡았거나(파일 지문이 다름) · 실패가 남았는지. --strict 면 exit 1
 * kedovi screens worst --init   최악값 설정 파일 뼈대 (screens-worst.json, 없을 때만)
 * 최악값: 설정 파일(vars.screens.worst, 비우면 워크스페이스의 screens-worst.json)
 *     { "mock": "가장 긴 값 · 빈 값 · 오류 응답 픽스처", "values": { "<CSS 선택자>": "넣을 글자" }, "digits": 12, "breakpoints": [600, 900], "allow": ["<가로 스크롤 · 잘림을 봐줄 CSS 선택자>"], "screens": { "<화면 ID>": { …같은 칸 } } }
 * 폭: 1280 · 768 · 390 · 320 + 코드의 breakpoint(@media min-width · max-width px, Tailwind 기본)마다 -1 · 0 · +1. 설정의 breakpoints 가 있으면 그것만
 * 배포 전: kedovi release 가 --check 를 돌린다. vars.screens.worstGate = warn(기본, 알림) · block(막음) · off
 * 끝 코드: 0 = 통과 · 1 = 실패 · 주소 못 찾음 · 2 = Playwright 없음
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const C = require('./compare-screens.js');

const PACKS = path.resolve(__dirname, '..', '..');
const BASE_WIDTHS = [1280, 768, 390, 320];
const TAILWIND = [640, 768, 1024, 1280, 1536];
const KINDS = [['clipped', '글자 잘림'], ['overlap', '겹침'], ['scroll', '안쪽 가로 스크롤'], ['zero', '높이 0']];
const SETTINGS = 'screens-worst.json';
const safeId = (id) => String(id).replace(/[^\w.-]+/g, '_');
const me = (ws) => require(path.join(PACKS, 'core', 'lib', 'workspace.js')).devId(ws.root) || 'me';
const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const two = (n) => String(n).padStart(2, '0');
const now = () => { const d = new Date(); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };

/** 최악값 설정 { file, mock, values, digits, breakpoints, allow } (화면별 설정이 공통을 덮는다). 없으면 file = '' */
function settings(ws, id) {
  const v = String(((ws.vars || {}).screens || {}).worst || '');
  const tries = v ? [path.resolve(ws.root, v), ...(ws.repos || []).map((r) => path.resolve(r.dir, v))] : [path.join(ws.root, SETTINGS), ...(ws.repos || []).map((r) => path.join(r.dir, SETTINGS))];
  const file = tries.find((f) => fs.existsSync(f)) || '';
  let j = {};
  if (file) { try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`${path.relative(ws.root, file)} 을 읽지 못했습니다: ${e.message}`); } }
  const s = { ...j, ...((j.screens || {})[id] || {}) };
  const values = { ...(j.values || {}), ...(((j.screens || {})[id] || {}).values || {}) };
  return { file, mock: s.mock ? String(s.mock) : '', values, digits: Number(s.digits) > 0 ? Math.min(Number(s.digits), 30) : 0, breakpoints: Array.isArray(s.breakpoints) ? s.breakpoints.map(Number).filter((n) => n > 0) : null, allow: Array.isArray(s.allow) ? s.allow.map(String) : [] };
}
const hasWorst = (s) => !!(s.mock || Object.keys(s.values).length || s.digits);

/** 코드에서 breakpoint 폭(px): @media 의 min-width · max-width (px · em · rem) + Tailwind 를 쓰면 기본 값. 많이 나온 순으로 max 개 */
function breakpoints(dir, max = 6) {
  const count = new Map();
  const add = (n, w = 1) => { const px = Math.round(n); if (px >= 280 && px <= 2000) count.set(px, (count.get(px) || 0) + w); };
  const skip = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', 'coverage', 'vendor', 'target']);
  let files = 0;
  const walk = (d, depth) => {
    if (depth > 8 || files > 4000) return;
    let es = [];
    try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.isDirectory()) { if (!skip.has(e.name) && !e.name.startsWith('.')) walk(path.join(d, e.name), depth + 1); continue; }
      if (!/\.(css|scss|sass|less|styl|vue|svelte|[jt]sx?|html?)$/i.test(e.name) || /\.min\.|\.d\.ts$/.test(e.name)) continue;
      files += 1;
      let t = '';
      try { if (fs.statSync(path.join(d, e.name)).size > 600000) continue; t = fs.readFileSync(path.join(d, e.name), 'utf8'); } catch { continue; }
      for (const m of t.matchAll(/\(\s*(?:min|max)-width\s*:\s*(\d+(?:\.\d+)?)(px|em|rem)\s*\)/g)) add(Number(m[1]) * (m[2] === 'px' ? 1 : 16));
      for (const m of t.matchAll(/\(\s*width\s*[<>]=?\s*(\d+(?:\.\d+)?)(px|em|rem)\s*\)/g)) add(Number(m[1]) * (m[2] === 'px' ? 1 : 16));
    }
  };
  walk(dir, 0);
  let pkg = {};
  try { pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch { /* 없음 */ }
  if (['dependencies', 'devDependencies'].some((k) => pkg[k] && pkg[k].tailwindcss)) TAILWIND.forEach((n) => add(n, 0.5));
  // max-width: 767.98px 같은 값은 반올림돼 768 과 한 경계가 된다
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max).map((x) => x[0]).sort((a, b) => a - b);
}

/** 잴 폭: 기본 폭 + breakpoint 마다 -1 · 0 · +1 (큰 폭부터, 중복 없이) */
function widthsFor(bps, base = BASE_WIDTHS) {
  return [...new Set([...base, ...bps.flatMap((b) => [b - 1, b, b + 1])])].filter((w) => w >= 280).sort((a, b) => b - a);
}

/** 화면 파일 지문: @spec <화면 ID> 가 있는 파일의 경로 + 내용 */
function fingerprint(files) {
  const h = crypto.createHash('sha1');
  for (const f of [...files].sort((a, b) => a.rel.localeCompare(b.rel))) { h.update(f.rel); h.update('\0'); try { h.update(fs.readFileSync(f.file)); } catch { h.update('없음'); } h.update('\0'); }
  return files.length ? h.digest('hex').slice(0, 12) : '';
}
const uniqFiles = (fs_) => [...new Map(fs_.map((f) => [f.rel, f])).values()];

function resultPath(ws, id) { return path.join(ws.root, 'handoffs', me(ws), 'screens', `${safeId(id)}.worst.md`); }
/** 누가 쟀든 가장 최근 결과 파일 */
function findResult(ws, id) {
  const hd = path.join(ws.root, 'handoffs');
  let people = [];
  try { people = fs.readdirSync(hd); } catch { return ''; }
  const hits = people.map((p) => path.join(hd, p, 'screens', `${safeId(id)}.worst.md`)).filter((f) => fs.existsSync(f));
  return hits.sort((a, b) => readResult(b).measured.localeCompare(readResult(a).measured))[0] || '';
}
function readResult(file) {
  let t = '';
  try { t = fs.readFileSync(file, 'utf8'); } catch { /* 없음 */ }
  const head = (k) => ((t.match(new RegExp(`^${k}:[ \\t]*(.*)$`, 'm')) || [])[1] || '').trim();
  const res = head('결과');
  return { measured: head('측정').slice(0, 16), fingerprint: (head('파일 지문').match(/^[0-9a-f]+/) || [''])[0], worst: head('최악값'), fails: /^실패/.test(res) ? Number((res.match(/(\d+)건/) || [0, 1])[1]) : 0, ok: /^통과/.test(res) };
}
function writeResult(file, { id, url, worstText, widths, bps, files, rows }) {
  const fails = rows.reduce((n, r) => n + KINDS.filter(([k]) => r[k].length).length, 0);
  const lines = [
    `# 화면 최악값 검사: ${id}`, '',
    `측정: ${now()} · 구현 ${url}`,
    `최악값: ${worstText}`,
    `폭: ${widths.join(' · ')}${bps.length ? ` (breakpoint ${bps.join(' · ')} 의 -1 · 0 · +1 포함)` : ' (코드에서 breakpoint 를 찾지 못함)'}`,
    `파일 지문: ${fingerprint(files) || '-'}${files.length ? ` (${files[0].rel}${files.length > 1 ? ` 외 ${files.length - 1}개` : ''})` : ' (@spec 파일 없음: 낡음 판정을 못 한다)'}`,
    `결과: ${fails ? `실패 ${fails}건` : '통과'}`, '',
    `| 폭 | ${KINDS.map((k) => k[1]).join(' | ')} |`, `|---|${KINDS.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${r.width} | ${KINDS.map(([k]) => (r[k].length ? cell(`${r[k].length}곳: ${r[k].slice(0, 3).join(' · ')}`) : '없음')).join(' | ')} |`), '',
    '화면 파일을 고치면 지문이 달라져 낡은 결과가 된다. 다시 재기: `kedovi screens worst ' + id + '`', '',
  ];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n'));
  return fails;
}

// ── 브라우저 안에서 도는 함수 ──

/** 최악값 넣기: 선택자마다 글자를 바꾸고, digits 가 있으면 숫자뿐인 글자를 그 자릿수로 늘린다. 반환 = 바꾼 곳 수 */
function applyWorst({ values, digits }) {
  let n = 0;
  for (const [sel, text] of Object.entries(values || {})) {
    let els = [];
    try { els = [...document.querySelectorAll(sel)]; } catch { continue; }
    for (const el of els) { if ('value' in el && /^(INPUT|TEXTAREA)$/.test(el.tagName)) el.value = text; else el.textContent = text; n += 1; }
  }
  if (digits > 0) {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (w.nextNode()) nodes.push(w.currentNode);
    for (const t of nodes) {
      const m = /^(\s*)([-+−]?)([^\d\s-+−]{0,2})(\d[\d,]*)(\.\d+)?(\s?[^\d\s]{0,3})(\s*)$/.exec(t.textContent);
      if (!m || !t.parentElement || /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(t.parentElement.tagName)) continue;
      let long = '9'.repeat(digits);
      if (m[4].includes(',') || m[4].length <= 3) long = long.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      t.textContent = `${m[1]}${m[2] || '-'}${m[3]}${long}${m[5] || ''}${m[6]}${m[7]}`;
      n += 1;
    }
  }
  return n;
}

/** 네 판정: 글자 잘림 · 겹침 · 안쪽 가로 스크롤(화면 밖 넘침 포함) · 높이 0 */
function probeWorst(allow) {
  const allowed = (el) => (allow || []).some((s) => { try { return !!el.closest(s); } catch { return false; } });
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0; };
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : el.classList[0] ? `.${el.classList[0]}` : ''} 「${(el.innerText || el.getAttribute('aria-label') || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 24)}」`;
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const clipped = []; const scroll = []; const zero = [];
  const W = document.documentElement.clientWidth;
  for (const el of document.querySelectorAll('body *')) {
    if (allowed(el) || /^(SCRIPT|STYLE|TEMPLATE|OPTION|BR|HEAD|META|LINK|NOSCRIPT)$/.test(el.tagName)) continue;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    // 높이 0: 내용이 있는데 그려지지 않는다 (감춘 것 · 닫힌 details · 화면 낭독기 전용은 뺀다)
    if (el.getClientRects().length && r.height < 1 && s.visibility !== 'hidden' && !el.closest('[hidden],[aria-hidden="true"],details:not([open])') && s.position !== 'absolute' && s.position !== 'fixed') {
      const content = ownText(el) || /^(IMG|SVG|CANVAS|VIDEO|IFRAME|TABLE|BUTTON|INPUT|SELECT)$/i.test(el.tagName) || el.getAttribute('role') === 'img';
      const box = !content && el.children.length > 0 && /hidden|clip/.test(s.overflowY) && el.scrollHeight > 1;
      if ((content || box) && r.width > 0 && zero.length < 12) zero.push(name(el));
      continue;
    }
    if (!vis(el)) continue;
    // 안쪽 가로 스크롤
    if (/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && !/^(PRE|CODE|TEXTAREA)$/.test(el.tagName) && scroll.length < 12) scroll.push(`${name(el)} (${el.scrollWidth - el.clientWidth}px 넘침)`);
    // 글자 잘림
    if (ownText(el)) {
      const hidX = /hidden|clip/.test(s.overflowX); const hidY = /hidden|clip/.test(s.overflowY);
      if (hidX && el.scrollWidth > el.clientWidth + 1) { if (s.textOverflow !== 'ellipsis' || (!el.title && !el.getAttribute('aria-label'))) clipped.push(name(el) + (s.textOverflow === 'ellipsis' ? ' (말줄임인데 전체 값 보기 없음)' : '')); }
      else if (hidY && el.scrollHeight > el.clientHeight + 2 && !s.webkitLineClamp) clipped.push(name(el));
      else if (r.right > W + 1 && r.left < W) clipped.push(`${name(el)} (화면 밖으로 ${Math.round(r.right - W)}px)`);
    }
  }
  if (document.documentElement.scrollWidth > W + 1 && scroll.length < 12) scroll.unshift(`화면 전체 (${document.documentElement.scrollWidth - W}px 넘침)`);
  const boxes = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],h1,h2,h3,h4,label,td,th,[data-area]')].filter((el) => vis(el) && !allowed(el)).slice(0, 400);
  const overlap = [];
  for (let i = 0; i < boxes.length && overlap.length < 12; i++) {
    const a = boxes[i].getBoundingClientRect();
    for (let j = i + 1; j < boxes.length; j++) {
      const x = boxes[i]; const y = boxes[j];
      if (x.contains(y) || y.contains(x) || (x.tagName === 'LABEL' && (x.control === y || x.htmlFor === y.id)) || (y.tagName === 'LABEL' && (y.control === x || y.htmlFor === x.id))) continue;
      const b = y.getBoundingClientRect();
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left); const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2 && w * h > 0.25 * Math.min(a.width * a.height, b.width * b.height)) overlap.push(`${name(x)} ↔ ${name(y)}`);
    }
  }
  return { clipped: clipped.slice(0, 12), overlap, scroll, zero };
}

/** 폭마다 최악값을 넣고 잰다 → [{ width, clipped, overlap, scroll, zero, applied }] */
async function measure(pw, url, a, { mock, widths, values, digits, allow, outDir }) {
  fs.mkdirSync(outDir, { recursive: true });
  let browser = null;
  try { browser = await pw.chromium.launch(); } catch { try { browser = await pw.chromium.launch({ channel: 'chrome' }); } catch { /* 없음 */ } }
  if (!browser) throw new Error('Chromium · Chrome 을 띄우지 못했습니다 (npx playwright install chromium)');
  const rows = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: widths[0], height: 800 }, ...(a.storage && a.storage !== true ? { storageState: String(a.storage) } : {}) });
    await C.applyMock(ctx, mock);
    const page = await ctx.newPage();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }).catch(async (e) => { if (!/Timeout/i.test(e.message)) throw e; });
      if (a.wait && a.wait !== true) await page.waitForSelector(String(a.wait), { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => (document.fonts ? document.fonts.ready : null)).catch(() => {});
      const applied = await page.evaluate(applyWorst, { values, digits });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const r = await page.evaluate(probeWorst, allow);
      if (KINDS.some(([k]) => r[k].length)) await page.screenshot({ path: path.join(outDir, `${width}.png`), fullPage: true }).catch(() => {});
      rows.push({ width, applied, ...r });
    }
  } finally { await browser.close(); }
  return rows;
}

async function runOne(ws, id, a) {
  let s; let target; let mock = null;
  try {
    s = settings(ws, id);
    target = C.findImpl(ws, id, a);
    mock = C.loadMock(ws, a.mock && a.mock !== true ? a : s.mock ? { mock: s.mock } : a);
  } catch (e) { console.error(`✖ ${e.message}`); return 1; }
  const usedMock = (a.mock && a.mock !== true) || s.mock;
  const pw = C.loadPlaywright();
  if (!pw) { console.error('✖ playwright 를 찾지 못했습니다. npm i -g playwright && npx playwright install chromium'); return 2; }
  const files = uniqFiles(C.specFiles(ws, id));
  const repoDirs = [...new Set(files.map((f) => (ws.repos || []).find((r) => r.name === f.repo)).filter(Boolean).map((r) => r.dir))];
  const bps = s.breakpoints || [...new Set((repoDirs.length ? repoDirs : (ws.repos || []).filter((r) => (r.kind || 'code') === 'code' && fs.existsSync(r.dir)).map((r) => r.dir)).flatMap((d) => breakpoints(d)))].sort((x, y) => x - y).slice(0, 8);
  const widths = a.widths && a.widths !== true ? String(a.widths).split(',').map(Number).filter((n) => n >= 280) : widthsFor(bps);
  const worstText = [usedMock ? `픽스처 ${a.mock && a.mock !== true ? a.mock : s.mock}` : '', Object.keys(s.values).length ? `값 ${Object.keys(s.values).length}개` : '', s.digits ? `숫자 ${s.digits}자리` : ''].filter(Boolean).join(' · ') || '정하지 않음';
  const outDir = path.join(ws.root, '.agents', 'screens', safeId(id), 'worst');
  console.log(`… ${id} 최악값 검사: ${target.url} · 폭 ${widths.length}개 · 최악값 ${worstText}`);
  let rows;
  try { rows = await measure(pw, target.url, a, { mock, widths, values: s.values, digits: s.digits, allow: s.allow, outDir }); } catch (e) { console.error(`✖ 측정 실패: ${e.message}`); return 2; }
  const file = resultPath(ws, id);
  const fails = writeResult(file, { id, url: target.url, worstText, widths, bps, files, rows });
  for (const r of rows) { const bad = KINDS.filter(([k]) => r[k].length); if (bad.length) console.log(`  ✖ ${r.width}px: ${bad.map(([k, label]) => `${label} ${r[k].length}곳 (${r[k][0]})`).join(' · ')}`); }
  console.log(`${fails ? `✖ 실패 ${fails}건` : '✔ 통과'}: ${path.relative(ws.root, file).split(path.sep).join('/')}${fails ? ` · 스크린샷 ${path.relative(ws.root, outDir).split(path.sep).join('/')}/` : ''}`);
  if (!hasWorst(s) && !usedMock) console.log(`⚠ 최악값을 정하지 않아 지금 값으로만 쟀습니다. 가장 긴 값 · 빈 값 · 오류를 정한다: kedovi screens worst --init (${SETTINGS})`);
  if (Object.keys(s.values).length && rows.length && !rows.some((r) => r.applied)) console.log('⚠ values 의 선택자에 맞는 요소가 화면에 없습니다 (선택자 확인)');
  return fails ? 1 : 0;
}

/** 바뀐 화면 파일 → 화면 ID. base 브랜치와의 차이 + 커밋 안 한 변경 */
function changedScreens(ws, repo, base, known) {
  const git = (args) => { const r = spawnSync('git', ['-C', repo.dir, '-c', 'core.quotePath=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); return r.status === 0 ? r.stdout : ''; };
  const names = new Set();
  if (base) git(['diff', '--name-only', `${base}...HEAD`]).split('\n').filter(Boolean).forEach((f) => names.add(f));
  git(['status', '--porcelain', '-uall']).split('\n').filter(Boolean).forEach((l) => names.add(l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, '')));
  const ids = new Set();
  for (const f of [...names].slice(0, 2000)) {
    let head = '';
    try { head = fs.readFileSync(path.join(repo.dir, f), 'utf8').split('\n').slice(0, 30).join('\n'); } catch { continue; }
    for (const m of head.matchAll(/@spec\s+([^\n]*)/g)) for (const id of m[1].split(/[^A-Za-z0-9_-]+/)) if (known.size ? known.has(id) : /^SCR[-_]/.test(id)) ids.add(id);
  }
  return [...ids].sort();
}

/** 화면 하나의 상태: '' = 통과, 아니면 이유 */
function verdict(ws, id) {
  const f = findResult(ws, id);
  if (!f) return '결과 없음';
  const r = readResult(f);
  const fp = fingerprint(uniqFiles(C.specFiles(ws, id)));
  if (r.fingerprint && fp && r.fingerprint !== fp) return `낡음 (${r.measured} 에 잰 뒤 화면 파일이 바뀜)`;
  if (r.fails) return `실패 ${r.fails}건이 남음`;
  if (/^정하지 않음/.test(r.worst)) return '최악값 없이 잼';
  return r.ok ? '' : '결과를 읽지 못함';
}

function check(ws, a) {
  let known = new Set();
  try { known = new Set(require('./screens-inventory.js').screenIds(ws)); } catch { /* 화면 목록 없음 */ }
  const F = require(path.join(PACKS, 'core', 'lib', 'fixtrace.js'));
  const repos = (ws.repos || []).filter((r) => (r.kind || 'code') === 'code' && r.dir && fs.existsSync(path.join(r.dir, '.git')) && (!a.repo || a.repo === true || r.name === a.repo));
  const ids = new Set();
  if (a.all) { for (const id of known) if (C.specFiles(ws, id).length) ids.add(id); } else {
    for (const r of repos) for (const id of changedScreens(ws, r, a.base && a.base !== true ? String(a.base) : F.deployRef(r.dir, ((ws.vars || {}).defects || {}).deployBranch || ''), known)) ids.add(id);
  }
  const rows = [...ids].sort().map((id) => ({ id, problem: verdict(ws, id) }));
  const bad = rows.filter((x) => x.problem);
  if (a.json) { console.log(JSON.stringify({ screens: rows.length, bad }, null, 2)); return bad.length && a.strict ? 1 : 0; }
  if (!rows.length) { console.log(`✔ ${a.all ? '@spec 화면 파일이 없습니다' : '바뀐 화면 파일이 없습니다'}`); return 0; }
  for (const x of bad) console.log(`⚠ ${x.id}: 최악값 검사 ${x.problem} → kedovi screens worst ${x.id}`);
  console.log(bad.length ? `⚠ ${a.all ? '화면' : '바뀐 화면'} ${rows.length}개 중 ${bad.length}개가 최악값 검사를 통과하지 않았습니다` : `✔ ${a.all ? '화면' : '바뀐 화면'} ${rows.length}개: 최악값 검사 통과 · 결과가 화면 파일과 같은 때의 것`);
  return bad.length && a.strict ? 1 : 0;
}

function init(ws) {
  const file = path.join(ws.root, SETTINGS);
  if (fs.existsSync(file)) { console.log(`· 있음 (덮지 않음) ${SETTINGS}`); return 0; }
  fs.writeFileSync(file, `${JSON.stringify({ mock: '', values: { '<가장 긴 값이 들어갈 요소의 CSS 선택자>': '<이 프로젝트에서 나올 수 있는 가장 긴 값>' }, digits: 12, allow: [], screens: {} }, null, 2)}\n`);
  console.log(`✔ 만듦 ${SETTINGS}`);
  console.log('  mock = 가장 긴 이름 · 빈 값 · 오류 응답을 담은 픽스처(kedovi screens compare --mock 과 같은 형식) · values = 선택자마다 넣을 글자 · digits = 숫자뿐인 글자를 늘릴 자릿수 · allow = 가로 스크롤 · 잘림을 봐줄 선택자 · screens = 화면 ID 별로 덮을 값');
  return 0;
}

async function main() {
  const a = C.parseArgs(process.argv.slice(2));
  let ws;
  try { ws = require(path.join(PACKS, 'core', 'lib', 'workspace.js')).load(path.resolve(PACKS, '..')); } catch (e) { console.error(`✖ workspace.json 을 읽지 못했습니다. ${e.message}`); process.exit(1); }
  if (a.init) process.exit(init(ws));
  if (a.check) process.exit(check(ws, a));
  if (!a._.length || a.help) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(3, 14).map((l) => l.replace(/^ \* ?/, '')).join('\n')); process.exit(a.help ? 0 : 1); }
  process.exit(await runOne(ws, a._[0], a));
}

if (require.main === module) main().catch((e) => { console.error(`✖ ${e.message}`); process.exit(1); });
module.exports = { settings, hasWorst, breakpoints, widthsFor, fingerprint, readResult, writeResult, findResult, resultPath, changedScreens, verdict, applyWorst, probeWorst, measure, KINDS, BASE_WIDTHS };
