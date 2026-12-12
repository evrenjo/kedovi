// e2e.js 점검: 공통 틀 넣기 · 거치지 않는 시험 찾기 (임시 워크스페이스). 실행: node e2e.test.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');

const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-e2e-')));
try {
  const web = path.join(ws, 'repos', 'web');
  const api = path.join(ws, 'repos', 'api');
  fs.mkdirSync(path.join(web, 'tests', 'e2e', 'real'), { recursive: true });
  fs.mkdirSync(api, { recursive: true });
  fs.writeFileSync(path.join(ws, 'workspace.json'), JSON.stringify({ project: { name: 'x' }, repos: [{ name: 'web', kind: 'code' }, { name: 'api', kind: 'code' }], packs: ['core', 'frontend'], vars: { e2e: { guardSkip: '/real/' } } }));
  fs.writeFileSync(path.join(web, 'package.json'), JSON.stringify({ devDependencies: { '@playwright/test': '^1.0.0' } }));
  fs.writeFileSync(path.join(web, 'playwright.config.ts'), "export default { testDir: './tests/e2e' };\n");
  fs.writeFileSync(path.join(api, 'package.json'), JSON.stringify({ dependencies: {} }));
  const spec = (name, text) => fs.writeFileSync(path.join(web, 'tests', 'e2e', name), text);
  spec('direct.spec.ts', "import { test, expect } from '@playwright/test';\ntest('a', async () => {});\n");
  spec('real/server.spec.ts', "import { test } from '@playwright/test';\ntest('a', async () => {});\n");
  const run = (...a) => spawnSync(process.execPath, [path.join(__dirname, 'e2e.js'), ...a], { cwd: ws, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: ws } });

  // 틀이 없을 때
  let c = run('check');
  assert.match(c.stdout, /web: 흉내 응답 누락 검사가 없습니다 \(시험 1개\)/);
  assert.doesNotMatch(c.stdout, /api/, 'Playwright 를 안 쓰는 repo 는 보지 않는다');
  assert.strictEqual(c.status, 0, '기본은 알림만');
  assert.strictEqual(run('check', '--strict').status, 1);

  // 넣기: testDir 를 읽고, 주소 패턴을 넣고, 다시 하면 덮지 않는다
  assert.match(run('guard', '--dry-run').stdout, /\+ 만들 파일 web\/tests\/e2e\/mock-guard\.ts/);
  assert.ok(!fs.existsSync(path.join(web, 'tests', 'e2e', 'mock-guard.ts')));
  assert.match(run('guard', '--api', '/v1/').stdout, /✔ 만듦 web\/tests\/e2e\/mock-guard\.ts/);
  const guard = fs.readFileSync(path.join(web, 'tests', 'e2e', 'mock-guard.ts'), 'utf8');
  assert.ok(guard.includes('apiPattern: [/\\/v1\\//, { option: true }]') && !guard.includes('__API_PATTERN__'));
  fs.writeFileSync(path.join(web, 'tests', 'e2e', 'mock-guard.ts'), `${guard}// 고침\n`);
  assert.match(run('guard').stdout, /있음 \(덮지 않음\)/);
  assert.ok(fs.readFileSync(path.join(web, 'tests', 'e2e', 'mock-guard.ts'), 'utf8').endsWith('// 고침\n'));

  // 걸려야 할 것: test 를 바로 가져오는 시험. 걸리면 안 될 것: 틀 · 틀을 잇는 픽스처를 거치는 시험, expect · 타입만 가져오는 시험, 뺀 폴더
  spec('guarded.spec.ts', "import { test, expect } from './mock-guard';\ntest('a', async () => {});\n");
  spec('fixtures.ts', "import { test as base } from './mock-guard';\nexport const test = base.extend({});\n");
  spec('via.spec.ts', "import { expect, type Page } from '@playwright/test';\nimport { test } from './fixtures';\ntest('a', async () => {});\n");
  spec('own.ts', "import { test as base } from '@playwright/test';\nexport const test = base;\n");
  spec('own.spec.ts', "import { test } from './own';\ntest('a', async () => {});\n");
  c = run('check');
  assert.match(c.stdout, /공통 틀을 거치지 않는 시험 1개 \(@playwright\/test 의 test 를 바로 씀\): tests\/e2e\/direct\.spec\.ts/);
  assert.match(c.stdout, /다른 픽스처 파일을 거치는 시험 1개[^\n]*own\.spec\.ts/);
  assert.doesNotMatch(c.stdout, /guarded\.spec|via\.spec|server\.spec/);
  const j = JSON.parse(run('check', '--json').stdout)[0];
  assert.deepStrictEqual([j.specs, j.direct.length, j.other.length, j.guard], [4, 1, 1, true]);
  assert.strictEqual(run('check', '--strict').status, 1);
  spec('direct.spec.ts', "import { test, expect } from './mock-guard';\ntest('a', async () => {});\n");
  c = run('check', '--strict');
  assert.strictEqual(c.status, 0);
  assert.match(c.stdout, /✔ web: 시험 4개가 흉내 응답 누락 검사를 거칩니다/);
  console.log('e2e.test.js ok');
} finally {
  fs.rmSync(ws, { recursive: true, force: true });
}
