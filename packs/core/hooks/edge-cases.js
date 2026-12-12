#!/usr/bin/env node
// 어긋나는 경우 표 완료 점검 (Claude Code) — 완료 보고를 하는데 표에 시험 이름이 빈 행이 있으면 한 번 되돌린다
/*
 * 까닭: 착수 전에 적은 「취소 · 일부 실패 · 중복 실행 …」 경우가 시험 없이 완료로 넘어가면 배포 뒤에 발견된다.
 * Stop: 이번 요청(과 바로 앞 요청)의 답변에서 가장 최근 「어긋나는 경우:」 표를 찾는다. 마지막 답변이 완료 보고(완료 · 끝났 · 마쳤 · 반영했 · 구현했 · 고쳤)이고
 *       그 표에 시험 이름이 빈 행이 있으면 한 번 되돌린다. 마지막 답변이 착수 전 확인(계획을 보이는 글)이면 보지 않는다.
 * 통과: 표가 없음 · 「해당 없음」 · 모든 행에 시험 이름 · 완료 보고가 아님 · 이미 한 번 되돌림(stop_hook_active)
 * 수준 agents.enforce.edgeCases: warn(기본) = 요청마다 한 번 되돌림 · block = 멈출 때마다 한 번 되돌림 · off
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { readInput, block, run, root, safeId } = require('../lib/hook');
const { stateDir } = require('../lib/workspace');
const EC = require('../lib/edgecases');

const DONE = /완료(?:했|됐|되었|입니다|\s*보고)|끝났습니다|마쳤습니다|반영했습니다|구현했습니다|고쳤습니다|수정했습니다/;
const PLAN = /착수 전 확인\s*:/;

/** 이번 요청과 바로 앞 요청의 답변 가운데 표가 든 가장 최근 글 */
function latestTable(transcript) {
  let rows;
  try { rows = fs.readFileSync(transcript, 'utf8').split('\n'); } catch { return ''; }
  let prompts = 0;
  for (let i = rows.length - 1; i >= 0 && prompts < 2; i -= 1) {
    let d;
    try { d = JSON.parse(rows[i]); } catch { continue; }
    const c = (d.message || {}).content;
    if (d.type === 'user') {
      if (!d.isMeta && !d.isCompactSummary && (typeof c === 'string' || (Array.isArray(c) && c.some((x) => x.type === 'text') && !c.some((x) => x.type === 'tool_result')))) prompts += 1;
    } else if (d.type === 'assistant' && Array.isArray(c)) {
      const t = c.find((x) => x.type === 'text' && EC.HEADER.test(x.text || ''));
      if (t) return t.text;
    }
  }
  return '';
}

if (require.main === module) run(() => {
  const input = readInput();
  const id = safeId(input.session_id);
  if (!id) return;
  const ROOT = root();
  const mark = path.join(stateDir(ROOT), `${id}.edgedone`);
  const ev = String(input.hook_event_name || '');
  if (ev === 'UserPromptSubmit') { try { fs.unlinkSync(mark); } catch { /* 없음 */ } return; }
  if (ev !== 'Stop' || input.stop_hook_active) return;
  let level = 'warn';
  try { const kit = require(path.join(ROOT, 'bin', 'kit.js')); level = (kit.resolveModels(ROOT, kit.loadWorkspace(ROOT)).enforce || {}).edgeCases || level; } catch { /* 옛 워크스페이스 */ }
  if (level === 'off' || (level === 'warn' && fs.existsSync(mark))) return;
  const last = String(input.last_assistant_message || '');
  if (!DONE.test(last) || PLAN.test(last)) return;
  const text = EC.HEADER.test(last) ? last : latestTable(input.transcript_path);
  if (!text || EC.NA.test(text)) return;
  const open = EC.untested(text);
  if (!open.length) return;
  fs.writeFileSync(mark, '1');
  block(`「어긋나는 경우:」 표에 시험 이름이 빈 행이 ${open.length}개 있습니다: ${open.slice(0, 5).join(' · ')}${open.length > 5 ? ' 외' : ''}. 시험이 없는 행이 있으면 완료가 아닙니다. 각 행의 시험을 쓰고 돌린 뒤 표를 시험 이름 · 판정과 함께 다시 보이거나, 이번에 하지 않는 행은 「미완」 으로 밝히고 완료라고 쓰지 않습니다. 수준 바꾸기: kedovi team-mode enforce edge off|warn|block`, { redo: true });
});

module.exports = { DONE, latestTable };
