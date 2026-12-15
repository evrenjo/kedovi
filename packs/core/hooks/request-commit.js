#!/usr/bin/env node
// PostToolUse(Bash) 훅: git commit 이 끝나면 그 커밋을 지금 요청(장부 #번호)에 이어 적는다. 문서 사이트 「요청작업 › 코드 · 실행 흐름」 이 요청별로 바뀐 코드를 모을 때 쓴다. 출력 없음, 항상 exit 0
/*
 * 요청 번호: 커밋 메시지의 #번호 → 그 에이전트의 진행판 단위 → 맡은 에이전트가 같은 열린 업무 → 진행 중인 업무가 하나뿐이면 그것 (lib/reqlinks.js current). 못 정하면 적지 않는다
 * 팀원 · 서브에이전트의 커밋도 적는다. 기록은 이 PC 에만 (.agents/requests/links.json). 끄기: vars.requests.linkCommits off
 * 방금 한 커밋만: 그 폴더의 HEAD 가 2분 안에 만들어진 것일 때 (커밋이 실패했거나 아무것도 안 했으면 적지 않는다)
 */
'use strict';
const fs = require('fs');
const { spawnSync } = require('child_process');
const path = require('path');
const { run, readInput, root } = require('../lib/hook');

const GIT = /(?:^|[;&|(]\s*)(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*git((?:\s+-C\s+(?:"[^"]+"|'[^']+'|\S+)|\s+-c\s+\S+|\s+--(?:no-pager|git-dir|work-tree)(?:=\S+)?)*)\s+commit\b([^;&|]*)/g;
const unquote = (s) => String(s || '').replace(/^["']|["']$/g, '');

/** 명령에서 커밋한 폴더들 (cd <폴더> · git -C <폴더>, 없으면 cwd) */
function commitDirs(cmd, cwd) {
  const out = [];
  let dir = cwd;
  for (const part of String(cmd).split(/&&|;|\n/)) {
    const cd = part.match(/^\s*cd\s+("[^"]+"|'[^']+'|\S+)/);
    if (cd) dir = path.resolve(dir, unquote(cd[1]).replace(/^~(?=\/|$)/, process.env.HOME || '~'));
    for (const m of part.matchAll(GIT)) {
      if (/\s--dry-run\b|\s--help\b/.test(m[2])) continue;
      const c = m[1].match(/-C\s+("[^"]+"|'[^']+'|\S+)/);
      out.push(c ? path.resolve(dir, unquote(c[1])) : dir);
    }
  }
  return [...new Set(out)];
}

/** 이 훅을 부른 에이전트 이름 (팀원 · 서브에이전트. 메인이면 '') */
function agentName(input) {
  if (input.teammate_name) return String(input.teammate_name);
  if (input.agent_type) return String(input.agent_type);
  try {
    const fd = fs.openSync(input.transcript_path, 'r');
    const buf = Buffer.alloc(32768);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    const m = buf.toString('utf8', 0, n).match(/"agentName":"([^"]+)"/);
    return m ? m[1] : '';
  } catch { return ''; }
}

if (require.main === module) {
  run(() => {
    const input = readInput();
    if (String(input.tool_name || '') !== 'Bash') return;
    const cmd = String((input.tool_input || {}).command || '');
    if (!/\bgit\b[^\n]*\bcommit\b/.test(cmd)) return;
    const ROOT = root();
    const W = require('../lib/workspace');
    const ws = W.load(ROOT);
    if (String((((ws.vars || {}).requests) || {}).linkCommits || 'on') === 'off') return;
    const id = W.devId(ROOT);
    if (!id) return;
    const R = require('../lib/reqlinks');
    const who = agentName(input);
    for (const dir of commitDirs(cmd, input.cwd || ROOT)) {
      if (!fs.existsSync(dir)) continue;
      const repo = R.repoOf(ws, dir);
      if (!repo) continue;
      const r = spawnSync('git', ['-C', dir, 'log', '-1', '--format=%H%x1f%ct%x1f%B'], { encoding: 'utf8', timeout: 10000 });
      if (r.status !== 0) continue;
      const [sha, ct, body] = r.stdout.split('\x1f');
      if (!sha || Date.now() - Number(ct) * 1000 > 120000) continue;
      const req = R.current(ROOT, id, { text: body, agent: who });
      if (req.length) R.addCommit(ROOT, { req, repo: repo.name, sha: sha.trim(), at: Number(ct) * 1000, subject: String(body || '').split('\n')[0], by: who });
    }
  }, { teammateEvents: ['PostToolUse'] });
}

module.exports = { commitDirs, agentName };
