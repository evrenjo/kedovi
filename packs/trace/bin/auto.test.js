// 자동 기록 · 보관소 점검: git 바뀐 줄 · 테스트 고르기(Python · JS · Java) · 목록 · 핀 · 보관 상한 · 테스트 명령 알아보기 · 문서 사이트 길. 실행: node auto.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const store = require('./store');
const A = require('./auto');
const { isTest } = require('../hooks/trace-auto');

const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-traceauto-'));
const put = (rel, text) => { const f = path.join(ws, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); return f; };
const git = (dir, ...a) => { const r = spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' }); assert.strictEqual(r.status, 0, r.stderr); return r.stdout; };
const repoInit = (dir) => { git(dir, 'init', '-q', '-b', 'main'); git(dir, 'config', 'user.email', 't@t'); git(dir, 'config', 'user.name', 't'); git(dir, 'config', 'maintenance.auto', 'false'); git(dir, 'config', 'commit.gpgsign', 'false'); };

try {
  put('workspace.json', JSON.stringify({ project: { name: 'x' }, repos: [{ name: 'py', kind: 'code' }, { name: 'web', kind: 'code' }, { name: 'jv', kind: 'code' }], packs: ['core', 'trace'] }));

  // ── diff 읽기 ──
  assert.deepStrictEqual(store.parseDiff('+++ b/a.py\n@@ -1,0 +2,2 @@\n@@ -9 +12 @@\n+++ /dev/null\n@@ -1 +0,0 @@\n'), { 'a.py': [2, 3, 12] });

  // ── Python: 기본 브랜치에서 갈라진 뒤 바꾼 곳 ──
  const py = path.join(ws, 'repos', 'py');
  put('repos/py/pyproject.toml', '[project]\nname="p"\n');
  put('repos/py/app/order.py', 'def place(x):\n    return x\n\ndef cancel(x):\n    return x\n');
  put('repos/py/tests/test_order.py', 'from app.order import place, cancel\n\ndef test_place():\n    assert place(1) == 1\n\ndef test_cancel():\n    assert cancel(1) == 1\n\nclass TestMore:\n    def test_cancel_twice(self):\n        assert cancel(cancel(1)) == 1\n');
  put('repos/py/tests/test_other.py', 'def test_x():\n    assert True\n');
  repoInit(py); git(py, 'add', '.'); git(py, 'commit', '-qm', 'init'); git(py, 'checkout', '-qb', 'feat');
  put('repos/py/app/order.py', 'def place(x):\n    return x\n\ndef cancel(x):\n    return x * 1\n');
  const ch = store.changes(py);
  assert.deepStrictEqual(ch.files, { 'app/order.py': [5] });
  assert.strictEqual(ch.branch, 'feat');
  assert.strictEqual(ch.against, 'main');
  assert.ok(ch.dirty);

  // ── JS: 기본 브랜치 위 · 커밋 안 한 새 파일 + 바뀐 테스트 ──
  const web = path.join(ws, 'repos', 'web');
  put('repos/web/package.json', '{"name":"w","scripts":{"test":"vitest"}}');
  put('repos/web/src/cart.ts', 'export function total(a){\n  return a\n}\n');
  put('repos/web/src/cart.test.ts', "import { total } from './cart'\nit('합계', () => {\n  total(1)\n})\ntest(\"빈 장바구니\", () => {\n  total(0)\n})\n");
  repoInit(web); git(web, 'add', '.'); git(web, 'commit', '-qm', 'init');
  put('repos/web/src/cart.test.ts', "import { total } from './cart'\nit('합계', () => {\n  total(1)\n})\ntest(\"빈 장바구니\", () => {\n  total(0); total(0)\n})\n");
  const wch = store.changes(web);
  assert.strictEqual(wch.against, '커밋 안 한 것');
  assert.deepStrictEqual(wch.files, { 'src/cart.test.ts': [6] });

  // ── Java: 바뀐 서비스를 쓰는 테스트, 이름 짝 · 부르는 함수 먼저 ──
  const jv = path.join(ws, 'repos', 'jv');
  put('repos/jv/build.gradle', '');
  put('repos/jv/src/main/java/a/OrderService.java', 'package a;\nclass OrderService {\n  int place(int x) { return x; }\n}\n');
  put('repos/jv/src/test/java/a/OrderServiceTest.java', 'package a;\nclass OrderServiceTest {\n  @Test\n  void places() { new OrderService().place(1); }\n  @Test\n  void nothing() { new OrderService(); }\n}\n');
  repoInit(jv); git(jv, 'add', '.'); git(jv, 'commit', '-qm', 'one'); git(jv, 'commit', '-q', '--allow-empty', '-m', 'two');
  put('repos/jv/src/main/java/a/OrderService.java', 'package a;\nclass OrderService {\n  int place(int x) { return x + 0; }\n}\n');
  git(jv, 'commit', '-qam', 'three');
  const jch = store.changes(jv);
  assert.strictEqual(jch.against, '마지막 커밋', '기본 브랜치 · 깨끗하면 마지막 커밋');
  assert.deepStrictEqual(jch.files, { 'src/main/java/a/OrderService.java': [3] });

  const cs = A.candidates(ws);
  const ids = cs.map((c) => `${c.repo}:${c.id}`);
  assert.strictEqual(ids[0], 'web:src/cart.test.ts::빈 장바구니', '바뀐 테스트가 맨 앞');
  assert.ok(!ids.includes('web:src/cart.test.ts::합계'), '바뀌지 않은 테스트는 아님 (바뀐 테스트 파일)');
  assert.ok(ids.indexOf('jv:OrderServiceTest#places') < ids.indexOf('jv:OrderServiceTest#nothing'), '바뀐 함수를 부르는 테스트 먼저');
  assert.ok(ids.includes('py:tests/test_order.py::test_cancel') && ids.includes('py:tests/test_order.py::TestMore::test_cancel_twice'));
  assert.ok(ids.indexOf('py:tests/test_order.py::test_cancel') < ids.indexOf('py:tests/test_order.py::test_place'));
  assert.ok(!ids.some((x) => x.includes('test_other')), '안 쓰는 테스트 파일은 아님');
  assert.deepStrictEqual(A.candidates(ws, { repo: 'py' }).map((c) => c.repo).filter((x, i, a) => a.indexOf(x) === i), ['py']);

  // ── 기록에 바뀐 줄 붙이기 ──
  const b = store.annotate({ meta: { title: 't' }, trace: { steps: [{ k: 'line', src: 'app/order.py', ln: 5, c: 1 }, { k: 'line', src: 'app/order.py', ln: 2, c: 0 }] }, files: { 'app/order.py': { path: 'app/order.py', text: '' } } }, py);
  assert.deepStrictEqual(b.files['app/order.py'].changed, [5]);
  assert.deepStrictEqual(b.meta.changed, { files: 1, lines: 1, run: 1, repoFiles: 1 });
  assert.strictEqual(b.meta.git.branch, 'feat');

  // ── 목록 · 핀 · 보관 상한 ──
  const bdir = path.join(store.baseOf(ws), '2026-12-01');
  fs.mkdirSync(bdir, { recursive: true });
  const rels = [];
  for (let i = 0; i < 14; i++) {
    const f = path.join(bdir, `10${String(i).padStart(2, '0')}-t.json`);
    const bundle = { meta: { title: `기록 ${i}`, at: new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString(), origin: { from: i % 2 ? 'test' : 'review' } }, trace: { steps: [] }, files: {} };
    fs.writeFileSync(f, JSON.stringify(bundle));
    rels.push(store.relOf(ws, f));
    if (i === 0) assert.ok(store.pin(ws, rels[0], true), '핀');
    store.added(ws, f, bundle);
  }
  store.setSettings(ws, { keep: 10 });
  const r = store.prune(ws);
  const left = store.index(ws);
  assert.strictEqual(r.removed, 3, '핀은 상한 건수에 들지 않는다');
  assert.strictEqual(left.length, 11);
  assert.ok(left.some((e) => e.rel === rels[0] && e.pin), '핀 단 가장 오래된 기록은 남음');
  assert.ok(!left.some((e) => e.rel === rels[1]), '핀 없는 오래된 기록은 지움');
  assert.strictEqual(left[0].title, '기록 13', '새것 먼저');
  fs.rmSync(path.join(store.baseOf(ws), 'index.json'));
  assert.strictEqual(store.index(ws).length, 11, '색인이 없으면 다시 만든다');
  assert.strictEqual(store.fileOf(ws, '../workspace.json'), null, '보관소 밖은 안 됨');

  // ── 테스트 명령 알아보기 ──
  for (const c of ['npm test', 'pnpm test:unit', './gradlew :app:test --tests X', 'mvn -q verify', 'uv run pytest -q', 'npx vitest run', 'npx playwright test']) assert.ok(isTest(c), c);
  for (const c of ['git status', 'kedovi trace run --test a.py::b', 'echo testing', 'npm run build']) assert.ok(!isTest(c), c);

  // ── 명령: 끄면 훅 · 리뷰가 불러도 조용 ──
  const cli = (...a) => spawnSync(process.execPath, [path.join(__dirname, 'trace.js'), ...a], { cwd: ws, encoding: 'utf8' });
  assert.match(cli('auto', 'off').stdout, /자동 기록 끔/);
  assert.strictEqual(cli('auto', 'run', '--from', 'review').stdout.trim(), '');
  assert.match(cli('auto', 'run', '--dry-run').stdout, /web · src\/cart\.test\.ts::빈 장바구니/);
  assert.match(cli('auto').stdout, /자동 기록: 꺼짐/);
  assert.match(cli('keep', '300', '800').stdout, /최근 300건 · 합계 800MB/);
  assert.notStrictEqual(cli('keep', '3').status, 0);

  // ── 문서 사이트 서버 길: 목록 · 뷰어 · 기록 · 핀 (이 PC 서버) ──
  const SV = require('../../core/lib/siteserver');
  const handler = SV.api({ root: ws, src: path.join(ws, 'docs-site'), outDir: path.join(ws, '.agents', 'site'), port: () => port, rebuild: () => {} });
  let port = 0;
  const server = http.createServer((req, res) => { if (!handler(req, res)) { res.writeHead(404); res.end(); } });
  const get = (p, o = {}) => new Promise((ok, no) => { const q = http.request({ host: '127.0.0.1', port, path: p, method: o.method || 'GET', headers: o.headers || {} }, (res) => { let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => ok({ status: res.statusCode, body: d, type: res.headers['content-type'] })); }); q.on('error', no); q.end(o.body); });
  server.listen(0, '127.0.0.1', async () => {
    port = server.address().port;
    try {
      const who = JSON.parse((await get('/_api/whoami')).body);
      assert.strictEqual(who.local.traces, true);
      const list = JSON.parse((await get('/_api/traces')).body);
      assert.strictEqual(list.items.length, 11);
      const rel = list.items[0].rel;
      const v = await get(`/_trace/${rel.replace(/\.json$/, '.html')}`);
      assert.strictEqual(v.status, 200); assert.match(v.type, /html/); assert.match(v.body, /실행 흐름 기록/);
      assert.match((await get(`/_trace/${rel}`)).body, /기록 13/);
      assert.strictEqual((await get('/_trace/../workspace.json')).status, 404);
      assert.strictEqual((await get('/_api/traces/pin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rel, pin: true }) })).status, 200);
      assert.ok(store.index(ws).find((e) => e.rel === rel).pin);
      assert.strictEqual((await get('/_api/traces/pin', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://evil.example' }, body: '{}' })).status, 403);
      console.log('trace auto ok');
    } catch (e) { console.error(e); process.exitCode = 1; } finally { server.close(); fs.rmSync(ws, { recursive: true, force: true }); }
  });
} catch (e) {
  fs.rmSync(ws, { recursive: true, force: true });
  throw e;
}
