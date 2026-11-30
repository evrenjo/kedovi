#!/usr/bin/env node
// 참고 자료 찾기 · 넣기 (AI 자료 ai-docs/ · 사람 자료실 docs-site/자료실/). 실행: kedovi library <명령>
/*
 * 명령
 *   find <말…> [--limit 10] [--json]     두 곳의 파일 이름 · 머리 줄 · 본문에서 찾는다 (낡은 자료는 뒤로, 표시)
 *   list                                  폴더별 자료 수 · 낡은 자료 · 머리 줄 없는 자료
 *   add <파일|주소> --to <폴더> --summary "<한 줄>" [--ids A,B] [--people] [--about "<폴더 설명>"]
 *                                         ai-docs/<폴더>/ 에 넣고 머리 줄(요약 · 날짜 · ID)을 단다. --people = docs-site/자료실/<폴더>/
 *                                         글 파일(md · txt)은 복사 + 머리 줄. 그 밖의 파일은 vars.library.maxMB(기본 10) 이하면 복사 + 짝 설명 파일(<이름>.md),
 *                                         넘으면 git 에 넣지 않고 짝 설명 파일에 원래 위치만 적는다. 주소는 짝 설명 파일(출처 + 요약 칸)
 *                                         ai-docs 에 새 폴더를 만들면 README 「폴더 목록」 에 한 줄을 더한다
 * 끝 코드: 0 = 됨 · 1 = 인자 · 파일 없음
 */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('../lib/refdocs');

const ROOT = require('../lib/workspace').root(); // 파일 경로는 워크스페이스 기준 (kedovi 이 워크스페이스에서 돌린다)
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined; };
const has = (k) => argv.includes(`--${k}`);
const VALUED = new Set(['limit', 'to', 'summary', 'ids', 'about']);
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && VALUED.has(argv[i - 1].replace(/^--/, ''))));
const die = (m) => { console.error(`✖ ${m}`); process.exit(1); };
const today = () => new Date().toISOString().slice(0, 10);
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };

function cmdFind() {
  const q = positional.slice(1).join(' ');
  if (!q) die('사용: kedovi library find <말…>');
  const res = L.find(ROOT, q, { limit: Number(opt('limit')) || 10 });
  if (has('json')) { console.log(JSON.stringify(res, null, 2)); return; }
  if (!res.length) { console.log(`찾은 자료 없음 (낱말: ${L.terms(q).join(' · ') || '없음'}). 조사한 것은 kedovi library add 로 남긴다`); return; }
  console.log(`찾은 자료 ${res.length}개 (낱말: ${L.terms(q).join(' · ')})`);
  console.log('| 자료 | 머리 줄 | 맞은 줄 |');
  console.log('|---|---|---|');
  for (const r of res) console.log(`| ${r.rel}${r.stale ? ' (낡음)' : ''} | ${(r.head || '-').replace(/\|/g, '/')} | ${(r.line || '-').replace(/\|/g, '/')} |`);
}

function cmdList() {
  const all = L.list(ROOT);
  if (!all.length) { console.log('자료 없음 (ai-docs/ · docs-site/자료실/). 넣기: kedovi library add <파일|주소> --to <폴더> --summary "<한 줄>"'); return; }
  const by = new Map();
  for (const d of all) {
    const parts = d.rel.split('/');
    const key = d.area === 'ai' ? `ai-docs/${parts.length > 2 ? parts[1] : ''}` : `docs-site/자료실/${parts.length > 3 ? parts[2] : ''}`;
    const v = by.get(key) || { n: 0, stale: 0, noHead: 0 };
    v.n += 1; if (d.stale) v.stale += 1; if (L.TEXT.test(d.name) && !d.date) v.noHead += 1;
    by.set(key, v);
  }
  console.log('| 폴더 | 자료 | 낡음 | 머리 줄 없음 |');
  console.log('|---|---|---|---|');
  for (const [k, v] of [...by].sort()) console.log(`| ${k} | ${v.n} | ${v.stale} | ${v.noHead} |`);
}

const slug = (s) => String(s).replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/[^\w가-힣.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'link';

/** ai-docs README 「폴더 목록」 표에 한 줄 (이미 있으면 그대로) */
function listFolder(folder, about) {
  const f = path.join(ROOT, 'ai-docs', 'README.md');
  let t;
  try { t = fs.readFileSync(f, 'utf8'); } catch { return false; }
  if (new RegExp(`(^|[\\s\`(\\[|/])${folder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`, 'm').test(t)) return false;
  const row = `| [${folder}/](${encodeURI(folder)}/) | ${about} |`;
  const at = t.indexOf('## 폴더 목록');
  if (at < 0) t = `${t.replace(/\s*$/, '')}\n\n## 폴더 목록\n\n| 폴더 | 내용 |\n|---|---|\n${row}\n`;
  else {
    const lines = t.split('\n');
    let i = t.slice(0, at).split('\n').length; // 제목 다음 줄
    while (i < lines.length && !/^\s*\|/.test(lines[i])) i++;
    while (i < lines.length && /^\s*\|/.test(lines[i])) i++;
    lines.splice(i, 0, row);
    t = lines.join('\n');
  }
  fs.writeFileSync(f, t);
  return true;
}

function cmdAdd() {
  const src = positional[1];
  const folder = String(opt('to') || '').replace(/^\/+|\/+$/g, '');
  const summary = opt('summary');
  if (!src || !folder || !summary) die('사용: kedovi library add <파일|주소> --to <폴더> --summary "<한 줄>" [--ids A,B] [--people]');
  if (/(^|\/)\.\.(\/|$)/.test(folder)) die('--to 는 폴더 이름 (.. 금지)');
  const people = has('people');
  const base = people ? path.join(ROOT, 'docs-site', '자료실') : path.join(ROOT, 'ai-docs');
  const dir = path.join(base, folder);
  const newFolder = !fs.existsSync(dir);
  fs.mkdirSync(dir, { recursive: true });
  const ids = opt('ids') ? String(opt('ids')).split(',').map((s) => s.trim()).filter(Boolean) : [];
  const head = `> ${summary.replace(/\s*\n\s*/g, ' ')} · ${today()}${ids.length ? ` · ${ids.join(' · ')}` : ''}`;
  const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
  const made = [];
  let todo = '';
  if (/^https?:\/\//i.test(src)) {
    const f = path.join(dir, `${slug(src)}.md`);
    if (fs.existsSync(f)) die(`이미 있습니다: ${rel(f)}`);
    fs.writeFileSync(f, `# ${summary}\n\n${head}\n\n> 출처: ${src}\n\n## 요약\n\n${people ? `${summary}\n` : '(읽고 채울 것: 핵심 · 수치 · 쓸 곳)\n'}`);
    made.push(rel(f));
    todo = people ? '' : '주소를 읽고 「요약」 절을 채운다 (찾기에 걸리게 핵심 낱말 · 수치를 적는다)';
  } else {
    const from = path.resolve(process.cwd(), src);
    if (!fs.existsSync(from) || !fs.statSync(from).isFile()) die(`${src} 파일이 없습니다`);
    const name = path.basename(from);
    const to = path.join(dir, name);
    if (fs.existsSync(to)) die(`이미 있습니다: ${rel(to)}`);
    if (/\.(md|markdown|txt)$/i.test(name)) {
      const text = fs.readFileSync(from, 'utf8');
      const top = text.split('\n').slice(0, 6).join('\n');
      fs.writeFileSync(to, L.DATE_RE.test(top) ? text : /^#\s/.test(text) ? text.replace(/^(#[^\n]*\n)/, `$1\n${head}\n`) : `${head}\n\n${text}`);
      made.push(rel(to));
    } else {
      const ws = readJson(path.join(ROOT, 'workspace.json'));
      const n = Number((((ws.vars || {}).library) || {}).maxMB);
      const maxMB = Number.isFinite(n) && n > 0 ? n : 10;
      const mb = fs.statSync(from).size / 1048576;
      const big = mb > maxMB;
      if (!big) { fs.copyFileSync(from, to); made.push(rel(to)); }
      const side = `${to}.md`;
      fs.writeFileSync(side, `# ${summary}\n\n${head}\n\n> 원본: ${big ? `${from} (${mb.toFixed(1)}MB, ${maxMB}MB 넘어 git 에 넣지 않음. 공유 드라이브 주소로 바꾼다)` : `[${name}](${encodeURI(name)})`}\n\n## 요약\n\n${people ? `${summary}\n` : '(읽고 채울 것: 핵심 · 수치 · 쓸 곳)\n'}`);
      made.push(rel(side));
      todo = people ? '' : `원본(${name})을 읽고 짝 설명 파일의 「요약」 절을 채운다 (찾기는 이 설명 파일로 걸린다)`;
      if (big) console.log(`⚠ ${mb.toFixed(1)}MB: vars.library.maxMB(${maxMB}) 를 넘어 복사하지 않았습니다. 짝 설명 파일의 원본 칸을 공유 위치 주소로 바꾼다`);
    }
  }
  console.log(`✔ 자료 추가: ${made.join(' · ')}`);
  if (!people && newFolder && listFolder(folder, opt('about') || summary)) console.log(`  ai-docs/README.md 「폴더 목록」 에 ${folder}/ 를 더했습니다`);
  if (todo) console.log(`  다음: ${todo}`);
}

const cmd = positional[0];
if (cmd === 'find') cmdFind();
else if (cmd === 'list') cmdList();
else if (cmd === 'add') cmdAdd();
else {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(3, 12).map((l) => l.replace(/^ \* ?/, '')).join('\n'));
  process.exit(cmd ? 1 : 0);
}
