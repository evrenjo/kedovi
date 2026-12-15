// trace Python traceparent 점검: 기록기를 실제 실행 경로(python -m kedovi_trace <서버> · pytest -p kedovi_trace)로 띄워
// 나가는 HTTP 기록 · 헤더 넣기(로컬만) · 있는 헤더 보존 · 들어온 헤더 읽기 · 기록이 꺼져 있을 때 손대지 않음을 본다
// 실행: node tp-python.test.js   (다른 파이썬으로: KEDOVI_TEST_PYTHON=/경로/python node tp-python.test.js. 없는 라이브러리는 건너뛴다)
'use strict';
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const py = require('./py');

const PYBIN = process.env.KEDOVI_TEST_PYTHON || 'python3';
const TID = '4bf92f3577b34da6a3ce929d0e0e4736';
const PRESET = '00-11111111111111111111111111111111-2222222222222222-01';
const HEX32 = /^[0-9a-f]{32}$/;
const tpOf = (v) => { const m = /^00-([0-9a-f]{32})-([0-9a-f]{16})-01$/.exec(v || ''); return m ? { trace: m[1], span: m[2] } : null; };

const ver = spawnSync(PYBIN, ['-c', 'import sys;print(sys.version_info[:2] >= (3, 8))'], { encoding: 'utf8' });
if (ver.status !== 0 || !/True/.test(ver.stdout)) { console.log('tp-python.test.js: 건너뜀 (python3 없음)'); process.exit(0); }
const has = (mod) => spawnSync(PYBIN, ['-c', `import ${mod}`], { stdio: 'ignore' }).status === 0;
const LIBS = Object.fromEntries(['requests', 'httpx', 'aiohttp', 'starlette', 'uvicorn', 'fastapi', 'flask', 'django', 'pytest'].map((m) => [m, has(m)]));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-trace-tp-'));
const put = (rel, text) => { const f = path.join(tmp, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); return f; };
const kids = new Set();
let failed = 0;
let passed = 0;
const skipped = [];

async function check(name, fn) {
  try { await fn(); passed += 1; console.log(`✔ ${name}`); } catch (e) { failed += 1; console.log(`✖ ${name}: ${String(e && e.message || e).split('\n').slice(0, 6).join('\n  ')}`); }
}
const skip = (what) => { skipped.push(what); console.log(`- 건너뜀: ${what}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const waitPort = async (port, ms = 30000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const ok = await new Promise((resolve) => { const c = net.connect(port, '127.0.0.1'); c.once('connect', () => { c.destroy(); resolve(true); }); c.once('error', () => resolve(false)); });
    if (ok) return true;
    await sleep(100);
  }
  return false;
};
const call = (method, url, headers = {}) => new Promise((resolve, reject) => {
  const r = http.request(url, { method, headers, agent: false }, (res) => { let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => resolve({ status: res.statusCode, body: b })); });
  r.setTimeout(30000, () => r.destroy(new Error(`응답 없음: ${url}`)));
  r.on('error', reject);
  r.end();
});

// ── 받는 쪽 서비스 (이 테스트가 띄운다): 받은 헤더 · 본문을 적어 둔다 ──
let seen = [];
const upstream = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    seen.push({ path: req.url, method: req.method, host: req.headers.host, tp: req.headers.traceparent, body });
    const text = JSON.stringify({ ok: true, path: req.url });
    res.writeHead(200, req.url.includes('chunked') ? { 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) }); // 길이를 주지 않으면 chunked
    res.end(text);
  });
});
const got = (p) => seen.filter((s) => s.path === p);
const one = (p) => { const l = got(p); assert.strictEqual(l.length, 1, `${p} 를 받은 횟수 ${l.length}`); return l[0]; };

/** 기록기를 서버 모드로 띄운다 (kedovi trace run --request 와 같은 방식: python -m kedovi_trace <서버 명령>, 표준 입력 start · stop) */
async function record(dir, serve, port, extra, drive) {
  const out = path.join(dir, `out-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
  const child = spawn(PYBIN, ['-m', 'kedovi_trace', ...serve], { cwd: dir, env: py.env(dir, out, {}, { KEDOVI_TRACE_MODE: 'request', KEDOVI_TRACE_ID: '', KEDOVI_TRACE_ENGINE: '', ...extra }), stdio: ['pipe', 'pipe', 'pipe'] });
  kids.add(child);
  let so = '';
  let se = '';
  child.stdout.on('data', (b) => { so += b; });
  child.stderr.on('data', (b) => { se += b; });
  const word = async (w, ms) => { const until = Date.now() + ms; while (!so.includes(w) && child.exitCode === null && Date.now() < until) await sleep(50); return so.includes(w); };
  try {
    assert.ok(await word('ATTACHED', 30000), `기록기가 붙지 않음\n${se.slice(-1500)}`);
    assert.ok(await waitPort(port), `서버가 열리지 않음 (${serve.join(' ')})\n${se.slice(-1500)}`);
    await drive({ start: async () => { child.stdin.write('start\n'); assert.ok(await word('ARMED', 10000), '기록이 켜지지 않음'); } });
    await sleep(300); // 응답 뒤 남은 처리
    child.stdin.write('stop\n');
    assert.ok(await word('WRITTEN', 30000), `기록을 쓰지 못함\n${se.slice(-1500)}`);
    return JSON.parse(fs.readFileSync(out, 'utf8'));
  } finally {
    child.kill('SIGKILL');
    kids.delete(child);
  }
}

/** 파이썬을 끝까지 돌린다 (받는 쪽 서버가 같은 노드에서 돌므로 동기 실행은 쓰지 못한다) */
const runPy = (args, opts) => new Promise((resolve) => {
  const child = spawn(PYBIN, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
  kids.add(child);
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (b) => { stdout += b; });
  child.stderr.on('data', (b) => { stderr += b; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 120000);
  child.on('close', (status) => { clearTimeout(timer); kids.delete(child); resolve({ status, stdout, stderr }); });
});

const netSteps = (raw, suffix) => raw.steps.filter((s) => s.k === 'net' && s.x.url.endsWith(suffix));
const oneNet = (raw, suffix) => { const l = netSteps(raw, suffix); assert.strictEqual(l.length, 1, `${suffix} net 단계 수 ${l.length} (한 요청은 한 번만 기록)`); return l[0]; };
/** 받은 헤더와 기록이 같은 span 을 가리키는가 → net 단계 */
function joined(raw, p, trace) {
  const h = tpOf(one(p).tp);
  assert.ok(h, `${p}: 받은 쪽에 traceparent 가 없거나 모양이 틀림 (${one(p).tp})`);
  if (trace) assert.strictEqual(h.trace, trace, `${p}: trace id`);
  const s = oneNet(raw, p);
  assert.deepStrictEqual(s.x.tp, h, `${p}: net 단계의 tp 가 받은 헤더와 같아야`);
  return s;
}

// ── 프로젝트 1: 표준 라이브러리 서버가 요청을 받아 다른 서비스를 부른다 ──
function outboundProject() {
  put('out/svc.py', `import asyncio
import http.client
import socket
import urllib.request

PRESET = "${PRESET}"


def get(url, headers=None, data=None):
    req = urllib.request.Request(url, data=data, headers=headers or {})
    with urllib.request.urlopen(req, timeout=5) as r:
        return r.read().decode()


def fanout(up, dead):
    used = {}
    base = f"http://127.0.0.1:{up}"
    get(base + "/urllib", {"Authorization": "Bearer s3cr3t-xyz", "Content-Type": "application/json"}, b'{"a": 1}')
    get(f"http://localhost:{up}/localhost")
    get(base + "/chunked")
    get(base + "/keep", {"traceparent": PRESET})
    conn = http.client.HTTPConnection("api.example.com", 80)  # 로컬이 아닌 이름 (연결만 이 PC 로 돌려 둔다: 인터넷에 나가지 않는다)
    conn.sock = socket.create_connection(("127.0.0.1", up))
    conn.request("GET", "/remote")
    conn.getresponse().read()
    conn.close()
    try:
        get(f"http://127.0.0.1:{dead}/dead")
    except Exception as e:
        used["dead"] = type(e).__name__
    try:
        import requests
        requests.post(base + "/requests", json={"k": "v"}, timeout=5).text
        requests.get(base + "/requests-keep", headers={"traceparent": PRESET}, timeout=5)
        used["requests_chunked"] = requests.get(base + "/requests-chunked", timeout=5).text
        used["requests"] = True
    except ImportError:
        pass
    try:
        import httpx
        with httpx.Client() as c:
            c.post(base + "/httpx", content=b"hx")
            c.get(base + "/httpx-keep", headers={"traceparent": PRESET})

        def mock(request):
            if request.url.host == "127.0.0.1":
                return httpx.Response(302, headers={"location": "http://api.example.com/final", "x-tp": request.headers.get("traceparent", "")})
            return httpx.Response(200, json={"tp": request.headers.get("traceparent", "")})

        with httpx.Client(transport=httpx.MockTransport(mock), follow_redirects=True) as c:
            r = c.get("http://127.0.0.1:1/hop")
            used["httpx_redirect"] = {"first": r.history[0].headers.get("x-tp"), "last": r.json()["tp"]}
            used["httpx_remote"] = c.get("http://api.example.com/direct").json()["tp"]

        async def many():
            async with httpx.AsyncClient() as c:
                await c.get(base + "/httpx-async")
                await asyncio.gather(c.get(base + "/httpx-g1"), c.get(base + "/httpx-g2"))

        asyncio.run(many())
        used["httpx"] = True
    except ImportError:
        pass
    try:
        import aiohttp

        async def go():
            async with aiohttp.ClientSession() as s:
                async with s.post(base + "/aiohttp", json={"n": 1}) as r:
                    await r.text()
                async with s.get(base + "/aiohttp-keep", headers={"traceparent": PRESET}) as r:
                    await r.text()

        asyncio.run(go())
        used["aiohttp"] = True
    except ImportError:
        pass
    return used
`);
  put('out/app.py', `import http.client
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import svc

UP, DEAD = int(sys.argv[2]), int(sys.argv[3])


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path == "/go":
            body = svc.fanout(UP, DEAD)
        else:
            body = {"up": svc.get(f"http://127.0.0.1:{UP}{self.path}"), "patched": bool(getattr(http.client.HTTPConnection.putrequest, "_kedovi_tp", False))}
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
`);
  return path.join(tmp, 'out');
}

async function outbound(engine, UP) {
  const dir = outboundProject();
  const port = await freePort();
  const dead = await freePort();
  seen = [];
  let used = null;
  let quiet = null;
  const raw = await record(dir, ['app.py', String(port), String(UP), String(dead)], port, { KEDOVI_TRACE_ID: TID, KEDOVI_TRACE_ENGINE: engine }, async ({ start }) => {
    quiet = JSON.parse((await call('GET', `http://127.0.0.1:${port}/quiet`)).body);
    await start();
    const r = await call('GET', `http://127.0.0.1:${port}/go`);
    assert.strictEqual(r.status, 200, r.body);
    used = JSON.parse(r.body);
  });
  const text = JSON.stringify(raw);

  await check(`${engine}: 기록을 켜기 전에는 감싸지 않고 헤더도 넣지 않는다`, () => {
    assert.strictEqual(quiet.patched, false, '기록 전에 http.client 가 감싸져 있음');
    assert.strictEqual(one('/quiet').tp, undefined, '기록 전 요청에 traceparent 가 붙음');
    assert.strictEqual(netSteps(raw, '/quiet').length, 0);
  });
  await check(`${engine}: urllib 로 로컬 서비스 호출: 헤더를 넣고 net 단계가 같은 span 을 가리킨다`, () => {
    const s = joined(raw, '/urllib', TID);
    assert.strictEqual(s.x.method, 'POST');
    assert.strictEqual(s.x.status, 200);
    assert.strictEqual(s.x.req, '{"a": 1}');
    assert.strictEqual(s.x.res, JSON.stringify({ ok: true, path: '/urllib' }), '앱이 읽은 응답 본문');
    assert.ok(Number.isInteger(s.x.ms) && s.x.ms >= 0 && Number.isInteger(s.t));
    assert.deepStrictEqual(Object.keys(s.x).sort(), ['method', 'ms', 'req', 'res', 'status', 'tp', 'url'], '헤더는 기록하지 않는다');
    const site = raw.steps[s.site];
    assert.ok(site && site.k === 'line' && site.src === 'svc.py' && site.m === 'get', '요청을 보낸 프로젝트 줄에 붙는다');
    assert.ok(s.c === site.c && s.d === site.d && s.ln === site.ln && s.i === raw.steps.indexOf(s), '호출 · 깊이 · 줄 · 순번');
    joined(raw, '/localhost', TID);
    assert.strictEqual(joined(raw, '/chunked', TID).x.res, JSON.stringify({ ok: true, path: '/chunked' }), 'chunked 응답도 앱이 읽은 대로');
    assert.ok(!text.includes('s3cr3t-xyz'), '헤더의 비밀값이 기록에 남음');
  });
  await check(`${engine}: 이미 있는 traceparent 는 그대로 두고 읽기만 한다`, () => {
    assert.strictEqual(one('/keep').tp, PRESET);
    assert.deepStrictEqual(oneNet(raw, '/keep').x.tp, tpOf(PRESET));
  });
  await check(`${engine}: 로컬이 아닌 호스트에는 헤더를 넣지 않는다`, () => {
    const r = one('/remote');
    assert.ok(/^api\.example\.com/.test(r.host), `받은 Host ${r.host}`);
    assert.strictEqual(r.tp, undefined, '로컬이 아닌 호스트에 traceparent 가 나감');
    const s = oneNet(raw, '/remote');
    assert.strictEqual(s.x.url, 'http://api.example.com/remote');
    assert.ok(!('tp' in s.x) && s.x.status === 200, 'net 단계에 tp 가 없어야');
  });
  await check(`${engine}: 실패한 요청은 status 0 과 error 로 남고 앱은 원래 예외를 받는다`, () => {
    assert.ok(used.dead, '앱이 예외를 받지 못함');
    const s = oneNet(raw, '/dead');
    assert.ok(s.x.status === 0 && typeof s.x.error === 'string' && s.x.error.length > 0 && s.x.res === null);
  });
  await check(`${engine}: 최상위 tp (흐름 ID = KEDOVI_TRACE_ID, 프레임워크 없는 서버라 in 은 비어 있다)`, () => {
    assert.deepStrictEqual(raw.tp, { id: TID, in: [] });
    assert.ok(raw.version === 1 && raw.lang === 'python' && raw.mode === 'request' && Array.isArray(raw.notes), '기존 필드');
    assert.deepStrictEqual(raw.notes, [], `기록기 알림: ${raw.notes.join(' / ')}`);
  });
  if (used.requests) {
    await check(`${engine}: requests (urllib3) 도 한 번만 기록하고 헤더를 넣는다`, () => {
      const s = joined(raw, '/requests', TID);
      assert.strictEqual(s.x.req, '{"k": "v"}');
      assert.strictEqual(s.x.res, JSON.stringify({ ok: true, path: '/requests' }));
      assert.strictEqual(one('/requests-keep').tp, PRESET);
      const ch = joined(raw, '/requests-chunked', TID); // urllib3 는 chunked 응답을 소켓에서 직접 읽는다: 본문은 못 남겨도 앱은 그대로 받아야
      assert.strictEqual(used.requests_chunked, JSON.stringify({ ok: true, path: '/requests-chunked' }), '앱이 받은 응답이 달라짐');
      assert.ok(ch.x.status === 200 && (ch.x.res === null || ch.x.res === used.requests_chunked));
      assert.deepStrictEqual(oneNet(raw, '/requests-keep').x.tp, tpOf(PRESET));
    });
  } else if (engine === 'monitoring') skip('requests 없음 (pip install requests)');
  if (used.httpx) {
    await check(`${engine}: httpx (동기 · 비동기 · gather): 헤더 · 본문 · 보존`, () => {
      const s = joined(raw, '/httpx', TID);
      assert.strictEqual(s.x.req, 'hx');
      assert.strictEqual(s.x.res, JSON.stringify({ ok: true, path: '/httpx' }));
      assert.strictEqual(one('/httpx-keep').tp, PRESET);
      assert.deepStrictEqual(oneNet(raw, '/httpx-keep').x.tp, tpOf(PRESET));
      for (const p of ['/httpx-async', '/httpx-g1', '/httpx-g2']) assert.ok(joined(raw, p, TID).c >= 0, `${p}: 프로젝트 호출에 붙어야`);
      assert.strictEqual(raw.steps[oneNet(raw, '/httpx-async').site].m, 'many');
    });
    await check(`${engine}: httpx 리다이렉트: 로컬에는 넣고, 따라간 바깥 호스트에는 넣지 않는다`, () => {
      assert.ok(tpOf(used.httpx_redirect.first), `첫 요청(로컬) 헤더 ${used.httpx_redirect.first}`);
      assert.strictEqual(used.httpx_redirect.last, '', '리다이렉트로 바깥 호스트에 traceparent 가 나감');
      assert.strictEqual(used.httpx_remote, '', '바깥 호스트에 traceparent 가 나감');
      assert.ok(!('tp' in oneNet(raw, '/direct').x));
      assert.deepStrictEqual(oneNet(raw, '/hop').x.tp, tpOf(used.httpx_redirect.first));
    });
  } else if (engine === 'monitoring') skip('httpx 없음 (pip install httpx)');
  if (used.aiohttp) {
    await check(`${engine}: aiohttp: 헤더 · 요청 본문 · 보존 (응답 본문은 스트림이라 null)`, () => {
      const s = joined(raw, '/aiohttp', TID);
      assert.strictEqual(s.x.req, '{"n": 1}');
      assert.ok(s.x.status === 200 && s.x.res === null && s.c >= 0);
      assert.strictEqual(one('/aiohttp-keep').tp, PRESET);
      assert.deepStrictEqual(oneNet(raw, '/aiohttp-keep').x.tp, tpOf(PRESET));
    });
  } else if (engine === 'monitoring') skip('aiohttp 없음 (pip install aiohttp)');
}

// ── 프로젝트 2: 웹 프레임워크 서버가 traceparent 를 받고, 그 흐름 ID 로 다음 서비스를 부른다 ──
const VIEW = `import os
import urllib.request

UP = os.environ["TP_UP"]


def up(path):
    with urllib.request.urlopen(f"http://127.0.0.1:{UP}{path}", timeout=5) as r:
        return r.read().decode()
`;
const FRAMEWORKS = {
  starlette: {
    needs: ['starlette', 'uvicorn'],
    files: { 'app.py': `from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route

from view import up


def first(request):
    return JSONResponse({"up": up("/chain-first")})


async def second(request):
    return JSONResponse({"up": up("/chain-second")})


app = Starlette(routes=[Route("/first", first), Route("/second", second, methods=["POST"])])
` },
    serve: (port) => ['uvicorn', 'app:app', '--host', '127.0.0.1', '--port', String(port)],
  },
  fastapi: {
    needs: ['fastapi', 'uvicorn'],
    files: { 'app.py': `from fastapi import FastAPI

from view import up

app = FastAPI()


@app.get("/first")
def first():
    return {"up": up("/chain-first")}


@app.post("/second")
async def second():
    return {"up": up("/chain-second")}
` },
    serve: (port) => ['uvicorn', 'app:app', '--host', '127.0.0.1', '--port', String(port)],
  },
  flask: {
    needs: ['flask'],
    files: { 'app.py': `from flask import Flask

from view import up

app = Flask(__name__)


@app.get("/first")
def first():
    return {"up": up("/chain-first")}


@app.post("/second")
def second():
    return {"up": up("/chain-second")}
` },
    serve: (port) => ['flask', '--app', 'app:app', 'run', '--no-reload', '--port', String(port)],
  },
  django: {
    needs: ['django'],
    files: {
      'urls.py': `from django.http import JsonResponse
from django.urls import path
from django.views.decorators.csrf import csrf_exempt

from view import up


def first(request):
    return JsonResponse({"up": up("/chain-first")})


@csrf_exempt
def second(request):
    return JsonResponse({"up": up("/chain-second")})


urlpatterns = [path("first", first), path("second", second)]
`,
      'serve.py': `import sys

from django.conf import settings

settings.configure(DEBUG=False, ALLOWED_HOSTS=["*"], ROOT_URLCONF="urls", SECRET_KEY="x", MIDDLEWARE=[])

from django.core.management import execute_from_command_line

execute_from_command_line(["serve.py", "runserver", "--noreload", "--skip-checks", f"127.0.0.1:{sys.argv[1]}"])
`,
    },
    serve: (port) => ['serve.py', String(port)],
  },
};

async function inbound(name, UP) {
  const fw = FRAMEWORKS[name];
  const dir = path.join(tmp, `in-${name}`);
  put(`in-${name}/view.py`, VIEW);
  for (const [f, text] of Object.entries(fw.files)) put(`in-${name}/${f}`, text);
  const port = await freePort();
  const T = 'aaaabbbbccccddddeeeeffff00001111';
  const S = '1234567890abcdef';
  seen = [];
  const raw = await record(dir, fw.serve(port), port, { TP_UP: String(UP) }, async ({ start }) => {
    await start();
    for (const [m, p, h] of [['GET', '/first', { traceparent: `00-${T}-${S}-01` }], ['POST', '/second', {}], ['GET', '/first', { traceparent: 'not-a-traceparent' }]]) {
      const r = await call(m, `http://127.0.0.1:${port}${p}`, h);
      assert.strictEqual(r.status, 200, `${m} ${p} → ${r.status} ${r.body.slice(0, 300)}`);
    }
  });
  await check(`${name}: 들어온 traceparent 를 tp.in 에 남기고 (없거나 틀리면 parent null), 흐름 ID 는 첫 요청의 trace`, () => {
    assert.strictEqual(raw.tp.in.length, 3, `tp.in ${JSON.stringify(raw.tp.in)}`);
    const [a, b, c] = raw.tp.in;
    assert.deepStrictEqual({ trace: a.trace, parent: a.parent, method: a.method, path: a.path }, { trace: T, parent: S, method: 'GET', path: '/first' });
    assert.deepStrictEqual(Object.keys(a).sort(), ['i', 'method', 'parent', 'path', 't', 'trace']);
    assert.ok(Number.isInteger(a.i) && a.i >= 0 && Number.isInteger(a.t) && b.i >= a.i);
    assert.ok(b.parent === null && HEX32.test(b.trace) && b.trace !== T && b.method === 'POST' && b.path === '/second', `헤더 없는 요청 ${JSON.stringify(b)}`);
    assert.ok(c.parent === null && c.trace === b.trace, '틀린 헤더는 없는 것으로, 같은 프로세스 ID');
    assert.strictEqual(raw.tp.id, T);
    assert.deepStrictEqual(raw.notes, [], `기록기 알림: ${raw.notes.join(' / ')}`);
  });
  await check(`${name}: 요청을 처리하며 부른 다음 서비스에 같은 trace · 새 span 을 넘긴다`, () => {
    const firsts = got('/chain-first').map((s) => tpOf(s.tp));
    assert.ok(firsts.length === 2 && firsts[0] && firsts[1], `받은 헤더 ${JSON.stringify(got('/chain-first'))}`);
    assert.strictEqual(firsts[0].trace, T, '들어온 trace 를 이어 받아야');
    assert.notStrictEqual(firsts[0].span, S, 'span 은 새로');
    assert.strictEqual(firsts[1].trace, raw.tp.in[2].trace);
    assert.strictEqual(tpOf(one('/chain-second').tp).trace, raw.tp.in[1].trace);
    const steps = netSteps(raw, '/chain-first');
    assert.deepStrictEqual(steps.map((s) => s.x.tp), firsts);
    assert.ok(steps.every((s) => s.c >= 0 && raw.steps[s.site].src === 'view.py'), '프로젝트 호출에 붙어야');
  });
}

// ── 직접 실행: 기록 전 · 중 · 후에 감싼 것이 생기고 사라지는가, KEDOVI_TRACE_NET=off ──
async function lifecycle(UP) {
  put('life/run.py', `import http.client
import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
import kedovi_trace

KEYS = ("putrequest", "putheader", "endheaders", "send", "getresponse")
RKEYS = ("read", "read1", "readinto")
orig = [http.client.HTTPConnection.__dict__[k] for k in KEYS] + [http.client.HTTPResponse.__dict__[k] for k in RKEYS]


def same():
    return orig == [http.client.HTTPConnection.__dict__[k] for k in KEYS] + [http.client.HTTPResponse.__dict__[k] for k in RKEYS]


def get(path):
    with urllib.request.urlopen(f"http://127.0.0.1:{sys.argv[1]}{path}", timeout=5) as r:
        return r.read().decode()


rec = kedovi_trace.recorder()
meta = len(sys.meta_path)
out = {"before": same()}
get("/off-before")
rec.start()
out["during"] = same()
get("/on")
rec.stop()
out["after"] = same() and len(sys.meta_path) == meta
get("/off-after")
print(json.dumps(out))
`);
  const dir = path.join(tmp, 'life');
  const run = async (extra) => {
    seen = [];
    const out = path.join(dir, 'out.json');
    const r = await runPy([path.join(dir, 'run.py'), String(UP)], { env: py.env(dir, out, {}, { KEDOVI_TRACE_ID: '', KEDOVI_TRACE_ENGINE: '', ...extra }) });
    assert.strictEqual(r.status, 0, r.stderr);
    return { state: JSON.parse(r.stdout.trim().split('\n').pop()), raw: JSON.parse(fs.readFileSync(out, 'utf8')) };
  };
  await check('기록하는 동안만 감싸고, 끝나면 원래대로 돌려놓는다 (흐름 ID 는 프로세스에서 만든 값)', async () => {
    const { state, raw } = await run({});
    assert.deepStrictEqual(state, { before: true, during: false, after: true });
    assert.ok(one('/off-before').tp === undefined && one('/off-after').tp === undefined, '기록 밖 요청에 헤더가 붙음');
    const s = joined(raw, '/on');
    assert.ok(HEX32.test(raw.tp.id) && raw.tp.id === s.x.tp.trace, `흐름 ID ${raw.tp.id}`);
    assert.strictEqual(raw.steps.filter((x) => x.k === 'net').length, 1);
  });
  await check('KEDOVI_TRACE_NET=off: 감싸지 않고 기록하지 않는다 (tp 자리는 그대로)', async () => {
    const { state, raw } = await run({ KEDOVI_TRACE_NET: 'off', KEDOVI_TRACE_ID: TID });
    assert.deepStrictEqual(state, { before: true, during: true, after: true });
    assert.strictEqual(one('/on').tp, undefined);
    assert.strictEqual(raw.steps.filter((x) => x.k === 'net').length, 0);
    assert.deepStrictEqual(raw.tp, { id: TID, in: [] });
  });
  await check('호스트 · 헤더 판정 (로컬만 · 모양 검사)', () => {
    const r = spawnSync(PYBIN, ['-c', `import json, kedovi_trace as a
hosts = ["localhost", "LOCALHOST", "localhost.", "127.0.0.1", "::1", "[::1]", "host.docker.internal", "example.com", "localhost.example.com", "127.0.0.1.example.com", "10.0.0.5", "192.168.0.2", "", None]
tps = ["00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01", " 00-4BF92F3577B34DA6A3CE929D0E0E4736-00F067AA0BA902B7-00 ", "00-00000000000000000000000000000000-00f067aa0ba902b7-01", "00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01", "ff-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01", "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01-extra", "01-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01-extra", "garbage", "", None]
print(json.dumps({"hosts": [a.tp_local(h) for h in hosts], "tps": [bool(a.tp_parse(t)) for t in tps]}))`], { env: py.env(dir, path.join(dir, 'x.json'), {}), encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stderr);
    const v = JSON.parse(r.stdout);
    assert.deepStrictEqual(v.hosts, [true, true, true, true, true, true, true, false, false, false, false, false, false, false]);
    assert.deepStrictEqual(v.tps, [true, true, false, false, false, false, true, false, false, false]);
  });
}

// ── pytest 플러그인 경로 (kedovi trace run --test 와 같은 인자) ──
async function viaPytest(UP) {
  put('pt/pyproject.toml', '[project]\nname = "x"\nversion = "0"\n');
  put('pt/tests/test_call.py', `import os
import urllib.request


def get(path):
    with urllib.request.urlopen(f"http://127.0.0.1:{os.environ['TP_UP']}{path}", timeout=5) as r:
        return r.read().decode()


def test_call():
    assert "pytest-on" in get("/pytest-on")


def test_after():
    assert "pytest-after" in get("/pytest-after")
`);
  const dir = path.join(tmp, 'pt');
  const out = path.join(dir, 'out.json');
  seen = [];
  const r = await runPy(['-m', 'pytest', '-p', 'kedovi_trace', '-p', 'no:cacheprovider', '-q', 'tests/test_call.py'], { cwd: dir, env: py.env(dir, out, {}, { KEDOVI_TRACE_TEST: 'tests/test_call.py::test_call', KEDOVI_TRACE_ID: TID, KEDOVI_TRACE_ENGINE: '', TP_UP: String(UP) }) });
  await check('pytest 플러그인: 기록한 테스트의 요청만 헤더 · net 단계, 뒤 테스트는 손대지 않는다', () => {
    assert.strictEqual(r.status, 0, `${r.stdout}\n${r.stderr}`);
    const raw = JSON.parse(fs.readFileSync(out, 'utf8'));
    const s = joined(raw, '/pytest-on', TID);
    assert.strictEqual(raw.steps[s.site].m, 'get');
    assert.strictEqual(one('/pytest-after').tp, undefined, '기록이 끝난 뒤 테스트의 요청에 헤더가 붙음');
    assert.deepStrictEqual(raw.tp, { id: TID, in: [] });
  });
}

(async () => {
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const UP = upstream.address().port;
  try {
    await outbound('monitoring', UP);
    await outbound('settrace', UP);
    for (const name of Object.keys(FRAMEWORKS)) {
      const miss = FRAMEWORKS[name].needs.filter((m) => !LIBS[m]);
      if (miss.length) { skip(`들어온 요청 ${name}: ${miss.join(' · ')} 없음`); continue; }
      try { await inbound(name, UP); } catch (e) { failed += 1; console.log(`✖ ${name}: ${String(e && e.message || e).split('\n').slice(0, 8).join('\n  ')}`); }
    }
    await lifecycle(UP);
    if (LIBS.pytest) await viaPytest(UP); else skip('pytest 플러그인 경로: pytest 없음');
  } catch (e) {
    failed += 1;
    console.log(`✖ 실행 오류: ${e && e.stack || e}`);
  } finally {
    for (const k of kids) k.kill('SIGKILL');
    upstream.close();
    if (upstream.closeAllConnections) upstream.closeAllConnections();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`tp-python.test.js: ${failed ? `${failed}건 실패` : '통과'} (확인 ${passed}건${skipped.length ? ` · 건너뜀 ${skipped.length}건` : ''})`);
  process.exit(failed ? 1 : 0);
})();
