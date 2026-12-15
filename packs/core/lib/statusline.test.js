// statusline.js 점검: 칸 구성 · 1M 표시 · 게이지 · 홈 줄임 · repo 주소 줄임 · 사용률 줄 · 없는 값. 실행: node statusline.test.js
'use strict';
const assert = require('assert');
const S = require('./statusline');

assert.strictEqual(S.shortRemote('https://user:pw@example.com/a/b.git\n'), 'example.com/a/b', '계정 정보는 뺀다');
assert.strictEqual(S.shortRemote('git@example.com:a/b.git'), 'example.com/a/b');
assert.strictEqual(S.render({}, { color: false }), '');
assert.strictEqual(S.render(null), '');

const reset = new Date(2026, 11, 18, 21, 0).getTime() / 1000;
const input = {
  model: { display_name: 'Opus', id: 'x' }, context_window: { context_window_size: 1000000, used_percentage: 74.2 },
  workspace: { current_dir: '/home/me/projects/app' },
  rate_limits: { five_hour: { used_percentage: 37, resets_at: new Date(2026, 11, 15, 14, 30).getTime() / 1000 }, seven_day: { used_percentage: 71, resets_at: reset } },
};
const o = { color: false, home: '/home/me', git: () => ({ branch: 'main', remote: 'example.com/a/b' }) };
assert.strictEqual(S.render(input, o), '[Model: Opus (1M)] [Ctx: ███████░░░ 74%] [Dir: ~/projects/app] [Repository: example.com/a/b::main]\n[5h: 37% -> 14:30 reset] [wk: 71% -> 12/18(Fri) 21:00 reset]');
// 이름에 이미 1M 이 있으면 다시 붙이지 않는다 · git 밖 · 사용률 없음
assert.strictEqual(S.render({ model: { display_name: 'Opus (1M context)', id: 'x[1m]' }, cwd: '/tmp/x' }, { color: false, home: '/home/me', git: () => null }), '[Model: Opus (1M context)] [Dir: /tmp/x]');
assert.strictEqual(S.render({ cwd: '/home/me' }, { color: false, home: '/home/me', git: () => ({ branch: 'dev', remote: '' }) }), '[Dir: ~] [Repository: dev]');
assert.strictEqual(S.render({ context_window: { used_percentage: 130 } }, { color: false }), '[Ctx: ██████████ 100%]');
// 색: 80 이상 빨강 · 50 이상 노랑
assert.ok(S.render({ context_window: { used_percentage: 85 } }).includes('\x1b[91m') && S.render({ context_window: { used_percentage: 55 } }).includes('\x1b[93m'));
// git 이 던져도 나머지는 그린다
assert.strictEqual(S.render({ cwd: '/x' }, { color: false, home: '', git: () => { throw new Error('x'); } }), '[Dir: /x]');
console.log('statusline.test.js 통과');
