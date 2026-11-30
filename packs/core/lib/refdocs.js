// 참고 자료 찾기 · 넣기: AI 자료(ai-docs/) · 사람 자료실(docs-site/자료실/)을 한 번에 본다. 쓰는 곳: bin/refdocs.js · hooks/library-first.js
/*
 * 자료 = md · txt 는 본문까지, 그 밖의 파일(PDF · 엑셀 · 그림 …)은 이름과 짝 설명 파일(<이름>.md)로 찾는다
 * 머리 줄 = 처음 6줄 안의 「요약 · 날짜(YYYY-MM-DD) · 관련 ID」 (ai-docs/README.md 규칙). 「낡음」 이 있으면 낡은 자료로 표시
 */
'use strict';
const fs = require('fs');
const path = require('path');

const AREAS = [
  { key: 'ai', dir: 'ai-docs', label: 'AI 자료' },
  { key: 'people', dir: path.join('docs-site', '자료실'), label: '자료실' },
];
const TEXT = /\.(md|markdown|txt|csv|json|ya?ml|html?)$/i;
const SKIP = /^(readme\.md|_template\.md)$/i;
const DATE_RE = /\b20\d\d-\d\d-\d\d\b/;
const MAX_READ = 512 * 1024;
// 검색어에서 뺄 말 (요청 말투 · 뜻 없는 말)
const STOP = new Set(['조사', '조사해', '조사해줘', '찾아', '찾아봐', '찾아줘', '검색', '검색해', '해줘', '해', '좀', '관련', '자료', '내용', '정리', '정리해', '정리해줘', '있나', '있어', '있는지', '어떻게', '뭐', '무엇', '알려줘', '알려', '대한', '대해', '그리고', '이거', '그거', '우리', '하는', '하고', '위한', '위해', '봐줘', '보고', '리서치', '참고', '문서', 'the', 'a', 'an', 'of', 'for', 'and', 'to', 'in', 'on', 'how', 'what', 'research', 'find', 'search']);
const PARTICLE = /(으로|에서|에게|까지|부터|처럼|이랑|하고|은|는|이|가|을|를|에|의|도|로|과|와|랑)$/;

/** 검색어 → 낱말 목록 (조사 떼고, 뜻 없는 말 빼고, 2자 이상) */
function terms(q) {
  const out = [];
  for (let t of String(q || '').toLowerCase().split(/[\s,.;:!?()[\]{}"'`“”‘’·/\\|]+/)) {
    if (!t) continue;
    if (/[가-힣]/.test(t) && t.length > 2) t = t.replace(PARTICLE, '');
    if (t.length < 2 || STOP.has(t) || /^\d+$/.test(t)) continue;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

function walk(dir, rel = '') {
  let list = [];
  let ents = [];
  try { ents = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return list; }
  for (const e of ents) {
    if (e.name.startsWith('.')) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) list = list.concat(walk(dir, r));
    else list.push(r);
  }
  return list;
}

/** 머리 줄: 처음 6줄 안의 날짜 있는 줄 (없으면 첫 제목 · 첫 줄) */
function headOf(text) {
  const lines = String(text).split('\n').slice(0, 6).map((l) => l.trim()).filter(Boolean);
  const dated = lines.find((l) => DATE_RE.test(l));
  const line = dated || lines.find((l) => /^#/.test(l)) || lines[0] || '';
  return line.replace(/^>\s*|^#+\s*/, '').trim();
}

/** 모든 자료 [{ area, label, rel(워크스페이스 기준), name, head, date, stale, text(본문, 글 파일만) }] */
function list(root) {
  const out = [];
  for (const a of AREAS) {
    const base = path.join(root, a.dir);
    for (const r of walk(base)) {
      const name = path.basename(r);
      if (SKIP.test(name)) continue;
      const file = path.join(base, r);
      let text = '';
      if (TEXT.test(name)) { try { const fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(Math.min(fs.fstatSync(fd).size, MAX_READ)); fs.readSync(fd, buf, 0, buf.length, 0); fs.closeSync(fd); text = buf.toString('utf8'); } catch { continue; } }
      const head = text ? headOf(text) : '';
      out.push({ area: a.key, label: a.label, rel: path.join(a.dir, r).split(path.sep).join('/'), name, head, date: (DATE_RE.exec(head) || [''])[0], stale: /낡음/.test(head), text });
    }
  }
  // 짝 설명 파일(<이름>.md)이 있는 원본 파일은 설명 파일 하나로 보인다
  const rels = new Set(out.map((x) => x.rel));
  return out.filter((x) => !rels.has(`${x.rel}.md`) && !rels.has(x.rel.replace(/\.[^./]+$/, '.md')) || TEXT.test(x.name));
}

/** 찾기 → [{ ...자료, score, hit(맞은 낱말 수), line(본문에서 맞은 줄) }] 맞은 낱말 수 · 점수 순 */
function find(root, q, { limit = 10, min } = {}) {
  const ts = terms(q);
  if (!ts.length) return [];
  const need = min || Math.max(1, Math.ceil(ts.length / 2));
  const res = [];
  for (const d of list(root)) {
    const name = d.rel.toLowerCase();
    const head = d.head.toLowerCase();
    const body = d.text.toLowerCase();
    let score = 0;
    let hit = 0;
    for (const t of ts) {
      const inName = name.includes(t);
      const inHead = head.includes(t);
      const n = body ? body.split(t).length - 1 : 0;
      if (inName || inHead || n) hit += 1;
      score += (inName ? 3 : 0) + (inHead ? 2 : 0) + Math.min(n, 3);
    }
    if (hit < need) continue;
    const line = (d.text.split('\n').find((l) => ts.some((t) => l.toLowerCase().includes(t)) && !DATE_RE.test(l)) || '').trim().slice(0, 120);
    res.push({ ...d, text: undefined, score: d.stale ? score / 2 : score, hit, line });
  }
  return res.sort((a, b) => b.hit - a.hit || b.score - a.score).slice(0, limit);
}

/** 주소가 이미 적힌 자료 (WebFetch 전) */
function findUrl(root, url) {
  const u = String(url || '').replace(/[#?].*$/, '').replace(/\/$/, '');
  if (!/^https?:\/\//.test(u)) return [];
  return list(root).filter((d) => d.text.includes(u)).map((d) => ({ ...d, text: undefined }));
}

module.exports = { AREAS, DATE_RE, TEXT, terms, list, find, findUrl, headOf };
