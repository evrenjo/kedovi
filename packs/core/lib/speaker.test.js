// 스피커 음성 보고 (lib/speaker.js · hooks/voice-report.js · bin/voice.js) 시험. 실제로 읽지 않게 KEDOVI_SPEAKER_DRY 로 기록만
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const S = require('./speaker');

const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-speaker-'));
const dry = path.join(ws, 'spoken.jsonl');
const env = { ...process.env, CLAUDE_PROJECT_DIR: ws, KEDOVI_SPEAKER_DRY: dry };
delete env.CLAUDE_CODE_SESSION_ID;
const hook = (o) => spawnSync(process.execPath, [path.join(__dirname, '..', 'hooks', 'voice-report.js'), '--agent=claude'], { cwd: ws, encoding: 'utf8', env, input: JSON.stringify(o) }).stdout;
const voice = (...a) => spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'voice.js'), ...a], { cwd: ws, encoding: 'utf8', env });
const spoken = () => { try { return fs.readFileSync(dry, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
try {
  fs.writeFileSync(path.join(ws, 'workspace.json'), '{"project":{"name":"x"},"repos":[],"packs":["core"]}');

  // 뽑기: 줄머리 [보고] 만 · 코드 블록 안은 무시 · 목록 · 굵게 머리도 · 3줄 상한
  const msg = ['결과 표입니다.', '[보고] 배포가 끝났습니다.', '```', '[보고] 코드 안은 안 읽음', '```', '- [보고] 시험 171개 통과.', '**[보고]** 결정이 하나 남았습니다.', '[보고] 네 번째 줄', '문장 가운데 [보고] 는 아님'].join('\n');
  const r = S.extractReport(msg);
  assert.deepStrictEqual(r.lines, ['배포가 끝났습니다.', '시험 171개 통과.', '결정이 하나 남았습니다.']);
  assert.strictEqual(r.more, true);
  assert.ok(S.extractReport(`[보고] ${'가'.repeat(500)}`).lines[0].length <= S.MAX_CHARS);
  // 읽을 문장: 경로 · 코드 빼고, 넘친 것은 「이하 생략」
  const sp = S.speechFor(msg, 'report');
  assert.ok(/^배포가 끝났습니다\. 시험 171개 통과\. 결정이 하나 남았습니다\. 이하 생략\.$/.test(sp), sp);
  assert.strictEqual(S.speechFor('[보고] 고친 곳은 `src/a.js` 와 packs/core/lib/x.js', 'report'), '고친 곳은 와.');
  // [보고] 가 없으면 report 는 조용, done 은 끝남 보고 앞부분
  assert.strictEqual(S.speechFor('배포했습니다.', 'report'), '');
  assert.ok(S.speechFor('배포했습니다.', 'done').startsWith('배포했습니다'));
  assert.strictEqual(S.speechFor('[보고] 끝.', 'report', { prefix: '주문' }), '주문. 끝.');
  // 결정 질문 한 줄
  assert.strictEqual(S.questionSpeech({ questions: [{ question: '어느 쪽으로 할까요?' }] }), '결정 질문. 어느 쪽으로 할까요?');

  // 훅: 꺼진 세션은 조용 (규칙 · 읽기 없음)
  assert.strictEqual(hook({ session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: '주문 화면 고쳐줘' }).trim(), '');
  assert.strictEqual(hook({ session_id: 's1', hook_event_name: 'Stop', last_assistant_message: '[보고] 끝났습니다.' }).trim(), '');
  assert.strictEqual(spoken().length, 0);
  // 텔레그램 음성 말(「음성 켜줘」)은 잡지 않는다
  assert.strictEqual(hook({ session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: '음성 켜줘' }).trim(), '');
  assert.ok(!S.isOn(ws, 's1'));
  // 「스피커 켜」: 이 세션만 켜고 요청은 막음 (모델로 안 감) + 켜짐 안내를 읽음
  const on = JSON.parse(hook({ session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: '스피커 켜' }));
  assert.strictEqual(on.decision, 'block');
  assert.ok(/음성 보고 켜짐/.test(on.reason));
  assert.ok(S.isOn(ws, 's1') && !S.isOn(ws, 's2'));
  assert.ok(/이 세션 음성 켜짐, 목소리 Yuna/.test(spoken()[0].text));
  // 켠 세션: 요청마다 답변 규칙 · 멈출 때 [보고] 줄을 읽음 · 같은 답은 한 번만
  assert.ok(/줄머리 \[보고\]/.test(hook({ session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: '배포해줘' })));
  hook({ session_id: 's1', hook_event_name: 'Stop', last_assistant_message: '표\n[보고] 배포가 끝났습니다.' });
  hook({ session_id: 's1', hook_event_name: 'Stop', last_assistant_message: '표\n[보고] 배포가 끝났습니다.' });
  assert.strictEqual(spoken().filter((x) => x.text === '배포가 끝났습니다.').length, 1);
  // 다른 세션은 그대로 꺼짐
  hook({ session_id: 's2', hook_event_name: 'Stop', last_assistant_message: '[보고] 다른 세션' });
  assert.ok(!spoken().some((x) => /다른 세션/.test(x.text)));
  // 서브에이전트는 돌지 않음
  hook({ session_id: 's1', agent_id: 'a1', hook_event_name: 'Stop', last_assistant_message: '[보고] 팀원 보고' });
  assert.ok(!spoken().some((x) => /팀원 보고/.test(x.text)));
  // 결정 질문: 기본 범위(report)는 안 읽고, decisions 면 읽음
  hook({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: '어느 쪽으로 할까요?' }] } });
  assert.ok(!spoken().some((x) => /결정 질문/.test(x.text)));
  assert.strictEqual(voice('scope', 'decisions').status, 0);
  hook({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: '어느 쪽으로 할까요?' }] } });
  assert.ok(spoken().some((x) => x.text === '결정 질문. 어느 쪽으로 할까요?'));
  // 설정: 속도 · 앞에 이름 · 잘못된 값
  assert.strictEqual(voice('rate', '220').status, 0);
  assert.strictEqual(voice('prefix', 'on').status, 0);
  assert.notStrictEqual(voice('rate', '9999').status, 0);
  assert.notStrictEqual(voice('scope', 'nope').status, 0);
  const st = S.settingsOf(ws);
  assert.deepStrictEqual([st.scope, st.rate, st.prefix], ['decisions', 220, true]);
  hook({ session_id: 's1', hook_event_name: 'Stop', last_assistant_message: '[보고] 두 번째 일 끝.' });
  const last = spoken()[spoken().length - 1];
  assert.strictEqual(last.text, `${path.basename(ws)}. 두 번째 일 끝.`);
  assert.strictEqual(last.rate, 220);
  // 끝 무음: 기본 700ms (say [[slnc]] · espeak-ng SSML break), 바꾸기 · 끄기 · 재생 상한에 더함
  assert.strictEqual(last.tail, 700);
  assert.deepStrictEqual(S.playArgs('say', { text: '끝 통과', name: 'Yuna', rate: null, tail: 700 }), ['say', ['-v', 'Yuna', '끝 통과 [[slnc 700]]']]);
  assert.deepStrictEqual(S.playArgs('espeak-ng', { text: 'a<b', name: 'x', tail: 500 })[1], ['-v', 'ko', '-m', '<speak>a&lt;b<break time="500ms"/></speak>']);
  assert.deepStrictEqual(S.playArgs('say', { text: '끝', name: 'Yuna', tail: 0 })[1], ['-v', 'Yuna', '끝']);
  assert.strictEqual(S.playLimit('가나', 700), S.playLimit('가나') + 700);
  assert.strictEqual(voice('tail', '1200').status, 0);
  assert.strictEqual(S.settingsOf(ws).tail, 1200);
  assert.notStrictEqual(voice('tail', '9999').status, 0);
  assert.ok(/끝 무음 1200ms/.test(voice().stdout));
  assert.strictEqual(voice('tail', 'off').status, 0);
  assert.strictEqual(S.settingsOf(ws).tail, 0);
  // 「스피커 꺼」 · here on (세션 id 를 줌) · 모두 끄기
  assert.strictEqual(JSON.parse(hook({ session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: '/음성 꺼' })).decision, 'block');
  assert.ok(!S.isOn(ws, 's1'));
  assert.notStrictEqual(voice('here', 'on').status, 0); // 세션을 모름
  assert.strictEqual(voice('here', 'on', '--session', 's3').status, 0);
  assert.ok(S.isOn(ws, 's3'));
  assert.strictEqual(spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'voice.js'), 'here', 'on'], { cwd: ws, encoding: 'utf8', env: { ...env, CLAUDE_CODE_SESSION_ID: 's4' } }).status, 0);
  assert.ok(S.isOn(ws, 's4'));
  assert.ok(/모든 세션 음성 보고 끔 \(2개\)/.test(voice('off', '--all').stdout));
  assert.strictEqual(S.onCount(ws), 0);
  assert.ok(/켜진 세션 0개/.test(voice().stdout));
  console.log('speaker ok');
} finally {
  try { S.offAll(ws); fs.rmSync(S.dirOf(ws), { recursive: true, force: true }); } catch { /* 정리 */ }
  fs.rmSync(ws, { recursive: true, force: true });
}
