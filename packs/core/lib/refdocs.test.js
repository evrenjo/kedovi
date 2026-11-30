// 참고 자료 찾기 · 넣기 (lib/refdocs.js · bin/library.js · hooks/library-first.js) 시험
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const L = require('./refdocs');

const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-library-'));
const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(ws, rel)), { recursive: true }); fs.writeFileSync(path.join(ws, rel), text); };
const env = { ...process.env, CLAUDE_PROJECT_DIR: ws };
const lib = (...a) => spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'library.js'), ...a], { cwd: ws, encoding: 'utf8', env });
const hook = (o) => spawnSync(process.execPath, [path.join(__dirname, '..', 'hooks', 'library-first.js'), '--agent=claude'], { cwd: ws, encoding: 'utf8', env, input: JSON.stringify({ session_id: 'r1', ...o }) }).stdout;
try {
  fs.writeFileSync(path.join(ws, 'workspace.json'), '{"project":{"name":"x"},"repos":[],"packs":["core"]}');
  put('ai-docs/README.md', '# AI 자료\n\n## 폴더 목록\n\n| 폴더 | 내용 |\n|---|---|\n| 조사/ | 조사 |\n');
  put('ai-docs/조사/접근성.md', '# 접근성 기준\n\n> KRDS · WCAG 2.2 접근성 기준 정리 · 2026-11-26 · REQ-010\n\n누르는 영역은 24px 이상. 대비 4.5:1.\n');
  put('ai-docs/조사/결제.md', '# 결제 대행사 비교\n\n> 결제 대행사 API 비교 · 2025-01-15 · 낡음\n\n수수료 비교 https://pg.example.com/docs/fee\n');
  put('docs-site/자료실/README.md', '# 자료실\n');
  put('docs-site/자료실/받은자료/요구사항정의서.pdf', '%PDF-1.4');
  put('docs-site/자료실/받은자료/요구사항정의서.pdf.md', '# 요구사항 정의서\n\n> 고객사 요구사항 정의서 v2 · 2026-11-01\n\n## 요약\n\n주문 · 결제 · 정산 요구 120건.\n');

  // 낱말: 조사 · 요청 말투를 뺀다
  assert.deepStrictEqual(L.terms('접근성 기준을 조사해줘'), ['접근성', '기준']);
  // 찾기: 두 곳 · 짝 설명 파일 하나로 · 낡음은 표시
  const all = L.list(ws).map((d) => d.rel);
  assert.ok(all.includes('docs-site/자료실/받은자료/요구사항정의서.pdf.md') && !all.includes('docs-site/자료실/받은자료/요구사항정의서.pdf'), all.join(','));
  assert.strictEqual(L.find(ws, '접근성 기준')[0].rel, 'ai-docs/조사/접근성.md');
  assert.strictEqual(L.find(ws, '정산 요구사항')[0].area, 'people');
  assert.strictEqual(L.find(ws, '결제 대행사')[0].stale, true);
  assert.strictEqual(L.find(ws, '전혀 없는 낱말').length, 0);
  assert.strictEqual(L.findUrl(ws, 'https://pg.example.com/docs/fee?x=1')[0].rel, 'ai-docs/조사/결제.md');
  const out = lib('find', 'WCAG', '접근성');
  assert.match(out.stdout, /\| ai-docs\/조사\/접근성\.md \| KRDS · WCAG 2\.2/);
  assert.match(lib('list').stdout, /\| ai-docs\/조사 \| 2 \| 1 \| 0 \|/);

  // 넣기: 글 파일은 머리 줄, 새 폴더는 README 목록, 주소는 짝 설명 파일, 큰 파일은 위치만
  put('in/메모.md', '# 화면 품질 메모\n\n본문\n');
  let r = lib('add', 'in/메모.md', '--to', '외부 문서', '--summary', '화면 품질 메모', '--ids', 'REQ-1,FN-2');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(fs.readFileSync(path.join(ws, 'ai-docs/외부 문서/메모.md'), 'utf8'), /^# 화면 품질 메모\n\n> 화면 품질 메모 · 20\d\d-\d\d-\d\d · REQ-1 · FN-2\n/);
  assert.match(fs.readFileSync(path.join(ws, 'ai-docs/README.md'), 'utf8'), /\| 조사\/ \| 조사 \|\n\| \[외부 문서\/\]\(%EC/);
  r = lib('add', 'https://www.w3.org/TR/WCAG22/', '--to', '조사', '--summary', 'WCAG 2.2 원문');
  assert.match(r.stdout, /요약」 절을 채운다/);
  assert.ok(fs.existsSync(path.join(ws, 'ai-docs/조사/www.w3.org-TR-WCAG22.md')));
  assert.strictEqual(lib('add', 'https://www.w3.org/TR/WCAG22/', '--to', '조사', '--summary', 'x').status, 1, '같은 것은 덮지 않음');
  fs.writeFileSync(path.join(ws, 'workspace.json'), '{"project":{"name":"x"},"repos":[],"packs":["core"],"vars":{"library":{"maxMB":"0.000001"}}}');
  put('in/큰.xlsx', 'xxxxxxxxxxxx');
  r = lib('add', 'in/큰.xlsx', '--to', '받은자료', '--summary', '단가표', '--people');
  assert.match(r.stdout, /복사하지 않았습니다/);
  assert.ok(!fs.existsSync(path.join(ws, 'docs-site/자료실/받은자료/큰.xlsx')) && /git 에 넣지 않음/.test(fs.readFileSync(path.join(ws, 'docs-site/자료실/받은자료/큰.xlsx.md'), 'utf8')));
  assert.strictEqual(lib('add', 'in/메모.md').status, 1, '폴더 · 요약 없으면 거절');

  // 훅: 웹 검색 · 주소 · 조사 요청 때 먼저 알림, 같은 자료는 한 번
  assert.match(hook({ hook_event_name: 'PreToolUse', tool_name: 'WebSearch', tool_input: { query: 'WCAG 2.2 접근성 기준' } }), /이미 모은 자료가 있다.*ai-docs\/조사\/접근성\.md/);
  assert.strictEqual(hook({ hook_event_name: 'PreToolUse', tool_name: 'WebSearch', tool_input: { query: 'WCAG 2.2 접근성 기준' } }), '', '같은 세션 같은 자료는 다시 안 알림');
  assert.match(hook({ hook_event_name: 'PreToolUse', tool_name: 'WebFetch', tool_input: { url: 'https://pg.example.com/docs/fee' } }), /결제\.md \(낡음\)/);
  assert.match(hook({ session_id: 'r2', hook_event_name: 'UserPromptSubmit', prompt: '정산 요구사항 기준 조사해줘' }), /요구사항정의서\.pdf\.md/);
  assert.strictEqual(hook({ session_id: 'r3', hook_event_name: 'UserPromptSubmit', prompt: '정산 요구사항 고쳐줘' }), '', '조사 요청이 아니면 안 봄');
} finally {
  fs.rmSync(ws, { recursive: true, force: true });
}
console.log('refdocs.test.js OK');
