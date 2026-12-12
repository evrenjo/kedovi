// 수정 커밋 추적: fix 커밋이 고친 줄을 처음 넣은 커밋(원인 커밋)을 찾고, 그 커밋이 수정 전에 이미 배포 브랜치에 있었는지 본다. 의존성 없음 (git 만)
/*
 * 쓰는 곳: kedovi defects trend (기간 집계) · kedovi defects draft (배포 뒤 수정의 결함 기록 초안) · hooks/spec-commit.js (fix 커밋 전 알림) · hooks/hot-file.js (자주 고치는 파일)
 * 원인 커밋 = fix 가 지우거나 바꾼 줄을 그 부모 커밋에서 git blame 해 가장 많이 나온 커밋. 줄을 더하기만 한 곳은 바로 앞줄을 본다.
 *   추정이다: 줄을 옮기기만 한 커밋 · 서식 정리 커밋이 원인으로 잡힐 수 있다. 시험 · 잠금 파일 · 문서는 보지 않는다.
 * 배포 뒤 수정 = 원인 커밋이 수정 시각의 배포 브랜치 끝에 이미 들어 있었다.
 * 배포 브랜치: opts.deployRef → vars.defects.deployBranch → origin/deploy · production · release · main · master 중 있는 것 (원격이 없으면 같은 이름의 로컬 브랜치)
 */
'use strict';
const { spawnSync } = require('child_process');

const FIX = /^(?:fix|hotfix|bugfix)(?:\([^)]*\))?!?\s*:|^fix\b/i;
const SKIP_FILE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|go\.sum)$|\.(md|mdx|txt|lock|snap|svg|png|jpe?g|gif|ico|pdf|min\.js|map)$/i;
const TEST_FILE = /(^|\/)(tests?|__tests__|e2e|cypress|playwright|fixtures?)\/|[._-](test|spec)\.[a-z]+$|(Test|Tests|IT)\.(java|kt|cs)$|_test\.(go|py|dart)$|(^|\/)test_[^/]*\.py$/;
// 제목 · 바뀐 파일로 가리는 원인 분류 (위에서부터 먼저 맞는 것). 사람이 읽고 고칠 초안이다
const CATEGORIES = [
  ['날짜 경계', /날짜|자정|거래일|영업일|휴일|월말|시간대|timezone|\btz\b|utc|kst|date|어제|내일/i],
  ['동시 실행 · 재시도', /동시|경합|경쟁|race|\b락\b|lock|재시도|retry|deadlock|교착|중복\s*(?:실행|요청|제출)|멱등|idempot|재시작|restart|타임아웃|timeout|시간\s*초과/i],
  ['외부 API 가정', /외부|연동|api\s*응답|응답\s*(?:형식|모양|필드)|upstream|provider|토큰\s*만료|rate.?limit|429|한도/i],
  ['빈 값 · 일부 실패', /null|undefined|\bnpe\b|빈\s*(?:값|목록|배열|문자)|없을\s*때|없으면|누락|일부|부분\s*실패|예외\s*처리|fallback|기본값/i],
  ['화면 배치', /배치|레이아웃|layout|잘림|잘리|겹침|겹치|넘침|overflow|좁은|폭|너비|반응형|responsive|줄바꿈|정렬|여백|간격|높이|breakpoint/i],
  ['화면 조작 · 접근성', /\besc\b|뒤로\s*가기|터치|포커스|focus|키보드|접근성|a11y|aria|스크롤|클릭|탭\s*이동|모달|닫기|드래그|제스처/i],
  ['정본과 다름', /정본|프로토타입|기획|시안|화면설계|스펙|spec\b|문구|라벨|버튼\s*위치/i],
];
const OTHER = '기타';

const git = (dir, args, max = 64) => {
  const r = spawnSync('git', ['-C', dir, '-c', 'core.quotePath=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: max * 1024 * 1024 });
  return r.status === 0 ? r.stdout : '';
};
const isFix = (subject) => FIX.test(String(subject || '').trim());

/** 분류 추정: 제목 먼저, 없으면 바뀐 파일 이름 */
function categorize(subject, files = []) {
  for (const [name, re] of CATEGORIES) if (re.test(subject)) return name;
  const ui = files.some((f) => /\.(css|scss|sass|less)$/i.test(f));
  if (ui) return '화면 배치';
  return OTHER;
}

/** 배포 브랜치 (없으면 '') */
function deployRef(dir, want) {
  const refs = (git(dir, ['for-each-ref', '--format=%(refname:short)', 'refs/remotes', 'refs/heads']) || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const has = (r) => refs.includes(r);
  if (want) return has(want) ? want : has(`origin/${want}`) ? `origin/${want}` : '';
  for (const b of ['deploy', 'production', 'prod', 'release', 'main', 'master']) { if (has(`origin/${b}`)) return `origin/${b}`; }
  for (const b of ['deploy', 'production', 'prod', 'release', 'main', 'master']) { if (has(b)) return b; }
  return '';
}

/** unified=0 diff → [{ file, start, count }] (부모 쪽 줄 범위. 더하기만 한 곳은 바로 앞줄 한 줄) */
function oldRanges(diff) {
  const out = [];
  let file = '';
  for (const line of String(diff).split('\n')) {
    const f = /^--- (?:a\/(.*)|\/dev\/null)$/.exec(line);
    if (f) { file = f[1] || ''; continue; }
    const h = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/.exec(line);
    if (!h || !file || SKIP_FILE.test(file) || TEST_FILE.test(file)) continue;
    const start = Number(h[1]);
    const count = h[2] === undefined ? 1 : Number(h[2]);
    if (count > 0) out.push({ file, start, count });
    else if (start > 0) out.push({ file, start, count: 1 });
  }
  return out;
}

/** 줄 범위들을 rev 에서 blame → 가장 많이 나온 커밋 { sha, lines } (없으면 null). 첫 커밋은 ^ 가 붙고 39자로 나온다 */
function blameTop(dir, rev, ranges, limit = 40) {
  const votes = new Map();
  for (const r of ranges.slice(0, limit)) {
    const out = git(dir, ['blame', '-l', '-s', '-w', '-L', `${r.start},${r.start + r.count - 1}`, rev, '--', r.file]);
    for (const l of out.split('\n')) { const m = /^\^?([0-9a-f]{39,40})\b/.exec(l); if (m) votes.set(m[1], (votes.get(m[1]) || 0) + 1); }
  }
  let best = null;
  for (const [sha, lines] of votes) if (!best || lines > best.lines) best = { sha, lines };
  return best;
}

const meta = (dir, sha) => { const [h, date, subject] = git(dir, ['show', '-s', '--format=%H%x09%cI%x09%s', sha]).trim().split('\t'); return h ? { sha: h, date, subject: subject || '' } : null; };

/** fix 커밋 하나 → { sha, date, subject, files, cause: { sha, date, subject, isFix } | null, afterDeploy } */
function traceCommit(dir, sha, ref) {
  const me = meta(dir, sha);
  if (!me) return null;
  const diff = git(dir, ['show', '--format=', '-U0', '--no-color', '--no-ext-diff', sha]);
  const files = [...new Set([...diff.matchAll(/^\+\+\+ b\/(.*)$/gm)].map((m) => m[1]))];
  const top = blameTop(dir, `${sha}^`, oldRanges(diff));
  const cause = top ? meta(dir, top.sha) : null;
  let afterDeploy = false;
  if (cause && ref) {
    const tip = git(dir, ['rev-list', '-1', '--first-parent', `--before=${me.date}`, ref]).trim();
    afterDeploy = !!tip && tip !== sha && spawnSync('git', ['-C', dir, 'merge-base', '--is-ancestor', cause.sha, tip]).status === 0;
  }
  return { ...me, files, cause: cause ? { ...cause, isFix: isFix(cause.subject) } : null, afterDeploy, category: categorize(me.subject, files) };
}

/**
 * 기간 집계. opts { days = 14, deployRef, now }
 * 반환 { days, deployRef, commits, fixes: [traceCommit…], traced, afterDeploy, fixOfFix, byCategory: [{ category, fixes, afterDeploy }] }
 */
function trend(dir, opts = {}) {
  const days = Number(opts.days) > 0 ? Number(opts.days) : 14;
  const ref = opts.deployRef === undefined ? deployRef(dir) : opts.deployRef;
  const log = git(dir, ['log', '--no-merges', `--since=${days}.days.ago`, '--format=%H%x09%s']).split('\n').filter(Boolean).map((l) => { const i = l.indexOf('\t'); return { sha: l.slice(0, i), subject: l.slice(i + 1) }; });
  const fixes = log.filter((c) => isFix(c.subject)).map((c) => traceCommit(dir, c.sha, ref)).filter(Boolean);
  const traced = fixes.filter((f) => f.cause);
  const cats = new Map();
  for (const f of fixes) { const c = cats.get(f.category) || { category: f.category, fixes: 0, afterDeploy: 0 }; c.fixes += 1; if (f.afterDeploy) c.afterDeploy += 1; cats.set(f.category, c); }
  return { days, deployRef: ref, commits: log.length, fixes, traced: traced.length, afterDeploy: traced.filter((f) => f.afterDeploy).length, fixOfFix: traced.filter((f) => f.cause.isFix).length, byCategory: [...cats.values()].sort((a, b) => b.fixes - a.fixes) };
}

/** 커밋하려는 변경(스테이징)의 원인 커밋. fix 커밋 전 알림용. { cause, afterDeploy } | null */
function traceStaged(dir, ref = deployRef(dir)) {
  const diff = git(dir, ['diff', '--cached', '-U0', '--no-color', '--no-ext-diff']);
  const top = blameTop(dir, 'HEAD', oldRanges(diff), 20);
  const cause = top ? meta(dir, top.sha) : null;
  if (!cause) return null;
  const tip = ref ? git(dir, ['rev-parse', ref]).trim() : '';
  return { cause: { ...cause, isFix: isFix(cause.subject) }, afterDeploy: !!tip && spawnSync('git', ['-C', dir, 'merge-base', '--is-ancestor', cause.sha, tip]).status === 0 };
}

/** 최근 days 일 동안 이 파일을 고친 fix 커밋 수 */
function fixCount(dir, file, days = 14) {
  return git(dir, ['log', '--no-merges', `--since=${days}.days.ago`, '--format=%s', '--', file]).split('\n').filter((s) => isFix(s)).length;
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

module.exports = { FIX, CATEGORIES, OTHER, isFix, categorize, deployRef, oldRanges, blameTop, traceCommit, trend, traceStaged, fixCount, pct };
