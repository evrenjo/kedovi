#!/usr/bin/env node
// 조사 전에 모은 자료부터: 웹 검색 · 주소 읽기 · 조사 요청 때 ai-docs/ · docs-site/자료실/ 에서 맞는 자료를 찾아 알린다. 막지 않는다. 항상 exit 0
/*
 * PreToolUse WebSearch (Claude Code): 검색어로 찾는다 · WebFetch: 그 주소가 적힌 자료
 * UserPromptSubmit (두 도구): 조사 · 리서치 · 찾아봐 · 자료 · 비교 · 기준 같은 말이 든 요청이면 요청 낱말로 찾는다
 * 같은 세션에서 알린 자료는 다시 알리지 않는다. 끄기: agents.enforce.libraryFirst off (kedovi team-mode enforce library off)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { readInput, run, root, note, context, safeId } = require('../lib/hook');
const { stateDir } = require('../lib/workspace');
const L = require('../lib/refdocs');

const RESEARCH = /(조사|리서치|research|찾아\s*봐|찾아\s*줘|알아\s*봐|자료|비교|기준|가이드|지침|표준|규격|사례|레퍼런스|reference|벤치마크|검토)/i;

function level(ROOT) {
  try { const kit = require(path.join(ROOT, 'bin', 'kit.js')); return (kit.resolveModels(ROOT, kit.loadWorkspace(ROOT)).enforce || {}).libraryFirst || 'warn'; } catch { return 'warn'; }
}

run(() => {
  const input = readInput();
  const ev = String(input.hook_event_name || '');
  const ROOT = root();
  if (level(ROOT) === 'off') return;
  if (!fs.existsSync(path.join(ROOT, 'ai-docs')) && !fs.existsSync(path.join(ROOT, 'docs-site', '자료실'))) return;
  const ti = input.tool_input || {};
  let hits = [];
  let why = '';
  if (ev === 'PreToolUse' && /WebSearch/.test(input.tool_name || '')) { hits = L.find(ROOT, ti.query, { limit: 5 }); why = `검색 「${String(ti.query || '').slice(0, 60)}」`; }
  else if (ev === 'PreToolUse' && /WebFetch/.test(input.tool_name || '')) { hits = L.findUrl(ROOT, ti.url).slice(0, 3); why = '이 주소'; }
  else if (ev === 'UserPromptSubmit' && !input.agent_id && RESEARCH.test(String(input.prompt || ''))) { hits = L.find(ROOT, input.prompt, { limit: 5, min: 2 }); why = '이 요청'; }
  else return;
  const f = path.join(stateDir(ROOT), `${safeId(input.session_id)}.library.json`);
  let seen = [];
  try { seen = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* 처음 */ }
  hits = hits.filter((h) => !seen.includes(h.rel));
  if (!hits.length) return;
  try { fs.writeFileSync(f, JSON.stringify([...seen, ...hits.map((h) => h.rel)].slice(-200))); } catch { /* 기록 실패 */ }
  const rows = hits.map((h) => `${h.rel}${h.stale ? ' (낡음)' : ''}${h.head ? `: ${h.head.slice(0, 80)}` : ''}`).join(' / ');
  const msg = `이미 모은 자료가 있다 (${why}): ${rows}. 먼저 읽고, 모자란 것만 새로 찾는다. 새로 조사한 것은 kedovi library add 로 남긴다 (찾기: kedovi library find <말>)`;
  if (ev === 'PreToolUse') note(msg);
  else context(msg);
});
