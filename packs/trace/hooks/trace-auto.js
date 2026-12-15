#!/usr/bin/env node
// 테스트 뒤 자동 기록: 에이전트가 셸에서 테스트를 돌리면(통과 · 실패 모두) 바뀐 코드가 지나는 테스트를 몇 건 골라 뒤에서 실행 흐름을 기록한다.
// 훅은 떼어 낸 프로세스를 띄우고 바로 끝난다 (출력 없음, 모델 호출 없음). 끄기: kedovi trace auto off. 고르기 · 중복 막기는 bin/auto.js
'use strict';
const path = require('path');
const { run, readInput, root } = require('../../core/lib/hook');

// 테스트 명령: npm · pnpm · yarn · bun test, vitest · jest · playwright test, pytest, gradle · maven test. 킷 자체 명령(kedovi trace)은 뺀다
const TEST_RE = /(^|[\s;&|(])((npm|pnpm|yarn|bun)\s+(run\s+)?test(:\S+)?\b|(npx\s+|pnpm\s+(exec\s+)?|yarn\s+)?(vitest|jest)(\s|$)|(npx\s+)?playwright\s+test\b|(python3?\s+-m\s+|uv\s+run\s+|poetry\s+run\s+)?pytest\b|(\.\/)?gradlew?(\.bat)?\s+[^;&|]*\b(test|check)\b|(\.\/)?mvnw?\s+[^;&|]*\b(test|verify)\b)/;
const isTest = (cmd) => TEST_RE.test(String(cmd || '')) && !/\bkedovi\s+trace\b/.test(String(cmd || ''));

if (require.main === module) {
  run(() => {
    const input = readInput();
    if (String(input.hook_event_name || '') !== 'PostToolUse' || String(input.tool_name || '') !== 'Bash') return;
    if (!isTest((input.tool_input || {}).command)) return;
    const ROOT = root();
    const store = require('../bin/store');
    if (!store.settings(ROOT).auto) return;
    const { spawn } = require('child_process');
    const cwd = input.cwd || process.cwd();
    // 요청 번호(장부 #번호): 이 시험을 돌린 에이전트가 맡은 요청 (하나로 정해질 때만 붙인다)
    let req = [];
    try {
      const W = require('../../core/lib/workspace');
      const id = W.devId(ROOT);
      const who = require('../../core/hooks/request-commit.js').agentName(input);
      if (id) req = require('../../core/lib/reqlinks').current(ROOT, id, { agent: who });
    } catch { /* 옛 core */ }
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'bin', 'trace.js'), 'auto', 'run', '--from', 'test', '--cwd', cwd, ...(req.length === 1 ? ['--req', String(req[0])] : [])], { cwd: ROOT, detached: true, stdio: 'ignore' });
    child.unref();
  });
}

module.exports = { isTest, TEST_RE };
