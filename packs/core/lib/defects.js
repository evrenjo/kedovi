// 결함 기록: 작업별 기록(handoffs/<id>/topics/<티켓>.md) 머리의 결함 칸을 읽고 검사 · 월간 집계한다. handoff.js check · bin/defects.js 가 같이 쓴다. 의존성 없음
/*
 * 운영 결함 기록의 머리 (ticket 스킬 · 35-issue-handling 룰):
 *   종류: 운영 결함          ← vars.defects.kinds 중 하나면 결함 기록으로 본다
 *   분류: 외부 API 가정       ← vars.defects.categories 중 하나 (필수)
 *   발견: 2026-11-03 10:20    ← 필수
 *   해소: 2026-11-04 09:00    ← 상태가 완료면 필수
 *   원인 커밋: abc1234        ← 선택. 있으면 그 커밋 시각부터 발견까지를 잠복으로 센다 (또는 발생: <시각>)
 */
'use strict';
const { spawnSync } = require('child_process');

const DEFAULT_KINDS = ['운영 결함', '장애'];
const DEFAULT_CATEGORIES = ['외부 API 가정', '수명', 'CI 자원', '환경', '한도', '실데이터 모양', '운영 절차', '파이프라인', 'flaky/TZ', '문서 신선도'];
// 구현 뒤에 발견되는 결함: kedovi defects trend · draft 가 추정해 적는 분류 (lib/fixtrace.js 와 같은 이름). 목록을 따로 정한 워크스페이스에서도 늘 쓸 수 있다
const AUTO_CATEGORIES = ['화면 조작 · 접근성', '화면 배치', '동시 실행 · 재시도', '빈 값 · 일부 실패', '정본과 다름', '날짜 경계', '기타'];
const DRAFT_MARK = '초안: 자동';
const FILL = '(채울 것)';
const DRAFT_SECTIONS = ['왜 못 잡았나', '같은 모양을 찾은 결과', '막는 장치'];

const list = (v, d) => {
  const a = (Array.isArray(v) ? v : String(v == null ? '' : v).split(',')).map((x) => String(x).trim()).filter(Boolean);
  return a.length ? a : d;
};
/** workspace.json vars.defects → { kinds, categories } (비우면 기본) */
function settings(ws) {
  const v = (ws && ws.vars && ws.vars.defects) || {};
  const cats = list(v.categories, DEFAULT_CATEGORIES);
  return { kinds: list(v.kinds, DEFAULT_KINDS), categories: cats, auto: AUTO_CATEGORIES.filter((c) => !cats.includes(c)) };
}

/** "2026-11-03 10:20" · "2026-11-03T10:20" · "2026-11-03" (이 PC 시간대) → ms. 못 읽으면 null */
function parseTime(s) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*(Z|[+-]\d{2}:?\d{2})?/.exec(String(s || '').trim());
  if (!m) return null;
  const iso = `${m[1]}T${(m[2] || '00').padStart(2, '0')}:${m[3] || '00'}:${m[4] || '00'}${m[5] ? m[5].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2') : ''}`;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
}

/** 본문 → 결함 칸. 결함 기록이 아니면 null */
function parseDefect(text, cfg) {
  const head = (k) => ((String(text).match(new RegExp(`^${k}:[ \\t]*(.*)$`, 'm')) || [])[1] || '').trim();
  const kind = head('종류');
  if (!kind || !cfg.kinds.some((k) => kind.includes(k))) return null;
  const cause = head('원인 커밋');
  return {
    draft: new RegExp(`^${DRAFT_MARK}`, 'm').test(String(text)), gaps: draftGaps(text),
    kind, category: head('분류'), status: head('상태') || '진행 중',
    found: head('발견'), resolved: head('해소'), occurred: head('발생'),
    causeCommit: (cause.match(/\b[0-9a-f]{7,40}\b/i) || [])[0] || '',
    causeRepo: (cause.match(/^([\w./-]+)@/) || [])[1] || '',
  };
}

/** 자동 초안에서 아직 안 채운 절 이름 (초안이 아니면 빈 배열) */
function draftGaps(text) {
  const s = String(text || '');
  if (!new RegExp(`^${DRAFT_MARK}`, 'm').test(s)) return [];
  return DRAFT_SECTIONS.filter((name) => {
    const m = new RegExp(`^## ${name}\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm').exec(s);
    return !m || !m[1].trim() || m[1].includes(FILL);
  });
}

const two = (n) => String(n).padStart(2, '0');
const stamp = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };

/**
 * 배포 뒤 수정 → 결함 기록 초안 (작업별 기록 형식). fix = lib/fixtrace.js traceCommit 결과, repo = repo 이름
 * 발견 · 해소 시각은 수정 커밋 시각으로 넣는다 (실제 발견 시각을 알면 고친다)
 */
function draftOf(fix, repo) {
  const sha7 = (x) => String(x).slice(0, 7);
  return [
    `# 결함: ${fix.subject.replace(/^[a-z]+(?:\([^)]*\))?!?\s*:\s*/i, '')}`,
    '',
    `관련: ${repo}@${sha7(fix.sha)}`,
    '상태: 진행 중',
    '종류: 운영 결함',
    `분류: ${fix.category}`,
    `발견: ${stamp(fix.date)}`,
    `해소: ${stamp(fix.date)}`,
    `원인 커밋: ${repo}@${sha7(fix.cause.sha)}`,
    `${DRAFT_MARK} (kedovi defects draft). 분류 · 시각은 추정이니 확인하고, 아래 세 절을 채운 뒤 이 줄을 지우고 상태를 완료로`,
    `한 줄: 배포된 커밋 ${sha7(fix.cause.sha)}(${fix.cause.subject}) 의 문제를 ${sha7(fix.sha)} 로 고침`,
    '',
    '## 왜 못 잡았나',
    '',
    `${FILL} 시험 · 리뷰 · 화면 점검 가운데 어디서 걸렸어야 하는지, 왜 통과했는지`,
    '',
    '## 같은 모양을 찾은 결과',
    '',
    `${FILL} 같은 원인이 다른 파일 · 화면 · API 에 더 있는지 검색한 명령과 결과`,
    '',
    '## 막는 장치',
    '',
    `${FILL} 시험 · 검사 · 린트 · 어긋나는 경우 표 가운데 무엇을 더했는지 (없으면 이유)`,
    '',
  ].join('\n');
}

const DONE = /^(완료|해소|닫힘|done|closed)/i;

/** 결함 기록의 빈 칸 · 잘못된 값 → 문구 목록 */
function problems(d, cfg) {
  const out = [];
  if (!d.found) out.push('발견 시각(발견:)이 없다');
  else if (parseTime(d.found) == null) out.push(`발견 시각을 읽지 못했다: ${d.found} (YYYY-MM-DD HH:MM)`);
  if (!d.category) out.push(`분류(분류:)가 없다. 다음 중 하나: ${cfg.categories.join(' · ')}`);
  else if (!cfg.categories.includes(d.category) && !(d.draft && (cfg.auto || []).includes(d.category)) && !((cfg.auto || []).includes(d.category) && d.category !== '기타')) out.push(`분류 「${d.category}」 가 목록에 없다: ${cfg.categories.join(' · ')} (목록은 vars.defects.categories)`);
  if (DONE.test(d.status) && !d.resolved) out.push('상태가 완료인데 해소 시각(해소:)이 없다');
  if (d.resolved && parseTime(d.resolved) == null) out.push(`해소 시각을 읽지 못했다: ${d.resolved}`);
  if (d.resolved && d.found && parseTime(d.resolved) != null && parseTime(d.found) != null && parseTime(d.resolved) < parseTime(d.found)) out.push('해소 시각이 발견 시각보다 앞이다');
  if (d.draft && DONE.test(d.status) && (d.gaps || []).length) out.push(`자동 초안인데 안 채운 절이 있다: ${d.gaps.join(' · ')}`);
  return out;
}

/** 원인 커밋 시각 (repo 목록에서 찾는다). 못 찾으면 null */
function commitTime(sha, dirs) {
  for (const dir of dirs) {
    const r = spawnSync('git', ['-C', dir, 'show', '-s', '--format=%cI', sha], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (r.status === 0 && r.stdout.trim()) { const t = new Date(r.stdout.trim()).getTime(); if (!Number.isNaN(t)) return t; }
  }
  return null;
}

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
/** 분 → "3.5일" · "4.2시간" · "12분" */
function span(min) {
  if (min == null) return '-';
  if (min >= 1440) return `${(min / 1440).toFixed(1)}일`;
  if (min >= 60) return `${(min / 60).toFixed(1)}시간`;
  return `${Math.round(min)}분`;
}
const monthOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

/**
 * 월간 집계. records = [{ file, defect }], month = 'YYYY-MM' (발견 시각 기준). dirs = 원인 커밋을 찾을 repo 폴더.
 * 반환 { month, count, open, byCategory: [{ category, count, latency(분 중앙값), resolve(분 중앙값) }], latency, resolve, missing }
 */
function report(records, month, { dirs = [], timeOf = commitTime } = {}) {
  const rows = [];
  let missing = 0;
  for (const r of records) {
    const found = parseTime(r.defect.found);
    if (found == null) { missing++; continue; }
    if (monthOf(found) !== month) continue;
    const resolved = parseTime(r.defect.resolved);
    const occurred = parseTime(r.defect.occurred) != null ? parseTime(r.defect.occurred) : (r.defect.causeCommit ? timeOf(r.defect.causeCommit, dirs) : null);
    rows.push({ ...r, category: r.defect.category || '(분류 없음)', latency: occurred != null && occurred <= found ? (found - occurred) / 60000 : null, resolve: resolved != null && resolved >= found ? (resolved - found) / 60000 : null });
  }
  const cats = [...new Set(rows.map((x) => x.category))];
  const byCategory = cats.map((c) => {
    const xs = rows.filter((x) => x.category === c);
    const lat = xs.map((x) => x.latency).filter((x) => x != null);
    const res = xs.map((x) => x.resolve).filter((x) => x != null);
    return { category: c, count: xs.length, latency: median(lat), latencyN: lat.length, resolve: median(res), resolveN: res.length, resolveSum: res.reduce((a, b) => a + b, 0) };
  }).sort((a, b) => b.resolveSum - a.resolveSum || b.count - a.count);
  const lat = rows.map((x) => x.latency).filter((x) => x != null);
  const res = rows.map((x) => x.resolve).filter((x) => x != null);
  return { month, count: rows.length, open: rows.filter((x) => x.resolve == null).length, byCategory, latency: median(lat), latencyN: lat.length, resolve: median(res), resolveN: res.length, missing };
}

module.exports = { AUTO_CATEGORIES, DRAFT_MARK, DRAFT_SECTIONS, draftGaps, draftOf, DEFAULT_KINDS, DEFAULT_CATEGORIES, settings, parseTime, parseDefect, problems, report, commitTime, median, span, monthOf };
