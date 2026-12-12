// screens-worst.js 점검: breakpoint 찾기 · 잴 폭 · 화면 파일 지문 · 결과 읽기 · 낡음 판정 (브라우저 없이). 실행: node screens-worst.test.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');
const W = require('./screens-worst.js');

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-worst-')));
try {
  const web = path.join(root, 'repos', 'web');
  fs.mkdirSync(path.join(web, 'src'), { recursive: true });
  fs.mkdirSync(path.join(web, 'node_modules', 'x'), { recursive: true });
  const g = (...a) => spawnSync('git', ['-C', web, ...a], { encoding: 'utf8' });
  const put = (f, t) => fs.writeFileSync(path.join(web, f), t);
  put('src/a.css', '@media (max-width: 600px) { a {} }\n@media (min-width:601px) and (max-width: 899.98px) { a {} }\n@media (min-width: 56.25em) { a {} }\n@media (max-width: 600px) { b {} }\n@media (width >= 1100px) { c {} }\n@media (max-width: 10px) { d {} }');
  put('node_modules/x/x.css', '@media (max-width: 1234px) { a {} }');
  put('src/Order.tsx', '// @spec SCR-001 주문\n// @route /order\nexport const a = 1;\n');
  put('src/Home.tsx', '// @spec SCR-002\nexport const a = 1;\n');
  put('src/util.ts', 'export const u = 1;\n');
  g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@t'); g('config', 'user.name', 'kim'); g('config', 'commit.gpgsign', 'false');
  spawnSync('git', ['-C', root, 'init', '-q']); spawnSync('git', ['-C', root, 'config', 'user.name', 'kim']);
  g('add', '-A'); g('commit', '-qm', 'feat: 화면'); g('branch', 'deploy');
  const ws = { root, repos: [{ name: 'web', kind: 'code', dir: web }], vars: {}, packs: ['core', 'screens'] };

  // breakpoint: 많이 나온 순, em 은 16 배, 소수는 반올림, node_modules · 범위 밖은 뺀다
  assert.deepStrictEqual(W.breakpoints(web), [600, 601, 900, 1100]);
  assert.deepStrictEqual(W.breakpoints(web, 1), [600]);
  put('package.json', JSON.stringify({ devDependencies: { tailwindcss: '^4' } }));
  assert.ok(W.breakpoints(web, 20).includes(1536), 'Tailwind 를 쓰면 기본 breakpoint 도');
  fs.rmSync(path.join(web, 'package.json'));
  // 폭: 기본 + 경계마다 -1 · 0 · +1, 중복 없이
  assert.deepStrictEqual(W.widthsFor([600, 768]), [1280, 769, 768, 767, 601, 600, 599, 390, 320]);
  assert.deepStrictEqual(W.widthsFor([]), [1280, 768, 390, 320]);

  // 설정: 화면별 값이 공통을 덮는다
  fs.writeFileSync(path.join(root, 'screens-worst.json'), JSON.stringify({ values: { '.name': '긴 이름' }, digits: 9, allow: ['.code'], screens: { 'SCR-001': { values: { '.price': '-1,234,567,890' }, digits: 12, breakpoints: [700] } } }));
  const s1 = W.settings(ws, 'SCR-001');
  assert.deepStrictEqual([s1.values, s1.digits, s1.breakpoints, s1.allow], [{ '.name': '긴 이름', '.price': '-1,234,567,890' }, 12, [700], ['.code']]);
  assert.deepStrictEqual([W.settings(ws, 'SCR-002').digits, W.settings(ws, 'SCR-002').breakpoints], [9, null]);
  assert.ok(W.hasWorst(s1) && !W.hasWorst({ mock: '', values: {}, digits: 0 }));

  // 결과 쓰기 · 읽기
  const files = (id) => [{ repo: 'web', rel: `web/src/${id === 'SCR-001' ? 'Order' : 'Home'}.tsx`, file: path.join(web, 'src', `${id === 'SCR-001' ? 'Order' : 'Home'}.tsx`) }];
  const row = (width, over = {}) => ({ width, clipped: [], overlap: [], scroll: [], zero: [], ...over });
  const write = (id, rows, worstText = '값 2개 · 숫자 12자리') => W.writeResult(W.resultPath(ws, id), { id, url: 'http://localhost:5173/order', worstText, widths: rows.map((r) => r.width), bps: [600], files: files(id), rows });
  assert.strictEqual(write('SCR-001', [row(1280), row(599, { clipped: ['span.price 「-999」'], scroll: ['div.panel (12px 넘침)'] })]), 2);
  const res = W.readResult(W.resultPath(ws, 'SCR-001'));
  assert.deepStrictEqual([res.fails, res.ok, res.fingerprint, res.worst], [2, false, W.fingerprint(files('SCR-001')), '값 2개 · 숫자 12자리']);
  assert.match(fs.readFileSync(W.resultPath(ws, 'SCR-001'), 'utf8'), /\| 599 \| 1곳: span\.price 「-999」 \| 없음 \| 1곳: div\.panel \(12px 넘침\) \| 없음 \|/);

  // 바뀐 화면만 본다: 화면 파일이 아닌 변경 · 안 바뀐 화면은 걸리지 않는다
  const known = new Set(['SCR-001', 'SCR-002']);
  assert.deepStrictEqual(W.changedScreens(ws, ws.repos[0], 'deploy', known), []);
  put('src/util.ts', 'export const u = 2;\n');
  assert.deepStrictEqual(W.changedScreens(ws, ws.repos[0], 'deploy', known), [], '@spec 이 없는 파일');
  put('src/Order.tsx', '// @spec SCR-001 주문\n// @route /order\nexport const a = 2;\n');
  g('add', '-A'); g('commit', '-qm', 'feat: 주문 고침');
  assert.deepStrictEqual(W.changedScreens(ws, ws.repos[0], 'deploy', known), ['SCR-001'], '배포 브랜치 뒤 커밋');
  put('src/Home.tsx', '// @spec SCR-002\nexport const a = 2;\n');
  assert.deepStrictEqual(W.changedScreens(ws, ws.repos[0], 'deploy', known), ['SCR-001', 'SCR-002'], '커밋 안 한 변경');

  // 판정: 결과 없음 → 실패가 남음 → 낡음 → 최악값 없이 잼 → 통과
  assert.strictEqual(W.verdict(ws, 'SCR-002'), '결과 없음');
  assert.match(W.verdict(ws, 'SCR-001'), /^낡음/, '잰 뒤 화면 파일이 바뀌었다');
  write('SCR-001', [row(1280, { zero: ['canvas'] })]);
  assert.strictEqual(W.verdict(ws, 'SCR-001'), '실패 1건이 남음');
  write('SCR-001', [row(1280)], '정하지 않음');
  assert.strictEqual(W.verdict(ws, 'SCR-001'), '최악값 없이 잼');
  write('SCR-001', [row(1280), row(599)]);
  assert.strictEqual(W.verdict(ws, 'SCR-001'), '', '걸리면 안 될 것: 같은 파일로 재서 통과한 화면');
  put('src/Order.tsx', '// @spec SCR-001 주문\n// @route /order\nexport const a = 3;\n');
  assert.match(W.verdict(ws, 'SCR-001'), /^낡음/);
  console.log('screens-worst.test.js ok');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
