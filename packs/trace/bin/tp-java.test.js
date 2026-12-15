// Recorder.java 의 HTTP 연결 정보(traceparent) 점검: 실제 JVM 을 띄워 보내는 요청에 헤더가 붙는지, 받은 요청의 헤더를 읽는지 본다. 실행: node tp-java.test.js
// 1) JDK 만: HttpURLConnection · java.net.http  2) Spring RestTemplate · RestClient + 서블릿(MockHttpServletRequest)  3) 내장 Tomcat 에 실제 요청
// 2 · 3 은 이 PC 의 Gradle · Maven 캐시에 jar 가 있을 때만 (내려받지 않는다). 없으면 건너뛰고 알린다
'use strict';
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const RECORDER = path.join(__dirname, '..', 'assets', 'java', 'Recorder.java');
const ok = (s) => console.log(`✔ ${s}`);
const skip = (s) => console.log(`- 건너뜀: ${s}`);

if (spawnSync('javac', ['-version'], { encoding: 'utf8' }).status !== 0 || spawnSync('java', ['-version'], { encoding: 'utf8' }).status !== 0) {
  console.log('tp-java.test.js: JDK 없음, 건너뜀');
  process.exit(0);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-tp-java-'));
const put = (rel, text) => { const f = path.join(tmp, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); return f; };
const hex = (n) => require('crypto').randomBytes(n).toString('hex');
const freePort = () => 20000 + Math.floor(Math.random() * 20000);
const TP = /^00-([0-9a-f]{32})-([0-9a-f]{16})-01$/;

// ── 캐시에서 jar 찾기 ──
const cmpVer = (a, b) => { const x = a.split(/[.-]/).map(Number); const y = b.split(/[.-]/).map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
function versions(group, artifact) {
  const out = new Map();
  const gradle = path.join(os.homedir(), '.gradle', 'caches', 'modules-2', 'files-2.1', group, artifact);
  const m2 = path.join(os.homedir(), '.m2', 'repository', ...group.split('.'), artifact);
  const ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
  for (const v of ls(gradle)) for (const h of ls(path.join(gradle, v))) { const f = path.join(gradle, v, h, `${artifact}-${v}.jar`); if (fs.existsSync(f)) out.set(v, f); }
  for (const v of ls(m2)) { const f = path.join(m2, v, `${artifact}-${v}.jar`); if (fs.existsSync(f) && !out.has(v)) out.set(v, f); }
  return out;
}
function pick(group, artifact, re) {
  const vs = versions(group, artifact);
  const v = [...vs.keys()].filter((x) => re.test(x)).sort(cmpVer).pop();
  return v ? vs.get(v) : null;
}
function springJars() { // 같은 판의 6.x (JDK 17 로 돈다)
  const web = versions('org.springframework', 'spring-web');
  for (const v of [...web.keys()].filter((x) => /^6\./.test(x)).sort(cmpVer).reverse()) {
    const rest = ['spring-core', 'spring-jcl', 'spring-test'].map((a) => versions('org.springframework', a).get(v));
    if (rest.every(Boolean)) return [web.get(v), ...rest];
  }
  return null;
}
const servletJars = () => { const t = pick('org.apache.tomcat.embed', 'tomcat-embed-core', /^10\.1\./); const a = pick('jakarta.annotation', 'jakarta.annotation-api', /^2\./); return t && a ? [t, a] : null; };
const micrometerJars = () => {
  const o = versions('io.micrometer', 'micrometer-observation');
  const c = versions('io.micrometer', 'micrometer-commons');
  const v = [...o.keys()].filter((x) => c.has(x)).sort(cmpVer).pop();
  return v ? [o.get(v), c.get(v)] : null;
};

function compile(name, src, cp) {
  const out = path.join(tmp, name, 'out');
  const r = spawnSync('javac', ['-g', '-nowarn', '-d', out, ...(cp.length ? ['-cp', cp.join(path.delimiter)] : []), src], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, `javac ${name}: ${r.stderr}`);
  return [out, ...cp].join(path.delimiter);
}

/** test 모드: 대상 JVM 을 suspend=y 로 띄우고 기록기를 끝까지 돌린다 */
function recordTest(cp, main, entry, appArgs, recArgs) {
  const port = freePort();
  const raw = path.join(tmp, `${main}.raw.json`);
  const app = spawn('java', [`-agentlib:jdwp=transport=dt_socket,server=y,suspend=y,address=127.0.0.1:${port}`, '-cp', cp, main, ...appArgs], { stdio: 'ignore' });
  const rec = spawnSync('java', ['--add-modules', 'jdk.jdi', RECORDER, '--port', String(port), '--include', 'demo.tp', '--out', raw, '--entry', entry, '--attach-timeout', '60', ...recArgs], { encoding: 'utf8', timeout: 240000 });
  app.kill();
  assert.strictEqual(rec.status, 0, `기록기: ${rec.stderr}`);
  return JSON.parse(fs.readFileSync(raw, 'utf8'));
}

const readGot = (file) => Object.fromEntries(fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }));
const netOf = (tr, tail) => tr.steps.filter((s) => s.k === 'net' && s.x.url && s.x.url.split('?')[0].endsWith(tail));
const noTpNotes = (tr) => assert.deepStrictEqual((tr.notes || []).filter((n) => /traceparent|흐름 ID/.test(n)), [], '기록기 알림 없음');

/** 받은 헤더가 주어진 흐름 ID 이고, 그 요청 단계가 같은 span 을 적었는지 */
function joined(tr, got, tail, trace, label) {
  const m = TP.exec(got[tail] || '');
  assert.ok(m, `${label}: 받은 헤더 모양 (${got[tail]})`);
  assert.strictEqual(m[1], trace, `${label}: 흐름 ID`);
  const ns = netOf(tr, tail);
  assert.strictEqual(ns.length, 1, `${label}: 요청 단계 1개 (${ns.length})`);
  assert.deepStrictEqual(ns[0].x.tp, { trace, span: m[2] }, `${label}: 단계의 tp`);
  assert.ok(ns[0].x.req === null && ns[0].x.res === null && typeof ns[0].t === 'number' && typeof ns[0].d === 'number', `${label}: 단계 모양`);
  return ns[0];
}

// 받은 요청마다 「경로=traceparent 값들(| 로 이음, 없으면 -)」 을 모으는 작은 서버 (JDK 내장)
const SINK = `
  static final java.util.Map<String, String> got = new java.util.concurrent.ConcurrentHashMap<>();
  static int sink() throws Exception {
    com.sun.net.httpserver.HttpServer s = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
    s.createContext("/", x -> {
      java.util.List<String> h = x.getRequestHeaders().get("traceparent");
      String p = x.getRequestURI().getPath();
      got.put(p, h == null ? "-" : String.join("|", h));
      x.getRequestBody().readAllBytes();
      byte[] b = "ok".getBytes();
      x.sendResponseHeaders(p.contains("post") ? 201 : 200, b.length);
      x.getResponseBody().write(b);
      x.close();
    });
    s.start();
    return s.getAddress().getPort();
  }
  static void save(String file) throws Exception {
    StringBuilder b = new StringBuilder();
    for (java.util.Map.Entry<String, String> e : got.entrySet()) b.append(e.getKey()).append('=').append(e.getValue()).append('\\n');
    java.nio.file.Files.writeString(java.nio.file.Path.of(file), b.toString());
  }
`;

// ── 1) JDK 만: HttpURLConnection · java.net.http.HttpClient ──
function jdkOnly() {
  const ID = hex(16);
  const KEPT = `00-${hex(16)}-${hex(8)}-01`;
  const KEPT2 = `00-${hex(16)}-${hex(8)}-01`;
  const src = put('jdk/src/demo/tp/Client.java', `package demo.tp;

import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

public class Client {
${SINK}
  int port;

  int huc(String url, String header, String body) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    if (header != null) c.setRequestProperty("traceparent", header);
    if (body != null) {
      c.setDoOutput(true);
      c.getOutputStream().write(body.getBytes());
    }
    int code = c.getResponseCode();
    c.getInputStream().readAllBytes();
    return code;
  }

  public int run() throws Exception {
    int n = 0;
    n += huc("http://127.0.0.1:" + port + "/huc?q=1", null, null);
    n += huc("http://localhost:" + port + "/huc-post", null, "{}");
    n += huc("http://127.0.0.1:" + port + "/huc-kept", "${KEPT}", null);
    n += huc("http://remote.invalid/huc-remote", null, null);
    HttpClient hc = HttpClient.newBuilder().proxy(HttpClient.Builder.NO_PROXY).build();
    n += hc.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/jdk")).build(), HttpResponse.BodyHandlers.ofString()).statusCode();
    n += hc.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/jdk-kept")).header("traceparent", "${KEPT2}").build(), HttpResponse.BodyHandlers.ofString()).statusCode();
    return n;
  }

  public static void main(String[] a) throws Exception {
    Client c = new Client();
    c.port = sink();
    // 로컬이 아닌 주소(remote.invalid)는 프록시 설정으로 같은 서버가 받는다: 인터넷에 나가지 않고 「로컬이 아닌 주소」 를 실제로 보낸다
    System.setProperty("http.proxyHost", "127.0.0.1");
    System.setProperty("http.proxyPort", String.valueOf(c.port));
    c.run();
    save(a[0]);
    System.exit(0);
  }
}
`);
  const gotFile = path.join(tmp, 'jdk.got');
  const tr = recordTest(compile('jdk', src, []), 'demo.tp.Client', 'demo.tp.Client#run', [gotFile], ['--trace-id', ID]);
  const got = readGot(gotFile);
  noTpNotes(tr);
  assert.deepStrictEqual(tr.tp, { id: ID, in: [] }, 'tp.id = 준 흐름 ID');
  const run = tr.steps.find((s) => s.call && s.m === 'run');
  const a = joined(tr, got, '/huc', ID, 'HttpURLConnection GET');
  assert.ok(a.x.method === 'GET' && a.x.status === 200 && typeof a.x.ms === 'number' && /\/huc\?q=1$/.test(a.x.url), `GET 단계 (${JSON.stringify(a.x)})`);
  const hucCall = tr.steps.find((s) => s.call && s.m === 'huc');
  assert.ok(a.c === hucCall.c && hucCall.p === run.c && a.site >= 0 && tr.steps[a.site].c === a.c && a.ln === tr.steps[a.site].ln, '부른 호출 · 줄 연결');
  ok('HttpURLConnection: 로컬 요청에 traceparent 가 붙고 받은 쪽 값과 요청 단계가 일치 (상태 · 시간 포함)');
  const b = joined(tr, got, '/huc-post', ID, 'HttpURLConnection POST');
  assert.ok(b.x.method === 'POST' && b.x.status === 201, `POST 단계 (${JSON.stringify(b.x)})`);
  assert.notStrictEqual(a.x.tp.span, b.x.tp.span, '요청마다 span 이 다름');
  ok('HttpURLConnection: 본문 있는 요청(getOutputStream 먼저)도 같음');
  const KEPT_M = TP.exec(KEPT);
  assert.strictEqual(got['/huc-kept'], KEPT, '있던 헤더 그대로');
  assert.deepStrictEqual(netOf(tr, '/huc-kept')[0].x.tp, { trace: KEPT_M[1], span: KEPT_M[2] }, '있던 헤더의 ID 를 적음');
  ok('HttpURLConnection: 이미 있는 traceparent 는 그대로 두고 그 ID 를 적음');
  assert.strictEqual(got['/huc-remote'], '-', `로컬이 아닌 주소에는 넣지 않음 (${got['/huc-remote']})`);
  const r = netOf(tr, '/huc-remote');
  assert.ok(r.length === 1 && r[0].x.tp === null && r[0].x.url === 'http://remote.invalid/huc-remote', '로컬이 아닌 요청 단계는 tp 없음');
  ok('HttpURLConnection: 로컬이 아닌 주소(remote.invalid)에는 헤더를 넣지 않음 (요청 단계는 tp: null)');
  const j = joined(tr, got, '/jdk', ID, 'java.net.http');
  assert.strictEqual(j.x.method, 'GET');
  const KEPT2_M = TP.exec(KEPT2);
  assert.strictEqual(got['/jdk-kept'], KEPT2, 'java.net.http: 있던 헤더 그대로 (겹쳐 넣지 않음)');
  assert.deepStrictEqual(netOf(tr, '/jdk-kept')[0].x.tp, { trace: KEPT2_M[1], span: KEPT2_M[2] });
  ok('java.net.http.HttpClient: 로컬 요청에 traceparent 가 붙고, 이미 있으면 그대로 (상태 · 시간은 적지 않음)');
  assert.strictEqual(tr.steps.filter((s) => s.k === 'net').length, 6, '요청 단계 6개');
  return true;
}

// ── 2) Spring RestTemplate · RestClient + 서블릿 진입 (같은 스레드) ──
function springAndServlet() {
  const spring = springJars();
  const servlet = servletJars();
  const mm = micrometerJars();
  if (!spring || !servlet || !mm) { skip(`Spring · 서블릿 (캐시에 jar 없음: ${[!spring && 'spring-web/core/jcl/test 6.x', !servlet && 'tomcat-embed-core 10.1 · jakarta.annotation-api', !mm && 'micrometer-observation/commons'].filter(Boolean).join(', ')})`); return false; }
  const ID = hex(16);
  const IN_TRACE = hex(16);
  const IN_SPAN = hex(8);
  const src = put('web/src/demo/tp/Web.java', `package demo.tp;

import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestTemplate;

public class Web {
${SINK}
  static String base;

  public static class Orders extends HttpServlet {
    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) {
      String body = new RestTemplate().getForObject(base + "/down" + req.getRequestURI(), String.class);
      resp.setStatus(body == null ? 500 : 200);
    }
  }

  public int run() throws Exception {
    MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/orders/7");
    req.addHeader("traceparent", "00-${IN_TRACE}-${IN_SPAN}-01");
    new Orders().service(req, new MockHttpServletResponse());
    new RestTemplate().getForObject(base + "/simple", String.class);
    new RestTemplate(new JdkClientHttpRequestFactory()).getForObject(base + "/jdkfactory", String.class);
    RestTemplate icpt = new RestTemplate();
    icpt.getInterceptors().add((r, b, ex) -> {
      r.getHeaders().add("x-test", "1");
      return ex.execute(r, b);
    });
    icpt.postForObject(base + "/intercepted-post", "x", String.class);
    RestClient.create().get().uri(base + "/restclient").retrieve().body(String.class);
    new Orders().service(new MockHttpServletRequest("GET", "/api/plain"), new MockHttpServletResponse());
    return got.size();
  }

  public static void main(String[] a) throws Exception {
    base = "http://localhost:" + sink();
    new Web().run();
    save(a[0]);
    System.exit(0);
  }
}
`);
  const gotFile = path.join(tmp, 'web.got');
  const tr = recordTest(compile('web', src, [...spring, ...servlet, ...mm]), 'demo.tp.Web', 'demo.tp.Web#run', [gotFile], ['--trace-id', ID]);
  const got = readGot(gotFile);
  noTpNotes(tr);
  assert.strictEqual(tr.tp.id, ID);
  assert.strictEqual(tr.tp.in.length, 2, `받은 요청 2개 (${JSON.stringify(tr.tp.in)})`);
  const [in1, in2] = tr.tp.in;
  assert.ok(in1.trace === IN_TRACE && in1.parent === IN_SPAN && in1.method === 'GET' && in1.path === '/api/orders/7' && typeof in1.t === 'number', `받은 요청 (${JSON.stringify(in1)})`);
  const doGet = tr.steps.find((s) => s.call && s.m === 'doGet');
  assert.ok(in1.i > 0 && in1.i <= doGet.i && tr.steps[in1.i - 1].m === 'run', `받은 시점의 단계 번호 (${in1.i})`);
  ok('서블릿 진입(HttpServlet.service + MockHttpServletRequest): 받은 traceparent · 메서드 · 경로 · 단계 번호');
  const d1 = joined(tr, got, '/down/api/orders/7', IN_TRACE, '요청 처리 중 보낸 요청');
  assert.strictEqual(d1.c, doGet.c, '보낸 호출 = doGet');
  ok('요청을 처리하는 중에 보낸 요청은 받은 요청의 흐름 ID 를 잇는다');
  assert.ok(in2.trace === ID && in2.parent === null && in2.path === '/api/plain', `헤더 없는 요청 (${JSON.stringify(in2)})`);
  joined(tr, got, '/down/api/plain', ID, '헤더 없는 요청 처리 중');
  ok('traceparent 없이 받은 요청: parent null, 준 흐름 ID 로 잇는다');
  const s1 = joined(tr, got, '/simple', ID, 'RestTemplate(기본)');
  assert.ok(s1.x.method === 'GET' && s1.x.status === 200 && typeof s1.x.ms === 'number', `RestTemplate 단계 (${JSON.stringify(s1.x)})`);
  ok('Spring RestTemplate(HttpURLConnection): 요청이 끝난 뒤에는 준 흐름 ID, 단계 1개(겹쳐 적지 않음) · 상태 · 시간');
  const s2 = joined(tr, got, '/jdkfactory', ID, 'RestTemplate(JDK HttpClient)');
  assert.ok(s2.x.status === 200 && typeof s2.x.ms === 'number', `JDK 팩토리 단계 (${JSON.stringify(s2.x)})`);
  ok('Spring RestTemplate(JdkClientHttpRequestFactory): 헤더 1개 · 단계 1개 · 상태 · 시간');
  const s3 = joined(tr, got, '/intercepted-post', ID, 'RestTemplate(interceptor)');
  assert.ok(s3.x.method === 'POST' && s3.x.status === 201, `interceptor 단계 (${JSON.stringify(s3.x)})`);
  ok('Spring RestTemplate(interceptor): 안쪽 실제 요청과 겹쳐 적지 않음');
  joined(tr, got, '/restclient', ID, 'RestClient');
  ok('Spring RestClient');
  assert.strictEqual(tr.steps.filter((s) => s.k === 'net').length, 6, '요청 단계 6개');
  return true;
}

// ── 3) 내장 Tomcat: 실제 HTTP 요청 (request 모드) ──
async function tomcat() {
  const servlet = servletJars();
  if (!servlet) { skip('내장 Tomcat 실제 요청 (캐시에 tomcat-embed-core 10.1 · jakarta.annotation-api 없음)'); return false; }
  const src = put('srv/src/demo/tp/Server.java', `package demo.tp;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.net.HttpURLConnection;
import java.net.URL;
import org.apache.catalina.Context;
import org.apache.catalina.startup.Tomcat;
import org.apache.tomcat.util.descriptor.web.FilterDef;
import org.apache.tomcat.util.descriptor.web.FilterMap;

public class Server {
  static int port;

  /** 프로젝트가 요청을 감싸는 흔한 모양: 기록기가 getHeader 를 부르면 이 안의 줄 중단점에 걸린다 */
  public static class Wrap extends HttpServletRequestWrapper {
    Wrap(HttpServletRequest r) { super(r); }

    @Override
    public String getHeader(String name) {
      String v = super.getHeader(name);
      String out = v == null ? null : v.trim();
      return out;
    }
  }

  public static class WrapFilter implements Filter {
    @Override
    public void doFilter(ServletRequest req, ServletResponse res, FilterChain chain) throws java.io.IOException, jakarta.servlet.ServletException {
      HttpServletRequest wrapped = new Wrap((HttpServletRequest) req);
      chain.doFilter(wrapped, res);
    }
  }

  public static class Api extends HttpServlet {
    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws java.io.IOException {
      HttpURLConnection c = (HttpURLConnection) new URL("http://127.0.0.1:" + port + "/leaf/stock").openConnection();
      String seen = new String(c.getInputStream().readAllBytes());
      resp.setStatus(200);
      resp.getWriter().write(seen);
    }
  }

  public static class Leaf extends HttpServlet {
    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws java.io.IOException {
      String h = req.getHeader("traceparent");
      resp.getWriter().write(h == null ? "-" : h);
    }
  }

  public static void main(String[] a) throws Exception {
    Tomcat t = new Tomcat();
    t.setBaseDir(a[0]);
    t.setPort(0);
    t.getConnector();
    Context ctx = t.addContext("", null);
    Tomcat.addServlet(ctx, "api", new Api());
    ctx.addServletMappingDecoded("/api/*", "api");
    Tomcat.addServlet(ctx, "leaf", new Leaf());
    ctx.addServletMappingDecoded("/leaf/*", "leaf");
    FilterDef fd = new FilterDef();
    fd.setFilterName("wrap");
    fd.setFilter(new WrapFilter());
    ctx.addFilterDef(fd);
    FilterMap fm = new FilterMap();
    fm.setFilterName("wrap");
    fm.addURLPattern("/api/*");
    ctx.addFilterMap(fm);
    t.start();
    port = t.getConnector().getLocalPort();
    System.out.println("PORT " + port);
    System.out.flush();
    t.getServer().await();
  }
}
`);
  const cp = compile('srv', src, servlet);
  const debug = freePort();
  const raw = path.join(tmp, 'srv.raw.json');
  const app = spawn('java', [`-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=127.0.0.1:${debug}`, '-cp', cp, 'demo.tp.Server', path.join(tmp, 'srv', 'base')], { stdio: ['ignore', 'pipe', 'pipe'] });
  let appOut = '';
  let appErr = '';
  app.stdout.on('data', (b) => { appOut += b; });
  app.stderr.on('data', (b) => { appErr += b; });
  const until = (get, word, child, ms) => new Promise((resolve) => {
    const t0 = Date.now();
    const tick = setInterval(() => { if (get().includes(word) || child.exitCode !== null || Date.now() - t0 > ms) { clearInterval(tick); resolve(get().includes(word)); } }, 50);
  });
  let rec = null;
  try {
    assert.ok(await until(() => appOut, 'PORT ', app, 60000), `Tomcat 이 뜨지 않음: ${appErr.slice(-800)}`);
    const port = Number(/PORT (\d+)/.exec(appOut)[1]);
    rec = spawn('java', ['--add-modules', 'jdk.jdi', RECORDER, '--port', String(debug), '--include', 'demo.tp', '--out', raw, '--mode', 'request', '--attach-timeout', '60', '--exit-app'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, KEDOVI_TRACE_ID: '' } });
    let recOut = '';
    let recErr = '';
    rec.stdout.on('data', (b) => { recOut += b; });
    rec.stderr.on('data', (b) => { recErr += b; });
    assert.ok(await until(() => recOut, 'ATTACHED', rec, 120000), `기록기가 붙지 못함: ${recErr}`);
    rec.stdin.write('start\n');
    assert.ok(await until(() => recOut, 'ARMED', rec, 60000), `기록이 켜지지 않음: ${recErr}`);
    const T = hex(16);
    const S = hex(8);
    const res = await new Promise((resolve, reject) => {
      const rq = http.request({ method: 'POST', hostname: '127.0.0.1', port, path: '/api/orders?x=1', headers: { traceparent: `00-${T}-${S}-01`, 'content-type': 'application/json' } }, (r) => { let body = ''; r.on('data', (c) => { body += c; }); r.on('end', () => resolve({ status: r.statusCode, body })); });
      rq.on('error', reject);
      rq.setTimeout(60000, () => rq.destroy(new Error('응답 시간 초과 (기록기가 요청 스레드를 붙잡았을 수 있음)')));
      rq.end('{}');
    });
    await new Promise((r) => setTimeout(r, 300));
    rec.stdin.write('stop\n');
    await until(() => recOut, 'DONE', rec, 30000);
    assert.strictEqual(res.status, 200, `응답 ${res.status}`);
    const tr = JSON.parse(fs.readFileSync(raw, 'utf8'));
    noTpNotes(tr);
    assert.strictEqual(tr.tp.id, T, '준 ID 가 없으면 처음 받은 요청의 흐름 ID');
    assert.strictEqual(tr.tp.in.length, 1, `받은 요청 1개: 다른 스레드가 받은 /leaf 는 빠짐 (${JSON.stringify(tr.tp.in)})`);
    const inb = tr.tp.in[0];
    assert.ok(inb.trace === T && inb.parent === S && inb.method === 'POST' && inb.path === '/api/orders', `받은 요청 (${JSON.stringify(inb)})`);
    assert.ok(tr.steps.some((s) => s.call && s.m === 'doFilter') && tr.steps.some((s) => s.call && s.m === 'doPost'), '프로젝트 코드 기록');
    assert.ok(!tr.steps.some((s) => s.m === 'getHeader'), '기록기가 부른 getHeader 는 단계로 남지 않음');
    ok('내장 Tomcat 실제 요청: 받은 traceparent · 메서드 · 경로 (프로젝트 요청 래퍼의 getHeader 를 거쳐도 멈추지 않음)');
    const m = TP.exec(res.body);
    assert.ok(m && m[1] === T, `뒤 서비스가 받은 헤더 (${res.body})`);
    const ns = tr.steps.filter((s) => s.k === 'net');
    assert.ok(ns.length === 1 && ns[0].x.tp.trace === T && ns[0].x.tp.span === m[2] && ns[0].x.status === 200 && /\/leaf\/stock$/.test(ns[0].x.url), `요청 단계 (${JSON.stringify(ns)})`);
    ok('내장 Tomcat 실제 요청: 처리 중 보낸 요청이 받은 흐름 ID 를 잇고, 뒤 서비스가 그 span 을 받음');
  } finally {
    try { if (rec) rec.kill(); } catch { /* 이미 끝남 */ }
    try { app.kill('SIGKILL'); } catch { /* 이미 끝남 */ }
  }
  return true;
}

(async () => {
  const ran = [jdkOnly(), springAndServlet(), await tomcat()];
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`tp-java.test.js: 통과 (JDK${ran[1] ? ' · Spring · 서블릿' : ''}${ran[2] ? ' · Tomcat' : ''})`);
})().catch((e) => {
  console.log(`✖ ${e.message}`);
  console.log(`  남긴 폴더: ${tmp}`);
  process.exit(1);
});
