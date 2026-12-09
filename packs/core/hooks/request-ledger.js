#!/usr/bin/env node
// 요청 장부 (Claude Code): 사용자 요청마다 번호를 붙여 기록하고, 열린 요청이 있으면 답변 끝에 표를 붙였는지 멈출 때 본다. 항상 exit 0
/*
 * 까닭: 진행판(kedovi team board)은 리더 단위만 보여서, 대화가 오가면 사용자가 말한 일이 반영됐는지 · 끝났는지 안 보인다.
 * 장부 = .agents/requests/<id>.md (lib/requests.js). 상태 갱신 = kedovi requests set <번호> --status … --agent … --progress … --result …
 * UserPromptSubmit (메인): 업무로 보이는 말을 후보로 적고 번호를 알린다. 에이전트가 그 차례 안에 맥락으로 정한다 (접수 · merge · 답함, 애매하면 「#n 등록할까요?」 → 응이면 접수).
 *   맞장구(응 · 고마워) · 백그라운드 알림 · 다른 세션 · 에이전트 메시지 · 붙여 넣은 요청 표는 적지 않고, 질문은 물음으로(답하면 Stop 이 닫음), 짧은 승인(진행해 · 배포해줘) · 「하던 거 계속」 은 열린 직전 요청에 붙인다,
 *   조작 말(일단 중단 · 그만 · 잠깐)은 직전 업무에 메모로, 열린 요청과 같은 말 · 30초 안에 같은 말은 새로 적지 않는다.
 *   안내 문장은 세션 첫 요청과 30분마다, 그 사이는 번호만 한 줄
 * Stop (메인): 이번 요청 중 끼어 든 메시지(hooks/mid-turn-messages.js 와 같은 방식)도 적는다. 이번 차례 후보를 정하지도 묻지도(답에 #번호) 않았으면 한 번 되돌린다.
 *   표 검사는 이번 차례에 업무가 생겼을 때만 (후보를 업무로 정함 · 이어 붙인 승인 · 같은 말 · 응으로 올림).
 *   열린 요청(완료 · 취소 아님)이 있는데 마지막 답변에 요청 표(코드 블록 고정폭 머리 「번호 상태 맡은 요청 결과」 + ─ 줄, 또는 마크다운 머리 「| 번호 | 요청 | … 상태 … |」)가 없으면 한 번 되돌려 붙이게 한다 (stop_hook_active 면 통과)
 * 기록 방식 agents.requestsMode (kedovi requests mode): auto = 위처럼 저절로 · explicit = 「요청작업으로 남겨줘」 · 「토픽으로 관리해」 라고 할 때만 적게 하고(적었는지 Stop 이 한 번 본다), 이미 적은 업무에 붙는 짧은 승인만 이어 붙임
 *   · 안 정함 = explicit 처럼 조용히 두고, 업무로 보이는 첫 말에서 세션마다 한 번 「요청 작업으로 남겨 추적할까요?」 를 묻게 한다
 *   이번 차례에 업무로 정한 요청(접수 · 응으로 올림 · merge 로 붙인 업무)에 정리한 제목(set --title)이 없으면 「#n 제목 정리 안 됨」 으로 한 번 되돌린다 (agents.enforce.requestTitle: block 기본 · off)
 * 수준 agents.enforce.requestLedger: block(기본, 기록 + 표 검사) · warn(기록만) · off(아무것도 안 함). 팀원 · 서브에이전트에서는 돌지 않는다
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { readInput, run, root, context, block, safeId } = require('../lib/hook');
const { stateDir, devId } = require('../lib/workspace');
const L = require('../lib/requests');

function level(ROOT, key = 'requestLedger') {
  try { const kit = require(path.join(ROOT, 'bin', 'kit.js')); return (kit.resolveModels(ROOT, kit.loadWorkspace(ROOT)).enforce || {})[key] || 'block'; } catch { return 'block'; }
}
// 제목 꼴: 채팅 원문 대신 표에 보일 작업 항목
const TITLE_FORM = '「대상: 할 일」, 할 일이 여럿이면 ① ② ③, 사용자가 정한 조건 · 결정은 괄호로 한 번, 구어체 · 감탄 · 되묻는 말은 빼고 한 항목 40자 안팎';
const TITLE_ARG = '--title "<대상: 할 일 ① ②>"';

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const save = (f, v) => { try { fs.writeFileSync(f, JSON.stringify(v)); } catch { /* 기록 실패 */ } };

if (require.main === module) {
  run(() => {
    const input = readInput();
    const ev = String(input.hook_event_name || '');
    if (input.agent_id) return;
    const ROOT = root();
    const lv = level(ROOT);
    if (lv === 'off') return;
    const id = devId(ROOT);
    if (!id) return;
    const sid = safeId(input.session_id);

    const mode = L.modeOf(ROOT);
    if (ev === 'UserPromptSubmit' && mode !== 'auto') {
      // 말할 때만 (explicit) · 안 정함: 업무로 보이는 말을 저절로 적지 않는다
      const tf = sid ? path.join(stateDir(ROOT), `${sid}.reqturn.json`) : null;
      const k = L.kindOf(input.prompt, input);
      if (['skip', 'system', 'paste'].includes(k)) return;
      const said = String(input.prompt || '').replace(/<pasted_content[\s\S]*?<\/pasted_content[^>]*>/g, '');
      if (L.EXPLICIT_RE.test(said)) {
        if (tf) save(tf, { kind: 'explicit', nos: [], count: L.read(ROOT, id).length, at: Date.now() });
        return context(`📋 요청 장부에 적어 달라는 말입니다: kedovi requests add "<대상: 할 일 ① ②>" 로 적는다 (이 말 자체가 아니라 대화에서 가리키는 일을 제목으로: ${TITLE_FORM}). 답에 번호(#n)를 알린다.${L.TOPIC_RE.test(said) ? ` 「토픽」 이라 했으니 그 일의 작업 기록(handoffs/${id}/topics/<작업>.md, kedovi handoff topic 이 이름 후보를 준다)도 만들어 결정 · 상태를 이어 쓴다.` : ''} ${howTo(ROOT, '<번호>')}`);
      }
      // 이미 적은 업무는 계속 추적한다: 짧은 승인 · 「하던 거 계속」 은 열린 직전 업무에
      if (k === 'go' && L.read(ROOT, id).some((x) => L.isOpen(x) && L.isWork(x))) {
        const r = L.record(ROOT, id, input.prompt, {}, input);
        if (tf) save(tf, { kind: r.kind, nos: [], at: Date.now() });
        return r.row && r.kind === 'go' ? context(`📋 직전 요청 #${r.row.no} 에 이어 붙임 (kedovi requests)`) : undefined;
      }
      if (tf) save(tf, { kind: 'none', nos: [], at: Date.now() });
      if (mode === null && k === 'new' && sid) {
        const asked = path.join(stateDir(ROOT), `${sid}.reqmode.asked`);
        if (fs.existsSync(asked)) return;
        save(asked, 1);
        return context('📋 요청 기록 방식을 아직 정하지 않았습니다 (이 세션에서 한 번만 묻는다). 이번 답 끝에 선택지 질문으로 묻는다: 「요청을 요청 작업으로 남겨 진행 · 결과를 추적할까요?」 · 예(자동) → kedovi requests mode auto 를 실행하고 이번 요청이 업무면 kedovi requests add "<대상: 할 일 ① ②>" · 아니요(말할 때만) → kedovi requests mode explicit (사용자가 「요청작업으로 남겨줘」 · 「토픽으로 관리해」 라고 할 때만 적는다). 답이 없으면 이번 세션은 적지 않는다');
      }
      return;
    }
    if (ev === 'UserPromptSubmit') {
      const r = L.record(ROOT, id, input.prompt, {}, input);
      if (r.kind === 'dup') return; // 같은 말이 30초 안에 다시 옴: 앞 차례 기록 그대로
      // 이번 차례의 요청 종류 · 후보 번호: Stop 이 후보 판정 · 표를 요구할지 본다
      if (sid) { const tf = path.join(stateDir(ROOT), `${sid}.reqturn.json`); save(tf, { kind: r.kind, nos: ['new', 'promote'].includes(r.kind) && r.row ? [r.row.no] : [], at: Date.now() }); }
      if (!r.row) return;
      if (r.kind === 'ctl') return context(`📋 조작 말: 새 업무로 적지 않고 직전 요청 #${r.row.no} 에 메모로 붙임 (상태는 사용자 말대로 kedovi requests set ${r.row.no} --status 보류 등)`);
      if (r.kind === 'ask') return context(`📋 물음 #${r.row.no} (업무 표에 올리지 않음. 답하면 닫힘. 이 물음이 고칠 일로 이어지면 다음 요청이 업무로 올린다)`);
      if (r.kind === 'again') return context(`📋 열린 요청 #${r.row.no} 과 같은 말: 새로 적지 않음 (그 요청을 이어서)`);
      if (r.kind === 'promote') return context(`📋 후보 #${r.row.no} 을 업무로 등록 (접수). 제목을 정리한다: kedovi requests set ${r.row.no} ${TITLE_ARG} (${TITLE_FORM}). 맡기면 kedovi requests set ${r.row.no} --agent <맡은 에이전트> --status 진행`);
      const st = sid ? path.join(stateDir(ROOT), `${sid}.requests.json`) : null;
      const seen = st ? readJson(st, {}) : {};
      const brief = st && seen.at && Date.now() - seen.at < 30 * 60000;
      if (st && !brief) save(st, { at: Date.now() });
      if (r.kind === 'go') return context(brief ? `📋 직전 요청 #${r.row.no} 에 이어 붙임 (kedovi requests)` : `📋 직전 요청 #${r.row.no} 에 이어 붙임 (장부 handoffs/${id}/topics/${L.NAME}.md). ${howTo(ROOT, r.row.no)}`);
      const n = r.row.no;
      const open = L.read(ROOT, id).filter((x) => L.isOpen(x) && L.isWork(x)).slice(-8).map((x) => `#${x.no} ${L.label(x).slice(0, 30)}`).join(' · ');
      const decide = `새 업무 → kedovi requests set ${n} --status 접수 ${TITLE_ARG} · 열린 업무를 잇거나 다시 말한 것 → kedovi requests merge ${n} <업무 번호> --title "<고친 제목>" (merge 도 --title 로 제목을 고친다: 할 일 번호를 더하거나 조건을 고침) · 업무 아님(질문 · 상태 확인 · 하던 일 계속) → kedovi requests set ${n} --status 답함`;
      if (brief) return context(`📋 후보 #${n}: 이번 차례 안에 맥락으로 정한다 (${decide})${open ? `. 열린 업무: ${open}` : ''}`);
      return context(`📋 후보 #${n} 로 기록 (장부 handoffs/${id}/topics/${L.NAME}.md). 업무인지 낱말로는 못 가르니 이번 차례 안에 대화 맥락으로 정한다: ${decide}. 애매하면 묻지 말고 넘기지도 말고 답 끝에 「#${n} 새 작업으로 등록할까요?」 한 줄만 묻는다 (사용자가 응 · ㅇㅋ 면 접수로 올라감). 제목은 채팅 원문 대신 표에 보일 작업 항목이다: ${TITLE_FORM} (원문은 장부의 원문 칸에 남는다)${open ? `. 열린 업무: ${open}` : ''}. ${howTo(ROOT, n)}`);
    }

    if (ev !== 'Stop') return;
    const turnFile = sid ? path.join(stateDir(ROOT), `${sid}.reqturn.json`) : null;
    const turn = turnFile ? readJson(turnFile, {}) : {};
    const nos = [...(turn.nos || [])];
    // 끼어 든 메시지도 적는다 (이미 적은 것은 delivery id 로 건너뜀)
    let midGo = false;
    if (input.transcript_path && sid && mode === 'auto') {
      let mids = [];
      try { mids = require('./mid-turn-messages').midTurn(input.transcript_path); } catch { /* 옛 훅 */ }
      const f = path.join(stateDir(ROOT), `${sid}.reqmid.json`);
      const done = readJson(f, []);
      const fresh = mids.filter((m) => !done.includes(m.id));
      for (const m of fresh) { const k = L.record(ROOT, id, m.text); if (k.kind === 'new' && k.row) nos.push(k.row.no); if (['go', 'again', 'promote'].includes(k.kind)) midGo = true; }
      if (fresh.length) save(f, [...done, ...fresh.map((m) => m.id)].slice(-200));
      if (turnFile && nos.length !== (turn.nos || []).length) save(turnFile, { ...turn, nos });
    }
    L.closeAsks(ROOT, id); // 답한 물음은 닫는다
    if (lv !== 'block' || input.stop_hook_active) return;
    const rows = L.read(ROOT, id);
    const msg = String(input.last_assistant_message || '');
    // 이번 차례 후보를 정하지도 묻지도(답에 #번호) 않았으면 한 번 되돌린다
    // 적어 달라고 했는데 장부에 새 줄이 없으면 한 번 되돌린다
    if (turn.kind === 'explicit' && rows.length <= Number(turn.count || 0)) return block(`사용자가 요청 장부에 적어 달라고 했는데 새 줄이 없습니다. kedovi requests add "<대상: 할 일 ① ②>" 로 적고 번호를 알린다. 끄기: kedovi team-mode enforce req off`);
    const pending = rows.filter((r) => nos.includes(r.no) && L.isCand(r) && !new RegExp(`#${r.no}(?!\\d)`).test(msg));
    // 표는 이번 차례에 업무가 생겼을 때만 (후보를 업무로 정함 · 이어 붙인 승인 · 같은 말 · 응으로 올림). 질문 · 알림 차례에 매번 붙이면 답이 되풀이된다
    const work = midGo || ['go', 'again', 'promote', 'explicit'].includes(turn.kind) || rows.some((r) => nos.includes(r.no) && L.isOpen(r) && L.isWork(r));
    const t = L.table(rows, 12, L.formatOf(ROOT));
    const needTable = work && t && !L.TABLE_RE.test(msg) && !L.LINK_RE.test(msg); // 표가 길면 표 대신 「요청작업: <kedovi requests link 주소>」 한 줄도 된다
    // 이번 차례에 업무로 정한 요청(접수 · 응으로 올림)과 merge 로 붙인 업무에 정리한 제목이 없으면 한 번 되돌린다
    const targets = rows.filter((r) => nos.includes(r.no) && r.status === '합침').map((r) => Number((/#(\d+)/.exec(r.result) || [])[1]));
    const untitled = level(ROOT, 'requestTitle') === 'off' ? [] : rows.filter((r) => (nos.includes(r.no) || targets.includes(r.no)) && L.isOpen(r) && L.isWork(r) && !r.title);
    if (!pending.length && !needTable && !untitled.length) return;
    const parts = [];
    if (untitled.length) parts.push(`${untitled.map((r) => `#${r.no} 제목 정리 안 됨 「${r.text.slice(0, 30)}」`).join(' · ')}. 채팅 원문 대신 작업 항목으로 적는다: kedovi requests set <번호> ${TITLE_ARG} (${TITLE_FORM}. 원문은 장부에 남는다). 제목 검사만 끄기: kedovi team-mode enforce title off`);
    if (pending.length) parts.push(`후보 ${pending.map((r) => `#${r.no} 「${r.text.slice(0, 40)}」`).join(' · ')} 를 정하지 않았습니다. 대화 맥락으로 정한다: 새 업무 → kedovi requests set <번호> --status 접수 ${TITLE_ARG} · 열린 업무를 잇는 말 → kedovi requests merge <번호> <업무 번호> --title "<고친 제목>" · 업무 아님 → --status 답함. 애매하면 답 끝에 「#<번호> 새 작업으로 등록할까요?」 한 줄`);
    if (needTable) parts.push(`열린 요청 ${rows.filter((r) => L.isOpen(r) && L.isWork(r)).length}건이 있는데 답변 끝에 요청 표가 없습니다. 끝난 것 · 맡긴 것은 먼저 상태를 고치고(kedovi requests set <번호> --status 완료|진행|보류|취소 --agent … --result "…"), 답변 끝에 아래 표(kedovi requests table)를 붙여 끝낸다 (표가 길어 답이 길어지면 표 대신 「요청작업: <kedovi requests link 가 준 주소>」 한 줄. 빈 보고를 만들어 표만 넣지 않는다)`);
    block(`${parts.join('\n')}. 끄기: kedovi team-mode enforce req off${needTable ? `\n\n${t}` : ''}`);
  });
}

/** 상태 고치는 법 한 줄 */
function howTo(ROOT, no) {
  return `맡기면 kedovi requests set ${no} --agent <맡은 에이전트> --status 진행 (작업 리더에 맡기면 지시서에 「요청 #${no}」 를 적어 리더가 진행판에 --req ${no} 로 남기게 한다: 여러 리더가 나눠 맡아도 진행 % 가 저절로 합쳐진다. 리더 없이 하면 단계마다 --progress <0~100>), 끝나면 --status 완료 --result "<결과 한 줄>" (보류 · 취소도). 열린 업무가 있으면 답변 끝에 kedovi requests table 의 표를 그대로 붙인다 (${L.formatOf(ROOT) === 'markdown' ? `마크다운 표, 머리 ${L.TABLE_HEAD}` : '코드 블록 안 고정폭 표: 번호 · 상태 · 맡은 · 요청 · 진행 · 결과, 머리 아래 ─ 줄'}. 표가 길면 표 대신 「요청작업: <kedovi requests link 가 준 주소>」 한 줄)`;
}

module.exports = { level };
