#!/usr/bin/env node
// 스피커 음성 보고 (Claude Code): 세션마다 켜고 끄며, 켠 세션의 답변 중 「[보고]」 줄을 이 PC 스피커로 읽는다. 모델 호출 없음. 항상 exit 0
/*
 * UserPromptSubmit: 「스피커 켜」 · 「음성 보고 꺼」 · 「/음성 켜」 (on · off 도. 그냥 「음성 켜줘」 는 텔레그램 음성) → 이 세션 상태만 바꾸고 요청은 모델로 보내지 않는다 (block + 안내 한 줄).
 *   켠 세션의 다른 요청에는 답변 규칙(줄머리 [보고] 1~3줄)을 넣는다. 꺼진 세션은 파일 확인만 하고 끝난다
 * Stop: 켠 세션이면 마지막 답변의 [보고] 줄을 읽는다 (범위 done · all 이면 [보고] 가 없을 때 끝남 보고 앞부분). 같은 답은 한 번만
 * PreToolUse(AskUserQuestion): 범위 decisions · all 이면 첫 질문 한 줄을 읽는다
 * 서브에이전트 · 팀원에서는 돌지 않는다. 설정 · 모두 끄기: kedovi voice (lib/speaker.js)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readInput, run, root, context, safeId } = require('../lib/hook');
const S = require('../lib/speaker');

// 「스피커 켜」 · 「음성 보고 꺼」 · 「/음성 켜」. 그냥 「음성 켜줘」 는 텔레그램 음성 알림(kedovi notify my voice)이라 잡지 않는다
const TOGGLE = /^\s*(?:\/(?:음성|voice)|스피커|음성\s*보고|voice\s*report)\s*(켜|켜줘|켜 ?주세요|꺼|꺼줘|꺼 ?주세요|끄기|켜기|on|off)\s*[.!]?\s*$/i;

function prefixOf(ROOT, s) { return s.prefix ? path.basename(ROOT) : ''; }

if (require.main === module) {
  run(() => {
    const input = readInput();
    if (input.agent_id) return;
    const ev = String(input.hook_event_name || '');
    const sid = safeId(input.session_id);
    if (!sid) return;
    const ROOT = root();

    if (ev === 'UserPromptSubmit') {
      const m = String(input.prompt || '').match(TOGGLE);
      if (m) {
        const on = /^(켜|켜줘|켜 ?주세요|켜기|on)$/i.test(m[1]);
        S.setOn(ROOT, sid, on);
        const s = S.settingsOf(ROOT);
        if (on) S.speakNow(`이 세션 음성 켜짐, 목소리 ${s.name}`, { name: s.name, rate: s.rate, root: ROOT });
        process.stdout.write(JSON.stringify({ decision: 'block', reason: on
          ? `🔊 이 세션 음성 보고 켜짐 (목소리 ${s.name} · ${S.SCOPE_LABEL[s.scope]}). 답변의 [보고] 줄을 스피커로 읽습니다. 끄기: 「스피커 꺼」 · 설정: kedovi voice`
          : '🔇 이 세션 음성 보고 꺼짐' }));
        return;
      }
      if (S.isOn(ROOT, sid)) context(S.RULE);
      return;
    }

    if (!S.isOn(ROOT, sid)) return;
    const s = S.settingsOf(ROOT);
    const prefix = prefixOf(ROOT, s);

    if (ev === 'PreToolUse') {
      if (!['decisions', 'all'].includes(s.scope)) return;
      const text = S.questionSpeech(input.tool_input, { prefix });
      if (text) S.speakNow(text, { name: s.name, rate: s.rate, root: ROOT });
      return;
    }

    if (ev === 'Stop') {
      const msg = String(input.last_assistant_message || '');
      const text = S.speechFor(msg, s.scope, { prefix });
      if (!text) return;
      // 같은 답을 두 번 읽지 않는다 (Stop 이 되돌려져 다시 멈출 때)
      const mark = path.join(S.dirOf(ROOT), `.last-${sid}`);
      const h = crypto.createHash('sha1').update(text).digest('hex');
      try { if (fs.readFileSync(mark, 'utf8') === h) return; } catch { /* 처음 */ }
      try { fs.writeFileSync(mark, h); } catch { /* 기록 실패 */ }
      S.speakNow(text, { name: s.name, rate: s.rate, root: ROOT });
    }
  });
}

module.exports = { TOGGLE };
