// 채팅 답 읽기 쉬움 점검: 주체가 모호한 말(「ai가 · 서버가」) · 에이전트 이름만 적은 상태 줄.
// 쓰는 곳: hooks/chat-clarity.js (Stop 에서 찾고 다음 요청 시작 때 한 줄 알림. 막지 않는다)
'use strict';

/**
 * 여러 대상을 가리킬 수 있는 말. 그 말로 불릴 수 있는 repo 가 min 개 이상일 때만 모호하다고 본다
 * (repo 가 하나뿐인 프로젝트의 「서버가」 는 알리지 않는다). 「ai」 는 답하는 AI 모델도 그 이름이라 repo 하나면 이미 둘이다
 */
const KNOWN = [
  { word: 'ai', pieces: ['ai', 'llm', 'ml'], min: 1, other: 'AI 모델(답하는 에이전트 · 서비스가 부르는 모델)' },
  { word: '서버', pieces: ['server', 'api', 'backend', 'was', 'service', 'svc'], min: 2 },
  { word: '배치', pieces: ['batch', 'job', 'jobs', 'scheduler', 'cron', 'worker'], min: 2 },
];
const pieces = (name) => String(name || '').toLowerCase().split(/[^a-z0-9가-힣]+/).filter(Boolean);

/**
 * 이 워크스페이스에서 모호한 말 목록.
 * @param {string[]} repoNames 코드 repo 이름
 * @param {string} extra 팀이 더한 말 (쉼표로 나눔, vars.writing.vagueActors)
 * @returns {{ word: string, targets: string[] }[]}
 */
function vagueWords(repoNames, extra) {
  const out = [];
  for (const k of KNOWN) {
    const hit = (repoNames || []).filter((n) => pieces(n).some((p) => k.pieces.includes(p)));
    if (hit.length >= k.min) out.push({ word: k.word, targets: [...hit, ...(k.other ? [k.other] : [])] });
  }
  for (const w of String(extra || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    if (!out.some((o) => o.word.toLowerCase() === w.toLowerCase())) out.push({ word: w, targets: [] });
  }
  return out;
}

// 앞말이 가리키는 말이면 이미 무엇인지 정해져 있다 (「그 서버가」)
const POINTING = ['이', '그', '저', '해당', '각', '같은', '위', '아래', '앞', '두', '세', '모든', '어느'];
// 앞말이 이런 글자로 끝나면 꾸미는 이름이 아니라 앞 절이다 (「그러면 서버가」 · 「새벽에 배치가」)
const CLAUSE_END = /[은는이가을를에서로고면며도만와과나요다때후뒤,.:;]$/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 코드 블록 · 코드 글자 · 인용한 말 · 표 구분 줄 · 훅이 요구한 표는 보지 않는다 */
function prose(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/「[^」\n]*」|"[^"\n]*"|“[^”\n]*”/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');
}

/**
 * 주체가 모호한 말 찾기: 이름 없이 혼자 주어 · 대상 자리에 온 말.
 * @returns {{ word: string, sample: string, targets: string[] }[]} 말마다 하나
 */
function vagueActors(text, words) {
  const found = [];
  const lines = prose(text).split('\n');
  for (const w of words || []) {
    const re = new RegExp(`(^|[^A-Za-z0-9가-힣_-])(${esc(w.word)})(가|는|에서|에게|한테|로|도)(?=$|[\\s,.)」])`, 'i');
    for (const raw of lines) {
      const line = raw.replace(/^[\s>*|#-]+|\d+\.\s/g, '').replace(/\*\*/g, '');
      const m = re.exec(line);
      if (!m) continue;
      const before = line.slice(0, m.index + m[1].length).trim();
      const prev = before.split(/[\s|]+/).pop() || '';
      if (POINTING.includes(prev)) continue;
      if (prev && !CLAUSE_END.test(prev)) continue; // 「주문 서버가」 · 「<이름> 서버가」: 앞말이 이름
      found.push({ word: w.word, sample: line.slice(Math.max(0, m.index - 12), m.index + 28).trim(), targets: w.targets });
      break;
    }
  }
  return found;
}

const ROLE = /^(analyst|architect|documenter|implementer|lead|reviewer|spec-writer|tester|explore|general-purpose|agent|teammate)([-_][a-z0-9_-]+)?$/i;

/**
 * 상태 줄(「지금 도는 것: …」)의 「무엇」 이 에이전트 이름뿐인가. 하는 일을 적은 글이 있으면 아니다.
 * @param {string[]} names 지금 팀원 이름
 * @returns {string} 걸린 「무엇」 (아니면 '')
 */
function agentOnlyStatus(text, names) {
  const m = /^[\s>*-]*\**지금 도는 것\**\s*[::]\s*(.*)$/m.exec(String(text || ''));
  if (!m) return '';
  const what = m[1].split(/\s*·\s*\**(?:예상 종료|사용자가 할 일|팀원 창|대기 중)/)[0].replace(/\*\*/g, '').trim();
  if (!what || /^없음/.test(what)) return '';
  const rest = what.replace(/\(\s*#?\d+\s*\)/g, ' ').replace(/#\d+/g, ' ').replace(/위임|팀원|리더|에이전트|백그라운드/g, ' ');
  if (/[가-힣]{2,}/.test(rest)) return ''; // 하는 일을 적었다
  const tokens = rest.split(/[\s,·/()]+/).filter(Boolean);
  const known = (names || []).map((n) => String(n).toLowerCase());
  return tokens.some((t) => ROLE.test(t) || known.includes(t.toLowerCase())) ? what : '';
}

/** 다음 요청 시작 때 에이전트에게 줄 한 줄. 걸린 것이 없으면 '' */
function notice({ actors = [], status = '' }) {
  const parts = [];
  if (actors.length) {
    const list = actors.map((a) => `「${a.word}」(앞 답: 「${a.sample}」${a.targets.length ? `. 이 말로 불릴 수 있는 것: ${a.targets.join(' · ')}` : ''})`).join(', ');
    parts.push(`앞 답에 누구를 가리키는지 모호한 말이 있었습니다: ${list}. 사용자가 되물으면 그 부분만 풀어 설명하고, 이번 답부터 정확한 이름(repo · 서비스 이름, AI 모델은 제품 이름)으로 「누가 → 누구에게: 무엇을」 을 씁니다.`);
  }
  if (status) parts.push(`앞 답의 상태 줄이 에이전트 이름뿐이었습니다(「${status}」). 「지금 도는 것」 에는 하는 일(작업 제목 · 번호)을 적고 에이전트 이름은 괄호로만 붙입니다.`);
  if (!parts.length) return '';
  return `${parts.join(' ')} 앞 답을 다시 쓰지는 않습니다. 끄기: kedovi team-mode enforce clarity off`;
}

module.exports = { vagueWords, vagueActors, agentOnlyStatus, notice, KNOWN };
