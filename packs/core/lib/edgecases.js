// 어긋나는 경우 표 — 착수 전 확인에 붙는 「상태 × 사건 → 기대 결과 → 근거 ID → 시험 이름」 표를 읽고 판정한다
/*
 * 까닭: 설계에 정상 흐름만 적으면 취소 · 일부 실패 · 중복 실행 같은 경우가 배포 뒤에 발견된다.
 * 대상: 상태 · 주문 · 돈 · 동시 실행 · 공유 상태를 바꾸는 작업 (risky 가 착수 전 확인 글에서 낱말로 가린다)
 * 쓰는 곳: hooks/plan-first.js (착수 전 = 표가 없거나 비었으면 알림) · hooks/edge-cases.js (완료 보고 = 시험 이름이 빈 행이 있으면 되돌림)
 */
'use strict';

const HEADER = /어긋나는 경우\s*:/;
const NA = /어긋나는 경우\s*:\s*해당 없음/;
const EVENTS = ['취소', '일부만 성공', '실패', '시간 초과', '중복 실행', '동시 실행', '재시작', '기능 끄기', '날짜 바뀜'];
// 상태 · 주문 · 돈 · 동시 실행 · 공유 상태를 바꾸는 작업으로 볼 낱말
// 돈 · 주문 낱말은 그것을 바꾸는 동작(취소 · 처리 · 계산 …)과 함께일 때만 본다: 「주문 탭 추가」 같은 화면 작업은 걸리지 않는다
const RISK = /(?:주문|결제|잔고|잔액|금액|포인트|수수료|재고|예약)\s*(?:을|를|의|이|가)?\s*(?:상태|취소|처리|접수|승인|실행|생성|차감|계산|변경|갱신|정정|체결|전송|요청|확정|복구|로직|흐름)|체결|청산|손절|익절|정산|환불|출금|입금|이체|상태\s*(?:전이|변경|머신|값)|동시\s*(?:실행|수정|요청|성)|락\b|lock|트랜잭션|transaction|재시도|retry|중복\s*(?:실행|제출|요청)|스케줄|배치\s*(?:작업|실행)|큐\b|queue|공유\s*상태|캐시\s*(?:무효|갱신)|마이그레이션/i;
const EMPTY = /^(?:|-+|—|미정|없음|tbd|todo|\?+)$/i;

/** 착수 전 확인 글이 표를 요구하는 작업인가 */
const risky = (text) => RISK.test(String(text || ''));

/** 머리말 뒤의 표 → { cols, rows: [{ state, event, expect, basis, test }] }. 표가 없으면 rows 빈 배열 */
function tableOf(text) {
  const s = String(text || '');
  const at = s.search(HEADER);
  if (at < 0) return { cols: [], rows: [] };
  const lines = s.slice(at).split('\n').slice(1);
  const table = [];
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('|')) table.push(t);
    else if (table.length || (t && !/^[>*-]?\s*$/.test(t) && table.length === 0 && !/^\s*$/.test(t) && lines.indexOf(line) > 3)) break;
  }
  const cells = (l) => l.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
  if (table.length < 2) return { cols: table.length ? cells(table[0]) : [], rows: [] };
  const cols = cells(table[0]);
  const find = (re, fallback) => { const i = cols.findIndex((c) => re.test(c)); return i >= 0 ? i : fallback; };
  const ix = { state: find(/상태/, 0), event: find(/사건/, 1), expect: find(/기대/, 2), basis: find(/근거/, 3), test: find(/시험|테스트/, 4) };
  const rows = table.slice(1).filter((l) => !/^\|[\s:|-]+\|?$/.test(l)).map(cells)
    .map((c) => ({ state: c[ix.state] || '', event: c[ix.event] || '', expect: c[ix.expect] || '', basis: c[ix.basis] || '', test: c[ix.test] || '' }))
    .filter((r) => r.state || r.event || r.expect);
  return { cols, rows };
}

/** 착수 전 판정: na = 「해당 없음 (이유)」 · ok = 행이 있음 · none = 머리말 없음 · empty = 머리말만 있고 행 없음 */
function judgePlan(text) {
  const s = String(text || '');
  if (!HEADER.test(s)) return 'none';
  if (NA.test(s)) return 'na';
  return tableOf(s).rows.length ? 'ok' : 'empty';
}

/** 시험 이름이 빈 행 → ['상태 × 사건', …] */
function untested(text) {
  return tableOf(text).rows.filter((r) => EMPTY.test(r.test.replace(/[`*]/g, '').trim())).map((r) => [r.state, r.event].filter(Boolean).join(' × ') || r.expect);
}

module.exports = { HEADER, NA, EVENTS, RISK, risky, tableOf, judgePlan, untested };
