#!/usr/bin/env node
/**
 * 채팅 답 읽기 쉬움 알림 — 답에 주체가 모호한 말(「ai가 · 서버가」)이 있거나 상태 줄이 에이전트 이름뿐이면 알린다.
 * - Stop: 마지막 답변 글을 보고 걸린 것을 적어 둔다 (막지 않는다. 답은 이미 화면에 나갔다)
 * - UserPromptSubmit: 적어 둔 것이 있으면 한 줄로 알리고 지운다. 같은 말은 세션에 한 번만
 * - 모호한 말: 그 말로 불릴 수 있는 repo 가 여럿일 때만 (lib/clarity.js). 팀이 더할 말은 vars.writing.vagueActors
 * - 수준 agents.enforce.chatClarity: warn(기본) · off
 * 팀원 · 서브에이전트는 보지 않는다. 항상 exit 0
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { readInput, context, run, root, safeId, isTeammate, dropStamp } = require('../lib/hook');
const { stateDir, load } = require('../lib/workspace');
const C = require('../lib/clarity');

if (require.main === module) run(() => {
  const input = readInput();
  const id = safeId(input.session_id);
  if (!id || isTeammate(input)) return;
  const ROOT = root();
  let level = 'warn';
  try { const kit = require(path.join(ROOT, 'bin', 'kit.js')); level = (kit.resolveModels(ROOT, kit.loadWorkspace(ROOT)).enforce || {}).chatClarity || level; } catch { /* 옛 워크스페이스 */ }
  if (level === 'off') return;
  const file = path.join(stateDir(ROOT), `${id}.clarity`);
  let st = { seen: [], pending: '' };
  try { st = { ...st, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* 처음 */ }
  const ev = String(input.hook_event_name || '');
  if (ev === 'UserPromptSubmit') {
    if (!st.pending) return;
    context(st.pending);
    fs.writeFileSync(file, JSON.stringify({ seen: st.seen, pending: '' }));
    return;
  }
  if (ev !== 'Stop' || !input.last_assistant_message) return;
  let ws;
  try { ws = load(ROOT); } catch { return; }
  const text = (typeof dropStamp === 'function' ? dropStamp : (x) => x)(String(input.last_assistant_message));
  const words = C.vagueWords(ws.repos.filter((r) => r.kind === 'code').map((r) => r.name), ((ws.vars || {}).writing || {}).vagueActors);
  const actors = C.vagueActors(text, words).filter((a) => !st.seen.includes(`a:${a.word}`));
  let names = [];
  try { names = require('../lib/teamidle').waiting(input); names = [...names.working, ...names.idle]; } catch { names = []; }
  const status = st.seen.includes('status') ? '' : C.agentOnlyStatus(text, names);
  const pending = C.notice({ actors, status });
  if (!pending) return;
  fs.writeFileSync(file, JSON.stringify({ seen: [...st.seen, ...actors.map((a) => `a:${a.word}`), ...(status ? ['status'] : [])], pending }));
});
