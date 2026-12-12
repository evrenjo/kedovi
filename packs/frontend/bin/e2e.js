#!/usr/bin/env node
// e2e 흉내 응답 누락 검사. 실행: node packs/frontend/bin/e2e.js <guard|check> … (kedovi e2e 가 이 도구를 부른다)
/*
 *   guard [--repo R] [--dir e2e] [--api "/api/"] [--dry-run]   Playwright 공통 틀(mock-guard.ts)을 코드 repo 의 e2e 폴더에 넣는다. 있으면 덮지 않는다
 *   check [--repo R] [--dir e2e] [--strict] [--json]            공통 틀을 거치지 않고 @playwright/test 의 test 를 바로 쓰는 시험 파일을 알린다 (--strict 면 exit 1)
 * 공통 틀: 시험이 흉내 내지 않은 API 호출이 있으면 그 시험을 실패시킨다 (assets/e2e/mock-guard.ts).
 * e2e 폴더: --dir → vars.e2e.dir → playwright.config 의 testDir → e2e · tests/e2e · tests · playwright 중 있는 것
 * 실제 백엔드로 도는 e2e 는 대상이 아니다: 그 폴더는 vars.e2e.guardSkip (쉼표, 폴더 · 파일 이름 일부) 로 뺀다
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { load } = require('../../core/lib/workspace');

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const has = (k) => argv.includes(`--${k}`);
const usage = () => { console.error('사용: node packs/frontend/bin/e2e.js guard [--repo R] [--dir e2e] [--api "/api/"] [--dry-run] · check [--repo R] [--dir e2e] [--strict] [--json]'); process.exit(3); };
const GUARD = 'mock-guard';
const SPEC = /\.(spec|test|e2e)\.[cm]?[jt]sx?$/;
const SKIP_DIR = new Set(['node_modules', '.git', 'dist', 'build', 'test-results', 'playwright-report']);

const pkgOf = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch { return null; } };
const usesPlaywright = (dir) => { const p = pkgOf(dir); return !!p && ['dependencies', 'devDependencies'].some((k) => p[k] && p[k]['@playwright/test']); };
const configOf = (dir) => ['ts', 'js', 'mjs', 'cjs', 'mts'].map((e) => path.join(dir, `playwright.config.${e}`)).find((f) => fs.existsSync(f));

/** e2e 폴더 (repo 기준 상대 경로). 못 찾으면 '' */
function e2eDir(dir, ws) {
  const want = opt('dir') || ((ws.vars || {}).e2e || {}).dir;
  if (want) return String(want).replace(/\/+$/, '');
  const cfg = configOf(dir);
  if (cfg) { const m = /testDir\s*:\s*['"`]([^'"`]+)['"`]/.exec(fs.readFileSync(cfg, 'utf8')); if (m) return m[1].replace(/^\.\//, '').replace(/\/+$/, ''); }
  return ['e2e', 'tests/e2e', 'test/e2e', 'tests', 'playwright'].find((d) => fs.existsSync(path.join(dir, d))) || '';
}

function repos(ws) {
  const only = opt('repo');
  const code = (ws.repos || []).filter((r) => (r.kind || 'code') === 'code' && r.dir && fs.existsSync(r.dir));
  if (only) { const r = code.filter((x) => x.name === only); if (!r.length) { console.error(`✖ workspace.json repos 에 코드 repo '${only}' 가 없거나 받지 않았습니다`); process.exit(1); } return r; }
  return code.filter((r) => usesPlaywright(r.dir) || configOf(r.dir));
}

const walk = (dir, out = []) => {
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) walk(path.join(dir, e.name), out); } else if (SPEC.test(e.name)) out.push(path.join(dir, e.name));
  }
  return out;
};

/** 시험 파일이 공통 틀을 거치는가: 'guard'(거침) · 'direct'(@playwright/test 의 test 를 바로 씀) · 'other'(다른 픽스처 파일을 거침, 그 파일이 틀을 잇는지 확인) */
function kindOf(text, file, guardFiles) {
  const imports = [...text.matchAll(/import\s+(?:type\s+)?([^;]*?)\s+from\s+['"]([^'"]+)['"]/g), ...[...text.matchAll(/(?:const|let|var)\s+([^=]+?)=\s*require\(\s*['"]([^'"]+)['"]\s*\)/g)]];
  const takesTest = (names) => /(^|[{,\s])test(\s+as\s+\w+)?\s*([,}]|$)/.test(names.replace(/\n/g, ' '));
  let kind = '';
  for (const [, names, from] of imports) {
    if (!takesTest(names)) continue;
    if (from === '@playwright/test') return 'direct';
    if (path.basename(from).replace(/\.[cm]?[jt]s$/, '') === GUARD) kind = 'guard';
    else if (from.startsWith('.')) {
      const base = path.resolve(path.dirname(file), from);
      const hit = ['', '.ts', '.js', '.mts', '.mjs', '/index.ts', '/index.js'].map((e) => base + e).find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
      const viaGuard = hit && (guardFiles.has(hit) || new RegExp(`from\\s+['"][^'"]*${GUARD}(\\.[cm]?[jt]s)?['"]`).test(fs.readFileSync(hit, 'utf8')));
      kind = viaGuard ? 'guard' : kind || 'other';
    }
  }
  return kind;
}

const ws = load();
if (cmd === 'guard') {
  const list = repos(ws);
  if (!list.length) { console.log('@playwright/test 를 쓰는 코드 repo 가 없습니다 (--repo <이름> 으로 지정)'); process.exit(0); }
  const api = opt('api') || ((ws.vars || {}).e2e || {}).api || '/api/';
  const pattern = `/${api.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/`;
  const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'e2e', `${GUARD}.ts`), 'utf8').split('__API_PATTERN__').join(pattern);
  for (const r of list) {
    const d = e2eDir(r.dir, ws) || 'e2e';
    const to = path.join(r.dir, d, `${GUARD}.ts`);
    const rel = `${r.name}/${d}/${GUARD}.ts`;
    if (fs.existsSync(to)) { console.log(`· 있음 (덮지 않음) ${rel}`); continue; }
    if (has('dry-run')) { console.log(`+ 만들 파일 ${rel}`); continue; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, src);
    console.log(`✔ 만듦 ${rel} (흉내 내야 하는 주소: ${pattern})`);
  }
  console.log('다음');
  console.log(`  시험 파일의 import 를 바꾼다: import { test, expect } from './${GUARD}'  (프로젝트 공통 픽스처가 있으면 그 파일이 ${GUARD} 의 test 를 잇게)`);
  console.log('  남은 파일 보기: kedovi e2e check');
  process.exit(0);
} else if (cmd === 'check') {
  const skip = String(((ws.vars || {}).e2e || {}).guardSkip || '').split(',').map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const r of repos(ws)) {
    const d = e2eDir(r.dir, ws);
    const base = d ? path.join(r.dir, d) : r.dir;
    const files = walk(base).filter((f) => !skip.some((s) => f.includes(s)));
    const guards = new Set();
    const findGuard = (dir) => { let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; } for (const e of es) { if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) findGuard(path.join(dir, e.name)); } else if (new RegExp(`^${GUARD}\\.[cm]?[jt]s$`).test(e.name)) guards.add(path.join(dir, e.name)); } };
    findGuard(base);
    const rows = files.map((f) => ({ file: path.relative(r.dir, f).split(path.sep).join('/'), kind: kindOf(fs.readFileSync(f, 'utf8'), f, guards) }));
    out.push({ repo: r.name, dir: d, guard: guards.size > 0, specs: rows.length, direct: rows.filter((x) => x.kind === 'direct').map((x) => x.file), other: rows.filter((x) => x.kind === 'other').map((x) => x.file) });
  }
  if (has('json')) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
  if (!out.length) { console.log('@playwright/test 를 쓰는 코드 repo 가 없습니다'); process.exit(0); }
  let bad = 0;
  for (const o of out) {
    if (!o.specs) { console.log(`· ${o.repo}: e2e 시험 파일이 없습니다`); continue; }
    if (!o.guard) { bad += o.specs; console.log(`⚠ ${o.repo}: 흉내 응답 누락 검사가 없습니다 (시험 ${o.specs}개). 넣기: kedovi e2e guard --repo ${o.repo}`); continue; }
    bad += o.direct.length;
    if (o.direct.length) console.log(`⚠ ${o.repo}: 공통 틀을 거치지 않는 시험 ${o.direct.length}개 (@playwright/test 의 test 를 바로 씀): ${o.direct.slice(0, 10).join(', ')}${o.direct.length > 10 ? ` 외 ${o.direct.length - 10}개` : ''}`);
    if (o.other.length) console.log(`· ${o.repo}: 다른 픽스처 파일을 거치는 시험 ${o.other.length}개. 그 파일이 ${GUARD} 의 test 를 잇는지 확인: ${o.other.slice(0, 5).join(', ')}`);
    if (!o.direct.length) console.log(`✔ ${o.repo}: 시험 ${o.specs}개가 흉내 응답 누락 검사를 거칩니다`);
  }
  if (bad) console.log('  실제 백엔드로 도는 e2e 폴더는 vars.e2e.guardSkip 으로 뺀다');
  process.exit(bad && has('strict') ? 1 : 0);
} else usage();
