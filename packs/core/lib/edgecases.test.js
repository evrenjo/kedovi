'use strict';
const assert = require('assert');
const E = require('./edgecases');

const plan = (rows) => `착수 전 확인:\n| 칸 | 내용 |\n|---|---|\n| 목적 | 주문 취소 처리 |\n\n어긋나는 경우:\n| 상태 | 사건 | 기대 결과 | 근거 ID | 시험 이름 |\n|---|---|---|---|---|\n${rows}\n\n끝.`;
const tests = {
  '대상 가리기: 걸려야 할 것 · 걸리면 안 될 것'() {
    for (const t of ['주문 취소 흐름을 고친다', '주문을 취소하면', '결제 승인 뒤', '잔고 계산', '재시도 로직', '동시 실행 막기', '상태 전이 추가', 'DB 트랜잭션 범위']) assert.ok(E.risky(t), t);
    for (const t of ['버튼 문구를 바꾼다', '목록 정렬 순서', '도움말 문서 고침', '아이콘 크기', '주문 탭 추가', '주문을 탭으로 나눠 본다', '금액 칸 정렬', '결제 화면 문구']) assert.ok(!E.risky(t), t);
  },
  '착수 전 판정: 없음 · 빈 표 · 행 있음 · 해당 없음'() {
    assert.strictEqual(E.judgePlan('착수 전 확인:\n목적 …'), 'none');
    assert.strictEqual(E.judgePlan(plan('')), 'empty');
    assert.strictEqual(E.judgePlan(plan('| 접수 | 취소 | 주문이 닫힌다 | FN-ORD-003 | 취소하면_닫힌다 |')), 'ok');
    assert.strictEqual(E.judgePlan('어긋나는 경우: 해당 없음 (읽기 전용 조회)'), 'na');
  },
  '표 읽기: 칸 순서가 달라도 이름으로 찾는다'() {
    const t = E.tableOf('어긋나는 경우:\n| 사건 | 상태 | 시험 이름 | 기대 결과 | 근거 ID |\n|---|---|---|---|---|\n| 시간 초과 | 체결 대기 | t1 | 다시 조회 | API-1 |');
    assert.deepStrictEqual(t.rows[0], { state: '체결 대기', event: '시간 초과', expect: '다시 조회', basis: 'API-1', test: 't1' });
  },
  '시험 없는 행: 빈 칸 · 대시 · 미정은 걸리고 이름이 있으면 안 걸린다'() {
    const rows = ['| 접수 | 취소 | 닫힌다 | FN-1 | 취소하면_닫힌다 |', '| 접수 | 중복 실행 | 한 번만 | FN-1 | - |', '| 체결 | 일부만 성공 | 남은 수량 유지 | FN-2 |  |', '| 체결 | 재시작 | 이어서 | FN-2 | 미정 |', '| 체결 | 날짜 바뀜 | 새 거래일 | FN-3 | `test_new_day` |'].join('\n');
    assert.deepStrictEqual(E.untested(plan(rows)), ['접수 × 중복 실행', '체결 × 일부만 성공', '체결 × 재시작']);
    assert.deepStrictEqual(E.untested(plan('| 접수 | 취소 | 닫힌다 | FN-1 | t |')), []);
    assert.deepStrictEqual(E.untested('표 없는 글'), []);
  },
  '사건 기본값 9개'() { assert.strictEqual(E.EVENTS.length, 9); },
};
let fail = 0;
for (const [name, fn] of Object.entries(tests)) { try { fn(); console.log(`ok - ${name}`); } catch (e) { fail += 1; console.log(`not ok - ${name}\n  ${e.message}`); } }
process.exit(fail ? 1 : 0);
