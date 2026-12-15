// reqlinks.js 점검: 요청 번호 찾기 · 커밋 잇기(기록 + 메시지) · 작성 중 · 묶음 · 차이 (임시 워크스페이스와 git repo 둘). 실행: node reqlinks.test.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');
const R = require('./reqlinks');
const L = require('./requests');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-reqlinks-'));
const g = (dir, ...a) => { const r = spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
const mk = (name) => {
  const d = path.join(root, 'repos', name);
  fs.mkdirSync(d, { recursive: true });
  g(d, 'init', '-q', '-b', 'main'); g(d, 'config', 'user.email', 't@t'); g(d, 'config', 'user.name', 't'); g(d, 'config', 'commit.gpgsign', 'false'); g(d, 'config', 'maintenance.auto', 'false');
  return d;
};
const commit = (d, msg, files, when) => {
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), body); }
  spawnSync('git', ['-C', d, 'add', '-A']);
  const env = when ? { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when } : process.env;
  const r = spawnSync('git', ['-C', d, 'commit', '-qm', msg], { encoding: 'utf8', env });
  if (r.status !== 0) throw new Error(r.stderr);
  return g(d, 'rev-parse', 'HEAD');
};
try {
  const web = mk('web'); const ai = mk('ai');
  const ws = { root, packs: ['core'], repos: [{ name: 'web', dir: web, kind: 'code' }, { name: 'ai', dir: ai, kind: 'code' }, { name: 'gone', dir: path.join(root, 'repos', 'gone'), kind: 'code' }] };
  const id = 'me';
  const old = commit(web, 'feat: 옛 이슈 (#2)', { 'a.js': 'a\n' }, '2020-01-01T00:00:00Z'); // 요청을 받기 한참 전: 이슈 번호와 겹친 것
  // 장부: 1 완료 · 2 진행(리더 lead-a) · 3 진행 · 4 물음
  L.add(root, id, '로그인 고쳐줘', { title: '로그인: 오류 문구 고침', status: '완료' });
  L.add(root, id, '주문 흐름 만들어줘', { title: '주문: 흐름 추가', agent: 'lead-a', status: '진행' });
  L.add(root, id, '알림 넣어줘', { title: '알림: 채널 추가', status: '진행' });
  L.add(root, id, '이거 되나?', { status: '물음' });

  // 글의 번호
  assert.deepStrictEqual(R.refs('feat: 주문 (#2) · #3, MR !9 색 #fff 머리 # 제목 a#5 #7-x'), [2, 3]);
  // 지금 요청: 글의 번호 > 진행판 단위 > 맡은 에이전트 > 진행 중이 하나뿐일 때
  assert.deepStrictEqual(R.current(root, id, { text: 'fix: x (#3)' }), [3]);
  assert.deepStrictEqual(R.current(root, id, { text: 'fix: x (#4)' , units: [] }), [], '물음 번호는 업무가 아니라 잇지 않는다 (진행 중이 둘이라 못 정함)');
  assert.deepStrictEqual(R.current(root, id, { agent: 'impl-1', units: [{ unit: 'impl-1', req: 3 }] }), [3]);
  assert.deepStrictEqual(R.current(root, id, { agent: 'impl-1', units: [{ unit: 'impl-1', req: 3, endedAt: 1 }] }), [], '끝난 단위는 보지 않는다');
  assert.deepStrictEqual(R.current(root, id, { agent: 'Lead A', units: [] }), [2]);
  assert.deepStrictEqual(R.current(root, id, { units: [] }), [], '진행 중인 업무가 둘이면 잇지 않는다');
  L.set(root, id, 3, { status: '보류' });
  assert.deepStrictEqual(R.current(root, id, { units: [] }), [2], '진행 중인 업무가 하나면 그것');

  // 커밋 잇기: 훅이 적은 것(메시지에 번호 없음) + 메시지의 번호. 요청 전의 옛 커밋(#2 = 이슈)은 뺀다
  const c1 = commit(web, 'feat: 주문 화면', { 'order.js': 'one\n' });
  const c2 = commit(web, 'fix: 합계 (#2)', { 'order.js': 'one\ntwo\n' });
  const c3 = commit(ai, 'feat: 주문 분석', { 'm.py': 'x = 1\n' });
  commit(web, 'chore: 다른 일 (#22)', { 'z.js': 'z\n' });
  assert.strictEqual(R.addCommit(root, { req: [2], repo: 'web', sha: c1, subject: 'feat: 주문 화면', by: 'impl-1' }), true);
  assert.strictEqual(R.addCommit(root, { req: [2], repo: 'ai', sha: c3 }), true);
  assert.strictEqual(R.addCommit(root, { req: [3], repo: 'web', sha: c1 }), true);
  assert.strictEqual(R.addCommit(root, { req: [], repo: 'web', sha: c2 }), false);
  assert.strictEqual(R.read(root).commits.length, 2);
  assert.deepStrictEqual(R.read(root).commits[0].req, [2, 3], '같은 커밋은 번호를 합친다');
  const b = R.bundle(root, ws, id, 2);
  const bw = b.repos.find((r) => r.name === 'web');
  assert.deepStrictEqual(bw.commits.map((c) => c.sha).sort(), [c1, c2].sort());
  assert.ok(!bw.commits.some((c) => c.sha === old), '요청을 받기 전의 #2 커밋은 넣지 않는다');
  assert.strictEqual(bw.commits.find((c) => c.sha === c1).by, '기록');
  assert.strictEqual(bw.commits.find((c) => c.sha === c2).by, '메시지');
  assert.deepStrictEqual(bw.commits.find((c) => c.sha === c2).files, [{ path: 'order.js', add: 1, del: 0 }]);
  assert.deepStrictEqual(b.repos.find((r) => r.name === 'ai').commits.map((c) => c.sha), [c3]);
  assert.strictEqual(b.status, '진행');
  assert.strictEqual(b.traceOn, false);

  // 작성 중: 열린 요청일 때 repo 와 worktree 의 커밋 안 한 변경 (새 파일 포함)
  fs.writeFileSync(path.join(web, 'order.js'), 'one\ntwo\nthree\n');
  fs.writeFileSync(path.join(web, 'new.js'), 'n\n');
  const wt = path.join(root, 'wt-web');
  g(web, 'worktree', 'add', '-q', '-b', 'side', wt);
  fs.writeFileSync(path.join(wt, 'a.js'), 'a\nb\n');
  assert.strictEqual(R.repoOf(ws, wt).name, 'web', 'worktree 도 그 repo 로 안다');
  assert.strictEqual(R.repoOf(ws, root), null);
  const w = R.bundle(root, ws, id, 2).repos.find((r) => r.name === 'web').wip;
  assert.strictEqual(w.length, 2);
  assert.deepStrictEqual(w.find((x) => x.dir === 'repos/web').files, [{ path: 'order.js', add: 1, del: 0 }, { path: 'new.js', add: null, del: null, new: true }]);
  assert.deepStrictEqual(w.find((x) => x.dir === 'wt-web').files, [{ path: 'a.js', add: 1, del: 0 }]);
  assert.strictEqual(R.bundle(root, ws, id, 1).repos.length, 0, '끝난 요청에는 작성 중을 붙이지 않는다');
  assert.strictEqual(R.bundle(root, ws, id, 99), null);

  // 차이: 커밋 · 작성 중(새 파일 포함) · 밖의 폴더는 거절
  assert.ok(/\+two/.test(R.diff(root, ws, { repo: 'web', sha: c2 }).text));
  const wd = R.diff(root, ws, { repo: 'web', dir: 'repos/web' }).text;
  assert.ok(/\+three/.test(wd) && /new file[\s\S]*\+n/.test(wd));
  assert.strictEqual(R.diff(root, ws, { repo: 'web', dir: '..' }), null);
  assert.strictEqual(R.diff(root, ws, { repo: 'web', dir: 'repos/ai' }), null, '다른 repo 의 폴더는 주지 않는다');
  assert.strictEqual(R.diff(root, ws, { repo: 'web', sha: 'HEAD; rm -rf' }), null);
  assert.strictEqual(R.diff(root, ws, { repo: 'nope', sha: c2 }), null);
  console.log('✔ reqlinks: 요청 번호 찾기 · 커밋 잇기 · 작성 중 · 묶음 · 차이');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
