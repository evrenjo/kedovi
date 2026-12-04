#!/usr/bin/env node
// 세션 상태 점검 (Claude Code) — 메모리 · 오래된 세션 · 팀원 tmux 기록. 막지 않고 요청 시작 때 한 줄로만 알린다. 항상 exit 0
/*
 * SessionStart · UserPromptSubmit:
 *   tmux 기록: 돌고 있는 tmux 서버(기본 · 팀원 창 소켓 claude-swarm-*)의 history-limit 을 vars.session.tmuxHistory(기본 50000) 이상으로 (그 뒤 만드는 창부터, 첫 팀원 창은 이전 값일 수 있다). 0 이면 하지 않는다. PostToolUse(Agent): 팀원을 띄운 직후에도
 * UserPromptSubmit (30분에 한 번):
 *   메모리: 이 PC 의 Claude Code 세션 나무(MCP · 셸 · 브라우저 포함) 합계가 vars.session.memoryWarnGB(기본 8)를 넘으면 세션 수 · 큰 세션 · 주인 없이 남은 브라우저 · MCP 를 한 줄로
 *   오래된 세션: vars.session.longHours 를 정했을 때만 (기본 0 = 끔). 이 세션(claude 프로세스)이 그 시간을 넘으면 핸드오프 뒤 새로 시작하라고 (같은 세션에 2시간마다)
 *   킷 버전: 전역 kedovi 이 워크스페이스 kit.version 보다 낮으면 올리라고 (메인 세션, 6시간에 한 번)
 *   작업 폴더: 하루 넘게 손대지 않았거나 킷 밖(.worktrees/ · .claude/worktrees/ 밖)에 만든 worktree 가 있으면 kedovi worktree clean 을 (메인 세션, 6시간에 한 번)
 *   맥락: 대화 기록의 마지막 응답 사용량(입력 + 캐시)이 맥락 창의 vars.session.renewContextPct(기본 70)% 를 넘으면 /compact 또는 핸드오프 뒤 새 세션을 한 줄 제안 (같은 세션에 한 번, 10%p 더 늘면 다시). 새 세션 제안은 이것이 기본: 경과 시간만으로는 흐름을 끊지 않는다
 * 자세히: kedovi doctor 의 「메모리」 항목. 판정은 lib/procmem.js (Windows 는 하지 않는다)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { readInput, context, run, root, safeId } = require('../lib/hook');
const { stateDir, load } = require('../lib/workspace');
const P = require('../lib/procmem');

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : d; };

function settings(ROOT) {
  let v = {};
  try { v = ((load(ROOT).vars || {}).session) || {}; } catch { /* workspace.json 없음 */ }
  return { memGB: num(v.memoryWarnGB, 8), longHours: num(v.longHours, 0), tmuxHistory: num(v.tmuxHistory, 50000), ctxPct: num(v.renewContextPct, 70) };
}

/** 대화 기록 끝의 마지막 응답 사용량 → { tokens, window, pct } (모르면 null). 창 = 1M 모델이거나 20만을 넘었으면 100만, 아니면 20만 (추정) */
function contextUse(file, ROOT) {
  if (!file) return null;
  let tail = '';
  try {
    const fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, 512 * 1024);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    fs.closeSync(fd);
    tail = buf.toString('utf8');
  } catch { return null; }
  const lines = tail.split('\n').reverse();
  for (const l of lines) {
    if (!l.includes('"usage"') || l.includes('"isSidechain":true')) continue;
    let j;
    try { j = JSON.parse(l); } catch { continue; }
    const m = j.message || {};
    const u = m.usage;
    if (!u || m.role !== 'assistant') continue;
    const tokens = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    if (!tokens) continue;
    let big = false;
    try { big = require(path.join(ROOT, 'bin', 'kit.js')).window1m(String(m.model || '')); } catch { /* 옛 워크스페이스 */ }
    const window = big || tokens > 200000 ? 1000000 : 200000;
    return { tokens, window, pct: Math.round((tokens / window) * 100) };
  }
  return null;
}

/** 전역 kedovi 버전이 워크스페이스 kit.version 보다 낮으면 { cli, ws }. 전역 kedovi 이 없거나 같거나 높으면 null */
function cliBehind(ROOT) {
  let ws = null;
  try { ws = (JSON.parse(fs.readFileSync(path.join(ROOT, 'workspace.json'), 'utf8')).kit || {}).version; } catch { return null; }
  if (!ws) return null;
  const r = spawnSync('kedovi', ['--version'], { encoding: 'utf8', timeout: 8000, shell: process.platform === 'win32', env: { ...process.env, KEDOVI_NO_UPDATE_CHECK: '1' } });
  const cli = r.status === 0 ? String(r.stdout || '').trim().split('\n').pop() : '';
  if (!/^\d+\.\d+\.\d+/.test(cli)) return null;
  const v = (s) => s.split('-')[0].split('.').map((n) => Number(n) || 0);
  const [a, b] = [v(cli), v(ws)];
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i] ? { cli, ws } : null;
  return null;
}

/**
 * 돌고 있는 tmux 서버의 history-limit 을 올린다 (새 창부터). 기본 서버와 팀원 창 서버(소켓 claude-swarm-<번호>, Claude Code 가 따로 띄운다). 이미 크면 그대로
 */
function tmuxHistory(limit) {
  if (!limit || process.platform === 'win32') return;
  const uid = typeof process.getuid === 'function' ? process.getuid() : '';
  const socks = new Set(['default']);
  for (const d of [process.env.TMUX_TMPDIR, '/tmp', '/private/tmp'].filter(Boolean)) {
    try { for (const f of fs.readdirSync(path.join(d, `tmux-${uid}`))) if (f.startsWith('claude-swarm')) socks.add(f); } catch { /* 없음 */ }
  }
  for (const s of socks) {
    const cur = spawnSync('tmux', ['-L', s, 'show-options', '-gv', 'history-limit'], { encoding: 'utf8', timeout: 2000 });
    if (cur.status !== 0) continue; // tmux 없음 · 서버 없음
    if (Number(String(cur.stdout).trim()) >= limit) continue;
    spawnSync('tmux', ['-L', s, 'set-option', '-g', 'history-limit', String(limit)], { timeout: 2000 });
  }
}

/** 이 훅을 부른 claude 프로세스 (부모를 따라 올라간다) */
function ownSession(snap, procs) {
  const by = new Map(procs.map((p) => [p.pid, p]));
  let pid = process.ppid;
  for (let i = 0; i < 12 && pid > 1; i += 1) {
    const s = snap.sessions.find((x) => x.pid === pid);
    if (s) return s;
    pid = (by.get(pid) || {}).ppid || 0;
  }
  return null;
}

run(() => {
  const input = readInput();
  const ev = String(input.hook_event_name || '');
  const ROOT = root();
  const cfg = settings(ROOT);
  if (ev === 'SessionStart' || ev === 'UserPromptSubmit' || ev === 'PostToolUse') tmuxHistory(cfg.tmuxHistory); // PostToolUse(Agent): 팀원을 띄운 직후 (팀원 창 서버가 막 생겼을 때)
  if (ev !== 'UserPromptSubmit') return;
  const id = safeId(input.session_id);
  if (!id) return;
  const file = path.join(stateDir(ROOT), `${id}.health.json`);
  let st = {};
  try { st = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* 처음 */ }
  const now = Date.now();
  if (st.checked && now - st.checked < 30 * 60000) return;
  st.checked = now;
  const procs = P.list();
  const snap = procs && P.snapshot(procs);
  const out = [];
  if (snap && cfg.memGB && snap.total > cfg.memGB * P.GB) {
    const big = snap.sessions.slice(0, 3).map((s) => `pid ${s.pid} ${P.gb(s.rss)} · ${P.hours(s.age)}`).join(', ');
    out.push(`⚠ 이 PC 의 Claude Code 메모리 합계 ${P.gb(snap.total)} (기준 ${cfg.memGB}GB): 세션 ${snap.sessions.length}개${big ? ` (큰 것 ${big})` : ''}${snap.orphans.length ? ` · 주인 없이 남은 브라우저 · MCP ${snap.orphans.length}개` : ''}${snap.docker !== null ? ` · Docker VM ${P.gb(snap.docker)} 따로` : ''}. 안 쓰는 세션 · 대기 팀원을 닫으라고 사용자에게 한 줄 알린다 (자세히: kedovi doctor)`);
  }
  const mine = snap && procs ? ownSession(snap, procs) : null;
  if (mine && cfg.longHours && mine.age > cfg.longHours * 3600 && (!st.longWarned || now - st.longWarned > 2 * 3600000)) {
    st.longWarned = now;
    out.push(`⚠ 이 세션이 ${P.hours(mine.age)} 째입니다 (기준 ${cfg.longHours}시간, 메모리 ${P.gb(mine.rss)}). 이번 요청을 마치면 핸드오프를 남기고 새로 시작하자고 사용자에게 한 줄 제안한다 (새 세션은 핸드오프로 이어진다). 긴 대화일수록 앞 맥락을 놓치고 질문을 글자 그대로 읽기 쉬우니, 그때까지는 질문마다 사용자가 이미 아는 것 · 확인하려는 것을 직전 대화에서 먼저 잡고 답한다`);
  }
  const ctx = cfg.ctxPct ? contextUse(input.transcript_path, ROOT) : null;
  if (ctx && ctx.pct >= cfg.ctxPct && (!st.ctxWarned || ctx.pct >= st.ctxWarned + 10)) {
    st.ctxWarned = ctx.pct;
    out.push(`⚠ 대화 맥락이 약 ${ctx.pct}% 찼습니다 (${Math.round(ctx.tokens / 1000)}K / ${ctx.window / 1000}K 추정, 기준 ${cfg.ctxPct}%). 응답이 느려지고 앞 내용이 요약될 수 있습니다. 이번 요청을 마치면 「/compact 로 이어 가기」 와 「핸드오프를 남기고 새 세션」 중 하나를 사용자에게 한 줄 제안한다. 세션이 몇 시간째인지는 이유로 들지 않는다`);
  }
  // 남은 작업 폴더 (메인 세션, 6시간에 한 번): 하루 넘게 손대지 않은 것 · 킷 밖에 직접 만든 것 · 폴더 없는 기록
  if (!input.agent_id && (!st.wtWarned || now - st.wtWarned > 6 * 3600000)) {
    let w = null;
    try { w = require('../lib/worktrees').summary(load(ROOT), { now }); } catch { /* 옛 워크스페이스 */ }
    if (w && (w.stale || w.stray || w.missing)) {
      st.wtWarned = now;
      out.push(`⚠ 작업 폴더(worktree) ${w.total}개가 남아 있습니다 (하루 넘게 손대지 않음 ${w.stale}개 · 킷 밖 위치 ${w.stray}개 · 폴더 없는 기록 ${w.missing}개). 사용자에게 한 줄 알리고 kedovi worktree clean 으로 끝난 것을 정리한다 (바뀐 파일 · 머지 안 된 커밋이 있는 것은 남고, 킷 밖의 것은 .worktrees/ 로 옮긴다. 미리 보기 --dry-run)`);
    }
  }
  // 전역 kedovi 이 워크스페이스 킷보다 낮음 (메인 세션, 6시간에 한 번): 새 하위 명령이 「모르는 명령」 이나 엉뚱한 명령으로 빠진다
  if (!input.agent_id && (!st.verChecked || now - st.verChecked > 6 * 3600000)) {
    st.verChecked = now;
    const b = cliBehind(ROOT);
    if (b) out.push(`⚠ 전역 kedovi ${b.cli} 이 워크스페이스 킷 ${b.ws} 보다 낮습니다. 새 kedovi 명령이 「모르는 명령」 으로 실패할 수 있습니다. 사용자에게 npm i -g kedovi 를 한 줄 권하고, 그 전에는 워크스페이스 도구를 직접 쓴다 (node packs/core/bin/<도구>.js)`);
  }
  try { fs.writeFileSync(file, JSON.stringify(st)); } catch { /* 기록 실패 */ }
  if (out.length) context(out.join('\n'));
});
