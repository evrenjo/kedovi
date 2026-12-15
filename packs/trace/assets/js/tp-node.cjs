// kedovi trace 여러 서버 흐름 (Node): 들어온 요청의 traceparent 를 읽고, http · https 모듈로 나가는 로컬 호출에 붙인다. fetch 는 runtime.js 가 맡는다
/*
 * 들어온 요청: http.Server 의 request 이벤트를 감싸 traceparent 를 읽고(T.inbound), 그 요청을 처리하는 동안 흐름 id 를 기억한다 (als)
 * 나가는 호출: http.request · https.request (axios · got · node-fetch 가 쓴다). 로컬 주소(localhost · 127.0.0.1 · ::1 · host.docker.internal)에만 붙이고, 이미 있으면 그대로 둔다
 * 기록하는 동안만 단계를 남긴다. 본문 · 헤더는 적지 않는다. 기록기의 예외는 앱으로 나가지 않는다
 */
'use strict';

function install(T, als) {
  const http = require('node:http');
  const https = require('node:https');
  if (http.__kedoviTp) return;
  http.__kedoviTp = true;

  if (als) {
    const emit = http.Server.prototype.emit;
    http.Server.prototype.emit = function kedoviEmit(type, req) {
      if (type !== 'request' || !req || !req.headers) return emit.apply(this, arguments);
      let trace = null;
      try {
        const p = T.tpParse(req.headers.traceparent);
        trace = p ? p.trace : null;
        T.inbound({ header: req.headers.traceparent, method: req.method, path: req.url });
      } catch { /* 그대로 처리한다 */ }
      const args = arguments;
      return als.run({ trace }, () => emit.apply(this, args));
    };
  }

  for (const [mod, proto] of [[http, 'http:'], [https, 'https:']]) {
    const orig = mod.request;
    const wrapped = function kedoviRequest(...args) {
      let tp = null;
      let info = null;
      try {
        // (url | URL)[, options][, cb] 또는 (options[, cb])
        let url = null;
        let opt = null;
        let at = 0;
        if (typeof args[0] === 'string' || args[0] instanceof URL) { url = new URL(String(args[0])); at = 1; }
        if (args[at] && typeof args[at] === 'object' && typeof args[at] !== 'function') opt = args[at];
        const host = String((opt && (opt.hostname || opt.host)) || (url && url.hostname) || 'localhost').replace(/:\d+$/, '');
        const port = (opt && opt.port) || (url && url.port) || '';
        const pathname = (opt && opt.path) || (url && `${url.pathname}${url.search}`) || '/';
        const method = String((opt && opt.method) || 'GET').toUpperCase();
        const full = `${(opt && opt.protocol) || (url && url.protocol) || proto}//${host.includes(':') && !host.startsWith('[') ? `[${host}]` : host}${port ? `:${port}` : ''}${pathname}`;
        if (T.tpTarget(full)) {
          const headers = { ...((opt && opt.headers) || {}) };
          const key = Object.keys(headers).find((k) => k.toLowerCase() === 'traceparent');
          const n = T.tpNext(key ? headers[key] : '');
          if (n.value && !Array.isArray(opt && opt.headers)) {
            headers.traceparent = n.value;
            if (opt) args[at] = { ...opt, headers }; else args.splice(at, 0, { headers });
          }
          tp = { trace: n.trace, span: n.span };
        }
        info = { method, url: full, from: T.current(), t: Date.now() };
      } catch { /* 그대로 보낸다 */ }
      const req = orig.apply(this, args);
      if (info) {
        try {
          const done = (status, error) => { if (!info) return; const x = { method: info.method, url: info.url, status, ms: Date.now() - info.t, req: null, res: null }; if (error) x.error = error; if (tp) x.tp = tp; T.net({ from: info.from, x }); info = null; };
          req.once('response', (res) => done(res.statusCode));
          req.once('error', (e) => done(0, String((e && e.message) || e)));
        } catch { /* 기록만 빠진다 */ }
      }
      return req;
    };
    mod.request = wrapped;
    mod.get = function kedoviGet(...args) { const req = wrapped.apply(this, args); req.end(); return req; };
  }
}

module.exports = { install };
