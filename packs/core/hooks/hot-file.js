#!/usr/bin/env node
// 자주 고치는 파일 알림 — 최근 2주에 fix 커밋이 5건 이상인 파일을 고치려 하면 착수 전에 알린다 (막지 않는다)
/*
 * 까닭: 같은 파일을 수정으로 여러 번 고치고 있으면 땜질이 쌓인 것이다. 또 고치기 전에 구조부터 볼지 판단을 적게 한다.
 * PreToolUse(Edit|Write|MultiEdit): 코드 repo 안 파일이고, git log 의 최근 vars.hotfile.days(기본 14)일 fix 커밋이 vars.hotfile.fixes(기본 5)건 이상이면 알린다.
 * 세션에서 파일마다 한 번. 팀원 · 서브에이전트 안에서도 돈다 (실제로 고치는 쪽이 봐야 한다).
 * 수준 agents.enforce.hotFile (warn 기본 · off)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { readInput, note, run, root, safeId } = require('../lib/hook');
const { stateDir, load } = require('../lib/workspace');

const real = (p) => { try { return fs.realpathSync(p); } catch { try { return path.join(fs.realpathSync(path.dirname(p)), path.basename(p)); } catch { return p; } } };

if (require.main === module) run(() => {
  const input = readInput();
  const id = safeId(input.session_id);
  if (!id || String(input.hook_event_name || '') !== 'PreToolUse') return;
  const ti = input.tool_input || {};
  const file = ti.file_path;
  if (!file) return;
  const ROOT = root();
  let level = 'warn';
  try { const kit = require(path.join(ROOT, 'bin', 'kit.js')); level = (kit.resolveModels(ROOT, kit.loadWorkspace(ROOT)).enforce || {}).hotFile || level; } catch { /* 옛 워크스페이스 */ }
  if (level === 'off') return;
  let ws;
  try { ws = load(ROOT); } catch { return; }
  const abs = real(path.resolve(input.cwd || ROOT, file));
  const repo = ws.repos.filter((r) => r.kind === 'code').find((r) => [r.dir, real(r.dir)].some((d) => abs.startsWith(d + path.sep)));
  if (!repo || !fs.existsSync(abs)) return; // 새 파일은 이력이 없다
  const mark = path.join(stateDir(ROOT), `${id}.hotfile`);
  let seen = [];
  try { seen = fs.readFileSync(mark, 'utf8').split('\n').filter(Boolean); } catch { /* 처음 */ }
  if (seen.includes(abs)) return;
  const v = (ws.vars || {}).hotfile || {};
  const days = Number(v.days) > 0 ? Number(v.days) : 14;
  const min = Number(v.fixes) > 0 ? Number(v.fixes) : 5;
  const F = require('../lib/fixtrace');
  const rel = path.relative(real(repo.dir), abs).split(path.sep).join('/');
  const n = F.fixCount(real(repo.dir), rel, days);
  if (n < min) return;
  fs.writeFileSync(mark, [...seen, abs].join('\n'));
  note(`자주 고치는 파일입니다: ${repo.name}/${rel} 은 최근 ${days}일 동안 수정(fix) 커밋이 ${n}건입니다. 또 한 곳을 고치기 전에 앞선 수정들이 같은 원인인지 보고(git log --since=${days}.days --oneline -- ${rel}), 구조부터 고칠지 이번에도 한 곳만 고칠지 판단과 이유를 착수 전 확인의 「공유 상태 · 구조 결정」 칸에 적습니다. 끄기: kedovi team-mode enforce hot off`);
}, { teammateEvents: ['PreToolUse'] });
