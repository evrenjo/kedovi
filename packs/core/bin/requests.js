#!/usr/bin/env node
// 요청 장부: 사용자 요청마다 번호 · 맡은 에이전트 · 상태 · 결과. 실행: kedovi requests
/*
 * 명령
 *   list [--all] [--json]                                                              열린 요청 (--all 이면 끝난 것까지)
 *   set <번호> [--status 후보|접수|진행|완료|보류|취소|답함] [--title "제목"] [--agent 이름] [--progress 0~100] [--result "결과"]   상태 · 제목 · 맡은 에이전트 · 진행(%) · 결과 고치기
 *     제목 = 채팅 원문 대신 표에 보일 작업 항목: 「대상: 할 일」, 여럿이면 ① ② ③, 사용자가 정한 조건 · 결정은 괄호로 한 번 (원문은 장부의 원문 칸에 남는다)
 *     진행은 진행판(kedovi team board)에 맡은 에이전트와 같은 이름 · 「#번호」 로 시작하는 단위가 있으면 저절로 계산된다
 *   merge <후보 번호> <업무 번호> [--title "새 제목"]                                  후보를 열린 업무에 붙인다 (같은 일을 다시 말함 · 이어서 하라는 말). --title = 업무 제목을 고친다 (할 일 번호를 더하거나 조건을 고침)
 *   table                                                                              열린 요청 표 (답변 끝에 붙이는 모양)
 *   link                                                                               요청작업 화면 주소 (문서 사이트의 「나 › 요청작업」, 이 PC 에서만 · 본인 요청만). 표가 길면 표 대신 「요청작업: <주소>」 한 줄
 *   add "<제목>" [--agent 이름]                                                        손으로 한 줄 더하기 (훅이 못 본 요청 · 「요청작업으로 남겨줘」). 적은 글이 그대로 제목이다
 *   mode [auto|explicit|ask] [--team]                                                  기록 방식: auto = 업무로 보이는 말을 저절로 · explicit = 「요청작업으로 남겨줘」 · 「토픽으로 관리해」 라고 말할 때만 · ask = 안 정함(세션마다 한 번 물음)
 * 장부 = .agents/requests/<id>.md. 요청 시작 훅(hooks/request-ledger.js)이 자동으로 적고, 열린 요청이 있으면 답변 끝 표를 검사한다
 */
'use strict';
const path = require('path');
const { devId } = require('../lib/workspace');
const L = require('../lib/requests');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined; };
const has = (k) => argv.includes(`--${k}`);
const die = (m) => { console.error(`✖ ${m}`); process.exit(2); };

function me() {
  const id = devId(ROOT);
  if (!id) die('git config user.name 이 없습니다. 워크스페이스 루트에서 설정하세요');
  return id;
}

function cmdList() {
  const id = me();
  const rows = L.read(ROOT, id).filter((r) => has('all') || L.isOpen(r));
  if (has('json')) { console.log(JSON.stringify(rows, null, 2)); return 0; }
  if (!rows.length) { console.log(`열린 요청 없음 (장부: handoffs/${id}/topics/${L.NAME}.md)`); return 0; }
  console.log(L.HEAD);
  console.log('|---|---|---|---|---|---|---|');
  for (const r of L.withPct(rows)) console.log(`| ${r.no} | ${r.at} | ${L.label(r)} | ${r.agent} | ${r.status} | ${r.pct == null ? '-' : `${r.pct}%`} | ${r.result || '-'} |`);
  return 0;
}

function cmdSet() {
  const no = argv[1];
  if (!no || !/^\d+$/.test(no)) die('번호가 필요합니다: kedovi requests set <번호> --status 완료 --result "…"');
  const status = opt('status');
  if (status && !L.STATUSES.includes(status)) die(`--status 는 ${L.STATUSES.join(' · ')} 중 하나`);
  const progress = opt('progress');
  if (progress !== undefined && !/^\d{1,3}%?$/.test(progress)) die('--progress 는 0~100 (예: --progress 40)');
  const title = opt('title');
  if (has('title') && (title === undefined || !L.cleanTitle(title))) die('--title 에 제목이 필요합니다 (예: --title "주문 목록: 합계 계산 고침")');
  const patch = { status, title, agent: opt('agent'), result: opt('result'), progress: progress === undefined ? undefined : progress.replace('%', '') };
  if (Object.values(patch).every((v) => v === undefined)) die('--status · --title · --agent · --progress · --result 중 하나는 있어야 합니다');
  const r = L.set(ROOT, me(), no, patch);
  if (!r) die(`#${no} 요청이 없습니다 (kedovi requests list --all)`);
  console.log(`✔ #${r.no} ${L.label(r)} · ${r.agent} · ${r.status}${r.progress != null ? ` · ${r.progress}%` : ''}${r.result ? ` · ${r.result}` : ''}`);
  return 0;
}

function cmdTable() {
  const fmt = argv.includes('--markdown') ? 'markdown' : argv.includes('--codeblock') ? 'codeblock' : L.formatOf(ROOT);
  const t = L.table(L.read(ROOT, me()), 12, fmt);
  console.log(t || '열린 요청 없음 (표를 붙이지 않아도 된다)');
  return 0;
}

function cmdMerge() {
  const [from, to] = argv.slice(1);
  if (!/^\d+$/.test(from || '') || !/^\d+$/.test(to || '')) die('번호가 둘 필요합니다: kedovi requests merge <후보 번호> <업무 번호> [--title "새 제목"]');
  const title = opt('title');
  if (has('title') && (title === undefined || !L.cleanTitle(title))) die('--title 에 제목이 필요합니다 (예: --title "주문 목록: ① 합계 계산 고침 ② 필터 추가")');
  const r = L.merge(ROOT, me(), from, to, { title });
  if (!r) die(`#${from} 을 #${to} 에 붙일 수 없습니다 (둘 다 열려 있고 #${to} 가 업무여야 합니다. kedovi requests list)`);
  console.log(`✔ #${from} → #${r.no} ${L.label(r)}${r.title ? '' : `\n  제목이 없습니다: kedovi requests set ${r.no} --title "<대상: 할 일 ① ②>"`}`);
  return 0;
}

function cmdLink() {
  const R = require('../lib/reports');
  if (!R.unified(ROOT)) die('문서 사이트 원본(docs-site/)이 없는 워크스페이스입니다. 표는 kedovi requests table 로 붙입니다');
  const SL = require('../lib/sitelocal');
  console.log(`http://localhost:${R.ensureServer(ROOT)}/${SL.VIEW.requests}`);
  return 0;
}

function cmdAdd() {
  const text = argv.slice(1).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--')).join(' ');
  if (!text.trim()) die('제목이 필요합니다: kedovi requests add "<대상: 할 일>"');
  const r = L.add(ROOT, me(), text, { agent: opt('agent') || '메인', title: text }); // 손으로 더한 것은 업무 (후보 아님), 적은 글이 제목
  console.log(`✔ #${r.no} ${L.label(r)}`);
  return 0;
}

const MODE_TEXT = { auto: '자동 (업무로 보이는 말을 후보로 적고 에이전트가 맥락으로 정함)', explicit: '말할 때만 (「요청작업으로 남겨줘」 · 「토픽으로 관리해」)', null: '안 정함 (세션마다 한 번 물음, 그 사이는 말할 때만처럼 조용히)' };
function cmdMode() {
  const fs = require('fs');
  const team = has('team');
  const want = argv.slice(1).find((a) => !a.startsWith('--'));
  if (!want) { console.log(`요청 기록 방식: ${MODE_TEXT[L.modeOf(ROOT)]}\n  바꾸기: kedovi requests mode auto|explicit|ask [--team]`); return 0; }
  if (![...L.MODES, 'ask'].includes(want)) die('사용법: kedovi requests mode auto|explicit|ask [--team]');
  const f = team ? path.join(ROOT, 'workspace.json') : path.join(ROOT, '.agents', 'local.json');
  let j = {};
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { if (team) die('workspace.json 을 읽지 못했습니다'); }
  const agents = { ...(j.agents || {}) };
  if (want === 'ask') delete agents.requestsMode; else agents.requestsMode = want;
  j.agents = agents;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, `${JSON.stringify(j, null, 2)}\n`);
  console.log(`✔ ${team ? '팀 기본값(workspace.json. commit · push 하면 팀 적용)' : '이 PC(.agents/local.json)'}: ${MODE_TEXT[want === 'ask' ? null : want]}`);
  return 0;
}

if (require.main === module) {
  const c = argv[0];
  if (!c || c === 'list') process.exit(cmdList());
  if (c === 'set') process.exit(cmdSet());
  if (c === 'merge') process.exit(cmdMerge());
  if (c === 'table') process.exit(cmdTable());
  if (c === 'link') process.exit(cmdLink());
  if (c === 'add') process.exit(cmdAdd());
  if (c === 'mode') process.exit(cmdMode());
  console.log(require('fs').readFileSync(__filename, 'utf8').split('\n').slice(3, 15).map((l) => l.replace(/^ \* ?/, '')).join('\n'));
  process.exit(2);
}
