// 기본 상태 줄 (Claude Code): 전역 상태 줄 설정이 없는 PC 에서 킷이 직접 그린다. 쓰는 곳: hooks/usage-status.js
//   [Model: <모델> (1M)] [Ctx: ████░░░░░░ 42%] [Dir: ~/…] [Repository: <호스트/경로>::<브랜치>]
//   [5h: 37% -> 14:30 reset] [wk: 19% -> 09/28(Mon) 14:00 reset]
// 입력은 Claude Code 가 상태 줄 명령에 넘기는 JSON (model · context_window · workspace · rate_limits). 없는 값의 칸은 그리지 않는다
'use strict';
const os = require('os');
const { spawnSync } = require('child_process');

const C = { reset: '\x1b[0m', bold: '\x1b[1m', white: '\x1b[97m', blue: '\x1b[94m', yellow: '\x1b[93m', green: '\x1b[92m', cyan: '\x1b[96m', red: '\x1b[91m' };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const p2 = (n) => String(n).padStart(2, '0');
const pct = (v) => Math.max(0, Math.min(100, Math.round(Number(v))));
const num = (v) => v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v));

/** origin 주소 → 호스트/경로 (https://host/a/b.git · git@host:a/b.git · 계정 정보는 뺀다) */
function shortRemote(url) {
  return String(url || '').trim().replace(/^[a-zA-Z0-9+.-]+:\/\//, '').replace(/^[^@/]+@/, '').replace(':', '/').replace(/\.git$/, '');
}

function gitInfo(cwd) {
  const g = (...a) => { const r = spawnSync('git', ['-C', cwd, '--no-optional-locks', ...a], { encoding: 'utf8', timeout: 800 }); return r.status === 0 ? String(r.stdout).trim() : null; };
  if (g('rev-parse', '--is-inside-work-tree') !== 'true') return null;
  return { branch: g('branch', '--show-current') || '', remote: shortRemote(g('remote', 'get-url', 'origin') || '') };
}

/**
 * @param {object} input 상태 줄 입력 JSON
 * @param {{ color?: boolean, home?: string, git?: (cwd: string) => ({branch: string, remote: string}|null) }} opts 시험에서 색 · 홈 · git 을 바꾼다
 * @returns {string} 한 줄이나 두 줄 (그릴 값이 없으면 '')
 */
function render(input, opts = {}) {
  const color = opts.color !== false;
  const k = (name) => (color ? C[name] : '');
  const lbl = k('bold') + k('white');
  const seg = (label, body, tail = '') => `${lbl}[${label}: ${k('reset')}${body}${lbl}${tail}]${k('reset')}`;
  const val = (name, text) => `${k('bold')}${k(name)}${text}${k('reset')}`;
  const level = (n) => (n >= 80 ? 'red' : n >= 50 ? 'yellow' : 'green');
  const i = input || {};
  const first = [];
  const model = (i.model || {}).display_name;
  if (model) {
    const cw = i.context_window || {};
    const big = (num(cw.context_window_size) && Number(cw.context_window_size) >= 1000000) || /\[1m\]/i.test(String((i.model || {}).id || ''));
    first.push(seg('Model', val('cyan', `${model}${big && !/1m/i.test(model) ? ' (1M)' : ''}`)));
  }
  const used = (i.context_window || {}).used_percentage;
  if (num(used)) {
    const n = pct(used);
    const fill = Math.min(10, Math.floor(n / 10));
    first.push(seg('Ctx', val(level(n), `${'█'.repeat(fill)}${'░'.repeat(10 - fill)} ${n}%`)));
  }
  const cwd = (i.workspace || {}).current_dir || i.cwd || '';
  if (cwd) {
    const home = opts.home !== undefined ? opts.home : os.homedir();
    first.push(seg('Dir', val('blue', home && (cwd === home || cwd.startsWith(`${home}/`)) ? `~${cwd.slice(home.length)}` : cwd)));
    let g = null;
    try { g = (opts.git || gitInfo)(cwd); } catch { g = null; }
    if (g && (g.remote || g.branch)) {
      const body = g.remote && g.branch ? `${val('yellow', g.remote)}${lbl}::${k('reset')}${val('green', g.branch)}` : g.remote ? val('yellow', g.remote) : val('green', g.branch);
      first.push(seg('Repository', body));
    }
  }
  const second = [];
  const rl = i.rate_limits || {};
  const limit = (label, x, fmt) => {
    if (!x || !num(x.used_percentage) || !num(x.resets_at)) return;
    const n = pct(x.used_percentage);
    second.push(seg(label, val(level(n), `${n}%`), ` -> ${fmt(new Date(Number(x.resets_at) * 1000))} reset`));
  };
  const hm = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  limit('5h', rl.five_hour, hm);
  limit('wk', rl.seven_day, (d) => `${p2(d.getMonth() + 1)}/${p2(d.getDate())}(${DAYS[d.getDay()]}) ${hm(d)}`);
  return [first.join(' '), second.join(' ')].filter(Boolean).join('\n');
}

module.exports = { render, shortRemote };
