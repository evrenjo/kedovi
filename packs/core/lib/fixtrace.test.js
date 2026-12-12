// fixtrace.js 점검: 원인 커밋 추적 · 배포 뒤 수정 판정 · fix 의 fix · 분류 (임시 git repo). 실행: node fixtrace.test.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');
const F = require('./fixtrace');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-fixtrace-'));
const g = (...a) => { const r = spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
let clock = Date.parse('2026-12-01T00:00:00Z');
const commit = (msg, files) => {
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body); }
  clock += 3600000;
  const when = new Date(clock).toISOString();
  spawnSync('git', ['-C', dir, 'add', '-A']);
  const r = spawnSync('git', ['-C', dir, 'commit', '-qm', msg], { encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when } });
  if (r.status !== 0) throw new Error(r.stderr);
  return g('rev-parse', 'HEAD');
};
try {
  g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't'); g('config', 'commit.gpgsign', 'false'); g('config', 'maintenance.auto', 'false');
  const price = (a, b, c) => `export function price(n) {\n  ${a}\n  ${b}\n  ${c}\n}\n`;
  const featA = commit('feat: 가격 표시', { 'src/price.js': price('const s = String(n);', 'return s;', '// 끝'), 'src/order.js': 'export const cancel = () => 1;\nexport const retry = () => 2;\n' });
  g('branch', 'deploy'); // 여기까지 배포됨
  const featB = commit('feat: 주문 재시도', { 'src/order.js': 'export const cancel = () => 1;\nexport const retry = () => 3;\nexport const again = () => 4;\n' });
  const fix1 = commit('fix: 7자리 가격이 좁은 폭에서 잘림', { 'src/price.js': price('const s = n.toLocaleString();', 'return s;', '// 끝') });
  const fix2 = commit('fix(order): 재시도가 중복 실행됨', { 'src/order.js': 'export const cancel = () => 1;\nexport const retry = () => 5;\nexport const again = () => 4;\n' });
  const fix3 = commit('fix: 가격 0 이면 빈 값', { 'src/price.js': price('const s = n == null ? "" : n.toLocaleString();', 'return s;', '// 끝') });
  commit('fix: 시험만 고침', { 'test/price.test.js': 'ok\n' });
  commit('docs: 문서', { 'README.md': 'x\n' });
  const now = clock + 3600000;
  const t = F.trend(dir, { days: Math.ceil((Date.now() - Date.parse('2026-11-30T00:00:00Z')) / 86400000) + 1, deployRef: 'deploy' });
  const by = Object.fromEntries(t.fixes.map((f) => [f.sha, f]));
  assert.strictEqual(t.commits, 7);
  assert.strictEqual(t.fixes.length, 4);
  // 걸려야 할 것: 배포된 커밋이 원인인 수정
  assert.strictEqual(by[fix1].cause.sha, featA);
  assert.strictEqual(by[fix1].afterDeploy, true, '원인 커밋이 배포 브랜치에 있으면 배포 뒤 수정');
  // 걸리면 안 될 것: 배포 전 커밋이 원인인 수정
  assert.strictEqual(by[fix2].cause.sha, featB);
  assert.strictEqual(by[fix2].afterDeploy, false, '아직 배포 안 된 커밋이 원인이면 배포 뒤 수정이 아니다');
  // fix 가 만든 문제의 fix
  assert.strictEqual(by[fix3].cause.sha, fix1);
  assert.strictEqual(by[fix3].cause.isFix, true);
  assert.strictEqual(t.fixOfFix, 1);
  assert.strictEqual(t.traced, 3, '시험 파일만 고친 수정은 원인을 찾지 않는다');
  assert.strictEqual(t.afterDeploy, 1);
  // 분류
  assert.strictEqual(by[fix1].category, '화면 배치');
  assert.strictEqual(by[fix2].category, '동시 실행 · 재시도');
  assert.strictEqual(by[fix3].category, '빈 값 · 일부 실패');
  assert.strictEqual(F.categorize('fix: 자정 뒤 어제 가격이 남음'), '날짜 경계');
  assert.strictEqual(F.categorize('fix: Esc 로 닫히지 않음'), '화면 조작 · 접근성');
  assert.strictEqual(F.categorize('fix: 설정 값'), '기타');
  assert.ok(F.isFix('fix: a') && F.isFix('hotfix(x): a') && F.isFix('Fix typo') && !F.isFix('feat: fix 버튼') && !F.isFix('prefix: a'));
  // 배포 브랜치 찾기
  assert.strictEqual(F.deployRef(dir), 'deploy');
  assert.strictEqual(F.deployRef(dir, 'nope'), '');
  // 자주 고치는 파일
  assert.strictEqual(F.fixCount(dir, 'src/price.js', 9999), 2);
  assert.strictEqual(F.fixCount(dir, 'src/order.js', 9999), 1);
  // 커밋하려는 변경의 원인
  fs.writeFileSync(path.join(dir, 'src/order.js'), 'export const cancel = () => 9;\nexport const retry = () => 5;\nexport const again = () => 4;\n');
  g('add', '-A');
  const st = F.traceStaged(dir, 'deploy');
  assert.strictEqual(st.cause.sha, featA);
  assert.strictEqual(st.afterDeploy, true);
  void now;
  console.log('fixtrace ok');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
