// 시험 케이스 대조 (lib/cases.js · bin/cases.js) 점검: 케이스 표 · 관점표 · 대응표 읽기, 코드 표시 · 대응표 · API 경로 · 작업 번호로 잇기, JUnit 판정, 구멍. 실행: node cases.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const C = require('./cases');

const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-cases-'));
const put = (rel, text) => { const f = path.join(ws, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); return f; };
const git = (dir, ...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
try {
  put('workspace.json', JSON.stringify({ project: { name: 'x' }, repos: [{ name: 'api', kind: 'code' }], packs: ['core'] }));
  // 기획: 기능 · API · 화면 ID 정의
  put('docs-site/docs-site.json', '{"groups":[]}');
  put('docs-site/기능/주문.md', '# FN-ORD-001 주문\n\n| ID | 이름 |\n|---|---|\n| API-ORD-001 | 주문 만들기 |\n| API-ORD-002 | 주문 보기 |\n| API-ORD-003 | 주문 취소 |\n| SCR-ORD-01 | 주문 화면 |\n');
  // 시험 문서: 관점표 · 케이스 · 대응표 · 견본(무시)
  for (const f of ['README.md', '관점표.md', '대응표.md', '케이스/_template.md']) put(`docs-site/테스트/${f}`, fs.readFileSync(path.join(__dirname, '..', 'assets', 'workspace', 'docs-site', '테스트', f), 'utf8'));
  put('docs-site/테스트/케이스/주문.md', ['# 주문 케이스', '', '| ID | 케이스 | 근거 | 관점 | 기대 | 우선 | 층 | 판정 |', '|---|---|---|---|---|---|---|---|',
    '| TC-ORD-001 | 주문 생성 | API-ORD-001 | 정상 | 201 | 높음 | 서버 통합 | |',
    '| TC-ORD-002 | 같은 키 두 번 | API-ORD-001 · #42 | 중복 제출 | 1건 | 높음 | 서버 통합 | |',
    '| TC-ORD-003 | 남의 주문 | API-ORD-002 · `GET /api/orders/{id}` | 권한 | 404 | 높음 | 서버 통합 | |',
    '| TC-ORD-004 | 결제사 시간 초과 | API-ORD-001 | 외부 장애 | 대기 | 보통 | 수동 | 미실행 |',
    '| TC-ORD-005 | 주문 화면 빈 목록 | SCR-ORD-01 | 빈 상태 | 안내 글 | 보통 | E2E | |',
    '| TC-ORD-006 | 대량 주문 | API-ORD-001 | 대량 | 1000건 | 낮음 | DB | 해당 없음(한도 10건) |',
    '| TC-ORD-007 | 없는 대상 근거 | API-ORD-999 | 정상 | - | 낮음 | 단위 | |', ''].join('\n'));
  put('docs-site/테스트/대응표.md', '# 대응표\n\n| 케이스 | 시험 |\n|---|---|\n| TC-ORD-001 | api/src/test/java/a/OrderApiTest.java::creates |\n');
  // 코드 repo: 시험 파일 + JUnit 보고서
  const api = path.join(ws, 'repos', 'api');
  put('repos/api/src/test/java/a/OrderApiTest.java', 'class OrderApiTest {\n  @Test\n  void creates() {}\n  @Test\n  void idem() {}\n}\n');
  put('repos/api/src/test/java/a/OrderAuthTest.java', 'class OrderAuthTest {\n  @Test\n  void otherOrder() { get("/api/orders/" + id); }\n}\n');
  put('repos/api/src/test/java/a/ScreenTest.java', 'class ScreenTest {\n  // TC-ORD-005\n  @Test\n  void emptyList() {}\n}\n');
  git(api, 'init', '-q'); git(api, 'config', 'user.email', 't@t'); git(api, 'config', 'user.name', 't'); git(api, 'config', 'commit.gpgsign', 'false');
  git(api, 'add', 'src/test/java/a/OrderApiTest.java'); git(api, 'commit', '-qm', 'feat: 중복 주문 막기 #42');
  git(api, 'add', '.'); git(api, 'commit', '-qm', 'test');
  put('repos/api/build/test-results/test/TEST-a.OrderApiTest.xml', '<testsuite><testcase name="creates" classname="a.OrderApiTest"/><testcase name="idem" classname="a.OrderApiTest"><failure message="x"/></testcase></testsuite>');
  put('repos/api/build/test-results/test/TEST-a.OrderAuthTest.xml', '<testsuite><testcase name="otherOrder" classname="a.OrderAuthTest"/></testsuite>');
  put('repos/api/build/test-results/test/TEST-a.ScreenTest.xml', '<testsuite><testcase name="emptyList" classname="a.ScreenTest"><skipped/></testcase></testsuite>');

  const W = require('./workspace').load(ws);
  const a = C.analyze(W);
  const v = Object.fromEntries(a.cases.map((c) => [c.id, c]));
  assert.strictEqual(a.cases.length, 7, '견본 _template 은 빼고 7건');
  assert.ok(a.views.some((x) => x.view === '권한' && x.kinds.API === '필수'), '관점표');
  assert.strictEqual(v['TC-ORD-001'].verdict, '통과', '대응표 → 통과');
  assert.ok(v['TC-ORD-001'].links.some((l) => l.how === '대응표'));
  assert.strictEqual(v['TC-ORD-002'].verdict, '실패', '작업 번호 #42 커밋이 고친 시험 파일 → 실패 하나라도 있으면 실패');
  assert.ok(v['TC-ORD-002'].links.some((l) => l.how === '작업 #42'));
  assert.strictEqual(v['TC-ORD-003'].verdict, '통과', 'API 경로 → 통과');
  assert.ok(v['TC-ORD-003'].links.some((l) => l.how === 'API 경로' && /OrderAuthTest/.test(l.test)));
  assert.strictEqual(v['TC-ORD-004'].verdict, '미실행', '수동 판정');
  assert.strictEqual(v['TC-ORD-005'].verdict, '미실행', '코드 표시 · 건너뛴 시험 = 미실행');
  assert.ok(v['TC-ORD-005'].links.some((l) => l.how === '코드 표시' && /::emptyList$/.test(l.test)));
  assert.strictEqual(v['TC-ORD-006'].verdict, '해당 없음');
  assert.deepStrictEqual(a.holes.noCase, ['API-ORD-003', 'FN-ORD-001'], '케이스 없는 대상');
  assert.ok(a.holes.views.some((h) => h.id === 'API-ORD-002' && h.view === '정상'), '필수 관점 구멍');
  assert.ok(!a.holes.views.some((h) => h.id === 'API-ORD-001' && h.view === '중복 제출'));
  assert.deepStrictEqual(a.holes.unlinked, ['TC-ORD-007'], '잇지 못한 자동 케이스 (수동 · 해당 없음은 빼고)');
  assert.deepStrictEqual(a.holes.unknownBasis, [{ case: 'TC-ORD-007', id: 'API-ORD-999' }]);
  assert.deepStrictEqual(a.counts, { 통과: 2, 실패: 1, 미실행: 3, '해당 없음': 1 });

  // 명령
  const cli = (...x) => spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'cases.js'), ...x], { cwd: ws, encoding: 'utf8' });
  const out = cli().stdout;
  assert.match(out, /시험 케이스 7건 · 통과 2 · 실패 1 · 미실행 3 · 해당 없음 1/);
  assert.match(out, /케이스 없는 대상 2개/);
  assert.strictEqual(cli('--strict').status, 1);
  assert.match(cli('md').stdout, /\| API-ORD-003 \| API \| 없음 \| \| \| 케이스 없음 \|/);
  assert.match(cli('list', '--verdict', '실패').stdout, /^TC-ORD-002/);
  // 바뀐 대상: 커밋 안 한 기획 변경에서 새 ID
  git(path.join(ws), 'init', '-q');
  git(ws, 'config', 'user.email', 't@t'); git(ws, 'config', 'user.name', 't'); git(ws, 'config', 'commit.gpgsign', 'false');
  git(ws, 'add', 'docs-site'); git(ws, 'commit', '-qm', 'docs');
  fs.appendFileSync(path.join(ws, 'docs-site/기능/주문.md'), '| API-ORD-004 | 주문 고치기 |\n');
  assert.match(cli('new').stdout, /케이스 없는 바뀐 대상 1개: API-ORD-004/);
  // 바뀐 대상만 (check --changed): 걸려야 할 것 = 바뀐 대상의 케이스 없음 · 필수 관점 구멍, 걸리면 안 될 것 = 바뀌지 않은 대상의 밀린 구멍 (수만 보인다)
  const ch = cli('check', '--changed');
  assert.match(ch.stdout, /바뀐 대상 1개: API-ORD-004/);
  assert.match(ch.stdout, /케이스 없는 바뀐 대상 1개/);
  assert.match(ch.stdout, /밀린 구멍 \(막지 않음\): 케이스 없는 대상 2개/);
  assert.doesNotMatch(ch.stdout, /API-ORD-003|FN-ORD-001/, '바뀌지 않은 대상은 이름을 대지 않는다');
  assert.strictEqual(ch.status, 0);
  assert.strictEqual(cli('check', '--changed', '--strict').status, 1);
  const a2 = C.analyze(W);
  const h1 = C.changedHoles(a2, ['API-ORD-001'], W);
  assert.deepStrictEqual(h1.noCase, []);
  for (const v of C.CHANGED_VIEWS) assert.ok(h1.views.some((x) => x.id === 'API-ORD-001' && x.view === v), `바뀐 API 는 ${v} 관점이 필수`);
  assert.ok(!h1.views.some((x) => x.id !== 'API-ORD-001'), '바뀌지 않은 대상의 관점 구멍은 넣지 않는다');
  // 관점표에 없는 관점도 바뀐 대상에는 필수로 본다 (옛 워크스페이스의 관점표). none 이면 끈다
  assert.ok(C.changedHoles(a2, ['API-ORD-001'], { ...W, vars: { cases: { changedViews: '표에 없는 관점' } } }).views.some((x) => x.view === '표에 없는 관점'));
  assert.ok(!C.changedHoles(a2, ['API-ORD-001'], { ...W, vars: { cases: { changedViews: 'none' } } }).views.some((x) => x.view === '표에 없는 관점'));
  assert.ok(!C.changedHoles(a2, ['SCR-ORD-01'], { ...W, vars: { cases: { changedViews: '표에 없는 관점' } } }).views.some((x) => x.view === '표에 없는 관점'), '화면 대상에는 더하지 않는다');
  assert.deepStrictEqual(C.changedHoles(a2, [], W).targets, [], '바뀐 것이 없으면 대상도 없다');
  // 판정 말
  assert.deepStrictEqual(C.VERDICTS, ['통과', '실패', '미실행', '해당 없음']);
  console.log('cases ok');
} finally {
  fs.rmSync(ws, { recursive: true, force: true });
}
