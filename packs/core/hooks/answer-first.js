#!/usr/bin/env node
/**
 * 물은 것에 먼저 답하기 — 사용자 요청이 질문이면 답의 첫 줄이 그 질문의 답(예 · 아니오 · 모름 + 이유)이게 한다.
 * - UserPromptSubmit: 요청이 질문이면(물음표 · 「~지 않나 · 맞아 · 돼」 꼴로 끝남) 한 줄 알리고 표시를 남긴다. 질문이 아니면 표시를 지운다
 * - 답의 기준은 글자가 아니라 직전 대화에서 사용자가 확인하려는 것: 단계가 있는 질문은 나눠 답하고(「○○ 까지는 끝났고 남은 건 △△」), 해석이 정반대로 갈리면 되묻는다 (둘 다 첫 줄 답으로 인정)
 * - Stop: 수준이 block 이고 표시가 있는데 마지막 답변 글(도구를 쓴 차례면 마지막 보고)의 첫 문장에 판단(네 · 아니요 · 됩니다 · 없습니다 · 모릅니다 등)이 없으면 한 번 막는다.
 *   Stop 은 답이 화면에 나간 뒤에 돈다. 막힌 에이전트가 답 전체를 다시 쓰면 같은 답이 두 번 보이므로, 질문의 답 한 줄만 덧붙이게 한다
 * - 수준 agents.enforce.answerFirst: block(기본) = 알림 + 멈출 때 한 번 막기 · warn = 알림만 · off
 * 팀원 · 서브에이전트는 보지 않는다. 항상 exit 0
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { readInput, context, block, run, root, safeId, isTeammate, dropStamp } = require('../lib/hook');
const { stateDir } = require('../lib/workspace');

// 끝 말투로 본 질문: 물음표, 또는 「~지 않나 · 맞아 · 돼 · 될까 · 없지 · 인가」 처럼 묻는 어미
const ASK_END = /(?:[?？]|(?:지\s*않나|잖아|않아|맞아|맞나|맞지|맞죠|돼|되나|될까|되지|되죠|되나요|돼요|없지|없나|있지|있나|아닌가|아냐|아니야|인가|일까|건가|는지|나요|까요|ㄹ까|을까|를까))\s*[.~!]*$/;
function looksLikeQuestion(prompt) {
  const text = String(prompt || '').replace(/<pasted_content[\s\S]*?<\/pasted_content[^>]*>/g, '').trim();
  if (!text || text.startsWith('/')) return false;
  const last = text.split('\n').map((l) => l.trim()).filter(Boolean).pop() || '';
  return ASK_END.test(last);
}

// 답변 첫 문장의 판단: 예 · 아니오 · 맞다 · 된다 · 있다/없다 · 모른다 · 가능/불가
// 이어 말하는 꼴(없지만 · 됩니다만 · 없어서)과 설명으로 맺는 꼴(~것입니다 · ~때문입니다 · ~가 좋습니다)도 답으로 본다. 너무 좁으면 답한 글도 막혀 같은 답이 두 번 나간다
const JUDGE = /(^|[\s(「"'*])(네|예|아니(요|오|ㅂ니다|에요|다)|아닙니다|맞(습니다|아요|다|아)|틀(립니다|렸습니다|려요)|됩니다|돼요|됐습니다|됐어요|끝났습니다|끝났어요|끝났고|됐고|남은\s*건|남았습니다|안\s*됩니다|안\s*돼요|없습니다|없어요|있습니다|있어요|모릅니다|모르겠습니다|확인하지\s*못했습니다|가능합니다|불가능|문제(가\s*)?없|문제(가\s*)?있|(없|있|되|됐|맞|아니|같|다르|좋)지만|(됩|있습|없습|맞습|합)니다만|없고|없어서|있어서|(것|거|때문)입니다|거예요|겁니다|좋습니다|좋아요|필요합니다|필요\s*없습니다|yes|no)(?=$|[\s.,:!)」"'*])/i;
// 해석이 갈려 되묻는 첫 줄: 「○○ 기준이면 … 어느 쪽인가요?」
const ASK_BACK = /기준(이면|으로는|으론).*(어느\s*쪽|무엇|어떤)[^\n]*[?？]/;
function answersFirst(message) {
  const first = dropStamp(message).trim().split(/\n\s*\n/)[0] || '';
  const sentence = first.split(/(?<=[.!?。])\s|\n/)[0] || first;
  return JUDGE.test(sentence.replace(/\*\*/g, '')) || ASK_BACK.test(first.split('\n')[0]);
}

if (require.main === module) run(() => {
  const input = readInput();
  const id = safeId(input.session_id);
  if (!id || isTeammate(input)) return;
  const ROOT = root();
  const mark = path.join(stateDir(ROOT), `${id}.question`);
  const ev = String(input.hook_event_name || '');
  let level = 'warn';
  try { const kit = require(path.join(ROOT, 'bin', 'kit.js')); level = (kit.resolveModels(ROOT, kit.loadWorkspace(ROOT)).enforce || {}).answerFirst || level; } catch { /* 옛 워크스페이스 */ }
  if (level === 'off') return;
  if (ev === 'UserPromptSubmit') {
    if (!looksLikeQuestion(input.prompt)) { try { fs.unlinkSync(mark); } catch { /* 없음 */ } return; }
    fs.writeFileSync(mark, '1');
    context('질문으로 끝난 요청입니다: 답의 첫 줄은 이 질문의 답(예 · 아니오 · 모름 + 이유 한 줄)으로 쓰고, 작업 보고는 그 뒤에 둡니다. 질문을 글자 그대로 읽지 말고 직전 대화에서 사용자가 무엇을 확인하려는지(사용자가 이미 아는 것 · 전제)를 기준으로 답합니다. 단계가 있는 질문(「다 된 거?」)은 「네, ○○ 까지는 끝났고 남은 건 △△ 입니다」 처럼 나눠 답하고, 해석에 따라 답이 정반대인데 나눌 수도 없으면 어느 기준인지 짧게 되묻습니다. 도구를 쓰고 끝내면 마지막 보고 첫 줄에 그 답을 다시 씁니다 (사용자 화면에는 마지막 글만 눈에 들어온다).');
    return;
  }
  if (ev !== 'Stop' || input.stop_hook_active || level !== 'block' || !fs.existsSync(mark)) return;
  try { fs.unlinkSync(mark); } catch { /* 없음 */ } // 한 번만 막는다
  if (!input.last_assistant_message || answersFirst(input.last_assistant_message)) return;
  block('사용자가 질문했는데 마지막 답변 글의 첫 문장에 그 답(예 · 아니오 · 모름 + 이유)이 없습니다. 앞 답은 이미 화면에 나갔으니 다시 쓰지 않습니다. 질문의 답 한 줄(예 · 아니오 · 모름 + 이유)만 씁니다. 앞 답 첫 문장이 사실 답이었다면 그 문장을 한 줄로 줄여 씁니다. 수준 바꾸기: kedovi team-mode enforce answer off|warn|block', { redo: true });
});

module.exports = { looksLikeQuestion, answersFirst };
