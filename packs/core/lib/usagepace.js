// 주간 사용량 속도: Claude Code 상태 줄이 주는 요금제 사용률을 지난 시간과 견줘 단계를 정한다. 쓰는 곳: hooks/usage-status.js · agent-budget.js · usage-pace.js · bin/usage.js
/*
 * 기록 = ~/.cache/kedovi/usage.json (계정 한도는 프로젝트를 넘어 같이 쓴다. KEDOVI_USAGE_FILE 로 바꿈). 비밀값 없음
 * 7일 창 안에서 고르게 쓸 때의 사용률과 실제 사용률의 차이(over)로 판단한다. 요금제마다 값이 달라도 % 라서 Pro · Max · Ultra 가 같은 기준이다.
 * 단계 0 보통 · 1 알림 · 2 줄임(상한 절반) · 3 절약(상한 3분의 1, implementer-deep 밖은 Opus 안 씀). 값이 없거나 낡으면 단계 0 (막지 않는다)
 * 하루 몫 (vars.usage.daily, 기본 on): 오늘 몫 = (100 - 예비 - 오늘 시작 때 사용률) ÷ 초기화까지 남은 날 수. 하루 = 주간 창 시작부터 24시간 단위.
 *   덜 쓴 날의 몫은 남은 날로 넘어가고, 많이 쓴 날은 남은 날 몫이 준다. 오늘 몫이 절반 아래 남으면 줄임 · 4분의 1 아래면 절약 · 다 쓰면 dayOut (훅이 한 번 멈추고 「계속」 이면 dailyStep% 씩 더 허용)
 * 5시간 창: 값이 오면 요금제와 상관없이 본다. vars.usage.fivePct(기본 85) 이상이면 줄임 단계 이상. Ultra 인증 계정은 5시간 제한이 없어 값이 없을 수 있고, 그때는 주간만 본다
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const WEEK = 7 * 86400000;
const DAY = 86400000;
const DEFAULTS = { warnOver: 10, slowOver: 20, saveOver: 30, minUsed: 15, hardPct: 90, fivePct: 85, maxAgeMin: 120, dailyStep: 5, dailyReserve: 0 };
const LEVELS = ['보통', '알림', '줄임', '절약'];

const fileOf = () => process.env.KEDOVI_USAGE_FILE || path.join(os.homedir(), '.cache', 'kedovi', 'usage.json');

function settings(ws) {
  const v = (((ws || {}).vars || {}).usage) || {};
  const out = Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => { const n = Number(v[k]); return [k, v[k] !== undefined && v[k] !== '' && Number.isFinite(n) && n >= 0 ? n : d]; }));
  out.daily = String(v.daily === undefined || v.daily === '' ? 'on' : v.daily).toLowerCase() !== 'off';
  return out;
}

/** 주간 창 안의 몇째 날 { idx(0~6), end(그날 끝 ms), left(오늘 포함 남은 날 수) } */
function dayOf(resetsAt, now) {
  const start = resetsAt - WEEK;
  const idx = Math.max(0, Math.min(6, Math.floor((now - start) / DAY)));
  return { idx, end: Math.min(resetsAt, start + (idx + 1) * DAY), left: 7 - idx };
}
const sameWeek = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 3600000;

const win = (w) => {
  const used = Number((w || {}).used_percentage);
  const resets = Number((w || {}).resets_at);
  return Number.isFinite(used) ? { used, resetsAt: Number.isFinite(resets) && resets > 0 ? resets * 1000 : null } : null;
};

/** 상태 줄 입력의 rate_limits 를 저장한다. 없으면(구독이 아니거나 첫 응답 전) 그대로 둔다 */
function record(rateLimits, now = Date.now()) {
  const week = win((rateLimits || {}).seven_day);
  if (!week) return false;
  const f = fileOf();
  let old = {};
  try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* 처음 */ }
  write(f, { at: now, week, five: win(rateLimits.five_hour), day: week.resetsAt ? dayStart(old, week, now) : null });
  return true;
}

function write(f, v) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(v));
  fs.renameSync(tmp, f);
}

/** 오늘 시작 때 사용률 { resetsAt, idx, start, extra }: 같은 날이면 그대로, 날이 바뀌면 마지막으로 본 사용률, 창이 새로 시작됐으면 첫날은 0 */
function dayStart(old, week, now) {
  const { idx } = dayOf(week.resetsAt, now);
  const o = old.day || {};
  if (sameWeek(o.resetsAt, week.resetsAt) && o.idx === idx) return o;
  const prev = old.week || {};
  const start = sameWeek(prev.resetsAt, week.resetsAt) && Number.isFinite(prev.used) ? prev.used : idx === 0 ? 0 : week.used;
  return { resetsAt: week.resetsAt, idx, start: Math.min(start, week.used), extra: 0 };
}

/** 오늘 몫 { budget(오늘 몫 %, 더 허용 포함), used(오늘 쓴 %), left, ratio(남은 비율), out, extra, end, daysLeft } */
function dayState(d, w, c, now) {
  const day = dayOf(w.resetsAt, now);
  const o = d.day || {};
  const same = sameWeek(o.resetsAt, w.resetsAt) && o.idx === day.idx;
  const start = same && Number.isFinite(o.start) ? o.start : w.used; // 오늘 기록이 아직 없으면 지금부터
  const extra = same && Number.isFinite(o.extra) ? o.extra : 0;
  const base = Math.max(0, (100 - c.dailyReserve - start) / day.left);
  const budget = base + extra;
  const used = Math.max(0, w.used - start);
  const left = budget - used;
  return { base, budget, used, left, ratio: budget > 0 ? left / budget : 0, out: left <= 0, extra, end: day.end, daysLeft: day.left };
}

/** 「계속」: 오늘 몫을 step% 더 허용한다 → 새 오늘 몫 상태 | null (기록 없음) */
function extend(ws, step, now = Date.now()) {
  const c = settings(ws);
  const f = fileOf();
  let d;
  try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; }
  const w = d.week || {};
  if (!Number.isFinite(w.used) || !w.resetsAt || w.resetsAt <= now) return null;
  const cur = dayState(d, w, c, now);
  const day = dayStart(d, w, now);
  const add = Number.isFinite(Number(step)) && Number(step) > 0 ? Number(step) : c.dailyStep;
  // 이미 넘겨 쓴 만큼은 채우고 그 위에 step 을 더한다
  day.extra = (day.extra || 0) + add + Math.max(0, -cur.left);
  write(f, { ...d, day });
  return dayState({ ...d, day }, w, c, now);
}

/** 지금 상태 { known, why?, used, expected, over, level, label, resetsAt, five, at } */
function state(ws, now = Date.now()) {
  const c = settings(ws);
  let d;
  try { d = JSON.parse(fs.readFileSync(fileOf(), 'utf8')); } catch { return { known: false, why: '기록 없음', level: 0, label: LEVELS[0] }; }
  const w = d.week || {};
  if (!Number.isFinite(w.used) || !w.resetsAt) return { known: false, why: '기록 없음', level: 0, label: LEVELS[0] };
  if (w.resetsAt <= now) return { known: false, why: '주간 창이 새로 시작됨', level: 0, label: LEVELS[0] };
  if (now - d.at > c.maxAgeMin * 60000) return { known: false, why: `기록이 ${c.maxAgeMin}분 넘게 낡음`, level: 0, label: LEVELS[0], at: d.at };
  const expected = Math.max(0, Math.min(100, (1 - (w.resetsAt - now) / WEEK) * 100));
  const over = w.used - expected;
  let level = 0;
  if (w.used >= c.minUsed) {
    if (over >= c.saveOver || (w.used >= c.hardPct && over >= 0)) level = 3;
    else if (over >= c.slowOver) level = 2;
    else if (over >= c.warnOver) level = 1;
  }
  const five = d.five && (!d.five.resetsAt || d.five.resetsAt > now) ? d.five : null; // 지난 5시간 창은 버린다
  const fiveHot = !!five && five.used >= c.fivePct;
  if (fiveHot) level = Math.max(level, 2);
  const day = c.daily ? dayState(d, w, c, now) : null;
  const dayLevel = !day ? 0 : day.out || day.ratio < 0.25 ? 3 : day.ratio < 0.5 ? 2 : 0;
  level = Math.max(level, dayLevel);
  return { known: true, used: w.used, expected, over, level, label: LEVELS[level], resetsAt: w.resetsAt, five, fiveHot, day, dayLevel, dayOut: !!(day && day.out), at: d.at };
}

/** 단계에 맞춘 상한 (2 = 절반 · 3 = 3분의 1, 올림 · 최소 1) */
function limitsFor(limits, level) {
  const f = level >= 3 ? 1 / 3 : level === 2 ? 1 / 2 : 1;
  const out = { ...limits };
  for (const k of ['parallel', 'total', 'leaders', 'members']) if (Number.isInteger(limits[k])) out[k] = Math.max(1, Math.ceil(limits[k] * f));
  return out;
}

const pct = (n) => `${Math.round(n)}%`;
/** 한 줄 설명 */
function line(s) {
  if (!s.known) return `주간 사용량 모름 (${s.why})`;
  const sign = s.over >= 0 ? '+' : '';
  return `주간 ${pct(s.used)} 사용 · 지금 시점 기준 ${pct(s.expected)} (${sign}${Math.round(s.over)}) · ${s.day ? `${dayLine(s.day)} · ` : ''}${s.fiveHot ? `5시간 ${pct(s.five.used)} · ` : ''}단계 ${s.label}`;
}

const one = (n) => `${Math.round(n * 10) / 10}%`;
const hhmm = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** 오늘 몫 한 줄: 오늘 몫 14.3% 중 9.1% 사용 (남음 5.2%) */
function dayLine(day) {
  return `오늘 몫 ${one(day.budget)} 중 ${one(day.used)} 사용 (${day.out ? `${one(-day.left)} 넘음` : `남음 ${one(day.left)}`}${day.extra ? `, 계속으로 +${one(day.extra)}` : ''})`;
}

/** 이 역할 호출이 절약 단계에서 Opus 를 쓰게 되나. model = 호출의 값, 없으면 역할 정의의 값 */
function usesTopModel(root, type, model) {
  if (model) return /opus|fable/i.test(String(model));
  if (!type || type === 'general-purpose') return true; // 메인 모델을 물려받는다
  try { const m = /^model:\s*(\S+)/m.exec(fs.readFileSync(path.join(root, '.claude', 'agents', `${type}.md`), 'utf8')); return !!m && /opus|fable/i.test(m[1]); } catch { return false; }
}

module.exports = { WEEK, DAY, DEFAULTS, LEVELS, fileOf, settings, dayOf, record, state, extend, limitsFor, line, dayLine, hhmm, usesTopModel };
