// trace 여러 서버 흐름 점검 (JS): Node 서버 둘(web → ai)을 --also 로 함께 기록해 흐름 id · traceparent 가 이어지는지, 화면용 흐름 묶기(store.flows)가 헤더 · 주소로 잇는지. 실행: node tp-js.test.js
'use strict';
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');
const S = require('./store');
const T = require('./trace');

const done = [];
const ok = (m) => done.push(m);

// ── 흐름 묶기 (파일 없이) ──
{
  const id = 'a'.repeat(32);
  const e = (rel, repo, at, tp, req) => ({ rel, repo, title: rel, at, lang: 'js', tp, req: req || [] });
  const web = e('w.json', 'web', '2026-01-01T00:00:00Z', { id, in: [], out: [{ span: '1'.repeat(16), trace: id, method: 'GET', path: '/score' }, { span: '3'.repeat(16), trace: id, method: 'POST', path: '/jobs' }] });
  const ai = e('a.json', 'ai', '2026-01-01T00:00:01Z', { id, in: [{ trace: id, parent: '1'.repeat(16), method: 'GET', path: '/score' }], out: [] });
  const batch = e('b.json', 'batch', '2026-01-01T00:00:02Z', { id, in: [{ trace: id, parent: null, method: 'POST', path: '/jobs' }], out: [] }); // 헤더가 못 닿은 서버
  const other = e('o.json', 'x', '2026-01-01T00:00:03Z', { id: 'b'.repeat(32), in: [], out: [] });
  const f = S.flows([web, ai, batch, other]);
  assert.strictEqual(f.length, 1, '기록이 하나뿐인 흐름은 묶지 않는다');
  const by = Object.fromEntries(f[0].items.map((x) => [x.repo, x]));
  assert.strictEqual(by.web.parent, null);
  assert.strictEqual(by.ai.parent, 'w.json'); assert.strictEqual(by.ai.how, '헤더');
  assert.strictEqual(by.batch.parent, 'w.json'); assert.strictEqual(by.batch.how, '주소');
  assert.deepStrictEqual(S.flows([web, other]), [], '흐름 id 가 다르면 잇지 않는다');
  assert.deepStrictEqual(T.parseAlso('ai@8001'), { repo: 'ai', port: 8001, serve: '' });
  assert.deepStrictEqual(T.parseAlso('batch@8090=./gradlew bootRun'), { repo: 'batch', port: 8090, serve: './gradlew bootRun' });
  assert.strictEqual(T.parseAlso('ai'), null);
  ok('흐름 묶기: 헤더 · 주소로 잇고, 다른 흐름 · 혼자인 기록은 묶지 않는다');
}

// ── 런타임: 로컬에만 붙이고, 이미 있는 값은 그대로 ──
{
  globalThis.__kedoviTraceOpts = { autoStart: true, net: false, traceId: 'c'.repeat(32) };
  delete globalThis.__kedoviT;
  require('../assets/js/runtime.js');
  const R = globalThis.__kedoviT;
  delete globalThis.__kedoviTraceOpts;
  assert.ok(R.tpTarget('http://localhost:3000/a') && R.tpTarget('http://127.0.0.1:1/a') && R.tpTarget('http://host.docker.internal/a'));
  assert.strictEqual(R.tpTarget('https://api.example.com/a'), null, '밖으로 나가는 호출에는 붙이지 않는다');
  const n = R.tpNext('');
  assert.ok(/^00-c{32}-[0-9a-f]{16}-01$/.test(n.value));
  const have = `00-${'d'.repeat(32)}-${'e'.repeat(16)}-01`;
  assert.deepStrictEqual(R.tpNext(have), { trace: 'd'.repeat(32), span: 'e'.repeat(16), value: null });
  R.inbound({ header: have, method: 'post', path: '/x?token=1' });
  R.inbound({ header: 'garbage', method: 'GET', path: '/y' });
  const tp = R.dump().tp;
  assert.strictEqual(tp.id, 'c'.repeat(32));
  assert.deepStrictEqual(tp.in.map((x) => [x.trace, x.parent, x.method, x.path]), [['d'.repeat(32), 'e'.repeat(16), 'POST', '/x'], ['c'.repeat(32), null, 'GET', '/y']]);
  delete globalThis.__kedoviT;
  ok('런타임: 로컬 주소에만 · 있는 값은 그대로 · 들어온 요청은 경로만 (질의 문자열 버림)');
}

// ── 실제로: Node 서버 둘을 함께 기록 ──
const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-tpjs-'));
  try {
    const [pw, pa] = [await freePort(), await freePort()];
    const put = (rel, body) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
    put('workspace.json', JSON.stringify({ project: { name: 't' }, packs: ['core', 'trace'], repos: [{ name: 'web', kind: 'code' }, { name: 'ai', kind: 'code' }], vars: {} }));
    fs.symlinkSync(path.join(__dirname, '..', '..'), path.join(root, 'packs'));
    put('repos/ai/package.json', '{"name":"ai","scripts":{"start":"node server.js"}}');
    put('repos/ai/server.js', `const http = require('http');
function score(n) { const base = n * 2; return base + 1; }
http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ score: score(Number(u.searchParams.get('n') || 1)) })); }).listen(${pa}, '127.0.0.1');
`);
    put('repos/web/package.json', '{"name":"web","scripts":{"start":"node server.js"}}');
    for (const r of ['web', 'ai']) put(`repos/${r}/.gitignore`, 'node_modules\n');
    for (const r of ['web', 'ai']) fs.mkdirSync(path.join(root, 'repos', r, 'node_modules'), { recursive: true });
    put('repos/web/server.js', `const http = require('http');
const AI = 'http://127.0.0.1:${pa}';
function old(n) { return new Promise((resolve, reject) => { http.get(AI + '/legacy?n=' + n, (r) => { let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => resolve(JSON.parse(b))); }).on('error', reject); }); }
async function order(n) { const a = await (await fetch(AI + '/score?n=' + n)).json(); const b = await old(n + 1); return { total: a.score + b.score }; }
http.createServer(async (req, res) => { try { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(await order(3))); } catch (e) { res.statusCode = 500; res.end(String(e)); } }).listen(${pw}, '127.0.0.1');
`);
    for (const r of ['web', 'ai']) { const d = path.join(root, 'repos', r); for (const a of [['init', '-q', '-b', 'main'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't'], ['config', 'maintenance.auto', 'false'], ['add', '-A'], ['commit', '-qm', 'init']]) spawnSync('git', ['-C', d, ...a]); }
    const r = spawnSync(process.execPath, [path.join(__dirname, 'trace.js'), 'run', '--request', `GET http://127.0.0.1:${pw}/order`, '--repo', 'web', '--also', `ai@${pa}`, '--req', '7'], { cwd: root, encoding: 'utf8', timeout: 150000, env: { ...process.env, KEDOVI_TRACE_ID: '', KEDOVI_TRACE_REQ: '' } });
    const out = `${r.stdout}\n${r.stderr}`;
    if (/typescript|찾지 못했습니다.*계측/.test(out) && r.status !== 0) { ok('실제 기록 건너뜀 (계측 도구 없음)'); return; }
    assert.strictEqual(r.status, 0, out.slice(-1500));
    assert.ok(/응답: 200/.test(out), out.slice(-800));
    assert.ok(/함께 기록 ai: /.test(out) && /^흐름: [0-9a-f]{8}/m.test(out), out.slice(-800));
    const idx = S.index(root);
    assert.strictEqual(idx.length, 2, '부르는 쪽 · 불리는 쪽 기록이 하나씩');
    const web = idx.find((e) => e.repo === 'web'); const ai = idx.find((e) => e.repo === 'ai');
    assert.deepStrictEqual(web.req, [7]); assert.deepStrictEqual(ai.req, [7]);
    assert.ok(/^[0-9a-f]{32}$/.test(web.tp.id) && web.tp.id === ai.tp.id, '두 기록의 흐름 id 가 같다');
    assert.deepStrictEqual(web.tp.out.map((x) => x.path).sort(), ['/legacy', '/score'], 'fetch 와 http 모듈 호출 둘 다');
    assert.deepStrictEqual(ai.tp.in.map((x) => x.path).sort(), ['/legacy', '/score']);
    for (const x of ai.tp.in) assert.ok(web.tp.out.some((o) => o.span === x.parent && o.trace === x.trace), `받은 쪽의 parent 가 보낸 쪽의 span: ${x.path}`);
    assert.ok(web.tp.in.some((x) => x.path === '/order' && x.trace === web.tp.id), '첫 요청에도 흐름 id');
    assert.ok(/\(받음\)/.test(ai.title) && ai.mode === 'serve', ai.title);
    const f = S.flows(idx);
    assert.strictEqual(f.length, 1);
    assert.deepStrictEqual(f[0].items.map((x) => [x.repo, x.parent ? 'web' : null, x.how]), [['web', null, ''], ['ai', 'web', '헤더']]);
    // 기록에 헤더 · 자격증명이 남지 않는다
    const raw = idx.map((e) => fs.readFileSync(path.join(S.baseOf(root), e.rel), 'utf8')).join('\n');
    assert.ok(!/authorization|cookie/i.test(raw), '헤더는 기록하지 않는다');
    ok('실제 기록: web → ai 가 같은 흐름 id · traceparent 로 이어지고 요청 번호가 둘 다 붙는다');
  } finally {
    spawnSync(process.execPath, [path.join(__dirname, '..', '..', 'core', 'bin', 'report.js'), 'stop'], { cwd: root, encoding: 'utf8' }); // 링크용 서버
    spawnSync('pkill', ['-f', root]);
    try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* 남아도 된다 */ }
  }
})().then(() => { for (const m of done) console.log(`✔ ${m}`); console.log('tp-js.test.js: 통과'); }, (e) => { console.error(e.stack || e); process.exit(1); });
