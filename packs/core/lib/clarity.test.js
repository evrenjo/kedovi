// clarity.js 점검: 모호한 말 고르기(repo 이름 기준) · 주체 없는 말 찾기 · 에이전트 이름뿐인 상태 줄 · 알림 문구. 실행: node clarity.test.js
'use strict';
const assert = require('assert');
const C = require('./clarity');

// 모호한 말: repo 이름에 그 조각이 있어야 본다
const one = C.vagueWords(['shop-web'], '');
assert.deepStrictEqual(one, [], 'repo 하나뿐이면 「서버 · ai」 를 보지 않는다');
const ws = C.vagueWords(['shop-ai', 'shop-web', 'shop-api', 'shop-server', 'shop-batch'], '게이트웨이');
assert.deepStrictEqual(ws.map((w) => w.word), ['ai', '서버', '게이트웨이'], 'ai 는 repo 하나부터 · 서버는 둘부터 · 배치는 하나라 뺌 · 팀이 더한 말');
assert.ok(ws[0].targets.includes('shop-ai') && ws[0].targets.some((t) => /AI 모델/.test(t)));

const hit = (t) => C.vagueActors(t, ws).map((a) => a.word);
// 걸려야 하는 것
assert.deepStrictEqual(hit('ai가 2분마다 조회합니다.'), ['ai']);
assert.deepStrictEqual(hit('- 그러면 AI는 결과를 저장합니다'), ['ai']);
assert.deepStrictEqual(hit('새벽에 서버에서 오류가 났습니다'), ['서버']);
assert.deepStrictEqual(hit('| 1 | 게이트웨이가 막습니다 |'), ['게이트웨이']);
// 걸리면 안 되는 것: 이름이 붙은 말 · 가리키는 말 · 인용 · 코드 · 다른 낱말의 일부
assert.deepStrictEqual(hit('shop-ai 서버가 2분마다 조회합니다'), []);
assert.deepStrictEqual(hit('주문 서버가 응답합니다'), []);
assert.deepStrictEqual(hit('그 서버가 응답합니다'), []);
assert.deepStrictEqual(hit('앞 답의 「ai가」 는 shop-ai 서비스입니다'), []);
assert.deepStrictEqual(hit('`ai가` 라고 쓰면\n```\nai가 조회\n```'), []);
assert.deepStrictEqual(hit('openai가 답합니다 · 웹서버가 뜹니다'), []);
assert.deepStrictEqual(hit('ai 서비스를 고쳤습니다'), [], '조사 없이 이름을 꾸미는 자리');
assert.strictEqual(C.vagueActors('ai가 조회\nai는 저장', ws).length, 1, '같은 말은 한 번');

// 상태 줄
const st = (t, n) => C.agentOnlyStatus(t, n || []);
assert.ok(st('끝.\n지금 도는 것: implementer-save-right(#950) · 예상 종료: 10분 뒤 · 사용자가 할 일: 없음'));
assert.ok(st('지금 도는 것: 위임 reviewer · 예상 종료: 모름 · 사용자가 할 일: 없음'));
assert.ok(st('**지금 도는 것**: kim-a, tester-2 · 예상 종료: 모름', ['kim-a']));
assert.strictEqual(st('지금 도는 것: 설정 저장 버튼 수정(#950) (implementer-save-right) · 예상 종료: 10분 뒤'), '');
assert.strictEqual(st('지금 도는 것: 없음 · 예상 종료: 없음 · 사용자가 할 일: 없음'), '');
assert.strictEqual(st('지금 도는 것: npm test · 예상 종료: 5분 뒤'), '', '에이전트 이름이 아닌 명령');
assert.strictEqual(st('상태 줄 없는 답'), '');

// 알림
assert.strictEqual(C.notice({}), '');
const n = C.notice({ actors: C.vagueActors('ai가 조회합니다', ws), status: 'implementer-a' });
assert.ok(/「ai」/.test(n) && /shop-ai/.test(n) && /하는 일/.test(n) && /enforce clarity off/.test(n) && !/\n/.test(n));
console.log('clarity.test.js 통과');
