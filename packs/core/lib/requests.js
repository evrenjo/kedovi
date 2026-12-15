// 요청 장부: 사용자 요청마다 번호 · 맡은 에이전트 · 상태 · 결과. 쓰는 곳: hooks/request-ledger.js (기록 · 답변 끝 표 검사) · bin/requests.js (kedovi requests)
/*
 * 파일 = .agents/requests/<id>.md (이 PC 에만, 커밋 안 함: 개인이 에이전트에게 한 요청이라 팀 기록이 아니다. 옛 자리 handoffs/<id>/topics/요청-목록.md 는 처음 읽을 때 옮긴다. 작업 기록 머리 형식. 상태: 기록 이라 진행 중 작업 · 완료 조건 점검에 잡히지 않는다)
 * 표 한 줄 = | 번호 | 받은 때 | 요청 | 맡은 에이전트 | 상태 | 진행 | 결과 | 원문 |. 칸 안의 | 는 ¦ 로 바꿔 적는다 (진행 · 원문 칸이 없는 옛 장부도 읽는다)
 * 요청 칸 = 정리한 제목(title. 「대상: 할 일」, 여럿이면 ① ② ③, 조건 · 결정은 괄호로 한 번). 제목이 있으면 채팅 원문(text)은 원문 칸에 남고 표에는 제목만 보인다.
 *   제목이 없는 행(후보 · 물음 · 옛 장부)은 요청 칸이 원문이고 원문 칸은 빈다. 같은 말 판정 · 이어 붙인 말 「(+ …)」 은 원문에만 쌓인다
 * 진행(%) = 이 요청의 진행판 단위들(단위의 요청 번호 · 맡은 에이전트와 같은 이름 · 「#번호」 로 시작)을 합쳐 계산 (끝난 단위 = 100, 단위마다 같은 몫, 여럿이면 끝난 단위/전체와 함께 「1/5 42%」),
 *   단위가 없으면 적은 값(set --progress, 적은 시각과 함께 「40 · 12-05 10:30」). 완료 = 100. 30분 넘게 진행판 소식 · 진행 갱신이 없으면 결과 앞에 「갱신 없음 n분」
 * 상태: 후보 → 접수 · 진행 · 완료 · 보류 · 취소 (업무) · 합침 (열린 업무에 붙임) · 물음 → 답함 (질문 · 업무 아님). 열린 요청 = 완료 · 취소 · 답함 · 합침이 아닌 것. 답변 끝 표는 업무만
 * 후보: 낱말로는 「배포까지 했는데 왜 멈춤?」(질문) 과 「배포해」(지시)를 못 가른다. 훅은 업무로 보이는 말을 후보로만 적고, 에이전트가 대화 맥락으로
 *   그 차례 안에 정한다 (새 업무 → 접수 · 열린 업무를 잇는 말 → merge · 업무 아님 → 답함). 애매하면 「#n 새 작업으로 등록할까요?」 를 묻고, 사용자가 응 · ㅇㅋ 면 접수로 올린다
 * 훅이 바로 거르는 것: 붙여 넣은 요청 표 · 열린 업무와 같은 말(시간 제한 없음) · 「하던 거 계속」 (새 일 말이 없으면 직전 업무에 붙임)
 * 적지 않는 것: 맞장구, 백그라운드 알림 · 다른 세션 · 에이전트 메시지 · 예약 실행 (사람이 보낸 말이 아님)
 * 질문(「얼마나 했어?」)은 물음으로 적고 답하면(Stop) 답함으로 닫는다. 질문 뒤 「그럼 고쳐줘」 · 「진행해」 면 그 질문을 이어 업무로 올린다
 * 조작 말(「일단 중단」 · 「그만」 · 「잠깐」)은 새 업무로 적지 않고 열린 직전 업무에 메모로 붙인다. 같은 말이 30초 안에 다시 오면 새 줄을 만들지 않는다
 */
'use strict';
const fs = require('fs');
const path = require('path');

const NAME = '요청-목록';
const STATUSES = ['후보', '접수', '진행', '완료', '보류', '취소', '합침', '물음', '답함'];
const CLOSED = ['완료', '취소', '답함', '합침'];
const CAND = '후보';
const ASK = '물음';
const FOLLOW_MS = 30 * 60000; // 질문 뒤 이만큼 안의 짧은 지시는 그 질문을 이어 업무로
const DUP_MS = 30000; // 같은 말이 이 안에 다시 오면 한 건으로
const HEAD = '| 번호 | 받은 때 | 요청 | 맡은 에이전트 | 상태 | 진행 | 결과 |';
const FILE_HEAD = '| 번호 | 받은 때 | 요청 | 맡은 에이전트 | 상태 | 진행 | 결과 | 원문 |';
const TABLE_HEAD = '| 번호 | 요청 | 맡은 에이전트 | 상태 | 진행 | 결과 |';
/** 답변 끝 표가 있나 (머리 줄 모양) */
// 표가 있는가: 마크다운 머리(| 번호 | 요청 | … 상태 … |) 또는 고정폭 머리(번호 상태 맡은 요청 [진행] 결과) 바로 아래 ─ 줄
const TABLE_RE = /^\s*\|\s*번호\s*\|\s*요청\s*\|[^\n]*상태[^\n]*\|\s*$|^\s*번호\s+상태\s+맡은\s+요청\s+(?:진행\s+)?결과\s*\n\s*─+/m;
/** 표 대신 「요청작업」 화면 링크 한 줄 (kedovi requests link 의 주소) */
const LINK_RE = /(?:요청\s*작업|내 요청 작업|요청 장부)\s*[::]\s*\S*https?:\/\/(?:localhost|127\.0\.0\.1):\d+\/_\/requests\.html/;
const FORMATS = ['codeblock', 'markdown'];
/** 표 모양: 이 PC(.agents/local.json agents.requestsFormat) → 팀(workspace.json) → codeblock. 리모트 컨트롤(폰)이 마크다운 표를 행마다 카드로 펼치는 것을 피한다 */
/**
 * 기록 방식 (agents.requestsMode, 이 PC .agents/local.json → 팀 workspace.json): auto = 업무로 보이는 말을 후보로 적고 에이전트가 정함
 *   · explicit = 사용자가 「요청작업으로 남겨줘」 · 「토픽으로 관리해」 처럼 말할 때만 적음 · null = 아직 안 정함 (세션마다 한 번 물음, 그 사이는 explicit 처럼 조용히)
 */
const MODES = ['auto', 'explicit'];
function modeOf(root) {
  const rd = (f) => { try { return JSON.parse(require('fs').readFileSync(f, 'utf8')); } catch { return {}; } };
  const p = require('path');
  for (const f of [p.join(root || '.', '.agents', 'local.json'), p.join(root || '.', 'workspace.json')]) { const v = ((rd(f).agents) || {}).requestsMode; if (MODES.includes(v)) return v; }
  return null;
}
// 사용자가 직접 기록을 부탁한 말: 「요청작업으로 남겨줘」 · 「내 토픽으로 관리해」 · 「요청 목록에 올려」
const EXPLICIT_RE = /(?:요청\s*작업|요청\s*목록|요청\s*장부|작업\s*목록|토픽)[^\n]{0,20}?(?:남겨|등록|기록|관리|추적|올려|넣어|적어)/;
const TOPIC_RE = /토픽/;

function formatOf(root) {
  const rd = (f) => { try { return JSON.parse(require('fs').readFileSync(f, 'utf8')); } catch { return {}; } };
  const p = require('path');
  for (const f of [p.join(root || '.', '.agents', 'local.json'), p.join(root || '.', 'workspace.json')]) { const v = ((rd(f).agents) || {}).requestsFormat; if (FORMATS.includes(v)) return v; }
  return 'codeblock';
}
/** 터미널 칸 수: 한글 · 한자 · 전각은 2칸 (East Asian Width W · F) */
function cols(s) {
  let n = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    n += (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf && c !== 0x303f) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1f300 && c <= 0x1faff) || (c >= 0x20000 && c <= 0x3fffd) ? 2 : 1;
  }
  return n;
}
/** 칸 수에 맞게 자르고(넘치면 …) 채운다 */
function fit(s, w) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  if (cols(t) <= w) return t + ' '.repeat(w - cols(t));
  let out = '';
  for (const ch of t) { if (cols(out + ch) > w - 1) break; out += ch; }
  return out + '…' + ' '.repeat(Math.max(0, w - 1 - cols(out)));
}
/** 칸 수에 맞게 줄을 나눈다 (최대 max 줄, 넘치면 마지막 줄 끝에 …). 낱말 중간에서 자르지 않으려 공백에서 먼저 나눈다 */
function wrap(s, w, max = 2) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  if (cols(t) <= w) return [t];
  const out = [];
  let rest = t;
  while (rest && out.length < max - 1) {
    let cut = '';
    for (const ch of rest) { if (cols(cut + ch) > w) break; cut += ch; }
    const sp = cut.lastIndexOf(' ');
    if (sp > cut.length / 2 && cut.length < rest.length) cut = cut.slice(0, sp);
    out.push(cut.trim());
    rest = rest.slice(cut.length).trim();
  }
  if (rest) out.push(rest);
  return out.map((l, i) => (i === out.length - 1 ? fit(l, w).replace(/\s+$/, '') : l));
}
// 고정폭 표 열: 번호 · 상태 · 맡은 · 요청 · 진행 · 결과 (요청 · 결과는 세 줄까지 감싼다)
const CB_COLS = [['번호', 4], ['상태', 4], ['맡은', 12], ['요청', 34], ['진행', 9], ['결과', 30]];
const pctText = (r) => (r.pct == null || r.pct === '' ? '-' : `${r.units ? `${r.units} ` : ''}${r.pct}%`);
const resultText = (r) => `${r.stale ? `갱신 없음 ${r.stale >= 120 ? `${Math.floor(r.stale / 60)}시간` : `${r.stale}분`} · ` : ''}${r.result || (r.stale ? '' : '-')}`.replace(/ · $/, '');
const STALE_MIN = 30;
function codeblock(rows, more, cands = 0) {
  const line = (cells) => cells.map((c, i) => (i === cells.length - 1 ? String(c).replace(/\s+$/, '') : c)).join(' ').replace(/\s+$/, '');
  const head = line(CB_COLS.map(([h, w], i) => (i === CB_COLS.length - 1 ? h : fit(h, w))));
  const rule = CB_COLS.map(([, w]) => '─'.repeat(w)).join(' ');
  const W = Object.fromEntries(CB_COLS);
  const body = [];
  for (const r of rows) {
    const req = wrapItems(label(r), W['요청']);
    const res = wrap(resultText(r) || '-', W['결과'], 3);
    const n = Math.max(req.length, res.length);
    for (let i = 0; i < n; i++) {
      body.push(line(i === 0
        ? [`${String(r.no).padStart(3)} `.slice(0, 4).padEnd(4), fit(r.status, 4), fit(r.agent, 12), fit(req[0], 34), fit(pctText(r), 9), res[0]]
        : [fit('', 4), fit('', 4), fit('', 12), fit(req[i] || '', 34), fit('', 9), res[i] || '']));
    }
  }
  return ['```', head, rule, ...body, ...(more ? [`  … 앞선 열린 요청 ${more}건 (kedovi requests list)`] : []), ...(cands ? [`  … 업무로 정하지 않은 후보 ${cands}건 (kedovi requests list)`] : []), '```'].join('\n');
}
const SUMMARY_MAX = 80;
const TITLE_MAX = 200; // 정리한 제목 (항목 ① ② ③ 을 합친 길이)
const ORIG_MAX = 400; // 제목이 있는 행의 원문 (이어 붙인 말까지)
/** 표에 보일 요청: 정리한 제목, 없으면 원문 */
const label = (r) => (r && (r.title || r.text)) || '';
/** 제목 다듬기: 태그 · 줄바꿈 · 겹친 공백 정리, 비밀값 모양이면 가림 */
function cleanTitle(t) {
  let s = String(t || '').replace(/<\/?[a-z_-]+(?:\s[^>]*)?>/gi, ' ').replace(/\s+/g, ' ').trim();
  try { if (require('../hooks/secret-guard').scanOutput(s).length) return '(비밀값 모양이 있어 내용 가림)'; } catch { /* 검사기 없음 */ }
  if (s.length > TITLE_MAX) s = `${s.slice(0, TITLE_MAX - 1)}…`;
  return s;
}
/** 요청 칸 줄 나누기: 항목 번호(② ③ …) 앞에서 줄을 바꾸고 항목마다 두 줄까지 (모두 여섯 줄). 항목이 하나면 세 줄까지 */
function wrapItems(s, w) {
  const parts = String(s == null ? '' : s).replace(/\s+/g, ' ').trim().split(/\s*(?=[\u2461-\u2473])/).filter(Boolean);
  if (parts.length < 2) return wrap(s, w, 3);
  const out = [];
  for (const p of parts) out.push(...wrap(p, w, 2));
  if (out.length <= 6) return out;
  return [...out.slice(0, 5), fit(`${out[5]} …`, w).replace(/\s+$/, '')];
}

// 맞장구 · 고마움: 새 요청으로 적지 않는다
const ACK_RE = /^(안녕(하세요)?|하이|hi|hello|hey|응+|어+|네+|넵|예|ㅇㅇ+|ㅇㅋ|ok(ay)?|yes|y|good|좋아(요)?|좋습니다|굿|고마워(요)?|감사(합니다|해요)?|땡큐|thanks?|thx|확인(했어|했습니다)?|알겠(어|습니다)(요)?|그래(요)?|맞아(요)?)[.!~ ]*$/i;
// 짧은 승인 · 재촉: 열린 직전 요청에 붙인다 (없으면 새 요청)
const GO_RE = /^(진행(해|해줘|하자|해요|해 ?주세요)?|계속(해|해줘|하자)?|ㄱㄱ|고고|go|해(줘|주세요)|그렇게 ?해(줘)?|그걸로|그대로 ?(해|진행)(줘)?|시작(해|해줘)|배포(해|해줘|하자)|머지(해|해줘)|커밋(해|해줘)|올려(줘)?)[.!~ ]*$/i;

// 사람이 보낸 말이 아닌 것: 백그라운드 작업 알림 · 다른 세션 · 에이전트 · 팀원 메시지 · 시스템 알림 · 명령 출력
const SYSTEM_RE = /^\s*(?:<task-notification>|<teammate-message\b|<agent-message\b|<cross-session-message\b|Another Claude session sent a message|\[SYSTEM NOTIFICATION|<system-reminder>|<local-command-(?:stdout|stderr|caveat)>|<command-(?:name|message)>|<bash-(?:stdout|stderr)>|Caveat: The messages below were generated)/i;
// 업무 요청 말: 이것이 있으면 물음 꼴이어도 업무로 본다
const WORK_RE = /(?:해\s*(?:줘|주세요|주라|줄래|봐|보자)|하자|고쳐|바꿔|만들어|추가|넣어|빼\s*(?:줘|주세요)|지워|삭제해|배포|진행해|올려|커밋|머지|부탁|정리해|확인해\s*(?:줘|주세요)|찾아\s*(?:줘|봐)|분석해|조사해|작성해|구현|적용해|반영해|설치해|붙여|돌려\s*(?:줘|봐))/;
// 업무 이름 낱말(배포 · 추가 · 구현 · 커밋 · 머지 · 부탁): 물음 꼴로 끝나는 말에서는 업무 말로 치지 않는다 (「배포만 하면 됐었나?」 는 물음)
const WORK_NOUN_RE = /(?:추가|배포|커밋|머지|부탁|구현)(?!\s*(?:해|하자|합시다|진행))/g;
// 끝이 물음 꼴: 물음표 · 물음 어미
const ASK_END_RE = /(?:[?？]|(?:나요|까요|니|냐|는지|인지|인가요?|던가|는가|죠|지요|ㄹ까|을까|일까|어때|어때요|었나|았나|였나|됐나|됬나|맞나|되나|없나|있나|않나|건가|거임|임)\s*[.~!]*)$/;
// 묻는 동사: 「알아줘 · 알아봐 · 설명해줘 · 알려줘 · 보여줘」 는 업무 말(해줘)에 걸리지 않게 업무 판정 전에 뺀다
const ASK_VERB_RE = /(?:알아\s*(?:줘|봐|봐\s*줘|주세요|봐\s*주세요)|설명해\s*(?:줘|주세요|봐)|(?:알려|보여)\s*(?:줘|주세요))/g;
// 물음 꼴: 물음표(문장 중간도) · 물음 어미 · 물음 낱말(얼마 · 어디 · 왜 · 궁금 …) · 「맞음 · 됨 · 되나 · 없나 · 있나 · 이상한데」 · 묻는 동사
const ASK_RE = /[?？]|(?:나요|까요|니|냐|는지|인지|인가요?|던가|는가|죠|지요|ㄹ까|을까|일까|어때|어때요)\s*[.~]*$|(?:^|\s)(?:얼마|언제|어디|왜|뭐|뭔|무엇|몇|어떻게|어떤|어느|누가|혹시|궁금)|(?:맞음|맞나|맞아\?|됨|되나|돼나|없나|있나|않나|없냐|있냐|이상한데|이상해|이상하네)(?:\s|$|[.~!]|고)|알아\s*(?:줘|봐|주세요)|설명해\s*(?:줘|주세요|봐)|(?:알려|보여)\s*(?:줘|주세요)/;
// 하던 일 계속: 새 일 말이 없으면 열린 직전 업무에 붙인다 (새 업무로 적지 않음)
const CONT_RE = /(?:하던\s*(?:거|것|작업|일|대로)|원래\s*(?:하던|작업)|(?:계속|이어서)\s*(?:진행|해|하|작업))/;
// 붙여 넣은 요청 표: 표 머리(번호 상태 맡은 요청 …) 나 ─ 줄이 섞인 말
const PASTE_RE = /번호\s+상태\s+맡은\s+요청|\|\s*번호\s*\|\s*요청\s*\||─{4,}\s+─{4,}/;
// 조작 말: 하던 일을 멈추거나 미루는 말. 새 업무가 아니라 열린 직전 업무의 메모
const CTL_RE = /(?:중단|중지|멈춰|멈추|그만|잠깐|스톱|나중에|이따가?|stop|hold)/i;

const two = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
const today = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const cell = (s) => String(s == null ? '' : s).replace(/\r?\n+/g, ' ').replace(/\|/g, '¦').trim();

const REL = (id) => `.agents/requests/${id}.md`;
const OLD_REL = (id) => `handoffs/${id}/topics/${NAME}.md`;
/** 장부 파일. 옛 자리(커밋되던 topics/요청-목록.md)에만 있으면 이 PC 전용 자리로 옮긴다 (git 에는 지움으로 잡힌다) */
function fileOf(root, id) {
  const f = path.join(root, REL(id));
  if (!fs.existsSync(f)) {
    const old = path.join(root, OLD_REL(id));
    try { if (fs.existsSync(old)) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.renameSync(old, f); } } catch { /* 못 옮기면 새 자리에 새로 */ }
  }
  return f;
}

/**
 * 이 PC 전용 자리를 미리 맞춘다 (kedovi start · upgrade 가 부른다): 폴더를 만들고, 옛 자리에 내 목록이 있으면 옮긴다.
 * 반환: { created = 폴더를 새로 만듦, moved = 옛 파일을 옮김, file }
 */
function ensure(root, id) {
  const dir = path.join(root, path.dirname(REL(id || 'x')));
  const created = !fs.existsSync(dir);
  if (created) fs.mkdirSync(dir, { recursive: true });
  if (!id) return { created, moved: false, file: '' };
  const had = fs.existsSync(path.join(root, REL(id)));
  const old = fs.existsSync(path.join(root, OLD_REL(id)));
  const file = fileOf(root, id);
  return { created, moved: !had && old && fs.existsSync(file), file };
}

/** 요청 원문 → 장부에 적을 요약 (태그 · 공백 정리, 앞 80자, 비밀값 모양이면 가림) */
function summarize(text) {
  let s = String(text || '').replace(/<\/?[a-z_-]+(?:\s[^>]*)?>/gi, ' ').replace(/\s+/g, ' ').trim();
  try { if (require('../hooks/secret-guard').scanOutput(s).length) return '(비밀값 모양이 있어 내용 가림)'; } catch { /* 검사기 없음 */ }
  if (s.length > SUMMARY_MAX) s = `${s.slice(0, SUMMARY_MAX - 1)}…`;
  return s;
}

/**
 * 요청 종류: skip = 빈 것 · system = 사람이 보낸 말이 아님 · paste = 붙여 넣은 요청 표 · ack = 맞장구 · go = 직전 열린 요청에 붙임 (짧은 승인 · 하던 일 계속)
 *   · ctl = 조작 말(직전 업무에 메모) · ask = 물음 · new = 업무로 보이는 말 (후보로 적고 에이전트가 정한다)
 * 업무 말과 물음 꼴이 함께 있으면 업무 (묻는 동사 「알아줘 · 설명해줘」 는 업무 말로 치지 않는다)
 * meta = 훅 입력에 출처가 있으면 ({ origin: { kind }, prompt_source }) 그것을 먼저 본다
 */
function kindOf(text, meta = {}) {
  const kind = meta && ((meta.origin && meta.origin.kind) || meta.turn_origin);
  if (kind && !['human', 'channel'].includes(String(kind))) return 'system';
  if (meta && meta.prompt_source === 'system') return 'system';
  const raw = String(text || '');
  if (SYSTEM_RE.test(raw)) return 'system';
  const s = raw.replace(/<\/?[a-z_-]+(?:\s[^>]*)?>/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return 'skip';
  if (PASTE_RE.test(raw)) return 'paste';
  if (s.length <= 20 && ACK_RE.test(s)) return 'ack';
  if (s.length <= 20 && GO_RE.test(s)) return 'go';
  const asked = ASK_END_RE.test(s);
  const work = WORK_RE.test((asked ? s.replace(WORK_NOUN_RE, ' ') : s).replace(ASK_VERB_RE, ' '));
  if (CONT_RE.test(s) && s.length <= 120 && !/(?:고치|만들|바꾸|추가하|넣|지우|빼)고\s/.test(s) && !WORK_RE.test(s.replace(ASK_VERB_RE, ' ').replace(CONT_RE, ' ').replace(/진행\s*해\s*(?:줘|주세요)?|해\s*(?:줘|주세요)/g, ' '))) return 'go';
  if (!work && CTL_RE.test(s) && s.length <= 80) return 'ctl';
  if (!work && ASK_RE.test(s)) return 'ask';
  return 'new';
}

/** 장부 읽기 → [{ no, at, text(원문), title(정리한 제목, 없으면 ''), agent, status, result }] (번호 순) */
function read(root, id) {
  let t = '';
  try { t = fs.readFileSync(fileOf(root, id), 'utf8'); } catch { return []; }
  const out = [];
  for (const line of t.split('\n')) {
    const m = line.match(/^\|\s*(\d+)\s*\|(.*)\|\s*$/);
    if (!m) continue;
    const c = m[2].split('|').map((x) => x.trim());
    const withPct = c.length >= 6; // 진행 칸이 생기기 전 장부는 5칸
    const pm = withPct ? /^(\d{1,3})(?:\s*·\s*(\d{2}-\d{2} \d{2}:\d{2}))?$/.exec(c[4]) : null;
    const orig = c.length >= 7 ? c[6] : ''; // 원문 칸이 차 있으면 요청 칸은 정리한 제목
    out.push({ no: Number(m[1]), at: c[0] || '', text: orig || c[1] || '', title: orig ? c[1] || '' : '', agent: c[2] || '', status: c[3] || '접수', progress: pm ? Math.min(100, Number(pm[1])) : null, progressAt: pm && pm[2] ? pm[2] : '', result: (withPct ? c[5] : c[4]) || '' });
  }
  return out.sort((a, b) => a.no - b.no);
}

const KEEP = 300; // 이보다 많으면 오래된 끝난 요청부터 덜어 낸다 (열린 요청은 남긴다)

function write(root, id, rows) {
  const f = fileOf(root, id);
  while (rows.length > KEEP) { const i = rows.findIndex((r) => !isOpen(r)); if (i < 0) break; rows = [...rows.slice(0, i), ...rows.slice(i + 1)]; }
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const open = rows.filter(isOpen).length;
  const body = [
    '# 요청 목록',
    '',
    '관련: 메인 대화의 사용자 요청 장부 (kedovi requests, 요청 시작 훅이 자동 기록)',
    '상태: 기록',
    `마지막: ${today()}`,
    `한 줄: 요청 ${rows.length}건 · 열린 요청 ${open}건`,
    '',
    FILE_HEAD,
    '|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.no} | ${cell(r.at)} | ${cell(label(r))} | ${cell(r.agent)} | ${cell(r.status)} | ${r.progress == null ? '' : `${r.progress}${r.progressAt ? ` · ${r.progressAt}` : ''}`} | ${cell(r.result)} | ${r.title ? cell(r.text || r.title) : ''} |`),
    '',
  ].join('\n');
  fs.writeFileSync(f, body);
}

const isOpen = (r) => !CLOSED.includes(r.status);

const isAsk = (r) => r.status === ASK || r.status === '답함';
const isCand = (r) => r.status === CAND;
const isWork = (r) => !isAsk(r) && !isCand(r) && r.status !== '합침';

/** 받은 때(MM-DD HH:MM) → ms (올해 기준, 미래면 작년) */
function atMs(at, now = new Date()) {
  const m = String(at || '').match(/^(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
  if (!m) return 0;
  const d = new Date(now.getFullYear(), Number(m[1]) - 1, Number(m[2]), Number(m[3]), Number(m[4]));
  if (d.getTime() > now.getTime() + 60000) d.setFullYear(d.getFullYear() - 1);
  return d.getTime();
}

/** 바로 앞 줄이 최근 물음이면 그 행 (질문 뒤 「그럼 고쳐줘」 를 잇는다) */
function recentAsk(rows, now = new Date()) {
  const last = rows[rows.length - 1];
  return last && isAsk(last) && now.getTime() - atMs(last.at, now) <= FOLLOW_MS ? last : null;
}

/** 새 요청 한 줄 → 그 행 (status 물음이면 질문) */
function add(root, id, text, { agent = '메인', at = new Date(), status = '접수', title = '' } = {}) {
  const rows = read(root, id);
  const row = { no: (rows.length ? rows[rows.length - 1].no : 0) + 1, at: stamp(at), text: summarize(text), title: title ? cleanTitle(title) : '', agent, status, progress: null, result: '' };
  write(root, id, [...rows, row]);
  return row;
}

/** 열린 직전 업무에 짧은 승인을 붙인다 (접수면 진행으로, memo 면 상태는 그대로). 열린 업무가 없으면 null */
function attach(root, id, text, { memo = false } = {}) {
  const rows = read(root, id);
  const last = [...rows].reverse().find((r) => isOpen(r) && (isWork(r) || (memo && isCand(r)))); // 메모(조작 말)는 아직 정하지 않은 후보에도
  if (!last) return null;
  const note = summarize(text);
  if (!last.text.includes(`(+ ${note})`)) last.text = `${last.text} (+ ${note})`.slice(0, last.title ? ORIG_MAX : SUMMARY_MAX * 2); // 원문에만 쌓인다 (제목이 있으면 표에는 안 보임)
  if (!memo && last.status === '접수') last.status = '진행';
  write(root, id, rows);
  return last;
}

/** 같은 말이 DUP_MS 안에 다시 왔나 (두 번 전송 · 끼어 든 메시지와 요청이 겹칠 때). 이 PC 상태 폴더에 마지막 말을 둔다 */
function seenRecently(root, id, text, at) {
  const now = (at instanceof Date ? at : new Date()).getTime();
  const key = summarize(text);
  let f;
  try { f = path.join(require('./workspace').stateDir(root), `requests-last-${String(id).replace(/[^\w.-]/g, '_')}.json`); } catch { return false; }
  let last = {};
  try { last = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* 처음 */ }
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ text: key, at: now })); } catch { /* 기록 실패 */ }
  return last.text === key && now - Number(last.at || 0) >= 0 && now - Number(last.at || 0) <= DUP_MS;
}

/** 요약을 견줄 모양 (공백 · 문장부호 무시) */
const norm = (t) => String(t || '').replace(/\s*\(\+ .*$/, '').replace(/[\s.,!?~…]+/g, '');

/**
 * 요청 원문을 종류대로 적는다 → { kind, row } (meta = 훅 입력의 출처)
 * kind: skip · ack · system · paste (안 적음) · dup (30초 안 같은 말) · again (열린 업무와 같은 말, 새로 안 적음) · promote (응 · ㅇㅋ 로 후보를 접수로)
 *   · ctl · go (직전 업무에 붙임) · ask (물음) · new (후보)
 */
function record(root, id, text, opts = {}, meta = {}) {
  const kind = kindOf(text, meta);
  if (['skip', 'system', 'paste'].includes(kind)) return { kind, row: null };
  if (seenRecently(root, id, text, opts.at)) return { kind: 'dup', row: null };
  const rows = read(root, id);
  // 「등록할까요?」 뒤 응 · ㅇㅋ · 진행해: 가장 최근 줄이 후보면 접수로
  const last = rows[rows.length - 1];
  const shortGo = kind === 'go' && GO_RE.test(String(text || '').trim()); // 「하던 거 계속」 은 후보를 올리지 않는다
  if ((kind === 'ack' || shortGo) && last && isCand(last) && (opts.at || new Date()).getTime() - atMs(last.at) <= FOLLOW_MS) {
    last.status = '접수';
    write(root, id, rows);
    return { kind: 'promote', row: last };
  }
  if (kind === 'ack') return { kind, row: null };
  if (kind === 'ctl') return { kind, row: attach(root, id, text, { memo: true }) };
  if (kind === 'ask') return { kind, row: add(root, id, text, { ...opts, status: ASK }) };
  // 열린 업무 · 후보와 같은 말을 다시 보냄 (시간 제한 없음): 새로 적지 않는다
  const same = rows.find((r) => isOpen(r) && !isAsk(r) && norm(r.text) === norm(summarize(text)));
  if (same) return { kind: 'again', row: same };
  const q = recentAsk(rows);
  if (kind === 'go') {
    // 질문 뒤 「진행해」: 질문이 일로 이어진 것인지는 맥락으로 (후보)
    if (q && !rows.some((r) => isOpen(r) && isWork(r))) return { kind: 'new', row: add(root, id, `${q.text} → ${summarize(text)}`, { ...opts, status: CAND }) };
    const row = attach(root, id, text);
    if (row) return { kind, row };
  }
  // 질문 바로 뒤 짧은 지시(「그럼 고쳐줘」)는 그 질문을 이어 적는다
  const s = summarize(text);
  if (q && s.length <= 30) return { kind: 'new', row: add(root, id, `${q.text} → ${s}`, { ...opts, status: CAND }) };
  return { kind: 'new', row: add(root, id, text, { ...opts, status: CAND }) };
}

/**
 * 후보(또는 열린 요청) from 을 열린 업무 to 에 붙인다 → 붙인 업무 (못 하면 null).
 * 후보의 원문은 업무의 원문에 「(+ …)」 로 남고, title 을 주면 업무의 제목을 그것으로 바꾼다 (새 할 일 번호를 더하거나 조건을 고친 제목)
 */
function merge(root, id, from, to, { title } = {}) {
  const rows = read(root, id);
  const a = rows.find((r) => r.no === Number(from));
  const b = rows.find((r) => r.no === Number(to));
  if (!a || !b || a === b || !isOpen(a) || !isOpen(b) || !isWork(b)) return null;
  const note = a.text.replace(/\s*\(\+ .*$/, '');
  if (title !== undefined && cleanTitle(title)) b.title = cleanTitle(title);
  if (!b.text.includes(`(+ ${note})`)) b.text = `${b.text} (+ ${note})`.slice(0, b.title ? ORIG_MAX : SUMMARY_MAX * 2);
  a.status = '합침';
  a.result = `→ #${b.no}`;
  write(root, id, rows);
  return b;
}

/** 답한 물음을 닫는다 (Stop). 닫은 수 */
function closeAsks(root, id) {
  const rows = read(root, id);
  let n = 0;
  for (const r of rows) if (r.status === ASK) { r.status = '답함'; n++; }
  if (n) write(root, id, rows);
  return n;
}

/** 번호의 칸을 바꾼다 → 바뀐 행 (없으면 null) */
function set(root, id, no, patch) {
  const rows = read(root, id);
  const r = rows.find((x) => x.no === Number(no));
  if (!r) return null;
  for (const k of ['status', 'agent', 'result']) if (patch[k] !== undefined) r[k] = String(patch[k]);
  if (patch.title !== undefined) r.title = cleanTitle(patch.title);
  if (patch.progress !== undefined) { r.progress = patch.progress === null || patch.progress === '' ? null : Math.max(0, Math.min(100, Math.round(Number(patch.progress)) || 0)); r.progressAt = r.progress == null ? '' : stamp(); }
  write(root, id, rows);
  return r;
}

/**
 * 진행판 단위 → 진행 %: 끝났으면 100 (완료일 때), 실측 예상이 있으면 지난 시간 ÷ (지난 시간 + 남은 예상), 없으면 끝낸 단계 ÷ (끝낸 + 지금 + 남은 단계). 1~99 로 묶는다
 */
function unitPct(u, now = Date.now()) {
  if (u.endedAt) return u.end === '완료' ? 100 : null;
  let B;
  try { B = require('../bin/lead-board'); } catch { return null; }
  const spent = Math.max(0, now - (u.startedAt || u.stageAt || now));
  let e = null;
  try { e = B.estimate(u, now); } catch { /* 실측 없음 */ }
  let pct;
  if (e && e.mid > now) pct = spent / (spent + (e.mid - now));
  else {
    const left = String(u.left || '').split(/[,，·>→]+/).map((x) => x.trim()).filter(Boolean).length;
    const done = (u.steps || []).length;
    if (!done && !left) return null;
    pct = done / (done + 1 + left);
  }
  return Math.max(1, Math.min(99, Math.round(pct * 100)));
}

/** 진행판 단위 중 이 요청의 것들: 단위의 요청 번호(req)가 같거나 · 이름이 「#번호」 · 「번호 」 로 시작하거나 · 이름이 맡은 에이전트와 같음(대소문자 · 공백 무시) */
function unitsOf(r, units) {
  const norm = (x) => String(x || '').toLowerCase().replace(/[\s_]+/g, '-');
  const a = norm(r.agent);
  const no = new RegExp(`^#?${r.no}(?:\\b|[\\s:·-])`);
  return (units || []).filter((u) => Number(u.req) === r.no || no.test(String(u.unit || '')) || (a && a !== '메인' && norm(u.unit) === a));
}
/** 첫 단위 (옛 호출용) */
const unitOf = (r, units) => unitsOf(r, units)[0] || null;

/**
 * 행마다 보일 진행: pct (%) · units (여럿이면 끝난 단위/전체 「1/5」) · stale (진행판 소식 · 진행 갱신 없이 지난 분, 30분 넘을 때만).
 * 단위가 여럿이면 단위마다 같은 몫 (끝난 단위 100, 모르는 단위 0). 단위가 없으면 적은 값
 */
function withPct(rows, { units, now = Date.now() } = {}) {
  let us = units;
  if (!us) { try { us = require('../bin/lead-board').units(); } catch { us = []; } }
  return rows.map((r) => {
    if (r.status === '완료') return { ...r, pct: 100 };
    const mine = unitsOf(r, us || []);
    const pcts = mine.map((u) => unitPct(u, now));
    let pct = null;
    let label = '';
    let stale = 0;
    if (mine.length && pcts.some((x) => x != null)) {
      pct = Math.round(pcts.reduce((a, x) => a + (x || 0), 0) / mine.length);
      if (mine.length > 1) label = `${mine.filter((u) => u.endedAt && u.end === '완료').length}/${mine.length}`; // 끝난 단위/전체
      const open = mine.filter((u) => !u.endedAt);
      const last = Math.max(...open.map((u) => u.updatedAt || 0));
      if (open.length && last > 0) stale = Math.floor((now - last) / 60000);
    } else if (r.progress != null) {
      pct = r.progress;
      if (r.progressAt && r.status === '진행') stale = Math.floor((now - atMs(r.progressAt, new Date(now))) / 60000);
    }
    return { ...r, pct, units: label, stale: stale >= STALE_MIN && r.status === '진행' ? stale : 0 };
  });
}

/** 열린 요청 표 (답변 끝에 붙이는 모양). 없으면 ''. opts.units = 진행판 단위 (시험용, 없으면 워크스페이스 진행판) */
function table(rows, max = 12, format = 'codeblock', opts = {}) {
  const open = withPct(rows.filter((r) => isOpen(r) && isWork(r)), opts);
  if (!open.length) return '';
  const cands = rows.filter(isCand).length;
  const shown = open.slice(-max);
  if (format !== 'markdown') return codeblock(shown, open.length - shown.length, cands);
  return [TABLE_HEAD, '|---|---|---|---|---|---|', ...shown.map((r) => `| ${r.no} | ${cell(label(r))} | ${cell(r.agent)} | ${cell(r.status)} | ${pctText(r)} | ${cell(resultText(r)) || '-'} |`),
    ...(open.length > shown.length ? [`| … | 앞선 열린 요청 ${open.length - shown.length}건 (kedovi requests list) | | | | |`] : []),
    ...(cands ? [`| … | 업무로 정하지 않은 후보 ${cands}건 (kedovi requests list) | | | | |`] : [])].join('\n');
}

module.exports = { atMs, REL, OLD_REL, ensure, LINK_RE, label, cleanTitle, wrapItems, TITLE_MAX, FILE_HEAD, MODES, modeOf, EXPLICIT_RE, TOPIC_RE, CAND, isCand, merge, ASK, SYSTEM_RE, DUP_MS, seenRecently, isAsk, isWork, closeAsks, recentAsk, NAME, STATUSES, CLOSED, HEAD, TABLE_HEAD, TABLE_RE, FORMATS, formatOf, cols, fit, wrap, withPct, unitPct, unitOf, unitsOf, fileOf, summarize, kindOf, read, write, isOpen, add, attach, record, set, table };
