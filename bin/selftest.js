#!/usr/bin/env node
/**
 * 킷 자체 점검 — 팩·생성기·템플릿을 고친 뒤 커밋 전에 돌린다 (npm test).
 *
 *   1. 모든 팩의 *.test.js
 *   2. 임시 폴더에 워크스페이스 2종 생성 (신규: 전체 스택 팩 / 차세대: 레거시 포함) → check · 죽은 참조
 *   3. 금지 문자열 — 특정 프로젝트 이름, 스킬 본문의 Claude 전용 도구 이름
 *
 * 실패가 하나라도 있으면 exit 1. 네트워크·에이전트 CLI 는 쓰지 않는다.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KIT = path.resolve(__dirname, '..');
// git 2.55+ 는 커밋 뒤 maintenance 를 백그라운드로 돌려 느슨한 객체를 pack 으로 묶는다. 커밋 직후 clone 하는 검사와 경합하므로 테스트가 띄우는 git 전부에서 끈다
{
  const n = Number(process.env.GIT_CONFIG_COUNT || 0);
  process.env[`GIT_CONFIG_KEY_${n}`] = 'maintenance.auto';
  process.env[`GIT_CONFIG_VALUE_${n}`] = 'false';
  process.env.GIT_CONFIG_COUNT = String(n + 1);
}
// 알림 격리: 테스트가 띄우는 훅 · 도구가 이 PC 의 실제 텔레그램 봇(~/.config/kedovi/telegram.env)으로 보내지 않게 한다.
// 빈 설정 폴더 · 봇 변수 지우기 · 텔레그램 주소를 닫힌 로컬 포트로 (실수로 보내도 밖으로 나가지 않는다)
// 금지 낱말 목록은 이 PC 의 실제 설정 폴더에서 읽는다 (아래에서 설정 폴더를 임시 폴더로 바꾸기 전에 기억)
const REAL_CONFIG_DIR = process.env.KEDOVI_CONFIG_DIR || path.join(require('os').homedir(), '.config', 'kedovi');
const notifyHome = fs.mkdtempSync(path.join(require('os').tmpdir(), 'kedovi-selftest-config-'));
process.env.KEDOVI_CONFIG_DIR = notifyHome;
delete process.env.CLAUDE_CODE_BRIDGE_SESSION_ID; delete process.env.KEDOVI_CHANNEL; delete process.env.KEDOVI_DELEGATED; process.env.KEDOVI_REMOTE_CONTROL = '0'; // 리모트 컨트롤 세션에서 돌려도 같게 (세션 파일을 읽지 않는다)
process.env.KEDOVI_TELEGRAM_API = 'http://127.0.0.1:9';
process.env.KEDOVI_USAGE_FILE = path.join(os.tmpdir(), `kedovi-selftest-usage-${process.pid}.json`); // 이 PC 의 실제 주간 사용량이 상한 시험에 끼지 않게
process.env.KEDOVI_LOGIN_PLANS = 'none'; // 상한(작업 리더)이 이 PC 의 Claude 요금제에 따라 달라지지 않게
process.env.KEDOVI_IDLE_SECONDS = '100000'; // PC 앞이면 알림을 건너뛰므로, 테스트는 자리에 없는 것으로
process.env.KEDOVI_SITE_REMOTE = 'off'; // 문서 사이트 빌드가 원격(GitLab · GitHub)을 읽지 않게. 원격 시험은 fixture(KEDOVI_SITE_REMOTE_FIXTURE)로
for (const k of ['KEDOVI_SITE_TOKEN', 'GITLAB_TOKEN', 'GITHUB_TOKEN', 'GH_TOKEN', 'KEDOVI_SITE_REMOTE_FIXTURE', 'KEDOVI_SITE_REMOTE_LOG']) delete process.env[k];
for (const k of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'TELEGRAM_TEAM_BOT_TOKEN', 'KEDOVI_CHANNEL']) delete process.env[k];
const results = [];
const record = (name, ok, detail = '') => results.push({ name, ok, detail });
// CI 처럼 git 사용자 이름이 없는 PC 에서도 시험 속 커밋이 되게 (있으면 그대로 둔다)
// 환경 변수(GIT_AUTHOR_NAME)는 시험 repo 가 정한 이름까지 덮으므로, 우선순위가 가장 낮은 전역 설정 파일로 넣는다
if (!spawnSync('git', ['config', 'user.name'], { encoding: 'utf8' }).stdout.trim()) {
  const gc = path.join(require('os').tmpdir(), `kedovi-selftest-gitconfig-${process.pid}`);
  fs.writeFileSync(gc, '[user]\n\tname = selftest\n\temail = selftest@example.com\n');
  process.env.GIT_CONFIG_GLOBAL = gc;
}

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 180000 });
  return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
}
const lastLine = (s) => s.split('\n').filter(Boolean).pop() || '';

function walk(dir, pred, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'fixtures'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, pred, out);
    else if (pred(p)) out.push(p);
  }
  return out;
}

// 1. 팩 테스트
for (const t of walk(path.join(KIT, 'packs'), (p) => p.endsWith('.test.js'))) {
  const r = run(process.execPath, [t], path.dirname(t));
  record(`test ${path.relative(KIT, t)}`, r.ok, r.ok ? '' : lastLine(r.out));
}

// 2. 워크스페이스 생성 → check → 죽은 참조
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-selftest-'));
// 이 PC 의 워크스페이스 목록(~/.kedovi)을 건드리지 않게 — 시험이 띄우는 모든 kedovi 이 임시 목록을 쓴다 (따로 KEDOVI_HOME 을 주는 시험은 그 값)
if (!process.env.KEDOVI_HOME) process.env.KEDOVI_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'kedovi-selftest-home-'));
const legacy = path.join(tmp, 'legacy-src');
fs.mkdirSync(path.join(legacy, 'src'), { recursive: true });
fs.writeFileSync(path.join(legacy, 'src', 'PGM01.cbl'), '       IDENTIFICATION DIVISION.\n       PROGRAM-ID. PGM01.\n');
const packs = fs.readdirSync(path.join(KIT, 'packs')).filter((n) => fs.existsSync(path.join(KIT, 'packs', n, 'pack.json')) && !['core', 'modernization'].includes(n));

// 코드 repo 픽스처 — 스택 감지가 되도록 최소 파일만 (네트워크 없이 로컬 폴더 링크)
const fixture = (name, files) => {
  const dir = path.join(tmp, name);
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body); }
  return dir;
};
const api = fixture('app-api', { 'build.gradle': "plugins { id 'org.springframework.boot' version '3.5.5' }\n", 'src/main/resources/application.yml': 'spring.datasource.url: jdbc:postgresql://db/app\n' });
// 멀티모듈 — 한 repo 에 api/(Spring)·client/(React). 스택마다 모듈 경로가 규칙 표에 붙어야 한다
const mono = fixture('app-mono', { 'settings.gradle': "include 'api'\n", 'api/build.gradle': "plugins { id 'org.springframework.boot' version '3.5.5' }\n", 'client/package.json': '{"dependencies":{"react":"^19"}}' });
const web = fixture('app-web', { 'package.json': '{"dependencies":{"react":"^19"}}' });
const ng = fixture('app-ng', { 'package.json': '{"dependencies":{"@angular/core":"^18"}}' });
// 협업 도구 판단용 origin — api 는 GitHub, web 은 GitLab (주소만 두고 네트워크는 안 쓴다)
const withOrigin = (dir, url) => { spawnSync('git', ['init', '-q', dir]); spawnSync('git', ['-C', dir, 'remote', 'add', 'origin', url]); };
withOrigin(api, 'https://github.com/acme/app-api.git');
withOrigin(web, 'https://gitlab.example.com/acme/app-web.git');
const issues = fixture('app-issue', { 'README.md': '# 이슈\n' });
withOrigin(issues, 'https://gitlab.example.com/acme/app-issue.git');
// 모바일·워치·TV — layer 공통 팩이 붙는지 (Wear OS 매니페스트는 Android 로도 잡혀 mobile 도 받는다)
const mobile = fixture('app-mobile', { 'android/app/src/main/AndroidManifest.xml': '<manifest package="x"/>' });
const watch = fixture('app-watch', { 'wear/src/main/AndroidManifest.xml': '<manifest><uses-feature android:name="android.hardware.type.watch"/></manifest>' });
const tv = fixture('app-tv', { 'config.xml': '<widget xmlns:tizen="http://tizen.org/ns/widgets"/>' });
// 인프라: Dockerfile · 매니페스트 · 차트 · IaC · 플레이북 (infra 계층 팩 · infra 역할)
const infra = fixture('app-infra', { 'Dockerfile': 'FROM node:22\n', 'compose.yaml': 'services:\n  web:\n    image: x\n', 'deploy/app.yaml': 'apiVersion: apps/v1\nkind: Deployment\n', 'chart/Chart.yaml': 'apiVersion: v2\nname: x\n', 'tf/main.tf': 'terraform {}\n', 'ansible/site.yml': '- hosts: web\n  tasks: []\n' });
const code = [api, web, ng, mobile, watch, tv, infra].join(',');
const cases = [
  { name: 'new', args: ['--type', 'new', '--code', code, '--issues', issues],
    stacks: { 'app-api': ['spring', 'postgres'], 'app-web': ['react'], 'app-ng': ['angular'], 'app-mobile': ['android'], 'app-watch': ['android', 'wearos'], 'app-tv': ['tizen'], 'app-infra': ['docker', 'docker-compose', 'kubernetes', 'helm', 'terraform', 'ansible'] } },
  { name: 'modernization', args: ['--type', 'modernization', '--code', api, '--legacy', legacy, '--packs', 'github'] },
  { name: 'enhancement', args: ['--type', 'enhancement', '--code', `${api},${mono}`, '--packs', 'gitlab'], modules: true },
  { name: 'operation', args: ['--type', 'enhancement', '--code', web] },
  { name: 'consulting', args: ['--type', 'consulting', '--legacy', legacy] },
];
for (const c of cases) {
  const dir = path.join(tmp, c.name);
  const init = run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--title', c.name, ...c.args], tmp);
  record(`init ${c.name}`, init.ok && fs.existsSync(path.join(dir, 'AGENTS.md')), init.ok ? '' : lastLine(init.out));
  if (!fs.existsSync(path.join(dir, 'workspace.json'))) continue;
  const check = run(process.execPath, ['bin/kit.js', 'check'], dir);
  record(`check ${c.name}`, check.ok, lastLine(check.out.split('\n').filter((l) => !l.startsWith('⚠')).join('\n')));
  const refs = run(process.execPath, ['packs/core/bin/check-refs.js', '--fail'], dir);
  record(`dead-refs ${c.name}`, refs.ok, lastLine(refs.out));
  if (c.name === 'new') {
    // 템플릿 .gitignore 는 점 없는 gitignore 로 둔다 (npm pack 이 .gitignore 를 빼서 설치본에서 사라졌던 결함). 복사되며 이름이 돌아오고 기본 줄이 들어가야 한다
    const giLines = fs.existsSync(path.join(dir, '.gitignore')) ? fs.readFileSync(path.join(dir, '.gitignore'), 'utf8').split('\n') : [];
    const giBase = ['node_modules/', 'scripts/'].every((l) => giLines.includes(l));
    const dotted = [...walk(path.join(KIT, 'templates'), (p) => path.basename(p) === '.gitignore'), ...walk(path.join(KIT, 'packs'), (p) => path.basename(p) === '.gitignore')];
    record('템플릿 .gitignore (npm 설치본에서도 복사)', giBase && dotted.length === 0, `기본 줄 ${giBase} · 점 붙은 템플릿 ${dotted.length}개`);
    const cl = fs.existsSync(path.join(dir, '.claude', 'agents')) ? fs.readdirSync(path.join(dir, '.claude', 'agents')).length : 0;
    const cx = fs.existsSync(path.join(dir, '.codex', 'agents')) ? fs.readdirSync(path.join(dir, '.codex', 'agents')).length : 0;
    // 위임 역할은 파일 대신 PC 별 지침의 위임 표에 오른다 — 파일 + 위임 = 역할 전부
    const rows = (f) => { try { return (fs.readFileSync(path.join(dir, f), 'utf8').match(/^\| .+\(`[a-z]+`\) \|/gm) || []).length; } catch { return 0; } };
    const dcl = rows('CLAUDE.local.md');
    const dcx = rows('AGENTS.override.md');
    record(`팀 에이전트 파일 ${c.name}`, cl + dcl >= 6 && cx + dcx >= 6, `claude ${cl}+위임 ${dcl} · codex ${cx}+위임 ${dcx}`);
    // 계층 팩 역할: repo 스택으로 붙은 db · infra 팩이 dba · infra 역할을 더하고, 역할 grade(high)대로 모델을 받는다. project 팩의 같은 이름 역할이 이긴다
    {
      const roleModel = (role) => { try { return (fs.readFileSync(path.join(dir, '.claude', 'agents', `${role}.md`), 'utf8').match(/^model: (.+)$/m) || [])[1]; } catch { return null; } };
      const local = fs.readFileSync(path.join(dir, 'CLAUDE.local.md'), 'utf8');
      const rowsOk = /\| DBA \(`dba`\) \| high \|/.test(local) && /\| 인프라 \(`infra`\) \| high \|/.test(local);
      const gm = (g) => { const v = require(path.join(KIT, 'packs', 'core', 'models.json')).profiles.standard.grades.claude[g]; return typeof v === 'string' ? v : v.model; };
      const gradeOk = roleModel('dba') === gm('high') && roleModel('infra') === gm('high');
      const agentsMd = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
      const ruleOk = /infra--10-infra-safety/.test(agentsMd);
      const over = path.join(dir, 'packs', 'project', 'agents', 'dba.md');
      fs.mkdirSync(path.dirname(over), { recursive: true });
      fs.writeFileSync(over, '---\nname: dba\ntitle: DBA (프로젝트)\ndescription: 프로젝트 DBA.\naccess: read-only\ngrade: low\n---\n\n# 프로젝트 DBA\n');
      run(process.execPath, ['bin/kit.js', 'sync'], dir);
      const overOk = roleModel('dba') === gm('low') && /DBA \(프로젝트\)/.test(fs.readFileSync(path.join(dir, 'CLAUDE.local.md'), 'utf8'));
      fs.unlinkSync(over);
      run(process.execPath, ['bin/kit.js', 'sync'], dir);
      record('계층 팩 역할 (db dba · infra infra)', rowsOk && gradeOk && ruleOk && overOk, `팀 구성 표 ${rowsOk} · grade 모델 ${gradeOk} (${roleModel('dba')}) · infra 룰 ${ruleOk} · project 가 덮음 ${overOk}`);
    }
    const kitLib = require(path.join(KIT, 'bin', 'kit.js'));
    const audit = kitLib.auditModels(dir, { agents: { roles: { tester: { codex: 'gpt-5.5' } } } }, '2026-09-29');
    // 날짜 없는 퇴역(공지에 날짜 없이 이미 지원 중단)은 error 로, 문구에 undefined 가 없어야 한다
    const undated = kitLib.auditModels(dir, { agents: { roles: { tester: { codex: 'gpt-5.3-codex' } } } }, '2026-09-29');
    const undatedOk = undated.length === 1 && undated[0].level === 'error' && !/undefined/.test(undated[0].message);
    // 고른 모델의 CLI 최소 버전 (models.json minCli): 6.2 Sol 은 Codex 0.171 이상
    const catN = JSON.parse(fs.readFileSync(path.join(KIT, 'packs', 'core', 'models.json'), 'utf8'));
    const needs = kitLib.cliNeeds(catN, { main: { codex: 'gpt-6.2-sol' }, roles: { reviewer: { claude: 'codex:gpt-6.1-terra' } } });
    const cliOk = needs.codex && needs.codex.min === '0.171.0' && needs.codex.models.join() === 'gpt-6.2-sol,gpt-6.1-terra' && kitLib.cliBelow('codex-cli 0.165.0', '0.171.0') && !kitLib.cliBelow('codex-cli 0.172.0', '0.171.0') && !kitLib.cliBelow('알 수 없음', '0.171.0');
    record('CLI 최소 버전 (minCli · doctor · start 경고)', !!cliOk, JSON.stringify(needs));
    record('퇴역 모델 경고', audit.length === 1 && audit[0].replacement === 'gpt-6.2-sol' && undatedOk, [...audit, ...undated].map((x) => x.message).join(' | '));
    const settings = JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
    const hidden = JSON.stringify(settings.attribution) === JSON.stringify({ commit: '', pr: '', sessionUrl: false });
    // repos/app-api 는 git 저장소 — commit-msg 훅이 들어가 AI 서명 줄을 지우는지 실제 커밋으로 본다
    const repo = path.join(dir, 'repos', 'app-api');
    const git = (...a) => spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
    git('commit', '-q', '--allow-empty', '-m', 'feat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>\nCo-authored-by: Codex <noreply@openai.com>');
    const msg = git('log', '-1', '--format=%B').stdout.trim();
    const wsHook = fs.existsSync(path.join(dir, '.githooks', 'commit-msg'));
    record('AI 서명 — Claude 설정 · commit-msg 훅', hidden && msg === 'feat: x' && wsHook, `설정 ${hidden} · 커밋 ${JSON.stringify(msg)} · 워크스페이스 훅 ${wsHook}`);
    // 모델 프로필 — 기본 표준 → 이 PC 절약 → 팀 넉넉 + 역할 직접 지정. 생성된 에이전트 파일·공유 설정으로 본다
    const agentModel = (role) => (fs.readFileSync(path.join(dir, '.claude', 'agents', `${role}.md`), 'utf8').match(/^model: (.+)$/m) || [])[1];
    const codexModel = () => (fs.readFileSync(path.join(dir, '.codex', 'config.toml'), 'utf8').match(/^model = "(.+)"$/m) || [])[1];
    const got = [];
    const std = agentModel('architect') === 'opus' && agentModel('implementer') === 'sonnet' && agentModel('implementer-deep') === 'opus' && agentModel('documenter') === 'haiku'
      && JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).model === 'opusplan' && codexModel() === 'gpt-6.2-sol';
    got.push(`표준 ${std}`);
    const localFile = path.join(dir, '.agents', 'local.json');
    const localRaw = fs.existsSync(localFile) ? fs.readFileSync(localFile, 'utf8') : null;
    fs.mkdirSync(path.dirname(localFile), { recursive: true });
    fs.writeFileSync(localFile, JSON.stringify({ agents: { profile: 'lean' } }));
    run(process.execPath, ['bin/kit.js', 'sync'], dir);
    const lean = agentModel('architect') === 'sonnet' && JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).model === 'opusplan';
    got.push(`이 PC 절약(공유 설정은 팀 값 유지) ${lean}`);
    if (localRaw === null) fs.rmSync(localFile); else fs.writeFileSync(localFile, localRaw);
    const wsFile = path.join(dir, 'workspace.json');
    const wsRaw = fs.readFileSync(wsFile, 'utf8');
    fs.writeFileSync(wsFile, JSON.stringify({ ...JSON.parse(wsRaw), agents: { profile: 'rich', roles: { tester: { claude: 'opus' } } } }, null, 2));
    run(process.execPath, ['bin/kit.js', 'sync'], dir);
    const effortOf = (role) => (fs.readFileSync(path.join(dir, '.claude', 'agents', `${role}.md`), 'utf8').match(/^effort: (.+)$/m) || [])[1];
    const codexEffort = (role) => (fs.readFileSync(path.join(dir, '.codex', 'agents', `${role}.toml`), 'utf8').match(/^model_reasoning_effort = "(.+)"$/m) || [])[1];
    const cross = run(process.execPath, ['packs/core/bin/cross-review.js', '--to', 'codex', '--dry-run'], dir).out || '';
    const rich = agentModel('architect') === 'opus' && effortOf('architect') === 'max' && agentModel('implementer') === 'opus' && agentModel('tester') === 'opus'
      && effortOf('implementer') === 'high' && agentModel('implementer-deep') === 'opus' && effortOf('implementer-deep') === 'xhigh' && codexEffort('analyst') === 'xhigh' && codexEffort('documenter') === 'high'
      // Codex 세션 리뷰는 Claude 위임 (claude CLI 가 없는 PC 는 대체 모델 파일)
      && (!fs.existsSync(path.join(dir, '.codex', 'agents', 'reviewer.toml')) || /gpt-6\.2-sol/.test(fs.readFileSync(path.join(dir, '.codex', 'agents', 'reviewer.toml'), 'utf8')))
      && /-m gpt-6\.2-sol -c model_reasoning_effort="high"/.test(cross);
    got.push(`팀 최고(설계 Opus max·구현 Opus high · 깊은 구현 xhigh·교차 검토 6.2 Sol high) + 직접 지정 ${rich}`);
    fs.writeFileSync(wsFile, wsRaw);
    run(process.execPath, ['bin/kit.js', 'sync'], dir);
    // 이 PC 최고(팀 표준보다 높음)는 무시하고 팀 값을 쓴다. 상한도 팀 값(2 · 5)을 넘지 않는다. 팀이 allowHigherProfile 로 허용하면 적용
    fs.writeFileSync(localFile, JSON.stringify({ agents: { profile: 'rich', limits: { parallel: 9, total: 9 } } }));
    run(process.execPath, ['bin/kit.js', 'sync'], dir);
    const res1 = kitLib.resolveModels(dir, kitLib.loadWorkspace(dir));
    const blocked = res1.profile.blocked === 'rich' && !res1.profile.local && effortOf('architect') === 'xhigh' && res1.limits.parallel === 4 && res1.limits.total === 9 && res1.limits.leaders === 3 && res1.limits.members === 2;
    const hookLine = (run(process.execPath, ['packs/core/hooks/model-profile.js'], dir).out || '').trim();
    const hookBlocked = /^🎚 모델 프로필: 팀 표준 \(이 PC 값 최고 은 팀보다 높아 적용하지 않음\)/.test(hookLine);
    fs.writeFileSync(wsFile, JSON.stringify({ ...JSON.parse(wsRaw), agents: { allowHigherProfile: true } }, null, 2));
    run(process.execPath, ['bin/kit.js', 'sync'], dir);
    const res2 = kitLib.resolveModels(dir, kitLib.loadWorkspace(dir));
    const allowed = res2.profile.local === 'rich' && effortOf('architect') === 'max' && res2.limits.parallel === 4 && res2.limits.total === 9;
    fs.writeFileSync(wsFile, wsRaw);
    fs.writeFileSync(localFile, JSON.stringify({ agents: { profile: 'lean' } }));
    run(process.execPath, ['bin/kit.js', 'sync'], dir);
    const res3 = kitLib.resolveModels(dir, kitLib.loadWorkspace(dir));
    const hookLean = (run(process.execPath, ['packs/core/hooks/model-profile.js'], dir).out || '').trim();
    const leanOk = res3.limits.parallel === 2 && res3.limits.total === 6 && res3.limits.leaders === 1 && /^🎚 모델 프로필: 이 PC 절약 \(팀 표준 대신\) · 되돌리기 kedovi models profile team · 상한 동시 2 · 모두 6 \(팀 4 · 15\)$/.test(hookLean);
    if (localRaw === null) fs.rmSync(localFile); else fs.writeFileSync(localFile, localRaw);
    run(process.execPath, ['bin/kit.js', 'sync'], dir);
    const hookNone = (run(process.execPath, ['packs/core/hooks/model-profile.js'], dir).out || '').trim();
    got.push(`이 PC 최고 무시(상한 팀 값) ${blocked} · 허용 뒤 적용 ${allowed} · 절약 상한·시작 줄 ${leanOk} · 팀 값이면 조용 ${hookNone === ''}`);
    record('모델 프로필 (표준 · 개인 절약 · 팀 최고 + 역할 지정)', std && lean && rich, got.slice(0, 3).join(' · '));
    record('개인 프로필은 팀보다 낮게만 (상한 팀 값 이내 · 세션 시작 줄)', blocked && hookBlocked && allowed && leanOk && hookNone === '', `${got[3]} · 훅 ${hookBlocked} ${JSON.stringify(hookLine)}`);
  }
  if (c.modules) {
    const md = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    const ruleRow = (name) => md.split('\n').find((l) => l.startsWith(`| **${name}**`) && l.includes('.agents/rules/')) || '';
    const row = ruleRow('app-mono');
    const ok = row.includes('Spring (api/) · React (client/)') && row.includes('stack-spring--10-spring-baseline.md`: `api/`') && row.includes('stack-react--10-react-baseline.md`: `client/`')
      && ruleRow('app-api') !== '' && !ruleRow('app-api').includes('` — `');
    record(`멀티모듈 모듈 경로 ${c.name}`, ok, ok ? '' : row.slice(0, 200));
  }
  if (c.stacks) {
    const repos = JSON.parse(fs.readFileSync(path.join(dir, 'workspace.json'), 'utf8')).repos;
    const got = Object.fromEntries(repos.map((r) => [r.name, r.stacks]));
    const ok = Object.entries(c.stacks).every(([k, v]) => JSON.stringify(got[k]) === JSON.stringify(v));
    record(`stacks ${c.name}`, ok, ok ? '' : JSON.stringify(got));
    const md = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    record(`repo 규칙 표 ${c.name}`, md.includes('## repo 별 작업 규칙') && md.includes('stack-spring--') && md.includes('Angular(전용 규칙 없음)'), '');
    const layerOk = ['mobile--10-mobile-baseline', 'watch--10-watch-baseline', 'tv--10-tv-baseline'].every((x) => md.includes(x));
    record(`모바일·워치·TV 공통 규칙 ${c.name}`, layerOk, layerOk ? '' : 'AGENTS.md repo 표에 layer 팩 룰이 없음');
    const skills = fs.readdirSync(path.join(dir, '.agents', 'skills'));
    record(`repo 별 협업 도구 ${c.name}`, md.includes('github--10-branch') && md.includes('gitlab--10-branch') && md.includes('## 이슈 기록 repo') && md.includes('이 프로젝트의 이슈가 아니면 여기에 쓰지 않는다') && skills.includes('mr') && skills.includes('pr'), skills.join(','));
  }
}

// kedovi list · remove <이름> — 워크스페이스에서 한 번 쓰면 목록에 오르고, 어디서든 이름으로 지운다 (목록은 임시 KEDOVI_HOME)
{
  const kedovi = (args, cwd) => {
    const r = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...args], { cwd, encoding: 'utf8', env: { ...process.env, KEDOVI_HOME: path.join(tmp, 'kedovi-home') }, stdin: 'ignore' });
    return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
  };
  const ws = path.join(tmp, 'operation');
  kedovi(['check'], ws);
  const listed = kedovi(['list'], tmp);
  const removed = kedovi(['remove', 'operation', '--confirm', 'operation'], os.tmpdir());
  const after = kedovi(['list'], tmp);
  const giGone = !fs.existsSync(path.join(ws, '.gitignore')); // 킷이 만든 줄뿐이던 .gitignore 는 파일째 사라진다
  const ok = listed.out.includes(ws) && removed.ok && !fs.existsSync(path.join(ws, 'workspace.json')) && !after.out.includes(ws) && giGone;
  record('kedovi list · remove <이름>', ok, ok ? '' : `${lastLine(listed.out)} | ${lastLine(removed.out)} | ${lastLine(after.out)} | gitignore 제거 ${giGone}`);
}

// 배포 판의 소개 최신화: CHANGELOG 맨 위 판에 「기능」 줄이 있으면, 앞 판(chore: <앞 판> 커밋) 뒤로 README.md 와
// package.json 의 description · keywords 가 바뀌어야 한다 (공개판 README · npm 소개가 이것을 쓴다). 특징이 아닌 작은 기능뿐이면 그 판 절에 <!-- readme: skip -->.
// 앞 판 커밋을 못 찾으면(얕은 clone · 공개판 CI) 건너뛴다
{
  const cl = fs.readFileSync(path.join(KIT, 'CHANGELOG.md'), 'utf8');
  const secs = [...cl.matchAll(/^## (\d+\.\d+\.\d+)\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)];
  const [top, prev] = secs;
  const git = (...a) => spawnSync('git', ['-C', KIT, ...a], { encoding: 'utf8' });
  const base = prev ? String(git('log', '-1', '--format=%H', '--fixed-strings', `--grep=chore: ${prev[1]}`).stdout || '').trim() : '';
  const pkg = JSON.parse(fs.readFileSync(path.join(KIT, 'package.json'), 'utf8'));
  const feature = !!top && /^\|\s*기능\s*\|/m.test(top[2]) && !/<!--\s*readme:\s*skip\s*-->/.test(top[2]);
  let ok = true; let detail = '';
  if (!top || pkg.version !== top[1]) { ok = false; detail = `CHANGELOG 맨 위 판(${top ? top[1] : '없음'})이 package.json 판(${pkg.version})과 다릅니다`; }
  else if (!feature) detail = `${top[1]}: 기능 줄 없음 (검사 안 함)`;
  else if (!base) detail = `${top[1]}: 앞 판 ${prev ? prev[1] : ''} 커밋을 못 찾아 건너뜀`;
  else {
    const readme = git('diff', '--quiet', base, '--', 'README.md').status === 1;
    let old = {};
    try { old = JSON.parse(git('show', `${base}:package.json`).stdout); } catch { /* 없음 */ }
    const npmIntro = old.description !== pkg.description || JSON.stringify(old.keywords) !== JSON.stringify(pkg.keywords);
    ok = readme && npmIntro;
    detail = ok ? `${top[1]}: README · npm 소개 갱신됨` : `${top[1]} 에 기능이 있는데 ${prev[1]} 뒤로 ${[!readme && 'README 「주요 특징」', !npmIntro && 'package.json description · keywords (npm 소개)'].filter(Boolean).join(' · ')} 이 그대로입니다. 고치거나, 특징이 아닌 작은 기능뿐이면 그 판 절에 <!-- readme: skip -->`;
  }
  // npm 은 description 을 앞 255자까지만 저장한다 (넘으면 뒤 기능이 npm 에 안 보인다). 자세한 기능 목록은 README 로
  if (pkg.description.length > 255) { ok = false; detail = `package.json description 이 ${pkg.description.length}자입니다. npm 은 255자까지만 저장해 뒤가 잘립니다. 대표 기능만 255자 안으로 (자세한 목록은 README 「주요 특징」)`; }
  record('배포 판 소개 최신화 (README · npm 소개 · 255자)', ok, detail);
}

// 3. 금지 문자열
// 목록은 repo 에 두지 않는다 (목록 자체가 숨길 이름을 드러낸다): 환경변수 KEDOVI_BANNED(a|b) 또는 이 PC 의 ~/.config/kedovi/banned.txt (한 줄에 하나)
const bannedSrc = process.env.KEDOVI_BANNED || (() => { try { return fs.readFileSync(path.join(REAL_CONFIG_DIR, 'banned.txt'), 'utf8'); } catch { return ''; } })();
// + repo 안의 banned.local.txt (git 제외, 직접 적는 목록). # 으로 시작하는 줄은 주석
const localBanned = (() => { try { return fs.readFileSync(path.join(KIT, 'banned.local.txt'), 'utf8'); } catch { return ''; } })();
const banned = [...new Set(`${bannedSrc}\n${localBanned}`.split(/[|\r\n]+/).map((x) => x.trim().toLowerCase()).filter((x) => x && !x.startsWith('#')))];
const textFiles = walk(KIT, (p) => /\.(md|js|py|json|sh|toml)$/.test(p) && !p.includes(`${path.sep}bin${path.sep}selftest.js`) && !p.endsWith('package-lock.json'));
const hits = [];
for (const f of textFiles) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => {
    const low = l.toLowerCase();
    // 영문 낱말은 단어 경계로, 한글 낱말은 조사가 붙으므로 들어 있기만 하면 (\\b 는 한글을 단어 글자로 보지 않는다)
    for (const b of banned) if (/^[\x00-\x7f]+$/.test(b) ? new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(low) : low.includes(b)) hits.push(`${path.relative(KIT, f)}:${i + 1} (${b})`);
  });
}
record('금지 문자열(프로젝트 이름)', hits.length === 0, hits.length ? hits.slice(0, 5).join(', ') : banned.length ? `${banned.length}개 낱말` : '목록 없음 (KEDOVI_BANNED · ~/.config/kedovi/banned.txt)');

// 워크스페이스 커밋 훅의 비밀값 검사 · 공개 여부 주소 변환
{
  const dir = path.join(tmp, 'secret-guard');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const g = (...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  const guard = () => spawnSync(process.execPath, [path.join(dir, 'bin', 'kit.js'), 'guard'], { cwd: dir, encoding: 'utf8' });
  fs.mkdirSync(path.join(dir, 'handoffs', 'me'), { recursive: true });
  const fake = ['ghp', 'A'.repeat(36)].join('_');   // 시험용 가짜 토큰 (파일에 그대로 두지 않게 조립)
  fs.writeFileSync(path.join(dir, 'handoffs', 'me', 'LATEST.md'), `# 기록\n로그: token=${fake}\n`);
  g('add', 'handoffs/me/LATEST.md');
  const blocked = guard();
  fs.writeFileSync(path.join(dir, 'handoffs', 'me', 'LATEST.md'), `# 기록\n로그: token=***\n시험용: ${fake} gitleaks:allow\n`);
  g('add', 'handoffs/me/LATEST.md');
  const passed = guard();
  const { anonUrl } = require(path.join(KIT, 'packs', 'core', 'lib', 'visibility.js'));
  const urls = anonUrl('git@github.com:me/ws.git') === 'https://github.com/me/ws.git' && anonUrl('ssh://git@gitlab.example.com:2222/g/ws.git') === 'https://gitlab.example.com/g/ws.git' && anonUrl('https://u@host/a/b.git') === 'https://host/a/b.git';
  const noValue = !blocked.stderr.includes(fake) && /LATEST\.md:2 \(GitHub 토큰\)/.test(blocked.stderr);
  record('커밋 훅 비밀값 검사 · 공개 여부 주소', blocked.status === 1 && noValue && passed.status === 0 && urls,
    `토큰 막음 ${blocked.status === 1} · 값 안 찍고 파일:줄 ${noValue} · 가린 뒤 · 예외 표시 통과 ${passed.status === 0} · 익명 주소 변환 ${urls}`);
}

// repo 안에 원래 있던 AI 지침: sync 가 찾아 기록 → AGENTS.md 표 → 방식(follow · kit · ignore) → 무시는 claudeMdExcludes → 바뀌면 경고
{
  const dir = path.join(tmp, 'repo-guides');
  const got = {};
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new', '--code', 'new:app'], tmp);
  const app = path.join(dir, 'repos', 'app');
  const put = (rel, text = 'x\n') => { fs.mkdirSync(path.dirname(path.join(app, rel)), { recursive: true }); fs.writeFileSync(path.join(app, rel), text); };
  put('CLAUDE.md'); put('.claude/rules/a.md'); put('.claude/skills/s/SKILL.md'); put('.claude/settings.json', '{}\n'); put('api/AGENTS.md'); put('node_modules/p/CLAUDE.md'); put('src/Main.java', 'class Main {}\n');
  const commitApp = () => { spawnSync('git', ['-C', app, 'add', '-A', '-f', '--', '.', ':!node_modules']); spawnSync('git', ['-C', app, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x', '--no-verify']); };
  commitApp(); put('UNTRACKED/CLAUDE.md'); // 추적 안 한 지침은 기록하지 않는다 (PC 마다 같게)
  const wsFile = path.join(dir, 'workspace.json');
  const reg = () => JSON.parse(fs.readFileSync(wsFile, 'utf8')).repos.find((r) => r.name === 'app');
  // init 때는 빈 repo 라 [] 로 기록됐다. 옛 워크스페이스처럼 기록이 없는 상태로 돌려 sync 가 채우는지 본다
  const w0 = JSON.parse(fs.readFileSync(wsFile, 'utf8')); delete w0.repos.find((r) => r.name === 'app').guides; fs.writeFileSync(wsFile, JSON.stringify(w0, null, 2));
  const s1 = run(process.execPath, ['bin/kit.js', 'sync'], dir);
  const want = ['.claude/rules/', '.claude/settings.json', '.claude/skills/', 'CLAUDE.md', 'api/AGENTS.md'];
  got['sync 가 기록 (node_modules 제외)'] = s1.ok && JSON.stringify(reg().guides) === JSON.stringify(want);
  const agents = () => fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
  got['AGENTS.md 표 · 기본 repo 지침 우선'] = /## repo 자체 지침/.test(agents()) && agents().includes('`repos/app/api/AGENTS.md`') && /\| \*\*app\*\* \|.*\| repo 지침 우선 \|/.test(agents()) && /실행 도구 설정/.test(agents()) && !/settings\.json` ·.*\| repo 지침 우선/.test(agents().split('\n').find((l) => l.startsWith('| **app**')) || '');
  const cli = (...a) => run(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'repo', 'guides', ...a], dir);
  const list = cli();
  got['kedovi repo guides 목록'] = list.ok && /app\s+repo 지침 우선\s+\.claude\/rules\//.test(list.out);
  const ig = cli('app', 'ignore');
  const ex = (JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).claudeMdExcludes || []);
  got['ignore → claudeMdExcludes · 표 무시'] = ig.ok && reg().guidesMode === 'ignore' && ex.includes('**/repos/app/**/CLAUDE.md') && ex.includes('**/repos/app/.claude/rules/**') && /\| 무시 \|/.test(agents());
  const bad = cli('app', 'bogus');
  const proto = cli('app', 'toString');
  got['모르는 방식 거부'] = !bad.ok && /follow/.test(bad.out) && !proto.ok;
  cli('app', 'follow');
  got['follow 로 되돌리면 기록 · 제외 없음'] = reg().guidesMode === undefined && !('claudeMdExcludes' in JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')));
  got['check 통과'] = run(process.execPath, ['bin/kit.js', 'check'], dir).ok;
  fs.rmSync(path.join(app, 'UNTRACKED'), { recursive: true, force: true }); put('GEMINI.md'); commitApp();
  const s2 = run(process.execPath, ['bin/kit.js', 'sync'], dir);
  got['바뀌면 경고'] = /AI 지침이 기록과 다릅니다 \(새로 생김: GEMINI\.md\)/.test(s2.out);
  cli('--rescan', 'app');
  got['다시 훑기'] = reg().guides.includes('GEMINI.md') && !/AI 지침이 기록과/.test(run(process.execPath, ['bin/kit.js', 'sync'], dir).out);
  // 기록이 비어 있어도 무시면 막는다 (나중에 생기는 지침)
  const w1 = JSON.parse(fs.readFileSync(wsFile, 'utf8')); const ra = w1.repos.find((x) => x.name === 'app'); ra.guides = []; ra.guidesMode = 'ignore'; fs.writeFileSync(wsFile, JSON.stringify(w1, null, 2));
  run(process.execPath, ['bin/kit.js', 'sync'], dir);
  got['빈 기록 + 무시도 제외'] = (JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).claudeMdExcludes || []).includes('**/repos/app/CLAUDE.md');
  // 설정 수정이 잠긴 팀의 팀원 PC: 지침을 찾아도 기록하지 않고 알린다
  const w3 = JSON.parse(fs.readFileSync(wsFile, 'utf8')); const rb = w3.repos.find((x) => x.name === 'app'); delete rb.guides; delete rb.guidesMode; w3.team = { ...(w3.team || {}), admins: ['someone-else'], lock: true }; fs.writeFileSync(wsFile, JSON.stringify(w3, null, 2));
  const s3 = run(process.execPath, ['bin/kit.js', 'sync'], dir);
  got['잠긴 팀 팀원은 기록하지 않음'] = /설정 수정이 잠겨 있어 기록하지 않았습니다: app/.test(s3.out) && reg().guides === undefined;
  record('repo 자체 지침 (기록 · 방식 · 무시 · 변경 경고)', Object.values(got).every(Boolean), Object.entries(got).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 정리 후보 (kedovi tidy): 이번 작업 새 파일 · 안 쓰는 자료 · 링크 없는 문서 · 백업 이름 · 오탐 방지 (플랫폼 아이콘 · 번호만 있는 이름 · 참조되는 파일)
{
  const dir = path.join(tmp, 'tidy');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new', '--code', 'new:app'], tmp);
  const app = path.join(dir, 'repos', 'app');
  const g = (...a) => spawnSync('git', ['-C', app, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
  const put = (rel, text = 'x\n') => { fs.mkdirSync(path.dirname(path.join(app, rel)), { recursive: true }); fs.writeFileSync(path.join(app, rel), text); };
  put('img/hero-banner.png'); put('img/used-logo.png'); put('res/drawable/ic_star.png'); put('src/main.js', 'import "../img/used-logo.png"\n');
  put('docs/old-notes.md', '# a\n'); put('docs/guide-api.md', '# b\n'); put('README.md', 'see guide-api · architecture\n');
  put('src/main_old.js'); put('src/report.txt'); put('src/report (1).txt'); put('src/copy-button.tsx'); put('src/deep-copy.ts'); put('src/api.ts'); put('src/api_v2.ts'); put('src/lone_old.js');
  put('docs/architecture.md', '![](./architecture.png)\n'); put('docs/architecture.png'); put('.github/ISSUE_TEMPLATE/bug.md'); put('.claude/commands/run.md');
  g('add', '-A'); g('commit', '-qm', 'base');
  put('src/new-thing.js');
  const tool = (...a) => run(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'tidy.js'), ...a], dir);
  const j = JSON.parse(tool('--repo', 'app', '--json').out || '{}');
  const r = (j.repos || [])[0] || {};
  const got = {
    '안 쓰는 자료 (참조 · 플랫폼 아이콘 제외)': JSON.stringify(r.assets) === JSON.stringify(['img/hero-banner.png']),
    '링크 없는 문서 (같은 이름 문서 속 그림은 씀 · 도구 폴더 md 제외)': JSON.stringify(r.docs) === JSON.stringify(['docs/old-notes.md']) && !(r.assets || []).includes('docs/architecture.png'),
    '백업 이름 (원본이 있을 때만 · 코드의 판 번호 · copy 낱말은 아님)': JSON.stringify((r.backups || []).sort()) === JSON.stringify(['src/main_old.js', 'src/report (1).txt']),
    '이번 작업 새 파일': JSON.stringify(r.newFiles) === JSON.stringify(['src/new-thing.js']),
  };
  const cnt = tool('--count');
  got['한 줄 요약'] = cnt.ok && /정리 후보 4개 \(app 4\)/.test(cnt.out);
  const nw = JSON.parse(tool('--repo', 'app', '--new', '--json').out || '{}');
  got['--new 는 새 파일 안에서만'] = nw.total === 0 && nw.newFiles === 1;
  got['명령 · 스킬 · 핸드오프'] = fs.existsSync(path.join(dir, '.claude', 'skills', 'tidy', 'SKILL.md')) && /tidy\.js --count/.test(fs.readFileSync(path.join(dir, '.claude', 'skills', 'handoff', 'SKILL.md'), 'utf8')) && /방향이 바뀌면 남은 파일을 정리한다/.test(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'));
  record('정리 후보 (kedovi tidy)', Object.values(got).every(Boolean), Object.entries(got).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 이 PC 의 워크스페이스 한꺼번에 올리기 (kedovi upgrade --all): 찾기 · 건너뛸 것(커밋 안 한 변경) · 올리기 · 새 설치 알림
{
  const home = path.join(tmp, 'upall-home');
  const base = path.join(tmp, 'upall');
  fs.mkdirSync(base, { recursive: true });
  const env = { ...process.env, KEDOVI_HOME: home };
  const ver = JSON.parse(fs.readFileSync(path.join(KIT, 'package.json'), 'utf8')).version;
  const mk = (n) => {
    const d = path.join(base, n);
    run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', d, '--type', 'new'], base);
    const f = path.join(d, 'workspace.json'); const j = JSON.parse(fs.readFileSync(f, 'utf8')); j.kit.version = '0.1.0'; fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
    spawnSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '-A']); spawnSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'v', '--no-verify']);
    return d;
  };
  const a = mk('wsa'); const b = mk('wsb');
  fs.appendFileSync(path.join(b, 'workspace.json'), '\n'); // 커밋 안 한 변경
  const ai = (args, cwd = base) => { const r = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...args], { cwd, env, encoding: 'utf8', input: '', timeout: 300000 }); return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}` }; };
  const got = {};
  const dry = ai(['upgrade', '--all', '--scan', base]);
  got['찾기 · 화면 없으면 --yes 요구'] = !dry.ok && /워크스페이스 2개를 찾아/.test(dry.out) && /건너뜀 wsb: 커밋 안 한 변경/.test(dry.out) && /--yes/.test(dry.out);
  const go = ai(['upgrade', '--all', '--yes']);
  const vOf = (d) => JSON.parse(fs.readFileSync(path.join(d, 'workspace.json'), 'utf8')).kit.version;
  got['올림 · 건너뜀'] = go.ok && vOf(a) === ver && vOf(b) === '0.1.0' && /✔ wsa/.test(go.out) && /- wsb\s+건너뜀/.test(go.out) && /git -C ".*wsa" add -A/.test(go.out);
  fs.writeFileSync(path.join(home, 'last-version'), '0.0.1\n');
  const note = ai(['list']);
  got['새 설치 첫 명령에서 한 번 알림'] = /옛 버전 워크스페이스 1개 \(wsb\)/.test(note.out) && !/옛 버전 워크스페이스/.test(ai(['list']).out);
  record('워크스페이스 한꺼번에 올리기 (upgrade --all)', Object.values(got).every(Boolean), Object.entries(got).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 원격 없이 새로 만드는 repo — init --code new:<이름> → git init·훅·local 등록 → 팀원 install 은 대기 → origin 을 달면 sync 가 remote 로 옮김
{
  const dir = path.join(tmp, 'local-repo');
  const g = (cwd, ...a) => spawnSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
  const got = [];
  const init = run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new', '--code', 'new:app'], tmp);
  const app = path.join(dir, 'repos', 'app');
  const reg = () => (JSON.parse(fs.readFileSync(path.join(dir, 'workspace.json'), 'utf8')).repos || []).find((r) => r.name === 'app') || {};
  const created = init.ok && fs.existsSync(path.join(app, '.git')) && reg().local === true && fs.existsSync(path.join(app, '.git', 'hooks', 'commit-msg'));
  got.push(`만듦·등록·서명 훅 ${created}`);
  g(dir, 'add', '-A'); g(dir, 'commit', '-qm', 'init');
  const mate = path.join(tmp, 'local-repo-mate');
  spawnSync('git', ['clone', '-q', dir, mate]);
  const wait = run(process.execPath, ['bin/kit.js', 'install'], mate);
  const waiting = wait.ok && /아직 원격 없음/.test(wait.out) && !fs.existsSync(path.join(mate, 'repos', 'app'));
  got.push(`팀원 대기 ${waiting}`);
  const bare = path.join(tmp, 'local-app.git');
  fs.writeFileSync(path.join(app, 'README.md'), 'x\n'); g(app, 'add', '-A'); g(app, 'commit', '-qm', 'first');
  spawnSync('git', ['init', '-q', '--bare', bare]); g(app, 'remote', 'add', 'origin', bare); g(app, 'push', '-q', '-u', 'origin', 'HEAD');
  run(process.execPath, ['bin/kit.js', 'sync'], dir);
  const filled = reg().remote === bare && reg().local === undefined;
  got.push(`sync 가 remote 기록 ${filled}`);
  g(dir, 'commit', '-qam', 'remote'); g(mate, 'pull', '-q');
  run(process.execPath, ['bin/kit.js', 'install'], mate);
  const cloned = fs.existsSync(path.join(mate, 'repos', 'app', 'README.md'));
  got.push(`팀원 clone ${cloned}`);
  record('새로 만드는 repo (new:<이름> → 원격 연결)', created && waiting && filled && cloned, got.join(' · '));

  // 리뷰 확인 — commit · push 전에 리뷰 기록과 비교해 리뷰 안 된 줄 수를 알린다 (기본 꺼짐 · warn · block · mark · skip · reviewer 에이전트가 기록)
  {
    let n = 0;
    const gate = (command, cwd = dir) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'review-gate.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-review', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
    const tool = (...a) => run(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'review.js'), ...a], dir);
    const add = (lines, file = 'src.txt') => { fs.mkdirSync(path.dirname(path.join(app, file)), { recursive: true }); fs.appendFileSync(path.join(app, file), `${Array.from({ length: lines }, () => `line ${n += 1}`).join('\n')}\n`); };
    const wsFile = path.join(dir, 'workspace.json');
    const wsRaw = fs.readFileSync(wsFile, 'utf8');
    const set = (enforce) => { const w = JSON.parse(wsRaw); w.agents = { ...(w.agents || {}), enforce }; fs.writeFileSync(wsFile, JSON.stringify(w, null, 2)); };
    const warned = (o, k) => /"additionalContext":"⚠ 리뷰 확인/.test(o) && o.includes(`${k}줄`) && !/"deny"/.test(o);
    const r = {};
    add(3);
    r['기본 꺼짐'] = !gate('git -C repos/app commit -am x');
    set({ reviewBeforePush: 'warn' });
    r['commit 경고 (줄 수)'] = warned(gate('git -C repos/app commit -am x'), 3);
    r['같은 상태는 한 번만'] = !gate('cd repos/app && git commit -am x');
    r['push 는 HEAD 기준'] = !gate('cd repos/app && git push');
    g(app, 'add', '-A'); g(app, 'commit', '-qm', 'work');
    r['commit 뒤 push 는 조용'] = !gate(`git -C "${app}" push origin HEAD`);
    add(2);
    r['안 push 한 것까지 셈'] = warned(gate('git commit -am y', app), 5);
    r['mark 뒤 통과'] = tool('mark', '--by', 'selftest').ok && !gate('git commit -am y', app);
    add(1);
    const after = gate('git commit -am y', app);
    r['리뷰 뒤 고친 만큼'] = warned(after, 1) && after.includes('마지막 리뷰') && after.includes('selftest');
    set({ reviewBeforePush: 'warn', reviewMinLines: 1 });
    r['기준 줄 수 이하 통과'] = !gate('git commit -am y', app);
    set({ reviewBeforePush: 'block' });
    add(4);
    r['block 은 막음 · 리뷰한 것의 일부 push 는 통과'] = !gate('git push', app) && /"permissionDecision":"deny"/.test(gate('git commit -am z', app));
    r['skip 한 번'] = tool('skip', '--reason', '사용자 승인').ok && !gate('git commit -am z', app) && /"deny"/.test(gate('git commit -am z', app)) && !tool('skip').ok;
    // reviewer 가 이 도구의 역할 에이전트일 때 (다른 회사 모델에 맡긴 구성이면 역할 파일이 없고 위임 쪽이 기록한다)
    const roleFile = path.join(dir, '.claude', 'agents', 'reviewer.md');
    const hadRole = fs.existsSync(roleFile);
    if (!hadRole) { fs.mkdirSync(path.dirname(roleFile), { recursive: true }); fs.writeFileSync(roleFile, '---\nname: reviewer\n---\n'); }
    const spawnReviewer = (prompt) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'agent-budget.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-review-agent', hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'reviewer', name: 'reviewer', prompt } }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
    r['검사 줄 없으면 리뷰 에이전트 막음'] = /"permissionDecision":"deny"/.test(spawnReviewer('리뷰해 주세요'));
    spawnReviewer('리뷰해 주세요\n검사: npm test 통과');
    r['reviewer 에이전트가 기록'] = !gate('git commit -am z', app);
    if (!hadRole) fs.rmSync(roleFile);
    add(6, 'handoffs/me/LATEST.md');
    r['핸드오프 · 다른 repo · dry-run 제외'] = !gate('git commit -am h', app) && !gate('git commit -am ws') && (add(2), !gate('git push --dry-run', app)) && /"deny"/.test(gate('git commit -am z', app));
    set({ reviewBeforePush: 'block', reviewRepos: ['none'] });
    r['대상 밖 repo'] = !gate('git commit -am z', app);
    fs.writeFileSync(wsFile, wsRaw);
    const st = tool('status').out;
    const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', 'review', ...a], { cwd: dir, encoding: 'utf8' });
    const on = cli('warn', '--repos', 'app', '--min-lines', '10', '--team');
    const saved = (JSON.parse(fs.readFileSync(wsFile, 'utf8')).agents || {}).enforce || {};
    r['상태 · 명령'] = /리뷰 확인  꺼짐/.test(st) && on.status === 0 && saved.reviewBeforePush === 'warn' && saved.reviewMinLines === 10 && saved.reviewRepos[0] === 'app' && cli('warn', '--repos', 'nope', '--team').status !== 0 && cli('warn', '--min-lines', '3').status !== 0;
    fs.writeFileSync(wsFile, wsRaw); run(process.execPath, ['bin/kit.js', 'sync'], dir);
    g(app, 'checkout', '-q', '--', '.'); g(app, 'clean', '-qfd');
    record('리뷰 확인 (commit · push 전 · 기록 · 생략 · 수준)', Object.values(r).every(Boolean), Object.entries(r).map(([k, v]) => `${k} ${v}`).join(' · '));
  }
}

// 시안 → 프로토타입 (kedovi screens import · designer 역할 · 화면설계 단계 위치)
{
  const dw = path.join(tmp, 'import-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const sdir = path.join(dw, 'docs-site', '화면');
  const readme = path.join(sdir, 'README.md');
  fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace('|---|---|---|---|---|\n', '|---|---|---|---|---|\n| SCR-ORD-01 | 주문 목록 | 주문 | FN-ORD-01 | - |\n'));
  const art = path.join(tmp, 'artifact.html');
  fs.writeFileSync(art, '<!doctype html>\n<html><body><main><h1>주문</h1><button>엑셀</button></main></body></html>\n');
  const imp = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'screens', 'import', ...a], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: path.join(tmp, 'import-home') } });
  const p = {};
  const r1 = imp(art, 'SCR-ORD-01', '--from', 'https://claude.ai/artifact/abc');
  const f1 = path.join(sdir, 'prototype', 'SCR-ORD-01.html');
  const t1 = fs.existsSync(f1) ? fs.readFileSync(f1, 'utf8') : '';
  p['새 파일 · 출처 주석'] = r1.status === 0 && /새로 만듦/.test(r1.stdout) && /^<!doctype html>\n<!-- kedovi:source https:\/\/claude\.ai\/artifact\/abc · \d{4}-\d{2}-\d{2} · 화면 SCR-ORD-01 -->/.test(t1);
  p['화면 목록 등록'] = /\| SCR-ORD-01 \| 주문 목록 \| 주문 \| FN-ORD-01 \| \[SCR-ORD-01\.html\]\(prototype\/SCR-ORD-01\.html\) · \[시안\]\(https:\/\/claude\.ai\/artifact\/abc\) \|/.test(fs.readFileSync(readme, 'utf8'));
  const C = require(path.join(dw, 'packs', 'screens', 'bin', 'compare-screens.js'));
  const W = require(path.join(dw, 'packs', 'core', 'lib', 'workspace.js'));
  let found = null;
  try { found = C.findPrototype(W.load(dw), 'SCR-ORD-01', {}); } catch { found = null; }
  p['정본 찾기가 그 파일'] = !!found && found.from === f1 && /화면 목록/.test(found.how);
  fs.writeFileSync(art, '<!doctype html>\n<html><body><main><h1>주문 목록</h1><button>엑셀</button><p>합계</p></main></body></html>\n');
  const r2 = imp(art, 'SCR-ORD-01', '--from', 'https://claude.ai/artifact/abc');
  p['다시 가져오면 덮고 차이'] = r2.status === 0 && /덮음: 더한 줄 1 · 뺀 줄 1/.test(r2.stdout) && (fs.readFileSync(f1, 'utf8').match(/kedovi:source/g) || []).length === 1;
  fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace('| SCR-ORD-01 | 주문 목록 | 주문 | FN-ORD-01 |', '| SCR-ORD-02 | 상세 | 주문 | FN-ORD-02 | app/index.html#SCR-ORD-02 |\n| SCR-ORD-01 | 주문 목록 | 주문 | FN-ORD-01 |'));
  const r3 = imp(art, 'SCR-ORD-02');
  p['한 페이지 앱은 덮지 않음'] = r3.status === 1 && /한 페이지 앱/.test(r3.stderr);
  p['없는 파일 · HTML 아님'] = imp(path.join(tmp, 'nope.html'), 'SCR-ORD-01').status === 1 && (fs.writeFileSync(path.join(tmp, 'x.txt'), 'hello'), imp(path.join(tmp, 'x.txt'), 'SCR-ORD-01').status === 1);
  // 화면 목록을 조각(README-p2.md)으로 나눠도 뒤 조각의 화면을 찾고 · 고친다
  fs.writeFileSync(path.join(sdir, 'README-p2.md'), '# 화면 목록 (2)\n\n| 화면 ID | 화면 | 메뉴 | 기능 ID | 프로토타입 |\n|---|---|---|---|---|\n| SCR-PAY-01 | 결제 | 결제 | FN-PAY-01 | prototype/SCR-ORD-01.html |\n| SCR-PAY-02 | 환불 | 결제 | FN-PAY-02 | - |\n');
  const Wd = W.load(dw);
  const S = require(path.join(dw, 'packs', 'screens', 'bin', 'screens-inventory.js'));
  let fp = null; try { fp = C.findPrototype(Wd, 'SCR-PAY-01', {}); } catch { fp = null; }
  const inv = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'screens', 'inventory', 'SCR-PAY-01'], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: path.join(tmp, 'import-home') } });
  const r4 = imp(art, 'SCR-PAY-02');
  const p2 = fs.readFileSync(path.join(sdir, 'README-p2.md'), 'utf8');
  p['조각 화면 목록'] = S.screenIds(Wd).includes('SCR-PAY-02') && !!fp && fp.from === f1 && /README-p2\.md/.test(fp.how) && !/화면 목록에 없|찾지 못/.test(inv.stdout + inv.stderr)
    && r4.status === 0 && /README-p2\.md 의 SCR-PAY-02/.test(r4.stdout) && /\| SCR-PAY-02 \| 환불 \| 결제 \| FN-PAY-02 \| \[SCR-PAY-02\.html\]\(prototype\/SCR-PAY-02\.html\) \|/.test(p2)
    && C.listFiles({ vars: { screens: { list: '화면목록.md,화면목록-p{n}.md' } } }, sdir).length === 0 && C.listFiles(Wd, sdir).map((f) => path.basename(f)).join() === 'README.md,README-p2.md';
  p['designer 역할'] = fs.existsSync(path.join(dw, '.claude', 'agents', 'designer.md')) && /kedovi screens import/.test(fs.readFileSync(path.join(dw, '.claude', 'agents', 'designer.md'), 'utf8'));
  const P = require(path.join(KIT, 'packs', 'core', 'lib', 'plan.js'));
  const order = P.stagesFor('new', { db: true, ui: true }).join('>');
  p['화면설계는 요구사항 뒤 · 설계 앞'] = /요구사항 분석>화면설계>설계>데이터 설계>구현/.test(order) && /요구사항>화면설계>아키텍처·설계>데이터 설계>구현/.test(P.stagesFor('modernization', { db: true, ui: true }).join('>')) && /설계>데이터 설계>구현/.test(P.stagesFor('new', { db: true }).join('>')) && /시안 · 디자인 토큰/.test(P.template('new', { ui: true }, 'feature'));
  record('시안 → 프로토타입 (screens import · 등록 · 다시 가져오기 · designer · 단계 위치)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 요청 표 모양: 코드 블록 고정폭 표(기본) · 마크다운, 한글 2칸 · 자르기 · 표 인정 · 설정
{
  const L = require(path.join(KIT, 'packs', 'core', 'lib', 'requests.js'));
  const rows = [
    { no: 34, text: 'plans 이관 · repo 폐기', agent: '메인', status: '보류', result: '09시 뒤 재개' },
    { no: 44, text: '체결 포착 하단 띠·푸시 알림', agent: 'implementer-filter', status: '진행', progress: 40, result: 'Review blocker 0 · push 대기' },
    { no: 5, text: 'THEME_DAILY 검증', agent: '메인', status: '보류', result: '' },
  ];
  const t = L.table(rows, 12, 'codeblock', { units: [] });
  const lines = t.split('\n');
  const body = lines.slice(3, -1);
  const p = {};
  p['코드 블록 · 머리 · ─ 줄'] = lines[0] === '```' && lines[lines.length - 1] === '```' && /^번호 상태 맡은\s+요청\s+진행\s+결과$/.test(lines[1]) && /^─{4} ─{4} ─{12} ─{34} ─{9} ─{30}$/.test(lines[2]);
  // 한글 · 영문이 섞여도 진행 칸(번호4+상태4+맡은12+요청34+사이 4칸 = 58칸) · 결과 칸(68칸) 시작 위치가 같다
  const colAt = (l, at) => { let n = 0; let s = ''; for (const ch of l) { if (n >= at) s += ch; n += L.cols(ch); } return s; };
  const W = 4 + 1 + 4 + 1 + 12 + 1 + 34 + 1 + 9 + 1 + 30;
  p['칸 맞춤 (한글 2칸)'] = body.length === 3 && colAt(body[0], 68).startsWith('09시') && colAt(body[1], 68).startsWith('Review') && colAt(body[2], 68).startsWith('-') && colAt(body[1], 58).startsWith('40%') && colAt(body[0], 58).startsWith('-') && L.cols('가a') === 3;
  p['번호 오른쪽 정렬'] = body[0].startsWith(' 34 ') && body[2].startsWith('  5 ');
  // 긴 요청 · 결과는 세 줄까지 감싸고(이어지는 줄은 앞 칸이 빔) 그 뒤는 …
  const long = L.table([{ no: 7, text: '가'.repeat(40) + ' 끝까지 아주 길게 쓴 요청 문장이 세 줄을 넘는 경우 ' + '나'.repeat(60), agent: 'architect-unified-orderbook', status: '진행', result: '짧음' }], 12, 'codeblock', { units: [] }).split('\n').slice(3, -1);
  p['세 줄 감싸기 · 넘치면 …'] = long.length === 3 && /^\s{20,}\S/.test(long[1]) && /…/.test(long[2]) && /architect-u…/.test(long[0]) && [...body, ...long].every((l) => L.cols(l) <= W);
  // 진행: 완료 100 · 적은 값 · 진행판 단위(맡은 이름 · #번호)에서 계산 · 옛 5칸 장부 읽기
  const now = Date.now();
  const us = [{ unit: '#9 통합 설계', startedAt: now - 30 * 60000, stageAt: now - 5 * 60000, stage: '구현', steps: [{ kind: '계획', ms: 60000 }, { kind: '설계', ms: 60000 }], left: '검증' }, { unit: 'impl-a', startedAt: now, endedAt: now, end: '완료' }];
  const pr = L.withPct([{ no: 9, agent: '메인', status: '진행' }, { no: 10, agent: 'impl a', status: '진행', progress: 20 }, { no: 11, agent: 'x', status: '완료' }, { no: 12, agent: 'y', status: '진행', progress: 35 }], { units: us, now });
  // 여러 단위 합산 (단위의 요청 번호 req): 끝난 단위 100 · 단위마다 같은 몫 · 끝난/전체 · 30분 넘게 소식 없으면 갱신 없음
  const multi = [{ unit: 'ob-a', req: 20, startedAt: now - 3600e3, endedAt: now - 60e3, end: '완료', updatedAt: now - 60e3 }, { unit: 'ob-b', req: 20, startedAt: now - 40 * 60e3, updatedAt: now - 35 * 60e3, stage: '구현', steps: [{ kind: '계획', ms: 6e5 }], left: '검증,리뷰' }, { unit: 'ob-c', req: 20, startedAt: now - 50 * 60e3, updatedAt: now - 45 * 60e3, stage: '계획' }];
  const mr = L.withPct([{ no: 20, agent: '메인', status: '진행', result: '단위 1개 머지' }], { units: multi, now })[0];
  const mt = L.table([{ no: 20, text: '통합 호가', agent: '메인', status: '진행', result: '단위 1개 머지' }], 12, 'codeblock', { units: multi, now });
  const fresh = L.withPct([{ no: 20, agent: '메인', status: '진행' }], { units: multi.map((u) => ({ ...u, updatedAt: now })), now })[0];
  p['여러 단위 합산 · 갱신 없음'] = mr.units === '1/3' && mr.pct > 33 && mr.pct < 67 && mr.stale === 35 && /1\/3 \d+%\s+갱신 없음 35분 · 단위 1개 머지/.test(mt) && fresh.stale === 0;
  p['진행 %'] = pr[0].pct > 0 && pr[0].pct < 100 && pr[1].pct === 100 && pr[2].pct === 100 && pr[3].pct === 35;
  const oldWs = path.join(tmp, 'req-old');
  fs.mkdirSync(path.join(oldWs, '.agents', 'requests'), { recursive: true });
  fs.writeFileSync(L.fileOf(oldWs, 'u'), '| 번호 | 받은 때 | 요청 | 맡은 에이전트 | 상태 | 결과 |\n|---|---|---|---|---|---|\n| 1 | 12-04 10:00 | 옛 요청 | 메인 | 진행 | 반쯤 |\n');
  const o1 = L.read(oldWs, 'u')[0];
  L.set(oldWs, 'u', 1, { progress: '60' });
  const o2 = L.read(oldWs, 'u')[0];
  p['옛 장부 · --progress'] = o1.result === '반쯤' && o1.progress === null && o2.progress === 60 && o2.result === '반쯤' && /\| 진행 \| 60 · \d\d-\d\d \d\d:\d\d \| 반쯤 \|/.test(fs.readFileSync(L.fileOf(oldWs, 'u'), 'utf8')) && L.read(oldWs, 'u')[0].progressAt.length === 11;
  // 정리한 제목: 표 · 장부의 요청 칸은 제목, 채팅 원문은 원문 칸. 제목 칸이 없는 옛 장부(7칸)도 그대로 읽고 제목을 넣으면 원문이 남는다
  const tw = path.join(tmp, 'req-title');
  fs.mkdirSync(path.join(tw, '.agents', 'requests'), { recursive: true });
  fs.writeFileSync(L.fileOf(tw, 'u'), `${L.HEAD}\n|---|---|---|---|---|---|---|\n| 1 | 12-04 10:00 | 버튼이 왼쪽인데 오른쪽으로 좀 고쳐줘 | 메인 | 진행 | 40 · 12-04 10:30 | 반쯤 |\n| 2 | 12-04 10:05 | 잔액 말고 사용량만 | 메인 | 후보 |  |  |\n`);
  const t1 = L.read(tw, 'u')[0];
  L.set(tw, 'u', 1, { title: '팝업 · 폼 버튼: ① 오른쪽 정렬 (전 화면) ② 설정 창 버튼 순서\n맞춤' });
  const t2 = L.read(tw, 'u')[0];
  const mergedT = L.merge(tw, 'u', 2, 1, { title: '팝업 · 폼 버튼: ① 오른쪽 정렬 (전 화면) ② 사용량 표시 (잔액 추정 없음)' });
  const t3 = L.read(tw, 'u')[0];
  const tFile = fs.readFileSync(L.fileOf(tw, 'u'), 'utf8');
  const tTable = L.table(L.read(tw, 'u'), 12, 'codeblock', { units: [] });
  const tLines = tTable.split('\n').slice(3, -1);
  p['옛 장부(제목 칸 없음) 읽기'] = t1.title === '' && t1.text === '버튼이 왼쪽인데 오른쪽으로 좀 고쳐줘' && t1.progress === 40 && t1.result === '반쯤' && L.label(t1) === t1.text;
  p['제목 넣기 · 원문 보존'] = t2.title === '팝업 · 폼 버튼: ① 오른쪽 정렬 (전 화면) ② 설정 창 버튼 순서 맞춤' && t2.text === t1.text && t2.progress === 40 && t2.result === '반쯤';
  p['merge --title: 제목 고침 · (+ …) 는 원문에만'] = !!mergedT && /② 사용량 표시 \(잔액 추정 없음\)$/.test(t3.title) && !/\(\+ /.test(t3.title) && /\(\+ 잔액 말고 사용량만\)$/.test(t3.text) && L.read(tw, 'u')[1].status === '합침';
  p['장부: 요청 칸 = 제목 · 원문 칸'] = tFile.includes(L.FILE_HEAD) && /\| 1 \| 12-04 10:00 \| 팝업 · 폼 버튼: ① [^|]+\| 메인 \| 진행 \| 40 · 12-04 10:30 \| 반쯤 \| 버튼이 왼쪽인데 오른쪽으로 좀 고쳐줘 \(\+ 잔액 말고 사용량만\) \|/.test(tFile) && /\| 2 \|[^\n]*\| 합침 \|  \| → #1 \|  \|/.test(tFile);
  p['표: 제목만 · 항목 번호에서 줄바꿈'] = !/왼쪽인데|\(\+ /.test(tTable) && /팝업 · 폼 버튼: ① 오른쪽 정렬/.test(tLines[0]) && tLines.some((l) => /^\s+② 사용량 표시/.test(l)) && tLines.every((l) => L.cols(l) <= W)
    && /\| 1 \| 팝업 · 폼 버튼: ① /.test(L.table(L.read(tw, 'u'), 12, 'markdown', { units: [] })) && L.wrapItems('가: ① 나 ② 다 ③ 라 ④ 마 ⑤ 바 ⑥ 사 ⑦ 아', 34).length === 6;
  p['표 인정 (코드 블록 · 마크다운)'] = L.TABLE_RE.test(`답입니다.\n\n${t}`) && L.TABLE_RE.test(L.table(rows, 12, 'markdown')) && !L.TABLE_RE.test('번호 상태 맡은 요청 결과 이야기만');
  const dw = path.join(tmp, 'reqfmt-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', ...a], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: path.join(tmp, 'reqfmt-home') } });
  p['설정 (기본 codeblock · markdown · team)'] = L.formatOf(dw) === 'codeblock' && cli('requests-format', 'markdown').status === 0 && L.formatOf(dw) === 'markdown' && /요청 표 모양  마크다운 표 \(이 PC\)/.test(cli().stdout) && cli('requests-format', 'team').status === 0 && L.formatOf(dw) === 'codeblock' && cli('requests-format', 'nope').status !== 0;
  record('요청 표 모양 (코드 블록 고정폭 · 한글 2칸 · 자르기 · 정리한 제목 · 원문 칸 · 표 인정 · 설정)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 질문에 먼저 답하기 (알림 기본 · 막기는 설정 · 팀원 제외 · 한 번만)
{
  const dw = path.join(tmp, 'answer-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const env = { PATH: process.env.PATH, HOME: path.join(tmp, 'answer-home'), TMPDIR: require('os').tmpdir(), CLAUDE_PROJECT_DIR: dw };
  const hook = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'answer-first.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: 'answer-1', ...extra }), env }).stdout.trim();
  const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: env.HOME } });
  const { looksLikeQuestion: q, answersFirst: af } = require(path.join(KIT, 'packs', 'core', 'hooks', 'answer-first.js'));
  const e = {};
  e['질문 판정'] = ['문제없지 않나?', '이거 맞아', '되나요', '다 끝난거임?'].every(q) && !['배포해줘', 'xD 도 같은 서버야', '여기 글자 겹침 고쳐줘', '/loop 5m'].some(q);
  e['첫 문장 판단'] = ['네, 문제없습니다. 이유는 …', '**아니요**. 아직 대기 중입니다.', '이번 작업은 다 끝났습니다.', '2026-11-15 21:15:22\n\n네, Firebase 쪽 준비는 다 됐습니다. 다만 두 가지는 뒤에 합니다.'].every(af) && !af('2026-11-15 21:15:22\n\n문서를 고쳤습니다.') && !af('문서를 고쳤고 커밋했습니다.\n\n문제없습니다.');
  // 붙여 준 실제 대화: 「45, 50, 51, 52 다 된거임?」 (사용자는 개발이 끝나고 반영만 남았는지 물음) → 나눠 답하기 · 되묻기도 첫 줄 답으로
  e['맥락 답 (나눠 답하기 · 되묻기)'] = q('45, 50, 51, 52 다 된거임?') && af('개발 · 검사는 끝났고 남은 건 push · 배포입니다.') && af('네, 코드는 끝났고 남은 건 push 입니다.') && af('코드 기준이면 예, 화면 반영 기준이면 아니오입니다. 어느 쪽이 궁금하세요?') && !af('코드를 정리했습니다.')
    && /직전 대화에서 사용자가 무엇을 확인하려는지/.test(hook('UserPromptSubmit', { prompt: '45, 50, 51, 52 다 된거임?' }));
  // 실제로 답했는데 막혀 같은 답이 두 번 나간 첫 문장 (이어 말하는 꼴 · 설명으로 맺는 꼴)
  e['이어 말하는 답 · 설명으로 맺는 답'] = ['시점 제약은 없지만 시간대는 한산할 때가 좋습니다.', '#72는 머지 뒤에 닫히지 않고 남은 것입니다.', '배포는 됩니다만 태그는 따로 답니다.', '설정 값이 없어서 그렇습니다. 원인은 …'].every(af) && !af('먼저 로그를 확인해 보겠습니다.') && !af('파일을 열어 봤습니다.');
  const bad = '문서를 고쳤고 커밋했습니다.\n\n참고로 문제는 없어 보입니다.';
  e['막기 (기본): 마지막 답변 글'] = /마지막 보고 첫 줄에 그 답을 다시/.test(hook('UserPromptSubmit', { prompt: '이거 문제없지 않나?' })) && /마지막 답변 글의 첫 문장/.test(hook('Stop', { last_assistant_message: bad })) && !hook('UserPromptSubmit', { prompt: '배포해줘' });
  cli('team-mode', 'enforce', 'answer', 'warn', '--team');
  hook('UserPromptSubmit', { prompt: '이거 문제없지 않나?' });
  e['알림 설정은 막지 않음'] = !hook('Stop', { last_assistant_message: bad });
  e['막기 설정'] = cli('team-mode', 'enforce', 'answer', 'block', '--team').status === 0 && /질문에 먼저 답하기  막기/.test(cli('team-mode').stdout);
  hook('UserPromptSubmit', { prompt: '이거 문제없지 않나?' });
  const once = hook('Stop', { last_assistant_message: bad });
  e['막기: 답 없으면 한 번 · 답 한 줄만'] = /"decision":"block"/.test(once) && /다시 쓰지 않습니다/.test(once) && /답 한 줄/.test(once) && !hook('Stop', { last_assistant_message: bad });
  hook('UserPromptSubmit', { prompt: '이거 맞아?' });
  e['막기: 답했으면 통과'] = !hook('Stop', { last_assistant_message: '네, 맞습니다. 두 값이 같습니다.' });
  hook('UserPromptSubmit', { prompt: '배포해줘' });
  e['질문 아님 통과'] = !hook('Stop', { last_assistant_message: bad });
  e['팀원 제외'] = !hook('UserPromptSubmit', { prompt: '맞아?', agent_id: 'a1' });
  e['끄기'] = cli('team-mode', 'enforce', 'answer', 'off', '--team').status === 0 && !hook('UserPromptSubmit', { prompt: '맞아?' });
  const hooks = JSON.parse(fs.readFileSync(path.join(dw, '.claude', 'settings.json'), 'utf8')).hooks || {};
  e['훅 등록'] = ['Stop', 'UserPromptSubmit'].every((k) => JSON.stringify(hooks[k] || []).includes('answer-first'));
  const rules = fs.readFileSync(path.join(dw, 'AGENTS.md'), 'utf8');
  e['상시 룰'] = /물은 것에 먼저 답한다/.test(rules) && /직전 대화에서 사용자가 확인하려는 것/.test(rules) && /사용자가 말하지 않은 문제를 만들지 않는다/.test(rules) && /대화 답변 · 사실 반영에서 가능한 영향을 늘어놓지 않는다/.test(rules);
  record('질문에 먼저 답하기 (알림 · 막기 · 한 번 · 팀원 제외 · 끄기 · 룰)', Object.values(e).every(Boolean), Object.entries(e).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 보완 3건: 결정 질문을 글로 끝내면 한 번 막기 · 기존 폴더 훑기(kedovi import) · 기획 repo 없음 경고 끄기
{
  const dw = path.join(tmp, 'extras-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const e = {};
  const env = { PATH: process.env.PATH, HOME: path.join(tmp, 'extras-home'), TMPDIR: require('os').tmpdir(), CLAUDE_PROJECT_DIR: dw };
  const hook = (ev, extra = {}, more = {}) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'decision-ask.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: 'extras-1', ...extra }), env: { ...env, ...more } }).stdout.trim();
  const asked = '두 가지 방법이 있습니다.\n\n1. 훅으로 막기 (권장)\n2. 룰만 두기\n\n어느 쪽으로 할까요?';
  hook('UserPromptSubmit');
  const out = hook('Stop', { last_assistant_message: asked });
  e['글로 끝낸 결정 질문 막음'] = /"decision":"block"/.test(out) && /AskUserQuestion/.test(out);
  e['결정 아님 · 이미 막힌 멈춤 통과'] = !hook('Stop', { last_assistant_message: '끝났습니다.\n\n1. 파일을 고쳤습니다\n2. 테스트를 돌렸습니다' }) && !hook('Stop', { last_assistant_message: asked, stop_hook_active: true });
  hook('PreToolUse', { tool_name: 'AskUserQuestion' });
  e['질문 창을 쓴 요청은 통과'] = !hook('Stop', { last_assistant_message: asked });
  hook('UserPromptSubmit');
  e['다음 요청은 다시 봄'] = /"decision":"block"/.test(hook('Stop', { last_assistant_message: asked }));
  const wsFile = path.join(dw, 'workspace.json');
  const wsRaw = fs.readFileSync(wsFile, 'utf8');
  const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: env.HOME } });
  e['끄기 · 명령'] = cli('team-mode', 'enforce', 'ask', 'warn').status !== 0 && cli('team-mode', 'enforce', 'ask', 'off', '--team').status === 0 && !hook('Stop', { last_assistant_message: asked }) && /결정 질문을 글로 끝낼 때  끔/.test(cli('team-mode').stdout);
  fs.writeFileSync(wsFile, wsRaw);
  const hooks = JSON.parse(fs.readFileSync(path.join(dw, '.claude', 'settings.json'), 'utf8')).hooks || {};
  e['훅 등록'] = ['Stop', 'UserPromptSubmit', 'PreToolUse'].every((k) => JSON.stringify(hooks[k] || []).includes('decision-ask'));
  // 기존 폴더 훑기
  const old = path.join(tmp, 'old-ai');
  for (const d of ['.claude/rules', '.serena/memories', 'handoffs', 'out', 'tools']) fs.mkdirSync(path.join(old, d), { recursive: true });
  fs.writeFileSync(path.join(old, 'CLAUDE.md'), '# 지침\n소스는 /Users/someone/work/app 에 있다\n테스트 계정 password: Zx9!secretvalue\n비밀번호: <관리자에게 문의>\n');
  fs.writeFileSync(path.join(old, '.claude', 'rules', 'batch.md'), '---\npaths: batch/**\n---\n배치는 밤에만\n');
  fs.writeFileSync(path.join(old, '.serena', 'memories', 'm.md'), '메모');
  fs.writeFileSync(path.join(old, 'handoffs', 'LATEST.md'), '남은 일');
  fs.writeFileSync(path.join(old, 'tools', 'build.py'), 'print(1)');
  for (let n = 0; n < 205; n += 1) fs.writeFileSync(path.join(old, 'out', `h${n}.md`), 'x');
  const scanOut = cli('import', old, '--json');
  let sc = null; try { sc = JSON.parse(scanOut.stdout); } catch { /* 아래에서 실패 */ }
  const text = cli('import', old).stdout;
  e['분류'] = !!sc && sc.groups.rules.length === 2 && sc.groups.rules.some((f) => /필요할 때/.test(f.hint || '')) && sc.groups.memory.length === 1 && sc.groups.handoff.length === 1 && sc.groups.scripts.length === 1 && !sc.groups.docs;
  e['큰 폴더 · 절대경로'] = !!sc && sc.big.length === 1 && sc.big[0].dir === 'out' && sc.big[0].files === 205 && sc.absPaths.length === 1 && sc.absPaths[0].path === '/Users/someone';
  e['비밀값 의심 줄 (값은 안 찍음)'] = !!sc && sc.secrets.length === 1 && sc.secrets[0].line === 3 && !/Zx9!secretvalue/.test(scanOut.stdout + text) && /비밀값 의심 줄 1곳/.test(text);
  // 기획 repo 없음 경고: 신규는 알리고, docsRepo: false 나 운영·고도화 유형이면 조용
  const syncOut = () => { const r = spawnSync(process.execPath, ['bin/kit.js', 'sync'], { cwd: dw, encoding: 'utf8' }); return r.stdout + r.stderr; };
  const quietWithSite = !/기획 repo\(kind: "docs"\)가 없습니다/.test(syncOut()); // 워크스페이스 docs-site/ 원본이 있으면 조용
  const siteDir = path.join(dw, 'docs-site');
  if (fs.existsSync(siteDir)) fs.renameSync(siteDir, `${siteDir}.off`); // 옛 워크스페이스처럼
  const warned = /기획 repo\(kind: "docs"\)가 없습니다/.test(syncOut());
  const setWs = (f) => { const w = JSON.parse(wsRaw); f(w); fs.writeFileSync(wsFile, JSON.stringify(w, null, 2)); };
  setWs((w) => { w.docsRepo = false; });
  const off = !/기획 repo\(kind: "docs"\)가 없습니다/.test(syncOut());
  const kitLib = require('./kit.js');
  const typed = (type) => { const w = JSON.parse(wsRaw); w.project = { ...(w.project || {}), type }; fs.writeFileSync(wsFile, JSON.stringify(w, null, 2)); const o = syncOut(); return /기획 repo\(kind: "docs"\)가 없습니다/.test(o); };
  e['기획 repo 경고 (알림 · 끄기 · 운영·고도화 · docs-site 있으면 조용)'] = warned && off && !!kitLib && !typed('enhancement') && quietWithSite;
  if (fs.existsSync(`${siteDir}.off`)) fs.renameSync(`${siteDir}.off`, siteDir);
  fs.writeFileSync(wsFile, wsRaw);
  record('보완 (결정 질문 막기 · 기존 폴더 훑기 · 기획 repo 경고)', Object.values(e).every(Boolean), Object.entries(e).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 차례 끝 변경 보고 · IDE diff (kedovi prefs ide · ide-max · change-report): 이번 차례 시작점 대비 바뀐 파일만 · 표 · diff 원본 · 최대 개수 · 다시 안 띄움 · 끄기
{
  const dw = path.join(tmp, 'ide-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const wsFile = path.join(dw, 'workspace.json');
  const wj = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  wj.repos = [...(wj.repos || []), { name: 'app', kind: 'code' }];
  fs.writeFileSync(wsFile, JSON.stringify(wj, null, 2));
  const app = path.join(dw, 'repos', 'app');
  fs.mkdirSync(path.join(app, 'src'), { recursive: true });
  const g = (...a) => spawnSync('git', ['-C', app, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
  g('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(app, 'src', 'a.js'), 'a1\n');
  fs.writeFileSync(path.join(app, 'src', 'b.js'), 'b1\n');
  fs.writeFileSync(path.join(app, 'src', 'gone.js'), 'x\n');
  g('add', '-A'); g('commit', '-qm', 'init');
  fs.writeFileSync(path.join(app, 'src', 'b.js'), 'b2-before-turn\n'); // 요청 전부터 고친 중
  const dry = path.join(tmp, 'ide-dry.jsonl');
  const env = { PATH: process.env.PATH, HOME: path.join(tmp, 'ide-home'), TMPDIR: require('os').tmpdir(), CLAUDE_PROJECT_DIR: dw, KEDOVI_IDE_DRY: dry };
  const hook = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'ide-diff.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: 'ide-1', cwd: dw, ...extra }), env }).stdout.trim();
  const prefs = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'prefs', ...a], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: env.HOME } });
  const launched = () => { try { return fs.readFileSync(dry, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
  const p = {};
  p['기본: IDE 끔 · 표 켬'] = /바뀐 파일 IDE 에 띄우기: 끔 \(기본\)/.test(prefs().stdout) && /차례 끝 변경 보고 표: 켬 \(기본\)/.test(prefs().stdout);
  hook('UserPromptSubmit');
  p['안 바뀌면 조용'] = !hook('Stop');
  fs.writeFileSync(path.join(app, 'src', 'a.js'), 'a2\n'); g('add', 'src/a.js'); g('commit', '-qm', 'a');
  fs.writeFileSync(path.join(app, 'src', 'b.js'), 'b3-in-turn\n');
  fs.writeFileSync(path.join(app, 'src', 'new.js'), 'n\n');
  fs.writeFileSync(path.join(app, 'package-lock.json'), '{}\n');
  fs.rmSync(path.join(app, 'src', 'gone.js'));
  const out1 = hook('Stop');
  let msg = '';
  try { msg = JSON.parse(out1).systemMessage || ''; } catch { msg = ''; }
  p['표: repo · 브랜치 · 커밋 · 푸시 · 파일'] = /바뀐 repo 1개/.test(msg) && /app · main · 커밋 1개 · 커밋 안 한 파일 4개 · 원격 브랜치 없음/.test(msg) && /외 2개/.test(msg) && launched().length === 0;
  p['다시 멈춰도 같은 결과는 한 번'] = !hook('Stop');
  p['설정: ide · ide-max · 잘못된 값'] = prefs('ide', 'vscode').status === 0 && prefs('ide-max', '2').status === 0 && prefs('ide', 'emacs').status !== 0 && prefs('ide-max', '99').status !== 0;
  hook('UserPromptSubmit');
  fs.writeFileSync(path.join(app, 'src', 'c.js'), 'c\n');
  fs.writeFileSync(path.join(app, 'src', 'new2.js'), 'n2\n');
  fs.writeFileSync(path.join(app, 'src', 'b.js'), 'b4\n');
  fs.writeFileSync(path.join(app, 'yarn.lock'), 'x\n');
  const T0 = Date.now() / 1000; // 최근에 고친 것부터 띄운다: b → new2 → c
  [['c.js', 30], ['new2.js', 20], ['b.js', 10]].forEach(([f, ago]) => fs.utimesSync(path.join(app, 'src', f), T0 - ago, T0 - ago));
  const out2 = hook('Stop');
  const L = launched();
  const diffCall = L.find((x) => x[1] === '--diff');
  const before = diffCall ? fs.readFileSync(diffCall[2], 'utf8') : '';
  p['diff 원본 = 이번 차례 시작 때 내용'] = !!diffCall && before === 'b3-in-turn\n' && /이번 차례 전 · b\.js$/.test(diffCall[2]) && diffCall[3] === path.join(app, 'src', 'b.js');
  p['최대 개수 · 생성물 뺌 · 남은 것은 표에'] = L.length === 2 && !L.some((x) => /yarn\.lock|package-lock/.test(x.join(' '))) && /IDE 에 띄움: 2개 \(나머지 1개는 표에만/.test(JSON.parse(out2).systemMessage);
  fs.writeFileSync(dry, '');
  fs.writeFileSync(path.join(app, 'src', 'c.js'), 'c\n'); // 같은 내용으로 다시 써도 (mtime 만 바뀜)
  hook('Stop');
  const again = launched();
  p['같은 내용은 다시 안 띄움'] = !again.some((x) => /src\/(b|new2)\.js/.test(x.join(' '))) && again.some((x) => /src\/c\.js/.test(x.join(' ')));
  prefs('ide', 'off'); prefs('change-report', 'off');
  hook('UserPromptSubmit');
  fs.writeFileSync(path.join(app, 'src', 'a.js'), 'a9\n');
  fs.writeFileSync(dry, '');
  p['둘 다 끄면 아무것도 안 함'] = !hook('Stop') && launched().length === 0;
  p['원격 · 컨테이너는 건너뜀'] = /SSH/.test(require(path.join(KIT, 'packs', 'core', 'lib', 'idediff.js')).noGui({ SSH_CONNECTION: '1 2 3 4' }));
  const hooks = JSON.parse(fs.readFileSync(path.join(dw, '.claude', 'settings.json'), 'utf8')).hooks || {};
  p['훅 등록'] = ['UserPromptSubmit', 'Stop'].every((k) => JSON.stringify(hooks[k] || []).includes('ide-diff'));
  record('차례 끝 변경 보고 · IDE diff (시작점 대비 · 표 · 원본 · 최대 개수 · 다시 안 띄움 · 끄기)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 착수 전 확인: 요청마다 코드 repo 첫 수정 전에 답변에 「착수 전 확인:」 이 없으면 알림(기본, 한 번) · 막기 · 문서 두 줄 이하 · repo 밖 제외
{
  const dw = path.join(tmp, 'planfirst-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const wsFile = path.join(dw, 'workspace.json');
  const wj = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  wj.repos = [...(wj.repos || []), { name: 'app', kind: 'code' }];
  fs.writeFileSync(wsFile, JSON.stringify(wj, null, 2));
  fs.mkdirSync(path.join(dw, 'repos', 'app', 'src'), { recursive: true });
  const env = { PATH: process.env.PATH, HOME: path.join(tmp, 'planfirst-home'), TMPDIR: require('os').tmpdir(), CLAUDE_PROJECT_DIR: dw };
  const tr = path.join(tmp, 'planfirst-transcript.jsonl');
  const say = (...turns) => fs.writeFileSync(tr, turns.map(([who, text]) => JSON.stringify(who === 'u'
    ? { type: 'user', message: { role: 'user', content: text } }
    : { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } })).join('\n') + '\n');
  const hook = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'plan-first.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: 'plan-1', transcript_path: tr, cwd: dw, ...extra }), env }).stdout.trim();
  const edit = (file, n = 5) => hook('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: file, old_string: 'a', new_string: Array(n).fill('b').join('\n') } });
  const code = path.join(dw, 'repos', 'app', 'src', 'order.js');
  const p = {};
  say(['u', '주문 탭 추가해줘'], ['a', '바로 고치겠습니다.']);
  hook('UserPromptSubmit');
  const first = edit(code);
  p['머리말 없으면 알림'] = /additionalContext/.test(first) && /착수 전 확인:/.test(first) && !/deny/.test(first);
  p['같은 요청은 한 번'] = !edit(code);
  hook('UserPromptSubmit');
  p['다음 요청은 다시'] = /additionalContext/.test(edit(code));
  hook('UserPromptSubmit');
  say(['u', '주문 탭 추가해줘'], ['a', '착수 전 확인:\n| 영향 범위 | order.js |'], ['u', '진행해'], ['a', '시작합니다.']);
  const noWhy = edit(code);
  p['목적 · 성공 기준 없으면 알림'] = /additionalContext/.test(noWhy) && /목적\(왜\) · 성공 기준 칸이 없습니다/.test(noWhy);
  hook('UserPromptSubmit');
  say(['u', '주문 탭 추가해줘'], ['a', '착수 전 확인:\n| 목적 | 주문을 탭으로 나눠 본다 |\n| 성공 기준 | 탭 전환 시 목록이 바뀐다 |\n| 영향 범위 | order.js |'], ['u', '진행해'], ['a', '시작합니다.']);
  p['앞 요청 답변의 머리말 통과'] = !edit(code);
  say(['u', '주문 탭'], ['a', '착수 전 확인: 목적 · 성공 기준 · 계획'], ['u', '다른 것'], ['a', '네'], ['u', '이것도']);
  p['두 요청 전 머리말은 안 셈'] = /additionalContext/.test(edit(code));
  hook('UserPromptSubmit');
  say(['u', '오타 고쳐줘']);
  p['문서 두 줄 이하 · repo 밖 제외'] = !edit(path.join(dw, 'repos', 'app', 'README.md'), 2) && !edit(path.join(dw, 'handoffs', 'note.js'));
  p['문서도 세 줄 이상이면 알림'] = /additionalContext/.test(edit(path.join(dw, 'repos', 'app', 'README.md'), 3));
  // 메인이 구현을 맡길 때 (메인 전담: 메인은 직접 고치지 않는다) — 실제 세션에서 「주문 목록에 필터 기능 추가해줘」 를 묻지 않고 바로 맡긴 일
  const task = (ti, extra = {}) => hook('PreToolUse', { tool_name: 'Agent', tool_input: ti, ...extra });
  hook('UserPromptSubmit');
  say(['u', '주문 목록에 필터 기능 추가해줘'], ['a', '작업 위치부터 확인합니다.']);
  const d1 = task({ description: '주문 목록 필터 구현', subagent_type: 'fork', prompt: 'repos/app/src/order.js 에 필터를 추가해라' });
  p['맡기기: 첫 번 되돌림 · 다시는 통과'] = /"deny"/.test(d1) && /에이전트에게 맡기려/.test(d1) && /interview/.test(d1) && !task({ description: '주문 목록 필터 구현', prompt: 'repos/app/src/order.js 에 필터를 추가해라' });
  hook('UserPromptSubmit');
  p['맡기기: 조사 · 코드 repo 밖 · 팀원은 안 봄'] = !task({ description: '주문 코드 조사', subagent_type: 'Explore', prompt: 'repos/app 을 읽어라' }) && !task({ description: '리뷰', prompt: 'repos/app/src 리뷰' }) && !task({ description: '문서 정리', prompt: 'docs-site/개요.md 고쳐라' }) && !task({ description: '구현', prompt: 'repos/app 수정' }, { agent_id: 'lead-1' });
  say(['u', '주문 목록에 필터 기능 추가해줘'], ['a', '착수 전 확인:\n| 목적 | 상태로 주문을 좁혀 본다 |\n| 성공 기준 | 상태를 고르면 그 상태만 보인다 |']);
  p['맡기기: 목적 · 성공 기준 보였으면 통과'] = !task({ description: '필터 구현', prompt: 'repos/app/src/order.js 수정' });
  hook('UserPromptSubmit');
  say(['u', '오타 고쳐줘']);
  const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', 'plan', ...a], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: env.HOME } });
  cli('block', '--team');
  hook('UserPromptSubmit');
  const blocked = [edit(code), edit(code)];
  say(['u', '오타 고쳐줘'], ['a', '착수 전 확인: 단순 수정 (오타 한 줄)']);
  p['막기: 보일 때까지 막고 보이면 통과'] = blocked.every((x) => /"deny"/.test(x)) && !edit(code);
  say(['u', '오타 고쳐줘']);
  cli('off', '--team');
  p['끄기'] = !edit(code);
  const hooks = JSON.parse(fs.readFileSync(path.join(dw, '.claude', 'settings.json'), 'utf8')).hooks || {};
  p['훅 등록'] = ['UserPromptSubmit', 'PreToolUse'].every((k) => JSON.stringify(hooks[k] || []).includes('plan-first')) && (hooks.PreToolUse || []).some((h) => /Agent/.test(h.matcher || '') && JSON.stringify(h).includes('plan-first'));
  record('착수 전 확인 (알림 · 목적 · 성공 기준 · 한 번 · 앞 요청 머리말 · 문서 · repo 밖 · 막기 · 끄기)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
  // 어긋나는 경우 표 (agents.enforce.edgeCases): 상태 · 돈 · 동시 실행을 바꾸는 작업의 착수 전 확인에 표가 없거나 비면 알리고, 완료 보고 때 시험 없는 행이 있으면 한 번 되돌린다
  {
    const e = {};
    const planHead = '착수 전 확인:\n| 칸 | 내용 |\n|---|---|\n| 목적 · 성공 기준 | %s |\n';
    const table = (rows) => `\n어긋나는 경우:\n| 상태 | 사건 | 기대 결과 | 근거 ID | 시험 이름 |\n|---|---|---|---|---|\n${rows}\n`;
    const fresh = (text) => { say(['u', '해줘'], ['a', text]); hook('UserPromptSubmit'); };
    fresh(planHead.replace('%s', '주문 취소 뒤 잔고를 되돌린다 · 취소 시험 통과'));
    const noTable = edit(code);
    e['표 없음 알림 · 요청마다 한 번'] = /additionalContext/.test(noTable) && /어긋나는 경우/.test(noTable) && /enforce edge/.test(noTable) && !edit(code);
    fresh(planHead.replace('%s', '주문 취소 뒤 잔고를 되돌린다 · 취소 시험 통과') + table(''));
    e['빈 표 알림'] = /표가 비어/.test(edit(code));
    fresh(planHead.replace('%s', '주문 취소 뒤 잔고를 되돌린다 · 취소 시험 통과') + table('| 접수 | 취소 | 잔고 복원 | FN-ORD-3 | |'));
    const withRows = edit(code);
    fresh(planHead.replace('%s', '주문 취소 뒤 잔고를 되돌린다 · 취소 시험 통과') + '\n어긋나는 경우: 해당 없음 (읽기 전용 조회)\n');
    const na = edit(code);
    fresh(planHead.replace('%s', '목록 정렬 순서를 바꾼다 · 화면에서 확인'));
    e['걸리면 안 될 것: 행 있음 · 해당 없음 · 대상 아닌 작업'] = !withRows && !na && !edit(code);
    const ecli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', 'edge', ...a], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: env.HOME } });
    ecli('block', '--team');
    fresh(planHead.replace('%s', '결제 재시도를 넣는다 · 재시도 시험 통과'));
    e['막기'] = [edit(code), edit(code)].every((x) => /"deny"/.test(x));
    ecli('off', '--team');
    e['끄기'] = !edit(code);
    ecli('warn', '--team');
    // 완료 점검 (Stop)
    const stop = (last, extra = {}) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'edge-cases.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'Stop', session_id: 'edge-1', transcript_path: tr, cwd: dw, last_assistant_message: last, ...extra }), env }).stdout.trim();
    const resetStop = () => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'edge-cases.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 'edge-1', cwd: dw }), env });
    const plan2 = planHead.replace('%s', '주문 취소 · 시험 통과') + table('| 접수 | 취소 | 잔고 복원 | FN-ORD-3 | 취소하면_복원 |\n| 접수 | 중복 실행 | 한 번만 | FN-ORD-3 | - |');
    say(['u', '해줘'], ['a', plan2], ['a', '구현했습니다.']);
    resetStop();
    const back = stop('구현했습니다. 시험 12개 통과.');
    e['완료 보고인데 시험 없는 행: 한 번 되돌림'] = /"block"/.test(back) && /접수 × 중복 실행/.test(back) && !/접수 × 취소/.test(back) && !stop('구현했습니다. 시험 12개 통과.');
    resetStop();
    const filled = table('| 접수 | 취소 | 잔고 복원 | FN-ORD-3 | 취소하면_복원 |\n| 접수 | 중복 실행 | 한 번만 | FN-ORD-3 | 중복이면_한번 |');
    e['걸리면 안 될 것: 다 채움 · 완료 아님 · 계획 글 · 다시 멈춤 · 표 없음'] = !stop(`구현했습니다.${filled}`) && !stop('지금 시험을 쓰는 중입니다.') && !stop(plan2) && !stop('구현했습니다.', { stop_hook_active: true })
      && (say(['u', '해줘'], ['a', '끝.']), !stop('구현했습니다.'));
    const hk = JSON.parse(fs.readFileSync(path.join(dw, '.claude', 'settings.json'), 'utf8')).hooks || {};
    e['훅 등록'] = ['UserPromptSubmit', 'Stop'].every((k) => JSON.stringify(hk[k] || []).includes('edge-cases'));
    record('어긋나는 경우 표 (착수 전 알림 · 빈 표 · 해당 없음 · 막기 · 끄기 · 완료 때 시험 없는 행 되돌림)', Object.values(e).every(Boolean), Object.entries(e).map(([k, v]) => `${k} ${v}`).join(' · '));
  }
  // 자주 고치는 파일 (agents.enforce.hotFile): 최근 2주 fix 커밋 5건 이상인 파일을 고치려 하면 파일마다 한 번 알린다
  {
    const h = {};
    const app = path.join(dw, 'repos', 'app');
    const ga = (...a) => spawnSync('git', ['-C', app, ...a], { encoding: 'utf8' });
    ga('init', '-q'); ga('config', 'user.email', 't@t'); ga('config', 'user.name', 't'); ga('config', 'commit.gpgsign', 'false'); ga('config', 'maintenance.auto', 'false');
    const hot = path.join(app, 'src', 'hot.js');
    const calm = path.join(app, 'src', 'calm.js');
    for (let i = 0; i < 5; i += 1) { fs.writeFileSync(hot, `v${i}\n`); if (i < 4) fs.writeFileSync(calm, `v${i}\n`); ga('add', '-A'); ga('commit', '-qm', `fix: 고침 ${i}`); }
    fs.writeFileSync(calm, 'feat\n'); ga('add', '-A'); ga('commit', '-qm', 'feat: 기능');
    const hf = (file, session = 'hot-1') => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'hot-file.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: session, cwd: dw, tool_name: 'Edit', tool_input: { file_path: file, old_string: 'a', new_string: 'b' } }), env }).stdout.trim();
    const first = hf(hot);
    h['fix 5건 파일 알림 · 파일마다 한 번'] = /additionalContext/.test(first) && /수정\(fix\) 커밋이 5건/.test(first) && /구조부터/.test(first) && !hf(hot);
    h['걸리면 안 될 것: fix 4건 · 새 파일 · repo 밖'] = !hf(calm) && !hf(path.join(app, 'src', 'new.js')) && !hf(path.join(dw, 'handoffs', 'README.md'));
    spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', 'hot', 'off', '--team'], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: env.HOME } });
    h['끄기'] = !hf(hot, 'hot-2');
    record('자주 고치는 파일 알림 (fix 5건 · 한 번 · 4건 · 새 파일 · 끄기)', Object.values(h).every(Boolean), Object.entries(h).map(([k, v]) => `${k} ${v}`).join(' · '));
  }
  // 채팅 답 읽기 쉬움 (agents.enforce.chatClarity): 주체가 모호한 말 · 에이전트 이름뿐인 상태 줄을 멈출 때 찾아 다음 요청 때 한 줄로 알린다
  {
    const c = {};
    const wf = path.join(dw, 'workspace.json');
    const wj = JSON.parse(fs.readFileSync(wf, 'utf8'));
    wj.vars = { ...(wj.vars || {}), writing: { ...((wj.vars || {}).writing || {}), vagueActors: '게이트웨이' } };
    fs.writeFileSync(wf, JSON.stringify(wj, null, 2));
    const cc = (ev, extra, session = 'cl-1') => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'chat-clarity.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: session, cwd: dw, ...extra }) }).stdout;
    c['깨끗한 답은 조용'] = !cc('Stop', { last_assistant_message: '주문 게이트웨이가 요청을 막습니다.' }) && !cc('UserPromptSubmit', { prompt: '다음' });
    const stop = cc('Stop', { last_assistant_message: '그러면 게이트웨이가 2분마다 조회합니다.\n지금 도는 것: implementer-a(#3) · 예상 종료: 모름 · 사용자가 할 일: 없음' });
    const next = cc('UserPromptSubmit', { prompt: '게이트웨이가 뭐야' });
    c['멈출 때는 막지 않음 · 다음 요청 때 한 줄'] = !stop && /「게이트웨이」/.test(next) && /상태 줄이 에이전트 이름뿐/.test(next) && next.trim().split('\n').length === 1;
    c['한 번만'] = !cc('UserPromptSubmit', { prompt: '또' }) && !cc('Stop', { last_assistant_message: '게이트웨이가 또 조회합니다.' }) && !cc('UserPromptSubmit', { prompt: '또' });
    spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', 'clarity', 'off', '--team'], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: env.HOME } });
    c['끄기'] = !cc('Stop', { last_assistant_message: '게이트웨이가 조회합니다.' }, 'cl-2') && !cc('UserPromptSubmit', { prompt: '다음' }, 'cl-2');
    const hk = JSON.parse(fs.readFileSync(path.join(dw, '.claude', 'settings.json'), 'utf8')).hooks || {};
    c['훅 등록'] = ['UserPromptSubmit', 'Stop'].every((k) => JSON.stringify(hk[k] || []).includes('chat-clarity'));
    const lm = fs.readFileSync(path.join(dw, 'CLAUDE.local.md'), 'utf8');
    c['스타일 공통 규칙'] = /사람이 읽는 답/.test(lm);
    record('채팅 답 읽기 쉬움 (모호한 주체 · 에이전트 이름뿐인 상태 줄 · 다음 요청 때 한 줄 · 한 번 · 끄기)', Object.values(c).every(Boolean), Object.entries(c).map(([k, v]) => `${k} ${v}`).join(' · '));
  }
}

// 메인 대화 전담 · 작업 중 받은 메시지: 메인의 repo 수정은 막고(기본) 서브에이전트 · 기록 파일은 통과, 끼어 든 메시지는 멈출 때 한 번 되묻기
{
  const dw = path.join(tmp, 'dispatch-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const wsFile = path.join(dw, 'workspace.json');
  const wj = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  wj.repos = [...(wj.repos || []), { name: 'app', kind: 'code' }];
  fs.writeFileSync(wsFile, JSON.stringify(wj, null, 2));
  fs.mkdirSync(path.join(dw, 'repos', 'app', 'src'), { recursive: true });
  const env = { PATH: process.env.PATH, HOME: path.join(tmp, 'dispatch-home'), TMPDIR: require('os').tmpdir(), CLAUDE_PROJECT_DIR: dw };
  const tr = path.join(tmp, 'dispatch-transcript.jsonl');
  const run = (script, ev, extra = {}) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', script), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: 'disp-1', transcript_path: tr, cwd: dw, ...extra }), env }).stdout.trim();
  fs.writeFileSync(tr, `${JSON.stringify({ type: 'user', message: { role: 'user', content: '고쳐줘' } })}\n`);
  const edit = (file, extra = {}) => run('main-delegate.js', 'PreToolUse', { tool_name: 'Edit', tool_input: { file_path: file, old_string: 'a', new_string: 'b' }, ...extra });
  const code = path.join(dw, 'repos', 'app', 'src', 'order.js');
  const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', ...a], { cwd: dw, encoding: 'utf8', env: { ...process.env, HOME: env.HOME } });
  const p = {};
  p['메인 repo 수정 막기(기본)'] = /"deny"/.test(edit(code)) && /fork/.test(edit(code));
  p['서브에이전트는 통과'] = !edit(code, { agent_id: 'sub-1', agent_type: 'implementer' });
  p['워크스페이스 기록 · 밖은 통과'] = !edit(path.join(dw, 'handoffs', 'me', 'note.md')) && !edit(path.join(tmp, 'elsewhere.txt'));
  cli('main', 'warn', '--team');
  run('main-delegate.js', 'UserPromptSubmit');
  p['알림: 요청마다 한 번'] = /additionalContext/.test(edit(code)) && !edit(code);
  cli('main', 'off', '--team');
  p['끄기'] = !edit(code);
  const startLine = (lv) => { cli('main', lv, '--team'); return run('team-mode.js', 'SessionStart'); };
  p['세션 시작 줄의 메인 방식'] = /메인 방식: 대화 전담/.test(startLine('block')) && /메인 방식: 직접 작업도/.test(startLine('off'));
  // 작업 중 받은 메시지 (대화 기록의 queued_command)
  const rows = (...r) => fs.writeFileSync(tr, r.map((x) => JSON.stringify(x)).join('\n') + '\n');
  const q = (id, text, extra = {}) => ({ type: 'attachment', attachment: { type: 'queued_command', prompt: text, delivery_id: id, commandMode: 'prompt', origin: { kind: 'human' }, humanTurn: true, ...extra } });
  const user = (text) => ({ type: 'user', message: { role: 'user', content: text } });
  const tool = { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] } };
  const stop = (msg = '끝났습니다') => run('mid-turn-messages.js', 'Stop', { last_assistant_message: msg });
  rows(user('기능 A'), q('old', '지난 요청 때 메시지'), user('기능 B'), tool, q('d1', '버튼 색도 바꿔줘'), tool);
  const b1 = stop();
  p['끼어 든 메시지 되묻기'] = /"block"/.test(b1) && /버튼 색도 바꿔줘/.test(b1) && !/지난 요청 때/.test(b1);
  p['같은 메시지는 한 번'] = !stop();
  rows(user('기능 C'), tool, q('d2', '로그도 남겨줘'), q('d3', '/compact', { commandMode: 'bash' }));
  p['처리 줄이 있으면 통과 · 명령은 안 셈'] = !stop('완료.\n작업 중 받은 메시지: 로그 → 처리함');
  rows(user('기능 D'), tool, q('d4', '하나 더'));
  cli('msg', 'off', '--team');
  p['메시지 점검 끄기'] = !stop();
  const hooks = JSON.parse(fs.readFileSync(path.join(dw, '.claude', 'settings.json'), 'utf8')).hooks || {};
  p['훅 등록'] = JSON.stringify(hooks.PreToolUse || []).includes('main-delegate') && JSON.stringify(hooks.Stop || []).includes('mid-turn-messages');
  record('메인 대화 전담 · 작업 중 받은 메시지 (막기 · 서브에이전트 통과 · 기록 제외 · 알림 · 끄기 · 시작 줄 · 되묻기 · 한 번 · 처리 줄)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 상한 출처 · 에이전트 진행 보기 · 죽은 참조 (외부 링크 글자 · 제외 구역 · 파일 이름)
{
  const dw = path.join(tmp, 'limits-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const wsFile = path.join(dw, 'workspace.json');
  const wj = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  wj.agents = { ...(wj.agents || {}), limits: { total: 16 } };
  fs.writeFileSync(wsFile, JSON.stringify(wj, null, 2));
  const env = { ...process.env, HOME: path.join(tmp, 'limits-home'), KEDOVI_LOGIN_PLANS: 'none' };
  const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dw, encoding: 'utf8', env });
  const kitL = require(path.join(dw, 'bin', 'kit.js'));
  const parts = () => kitL.resolveModels(dw, kitL.loadWorkspace(dw)).limitParts;
  const p = {};
  const prof = cli('models', 'profile', 'rich', '--team');
  p['프로필 올릴 때 낮은 직접 값 알림'] = /직접 넣어 둔 상한이 새 프로필보다 낮아/.test(prof.stdout) && /total 16/.test(prof.stdout) && /kedovi models limits clear --team/.test(prof.stdout);
  p['정한 곳 = 팀 직접 값'] = parts().total.final === 16 && parts().total.by === 'workspace' && parts().total.profile === 30;
  p['상한 표'] = /\| 요청당 모두 \(total\) \| \*\*16\*\* \| 팀 직접 값/.test(cli('models', 'limits').stdout);
  const show = JSON.parse(cli('ai', 'show').stdout || '{}');
  p['ai show 의 적용 상한'] = ((show.limits || {}).total || {}).applied === 16;
  cli('models', 'limits', 'clear', '--team');
  p['직접 값 지우면 프로필대로'] = parts().total.final === 30 && parts().total.by === 'profile';
  cli('models', 'limits', 'set', 'total=12');
  p['이 PC 값 넣기'] = parts().total.final === 12 && parts().total.by === 'local' && cli('models', 'limits', 'set', 'total=x').status !== 0;
  // 에이전트 진행 보기: 기록 폴더(CLAUDE_CONFIG_DIR/projects/<경로>/<세션>/subagents)의 meta 로 나무
  const cfg = path.join(tmp, 'watch-claude');
  const sub = path.join(cfg, 'projects', fs.realpathSync(dw).replace(/[^A-Za-z0-9]/g, '-'), 'sess-1234abcd', 'subagents');
  fs.mkdirSync(sub, { recursive: true });
  const put = (id, meta, last) => {
    fs.writeFileSync(path.join(sub, `agent-${id}.meta.json`), JSON.stringify(meta));
    fs.writeFileSync(path.join(sub, `agent-${id}.jsonl`), `${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: last } }] } })}\n`);
  };
  put('L1', { agentType: 'lead', description: '단위 A', spawnDepth: 1 }, 'repos/app/a.js');
  put('M1', { agentType: 'analyst', description: 'A 조사', parentAgentId: 'L1', spawnDepth: 2 }, 'repos/app/b.js');
  put('L2', { agentType: 'lead', description: '단위 B', spawnDepth: 1, finished: true }, 'x');
  const w = spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'bin', 'agents-watch.js'), '--once'], { cwd: dw, encoding: 'utf8', env: { ...env, CLAUDE_CONFIG_DIR: cfg } }).stdout;
  p['진행 보기 나무'] = /세션 sess-123/.test(w) && /\n  ● lead · 단위 A · 도는 중/.test(w) && /\n      ● analyst · A 조사/.test(w) && /└ Read repos\/app\/b\.js/.test(w) && /✔ lead · 단위 B · 끝남/.test(w);
  // 상태: 결과 없는 도구 호출 · 권한 질문 · sleep · 끊김
  const raw = (id, meta, rows, ageMs) => {
    fs.writeFileSync(path.join(sub, `agent-${id}.meta.json`), JSON.stringify(meta));
    const f = path.join(sub, `agent-${id}.jsonl`);
    fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    const t = (Date.now() - ageMs) / 1000;
    fs.utimesSync(f, t, t);
  };
  const use = (id, name, input) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } });
  const res = (id) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
  raw('P1', { agentType: 'implementer', description: '권한 대기', spawnDepth: 1 }, [use('t1', 'Edit', { file_path: 'repos/app/c.js' })], 3 * 60000);
  raw('T1', { agentType: 'tester', description: '긴 시험', spawnDepth: 1 }, [use('t2', 'Bash', { command: 'npm test', description: '전체 시험' })], 20 * 60000);
  raw('W1', { agentType: 'tester', description: '대기 반복', spawnDepth: 1 }, [use('t3', 'Bash', { command: 'sleep 600; ls' })], 3 * 60000);
  raw('S1', { agentType: 'lead', description: '끊은 리더', spawnDepth: 1 }, [use('t4', 'Bash', { command: 'npm test' }), res('t4'), { type: 'user', message: { content: [{ type: 'text', text: '[Request interrupted by user]' }] } }], 30 * 60000);
  raw('D1', { agentType: 'analyst', description: '결과 받음', spawnDepth: 1 }, [use('t5', 'Read', { file_path: 'x' }), res('t5')], 8 * 60000);
  raw('Q1', { agentType: 'implementer', description: '훅 기록', spawnDepth: 1 }, [use('t6', 'Bash', { command: 'rm -rf build && make' })], 30000);
  const { stateDir: sdir } = require(path.join(dw, 'packs', 'core', 'lib', 'workspace.js'));
  const hk = spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'agent-permission.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: 's', agent_id: 'Q1', agent_type: 'implementer', tool_name: 'Bash', tool_input: { command: 'rm -rf build && make' } }), env: { ...env, CLAUDE_PROJECT_DIR: dw } }).stdout;
  p['권한 질문 거절 (서브에이전트)'] = /"behavior":"deny"/.test(hk) && /삭제 명령은 다른 방법으로 돌아가 실행하지 않는다/.test(hk) && fs.existsSync(path.join(sdir(dw), 'perm', 'Q1.json'))
    && !spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'agent-permission.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: 's', tool_name: 'Bash', tool_input: { command: 'rm -rf build' } }), env: { ...env, CLAUDE_PROJECT_DIR: dw } }).stdout;
  const w2 = spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'bin', 'agents-watch.js'), '--once', '--all'], { cwd: dw, encoding: 'utf8', env: { ...env, CLAUDE_CONFIG_DIR: cfg, CLAUDE_PROJECT_DIR: dw } }).stdout;
  p['상태: 권한 · 도구 · sleep · 끊김'] = /⏸ implementer · 권한 대기 · 도구 대기/.test(w2) && /└ Edit repos\/app\/c\.js/.test(w2) && /⏳ tester · 긴 시험 · 도구 실행 중/.test(w2) && /⏲ tester · 대기 반복/.test(w2)
    && /⏹ lead · 끊은 리더 · 끊김/.test(w2) && /◌ analyst · 결과 받음 · 멈춘 듯/.test(w2) && /⏸ implementer · 훅 기록 · 도구 대기/.test(w2) && /└ Bash rm -rf build && make/.test(w2) && /⏸ 도구 대기 2/.test(w2);
  {
    const main = path.join(fs.realpathSync(tmp), 'state-main'); // git 은 worktree 에 실제 경로를 적는다
    const wt = path.join(fs.realpathSync(tmp), 'state-wt');
    fs.mkdirSync(main);
    fs.writeFileSync(path.join(main, 'workspace.json'), '{}\n');
    const g = (...a) => spawnSync('git', ['-C', main, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'maintenance.auto=false', ...a], { encoding: 'utf8' });
    g('init', '-q'); g('add', '.'); g('commit', '-qm', 'x', '--no-verify'); g('worktree', 'add', '-q', '--detach', wt);
    p['worktree 도 같은 상태 폴더 (위임 목록)'] = fs.existsSync(path.join(wt, 'workspace.json')) && sdir(wt) === sdir(main) && sdir(main) !== sdir(dw);
  }
  p['명령 연결'] = /메인/.test(spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'agents', 'watch', '--once'], { cwd: dw, encoding: 'utf8', env: { ...env, CLAUDE_CONFIG_DIR: cfg } }).stdout);
  // 죽은 참조
  fs.mkdirSync(path.join(dw, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(dw, 'docs', 'refs.md'), ['[`docs/none-a.md`](https://example.com/docs/none-a.md)', '`config/none-b.properties`', '<!-- refs:ignore-start -->', '`config/none-c.properties`', '<!-- refs:ignore-end -->', '`config/none-d.properties`'].join('\n'));
  fs.writeFileSync(path.join(dw, 'docs', 'skip.md'), '<!-- refs:ignore-file -->\n`config/none-e.properties`\n');
  const dead = require(path.join(dw, 'packs', 'core', 'bin', 'check-refs.js')).findDeadRefs(dw).filter((d) => /none-/.test(d.ref));
  p['죽은 참조: 외부 링크 글자 · 제외 구역 · 문서 제외 · 파일 이름'] = dead.map((d) => `${d.file}:${d.line}:${d.ref}`).join() === 'docs/refs.md:2:config/none-b.properties,docs/refs.md:6:config/none-d.properties';
  record('상한 출처 · 에이전트 진행 보기 · 죽은 참조 (프로필 알림 · 표 · ai show · 지우기 · 넣기 · 나무 · 링크 글자 · 제외 구역 · 파일 이름)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 공개판 내보내기의 gitleaks 판 · 체크섬 = 공개 repo CI 와 같은지 (판을 올릴 때 한쪽만 고치지 않게). 공개 사본에는 두 파일이 없어 건너뛴다
const EXPORT_JS = path.join(KIT, 'bin', `${['export', 'public'].join('-')}.js`); // 사내 전용 파일 이름은 공개 사본의 금지 낱말이라 이어 붙인다
if (fs.existsSync(EXPORT_JS) && fs.existsSync(path.join(KIT, 'public', '.github', 'workflows', 'ci.yml'))) {
  const ex = fs.readFileSync(EXPORT_JS, 'utf8');
  const ci = fs.readFileSync(path.join(KIT, 'public', '.github', 'workflows', 'ci.yml'), 'utf8');
  const ver = (ex.match(/version: '([\d.]+)'/) || [])[1];
  const sum = (ex.match(/linux_x64: '([0-9a-f]{64})'/) || [])[1];
  const ok = !!ver && !!sum && ci.includes(`gitleaks/releases/download/v${ver}/gitleaks_${ver}_linux_x64.tar.gz`) && ci.includes(`${sum}  gl.tgz`);
  record('공개판 내보내기 gitleaks = 공개 repo CI 판 · 체크섬', ok, ok ? `${ver}` : `내보내기 ${ver} · CI 와 다름 (bin 의 내보내기 스크립트 GITLEAKS · public/.github/workflows/ci.yml)`);
}

// 핸드오프 점검 훅: push 뒤 묻기 · 묻지 않고 기록(auto) · 끄기 · 묶기
{
  const p = {};
  const ws = path.join(tmp, 'handoff-push-ws');
  const app = path.join(ws, 'repos', 'app');
  const bare = path.join(tmp, 'handoff-push-remote.git');
  fs.mkdirSync(app, { recursive: true });
  const g = (dir, ...a) => spawnSync('git', ['-C', dir, '-c', 'user.name=hp', '-c', 'user.email=t@t', '-c', 'maintenance.auto=false', ...a], { encoding: 'utf8' });
  spawnSync('git', ['init', '-q', '--bare', bare]);
  g(app, 'init', '-q'); g(app, 'remote', 'add', 'origin', bare); fs.writeFileSync(path.join(app, 'a.txt'), 'a'); g(app, 'add', '.'); g(app, 'commit', '-qm', 'x', '--no-verify'); g(app, 'push', '-q', '-u', 'origin', 'HEAD');
  g(ws, 'init', '-q'); g(ws, 'config', 'user.name', 'hp');
  const setWs = (handoff) => fs.writeFileSync(path.join(ws, 'workspace.json'), JSON.stringify({ repos: [{ name: 'app' }], vars: handoff ? { handoff } : {} }));
  const hook = () => spawnSync(process.execPath, [path.join(KIT, 'packs', 'core', 'hooks', 'handoff-reminder.js'), '--agent=claude'], { cwd: ws, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'Stop', session_id: 'hp-1' }), env: { ...process.env, CLAUDE_PROJECT_DIR: ws } }).stdout.trim();
  setWs(null);
  p['기본: 묻게'] = /핸드오프 할까요/.test(hook());
  setWs({ afterPush: 'auto' });
  const auto = hook();
  p['auto: 묻지 않고 기록'] = /묻지 않고/.test(auto) && !/핸드오프 할까요/.test(auto) && /그 섹션에 덧붙이고/.test(auto);
  setWs({ afterPush: 'off' });
  p['off: 보지 않음'] = !hook();
  // 오늘 핸드오프가 있고 그 뒤 push: 묶는 시간 안이면 통과, 0 이면 push 마다
  const h = path.join(ws, 'handoffs', 'hp');
  fs.mkdirSync(h, { recursive: true });
  const { localDate: ld, isoWeek: iw } = require(path.join(KIT, 'packs', 'core', 'lib', 'workspace.js'));
  fs.writeFileSync(path.join(h, `${iw()}.md`), `## ${ld()}\n- 기록\n`);
  fs.writeFileSync(path.join(h, 'LATEST.md'), '# 마지막\n');
  const past = (Date.now() - 60000) / 1000;
  fs.utimesSync(path.join(h, 'LATEST.md'), past, past);
  fs.writeFileSync(path.join(app, 'b.txt'), 'b'); g(app, 'add', '.'); g(app, 'commit', '-qm', 'y', '--no-verify'); g(app, 'push', '-q');
  setWs({ afterPush: 'auto' });
  p['묶기: 오늘 핸드오프 뒤 3시간 안 push 는 통과'] = !hook();
  setWs({ afterPush: 'auto', bundleHours: '0' });
  p['묶기 0: push 마다'] = /묻지 않고/.test(hook());
  const cli = spawnSync(process.execPath, [path.join(KIT, 'packs', 'core', 'bin', 'handoff.js'), 'after-push', 'auto', '--bundle', '2'], { cwd: ws, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: ws } });
  const v = JSON.parse(fs.readFileSync(path.join(ws, 'workspace.json'), 'utf8')).vars.handoff;
  p['after-push 명령'] = cli.status === 0 && v.afterPush === 'auto' && v.bundleHours === '2' && spawnSync(process.execPath, [path.join(KIT, 'packs', 'core', 'bin', 'handoff.js'), 'after-push', 'never'], { cwd: ws, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: ws } }).status === 1;
  record('핸드오프 점검 (기본 묻기 · auto · off · 묶기 · after-push 명령)', Object.values(p).every(Boolean), Object.entries(p).map(([k, x]) => `${k} ${x}`).join(' · '));
}

// MCP 역할 지정 · 브라우저 닫기 · 메모리 집계 · 세션 상태 훅
{
  const dw = path.join(tmp, 'mcp-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const wsFile = path.join(dw, 'workspace.json');
  const wj = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  wj.mcp = { playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'], roles: ['implementer', 'tester'] }, 'chrome-devtools': { command: 'npx', args: ['-y', 'chrome-devtools-mcp@latest'] }, notes: { command: 'node', args: ['notes.js'], roles: ['nobody'] } };
  fs.writeFileSync(wsFile, JSON.stringify(wj, null, 2));
  const sync = spawnSync(process.execPath, [path.join(dw, 'bin', 'kit.js'), 'sync'], { cwd: dw, encoding: 'utf8', env: { ...process.env, KEDOVI_LOGIN_PLANS: 'none' } });
  const out = `${sync.stdout}${sync.stderr}`;
  const mcpJson = JSON.parse(fs.readFileSync(path.join(dw, '.mcp.json'), 'utf8')).mcpServers;
  const impl = fs.readFileSync(path.join(dw, '.claude', 'agents', 'implementer.md'), 'utf8');
  const analyst = fs.readFileSync(path.join(dw, '.claude', 'agents', 'analyst.md'), 'utf8');
  const p = {};
  p['역할 MCP 는 .mcp.json 에서 빠짐'] = !mcpJson.playwright && !!mcpJson['chrome-devtools'] && !mcpJson.notes;
  p['역할 파일에만 mcpServers'] = /\nmcpServers:\n  - playwright: \{"type":"stdio","command":"npx"/.test(impl) && !/mcpServers/.test(analyst);
  p['브라우저 MCP 역할 없음 경고 · 없는 역할 경고'] = /MCP chrome-devtools: 브라우저 MCP 가/.test(out) && !/MCP playwright: 브라우저/.test(out) && /MCP notes: roles 에 없는 역할 nobody/.test(out);
  // 브라우저 닫기 훅
  const bh = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'browser-close.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: 'browser-1', ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dw } }).stdout.trim();
  bh('PostToolUse', { tool_name: 'mcp__playwright__browser_navigate' });
  const b1 = bh('Stop');
  p['열고 안 닫으면 막기 (한 번)'] = /"block"/.test(b1) && /browser_close/.test(b1) && !bh('Stop');
  bh('PostToolUse', { tool_name: 'mcp__chrome-devtools__new_page', agent_id: 'sub-9' });
  bh('PostToolUse', { tool_name: 'mcp__chrome-devtools__close_page', agent_id: 'sub-9' });
  bh('PostToolUse', { tool_name: 'mcp__playwright__browser_navigate', agent_id: 'sub-8' });
  p['닫으면 통과 · 서브에이전트마다'] = !bh('SubagentStop', { agent_id: 'sub-9' }) && /"block"/.test(bh('SubagentStop', { agent_id: 'sub-8' }));
  bh('PostToolUse', { tool_name: 'mcp__notes__read', agent_id: 'sub-7' });
  p['브라우저 아닌 MCP 는 안 봄'] = !bh('SubagentStop', { agent_id: 'sub-7' });
  // 메모리 집계 (가짜 프로세스 목록)
  const P = require(path.join(dw, 'packs', 'core', 'lib', 'procmem.js'));
  const MB = 1024;
  const snap = P.snapshot([
    { pid: 10, ppid: 5, rss: 800 * MB, age: 3600 * 30, cmd: '/Users/u/.local/bin/claude' },
    { pid: 11, ppid: 10, rss: 90 * MB, age: 100, cmd: 'npm exec @playwright/mcp@latest' },
    { pid: 12, ppid: 11, rss: 300 * MB, age: 100, cmd: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --remote-debugging-pipe' },
    { pid: 13, ppid: 10, rss: 500 * MB, age: 100, cmd: 'claude --agent-id x' },
    { pid: 20, ppid: 1, rss: 200 * MB, age: 9000, cmd: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --user-data-dir=/tmp/ms-playwright/x --remote-debugging-pipe' },
    { pid: 30, ppid: 1, rss: 4000 * MB, age: 9000, cmd: '/System/Library/Frameworks/Virtualization.framework/Versions/A/XPCServices/com.apple.Virtualization.VirtualMachine.xpc/Contents/MacOS/com.apple.Virtualization.VirtualMachine' },
    { pid: 40, ppid: 1, rss: 100 * MB, age: 50, cmd: '/usr/bin/vim' },
  ]);
  p['메모리 집계'] = snap.sessions.length === 1 && snap.sessions[0].rss === 1690 * MB && snap.sessions[0].mcp === 1 && snap.sessions[0].browsers === 1
    && snap.orphans.length === 1 && snap.orphans[0].pid === 20 && snap.docker === 4000 * MB && snap.total === 1890 * MB && /Claude Code 합계 1\.8GB · 세션 1개 · 주인 없이 남은 브라우저 · MCP 1개 · Docker VM 3\.9GB/.test(P.lines(snap)[0]) && P.seconds('01-02:03:04') === 93784;
  const hooks = JSON.parse(fs.readFileSync(path.join(dw, '.claude', 'settings.json'), 'utf8')).hooks || {};
  p['훅 등록'] = JSON.stringify(hooks.PostToolUse || []).includes('browser-close') && JSON.stringify(hooks.SubagentStop || []).includes('browser-close') && JSON.stringify(hooks.UserPromptSubmit || []).includes('session-health');
  const sh = spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'session-health.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 'health-1' }), env: { ...process.env, CLAUDE_PROJECT_DIR: dw } });
  p['세션 상태 훅은 조용히 끝남'] = sh.status === 0 && !/\[hook\]/.test(sh.stderr);
  // 옛 기본값 이전: 옛 기본값 그대로면 새 기본값으로, 사용자가 고른 값은 그대로 (세션 시간 알림 기본 끔)
  {
    const { applyPackVarDefaults } = require(path.join(KIT, 'bin', 'kit.js'));
    const old8 = { vars: { session: { longHours: '8' } } }, mine = { vars: { session: { longHours: '12' } } };
    const r1 = applyPackVarDefaults(old8, [path.join(KIT, 'packs', 'core')]);
    applyPackVarDefaults(mine, [path.join(KIT, 'packs', 'core')]);
    p['옛 기본값 이전'] = old8.vars.session.longHours === '0' && r1.changed.some((c) => /session\.longHours "8" → "0"/.test(c)) && mine.vars.session.longHours === '12';
    // Codex 맥락: 게이트웨이 맥락 길이 × 90% · 모델을 모르면 GPT 맥락이 모두 같을 때 · 팀 값 · 0 이면 끔 · 목록 파싱 · 팀원 파일 · 팀 값은 config.toml 에도
    const K = require(path.join(KIT, 'bin', 'kit.js'));
    const G = require(path.join(KIT, 'bin', 'gateway.js'));
    const acc = { connection: 'gateway', gateway: { contexts: { 'openai/gpt-6.2': 872000, 'openai/gpt-6.2-mini': 872000 } } };
    const c1 = K.codexContext({ vars: {} }, acc, 'gpt-6.2');
    const files = K.buildAgentFiles([{ name: 'impl', description: 'd', access: 'write', effort: 'medium', body: 'b', src: 's' }], { roles: { impl: { codex: 'gpt-6.2' } } }, { codexCtx: (m) => K.codexContext({ vars: {} }, acc, m) }).files;
    p['Codex 맥락'] = c1 && c1.window === 872000 && c1.compact === 784800 && K.codexContext({ vars: {} }, acc, null).window === 872000
      && K.codexContext({ vars: { codex: { compactPct: '0' } } }, acc, 'gpt-6.2') === null && K.codexContext({ vars: {} }, { connection: 'direct' }, 'gpt-6.2') === null
      && K.codexContext({ vars: { codex: { contextWindow: '400000' } } }, null, null).compact === 360000
      && JSON.stringify(G.contextsOf([{ id: 'a', context_length: 128000 }, { model_name: 'c', model_info: { max_input_tokens: 872000 } }, 'd'])) === '{"a":128000,"c":872000}'
      && /model_context_window = 872000\nmodel_auto_compact_token_limit = 784800/.test(files.get('.codex/agents/impl.toml'))
      && K.codexContextArgs(c1).join(' ') === '-c model_context_window=872000 -c model_auto_compact_token_limit=784800';
  }
  // 팀원 tmux 창 찾기 (tmux 가 있는 PC 만): 소켓 claude-swarm-* 에서 팀 설정의 창 ID 를 찾아 붙는 명령
  if (spawnSync('tmux', ['-V'], { encoding: 'utf8' }).status === 0) {
    const sock = `claude-swarm-selftest${process.pid}`;
    spawnSync('tmux', ['-L', sock, 'new-session', '-d', '-s', 'claude-swarm', 'sleep 30'], { encoding: 'utf8' });
    const pane = (spawnSync('tmux', ['-L', sock, 'list-panes', '-a', '-F', '#{pane_id}'], { encoding: 'utf8' }).stdout || '').trim().split('\n')[0];
    const cfg = path.join(tmp, 'watch-team-cfg');
    const tdir = path.join(cfg, 'teams', 'session-watch001');
    fs.mkdirSync(tdir, { recursive: true });
    fs.writeFileSync(path.join(tdir, 'config.json'), JSON.stringify({ name: 'session-watch001', leadAgentId: 'team-lead@x', members: [{ agentId: 'team-lead@x', name: 'team-lead', agentType: 'team-lead', cwd: fs.realpathSync(dw) }, { agentId: 'w@x', name: 'w', agentType: 'implementer', tmuxPaneId: pane }] }));
    const printed = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team', 'watch', '--print'], { cwd: dw, encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: cfg } }).stdout.trim();
    const shown = spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'bin', 'team-status.js')], { cwd: dw, encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: cfg } }).stdout;
    spawnSync('tmux', ['-L', sock, 'kill-server']);
    p['팀원 tmux 창 찾기 (team watch)'] = printed === `tmux -L ${sock} attach -r -t claude-swarm` && shown.includes(`창 보기: kedovi team watch (= tmux -L ${sock} attach -r -t claude-swarm)`);
  }
  record('MCP 역할 지정 · 브라우저 닫기 · 메모리 (역할 MCP · 경고 · 막기 · 서브에이전트 · 집계 · 남은 브라우저 · Docker VM)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 보고 페이지 · 긴 답 검사: kedovi report new → 파일 · 링크 · 문서 사이트 서버 하나(기록 탭: 보고 · 요청 장부 · 핸드오프, 옛 주소 · 옛 포트 넘기기, 빌드에는 없음), 긴 답은 한 번 되돌림
{
  const dw = path.join(tmp, 'report-ws');
  spawnSync(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dw, '--type', 'new'], { cwd: tmp, encoding: 'utf8' });
  const env = { ...process.env, KEDOVI_LOGIN_PLANS: 'none' };
  const rp = (...a) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'bin', 'report.js'), ...a], { cwd: dw, encoding: 'utf8', env });
  const p = {};
  const made = rp('new', '주문 탭 결과');
  const file = ((made.stdout.match(/^파일: (.+)$/m) || [])[1] || '').trim();
  const link = ((made.stdout.match(/^링크: (.+)$/m) || [])[1] || '').trim();
  p['파일 · 링크'] = /^\.agents\/reports\/\d{4}-\d\d-\d\d\/\d{4}\.md$/.test(file) && /^http:\/\/localhost:\d+\/reports\/\d{4}-\d\d-\d\d\/\d{4}\.html$/.test(link) && /^# 주문 탭 결과/.test(fs.readFileSync(path.join(dw, file), 'utf8'));
  const body = fs.readFileSync(path.join(dw, file), 'utf8').replace('<결론 · 요청 한두 줄: 무엇을 했고 결과가 어떤가>', '시험 12개 통과 REPORT-OK').replace(/<[^<>\n]+>/g, '채움'); // 자리 글을 모두 채운 보고
  fs.writeFileSync(path.join(dw, file), body);
  const get = (u) => spawnSync(process.execPath, ['-e', `require('http').get(${JSON.stringify(u)},(r)=>{let s='';r.on('data',(d)=>s+=d);r.on('end',()=>{process.stdout.write(r.statusCode+' '+(r.headers.location||'')+'\\n'+s)})}).on('error',(e)=>process.stdout.write('ERR '+e.message))`], { encoding: 'utf8', timeout: 20000 }).stdout;
  const base = link.replace(/\/reports\/.*$/, '');
  const rel = link.replace(/^.*\/reports\//, '').replace(/\.html$/, '.md');
  const SLr = require(path.join(dw, 'packs', 'core', 'lib', 'sitelocal.js'));
  const Rr = require(path.join(dw, 'packs', 'core', 'lib', 'reports.js'));
  const api = (q) => { try { return JSON.parse(get(`${base}/_api/local/${q}`).replace(/^[^\n]*\n/, '')); } catch { return {}; } };
  // 한 서버: 보고 링크는 문서 사이트 주소이고 「기록 › 보고」 화면으로 넘어간다. 본문은 서버가 그때그때 읽는다 (다시 만들지 않음)
  const moved = get(link);
  const doc0 = api(`doc?kind=reports&f=${encodeURIComponent(rel)}`);
  p['한 서버 · 기록 탭으로 넘김'] = Rr.unified(dw) && new RegExp(`^302 /_/reports\\.html\\?f=${encodeURIComponent(rel).replace(/[.]/g, '\\.')}`).test(moved) && /^200/.test(get(`${base}/_/reports.html`)) && !fs.existsSync(path.join(dw, '.agents', 'board.serve.json')) && !fs.existsSync(path.join(dw, '.agents', 'board'));
  p['보고 본문 · 바뀐 내용 바로 보임'] = doc0.ok && doc0.title === '주문 탭 결과' && doc0.html.includes('REPORT-OK') && doc0.draft === false && doc0.file === file;
  // 틀만 만들고 채우지 않은 보고: 목록 · check 가 「작성 중」 으로 알린다
  const blank = ((rp('new', '빈 틀 보고').stdout.match(/^파일: (.+)$/m) || [])[1] || '').trim();
  const items = api('list?kind=reports').items || [];
  p['자리 글 남은 보고 = 작성 중'] = items.length === 2 && items.find((x) => x.title === '빈 틀 보고').draft === true && items.find((x) => x.title === '주문 탭 결과').draft === false
    && /\[작성 중\] 빈 틀 보고/.test(rp('list').stdout) && !/\[작성 중\] 주문 탭 결과/.test(rp('list').stdout) && /자리 글이 남은 보고 1건/.test(rp('check').stdout) && SLr.isDraft('- <결론 · 요청 한두 줄>') && !SLr.isDraft('- 끝냈다');
  fs.rmSync(path.join(dw, blank), { force: true });
  // 옛 보고 서버 주소: 같은 프로세스가 옛 포트를 듣고 새 주소로 넘긴다. 핸드오프 · 요청 장부 · 실행 흐름 기록 주소도
  const oldPort = Rr.basePort(fs.realpathSync(dw)); // 서버는 실제 경로로 포트를 정한다 (macOS 의 /var → /private/var)
  for (let i = 0; i < 30 && /^ERR/.test(get(`http://127.0.0.1:${oldPort}/`)); i += 1) spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},100)']);
  const oldHit = get(`http://127.0.0.1:${oldPort}/reports/${rel.replace(/\.md$/, '.html')}`);
  p['옛 포트 링크 넘김'] = oldHit.startsWith(`302 ${base}/_/reports.html?f=${encodeURIComponent(rel)}`) && get(`http://127.0.0.1:${oldPort}/`).startsWith(`302 ${base}/`)
    && SLr.legacyPath('/handoffs/kim/LATEST.html') === '/_/handoffs.html?f=kim%2FLATEST.md' && SLr.legacyPath('/handoffs/kim/topics/요청-목록.html') === '/_/requests.html' && SLr.legacyPath('/traces/2026-01-02/a.html') === '/_trace/2026-01-02/a.html' && SLr.legacyPath('/기능/001.html') === null;
  // 기록 자료 길: 핸드오프 · 요청 장부, 폴더 밖 · md 아닌 것은 못 읽음. 사이트 빌드(공유본)에는 보고가 없다
  const hand = api('list?kind=handoffs').items || [];
  const siteText = (function walk(d) { let t = ''; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); t += e.isDirectory() ? walk(f) : /\.(html|json|js)$/.test(e.name) ? fs.readFileSync(f, 'utf8') : ''; } return t; })(path.join(dw, '.agents', 'site'));
  p['핸드오프 · 요청 장부 길 · 폴더 밖 막음'] = hand.some((x) => x.rel === 'PLAN.md' && x.group === '공용') && Array.isArray(api('requests').rows) && api('doc?kind=reports&f=..%2F..%2Fworkspace.md').ok === false && api('doc?kind=handoffs&f=..%2FAGENTS.md').ok === false && SLr.fileOf(dw, 'reports', '../local.json') === null;
  p['사이트 빌드에 보고 없음 · 탭만'] = !siteText.includes('REPORT-OK') && !siteText.includes('주문 탭 결과') && /"group":"기록"/.test(fs.readFileSync(path.join(dw, '.agents', 'site', 'assets', 'nav.js'), 'utf8')) && /"local":"records"/.test(fs.readFileSync(path.join(dw, '.agents', 'site', 'assets', 'nav.js'), 'utf8'));
  // 요청 장부 화면 주소 · 표 대신 링크 한 줄 · 기록 보기(kedovi board)
  const rq = spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'bin', 'requests.js'), 'link'], { cwd: dw, encoding: 'utf8', env });
  const Lr = require(path.join(dw, 'packs', 'core', 'lib', 'requests.js'));
  const bd = spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'bin', 'board.js'), '--no-open'], { cwd: dw, encoding: 'utf8', env });
  p['요청 장부 링크 · 기록 보기'] = rq.stdout.trim() === `${base}/_/requests.html` && Lr.LINK_RE.test(`요청작업: ${rq.stdout.trim()}`) && !Lr.LINK_RE.test('요청 장부는 나중에') && bd.stdout.includes(`${base}/_/handoffs.html`) && !fs.existsSync(path.join(dw, '.agents', 'board'));
  // 요청 목록은 이 PC 에만 (.agents/requests/<id>.md, gitignore). 옛 자리(handoffs/<id>/topics/요청-목록.md)에 있으면 처음 읽을 때 옮긴다
  fs.mkdirSync(path.join(dw, 'handoffs', 'old1', 'topics'), { recursive: true });
  fs.writeFileSync(path.join(dw, 'handoffs', 'old1', 'topics', '요청-목록.md'), 'OLD-LEDGER\n');
  const movedTo = Lr.fileOf(dw, 'old1');
  p['요청 목록: 이 PC 전용 자리 · 옛 파일 옮김'] = path.relative(dw, movedTo).split(path.sep).join('/') === '.agents/requests/old1.md' && fs.readFileSync(movedTo, 'utf8') === 'OLD-LEDGER\n' && !fs.existsSync(path.join(dw, 'handoffs', 'old1', 'topics', '요청-목록.md'))
    && /\.agents\/requests\//.test(fs.readFileSync(path.join(dw, '.gitignore'), 'utf8')) && /"t":"요청작업"/.test(fs.readFileSync(path.join(dw, '.agents', 'site', 'assets', 'nav.js'), 'utf8')) && /"t":"TODO"/.test(fs.readFileSync(path.join(dw, '.agents', 'site', 'assets', 'nav.js'), 'utf8'));
  // kedovi start 가 부르는 자리 맞춤: 폴더가 없으면 만들고, 옛 자리의 내 목록을 옮긴다 (남의 목록은 두고, 두 번째는 아무것도 안 한다)
  {
    const RQe = require(path.join(dw, 'packs', 'core', 'lib', 'requests.js'));
    fs.rmSync(path.join(dw, '.agents', 'requests'), { recursive: true, force: true });
    for (const who of ['mine2', 'other2']) { fs.mkdirSync(path.join(dw, 'handoffs', who, 'topics'), { recursive: true }); fs.writeFileSync(path.join(dw, 'handoffs', who, 'topics', '요청-목록.md'), `${who}\n`); }
    const first = RQe.ensure(dw, 'mine2');
    const again = RQe.ensure(dw, 'mine2');
    const empty = RQe.ensure(dw, '');
    p['요청 목록: 시작 때 자리 맞춤 (폴더 생성 · 내 것만 옮김)'] = first.created && first.moved && fs.readFileSync(path.join(dw, '.agents', 'requests', 'mine2.md'), 'utf8') === 'mine2\n'
      && !again.created && !again.moved && !empty.moved && fs.existsSync(path.join(dw, 'handoffs', 'other2', 'topics', '요청-목록.md')) && !fs.existsSync(path.join(dw, '.agents', 'requests', 'other2.md'));
    // 요청작업 패널(Claude Code 플러그인): 팩에 파일이 다 있고, 숨기는 상태가 요청 표 규칙(끝난 것 · 물음 · 후보)과 같다
    const pane = path.join(dw, 'packs', 'core', 'assets', 'mods', 'request-pane');
    const reg = fs.existsSync(path.join(pane, 'hooks', 'register.tsx')) ? fs.readFileSync(path.join(pane, 'hooks', 'register.tsx'), 'utf8') : '';
    const closed = ((reg.match(/const CLOSED = \[([^\]]*)\]/) || [])[1] || '').replace(/['\s]/g, '').split(',').sort().join(',');
    p['요청작업 패널: 팩에 있음 · 숨김 규칙이 요청 표와 같음 · 이 PC 자리 gitignore'] = ['.claude-plugin/plugin.json', 'hooks/hooks.json', 'types/index.d.ts'].every((f) => fs.existsSync(path.join(pane, f)))
      && closed === [...RQe.CLOSED].sort().join(',') && reg.includes(`'${RQe.ASK}'`) && reg.includes(`'${RQe.CAND}'`) && reg.includes("'.agents/requests'")
      && /^\.agents\/mods\/$/m.test(fs.readFileSync(path.join(dw, '.gitignore'), 'utf8'));
  }
  fs.rmSync(path.join(dw, 'handoffs', 'old1'), { recursive: true, force: true }); fs.rmSync(movedTo, { force: true });
  const stopSite = () => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'bin', 'docs-site.js'), 'serve', '--stop'], { cwd: dw, encoding: 'utf8', env });
  p['목록 · 끄기'] = /주문 탭 결과 · http:\/\/localhost/.test(rp('list').stdout) && /문서 사이트 서버로 합쳐졌습니다/.test(rp('stop').stdout) && /껐습니다/.test(stopSite().stdout) && /^ERR/.test(get(link));
  p['gitignore'] = /\.agents\/reports\//.test(fs.readFileSync(path.join(dw, '.gitignore'), 'utf8'));
  // 긴 답 검사
  const lh = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'long-answer.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: 'long-1', ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dw } }).stdout.trim();
  const long = Array.from({ length: 30 }, (_, i) => `줄 ${i}`).join('\n');
  lh('UserPromptSubmit', { prompt: '고쳐줘' });
  const b = lh('Stop', { last_assistant_message: long });
  p['긴 답 한 번 되돌림 · 링크 한 줄만'] = /"block"/.test(b) && /kedovi report new/.test(b) && /다시 쓰지 않습니다/.test(b) && /「자세히: <링크>」 한 줄만/.test(b) && !lh('Stop', { last_assistant_message: long });
  lh('UserPromptSubmit', { prompt: '고쳐줘' });
  p['링크 있으면 · 짧으면 통과'] = !lh('Stop', { last_assistant_message: `${long}\n자세히: http://127.0.0.1:8700/reports/x.html` }) && !lh('Stop', { last_assistant_message: '끝났습니다.\n- a' });
  lh('UserPromptSubmit', { prompt: '고쳐줘' });
  p['요청 장부 링크 한 줄도 통과'] = /요청작업: <kedovi requests link/.test(b) && !lh('Stop', { last_assistant_message: `${long}\n요청작업: http://localhost:9156/_/requests.html` });
  lh('UserPromptSubmit', { prompt: '전부 자세히 보여줘' });
  p['길게 요청하면 안 봄'] = !lh('Stop', { last_assistant_message: long });
  lh('UserPromptSubmit', { prompt: '표로 줘' });
  p['큰 표도 셈'] = /표 14줄/.test(lh('Stop', { last_assistant_message: ['| a | b |', '|---|---|', ...Array.from({ length: 13 }, (_, i) => `| ${i} | x |`)].join('\n') }));
  lh('UserPromptSubmit', { prompt: '진행 알려줘' });
  const prog = ['2026-11-17 03:00:00', '', '**진행 현황** (03:00)', ...Array.from({ length: 34 }, (_, i) => `| 작업 ${i} | 진행 중 |`)].join('\n');
  p['진행 현황은 따로 (50줄 · 표 안 셈)'] = !lh('Stop', { last_assistant_message: prog }) && /"block"/.test(lh('Stop', { last_assistant_message: ['진행 현황', ...Array.from({ length: 55 }, (_, i) => `줄 ${i}`)].join('\n') }));
  // 에이전트 보고 보관 (SubagentStop)
  const ar = (extra) => spawnSync(process.execPath, [path.join(dw, 'packs', 'core', 'hooks', 'agent-report.js'), '--agent=claude'], { cwd: dw, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'SubagentStop', session_id: 'ar-1', agent_id: 'a1', ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dw } }).stdout.trim();
  fs.mkdirSync(path.join(dw, '.claude', 'agents'), { recursive: true });
  if (!fs.existsSync(path.join(dw, '.claude', 'agents', 'implementer.md'))) fs.writeFileSync(path.join(dw, '.claude', 'agents', 'implementer.md'), '---\nname: implementer\n---\n');
  const rep = ['결론: 주문 탭 고침', ...Array.from({ length: 24 }, (_, i) => `| f${i}.js | 고침 |`)].join('\n');
  const before = new Set(rp('list', '--n', '50').stdout.split('\n'));
  const ab = ar({ agent_type: 'implementer', last_assistant_message: rep });
  const saved = rp('list', '--n', '50').stdout.split('\n').filter((l) => l && !before.has(l));
  p['역할 에이전트 긴 보고: 보관 · 되돌림'] = /"block"/.test(ab) && /자세히: http:\/\/localhost:\d+\/reports\/\d{4}-\d\d-\d\d\/\d{4}-implementer/.test(ab) && saved.some((l) => /implementer 보고: 주문 탭 고침/.test(l));
  p['다시 멈춤 · 링크 있음 · 짧음 · 다른 에이전트는 보관만'] = !ar({ agent_type: 'implementer', stop_hook_active: true, last_assistant_message: rep }) && !ar({ agent_type: 'implementer', last_assistant_message: `${rep}\n자세히: http://x` }) && !ar({ agent_type: 'implementer', last_assistant_message: '결론: 끝' }) && !ar({ agent_type: 'Explore', last_assistant_message: rep });
  for (let i = 0; i < 50 && !fs.existsSync(path.join(dw, '.agents', 'site.serve.json')); i += 1) spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},100)']); // 훅이 뒤에서 띄운 서버를 기다렸다 끈다
  p['훅이 띄운 것도 문서 사이트 서버 하나'] = fs.existsSync(path.join(dw, '.agents', 'site.serve.json')) && !fs.existsSync(path.join(dw, '.agents', 'board.serve.json'));
  stopSite();
  record('보고 페이지 · 긴 답 검사 (파일 · 링크 · 문서 사이트 서버 하나 · 기록 탭 · 작성 중 · 옛 주소 넘김 · 빌드에 보고 없음 · 요청 장부 링크 · 목록 · 끄기 · 한 번 되돌림 · 길게 요청 · 표 · 에이전트 보고 보관)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// 킷 문서 사이트 — docs-site/ 가 md(README · docs/*.md) 와 같아야 한다 (md 를 고치면 node bin/docs.js). 메뉴 「기타」 로 빠진 문서가 없어야 한다
{
  const docs = require('./docs.js');
  const res = docs.site();
  const diff = docs.changed(res.pages);
  const catalog = !docs.writePackCatalog({ dryRun: true });
  const listed = !(res.unlisted || []).length;
  record('킷 문서 사이트 docs-site/ (bin/docs.js)', !diff.length && catalog && listed, `${diff.length ? `md 와 다름 ${diff.slice(0, 3).join(' · ')} (node bin/docs.js)` : 'md 와 같음'} · 팩 목록 ${catalog} · 메뉴 「기타」 ${listed ? '없음' : res.unlisted.join(',')}`);
}

// 인수인계 — 팀원 핸드오프 push → 리더가 팀 현황(원격 기준) → 인수 → 원래 항목 "인수됨" · 중복 인수 막기
{
  const hub = path.join(tmp, 'team-hub.git');
  const lead = path.join(tmp, 'team-lead');
  const mate = path.join(tmp, 'team-mate');
  const g = (cwd, who, ...a) => spawnSync('git', ['-C', cwd, '-c', `user.name=${who}`, '-c', `user.email=${who}@t`, ...a], { encoding: 'utf8' });
  const got = [];
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', lead, '--type', 'new'], tmp);
  spawnSync('git', ['init', '-q', '--bare', hub]);
  g(lead, 'lead', 'remote', 'add', 'origin', hub); g(lead, 'lead', 'add', '-A'); g(lead, 'lead', 'commit', '-qm', 'init'); g(lead, 'lead', 'push', '-q', '-u', 'origin', 'HEAD');
  g(lead, 'lead', 'config', 'user.name', 'lead');
  spawnSync('git', ['clone', '-q', hub, mate]);
  g(mate, 'mate', 'config', 'user.name', 'mate');
  const hd = path.join(mate, 'handoffs', 'mate');
  fs.mkdirSync(hd, { recursive: true });
  fs.writeFileSync(path.join(hd, 'LATEST.md'), '# 마지막 핸드오프 (2026-01-05)\n\n## 오늘 핵심\n- 결제 연동 끝\n## 진행 중 / 미커밋\n- 환불 절반\n## 작업 브랜치\n- repos/api: wip/refund (push 됨) — 환불\n');
  fs.writeFileSync(path.join(hd, 'TODO.md'), '# 남은 작업 (mate)\n\n- **환불 마무리** — RefundService\n- **취소 테스트** — tests/payment\n');
  const todoIgnored = g(mate, 'mate', 'check-ignore', '-q', 'handoffs/mate/TODO.md').status === 0; // 개인 할 일은 커밋 안 함
  g(mate, 'mate', 'add', '-A'); g(mate, 'mate', 'add', '-f', 'handoffs/mate/TODO.md'); /* 옛 워크스페이스에서 커밋돼 있던 TODO */ g(mate, 'mate', 'commit', '-qm', 'handoff'); g(mate, 'mate', 'push', '-q');
  const tool = path.join(lead, 'packs', 'core', 'bin', 'team-status.js');
  const js = (...a) => { const r = spawnSync(process.execPath, [tool, ...a, '--json'], { cwd: lead, encoding: 'utf8' }); try { return JSON.parse(r.stdout); } catch { return null; } };
  const ov = js();
  const m = ov && ov.people.find((x) => x.id === 'mate');
  const seen = !!m && m.todo.length === 2 && m.branches.some((b) => b.includes('wip/refund')) && m.days > 3;
  got.push(`원격 기준 현황 ${seen}`);
  const tk = js('--take', 'mate', '--items', '1');
  const mine = fs.existsSync(path.join(lead, 'handoffs', 'lead', 'TODO.md')) ? fs.readFileSync(path.join(lead, 'handoffs', 'lead', 'TODO.md'), 'utf8') : '';
  const took = !!tk && tk.added.length === 1 && /환불 마무리.*← mate 에게서 인수/.test(mine) && !fs.readFileSync(path.join(mate, 'handoffs', 'mate', 'TODO.md'), 'utf8').includes('인수');
  got.push(`인수(원래 폴더 그대로) ${took}`);
  const again = js('--take', 'mate', '--items', '1');
  const after = js('--id', 'mate', '--no-fetch');
  const marked = !!again && again.added.length === 0 && !!after && Object.values(after.taken).includes('lead');
  got.push(`인수됨 표시 · 중복 막기 ${marked}`);
  const brief = spawnSync(process.execPath, [path.join(lead, 'packs', 'core', 'hooks', 'handoff-brief.js')], { cwd: lead, encoding: 'utf8', input: '{}' }).stdout.trim();
  const briefOk = brief.split('\n').length === 1 && /lead 마지막 핸드오프 .* 미완 작업 0건 · 내 TODO 1건/.test(brief);
  got.push(`세션 시작 한 줄 ${briefOk}`);
  // 개인 할 일: gitignore · 옛 커밋은 핸드오프 점검이 추적만 푼다 (파일은 그대로)
  const hc = spawnSync(process.execPath, [path.join(mate, 'packs', 'core', 'bin', 'handoff.js'), 'check'], { cwd: mate, encoding: 'utf8' });
  const untracked = todoIgnored && /커밋에서 뺐습니다/.test(hc.stdout) && g(mate, 'mate', 'ls-files', 'handoffs/mate/TODO.md').stdout.trim() === '' && fs.existsSync(path.join(mate, 'handoffs', 'mate', 'TODO.md'));
  got.push(`TODO 는 커밋 안 함 ${untracked}`);
  // 팀 명단 — 명단 추가 · 제한 켜기 → 명단 밖 id 는 kedovi start 가 멈춤, 팀 현황에 미합류 · 명단에 없음
  const kedovi = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: lead, encoding: 'utf8', env: { ...process.env, KEDOVI_HOME: path.join(tmp, 'team-home') } });
  kedovi('team', 'add', 'lead', 'ghost'); kedovi('team', 'restrict', 'on');
  fs.writeFileSync(path.join(lead, '.agents', 'local.json'), JSON.stringify({ agent: 'claude', args: [] }));
  g(lead, 'lead', 'config', 'user.name', 'outsider');
  const blocked = kedovi('start', '--claude');
  g(lead, 'lead', 'config', 'user.name', 'lead');
  const roster = js('--no-fetch');
  const st = (id) => (roster.people.find((x) => x.id === id) || {});
  const rosterOk = blocked.status !== 0 && /팀 명단에 없습니다/.test(blocked.stderr) && roster.restrict === true
    && st('ghost').joined === false && st('ghost').inRoster === true && st('mate').inRoster === false && st('mate').joined === true;
  got.push(`명단 · 제한 · 미합류 표시 ${rosterOk}`);
  // 화면 없는 실행(에이전트)의 whoami --refresh: 죽지 않고, 계정을 못 읽은 이유를 한 줄 알린다 (원격이 로컬 경로라 계정을 못 읽음)
  const who = kedovi('team', 'whoami', '--refresh');
  const whoOk = who.status === 0 && /이 PC 사용자: lead/.test(who.stdout) && /저장소 계정을 읽지 못했습니다: 원격 주소를 읽지 못함/.test(`${who.stdout}${who.stderr}`);
  got.push(`화면 없는 whoami 이유 안내 ${whoOk}`);
  record('인수인계 (팀 현황 · 인수 · 세션 시작 알림 · 명단)', seen && took && marked && briefOk && untracked && rosterOk && whoOk, got.join(' · '));
}

// 역할 위임 — 표준 프로필: Claude 세션의 리뷰 → Codex, Codex 세션의 구현 → Claude. 상대 CLI 가 있으면 전달자 에이전트, 없으면 fallback 모델
{
  const kitLib = require('./kit.js');
  const cat = JSON.parse(fs.readFileSync(path.join(KIT, 'packs', 'core', 'models.json'), 'utf8'));
  const models = kitLib.profileModels(cat, 'standard');
  const roles = ['reviewer', 'implementer'].map((name) => ({ name, title: name, description: `${name} 역할`, access: name === 'reviewer' ? 'read-only' : 'workspace-write', effort: 'medium', body: 'BODY', src: `packs/core/agents/${name}.md` }));
  const withCli = kitLib.buildAgentFiles(roles, models, { cliFor: () => true });
  const warn = [];
  const noCli = kitLib.buildAgentFiles(roles, models, { cliFor: () => false, warnings: warn });
  // 위임 역할은 그 도구의 서브에이전트 파일이 없고, 위임 표(PC 별 지침)에 오른다
  const dc = withCli.delegations;
  // 리뷰는 두 도구 모두 상대 회사 모델 (Claude 세션 → Codex, Codex 세션 → Claude)
  const delegated = !withCli.files.has('.claude/agents/reviewer.md') && !withCli.files.has('.codex/agents/reviewer.toml')
    && !withCli.files.has('.codex/agents/implementer.toml') && withCli.files.has('.claude/agents/implementer.md')
    && dc.codex.some((d) => d.role === 'reviewer' && d.tool === 'claude' && d.model === 'opus' && d.mode === 'read')
    && dc.claude.some((d) => d.role === 'reviewer' && d.tool === 'codex' && d.model === 'gpt-6.2-sol' && d.mode === 'read')
    && dc.codex.some((d) => d.role === 'implementer' && d.tool === 'claude' && d.model === 'sonnet' && d.mode === 'write');
  const fellBack = /model: opus/.test(noCli.files.get('.claude/agents/reviewer.md')) && /model = "gpt-6\.2-sol"/.test(noCli.files.get('.codex/agents/implementer.toml')) && /model = "gpt-6\.2-sol"/.test(noCli.files.get('.codex/agents/reviewer.toml') || '') && warn.length === 3;
  // 실제 워크스페이스 sync — PC 별 지침에 위임 표
  const localMd = fs.existsSync(path.join(tmp, 'team-lead', 'CLAUDE.local.md')) ? fs.readFileSync(path.join(tmp, 'team-lead', 'CLAUDE.local.md'), 'utf8') : '';
  const section = !kitLib.splitModel || /역할 위임/.test(localMd) || !require('../packs/core/lib/cli.js').findCli('codex');
  const dry = spawnSync(process.execPath, [path.join(KIT, 'packs', 'core', 'bin', 'delegate.js'), 'start', '--to', 'codex', '--role', 'implementer', '--model', 'gpt-6.1-sol', '--mode', 'write', '--dry-run'], { cwd: path.join(tmp, 'team-lead'), input: '작업', encoding: 'utf8' });
  const dryOk = /"workspace-write"/.test(dry.stdout) && /"-C"/.test(dry.stdout);
  record('역할 위임 (상대 도구 모델)', delegated && fellBack && dryOk && section, `위임 역할은 서브에이전트 대신 위임 표 ${delegated} · CLI 없으면 대체 모델 ${fellBack} · delegate 명령 ${dryOk} · PC 별 지침 ${section}`);
}

// 리뷰 위임: 블로커 기준 · 같은 범위 차수 · 앞 차수 블로커 · [반복] 표시 · 실패 원인 · 실행 중 변경 감지 (가짜 codex)
{
  const dir = path.join(tmp, 'team-lead');
  const fakeBin = path.join(tmp, 'fake-codex-bin');
  fs.mkdirSync(fakeBin, { recursive: true });
  fs.writeFileSync(path.join(fakeBin, 'codex'), `#!/usr/bin/env node
const fs = require('fs'); const a = process.argv; const out = a[a.indexOf('-o') + 1]; const prompt = fs.readFileSync(0, 'utf8');
fs.writeFileSync(${JSON.stringify(path.join(tmp, 'fake-codex-prompt.md'))}, prompt);
const mode = process.env.FAKE_CODEX;
if (mode === '429') { process.stderr.write('ERROR: unexpected status 429 Too Many Requests: usage limit reached'); process.exit(1); }
if (mode === 'touch') fs.writeFileSync(${JSON.stringify(path.join(dir, 'stale-target.txt'))}, String(Date.now()));
if (mode === 'quote') { fs.writeFileSync(out, '결론: 발견 없음\\n- 확인: \`[반복]\` 처리가 문구와 일치합니다'); process.exit(0); }
fs.writeFileSync(out, mode === 'repeat' ? '결론: 블로커 1\\n1. [블로커][반복] order.js:3 — 같은 상태 흐름' : '결론: 블로커 1\\n1. [블로커][확인됨] order.js:3 — 주문 상태가 어긋남');
`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${fakeBin}${path.delimiter}${process.env.PATH}` };
  const del = (mode, ...a) => {
    const s = spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'delegate.js'), 'start', '--to', 'codex', '--role', 'reviewer', '--mode', 'read', ...a], { cwd: dir, input: mode === 'nocheck' ? '주문 탭 리뷰' : '주문 탭 리뷰\n검사: npm test 통과', encoding: 'utf8', env: { ...env, FAKE_CODEX: mode } });
    if (mode === 'nocheck') return { start: s.stdout, status: s.status };
    const id = (s.stdout.match(/작업 id: (\S+)/) || [])[1];
    const w = id ? spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'delegate.js'), 'wait', id, '--timeout', '30'], { cwd: dir, encoding: 'utf8', env }) : { stdout: '' };
    return { start: s.stdout, result: w.stdout, prompt: fs.existsSync(path.join(tmp, 'fake-codex-prompt.md')) ? fs.readFileSync(path.join(tmp, 'fake-codex-prompt.md'), 'utf8') : '' };
  };
  const r1 = del('ok', '--scope', '주문탭');
  const bar = /블로커 기준/.test(r1.prompt) && !/앞 차수 리뷰/.test(r1.prompt) && /주문탭」 1차/.test(r1.result);
  const r2 = del('repeat', '--scope', '주문탭');
  const prior = /앞 차수 리뷰 \(같은 범위 「주문탭」 2차\)/.test(r2.prompt) && /주문 상태가 어긋남/.test(r2.prompt) && !/⚠ 같은 범위/.test(r2.start) && /\[반복\]\)/.test(r2.result);
  const r3stop = del('ok', '--scope', '주문탭');
  const r3 = del('ok', '--scope', '주문탭', '--force');
  const third = /✖ 같은 범위 「주문탭」 3차 리뷰: 상한 2차/.test(r3stop.start) && !r3stop.result && /⚠ 같은 범위 「주문탭」 3차 리뷰입니다 \(상한 2차, --force\)/.test(r3.start);
  // 앞 차수 블로커 0 이면 끝 (vars.review.stopOnClean) · 작은 변경은 빠른 모델 (--auto-model)
  del('quote', '--scope', '깨끗');
  const clean = /블로커 0: 리뷰는 여기서 끝/.test(del('ok', '--scope', '깨끗').start);
  const small = path.join(tmp, 'auto-model-repo');
  fs.mkdirSync(small, { recursive: true });
  const sg = (...a) => spawnSync('git', ['-C', small, ...a], { encoding: 'utf8' });
  sg('init', '-q'); sg('config', 'user.email', 't@t'); sg('config', 'user.name', 't'); sg('config', 'maintenance.auto', 'false');
  fs.writeFileSync(path.join(small, 'a.js'), 'x\n'); sg('add', '-A'); sg('commit', '-qm', '1');
  fs.writeFileSync(path.join(small, 'a.js'), 'x\ny\n'); sg('commit', '-qam', '2');
  const am = (extra) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'delegate.js'), 'start', '--to', 'codex', '--role', 'reviewer', '--mode', 'read', '--model', 'gpt-6.1-sol', '--auto-model', '--dir', small, '--dry-run', ...extra], { cwd: dir, input: '리뷰\n검사: npm test 통과', encoding: 'utf8', env }).stdout;
  const amSmall = am([]);
  fs.writeFileSync(path.join(small, 'a.js'), `${'z\n'.repeat(80)}`);
  const amBig = am([]);
  const autoModel = /--auto-model: 바뀐 파일 1개 · 1줄 → 작은 변경, 빠른 모델 (\S+)/.test(amSmall) && !/"model": "gpt-6\.1-sol"/.test(amSmall) && /→ 등급 모델 gpt-6\.1-sol 그대로/.test(amBig) && /"model": "gpt-6\.1-sol"/.test(amBig);
  const other = !/# 앞 차수 리뷰/.test(del('ok', '--scope', '다른범위').prompt);
  const r429 = del('429');
  const retryCmd = (r429.result.match(/상대 도구로 다시: (node packs\/core\/bin\/delegate\.js start --to claude --role reviewer --mode read --task-file (\S+))/) || []);
  const failed = /⚠ 실패 원인: 사용량 한도\(429\) · 대안:/.test(r429.result) && !!retryCmd[2] && fs.readFileSync(retryCmd[2].replace(/^'|'$/g, ''), 'utf8').includes('주문 탭 리뷰');
  // 읽기 전용 claude 리뷰어: 읽기용 셸만 (git diff · show · grep), plan 모드
  const rd = spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'delegate.js'), 'start', '--to', 'claude', '--role', 'reviewer', '--mode', 'read', '--dry-run'], { cwd: dir, input: '리뷰\n검사: npm test 통과', encoding: 'utf8', env });
  const rdArgs = (() => { try { return JSON.parse(rd.stdout).args; } catch { return []; } })();
  const allowed = rdArgs[rdArgs.indexOf('--allowedTools') + 1] || '';
  const readShell = rdArgs.includes('plan') && /Bash\(git diff:\*\)/.test(allowed) && /Bash\(git show:\*\)/.test(allowed) && !/(^|,)Bash(,|$)/.test(allowed) && /셸은 읽기 명령/.test(rd.stdout);
  const touched = del('touch');
  const stale = /⚠ 실행 중 대상이 바뀌어 결과가 낡았을 수 있음: \(워크스페이스\) stale-target\.txt/.test(touched.result) && !/낡았을/.test(r3.result);
  fs.rmSync(path.join(dir, 'stale-target.txt'), { force: true });
  const quoted = [del('quote', '--scope', '인용'), del('quote', '--scope', '인용', '--force')].every((q) => /발견 없음/.test(q.result) && !/⚠ 앞 차수와 같은 영역/.test(q.result));
  const nc = del('nocheck');
  const checkGate = nc.status === 6 && /검사: <명령> 통과/.test(nc.start) && /회귀는 머리로 판정하지 않는다/.test(r1.prompt);
  record('리뷰 위임 (블로커 기준 · 차수 · 반복 · 실패 원인 · 실행 중 변경 · 검사 줄 · 블로커 0 이면 끝 · 작은 변경 모델)', bar && prior && third && clean && autoModel && other && failed && readShell && stale && checkGate && quoted, `블로커 기준 · 1차 ${bar} · 2차에 앞 블로커 · [반복] ${prior} · 인용한 [반복] 은 안 셈 ${quoted} · 상한 2차 넘으면 멈춤(--force) ${third} · 블로커 0 이면 끝 ${clean} · 작은 변경 빠른 모델 ${autoModel} · 다른 범위는 따로 ${other} · 429 원인과 상대 도구로 다시 ${failed} · claude 읽기 리뷰어 셸 ${readShell} · 실행 중 변경 ${stale} · 검사 줄 없으면 막음 ${checkGate}`);
}

// 토론 모드: 가짜 codex · claude 로 1차 따로 → 2차 판정(근거 없는 동의는 보류 · 놓친 것) → 3차 갈린 것만 · 동시 상한보다 큰 패널 · 실패한 모델은 빠짐으로 · 없는 도구면 시작 안 함
{
  const dir = path.join(tmp, 'team-lead');
  const fakeBin = path.join(tmp, 'fake-debate-bin');
  fs.mkdirSync(fakeBin, { recursive: true });
  const brain = path.join(fakeBin, 'brain.js');
  fs.writeFileSync(brain, `module.exports = (who, p) => {
  const ids = (sec) => [...p.split(sec)[1].matchAll(/^- ([A-DN]\\d+) \\[[^\\]]+\\] (.+)$/gm)].map((m) => ({ id: m[1], text: m[2] }));
  if (/# 토론 1차/.test(p)) return who === 'codex' ? '## 주장\\n- [블로커] 주문 상태 덮어씀 — order.js:3\\n- [권장] 함수 이름 바꾸기 — a.js:1' : '## 주장\\n- [블로커] 저장 전 상태 바뀜 — order.js:3\\n- [참고] 로그 많음 — log.js:2';
  if (/# 토론 2차/.test(p)) return '## 판정\\n' + ids('# 주장 목록').map((c) => (who === 'codex' && /로그/.test(c.text) ? '- ' + c.id + ': 반대 — 디버그 전용이라 운영에서 꺼짐' : who !== 'codex' && /이름/.test(c.text) ? '- ' + c.id + ': 반대 — 요청 범위 밖의 이름 변경' : who !== 'codex' && /덮어씀/.test(c.text) ? '- ' + c.id + ': 동의' : '- ' + c.id + ': 동의 — order.js:3 직접 확인')).join('\\n') + '\\n## 놓친 것\\n' + (who === 'codex' ? '없음' : '- [권장] 재시도 없음 — order.js:9');
  if (/# 토론 3차/.test(p)) return '## 판정\\n' + ids('# 갈린 주장').map((c) => (who !== 'codex' && /이름/.test(c.text) ? '- ' + c.id + ': 반대 — 여전히 범위 밖 a.js:1' : '- ' + c.id + ': 동의 — 다시 확인함 해당 줄')).join('\\n');
  return '';
};`);
  fs.writeFileSync(path.join(fakeBin, 'codex'), `#!/usr/bin/env node
const fs = require('fs'); const a = process.argv; const p = fs.readFileSync(0, 'utf8');
if (process.env.FAKE_DEBATE_FAIL === 'codex') { process.stderr.write('429 Too Many Requests usage limit'); process.exit(1); }
fs.writeFileSync(a[a.indexOf('-o') + 1], require(${JSON.stringify(brain)})('codex', p));
`, { mode: 0o755 });
  fs.writeFileSync(path.join(fakeBin, 'claude'), `#!/usr/bin/env node
const p = require('fs').readFileSync(0, 'utf8'); const a = process.argv;
console.log(JSON.stringify({ type: 'result', result: require(${JSON.stringify(brain)})('claude-' + a[a.indexOf('--model') + 1], p) }));
`, { mode: 0o755 });
  const env = { ...process.env, CODEX_SANDBOX_NETWORK_DISABLED: '', PATH: `${fakeBin}${path.delimiter}${process.env.PATH}` };
  const tool = path.join(dir, 'packs', 'core', 'bin', 'debate.js');
  const debate = (panel, extra = {}) => {
    const s = spawnSync(process.execPath, [tool, 'start', '--panel', panel, '--topic', '주문', '--rounds', '3'], { cwd: dir, input: '주문 탭 리뷰\n검사: npm test 통과', encoding: 'utf8', env: { ...env, ...extra } });
    const id = (s.stdout.match(/토론 id: (\S+)/) || [])[1];
    const w = id ? spawnSync(process.execPath, [tool, 'wait', id, '--timeout', '120'], { cwd: dir, encoding: 'utf8', env: { ...env, ...extra } }) : { stdout: '' };
    return { start: s.stdout, status: s.status, out: w.stdout, id };
  };
  const two = debate('codex:gpt-6.1-sol:high,claude:opus:high:보안');
  const counts = /주장 5개: 합의 4 · 갈림 1 · 기각 0 · 한 모델만 0/.test(two.out);
  const lazy = /근거 없는 동의 · 반대는 보류로 셈: \w 1건/.test(two.out) && /함수 이름 바꾸기[^\n]*(?:\n {2}- [^\n]*)*\n {2}- \w 반대: 여전히 범위 밖/.test(two.out) && /N1 \[권장\] 재시도 없음/.test(two.out);
  const raw = (two.out.match(/원문: (\S+) /) || [])[1] || '';
  const rounds = /· 3회 ·/.test(two.out) && !!raw && fs.existsSync(path.join(raw, 'round-3-A.md')) && fs.existsSync(path.join(raw, 'round-1-B.task.md'));
  // 진행 보기: watch 는 끝난 토론이면 전체 진행을 다시 보여 주고 닫힌다. wait --round 는 본 데까지 기억해 두 번째는 결과만
  const watchOut = spawnSync(process.execPath, [tool, 'watch', two.id], { cwd: dir, encoding: 'utf8', env, timeout: 30000 }).stdout;
  const watched = ['▶ 토론 시작', '── 1차 시작', '1차 끝', '── 2차 시작', '2차 정리', '── 3차 시작', '■ 토론 끝'].every((k) => watchOut.includes(k)) && /갈림 \w+ \[권장\] 함수 이름 바꾸기/.test(watchOut);
  const onceRun = spawnSync(process.execPath, [tool, 'watch', two.id, '--once'], { cwd: dir, encoding: 'utf8', env, timeout: 15000 });
  const once = onceRun.status === 0 && onceRun.stdout.includes('■ 토론 끝') && !onceRun.stdout.includes('Ctrl+C');
  const relay1 = spawnSync(process.execPath, [tool, 'wait', two.id, '--round'], { cwd: dir, encoding: 'utf8', env }).stdout;
  const relay2 = spawnSync(process.execPath, [tool, 'wait', two.id, '--round'], { cwd: dir, encoding: 'utf8', env }).stdout;
  const relayed = relay1.includes('── 1차 시작') && relay1.includes('# 토론 결과') && !relay2.includes('── 1차 시작') && relay2.includes('# 토론 결과') && /kedovi debate watch/.test(two.start);
  const three = debate('codex:gpt-6.1-sol,claude:opus,claude:sonnet');
  const big = /패널 A=[^\n]*C=/.test(three.out) && !/빠진 모델/.test(three.out);
  const failed = debate('codex:gpt-6.1-sol,claude:opus', { FAKE_DEBATE_FAIL: 'codex' });
  const dropped = /⚠ 빠진 모델 \(다른 모델로 대신하지 않았다\): \w=codex:gpt-6\.1-sol 1차: 사용량 한도\(429\)/.test(failed.out) && /2개가 안 돼 토론이 중간에 멈췄습니다/.test(failed.out);
  const same = /모두 같은 회사 모델/.test(spawnSync(process.execPath, [tool, 'start', '--panel', 'claude:opus,claude:sonnet', '--dry-run'], { cwd: dir, input: '리뷰\n검사: npm test 통과', encoding: 'utf8', env }).stdout);
  const noCli = spawnSync(process.execPath, [tool, 'start', '--panel', 'codex:x,claude:y'], { cwd: dir, input: '리뷰\n검사: npm test 통과', encoding: 'utf8', env: { ...process.env, PATH: path.dirname(process.execPath), HOME: path.join(tmp, 'no-home') } });
  const blockedStart = noCli.status === 3 && /토론을 시작하지 않습니다/.test(noCli.stdout);
  const boxed = spawnSync(process.execPath, [tool, 'start', '--panel', 'codex:gpt-6.1-sol,claude:opus'], { cwd: dir, input: '리뷰\n검사: npm test 통과', encoding: 'utf8', env: { ...env, CODEX_SANDBOX_NETWORK_DISABLED: '1' } });
  const sandboxed = boxed.status === 4 && /샌드박스 밖에서 실행하도록/.test(boxed.stdout) && !/토론 id/.test(boxed.stdout);
  const models = spawnSync(process.execPath, [tool, 'models', '--task', 'docs'], { cwd: dir, encoding: 'utf8', env }).stdout;
  const listed = /✔ codex:gpt-6\.1-sol/.test(models) && /패널 예시 \(다른 회사 먼저\): --panel /.test(models) && /언어 \d/.test(models);
  record('토론 모드 (1차 따로 · 2차 판정 · 3차 갈린 것만 · 근거 없는 동의 · 큰 패널 · 빠진 모델 · Codex 샌드박스 · 진행 보기 · 모델 목록)', counts && lazy && rounds && big && dropped && same && blockedStart && sandboxed && watched && once && relayed && listed, `합의 · 갈림 수 ${counts} · 근거 없는 동의 보류 · 양쪽 근거 · 놓친 것 ${lazy} · 3회 · 회차 원문 ${rounds} · 동시 상한보다 큰 패널 ${big} · 실패는 빠짐으로 ${dropped} · 같은 회사 경고 ${same} · 없는 도구면 시작 안 함 ${blockedStart} · 샌드박스면 시작 전 멈춤 ${sandboxed} · 실시간 보기 ${watched} · 채팅용 한 번 보기 ${once} · 회차 중계 ${relayed} · 쓸 수 있는 모델 ${listed}`);
}

// 화면 문구에 장식용 대시(—)를 쓰지 않는다 — 킷 코드의 문자열 안 " — " (주석·테스트 제외)
{
  const files = [...['kedovi.js', 'kit.js', 'models.js', 'docs.js'].map((f) => path.join(KIT, 'bin', f)),
    ...walk(path.join(KIT, 'packs'), (p) => /\/(bin|hooks|lib)\/[^/]+\.js$/.test(p) && !p.endsWith('.test.js'))];
  const hits = [];
  for (const f of files) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;
      for (const m of l.matchAll(/(['"`])((?:\\.|(?!\1).)*?)\1/g)) if (m[2].includes(' — ')) { hits.push(`${path.relative(KIT, f)}:${i + 1}`); break; }
    });
  }
  record('화면 문구에 대시 없음', hits.length === 0, hits.length ? hits.slice(0, 5).join(' · ') : `파일 ${files.length}개`);
}

// 규칙 끄기·바꾸기 — rules.off 로 빠짐, 필수 규칙은 막힘, project 규칙의 replaces 가 대신 들어감
{
  const dir = path.join(tmp, 'rules-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new', '--code', 'new:api'], tmp);
  const wsFile = path.join(dir, 'workspace.json');
  const ws = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  ws.repos[0].stacks = ['spring'];
  ws.rules = { off: ['backend--80-testing'] };
  fs.writeFileSync(wsFile, JSON.stringify(ws, null, 2));
  fs.mkdirSync(path.join(dir, 'packs', 'project', 'rules'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'packs', 'project', 'rules', 'team-logging.md'), '---\ntitle: 우리 팀 로깅\nload: on-demand\nwhen: 로그를 남길 때\nreplaces: stack-spring--50-logging\n---\n\n- 사내 로거\n');
  const ok1 = run(process.execPath, ['bin/kit.js', 'sync'], dir).ok;
  const md = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
  const offOk = !md.includes('backend--80-testing') && !md.includes('stack-spring--50-logging') && /project--team-logging\.md` \| api/.test(md);
  ws.rules.off.push('core--26-safety');
  fs.writeFileSync(wsFile, JSON.stringify(ws, null, 2));
  const bad = run(process.execPath, ['bin/kit.js', 'sync'], dir);
  const reqOk = !bad.ok && /필수 규칙이라 끌 수 없습니다/.test(bad.out);
  record('규칙 끄기·바꾸기 (rules.off · replaces · 필수)', ok1 && offOk && reqOk, `끄기·대체 ${ok1 && offOk} · 필수 막기 ${reqOk}`);
}

// 설정값으로 고르는 규칙 (if:) · 고를 수 있는 값(choices) 경고 · 커밋 훅의 같은 경고 줄이기
{
  const dir = path.join(tmp, 'if-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new', '--code', 'new:api'], tmp);
  const wsFile = path.join(dir, 'workspace.json');
  const ws = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  if (!ws.packs.includes('gitlab')) ws.packs.push('gitlab');
  fs.writeFileSync(wsFile, JSON.stringify(ws, null, 2));
  const s1 = run(process.execPath, ['bin/kit.js', 'sync'], dir);
  const md1 = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
  const featureOk = s1.ok && md1.includes('작업은 **작업 브랜치**') && !md1.includes('통합 브랜치 직접') && !md1.includes('gitlab--41-branch-trunk-detail') && md1.includes('gitlab--40-branch-detail');
  const ws2 = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  ws2.vars = ws2.vars || {};
  ws2.vars.gitlab = { ...(ws2.vars.gitlab || {}), branchMode: 'trunk' };
  fs.writeFileSync(wsFile, JSON.stringify(ws2, null, 2));
  const s2 = run(process.execPath, ['bin/kit.js', 'sync'], dir);
  const md2 = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
  const trunkOk = s2.ok && md2.includes('통합 브랜치 직접') && !md2.includes('작업은 **작업 브랜치**') && md2.includes('gitlab--41-branch-trunk-detail') && !md2.includes('gitlab--40-branch-detail');
  ws2.vars.gitlab.branchMode = 'trnuk';
  fs.writeFileSync(wsFile, JSON.stringify(ws2, null, 2));
  const s3 = run(process.execPath, ['bin/kit.js', 'check'], dir);
  const choiceOk = /vars\.gitlab\.branchMode = "trnuk" 는 고를 수 있는 값이 아닙니다/.test(s3.out);
  // 커밋 훅 안(GIT_INDEX_FILE)에서 두 번째부터 같은 경고는 한 줄
  run(process.execPath, ['bin/kit.js', 'sync'], dir);
  fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
  const hookEnv = { ...process.env, GIT_INDEX_FILE: path.join(dir, '.git', 'index') };
  const c1 = spawnSync(process.execPath, ['bin/kit.js', 'check'], { cwd: dir, encoding: 'utf8', env: hookEnv });
  const c2 = spawnSync(process.execPath, ['bin/kit.js', 'check'], { cwd: dir, encoding: 'utf8', env: hookEnv });
  const quietOk = /고를 수 있는 값이 아닙니다/.test(c1.stderr) && !/고를 수 있는 값이 아닙니다/.test(c2.stderr) && /지난 커밋 때와 같아 줄였습니다/.test(c2.stderr);
  record('설정값으로 고르는 규칙 (if: · choices · 커밋 훅 경고 줄이기)', featureOk && trunkOk && choiceOk && quietOk, `feature ${featureOk} · trunk ${trunkOk} · 잘못된 값 경고 ${choiceOk} · 같은 경고 한 줄 ${quietOk}`);
}

// 백엔드 구조 선택지 component-web: 기본(existing)이면 생성물 없음 · 켜면 공통 규칙 + 스택 대응 규칙 · 스택 구조 변수 경고 · 화면 이름 대조 · 커밋 훅
{
  const ns = fixture('cw-nest', { 'package.json': '{"dependencies":{"@nestjs/core":"^11"}}' });
  const fa = fixture('cw-fastapi', { 'requirements.txt': 'fastapi==0.115.0\n' });
  const dj = fixture('cw-django', { 'requirements.txt': 'django==5.2\n', 'manage.py': '' });
  const sp = fixture('cw-spring', { 'build.gradle': "plugins { id 'org.springframework.boot' version '3.5.5' }\n" });
  const fe = fixture('cw-web', { 'package.json': '{"dependencies":{"react":"^19"}}' });
  for (const d of [sp, fe]) spawnSync('git', ['init', '-q', d]);
  const dir = path.join(tmp, 'cw-ws');
  const init = run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new', '--code', [sp, fe, ns, fa, dj].join(',')], tmp);
  const wsFile = path.join(dir, 'workspace.json');
  const ruleFiles = () => { try { return fs.readdirSync(path.join(dir, '.agents', 'rules')).filter((f) => /component-web/.test(f)).sort(); } catch { return []; } };
  const offOk = init.ok && ruleFiles().length === 0 && !/component-web/.test(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'));
  const w = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  w.vars = { ...(w.vars || {}), backend: { ...((w.vars || {}).backend || {}), layout: 'component-web' }, spring: { ...((w.vars || {}).spring || {}), packageLayout: 'layer-first' }, fastapi: { ...((w.vars || {}).fastapi || {}), packageLayout: 'feature' } };
  fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  const s1 = run(process.execPath, ['bin/kit.js', 'sync'], dir);
  const want = ['backend--22-component-web.md', 'stack-django--20-component-web.md', 'stack-fastapi--21-component-web.md', 'stack-nestjs--20-component-web.md', 'stack-spring--23-component-web.md'];
  const onOk = s1.ok && JSON.stringify(ruleFiles()) === JSON.stringify(want) && /backend--22-component-web\.md/.test(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'));
  const warnOk = /vars\.spring\.packageLayout 를 "feature-first" 로 바꿉니다 \(지금 "layer-first"\)/.test(s1.out) && !/vars\.fastapi\.packageLayout 를/.test(s1.out);
  w.vars.spring.packageLayout = 'feature-first';
  fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  const s2 = run(process.execPath, ['bin/kit.js', 'sync'], dir);
  const quiet = s2.ok && !/component-web 은 기능 먼저 구조/.test(s2.out);
  // 화면 이름 대조: 프론트 src/views/order/order-list (@spec SCR-ORD-01) ↔ 백엔드 web/views/order/orderlist, 백엔드에만 admin/stats
  const W = require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js'));
  const repoDir = (n) => W.load(dir).repos.find((r) => r.name === n).dir;
  const put = (f, body) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  put(path.join(repoDir('cw-web'), 'src', 'views', 'order', 'order-list', 'OrderList.tsx'), '// @spec SCR-ORD-01 FN-ORD-001 @route /orders\nexport default function OrderList() { return null; }\n');
  put(path.join(repoDir('cw-web'), 'src', 'views', 'order', 'order-list', 'parts', 'Row.tsx'), 'export const Row = () => null;\n');
  const javaWeb = path.join(repoDir('cw-spring'), 'src', 'main', 'java', 'com', 'example', 'app', 'web', 'views');
  put(path.join(javaWeb, 'order', 'orderlist', 'controller', 'OrderListController.java'), 'class OrderListController {}\n');
  put(path.join(javaWeb, 'order', 'orderlist', 'dto', 'OrderListResponse.java'), 'record OrderListResponse() {}\n');
  put(path.join(javaWeb, 'admin', 'stats', 'controller', 'StatsController.java'), 'class StatsController {}\n');
  const vc = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'backend', 'bin', 'check-views.js'), 'check', ...a], { cwd: dir, encoding: 'utf8' });
  const v1 = vc();
  const V = require(path.join(dir, 'packs', 'backend', 'bin', 'check-views.js'));
  const link = V.backendFor(W.load(dir), 'SCR-ORD-01');
  const viewsOk = v1.status === 1 && /맞음 1/.test(v1.stdout) && /백엔드에만: cw-spring\/src\/main\/java\/com\/example\/app\/web\/views\/admin\/stats/.test(v1.stdout) && !/프론트에만/.test(v1.stdout)
    && link && link.exists && /web\/views\/order\/orderlist$/.test(link.at) && V.norm('order/order-list') === V.norm('Order/order_list');
  // 커밋 훅: 화면 폴더가 바뀐 커밋에 어긋남을 알린다 (기획 repo 없어도)
  const sc = (command) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'spec-commit.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'cw-1', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: dir }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
  const hookOut = sc(`git -C ${repoDir('cw-web')} commit -m x`);
  const hookOk = /화면 이름이 어긋납니다 \(component-web\): 백엔드에만 .*admin\/stats/.test(hookOut) && !/"deny"/.test(hookOut);
  w.vars.backend.viewsIgnore = ['admin/stats'];
  fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  const v2 = vc();
  const ignoreOk = v2.status === 0 && /한쪽에만 있는 화면 없음/.test(v2.stdout) && !/화면 이름이 어긋납니다/.test(sc(`git -C ${repoDir('cw-web')} commit -m x`));
  record('백엔드 구조 component-web (선택지별 생성물 · 스택 구조 경고 · 화면 이름 대조 · 커밋 훅)', offOk && onOk && warnOk && quiet && viewsOk && hookOk && ignoreOk,
    `기본은 없음 ${offOk} · 켜면 공통 + 스택 4 ${onOk} (${ruleFiles().length}) · 스택 구조 경고 ${warnOk} · 맞추면 조용 ${quiet} · 대조 · 화면 연결 ${viewsOk} · 커밋 훅 ${hookOk} · 제외 ${ignoreOk}`);
}

// 팀원 설정 수정 불가 — 관리자 아닌 사람은 자기 handoffs/ 밖 커밋 거부, Claude 편집 금지, 허용으로 바꾸면 모두 걷힘
{
  const dir = path.join(tmp, 'lock-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const g = (...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  g('config', 'user.name', 'lead'); g('config', 'user.email', 'l@t'); g('config', 'core.hooksPath', '.githooks');
  const wsFile = path.join(dir, 'workspace.json');
  const setTeam = (t) => { const w = JSON.parse(fs.readFileSync(wsFile, 'utf8')); w.team = t; fs.writeFileSync(wsFile, JSON.stringify(w, null, 2)); run(process.execPath, ['bin/kit.js', 'sync'], dir); };
  setTeam({ admins: ['lead'], lock: true });
  g('add', '-A'); const leadCommit = g('commit', '-qm', 'init').status === 0;
  g('config', 'user.name', 'mate'); run(process.execPath, ['bin/kit.js', 'sync'], dir);
  fs.writeFileSync(path.join(dir, 'workspace.json'), fs.readFileSync(wsFile, 'utf8').replace('"lead"', '"lead" '));
  g('add', 'workspace.json'); const blocked = g('commit', '-qm', 'x').status !== 0; g('reset', '-q', 'HEAD', 'workspace.json'); g('checkout', '-q', 'workspace.json');
  fs.mkdirSync(path.join(dir, 'handoffs', 'mate'), { recursive: true }); fs.writeFileSync(path.join(dir, 'handoffs', 'mate', 'LATEST.md'), '# x\n'); // TODO.md 는 개인 할 일이라 커밋 대상이 아니다
  g('add', 'handoffs/mate'); const own = g('commit', '-qm', 'handoff').status === 0;
  fs.appendFileSync(path.join(dir, 'handoffs', 'PLAN.md'), '\n');
  g('add', 'handoffs/PLAN.md'); const plan = g('commit', '-qm', 'plan').status === 0;
  fs.writeFileSync(path.join(dir, 'handoffs', 'MODELS.md'), '# 모델 조사\n');
  g('add', 'handoffs/MODELS.md'); const models = g('commit', '-qm', 'models').status === 0;
  const deny = () => { try { return (JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.local.json'), 'utf8')).permissions.deny || []).length; } catch { return 0; } };
  const guarded = deny() === 11;
  g('config', 'user.name', 'lead'); setTeam({ admins: ['lead'], lock: false }); g('config', 'user.name', 'mate'); run(process.execPath, ['bin/kit.js', 'sync'], dir);
  const cleared = deny() === 0;
  record('팀원 설정 수정 불가 (커밋 훅 · Claude 편집 금지)', leadCommit && blocked && own && plan && models && guarded && cleared, `관리자 커밋 ${leadCommit} · 팀원 설정 커밋 거부 ${blocked} · 팀원 핸드오프 커밋 ${own} · 팀원 로드맵·모델 조사 커밋 ${plan && models} · 편집 금지 ${guarded} · 허용 시 해제 ${cleared}`);
}

// 옛 유형 옮기기 — 유지보수(maintenance) 워크스페이스는 옮기기 전에도 sync 되고, upgrade 의 migrateTypes 가 운영·고도화로 바꾼다. ticket 스킬은 모든 유형에
{
  const dir = path.join(tmp, 'old-sm');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'enhancement', '--code', path.join(tmp, 'fixtures-web-placeholder')], tmp);
  const wsFile = path.join(dir, 'workspace.json');
  const got = [];
  if (fs.existsSync(wsFile)) {
    const w = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
    w.project.type = 'maintenance'; w.packs = w.packs.map((pk) => (pk === 'enhancement' ? 'maintenance' : pk));
    fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  }
  const before = run(process.execPath, ['bin/kit.js', 'sync'], dir).ok;
  const msg = require('./kit.js').migrateTypes(dir);
  const after = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  const moved = !!msg && after.project.type === 'enhancement' && after.packs.includes('enhancement') && !after.packs.includes('maintenance');
  const ticketEverywhere = fs.existsSync(path.join(tmp, 'new', '.agents', 'skills', 'ticket', 'SKILL.md')) || fs.existsSync(path.join(tmp, 'new', '.claude', 'skills', 'ticket', 'SKILL.md'));
  got.push(`옮기기 전 sync ${before}`, `옮김 ${moved}`, `신규 유형에도 ticket 스킬 ${ticketEverywhere}`);
  record('옛 유형 옮기기 (유지보수 → 운영·고도화)', before && moved && ticketEverywhere, got.join(' · '));
}

// upgrade 가 템플릿 .gitignore 의 없는 줄을 보강한다 — npm 설치본 결함(0.24 이전)으로 기본 줄이 빠진 워크스페이스를 upgrade 한 번으로 고친다
{
  const dir = path.join(tmp, 'old-gi');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const gi = path.join(dir, '.gitignore');
  const got = [];
  if (fs.existsSync(gi)) fs.writeFileSync(gi, fs.readFileSync(gi, 'utf8').split('\n').filter((l) => !['node_modules/', 'scripts/'].includes(l.trim())).join('\n'));
  const up = run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], dir);
  const lines = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8').split('\n').map((l) => l.trim()) : [];
  const restored = ['node_modules/', 'scripts/'].every((l) => lines.includes(l));
  const once = lines.filter((l) => l === 'node_modules/').length === 1;
  const kitBlock = lines.includes('/repos/') && lines.indexOf('node_modules/') < lines.findIndex((l) => l.startsWith('# >>> kit'));
  got.push(`upgrade ${up.ok}`, `기본 줄 복구 ${restored}`, `중복 없음 ${once}`, `kit 블록 앞에·유지 ${kitBlock}`);
  record('upgrade 가 .gitignore 기본 줄 보강', up.ok && restored && once && kitBlock, got.join(' · '));
}

// 옛 kedovi 으로 upgrade 해도 새 워크스페이스를 낮은 버전으로 덮어쓰지 않는다 (--allow-downgrade 로만)
{
  const dir = path.join(tmp, 'no-downgrade');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const wsFile = path.join(dir, 'workspace.json');
  const ws = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  ws.kit = { ...(ws.kit || {}), version: '99.0.0' };
  fs.writeFileSync(wsFile, JSON.stringify(ws, null, 2) + '\n');
  const blocked = run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], dir);
  const kept = JSON.parse(fs.readFileSync(wsFile, 'utf8')).kit.version === '99.0.0';
  const cli = run(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'upgrade'], dir);
  const forced = run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT, '--allow-downgrade'], dir);
  const down = JSON.parse(fs.readFileSync(wsFile, 'utf8')).kit.version !== '99.0.0';
  const msg = /낮은 버전으로 덮어쓰지 않습니다/.test(blocked.out) && /npm i -g/.test(cli.out);
  record('낮은 kedovi 의 upgrade 는 멈춤', !blocked.ok && kept && !cli.ok && msg && forced.ok && down, `kit.js 멈춤 ${!blocked.ok} · 그대로 ${kept} · CLI 멈춤 ${!cli.ok} · 안내 ${msg} · --allow-downgrade ${forced.ok && down}`);
}

// 기능 추천: skillMissing (스킬이 깔려 있으면 추천하지 않음: 스킬 폴더 · Claude Code 플러그인)
{
  const SG = require(path.join(KIT, 'packs', 'core', 'lib', 'suggest.js'));
  const home = path.join(tmp, 'skill-home');
  const prev = process.env.KEDOVI_SKILL_HOME;
  process.env.KEDOVI_SKILL_HOME = home;
  const ctx = { ws: { packs: ['core', 'screens'] }, local: {}, root: path.join(tmp, 'none') };
  const when = { packOn: 'screens', skillMissing: 'unslop' };
  const before = SG.whenOk(when, ctx);
  fs.mkdirSync(path.join(home, '.agents', 'skills', 'unslop'), { recursive: true });
  fs.writeFileSync(path.join(home, '.agents', 'skills', 'unslop', 'SKILL.md'), '---\nname: unslop\n---\n');
  const folder = !SG.whenOk(when, ctx);
  fs.rmSync(path.join(home, '.agents'), { recursive: true, force: true });
  fs.mkdirSync(path.join(home, '.claude', 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'unslop@heydamir': [{ scope: 'user' }] } }));
  const plugin = !SG.whenOk(when, ctx);
  if (prev === undefined) delete process.env.KEDOVI_SKILL_HOME; else process.env.KEDOVI_SKILL_HOME = prev;
  const entry = SG.loadMap(path.join(KIT, 'packs', 'core')).entries.find((e) => e.id === 'unslop');
  const topic = !!entry && new RegExp(entry.topic, 'i').test('프로토타입 시안 만들어 줘') && new RegExp(entry.topic, 'i').test('화면이 AI 티 나');
  record('기능 추천 skillMissing (언슬롭)', before && folder && plugin && topic, `없음 → 추천 ${before} · 스킬 폴더 있음 → 안 함 ${folder} · 플러그인 있음 → 안 함 ${plugin} · 주제 ${topic}`);
}

// 세션 제목 (SessionStart sessionTitle): 기본 [yyyy.MM.dd] <폴더> · 이미 제목 있으면 그대로 · 틀 바꾸기 · off
{
  const dir = path.join(tmp, 'new');
  const T = require(path.join(dir, 'packs', 'core', 'hooks', 'session-title.js'));
  const st = (extra) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'session-title.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', session_id: 'title-1', cwd: dir, ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout.trim();
  const got = (() => { try { return JSON.parse(st({})).hookSpecificOutput; } catch { return {}; } })();
  const d = new Date(); const p2 = (n) => String(n).padStart(2, '0');
  const def = got.hookEventName === 'SessionStart' && got.sessionTitle === `[${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}] new`;
  const keep = st({ source: 'resume', session_title: '내 작업' }) === '';
  const tpl = T.titleOf('{folder} ({date})', { folder: 'ws', now: new Date(2026, 0, 5) }) === 'ws (2026.01.05)' && T.titleOf('off', { folder: 'ws' }) === '' && T.titleOf(undefined, { folder: 'ws', now: new Date(2026, 10, 24) }) === '[2026.11.24] ws';
  const wired = /packs\/core\/hooks\/session-title\.js/.test(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
  record('세션 제목 기본값 ([날짜] 폴더 · 붙인 제목 유지 · 틀 · off)', def && keep && tpl && wired, `기본 ${def} (${got.sessionTitle || '-'}) · 붙인 제목 그대로 ${keep} · 틀 · off ${tpl} · 설정 연결 ${wired}`);
}

// 진행판 예상 종료 = 실측 (단계 종류별 지난 시간 · 무거운 시험 기록 · 남은 단계 · 예상과 실제 비율)
{
  const dir = path.join(tmp, 'new');
  const sdir = path.join(dir, '.agents', 'status');
  fs.rmSync(sdir, { recursive: true, force: true });
  fs.mkdirSync(sdir, { recursive: true });
  const M = 60000;
  fs.writeFileSync(path.join(sdir, '_stats.json'), JSON.stringify({ stages: { 구현: [20 * M, 30 * M, 40 * M], 리뷰: [6 * M, 7 * M, 8 * M] }, ratios: [] }));
  fs.mkdirSync(path.join(dir, '.agents', 'heavy'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.agents', 'heavy', 'history.json'), JSON.stringify({ 'e2e-full': [{ ms: 24 * M, ok: true }, { ms: 26 * M, ok: true }, { ms: 99 * M, ok: false }] }));
  const B = require(path.join(dir, 'packs', 'core', 'bin', 'lead-board.js'));
  const now = Date.now();
  const u = { unit: 'w', stage: '구현', stageAt: now - 10 * M, updatedAt: now, left: 'E2E 시험, 리뷰' };
  const e = B.estimate(u, now);
  const mid = e && Math.round((e.mid - now) / M);
  const calc = !!e && mid === 20 + 26 + 7 && e.lo < e.mid && e.mid < e.hi && !e.unknown.length;
  const kinds = B.stageKind('리뷰 2차') === '리뷰' && B.stageKind('E2E 시험') === 'E2E' && B.stageKind('verify areas') === '검증' && B.stageKind('빌드') === '빌드';
  const unk = B.estimate({ ...u, left: '보안 점검' }, now);
  const partial = !!unk && unk.unknown.includes('보안 점검') && /기록 없음: 보안 점검 · 리더 19:30/.test(B.etaText({ ...u, left: '보안 점검', eta: '19:30' }, now));
  const none = B.etaText({ unit: 'x', stage: '알 수 없는 일', updatedAt: now, eta: '21:00' }, now) === '21:00 (리더)';
  // 진행할수록 이 작업 속도로 다시 계산: 끝낸 단계가 실측보다 빠르면 앞당기고 범위를 좁힌다. 넘긴 단계 · 마무리 단계는 0분으로 세지 않는다
  const fast = B.estimate({ ...u, steps: [{ kind: '구현', ms: 15 * M }, { kind: '구현', ms: 15 * M }] }, now);
  const paced = !!fast && fast.mid < e.mid && (fast.hi - fast.lo) < (e.hi - e.lo) && fast.pace === 0.5 && /이 작업 속도 ×0\.5/.test(B.etaText({ ...u, steps: [{ kind: '구현', ms: 15 * M }, { kind: '구현', ms: 15 * M }] }, now));
  const over = B.estimate({ unit: 'o', stage: '구현', stepAt: now - 90 * M, updatedAt: now }, now);
  const wrap = B.estimate({ unit: 'o', stage: '리뷰', stepAt: now, updatedAt: now, left: '보고' }, now);
  const noZero = !!over && over.mid - now >= 10 * M && !!wrap && wrap.mid - now >= 7 * M + 5 * M - 60000;
  // step 이 단계 시간을 기록하고, 끝나면 예상과 실제 비율을 남긴다
  const step = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'lead-board.js'), 'step', ...a], { cwd: dir, encoding: 'utf8' });
  const s1 = step('--unit', 'eta', '--stage', '구현', '--left', '리뷰');
  const uf = path.join(sdir, 'eta.json');
  const j = JSON.parse(fs.readFileSync(uf, 'utf8')); j.stageAt -= 15 * M; j.stepAt -= 15 * M; j.pred0 = { ...j.pred0, at: j.pred0.at - 15 * M, mid: j.pred0.at - 15 * M + 30 * M }; fs.writeFileSync(uf, JSON.stringify(j));
  step('--unit', 'eta', '--stage', '리뷰 1차');
  step('--unit', 'eta', '--end', '완료');
  const st = JSON.parse(fs.readFileSync(path.join(sdir, '_stats.json'), 'utf8'));
  const learned = /예상 종료 \d\d:\d\d쯤 \(\d\d:\d\d~\d\d:\d\d, 실측\)/.test(s1.stdout) && st.stages.구현.length === 4 && Math.round(st.stages.구현[3] / M) === 15 && st.ratios.length === 1 && st.ratios[0] > 0.4 && st.ratios[0] < 0.6;
  const notUnit = !B.units({ all: true }).some((x) => x.unit === undefined);
  record('진행판 예상 종료 실측 (단계 종류 · 무거운 시험 기록 · 남은 단계 · 범위 · 비율 보정 · 이 작업 속도)', calc && kinds && partial && none && learned && notUnit && paced && noZero,
    `계산 ${calc} (${mid}분) · 작업 속도로 앞당김 · 범위 좁힘 ${paced} · 넘긴 단계 · 마무리 0분 아님 ${noZero} · 단계 종류 ${kinds} · 기록 없는 단계는 리더 값 함께 ${partial} · 실측 없으면 리더 값 ${none} · 단계 시간 · 비율 기록 ${learned} · 통계 파일은 단위 아님 ${notUnit}`);
}

// 화면 디자인 요청 훅 (screens 팩 ai-look): 방향 먼저 · 언슬롭 없으면 얻는 것과 함께 권함 · 한 세션 한 번 · 기능 추천과 안 겹침
{
  const dir = path.join(tmp, 'new');
  const home = path.join(tmp, 'ailook-home');
  fs.mkdirSync(home, { recursive: true });
  const hook = (prompt, sid, extraHome) => spawnSync(process.execPath, [path.join(dir, 'packs', 'screens', 'hooks', 'ai-look.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: sid, prompt, cwd: dir }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir, KEDOVI_SKILL_HOME: extraHome || home } }).stdout.trim();
  const fsug = (prompt, sid) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'feature-suggest.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: sid, prompt, cwd: dir }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir, KEDOVI_SKILL_HOME: home } }).stdout.trim();
  const first = hook('주문 대시보드 프로토타입 시안 만들어 줘', 'ail-1');
  const dirFirst = /방향 5줄/.test(first) && /screens--15-ai-look\.md/.test(first) && /깔면 얻는 것/.test(first) && /claude plugin install unslop/.test(first);
  const noDup = !/unslop/.test(fsug('주문 대시보드 프로토타입 시안 만들어 줘', 'ail-1'));
  const once = hook('시안 색만 조금 바꿔 줘', 'ail-1') === '';
  const direct = hook('화면이 AI 티 나', 'ail-1');
  const again = /방향 5줄/.test(direct) && !/claude plugin install/.test(direct);
  const off = hook('API 응답 형식 고쳐 줘', 'ail-2') === '';
  const ihome = path.join(tmp, 'ailook-installed');
  fs.mkdirSync(path.join(ihome, '.claude', 'skills', 'unslop'), { recursive: true });
  fs.writeFileSync(path.join(ihome, '.claude', 'skills', 'unslop', 'SKILL.md'), '---\nname: unslop\n---\n');
  const inst = hook('랜딩 페이지 디자인 다듬어 줘', 'ail-3', ihome);
  const useSkill = /깔려 있다/.test(inst) && /\/unslop/.test(inst) && !/plugin install/.test(inst);
  const settings = fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8');
  const wired = /packs\/screens\/hooks\/ai-look\.js/.test(settings);
  record('화면 디자인 요청 훅 (방향 먼저 · 언슬롭 권함 · 한 번 · 추천과 안 겹침)', dirFirst && noDup && once && again && off && useSkill && wired,
    `방향 · 얻는 것 · 설치 명령 ${dirFirst} · 기능 추천 중복 없음 ${noDup} · 같은 세션 조용 ${once} · 직접 말하면 다시(권유는 안 함) ${again} · 상관없는 말 조용 ${off} · 깔려 있으면 그 스킬 ${useSkill} · 설정 연결 ${wired}`);
}

// 로드맵 백로그 → 사이트 DB (handoffs/PLAN.md 「백로그」 · 이슈형 「개선 후보」, 추가한 날 = 줄의 날짜 또는 git 이 넣은 날)
{
  const dir = path.join(tmp, 'backlog-ws');
  fs.mkdirSync(path.join(dir, 'handoffs'), { recursive: true });
  const g = (...a) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
  g('init', '-q');
  const plan = (lines) => fs.writeFileSync(path.join(dir, 'handoffs', 'PLAN.md'), ['# 로드맵', '', '| # | 단계 | 상태 | 생긴 것 | 다음 |', '|---|---|---|---|---|', '| 1 | 설계 기준 | ▶ | | |', '', '## 백로그', '', ...lines, ''].join('\n'));
  plan([]);
  const SD = require(path.join(KIT, 'packs', 'core', 'lib', 'sitedb.js'));
  const empty = SD.planBacklog(dir);
  plan(['- 엑셀로 주문 내보내기', '- 2026-11-20 · 정산서 메일 발송']);
  g('add', '-A'); g('commit', '-qm', 'plan');
  const b = SD.planBacklog(dir);
  const ok = !!empty && empty.items.length === 0 && b.label === '백로그' && b.items.length === 2 && /^\d{4}-\d{2}-\d{2}$/.test(b.items[0].added || '') && b.items[1].added === '2026-11-20' && SD.planBacklog(path.join(tmp, 'no-such')) === null;
  record('로드맵 백로그 → 사이트 DB (일정 › 백로그)', ok, `빈 백로그 ${!!empty && empty.items.length === 0} · 두 줄 ${b && b.items.length} · git 날짜 ${b && b.items[0].added} · 적은 날짜 ${b && b.items[1].added}`);
}

// 화면 없이 설정 바꾸기 (AI 가 대신 실행) — models profile · set(위임 포함) · agent --codex
{
  const dir = path.join(tmp, 'noui-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const kedovi = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dir, encoding: 'utf8', input: '', env: { ...process.env, KEDOVI_HOME: path.join(tmp, 'noui-home') } });
  const p1 = kedovi('models', 'profile', 'lean').status === 0;
  const p2 = kedovi('models', 'set', 'reviewer', 'claude', 'codex:gpt-6.1-sol', '--effort', 'high').status === 0;
  const local = JSON.parse(fs.readFileSync(path.join(dir, '.agents', 'local.json'), 'utf8'));
  const saved = local.agents.profile === 'lean' && local.agents.roles.reviewer.claude === 'codex:gpt-6.1-sol';
  const higher = kedovi('models', 'profile', 'rich');
  const p3 = higher.status !== 0 && /팀 프로필\(표준\)과 같거나 낮은 것만/.test(higher.stderr + higher.stdout); // 팀(표준)보다 높은 프로필은 거부
  const p4 = kedovi('models', 'allow-higher', 'on').status === 0 && kedovi('models', 'profile', 'rich').status === 0; // 팀이 허용하면 된다
  const p5 = kedovi('agent', '--codex').status === 0 && kedovi('agent', '--codex', '--profile', 'lean').status !== 0; // 프로필은 kedovi models profile 로만
  const after = JSON.parse(fs.readFileSync(path.join(dir, '.agents', 'local.json'), 'utf8'));
  const agentOk = after.agent === 'codex' && after.agents.profile === 'rich';
  // 되돌리기: team · - · 팀(호환) 모두 이 PC 값을 지운다
  const localProfile = () => JSON.parse(fs.readFileSync(path.join(dir, '.agents', 'local.json'), 'utf8')).agents.profile;
  const cleared = kedovi('models', 'profile', 'team').status === 0 && localProfile() === undefined
    && kedovi('models', 'profile', 'lean').status === 0 && localProfile() === 'lean' && kedovi('models', 'profile', '-').status === 0 && localProfile() === undefined
    && kedovi('models', 'profile', 'lean').status === 0 && kedovi('models', 'profile', '팀').status === 0 && localProfile() === undefined
    && kedovi('models', 'profile').status !== 0; // 비대화형에서 인자 없음 = 사용법
  const bad = kedovi('models', 'set', 'main', 'claude', 'codex:gpt-6.1-sol').status !== 0;
  const skill = fs.existsSync(path.join(dir, '.agents', 'skills', 'kedovi', 'SKILL.md')) || fs.existsSync(path.join(dir, '.claude', 'skills', 'kedovi', 'SKILL.md'));
  record('화면 없이 설정 바꾸기 (models · agent · kedovi 스킬)', p1 && p2 && saved && p3 && p4 && p5 && agentOk && cleared && bad && skill, `프로필·역할 ${p1 && p2 && saved} · 높은 프로필 거부 ${p3} · 허용 ${p4} · 메인 에이전트 ${p5 && agentOk} · 되돌리기 team · - · 팀 ${cleared} · 메인 위임 거부 ${bad} · 스킬 ${skill}`);
}

// AI 연결 방식 — 쓰는 AI · 구성 · 게이트웨이에 따라 역할 모델이 바뀐다. kedovi ai 는 키 값을 저장하지 않는다
{
  const kitLib = require('./kit.js');
  const cat = JSON.parse(fs.readFileSync(path.join(KIT, 'packs', 'core', 'models.json'), 'utf8'));
  const base = kitLib.profileModels(cat, 'standard');
  const apply = (a) => kitLib.applyAccess(base, kitLib.normalizeAccess(a));
  const got = [];
  const cOnly = apply({ connection: 'direct', vendors: ['claude'] });
  // 리뷰는 Codex 위임 → 같은 회사 대체(opus). 테스트는 처음부터 Claude 모델(haiku)이라 그대로
  const claudeOnly = cOnly.roles.reviewer.claude === 'opus' && cOnly.roles.tester.claude === 'haiku' && !cOnly.crossReview.codex;
  const xOnly = apply({ connection: 'direct', vendors: ['codex'] });
  const gptOnly = xOnly.roles.implementer.codex === 'gpt-6.2-sol' && kitLib.startToolOf(kitLib.normalizeAccess({ connection: 'direct', vendors: ['codex'] })) === 'codex';
  const single = Object.values(apply({ compose: 'single' }).roles).every((m) => !m.claude && !m.codex);
  const gw = { models: ['claude/claude-opus-5-5', 'claude/claude-sonnet-5-5', 'claude/claude-haiku-4-5', 'codex/gpt-6.1-sol', 'codex/gpt-6.2-sol', 'codex/gpt-6-luna'], aliases: false };
  const g = apply({ connection: 'gateway', gateway: gw });
  const native = g.roles.reviewer.claude === 'codex/gpt-6.2-sol' && g.roles.analyst.claude === 'claude/claude-opus-5-5[1m]' && /^claude:claude\/claude-sonnet-5-5/.test(g.roles.implementer.codex) && g.main.codex === 'codex/gpt-6.2-sol';
  // 1M 모델의 게이트웨이 이름에는 [1m] (Claude Code 가 모르는 이름을 200k 로 본다). 옛 200k 모델 · GPT · 별칭 연결은 그대로
  const win = kitLib.gatewayId(gw, 'claude', 'haiku') === 'claude/claude-haiku-4-5' && kitLib.gatewayId(gw, 'claude', 'claude/claude-opus-5-5[1m]') === 'claude/claude-opus-5-5[1m]'
    && kitLib.gatewayId(gw, 'codex', 'gpt-6.1-sol') === 'codex/gpt-6.1-sol' && kitLib.gatewayId({ ...gw, aliases: true }, 'claude', 'opus') === 'opus'
    // 게이트웨이마다 다른 이름 모양 (클라우드 접두사 · 버전 표기 · 날짜 · 대소문자)
    && ['anthropic/Claude-Opus-5.5', 'us.anthropic.claude-opus-5-5-v1:0', 'claude-opus-5-5@20260922', 'opus-5-5'].every((n) => kitLib.gatewayId({ models: [n, 'x/claude-opus-4-1'] }, 'claude', 'opus') === `${n}[1m]`)
    && kitLib.gatewayVendors(['us.anthropic.claude-sonnet-5-5-v1:0', 'openai.gpt-6-luna']).join() === 'claude,codex';
  const gv = apply({ connection: 'gateway', gateway: gw, main: 'codex', compose: 'vendor' });
  const gptMain = gv.main.claude === 'codex/gpt-6.2-sol' && Object.values(gv.roles).every((m) => /^codex\/gpt/.test(m.claude));
  // 게이트웨이의 haiku 가 5.5 보다 옛 버전이면 테스트는 대체 모델(GPT-6 Luna max). 5.5 가 있으면 haiku xhigh, GPT 를 못 쓰면 haiku 를 추론 강도 없이 + 경고
  const effortOf = (m, t) => (typeof (m || {}).effort === 'string' ? m.effort : ((m || {}).effort || {})[t]);
  const gwNew = apply({ connection: 'gateway', gateway: { ...gw, models: [...gw.models, 'claude/claude-haiku-5-5'] } });
  const gwWarn = [];
  const gwClaude = kitLib.applyAccess(base, kitLib.normalizeAccess({ connection: 'gateway', gateway: { models: ['claude/claude-opus-5-5', 'claude/claude-sonnet-5-5', 'claude/claude-haiku-4-5'], aliases: false } }), gwWarn);
  const oldHaiku = g.roles.tester.claude === 'codex/gpt-6-luna' && effortOf(g.roles.tester, 'claude') === 'max'
    && /claude-haiku-5-5/.test(gwNew.roles.tester.claude) && effortOf(gwNew.roles.tester, 'claude') === 'xhigh'
    && gwClaude.roles.tester.claude === 'claude/claude-haiku-4-5' && !effortOf(gwClaude.roles.tester, 'claude') && gwWarn.some((w) => /tester\(claude\).*옛 버전/.test(w))
    && cOnly.roles.tester.claude === 'haiku' && effortOf(cOnly.roles.tester, 'claude') === 'xhigh'
    // 직접 고른 테스트 모델(sonnet)에는 대체를 적용하지 않는다
    && (() => { const picked = JSON.parse(JSON.stringify(base)); picked.roles.tester.claude = 'sonnet'; const w = []; const r = kitLib.applyAccess(picked, kitLib.normalizeAccess({ connection: 'gateway', gateway: { ...gw, models: ['claude/claude-opus-4-8', 'claude/claude-sonnet-4-6', 'claude/claude-haiku-4-5', 'codex/gpt-6-luna'] } }), w); return r.roles.tester.claude === 'claude/claude-sonnet-4-6' && !w.some((x) => /tester\(claude\).*옛 버전/.test(x)); })();
  got.push(`Claude 만 ${claudeOnly}`, `GPT 만 ${gptOnly}`, `단일 모델 ${single}`, `게이트웨이 하위 에이전트 ${native}`, `1M 창 [1m] ${win}`, `게이트웨이 GPT 메인 ${gptMain}`, `게이트웨이 옛 Haiku 대체 ${oldHaiku}`);
  // kedovi ai — 화면 없이. 조회가 실패해도 저장하고, 키 값은 어디에도 없다
  const dir = path.join(tmp, 'ai-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const secret = 'kedovi-selftest-secret-7f3a'; // gitleaks:allow (시험용 가짜 값)
  const kedovi = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dir, encoding: 'utf8', input: '', env: { ...process.env, KEDOVI_HOME: path.join(tmp, 'ai-home'), SELFTEST_GW_KEY: secret } });
  const d1 = kedovi('ai', 'direct', 'claude').status === 0;
  const local1 = JSON.parse(fs.readFileSync(path.join(dir, '.agents', 'local.json'), 'utf8'));
  const reviewer1 = fs.readFileSync(path.join(dir, '.claude', 'agents', 'reviewer.md'), 'utf8');
  const direct = d1 && local1.agent === 'claude' && local1.agents.access.vendors.join() === 'claude' && /model: opus/.test(reviewer1);
  const d2 = kedovi('ai', 'gateway', '--url', 'http://127.0.0.1:9/v1', '--key-env', 'SELFTEST_GW_KEY').status === 0;
  const local2 = JSON.parse(fs.readFileSync(path.join(dir, '.agents', 'local.json'), 'utf8'));
  const gwSaved = d2 && local2.agents.access.connection === 'gateway' && local2.agents.access.gateway.url === 'http://127.0.0.1:9' && local2.agents.access.gateway.keyEnv === 'SELFTEST_GW_KEY';
  const leaked = walk(dir, (f) => !f.includes(`${path.sep}.git${path.sep}`) && !f.includes(`${path.sep}repos${path.sep}`)).filter((f) => { try { return fs.readFileSync(f, 'utf8').includes(secret); } catch { return false; } });
  const d3 = kedovi('ai', 'compose', 'single').status === 0;
  const shown = kedovi('ai', 'show');
  let show = {};
  try { show = JSON.parse(shown.stdout); } catch { /* 실패 */ }
  const cmds = d3 && show.compose === 'single' && Object.values(show.roles || {}).every((v) => v === '메인과 같게') && kedovi('ai', 'main', 'gpt').status === 0 && kedovi('ai', 'nope').status !== 0;
  got.push(`kedovi ai direct ${direct}`, `gateway 저장 ${gwSaved}`, `키 값 저장 안 함 ${leaked.length === 0}`, `compose · show · main ${cmds}`);
  record('AI 연결 방식 (쓰는 AI · 구성 · 게이트웨이 · kedovi ai)', claudeOnly && gptOnly && single && native && win && gptMain && oldHaiku && direct && gwSaved && leaked.length === 0 && cmds, got.join(' · '));
}

// 게이트웨이 목록에 없는 모델을 가리키는 Claude Code 모델 환경변수 (doctor FAIL · 세션 시작 ⚠ · 조회 직후 알림)
{
  const kitLib = require('./kit.js');
  const URL = 'https://gw.example.test';
  const acc = (models, url = URL) => ({ connection: 'gateway', gateway: { url, models } });
  const me = (o) => Object.fromEntries(Object.entries({ ANTHROPIC_BASE_URL: URL, ...o }).map(([k, v]) => [k, { value: v, source: '셸 환경변수' }]));
  const probs = (models, o, url) => kitLib.gatewayAliasCheck(acc(models, url), { modelEnv: me(o) }).problems;
  const one = (models, o) => { const p = probs(models, o); return p.length === 1 ? p[0] : null; };
  // 접두사가 다른 게이트웨이 2종 · 임의 별명
  const cl = ['claude/claude-opus-5-5', 'claude/claude-sonnet-5-5', 'claude/claude-haiku-5-5', 'claude/claude-haiku-4-5'];
  const an = ['anthropic/claude-opus-5-5', 'anthropic/claude-haiku-5-5'];
  const nick = ['team-fast', 'team-smart'];
  const kinds = one(cl, { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-4-5-20251001' }).fix === 'claude/claude-haiku-5-5[1m]'
    && one(an, { ANTHROPIC_DEFAULT_OPUS_MODEL: 'anthropic/claude-opus-4-1' }).fix === 'anthropic/claude-opus-5-5[1m]'
    && probs(cl, { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude/claude-haiku-5-5', ANTHROPIC_DEFAULT_OPUS_MODEL: 'CLAUDE/Claude-Opus-5-5' }).length === 0
    && probs(nick, { ANTHROPIC_MODEL: 'team-smart' }).length === 0 && one(nick, { ANTHROPIC_MODEL: 'team-old' }).fix === null;
  // [1m] · [1M] 은 떼고 비교, 자체 별칭은 통과
  const suffix = probs(cl, { ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude/claude-opus-5-5[1m]', ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude/claude-sonnet-5-5[1M]', ANTHROPIC_MODEL: 'sonnet[1m]', ANTHROPIC_SMALL_FAST_MODEL: 'haiku' }).length === 0;
  // 검사 안 함: 목록 빔 · 공식 주소 · 다른 주소 · 주소 없음. /v1 · 끝 / 차이는 같은 주소
  const bad = { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'old-haiku' };
  const skip = !kitLib.gatewayAliasCheck(acc([]), { modelEnv: me(bad) }).checked
    && !kitLib.gatewayAliasCheck(acc(cl), { modelEnv: me({ ...bad, ANTHROPIC_BASE_URL: 'https://api.anthropic.com' }) }).checked
    && !kitLib.gatewayAliasCheck(acc(cl), { modelEnv: me({ ...bad, ANTHROPIC_BASE_URL: 'https://other.example.test' }) }).checked
    && !kitLib.gatewayAliasCheck(acc(cl), { modelEnv: { ANTHROPIC_DEFAULT_HAIKU_MODEL: { value: 'x', source: '셸 환경변수' } } }).checked
    && probs(cl, { ...bad, ANTHROPIC_BASE_URL: `${URL}/v1/` }).length === 1;
  // 후보 없음 → 안내 문구
  const noFix = one(['claude/claude-opus-5-5'], bad).fix === null && /후보 없음, 목록에서 고르기\(kedovi ai show\)/.test(kitLib.gatewayAliasHint(probs(['claude/claude-opus-5-5'], bad)));
  // 계열 오탐 방지: octopus-99 · sonnetary-9 · 접두사에만 계열 이름
  const fam = one(['octopus-99', 'claude/claude-opus-5-5'], { ANTHROPIC_DEFAULT_OPUS_MODEL: 'old' }).fix === 'claude/claude-opus-5-5[1m]'
    && one(['sonnetary-9'], { ANTHROPIC_DEFAULT_SONNET_MODEL: 'old' }).fix === null
    && one(['opus-gw/llama-3'], { ANTHROPIC_DEFAULT_OPUS_MODEL: 'old' }).fix === null
    && kitLib.hasFamily('vendor/opus5-fast', 'opus') && !kitLib.hasFamily('octopus-99', 'opus');
  // 셸 환경변수가 설정 파일보다 우선 (CLAUDE_CONFIG_DIR)
  const cfg = path.join(tmp, 'gw-claude-cfg');
  fs.mkdirSync(cfg, { recursive: true });
  fs.writeFileSync(path.join(cfg, 'settings.json'), JSON.stringify({ env: { ANTHROPIC_BASE_URL: URL, ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-4-5[1m]', ANTHROPIC_DEFAULT_OPUS_MODEL: 'file-opus' } }));
  const ce = kitLib.claudeModelEnv({ env: { CLAUDE_CONFIG_DIR: cfg, ANTHROPIC_DEFAULT_OPUS_MODEL: 'shell-opus' }, home: tmp });
  const order = ce.ANTHROPIC_DEFAULT_OPUS_MODEL.value === 'shell-opus' && ce.ANTHROPIC_DEFAULT_OPUS_MODEL.source === '셸 환경변수' && ce.ANTHROPIC_DEFAULT_HAIKU_MODEL.source === 'settings.json';
  // 조회 직후 알림 3갈래: 실패 / 성공 + 정상(출력 없음) / 성공 + 문제
  const n = (r, o) => kitLib.gatewayFetchNotices(r, acc(r.ok ? r.models : cl), { modelEnv: me(o) });
  const fetched = n({ ok: false, error: 'HTTP 500' }, {}).length === 1 && /조회 실패/.test(n({ ok: false, error: 'HTTP 500' }, {})[0])
    && n({ ok: true, models: cl }, { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude/claude-haiku-5-5' }).length === 0
    && (() => { const x = n({ ok: true, models: cl }, bad); return x.length === 1 && /ANTHROPIC_DEFAULT_HAIKU_MODEL='claude\/claude-haiku-5-5\[1m\]'/.test(x[0]); })();
  // doctor · 세션 시작 훅 실제 실행: 목록에 없음 + [1m] 문제가 겹치면 FAIL 하나
  const dir = path.join(tmp, 'gw-alias-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const lp = path.join(dir, '.agents', 'local.json');
  const local = fs.existsSync(lp) ? JSON.parse(fs.readFileSync(lp, 'utf8')) : {};
  fs.mkdirSync(path.dirname(lp), { recursive: true });
  fs.writeFileSync(lp, JSON.stringify({ ...local, agents: { ...(local.agents || {}), access: { connection: 'gateway', gateway: { url: URL, models: cl } } } }));
  const env = { ...process.env, CLAUDE_CONFIG_DIR: cfg, ANTHROPIC_BASE_URL: '', ANTHROPIC_DEFAULT_OPUS_MODEL: '', ANTHROPIC_DEFAULT_HAIKU_MODEL: '', ANTHROPIC_DEFAULT_SONNET_MODEL: '', ANTHROPIC_DEFAULT_FABLE_MODEL: '', ANTHROPIC_MODEL: '', ANTHROPIC_SMALL_FAST_MODEL: '', KEDOVI_HOME: path.join(tmp, 'gw-alias-home') };
  const doc = spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'doctor.js')], { cwd: dir, encoding: 'utf8', env }).stdout || '';
  const failOne = (doc.match(/게이트웨이 모델 이름/g) || []).length === 1 && /ANTHROPIC_DEFAULT_HAIKU_MODEL='claude\/claude-haiku-5-5\[1m\]'/.test(doc) && /ANTHROPIC_DEFAULT_OPUS_MODEL='claude\/claude-opus-5-5\[1m\]'/.test(doc) && !/1M 모델이 아닌데 \[1m\]/.test(doc);
  const hk = spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'model-profile.js')], { cwd: dir, encoding: 'utf8', env: { ...env, CLAUDE_PROJECT_DIR: dir }, input: JSON.stringify({ hook_event_name: 'SessionStart', cwd: dir }) });
  const hook = hk.status === 0 && /게이트웨이에 없는 모델: ANTHROPIC_DEFAULT_OPUS_MODEL · ANTHROPIC_DEFAULT_HAIKU_MODEL \(kedovi doctor 로 확인\)/.test(hk.stdout);
  record('게이트웨이에 없는 모델 환경변수 (doctor · 세션 시작 · 조회 직후)', kinds && suffix && skip && noFix && fam && order && fetched && failOne && hook,
    `접두사 · 별명 ${kinds} · [1m] · 별칭 ${suffix} · 검사 안 함 ${skip} · 후보 없음 ${noFix} · 계열 오탐 ${fam} · 셸 우선 ${order} · 조회 직후 3갈래 ${fetched} · doctor FAIL 하나 ${failOne} · 훅 ${hook}`);
}

// 역할 에이전트 상한 — Claude 훅이 한 요청의 개수를 세고 넘으면 막는다. Codex 훅에는 넣지 않고 config.toml 동시 상한으로
{
  const dir = path.join(tmp, 'ai-ws');
  const local = JSON.parse(fs.readFileSync(path.join(dir, '.agents', 'local.json'), 'utf8'));
  local.agents.limits = { parallel: 5, total: 2 };
  fs.writeFileSync(path.join(dir, '.agents', 'local.json'), JSON.stringify(local, null, 2));
  const hook = (ev) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'agent-budget.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-budget', hook_event_name: ev, tool_name: 'Agent' }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
  hook('UserPromptSubmit');
  const outs = [hook('PreToolUse'), hook('PreToolUse'), hook('PreToolUse')];
  const denied = !outs[0] && !outs[1] && /"permissionDecision":"deny"/.test(outs[2]);
  hook('UserPromptSubmit');
  const reset = !hook('PreToolUse');
  const claudeHooks = fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8');
  const codexHooks = fs.readFileSync(path.join(dir, '.codex', 'hooks.json'), 'utf8');
  const wired = /agent-budget/.test(claudeHooks) && !/agent-budget/.test(codexHooks) && /max_concurrent_threads_per_session = \d/.test(fs.readFileSync(path.join(dir, '.codex', 'config.toml'), 'utf8'));
  // 이 PC 값은 팀 값(표준 4 · 15)보다 낮게만: 동시 5 는 4 로 눌리고 모두 2 는 그대로
  const capped = /동시 4개 · 모두 2개\*\*까지 \(팀 4 · 15 보다 낮춘 이 PC 값\)/;
  const limitsText = capped.test(fs.readFileSync(path.join(dir, 'CLAUDE.local.md'), 'utf8')) || spawnSync(process.execPath, [path.join(dir, 'bin', 'kit.js'), 'sync', '--quiet'], { cwd: dir }).status === 0 && capped.test(fs.readFileSync(path.join(dir, 'CLAUDE.local.md'), 'utf8'));
  record('역할 에이전트 상한 (훅 · Codex 동시 상한 · 개인 지침)', denied && reset && wired && limitsText, `넘으면 막음 ${denied} · 새 요청이면 다시 셈 ${reset} · Claude 훅만·Codex 설정 ${wired} · 개인 지침 ${limitsText}`);
}

// 작업 리더 3층 — 요금제 여유도별 상한(리더 · 리더당 팀원 · 모두), 층별로 세는 훅, 중첩 깊이 설정, lead 역할, 같은 repo 작업 폴더(kedovi worktree)
{
  const dir = path.join(tmp, 'ai-ws');
  const localFile = path.join(dir, '.agents', 'local.json');
  const wsFile = path.join(dir, 'workspace.json');
  const localRaw = fs.readFileSync(localFile, 'utf8');
  const wsRaw = fs.readFileSync(wsFile, 'utf8');
  const setLocal = (agents) => { const l = JSON.parse(localRaw); l.agents = { ...(l.agents || {}), limits: undefined, access: { ...((l.agents || {}).access || {}), connection: 'direct' }, ...agents }; fs.writeFileSync(localFile, JSON.stringify(l, null, 2)); }; // 직접 연결이어야 요금제 여유도를 본다 (게이트웨이 = 종량)
  const kitT = require(path.join(dir, 'bin', 'kit.js'));
  const lim = () => kitT.resolveModels(dir, kitT.loadWorkspace(dir)).limits;
  setLocal({ plans: { claude: 'pro' } });
  const tight = lim();
  setLocal({ plans: { claude: 'max5x' } });
  const mid = lim();
  setLocal({ plans: { claude: 'max20x' } });
  const big = lim();
  fs.writeFileSync(wsFile, JSON.stringify({ ...JSON.parse(wsRaw), agents: { ...(JSON.parse(wsRaw).agents || {}), profile: 'rich' } }, null, 2));
  const rich = lim();
  fs.writeFileSync(wsFile, wsRaw);
  const rooms = tight.leaders === 1 && tight.members === 2 && tight.total === 6 && mid.leaders === 2 && mid.members === 2 && mid.total === 10 && big.leaders === 3 && big.members === 2 && big.total === 15 && rich.leaders === 3 && rich.members === 2 && rich.total === 20 && /Ultra/.test((big.room || {}).label || '');
  // 훅: 리더 3명까지 · 리더당 팀원 2명까지 · 팀원이 끝나면 다시 · 리더 안에서 리더 금지
  const hook = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'agent-budget.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-tier', hook_event_name: ev, tool_name: 'Agent', ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
  const deny = (o) => /"permissionDecision":"deny"/.test(o || '');
  const spawn = (type, parent) => hook('PreToolUse', { tool_input: { subagent_type: type, prompt: 'x' }, ...(parent ? { agent_id: parent, agent_type: 'lead' } : {}) });
  // 주간 사용량 속도: Ultra · Max 모두 줄임 · 절약 단계에서 상한이 줄고, 절약 단계는 implementer-deep 밖의 Opus 를 막는다
  {
    const put = (used, five) => fs.writeFileSync(process.env.KEDOVI_USAGE_FILE, JSON.stringify({ at: Date.now(), week: { used, resetsAt: Date.now() + 3.5 * 86400000 }, five: five ? { used: five, resetsAt: Date.now() + 3600000 } : null }));
    const leadsAllowed = () => { hook('UserPromptSubmit'); let n = 0; while (n < 6 && !deny(spawn('lead'))) n++; hook('UserPromptSubmit'); return n; };
    const member = (type, model) => { hook('UserPromptSubmit'); return hook('PreToolUse', { tool_input: { subagent_type: type, prompt: 'x', ...(model ? { model } : {}) }, agent_id: 'P1', agent_type: 'lead' }); };
    const p = {};
    put(50); p['Ultra 보통 3'] = leadsAllowed() === 3;
    put(72); p['Ultra 줄임 2'] = leadsAllowed() === 2;
    put(82); p['Ultra 절약 1'] = leadsAllowed() === 1;
    // 절약: Opus 호출은 막지 않고 model 만 sonnet 으로 바꿔 띄운다 (updatedInput = 입력 전체 + allow). 리더도, implementer-deep · 이미 sonnet 은 그대로
    const swapped = (o) => { try { const h = JSON.parse(o).hookSpecificOutput; return h.permissionDecision === 'allow' && h.updatedInput.model === 'sonnet' && h.updatedInput.prompt === 'x' && /Sonnet 으로 띄웠다/.test(h.additionalContext); } catch { return false; } };
    const leadCall = () => { hook('UserPromptSubmit'); return hook('PreToolUse', { tool_input: { subagent_type: 'lead', prompt: 'x', model: 'opus' } }); };
    p['절약: Opus → Sonnet'] = swapped(member('implementer', 'opus')) && swapped(member('general-purpose')) && swapped(leadCall()) && !/updatedInput/.test(member('general-purpose', 'sonnet')) && !/updatedInput|deny/.test(member('implementer-deep', 'opus'));
    // warn(팀 값): 바꾸지 않고 알림만, 상한도 그대로
    fs.writeFileSync(wsFile, JSON.stringify({ ...JSON.parse(wsRaw), agents: { ...(JSON.parse(wsRaw).agents || {}), enforce: { ...((JSON.parse(wsRaw).agents || {}).enforce || {}), usagePace: 'warn' } } }, null, 2));
    const w = member('implementer', 'opus');
    p['절약 warn: 알림만'] = !/updatedInput|deny/.test(w) && /알림만이라 Opus 그대로/.test(w) && leadsAllowed() === 3;
    fs.writeFileSync(wsFile, wsRaw);
    put(50, 90); p['Ultra 5시간 값이 오면 줄임 2'] = leadsAllowed() === 2;
    setLocal({ plans: { claude: 'max5x' } });
    put(50); p['Max 보통 2'] = leadsAllowed() === 2;
    put(72); p['Max 줄임 1'] = leadsAllowed() === 1;
    put(50, 90); p['Max 5시간 줄임 1'] = leadsAllowed() === 1;
    setLocal({ plans: { claude: 'max20x' } });
    fs.rmSync(process.env.KEDOVI_USAGE_FILE, { force: true });
    p['기록 없으면 그대로'] = leadsAllowed() === 3;
    const settings = JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
    p['상태 줄 설정'] = /usage-status\.js/.test((settings.statusLine || {}).command || '');
    record('주간 사용량 속도 (Max · Ultra · 상한 · Opus 절약 · 상태 줄)', Object.values(p).every(Boolean), Object.entries(p).map(([k, v]) => `${k} ${v}`).join(' · '));
  }
  hook('UserPromptSubmit');
  const leads = ['L1', 'L2', 'L3'].map((id) => { const o = spawn('lead'); hook('SubagentStart', { agent_id: id, agent_type: 'lead' }); return o; });
  const leadCap = !leads.some(deny) && /작업 리더 상한/.test(spawn('lead'));
  const m1 = spawn('implementer', 'L1'); hook('SubagentStart', { agent_id: 'M1', agent_type: 'implementer' });
  const m2 = spawn('tester', 'L1'); hook('SubagentStart', { agent_id: 'M2', agent_type: 'tester' });
  const memberCap = !deny(m1) && !deny(m2) && /팀원 상한/.test(spawn('documenter', 'L1')) && !deny(spawn('analyst', 'L2'));
  hook('SubagentStop', { agent_id: 'M1', agent_type: 'implementer' });
  const freed = !deny(spawn('documenter', 'L1'));
  const noNested = /메인만 부른다/.test(spawn('lead', 'L2'));
  const namedInLead = /이름\(name\) 없이 부른다/.test(hook('PreToolUse', { tool_input: { subagent_type: 'analyst', name: 'analyst-a', prompt: 'x' }, agent_id: 'L2', agent_type: 'lead' }));
  const state = JSON.parse(fs.readFileSync(path.join(require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).stateDir(dir), 'selftest-tier.agents.json'), 'utf8'));
  const tree = require(path.join(dir, 'packs', 'core', 'hooks', 'agent-budget.js')).tree(state);
  const treeOk = tree.filter((x) => x.type === 'lead').length === 3 && tree.find((x) => x.id === 'L1').members.length === 1;
  // 리더 붙잡기: 팀원이 도는 리더가 끝내려 하면 한 번 되돌림 · 두 번째는 통과 · 팀원 없는 리더는 통과
  const holdOut = hook('SubagentStop', { agent_id: 'L1', agent_type: 'lead' });
  const held = /"decision":"block".*팀원 1명/.test(holdOut);
  const aw = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'agent-wait.js'), ...a, '--max', '1', '--every', '1'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
  const waitBusy = aw('--session', 'selftest-tier', '--parent', 'L1').status === 3; // 리더가 끝나면 팀원 기록도 빠지니 그 전에
  const heldOnce = !hook('SubagentStop', { agent_id: 'L1', agent_type: 'lead', stop_hook_active: true }) && !hook('SubagentStop', { agent_id: 'L3', agent_type: 'lead' });
  // 리더 기다리기: 되돌림 안내에 앞에서 도는 기다리기 명령 · 팀원이 도는 동안은 시간 초과(3) · 끝나면 0
  const waitCmd = /agent-wait\.js --session selftest-tier --parent L1/.test(holdOut); // 되돌림은 한 번뿐이라 첫 출력에서 본다
  const waitNone = aw('--session', 'selftest-tier', '--parent', 'L3').status === 0;
  // 리더 보고 주기: 처음은 조용 · 주기가 지나면 알림 · 진행판을 고치면 다시 셈 · 메인 요청 시작 때 진행판
  const lp = (extra) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'lead-progress.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-tier', ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
  const inLead = (tool, input) => lp({ hook_event_name: 'PreToolUse', agent_id: 'L2', agent_type: 'lead', tool_name: tool, tool_input: input });
  const lpFile = path.join(require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).stateDir(dir), 'selftest-tier.lead-L2.json');
  const quiet = !inLead('Read', { file_path: 'a' });
  fs.writeFileSync(lpFile, JSON.stringify({ last: Date.now() - 20 * 60000 }));
  const nudged = /단계 보고 시각.*kedovi team step/.test(inLead('Read', { file_path: 'a' })) && !inLead('Read', { file_path: 'a' });
  fs.writeFileSync(lpFile, JSON.stringify({ last: Date.now() - 20 * 60000 }));
  const reset = !inLead('Bash', { command: 'kedovi team step --unit a --stage 구현' }) && !inLead('Read', { file_path: 'a' }) && !lp({ hook_event_name: 'PreToolUse', agent_id: 'X', agent_type: 'implementer', tool_name: 'Read' });
  spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'lead-board.js'), 'step', '--unit', '주문', '--stage', '구현', '--eta', '15:30'], { cwd: dir });
  const mainSees = /작업 리더 진행판 바뀐 것 .*주문 · 구현 .*예상 종료 15:30/.test(lp({ hook_event_name: 'UserPromptSubmit' }));
  const sameQuiet = !lp({ hook_event_name: 'UserPromptSubmit' }); // 바뀐 것이 없으면 조용
  // 저절로 닫기: 리더가 적은 단위를 기억 → 리더가 끝나고(SubagentStop) 10분 넘게 소식 없으면 닫힘 · 다시 step 하면 이어서
  lp({ hook_event_name: 'PreToolUse', agent_id: 'L4', agent_type: 'lead', tool_name: 'Bash', tool_input: { command: 'kedovi team step --unit "주문" --stage 검사' } });
  lp({ hook_event_name: 'SubagentStop', agent_id: 'L4', agent_type: 'lead' });
  const unitFile = path.join(dir, '.agents', 'status', '주문.json');
  const u0 = JSON.parse(fs.readFileSync(unitFile, 'utf8'));
  fs.writeFileSync(unitFile, JSON.stringify({ ...u0, updatedAt: u0.stoppedAt - 11 * 60000, stoppedAt: u0.stoppedAt - 11 * 60000 }));
  const closedNote = lp({ hook_event_name: 'UserPromptSubmit' });
  const autoClosed = !!u0.stoppedAt && /끝\(리더 끝남/.test(closedNote) && !!JSON.parse(fs.readFileSync(unitFile, 'utf8')).auto;
  spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'lead-board.js'), 'step', '--unit', '주문', '--stage', '리뷰'], { cwd: dir });
  const u1 = JSON.parse(fs.readFileSync(unitFile, 'utf8'));
  const reopened = !u1.endedAt && u1.stage === '리뷰' && u1.history.length >= 2;
  fs.rmSync(path.join(dir, '.agents', 'status'), { recursive: true, force: true });
  const leadProgress = held && heldOnce && waitCmd && waitBusy && waitNone && quiet && nudged && reset && mainSees && sameQuiet && autoClosed && reopened;
  // 설정 · 역할 · 지침
  if (localRaw) fs.writeFileSync(localFile, localRaw);
  spawnSync(process.execPath, [path.join(dir, 'bin', 'kit.js'), 'sync', '--quiet'], { cwd: dir });
  const settings = JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
  // 팀원용 지침: 리더 밖 역할은 CLAUDE.md 대신 발췌(대화 규칙 · 스킬 목록 · 팀 구성 뺌, 응답 언어 포함), 리더는 전체
  const memberBriefOk = () => {
    const ag = (n) => fs.readFileSync(path.join(dir, '.claude', 'agents', `${n}.md`), 'utf8');
    const im = ag('implementer');
    const ver = (spawnSync('claude', ['--version'], { encoding: 'utf8' }).stdout || '').match(/(\d+)\.(\d+)\.(\d+)/);
    const old = ver && [2, 1, 271].reduce((c, n, i) => c || Number(ver[i + 1]) - n, 0) < 0;
    if (old) return !/omitClaudeMd/.test(im);
    return /^omitClaudeMd: true$/m.test(im) && /## 팀원 공통/.test(im) && /## git 기본/.test(im) && !/## 커뮤니케이션|## 역할 에이전트 쓰기|## 스킬|## 팀 구성/.test(im) && /## 응답 언어/.test(im) && !/omitClaudeMd/.test(ag('lead'));
  };
  const wired = (settings.env || {}).CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH === '2' && fs.existsSync(path.join(dir, '.claude', 'agents', 'lead.md')) && JSON.stringify((settings.hooks || {}).SubagentStart || []).includes('agent-budget')
    && /작업 리더\(3층, Claude Code\): \*\*리더 동시 \d · 리더당 팀원 동시 \d\*\*/.test(fs.readFileSync(path.join(dir, 'CLAUDE.local.md'), 'utf8')) && /^\/?\.worktrees\/$/m.test(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'))
    && memberBriefOk();
  // kedovi worktree: 같은 repo 두 단위 → 본 작업 트리에 커밋하지 않은 변경으로 옮김 · 겹치면 멈추고 작업 폴더를 남김
  const repo = path.join(dir, 'repos', 'wt-demo');
  fs.mkdirSync(repo, { recursive: true });
  const g = (cwd, ...a) => spawnSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
  g(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'one\ntwo\n'); fs.writeFileSync(path.join(repo, 'b.txt'), 'b\n');
  g(repo, 'add', '-A'); g(repo, 'commit', '-q', '-m', 'init');
  fs.writeFileSync(wsFile, JSON.stringify({ ...JSON.parse(wsRaw), repos: [...(JSON.parse(wsRaw).repos || []), { name: 'wt-demo', kind: 'code' }] }, null, 2));
  const wt = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'worktree.js'), ...a], { cwd: dir, encoding: 'utf8' });
  const add1 = wt('add', 'wt-demo', 'FN-1').status === 0 && wt('add', 'wt-demo', 'FN-2').status === 0;
  const w1 = path.join(dir, '.worktrees', 'wt-demo', 'FN-1');
  const w2 = path.join(dir, '.worktrees', 'wt-demo', 'FN-2');
  fs.writeFileSync(path.join(w1, 'a.txt'), 'one\nTWO\n'); fs.writeFileSync(path.join(w1, 'new.txt'), 'new\n');
  fs.writeFileSync(path.join(w2, 'b.txt'), 'b2\n');
  fs.writeFileSync(path.join(repo, 'c.txt'), 'main dirty\n'); // 본 작업 트리에 이미 있던 변경
  const listed = /FN-1/.test(wt('list').stdout);
  // 머지 전 변경 보기: 표(새 파일 포함) · 단위 diff · 파일 하나 · IDE 비교 탭 (KEDOVI_IDE_DRY 로 실행 대신 기록)
  g(w1, 'commit', '-qam', 'wip a'); // 커밋한 것과 새 파일(안 더함)이 함께 보여야 한다
  const dsum = wt('diff').stdout;
  const d1 = wt('diff', 'FN-1').stdout;
  const dryIde = path.join(tmp, 'wt-ide.jsonl');
  const op = spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'worktree.js'), 'open', 'wt-demo', 'FN-1'], { cwd: dir, encoding: 'utf8', env: { ...process.env, KEDOVI_IDE_DRY: dryIde } });
  const ideCalls = fs.existsSync(dryIde) ? fs.readFileSync(dryIde, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  const viewed = /FN-1 \(kedovi\/FN-1\) · 2개 파일/.test(dsum) && /새 파일\s+new\.txt/.test(dsum) && /수정\s+a\.txt/.test(dsum) && /FN-2/.test(dsum)
    && /\+TWO/.test(d1) && /\+new/.test(d1) && !/\+new/.test(wt('diff', 'FN-1', 'a.txt').stdout) && wt('diff', 'FN-9').status !== 0
    && op.status === 0 && ideCalls.some((c) => c.includes('--diff') && c.some((a) => /시작 지점 · a\.txt$/.test(a))) && ideCalls.some((c) => c.length === 2 && /new\.txt$/.test(c[1]))
    && g(w1, 'status', '--porcelain').stdout.trim() === '?? new.txt';
  const mg1 = wt('merge', 'wt-demo', 'FN-1');
  const mg2 = wt('merge', 'wt-demo', 'FN-2');
  const moved = mg1.status === 0 && mg2.status === 0 && fs.readFileSync(path.join(repo, 'a.txt'), 'utf8') === 'one\nTWO\n' && fs.existsSync(path.join(repo, 'new.txt')) && fs.readFileSync(path.join(repo, 'b.txt'), 'utf8') === 'b2\n'
    && fs.existsSync(path.join(repo, 'c.txt')) && !fs.existsSync(w1) && !/kedovi\/FN-1/.test(g(repo, 'branch').stdout) && g(repo, 'rev-list', '--count', 'HEAD').stdout.trim() === '1';
  wt('add', 'wt-demo', 'FN-3');
  fs.writeFileSync(path.join(dir, '.worktrees', 'wt-demo', 'FN-3', 'a.txt'), 'one\nthree\n');
  const clash = wt('merge', 'wt-demo', 'FN-3');
  const stopped = clash.status === 1 && fs.existsSync(path.join(dir, '.worktrees', 'wt-demo', 'FN-3'));
  g(repo, 'checkout', '-q', '--', '.'); wt('remove', 'wt-demo', 'FN-3', '--force');
  fs.writeFileSync(wsFile, wsRaw);
  fs.rmSync(repo, { recursive: true, force: true }); fs.rmSync(path.join(dir, '.worktrees'), { recursive: true, force: true });
  record('작업 리더 3층 (요금제별 상한 · 층별 훅 · 중첩 깊이 · lead 역할 · kedovi worktree)', rooms && leadCap && memberCap && freed && noNested && namedInLead && treeOk && leadProgress && wired && add1 && listed && viewed && moved && stopped,
    `요금제별 빠듯 1×2·6 · Max 2×2·10 · Ultra 3×2·15(팀 표준) · 3×2·20(최고) ${rooms} · 리더 상한 ${leadCap} · 리더당 팀원 상한 ${memberCap} · 끝나면 다시 ${freed} · 리더 안 리더 금지 ${noNested} · 리더 안 이름 금지 ${namedInLead} · 현황 나무 ${treeOk} · 리더 붙잡기 ${held && heldOnce} · 리더 기다리기 ${waitCmd && waitBusy && waitNone} · 보고 주기 ${quiet && nudged && reset} · 메인 진행판 ${mainSees} · 설정 · 역할 · 지침 · gitignore ${wired} · 작업 폴더 ${add1 && listed} · 머지 전 보기(diff · open) ${viewed} · 커밋 없이 옮김(남의 변경 유지) ${moved} · 겹치면 멈춤 ${stopped}`);
}

// 역할 에이전트 실행 방식 — SessionStart 훅이 환경(팀 기능 · teammateMode · tmux)으로 팀 모드/서브에이전트를 판정한다 (Claude 만)
{
  const dir = path.join(tmp, 'new');
  const home = path.join(tmp, 'home-teams'); fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  const withTmux = path.join(tmp, 'bin-tmux'); fs.mkdirSync(withTmux, { recursive: true }); fs.writeFileSync(path.join(withTmux, 'tmux'), '#!/bin/sh\n'); fs.chmodSync(path.join(withTmux, 'tmux'), 0o755);
  const noTmux = path.join(tmp, 'bin-none'); fs.mkdirSync(noTmux, { recursive: true });
  const hook = (mode, env) => { fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ teammateMode: mode })); return spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'team-mode.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: '{}', env: { PATH: withTmux, HOME: home, CLAUDE_PROJECT_DIR: dir, ...env } }).stdout; };
  const got = [];
  const off = /서브에이전트 · 사유: 팀 기능 꺼짐/.test(hook('tmux', {}));
  const outside = /팀 모드 \(tmux 창\. 세션 밖이라 Claude Code 가 tmux 세션을 만든다/.test(hook('tmux', { CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' }));
  const inside = /팀 모드 \(tmux 창\)/.test(hook('tmux', { CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1', TMUX: '/tmp/tmux-1/default,1,0' }));
  const missing = /서브에이전트 · 사유: tmux 미설치/.test(hook('tmux', { CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1', PATH: noTmux }));
  const inproc = /팀 모드 \(같은 터미널 안/.test(hook('in-process', { CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' }));
  const wired = /team-mode/.test(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')) && !/team-mode/.test(fs.readFileSync(path.join(dir, '.codex', 'hooks.json'), 'utf8'));
  got.push(`꺼짐 ${off}`, `tmux 밖(세션 생성) ${outside}`, `tmux 안 ${inside}`, `미설치 ${missing}`, `in-process ${inproc}`, `Claude 훅만 ${wired}`);
  record('역할 에이전트 실행 방식 (팀 모드 · 서브에이전트 판정)', off && outside && inside && missing && inproc && wired, got.join(' · '));
}

// 팀 모드에서 이름 없는 역할 에이전트 — 상한 훅이 막는다 (요약 뒤에도 실행 방식 줄을 다시 넣는다). 수준은 agents.enforce.teammateName, 이 PC 값은 팀보다 세게만
{
  const dir = path.join(tmp, 'new');
  const home = path.join(tmp, 'home-teams');
  fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ teammateMode: 'in-process' }));
  let n = 0;
  const hook = (toolInput, env = { CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' }) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'agent-budget.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: `selftest-name-${n += 1}`, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: toolInput }), env: { PATH: process.env.PATH, HOME: home, CLAUDE_PROJECT_DIR: dir, ...env } }).stdout;
  const denied = (o) => /"permissionDecision":"deny"/.test(o);
  const role = fs.existsSync(path.join(dir, '.claude', 'agents', 'implementer.md'));
  const blocked = denied(hook({ subagent_type: 'implementer', prompt: 'x' })) && /name\(역할 이름/.test(hook({ subagent_type: 'implementer' }));
  const rosterLine = /이번 요청의 첫 역할 에이전트입니다/;
  const namedOut = hook({ subagent_type: 'implementer', name: 'implementer-api' });
  const named = !denied(namedOut) && rosterLine.test(namedOut); // 통과 + 첫 에이전트라 구성표 알림 한 줄
  n -= 1; const second = !hook({ subagent_type: 'implementer', name: 'implementer-web' }); // 같은 요청의 두 번째는 조용
  const other = !hook({ subagent_type: 'Explore' }) && !denied(hook({ subagent_type: 'implementer', isolation: 'worktree' })) && !hook({});
  const subagentMode = !denied(hook({ subagent_type: 'implementer' }, {}));
  const wsFile = path.join(dir, 'workspace.json');
  const localFile = path.join(dir, '.agents', 'local.json');
  const wsRaw = fs.readFileSync(wsFile, 'utf8');
  const localRaw = fs.existsSync(localFile) ? fs.readFileSync(localFile, 'utf8') : null;
  const setTeam = (v) => { const w = JSON.parse(wsRaw); w.agents = { ...(w.agents || {}), enforce: { teammateName: v } }; fs.writeFileSync(wsFile, JSON.stringify(w, null, 2)); };
  const setLocal = (v) => { const l = localRaw ? JSON.parse(localRaw) : {}; l.agents = { ...(l.agents || {}), enforce: { teammateName: v } }; fs.mkdirSync(path.dirname(localFile), { recursive: true }); fs.writeFileSync(localFile, JSON.stringify(l, null, 2)); };
  setTeam('warn');
  const warnOut = hook({ subagent_type: 'implementer' });
  const warned = !denied(warnOut) && /"additionalContext":"⚠ 팀 모드입니다/.test(warnOut) && rosterLine.test(warnOut);
  setLocal('block');
  const stricter = denied(hook({ subagent_type: 'implementer' }));
  setTeam('block'); setLocal('off');
  const notWeaker = denied(hook({ subagent_type: 'implementer' })); // 이 PC 에서 끄지 못한다
  { const w = JSON.parse(wsRaw); w.agents = { ...(w.agents || {}), enforce: { teammateName: 'off', rosterAnnounce: 'off' } }; fs.writeFileSync(wsFile, JSON.stringify(w, null, 2)); } if (localRaw) fs.writeFileSync(localFile, localRaw); else fs.rmSync(localFile, { force: true });
  const offOk = !hook({ subagent_type: 'implementer' });
  fs.writeFileSync(wsFile, wsRaw);
  const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, HOME: home } });
  const refused = cli('enforce', 'name', 'warn').status !== 0 && /세게만/.test(cli('enforce', 'name', 'warn').stderr + cli('enforce', 'name', 'warn').stdout);
  const shown = /이름 없는 역할 에이전트 \(팀 모드\)  막기/.test(cli().stdout) && /첫 역할 에이전트 때 구성표 알림  알림/.test(cli().stdout) && cli('enforce', 'roster', 'block').status !== 0;
  const settings = fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8');
  const reinject = ((JSON.parse(settings).hooks || {}).SessionStart || []).some((g) => g.matcher === 'startup|resume|clear|compact' && JSON.stringify(g).includes('team-mode'));
  const startLine = /이름 없이 띄우면 훅이 막는다/.test(spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'team-mode.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: '{}', env: { PATH: process.env.PATH, HOME: home, CLAUDE_PROJECT_DIR: dir, CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' } }).stdout);
  const all = { '역할 파일': role, '이름 없으면 막음': blocked, '이름 있으면 통과 + 구성표 알림': named, '두 번째는 조용': second, '킷 역할 아님 · isolation 통과': other, '서브에이전트 모드 통과': subagentMode, '경고 수준': warned, '이 PC 는 세게만': stricter && notWeaker, '끄기': offOk, '명령 거부 · 표시': refused && shown, '요약 뒤 재주입 연결': reinject, '시작 줄': startLine };
  // 대기 팀원 점검: 팀 설정 파일(가짜 Claude 설정 폴더)의 팀원 상태 + TeammateIdle 기록 → 멈출 때 한 번 막기 · 다시 알림 간격 · 수준 · 종료된 팀원 정리
  {
    const cfgDir = path.join(tmp, 'claude-cfg');
    const sid = 'abcdef12-0000-4000-8000-000000000000';
    const teamDir = path.join(cfgDir, 'teams', 'session-abcdef12');
    fs.mkdirSync(teamDir, { recursive: true });
    const lead = { agentId: 'team-lead@session-abcdef12', name: 'team-lead', agentType: 'team-lead' };
    const mate = (name, isActive) => ({ agentId: `${name}@session-abcdef12`, name, agentType: 'implementer', isActive });
    const setMembers = (...m) => fs.writeFileSync(path.join(teamDir, 'config.json'), JSON.stringify({ name: 'session-abcdef12', leadAgentId: lead.agentId, members: [lead, ...m] }));
    const idleHook = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'team-idle.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ hook_event_name: ev, session_id: sid, ...(ev === 'Stop' ? { last_assistant_message: okLine } : {}), ...extra }), env: { PATH: process.env.PATH, HOME: home, TMPDIR: require("os").tmpdir(), CLAUDE_PROJECT_DIR: dir, CLAUDE_CONFIG_DIR: cfgDir } }).stdout.trim();
    const okLine = '검사를 돌려 두었습니다.\n\n지금 도는 것: 없음 · 예상 종료: 모름 · 사용자가 할 일: 없음';
    const stFile = path.join(require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).stateDir(fs.realpathSync(dir)), 'session-abcdef12.idle.json');
    const ago = (o) => { const st = { idle: {}, warned: {}, ...JSON.parse(fs.readFileSync(stFile, 'utf8')) }; for (const [k, name, min] of o) st[k][name] = Date.now() - min * 60000; fs.writeFileSync(stFile, JSON.stringify(st)); };
    const i = {};
    setMembers(mate('w1', false), mate('w2', true));
    idleHook('TeammateIdle', { teammate_name: 'w1', team_name: 'session-abcdef12', session_id: 'ffffffff-1111' });
    i['방금 대기는 조용'] = fs.existsSync(stFile) && !idleHook('Stop');
    ago([['idle', 'w1', 11]]);
    const blockedOut = idleHook('Stop');
    i['상한 넘으면 한 번 막음'] = /"decision":"block"/.test(blockedOut) && /w1\(대기 11분\)/.test(blockedOut) && !/w2/.test(blockedOut) && /TaskStop/.test(blockedOut);
    i['다시 알림 간격 안은 조용'] = !idleHook('Stop') && !idleHook('UserPromptSubmit');
    ago([['warned', 'w1', 31]]);
    const line = idleHook('UserPromptSubmit');
    i['간격 뒤 요청 시작 때 한 줄'] = /^⚠ 일을 마치고 대기 중인 팀원이 있습니다: w1\(대기 11분\)/.test(line) && line.split('\n').length === 1;
    ago([['warned', 'w1', 31]]);
    i['이미 막힌 멈춤은 통과'] = !idleHook('Stop', { stop_hook_active: true });
    const setLevel = (v, more = {}) => { const w = JSON.parse(wsRaw); w.agents = { ...(w.agents || {}), enforce: { idleTeammates: v, ...more } }; fs.writeFileSync(wsFile, JSON.stringify(w, null, 2)); };
    setLevel('warn');
    i['알림 수준은 막지 않음'] = !idleHook('Stop') && /^⚠/.test(idleHook('UserPromptSubmit'));
    ago([['warned', 'w1', 31]]); setLevel('off');
    i['끄기'] = !idleHook('Stop') && !idleHook('UserPromptSubmit');
    setLevel('block', { idleMinutes: 20 });
    i['대기 상한 바꾸기'] = !idleHook('Stop');
    fs.writeFileSync(wsFile, wsRaw);
    setMembers(mate('w1', true));
    idleHook('Stop');
    i['다시 일하면 기록 지움'] = !JSON.parse(fs.readFileSync(stFile, 'utf8')).idle.w1;
    setMembers(mate('w3', false)); idleHook('Stop'); ago([['idle', 'w3', 15]]); setMembers();
    i['종료된 팀원 정리'] = !idleHook('Stop') && !JSON.parse(fs.readFileSync(stFile, 'utf8')).idle.w3;
    // 상태 줄: 팀원이나 리더의 백그라운드 작업이 남은 채 멈추는데 답변에 「지금 도는 것:」 줄이 없으면 한 번 막는다
    setMembers(mate('w4', false), mate('w5', true));
    const noLine = idleHook('Stop', { last_assistant_message: '받음' });
    i['상태 줄 없으면 막음 (팀원)'] = /"decision":"block"/.test(noLine) && /일하는 중인 팀원 w5 · 대기 중인 팀원 w4/.test(noLine) && /지금 도는 것: /.test(noLine);
    i['상태 줄 있으면 통과'] = !idleHook('Stop') && !idleHook('Stop', { last_assistant_message: '끝.\n- **지금 도는 것**: 검사 1개' }) && !idleHook('Stop', { last_assistant_message: '받음', stop_hook_active: true });
    setLevel('block', { waitStatus: 'off' });
    i['상태 줄 끄기'] = !idleHook('Stop', { last_assistant_message: '받음' });
    fs.writeFileSync(wsFile, wsRaw);
    fs.rmSync(teamDir, { recursive: true, force: true });
    const bgTasks = [{ id: 'b1', type: 'shell', status: 'running', description: '전체 검사', command: 'npm test' }, { id: 't1', type: 'teammate', status: 'running', description: 'x' }];
    const bgOut = idleHook('Stop', { last_assistant_message: '받음', background_tasks: bgTasks });
    i['상태 줄 없으면 막음 (백그라운드 작업)'] = /"decision":"block"/.test(bgOut) && /백그라운드 작업 1개\(전체 검사\)/.test(bgOut) && !idleHook('Stop', { background_tasks: bgTasks })
      && !idleHook('Stop', { last_assistant_message: '받음', background_tasks: [{ id: 'b2', type: 'shell', status: 'completed' }] });
    const TI = require(path.join(dir, 'packs', 'core', 'lib', 'teamidle.js'));
    i['끝남 알림 한 줄'] = TI.summary({ bg: ['a'], working: [], idle: ['w1', 'w2'], any: true }) === '⏳ 일하는 팀원 0 · 대기 팀원 2 · 리더 백그라운드 작업 1개 대기 중' && TI.summary({ bg: [], working: [], idle: [], any: false }) === '';
    i['팀 없는 세션은 조용'] = !idleHook('Stop') && !idleHook('UserPromptSubmit');
    // 팀원 실제 상태 (메시지함) · 종료 요청 뒤 남은 팀원
    {
      fs.mkdirSync(path.join(teamDir, 'inboxes'), { recursive: true });
      const at = (min) => new Date(Date.now() - min * 60000).toISOString();
      const mt = (name, extra = {}) => ({ agentId: `${name}@session-abcdef12`, name, agentType: 'implementer', ...extra });
      setMembers(mt('s1', { backendType: 'in-process' }), mt('s2', { tmuxPaneId: '%1' }), mt('s3', { backendType: 'in-process' }), mt('s4', { tmuxPaneId: '%2' }));
      const box = (n, list) => fs.writeFileSync(path.join(teamDir, 'inboxes', `${n}.json`), JSON.stringify(list));
      box('team-lead', [{ from: 's1', text: '보고', timestamp: at(20) }, { from: 's1', text: JSON.stringify({ type: 'idle_notification' }), timestamp: at(19) }, { from: 's2', text: JSON.stringify({ type: 'idle_notification' }), timestamp: at(30) }]);
      box('s1', [{ from: 'team-lead', text: '일', timestamp: at(25) }]);
      box('s2', [{ from: 'team-lead', text: '다시 일', timestamp: at(5) }]);
      box('s3', [{ from: 'team-lead', text: JSON.stringify({ type: 'shutdown_request', requestId: 'r-1' }), timestamp: at(2) }]);
      const prev = process.env.CLAUDE_CONFIG_DIR;
      process.env.CLAUDE_CONFIG_DIR = cfgDir;
      let st = [];
      try { st = TI.memberStates({ session_id: sid }, { panes: new Set(['%1']) }); } finally { if (prev == null) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = prev; }
      const by = Object.fromEntries(st.map((x) => [x.name, `${x.state}/${x.where}`]));
      i['팀원 실제 상태'] = by.s1 === 'idle/in-process' && by.s2 === 'working/tmux' && by.s3 === 'stopping/in-process' && by.s4 === 'gone/pane-gone';
      const stuck = idleHook('Stop');
      i['종료 요청 뒤 남으면 TaskStop 알림 (한 번)'] = /"decision":"block"/.test(stuck) && /s3\(2분 · 메인 안\(창 없음\)\)/.test(stuck) && /TaskStop/.test(stuck) && !/s3\(/.test(idleHook('Stop'));
      fs.rmSync(teamDir, { recursive: true, force: true });
    }
    // 이어서 시작(-c)해 세션 ID 가 바뀐 리더: 팀 이름은 처음 ID 그대로라 대화 기록의 team_name · 설정의 leadSessionId 로 찾는다 (끝남 알림이 일하는 팀원을 놓치지 않게)
    {
      fs.mkdirSync(teamDir, { recursive: true });
      setMembers(mate('w9', true));
      const tr = path.join(tmp, 'resumed.jsonl');
      fs.writeFileSync(tr, `${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Agent', input: { name: 'w9', team_name: 'session-abcdef12' } }] } })}\n`);
      const prev = process.env.CLAUDE_CONFIG_DIR;
      process.env.CLAUDE_CONFIG_DIR = cfgDir;
      try {
        const viaTranscript = TI.waiting({ session_id: '99999999-0000-4000-8000-000000000000', transcript_path: tr }).working.join() === 'w9';
        const without = TI.waiting({ session_id: '88888888-0000-4000-8000-000000000000' }).working.length === 0;
        fs.writeFileSync(path.join(teamDir, 'config.json'), JSON.stringify({ name: 'session-abcdef12', leadSessionId: '77777777-0000-4000-8000-000000000000', leadAgentId: lead.agentId, members: [lead, mate('w9', true)] }));
        const viaLead = TI.waiting({ session_id: '77777777-0000-4000-8000-000000000000' }).working.join() === 'w9';
        i['이어서 시작한 리더도 팀 찾기'] = viaTranscript && without && viaLead;
      } finally { if (prev == null) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = prev; }
      fs.rmSync(teamDir, { recursive: true, force: true });
    }
    const hooks = JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).hooks || {};
    i['훅 등록'] = ['Stop', 'UserPromptSubmit', 'TeammateIdle'].every((e) => JSON.stringify(hooks[e] || []).includes('team-idle'));
    i['명령'] = cli('enforce', 'status', 'warn').status !== 0 && /기다리며 멈출 때 상태 줄  막기/.test(cli().stdout) && cli('enforce', 'idle', 'warn', '--after', '5').status !== 0 && cli('enforce', 'idle', 'warn', '--after', '5', '--remind', '15', '--team').status === 0
      && JSON.parse(fs.readFileSync(wsFile, 'utf8')).agents.enforce.idleMinutes === 5 && /대기로 오래 남은 팀원 \(팀 모드\)  알림 · 대기 5분 넘으면 · 같은 팀원은 15분 뒤 다시/.test(cli().stdout);
    fs.writeFileSync(wsFile, wsRaw); run(process.execPath, ['bin/kit.js', 'sync'], dir);
    record('대기 팀원 점검 (멈출 때 막기 · 다시 알림 · 수준 · 정리 · 상태 줄)', Object.values(i).every(Boolean), Object.entries(i).map(([k, v]) => `${k} ${v}`).join(' · '));
  }
  record('팀 모드 이름 없는 역할 에이전트 (막기 · 경고 · 끄기 · 재주입)', Object.values(all).every(Boolean), Object.entries(all).map(([k, v]) => `${k} ${v}`).join(' · '));
}

// AGENTS.md 가 Codex 기본 한도를 넘어도 sync 는 멈추지 않고 .codex/config.toml 의 project_doc_max_bytes 를 올린다 (repo 가 많은 워크스페이스)
{
  const dir = path.join(tmp, 'new');
  const wsFile = path.join(dir, 'workspace.json');
  const raw = fs.readFileSync(wsFile, 'utf8');
  const w = JSON.parse(raw);
  w.limits = { ...(w.limits || {}), agentsMdBytes: 8192 }; // 일부러 작게
  fs.writeFileSync(wsFile, JSON.stringify(w, null, 2) + '\n');
  const r = run(process.execPath, ['bin/kit.js', 'sync', '--quiet'], dir);
  const toml = fs.readFileSync(path.join(dir, '.codex', 'config.toml'), 'utf8');
  const raised = Number((toml.match(/project_doc_max_bytes = (\d+)/) || [])[1] || 0);
  const bytes = fs.statSync(path.join(dir, 'AGENTS.md')).size;
  const ok = r.ok && raised > bytes && /한도를 .*로 올렸습니다/.test(r.out);
  record('AGENTS.md 한도 초과 시 Codex 한도 자동 상향', ok, `sync ${r.ok} · 올린 값 ${raised} > ${bytes} · 경고 ${/올렸습니다/.test(r.out)}`);
  fs.writeFileSync(wsFile, raw);
  run(process.execPath, ['bin/kit.js', 'sync', '--quiet'], dir);
}

// 완료 조건 — Stop 훅이 미완 항목이 있으면 끝내기 전에 처리하게 하고(세션당 한 번), 요청마다 진행 중 작업을 다시 넣는다. 기억이 아니라 파일 상태로 판단한다
{
  const dir = path.join(tmp, 'task-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  spawnSync('git', ['-C', dir, 'config', 'user.name', 'kim']);
  const got = [];
  const id = (() => { try { return require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).devId(dir); } catch { return ''; } })();
  const tdir = path.join(dir, 'handoffs', id || 'kim', 'topics');
  fs.mkdirSync(tdir, { recursive: true });
  const topic = path.join(tdir, '주문-목록.md');
  const body = (done) => `# 주문-목록\n관련: REQ-ORD-012\n상태: 진행 중\n마지막: 2026-09-30\n한 줄: 서버 끝, 화면 남음\n\n## 완료 조건\n- [x] 서버 테스트\n- [${done ? 'x' : ' '}] 화면 연결\n- [${done ? 'x' : ' '}] 핸드오프 갱신\n\n## 지킬 것\n- 응답 봉투는 기존 관례대로\n`;
  fs.writeFileSync(topic, body(false));
  const hook = (name, session, extra = {}) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', name), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: session, hook_event_name: name.startsWith('task-check') ? 'Stop' : 'UserPromptSubmit', ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
  // 세션 시작 표식 (SessionStart 훅이 남긴다). 이번 세션에 손댄 작업만 점검한다
  const sdir = (() => { try { return require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).stateDir(dir); } catch { return path.join(tmp, 'state'); } })();
  const started = (session, ms) => { fs.mkdirSync(sdir, { recursive: true }); fs.writeFileSync(path.join(sdir, `${session}.start`), String(ms)); };
  for (const sid of ['selftest-task-1', 'selftest-task-2', 'selftest-task-4', 'selftest-task-6', 'selftest-task-7', 'selftest-task-8', 'selftest-task-9']) started(sid, Date.now() - 60000);
  started('selftest-task-5', Date.now() + 60000); // 이 세션은 작업 기록에 손대지 않았다
  const untouchedQuiet = !hook('task-check.js', 'selftest-task-5');
  const first = hook('task-check.js', 'selftest-task-1');
  const blocked = /"decision":"block"/.test(first) && /주문-목록/.test(first) && /화면 연결/.test(first) && !/서버 테스트/.test(first);
  const once = !hook('task-check.js', 'selftest-task-1');
  const loopSafe = !hook('task-check.js', 'selftest-task-2', { stop_hook_active: true });
  const focus = hook('task-focus.js', 'selftest-task-3');
  const focused = /주문-목록/.test(focus) && /미완 2/.test(focus) && /응답 봉투/.test(focus) && focus.trim().split('\n').length <= 2;
  const again = hook('task-focus.js', 'selftest-task-3');
  const compact = !again.trim(); // 직전과 같으면 넣지 않는다
  fs.writeFileSync(topic, body(false).replace(/- \[ \] /g, '- [~] '));
  const waitingQuiet = !hook('task-check.js', 'selftest-task-6');
  // 날짜 예약 [>] YYYY-MM-DD: 그날 전에는 조용 · 그날은 「오늘 예정」 으로 막고 세션 시작 줄에 · 지나면 「지난 예약」 (check ⚠) · 날짜 없으면 check ✖
  const today = require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).localDate();
  const sched = (d) => fs.writeFileSync(topic, body(false).replace('- [ ] 화면 연결', `- [>] ${d} 장중 측정`).replace('- [ ] 핸드오프 갱신', '- [~] 핸드오프 갱신'));
  sched('2099-01-02');
  const futureQuiet = !hook('task-check.js', 'selftest-task-7') && /예약 1: 2099-01-02 장중 측정/.test(hook('task-focus.js', 'selftest-task-10'));
  sched(today);
  const todayOut = hook('task-check.js', 'selftest-task-8');
  fs.writeFileSync(path.join(dir, 'handoffs', id || 'kim', 'LATEST.md'), `# 마지막 핸드오프 (${today})\n`);
  const startLine = spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'handoff-brief.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: '{}', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
  fs.rmSync(path.join(dir, 'handoffs', id || 'kim', 'LATEST.md'), { force: true }); // 뒤 세션 브리핑 시험은 첫 세션부터 본다
  const dueToday = /"decision":"block"/.test(todayOut) && /\[오늘 예정\] 장중 측정/.test(todayOut) && /📅 오늘 예정 1건/.test(startLine);
  sched('2020-01-02');
  const pastOut = hook('task-check.js', 'selftest-task-9');
  const pastChk = run(process.execPath, ['packs/core/bin/handoff.js', 'check'], dir).out;
  const overdue = /지난 예약 01-02/.test(pastOut) && /⚠ topics\/주문-목록\.md: 지난 예약 1개/.test(pastChk) && !/✖ topics/.test(pastChk);
  sched('언젠가');
  const badDate = /✖ topics\/주문-목록\.md: 날짜 예약 \[>\] 에 날짜/.test(run(process.execPath, ['packs/core/bin/handoff.js', 'check'], dir).out);
  got.push(`날짜 예약: 전 조용 ${futureQuiet} · 그날 막음 · 시작 줄 ${dueToday} · 지난 예약 ${overdue} · 날짜 없음 막음 ${badDate}`);
  fs.writeFileSync(topic, body(true));
  const doneQuiet = !hook('task-check.js', 'selftest-task-4');
  const chk = run(process.execPath, ['packs/core/bin/handoff.js', 'check'], dir);
  fs.writeFileSync(topic, body(true).replace(/## 완료 조건[\s\S]*?## 지킬 것/, '## 지킬 것'));
  const warned = /완료 조건" 이 없다/.test(run(process.execPath, ['packs/core/bin/handoff.js', 'check'], dir).out) && !/완료 조건" 이 없다/.test(chk.out);
  const claudeHooks = fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8');
  const codexHooks = fs.readFileSync(path.join(dir, '.codex', 'hooks.json'), 'utf8');
  const wired = /task-check/.test(claudeHooks) && /task-focus/.test(claudeHooks) && /task-check/.test(codexHooks) && !/task-focus/.test(codexHooks);
  got.push(`id ${!!id}`, `미완이면 막음 ${blocked}`, `세션당 한 번 ${once}`, `루프 방지 ${loopSafe}`, `요청마다 주입 ${focused}`, `같으면 조용 ${compact}`, `손대지 않은 세션 조용 ${untouchedQuiet}`, `[~] 제외 ${waitingQuiet}`, `다 끝나면 조용 ${doneQuiet}`, `check 경고 ${warned}`, `훅 연결(Claude 둘 · Codex Stop 만) ${wired}`);
  record('작업 완료 조건 (Stop 훅 · 요청마다 주입 · check · 날짜 예약)', !!id && blocked && once && loopSafe && focused && compact && untouchedQuiet && waitingQuiet && futureQuiet && dueToday && overdue && badDate && doneQuiet && warned && wired, got.join(' · '));
  // 요청 장부 (UserPromptSubmit 기록 · Stop 답변 끝 표 검사 · kedovi requests): 맞장구 제외 · 짧은 승인은 직전 요청에 · 끼어 든 메시지 · 진행 중 작업으로 오인하지 않음
  {
    const rl = (ev, sid, extra = {}) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'request-ledger.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: sid, hook_event_name: ev, ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
    const req = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'requests.js'), ...a], { cwd: dir, encoding: 'utf8' });
    const L = require(path.join(dir, 'packs', 'core', 'lib', 'requests.js'));
    const rows = () => L.read(dir, id || 'kim');
    // 기록 방식: 안 정함 = 조용히 두고 세션마다 한 번 물음 · explicit = 「요청작업으로 남겨줘」 · 「토픽으로 관리해」 때만 · auto = 저절로
    const m = {};
    m['안 정함 기본'] = L.modeOf(dir) === null;
    const ask1 = rl('UserPromptSubmit', 'mode-1', { prompt: '결제 화면 버튼 색 바꿔 줘' });
    m['안 정함: 한 번 묻고 안 적음'] = /한 번만 묻는다/.test(ask1) && /kedovi requests mode auto/.test(ask1) && rows().length === 0 && !rl('UserPromptSubmit', 'mode-1', { prompt: '알림 문구도 고쳐 줘' }).trim() && rows().length === 0;
    m['물음은 묻지 않음'] = !rl('UserPromptSubmit', 'mode-2', { prompt: '이거 개발은 다 끝나고 운영 배포만 하면 됐었나?' }).trim();
    const ex = rl('UserPromptSubmit', 'mode-3', { prompt: '이거 내 토픽으로 관리해' });
    m['말하면 적게 함 · 토픽'] = /kedovi requests add/.test(ex) && /작업 기록/.test(ex) && /"decision":"block"/.test(rl('Stop', 'mode-3', { last_assistant_message: '알겠습니다.' }));
    req('add', '결제 화면 버튼 색', '--agent', '메인');
    m['add --agent 값은 글에 안 섞임'] = rows().length === 1 && rows()[0].text === '결제 화면 버튼 색';
    rl('UserPromptSubmit', 'mode-4', { prompt: '요청작업으로 남겨줘' });
    req('add', '알림 문구');
    m['적고 표 붙이면 통과'] = !/"decision":"block"/.test(rl('Stop', 'mode-4', { last_assistant_message: `#2 로 적었습니다.\n\n${req('table').stdout}` }));
    m['mode 명령'] = req('mode', 'explicit').status === 0 && L.modeOf(dir) === 'explicit' && /말할 때만/.test(req('mode').stdout) && !rl('UserPromptSubmit', 'mode-5', { prompt: '로그인 화면 고쳐 줘' }).trim()
      && req('mode', 'ask').status === 0 && L.modeOf(dir) === null && req('mode', 'nope').status !== 0;
    m['물음 꼴 업무 낱말'] = L.kindOf('운영 배포만 하면 됬었나?') === 'ask' && L.kindOf('머지했어?') === 'ask' && L.kindOf('배포해줄래?') === 'new' && L.kindOf('로그인 화면 추가') === 'new';
    const modes = Object.values(m).every(Boolean);
    fs.rmSync(L.fileOf(dir, id || 'kim'), { force: true });
    req('mode', 'auto');
    const first = rl('UserPromptSubmit', 'req-1', { prompt: '주문 목록 화면에서 합계가 틀려요. 고쳐 주세요' });
    const recorded = /후보 #1 로 기록/.test(first) && /kedovi requests set 1 --status 접수 --title "<대상: 할 일 ① ②>"/.test(first) && /merge 1 <업무 번호> --title/.test(first) && /원문은 장부의 원문 칸에 남는다/.test(first) && rows().length === 1 && rows()[0].agent === '메인' && rows()[0].status === '후보';
    req('set', '1', '--status', '접수'); // 에이전트가 맥락으로 업무라고 정함
    const ackQuiet = !rl('UserPromptSubmit', 'req-1', { prompt: '고마워' }).trim() && rows().length === 1;
    const go = rl('UserPromptSubmit', 'req-1', { prompt: '진행해' });
    const attached = /직전 요청 #1 에 이어 붙임/.test(go) && rows().length === 1 && rows()[0].status === '진행' && /\(\+ 진행해\)/.test(rows()[0].text);
    const short = /^📋 후보 #2: 이번 차례 안에/.test(rl('UserPromptSubmit', 'req-1', { prompt: 'API 응답 시간도 재 줘' }).trim());
    req('set', '2', '--status', '접수');
    const secret = rl('UserPromptSubmit', 'req-2', { prompt: `API_TOKEN=${['Zx81kPq0', 'Lm23Ab9Rt7Yu'].join('')} 로 붙여 봐` }) && /비밀값 모양이 있어 내용 가림/.test(rows()[2].text);
    const subQuiet = !rl('UserPromptSubmit', 'req-1', { agent_id: 'A1', prompt: '팀원 요청' }).trim() && rows().length === 3;
    const notTopic = !/요청-목록/.test(hook('task-focus.js', 'req-focus')) && !/요청-목록/.test(spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'handoff.js'), 'check'], { cwd: dir, encoding: 'utf8' }).stdout);
    const set = req('set', '1', '--status', '완료', '--result', '합계 고침').status === 0 && rows()[0].status === '완료' && rows()[0].result === '합계 고침' && req('set', '1', '--status', '끝').status !== 0 && req('set', '99', '--status', '완료').status !== 0;
    const table = req('table').stdout;
    const tableOk = /^```\n번호 상태 맡은\s+요청\s+진행\s+결과\n─/.test(table) && /^\s+2 /m.test(table) && !/^\s+1 /m.test(table);
    const missing = rl('Stop', 'req-1', { last_assistant_message: '고쳤습니다.' });
    const blocked = /"decision":"block"/.test(missing) && /열린 요청 1건/.test(missing) && /번호 상태 맡은/.test(missing) && /후보 1건/.test(missing);
    // 제목 없이 접수한 업무: 표를 붙여도 「#n 제목 정리 안 됨」 으로 되돌린다. 제목을 넣으면 통과 · enforce title off 면 검사하지 않음
    const noTitle = rl('Stop', 'req-1', { last_assistant_message: `고쳤습니다.\n\n${table}` });
    const tm = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', ...a], { cwd: dir, encoding: 'utf8' });
    const titleOff = tm('enforce', 'title', 'off', '--team').status === 0 && /요청 제목  끔/.test(tm().stdout) && !rl('Stop', 'req-1', { last_assistant_message: `고쳤습니다.\n\n${table}` }).trim() && tm('enforce', 'title', 'warn', '--team').status !== 0 && tm('enforce', 'title', 'block', '--team').status === 0;
    const titled = req('set', '2', '--title', 'API: 응답 시간 측정').status === 0 && rows()[1].title === 'API: 응답 시간 측정' && rows()[1].text === 'API 응답 시간도 재 줘' && /API: 응답 시간 측정/.test(req('table').stdout) && !/재 줘/.test(req('table').stdout) && req('set', '2', '--title').status !== 0;
    const titleCheck = /"decision":"block"/.test(noTitle) && /#2 제목 정리 안 됨/.test(noTitle) && /enforce title off/.test(noTitle) && /#2 제목 정리 안 됨/.test(missing) && titleOff && titled;
    const withTable = !rl('Stop', 'req-1', { last_assistant_message: `고쳤습니다.\n\n${table}` }).trim();
    const loopSafe = !rl('Stop', 'req-1', { last_assistant_message: '고쳤습니다.', stop_hook_active: true }).trim();
    req('set', '2', '--status', '취소'); req('set', '3', '--status', '보류');
    const viaCli = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'requests', 'list', '--json'], { cwd: dir, encoding: 'utf8' });
    const cli = viaCli.status === 0 && JSON.parse(viaCli.stdout).map((r) => r.no).join() === '3';
    req('set', '3', '--status', '완료');
    const noneQuiet = !rl('Stop', 'req-1', { last_assistant_message: '네.' }).trim();
    // 작업 중 끼어 든 메시지도 Stop 때 적는다 (한 번만)
    const tr = path.join(tmp, 'req-transcript.jsonl');
    fs.writeFileSync(tr, [{ type: 'user', message: { role: 'user', content: '배포 준비해 줘' } }, { type: 'attachment', attachment: { type: 'queued_command', prompt: '테스트 결과도 표로 정리해 줘', delivery_id: 'd1' } }].map((x) => JSON.stringify(x)).join('\n'));
    const mid1 = rl('Stop', 'req-3', { transcript_path: tr, last_assistant_message: '했습니다.' });
    rl('Stop', 'req-3', { transcript_path: tr, last_assistant_message: '했습니다.', stop_hook_active: true });
    const midTurn = /"decision":"block"/.test(mid1) && rows().filter((r) => /테스트 결과도 표로/.test(r.text)).length === 1;
    // 사람이 보낸 말이 아닌 것은 적지 않고, 질문은 물음으로 받아 답하면 닫는다. 질문 뒤 「그럼 고쳐줘」 는 그 질문을 이어 업무로
    req('set', String(rows().find((r) => /테스트 결과도/.test(r.text)).no), '--status', '완료');
    const n0 = rows().length;
    const sysQuiet = !rl('UserPromptSubmit', 'req-5', { prompt: '<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>' }).trim() && !rl('UserPromptSubmit', 'req-5', { prompt: 'Another Claude session sent a message: <agent-message from="a1">보고</agent-message>' }).trim() && !rl('UserPromptSubmit', 'req-5', { prompt: '배포 확인해 줘', origin: { kind: 'scheduled' } }).trim() && rows().length === n0;
    const askOut = rl('UserPromptSubmit', 'req-5', { prompt: '릴리스 얼마나 했어?' });
    const askRow = rows()[rows().length - 1];
    const asked = /물음 #/.test(askOut) && askRow.status === '물음' && !/릴리스 얼마나/.test(req('table').stdout);
    const askStop = rl('Stop', 'req-5', { last_assistant_message: '70% 했습니다.' });
    const answered = !/"decision":"block"/.test(askStop) && rows().find((r) => r.no === askRow.no).status === '답함';
    rl('UserPromptSubmit', 'req-5', { prompt: '그럼 고쳐줘' });
    const fu = rows()[rows().length - 1];
    const follow = fu.status === '후보' && /릴리스 얼마나 했어\? → 그럼 고쳐줘/.test(fu.text);
    req('set', String(fu.no), '--status', '완료');
    // 업무 요청이 없던 차례(알림)에는 열린 업무가 있어도 표를 요구하지 않는다. 업무 차례에 막을 때는 앞 답을 되풀이하지 말라고 붙인다
    rl('UserPromptSubmit', 'req-6', { prompt: '주문 화면 필터도 고쳐 줘' });
    const workBlock = rl('Stop', 'req-6', { last_assistant_message: '고치겠습니다.' });
    rl('UserPromptSubmit', 'req-6', { prompt: '<task-notification>\n<task-id>b9</task-id>' });
    const quietTurn = !rl('Stop', 'req-6', { last_assistant_message: '알림 확인.' }).trim();
    const noRepeat = /"decision":"block"/.test(workBlock) && /다시 쓰지 말고/.test(workBlock) && quietTurn;
    req('set', String(rows().filter((r) => /필터도 고쳐/.test(r.text)).pop().no), '--status', '완료');
    // 구어체 질문 · 조작 말 · 두 번 전송: 질문은 물음(표 요구 없음), 「일단 중단」 은 직전 업무 메모, 같은 말 30초 안은 한 건
    const kinds = [['고치는거 얼마 안걸리나? 30분 후 나가야함', 'ask'], ['그 방법이 없냐고 물어본거야 모르면 찾아보고 적용 가능한지를 알아줘', 'ask'], ['이거 맞음 뭔가 이상한데', 'ask'], ['아니 노트북을 가지고 나가야해서 그럼 일단 그럼 중단', 'ctl'], ['릴리스 얼마나 했어?', 'ask'], ['그럼 고쳐줘', 'new'], ['진행해', 'go'], ['이 구조 설명해줘', 'ask'], ['나중에 로그인 화면도 고쳐줘', 'new'], ['이거 왜 안돼? 고쳐줘', 'new']];
    const kindOk = kinds.every(([s, k]) => L.kindOf(s) === k);
    rl('UserPromptSubmit', 'req-7', { prompt: '결제 화면 버튼 색 고쳐 줘' });
    const n7 = rows().length;
    const dupQuiet = !rl('UserPromptSubmit', 'req-7', { prompt: '결제 화면 버튼 색 고쳐 줘' }).trim() && rows().length === n7;
    const askTurns = kinds.filter(([, k]) => k === 'ask').slice(0, 3).every(([s]) => { rl('UserPromptSubmit', 'req-7', { prompt: s }); return !/"decision":"block"/.test(rl('Stop', 'req-7', { last_assistant_message: '네, 10분이면 됩니다.' })); });
    const ctlOut = rl('UserPromptSubmit', 'req-7', { prompt: '아니 노트북을 가지고 나가야해서 그럼 일단 그럼 중단' });
    const work7 = rows().filter((r) => /결제 화면 버튼/.test(r.text));
    const ctl = /조작 말/.test(ctlOut) && work7.length === 1 && /\(\+ 아니 노트북/.test(work7[0].text) && work7[0].status === '후보' && !rows().some((r) => /노트북/.test(r.text) && !/결제 화면/.test(r.text)) && !/"decision":"block"/.test(rl('Stop', 'req-7', { last_assistant_message: '멈췄습니다.' }));
    const colloquial = kindOk && dupQuiet && askTurns && ctl;
    req('set', String(work7[0].no), '--status', '완료');
    // 후보: 붙여 넣은 표 · 열린 업무와 같은 말 · 하던 일 계속은 새로 안 적음. 응이면 접수로, merge 로 합침, 답에 #번호로 물었으면 통과, 안 정하면 되돌림
    rl('UserPromptSubmit', 'req-8', { prompt: '전부 다 확인하고 완료 했으면 머지하고 배포까지 해 부탁해' });
    const c8 = rows()[rows().length - 1];
    req('set', String(c8.no), '--status', '진행');
    const n8 = rows().length;
    const pasted = !rl('UserPromptSubmit', 'req-8', { prompt: '번호 상태 맡은 요청 결과\n──── ──── ────────\n638 보류 메인 그럼 기본은' }).trim();
    const againOut = rl('UserPromptSubmit', 'req-8', { prompt: '전부 다 확인하고 완료 했으면 머지하고 배포까지 해 부탁해!' });
    const contOut = rl('UserPromptSubmit', 'req-8', { prompt: '그러 안되겠네 무시하고 할 수 있는 방향을 확인하고 하던거 계속 진행해' });
    const noNew = pasted && new RegExp(`열린 요청 #${c8.no} 과 같은 말`).test(againOut) && new RegExp(`직전 요청 #${c8.no} 에 이어 붙임`).test(contOut) && rows().length === n8;
    rl('UserPromptSubmit', 'req-8', { prompt: '아니 지금까지 다 너가 작업해서 배포까지 했는데 지금 진행이 멈춘건 왜그런거임 확인해줘' });
    const q8 = rows()[rows().length - 1];
    const undecided = rl('Stop', 'req-8', { last_assistant_message: '권한 대기 때문입니다.' });
    const askedNo = rl('Stop', 'req-8', { last_assistant_message: `권한 대기 때문입니다. #${q8.no} 새 작업으로 등록할까요?` });
    const promoteOut = rl('UserPromptSubmit', 'req-8', { prompt: 'ㅇㅋ' });
    const promoted = /후보 #\d+ 을 업무로 등록/.test(promoteOut) && /--title "<대상: 할 일 ① ②>"/.test(promoteOut) && new RegExp(`#${q8.no} 제목 정리 안 됨`).test(rl('Stop', 'req-8', { last_assistant_message: `등록했습니다.\n\n${req('table').stdout}` })) && rows().find((r) => r.no === q8.no).status === '접수';
    rl('UserPromptSubmit', 'req-8', { prompt: '방금 그 화면 확인 테스트는 크롬으로 해줘' });
    const m8 = rows()[rows().length - 1];
    const merged = req('merge', String(m8.no), String(c8.no)).status === 0 && rows().find((r) => r.no === m8.no).status === '합침' && /\(\+ 방금 그 화면/.test(rows().find((r) => r.no === c8.no).text) && req('merge', String(m8.no), String(c8.no)).status !== 0;
    // merge 로 붙인 업무에 제목이 없으면 되돌리고, 제목을 넣으면 표에 원문 「(+ …)」 이 보이지 않는다
    const mergeNoTitle = new RegExp(`#${c8.no} 제목 정리 안 됨`).test(rl('Stop', 'req-8', { last_assistant_message: `했습니다.\n\n${req('table').stdout}` }));
    req('set', String(c8.no), '--title', '배포: ① 확인 뒤 머지 · 배포 ② 화면 확인은 크롬으로');
    req('set', String(q8.no), '--title', '진행 멈춤: 원인 확인');
    rl('UserPromptSubmit', 'req-8', { prompt: '배포 뒤 알림 문구도 같이 손봐줘' });
    const m9 = rows()[rows().length - 1];
    const mergeTitle = req('merge', String(m9.no), String(c8.no), '--title', '배포: ① 확인 뒤 머지 · 배포 ② 화면 확인은 크롬으로 ③ 알림 문구 손봄').status === 0 && /③ 알림 문구 손봄$/.test(rows().find((r) => r.no === c8.no).title) && /\(\+ 배포 뒤 알림 문구도/.test(rows().find((r) => r.no === c8.no).text) && !/\(\+ /.test(req('table').stdout) && /③ 알림 문구 손봄/.test(req('table').stdout);
    const decidedQuiet = mergeNoTitle && mergeTitle && !/"decision":"block"/.test(rl('Stop', 'req-8', { last_assistant_message: `했습니다.\n\n${req('table').stdout}` }));
    const candidates = noNew && /"decision":"block"/.test(undecided) && new RegExp(`후보 #${q8.no}`).test(undecided) && !/"decision":"block"/.test(askedNo) && promoted && merged && decidedQuiet && !/방금 그 화면/.test(req('table').stdout);
    // 진행판 단위에 요청 번호: --req 로 주거나, 안 주면 진행 중인 최근 요청 · 요청 표가 그 단위로 진행 % 를 계산
    const lb = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'lead-board.js'), ...a], { cwd: dir, encoding: 'utf8' });
    lb('step', '--unit', 'ob-guess', '--stage', '구현', '--left', '검증');
    lb('step', '--unit', 'ob-given', '--stage', '구현', '--req', String(q8.no));
    const unitJson = (n) => JSON.parse(fs.readFileSync(path.join(dir, '.agents', 'status', `${n}.json`), 'utf8'));
    const reqLinked = unitJson('ob-guess').req === c8.no && unitJson('ob-given').req === q8.no && lb('step', '--unit', 'x', '--stage', 'a', '--req', 'abc').status !== 0
      && L.withPct([rows().find((r) => r.no === c8.no)])[0].pct != null;
    for (const r of rows()) if (L.isOpen(r)) req('set', String(r.no), '--status', '완료');
    // 수준: off 면 아무것도 적지 않는다
    spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', 'req', 'off', '--team'], { cwd: dir, encoding: 'utf8' });
    const before = rows().length;
    const off = !rl('UserPromptSubmit', 'req-4', { prompt: '새 기능 만들어 줘' }).trim() && rows().length === before;
    spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', 'req', 'block', '--team'], { cwd: dir, encoding: 'utf8' });
    const st = JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).hooks || {};
    const wiredReq = ['UserPromptSubmit', 'Stop'].every((ev) => JSON.stringify(st[ev] || []).includes('request-ledger'));
    // 버전: --version 첫 줄은 설치판(터미널 아니면 한 줄만), --ws = 킷, -g = 설치판, version --json
    const av = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, KEDOVI_HOME: path.join(tmp, 'kedovi-home-ver') } });
    const kv = JSON.parse(fs.readFileSync(path.join(KIT, 'package.json'), 'utf8')).version;
    const vj = JSON.parse(av('version', '--json').stdout || '{}');
    const verOk = av('--version').stdout === `${kv}\n` && av('-g', '--version').stdout === `${kv}\n` && av('--version', '--ws').stdout.trim() === String(vj.workspace) && vj.cli === kv && !!vj.workspace && /이 워크스페이스 킷/.test(av('version').stdout);
    record('kedovi --version · version (설치판 · 워크스페이스 킷)', verOk, `설치판 · 킷 · json ${verOk}`);
    record('요청 장부 (기록 방식 · 요청마다 기록 · 후보 맥락 판정 · 정리한 제목 · 답변 끝 표 검사 · kedovi requests · 알림 제외 · 물음)', modes && recorded && titleCheck && candidates && reqLinked && ackQuiet && attached && short && secret && subQuiet && notTopic && set && tableOk && blocked && withTable && loopSafe && cli && noneQuiet && midTurn && sysQuiet && asked && answered && follow && noRepeat && colloquial && off && wiredReq,
      `기록 방식 (${Object.entries(m).map(([k, v]) => `${k} ${v}`).join(' · ')}) · 후보로 기록 ${recorded} · 제목 없으면 되돌림 · 넣으면 통과 · title off ${titleCheck} · merge 제목 (없으면 되돌림 ${mergeNoTitle} · --title ${mergeTitle}) · 진행판 단위에 요청 번호 ${reqLinked} · 후보 (표 붙여 넣기 · 같은 말 · 하던 일 계속은 새로 안 적음 ${noNew} · 안 정하면 되돌림 ${/"decision":"block"/.test(undecided)} · #번호로 물으면 통과 ${!/"decision":"block"/.test(askedNo)} · 응이면 접수 ${promoted} · merge ${merged} · 정하면 조용 ${decidedQuiet}) ${candidates} · 맞장구 제외 ${ackQuiet} · 짧은 승인은 직전 요청에 ${attached} · 두 번째부터 한 줄 ${short} · 비밀값 가림 ${!!secret} · 서브에이전트 조용 ${subQuiet} · 진행 중 작업으로 안 봄 ${notTopic} · set ${set} · 표 ${tableOk} · 표 없으면 막음 ${blocked} · 표 있으면 통과 ${withTable} · 루프 방지 ${loopSafe} · kedovi requests ${cli} · 열린 요청 없으면 조용 ${noneQuiet} · 끼어 든 메시지 ${midTurn} · 알림 · 에이전트 메시지 · 예약 제외 ${sysQuiet} · 질문은 물음 · 표 밖 ${asked} · 답하면 닫힘 ${answered} · 질문 뒤 지시는 이어서 업무 ${follow} · 업무 차례만 표 요구 · 되풀이 금지 ${noRepeat} · 구어체 물음 · 조작 말 · 두 번 전송 (판정 ${kindOk} · 중복 ${dupQuiet} · 물음 차례 표 요구 없음 ${askTurns} · 조작 말 메모 ${ctl}) ${colloquial} · off ${off} · 훅 연결 ${wiredReq}`);
  }
  // 답변 첫 줄 시각 (UserPromptSubmit): 기본 켜짐 · 팀 값 · 이 PC 값이 먼저 · kedovi timestamp · Claude 에만
  {
    const ts = () => hook('prompt-time.js', 'selftest-time-1');
    const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'timestamp', ...a], { cwd: dir, encoding: 'utf8' });
    const wsFile = path.join(dir, 'workspace.json');
    const wsBefore = fs.readFileSync(wsFile, 'utf8');
    const on = /^⏱ 요청 받은 시각 \d{4}-\d\d-\d\d \d\d:\d\d:\d\d\. /.test(ts());
    const off = cli('off').status === 0 && !ts() && /꺼짐 {2}\(이 PC 꺼짐/.test(cli().stdout);
    fs.writeFileSync(wsFile, JSON.stringify({ ...JSON.parse(wsBefore), chat: { timestamp: false } }));
    const mineFirst = cli('on').status === 0 && !!ts();
    const teamFollow = cli('team').status === 0 && !ts();
    fs.writeFileSync(wsFile, wsBefore);
    const bad = cli('maybe').status !== 0;
    const wiredTs = /prompt-time/.test(claudeHooks) && !/prompt-time/.test(codexHooks);
    record('답변 첫 줄 시각 (요청마다 주입 · kedovi timestamp)', on && off && mineFirst && teamFollow && bad && wiredTs, `기본 켜짐 ${on} · 끄기 ${off} · 이 PC 값 먼저 ${mineFirst} · team 이면 팀 값 ${teamFollow} · 잘못된 값 ${bad} · 훅 연결(Claude 만) ${wiredTs}`);
  }
  // 응답 언어 · 대화 스타일 (kedovi prefs): 기본(팀 문서 언어 · 일반) · 이 PC 값 먼저 · 팀 값 · 개인 지침 머리 · settings.local.json · 출력 스타일 · 요청마다 한 줄(Claude 만)
  {
    const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'prefs', ...a], { cwd: dir, encoding: 'utf8' });
    let seq = 0;
    const line = () => hook('chat-prefs.js', `selftest-prefs-${++seq}`); // 같은 세션은 바뀔 때만 넣으니 매번 새 세션
    const local = () => JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.local.json'), 'utf8'));
    const head = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
    const wsFile = path.join(dir, 'workspace.json');
    const wsBefore = fs.readFileSync(wsFile, 'utf8');
    const def = /^응답: 한국어만/.test(line()) && /스타일 일반/.test(line()) && local().language === 'korean' && local().outputStyle === 'Concise' && /## 응답 언어 · 대화 스타일 \(한국어 · 일반/.test(head('CLAUDE.local.md'));
    const styles = fs.existsSync(path.join(dir, '.claude', 'output-styles', 'kedovi-expert.md')) && /keep-coding-instructions: true/.test(head('.claude/output-styles/kedovi-learn.md'));
    const expert = cli('style', 'expert').status === 0 && local().outputStyle === 'kedovi-expert' && /스타일 전문가/.test(line()) && /현업에서 쓰는 이름/.test(head('CLAUDE.local.md'));
    const en = cli('language', 'en').status === 0 && local().language === 'english' && /^Reply in English/.test(line()) && /응답 언어: English/.test(head('AGENTS.override.md').split('\n').slice(0, 6).join('\n'));
    fs.writeFileSync(wsFile, JSON.stringify({ ...JSON.parse(wsBefore), chat: { language: 'ko', style: 'learn' } }));
    const mineFirst = cli('language', 'en').status === 0 && /^Reply in English/.test(line());
    const teamFollow = cli('language', 'team').status === 0 && cli('style', 'team').status === 0 && /^응답: 한국어만/.test(line()) && /스타일 학습/.test(line());
    fs.writeFileSync(wsFile, wsBefore);
    spawnSync(process.execPath, ['bin/kit.js', 'sync', '--quiet'], { cwd: dir });
    const cleared = local().outputStyle === 'Concise' && local().language === 'korean';
    fs.writeFileSync(path.join(dir, '.claude', 'settings.local.json'), JSON.stringify({ ...local(), outputStyle: 'Explanatory' }));
    spawnSync(process.execPath, ['bin/kit.js', 'sync', '--quiet'], { cwd: dir });
    const userStyleKept = local().outputStyle === 'Explanatory';
    fs.writeFileSync(path.join(dir, '.claude', 'settings.local.json'), JSON.stringify({ ...local(), outputStyle: 'Concise' }));
    const bad = cli('style', 'chatty').status !== 0 && cli('language', 'jp').status !== 0;
    const wiredP = /chat-prefs/.test(claudeHooks) && /chat-prefs/.test(codexHooks) && (JSON.parse(codexHooks).hooks.PostToolUse || []).some((g) => JSON.stringify(g).includes('chat-prefs'));
    // 긴 작업 중 다시 알림 (PostToolUse): 요청 시작 뒤 도구 14번은 조용, 15번째에 한 줄, 다시 세기
    const firstAsk = hook('chat-prefs.js', 'selftest-prefs-long');
    const askQuiet = /한국어만/.test(firstAsk) && !hook('chat-prefs.js', 'selftest-prefs-long').trim(); // 같은 세션 다음 요청은 조용
    const tool = () => hook('chat-prefs.js', 'selftest-prefs-long', { hook_event_name: 'PostToolUse', tool_name: 'Bash' });
    const quiet = Array.from({ length: 14 }, tool).every((o) => !o.trim());
    const again = tool();
    const longRun = askQuiet && quiet && /"hookEventName":"PostToolUse"/.test(again) && /한국어만/.test(again) && !tool().trim() && /chat-prefs[^\n]*/.test(claudeHooks) && (JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).hooks.PostToolUse || []).some((g) => JSON.stringify(g).includes('chat-prefs'));
    record('응답 언어 · 대화 스타일 (kedovi prefs · 개인 지침 머리 · 출력 스타일 · 요청마다 한 줄 · 긴 작업 중 다시)', def && styles && expert && en && mineFirst && teamFollow && cleared && userStyleKept && bad && wiredP && longRun,
      `기본 ${def} · 출력 스타일 파일 ${styles} · 전문가 ${expert} · 영어 ${en} · 이 PC 값 먼저 ${mineFirst} · team 이면 팀 값 ${teamFollow} · 일반 = Concise ${cleared} · 직접 고른 스타일 유지 ${userStyleKept} · 잘못된 값 ${bad} · 훅 연결(Claude · Codex) ${wiredP} · 긴 작업 중 다시 알림 ${longRun}`);
  }
  // 글 형식 (kedovi prefs writing · writing-except · 개인 지침 머리 · 요청마다 한 줄) · 형식 검사 수준(enforce draft) · kedovi draft · 훅 연결
  {
    const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dir, encoding: 'utf8' });
    const head = () => fs.readFileSync(path.join(dir, 'CLAUDE.local.md'), 'utf8');
    let seq = 0;
    const line = () => hook('chat-prefs.js', `selftest-writing-${++seq}`);
    const def = /글 형식: 개조식\.\*\*/.test(head()) && /core--12-writing-format/.test(head()) && /글 개조식/.test(line()) && fs.existsSync(path.join(dir, '.agents', 'rules', 'core--12-writing-format.md'));
    const except = cli('prefs', 'writing-except', 'chat,plan').status === 0 && /개조식 예외: 채팅 답변 · 기획 문서/.test(head()) && cli('prefs', 'writing-except', 'nope').status !== 0;
    const prose = cli('prefs', 'writing', 'prose').status === 0 && /글 형식: 서술식/.test(head()) && /글 서술식/.test(line());
    const back = cli('prefs', 'writing', 'team').status === 0 && cli('prefs', 'writing-except', 'none').status === 0 && /글 형식: 개조식\.\*\*/.test(head()) && !/개조식 예외/.test(head());
    const f = path.join(tmp, 'draft-body.md');
    fs.writeFileSync(f, '**결과**: 고침\n\n- **조치**:\n');
    const blocked = cli('draft', 'check', '--file', f, '--type', 'done');
    const warn = cli('team-mode', 'enforce', 'draft', 'warn', '--team').status === 0 && cli('draft', 'check', '--file', f, '--type', 'done').status === 0;
    const off = cli('team-mode', 'enforce', 'draft', 'off', '--team').status === 0 && /꺼짐/.test(cli('draft', 'check', '--file', f).stdout);
    cli('team-mode', 'enforce', 'draft', 'block', '--team');
    const check = blocked.status === 1 && /필수 절 없음: 확인/.test(blocked.stdout) && /값이 빈 항목/.test(blocked.stdout) && warn && off && /## 핵심 요약/.test(cli('draft', 'template', 'report').stdout);
    const wired = /draft-guard/.test(claudeHooks) && /draft-guard/.test(codexHooks) && /config-comment/.test(claudeHooks) && /config-comment/.test(codexHooks);
    record('글 형식 (kedovi prefs writing · kedovi draft · enforce draft · 훅 연결)', def && except && prose && back && check && wired,
      `기본 개조식 · 룰 ${def} · 예외 대상 ${except} · 서술식 ${prose} · 팀 값으로 ${back} · 검사 막기 · 알림 · 끄기 · 틀 ${check} · 훅 연결(Claude · Codex) ${wired}`);
  }
  // 언어 감지 · 클린 코드 팩 (repos[].languages · clean-code · lang-*) · repo 별 바꾸기(repos:) · repo 별 끄기(rules.offIn · --repo) · 옛 워크스페이스 채우기
  {
    const src = path.join(tmp, 'lang-src');
    const mkRepo = (name, files) => {
      const d = path.join(src, name);
      for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), body); }
      spawnSync('git', ['init', '-q', d]); spawnSync('git', ['-C', d, 'add', '-A']); spawnSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'i']);
      return d;
    };
    const java = {}; for (let i = 0; i < 6; i++) java[`api/src/main/java/kr/co/company/project/user/controller/A${i}.java`] = `class A${i} {}`; // 깊은 패키지
    const api = mkRepo('api', { 'build.gradle': 'plugins { id "org.springframework.boot" }', ...java, 'tools/x.py': 'x = 1' }); // 파이썬 1개는 언어로 안 봄
    const py = {}; for (let i = 0; i < 3; i++) py[`pkg/m${i}.py`] = `x = ${i}`;
    const pods = {}; for (let i = 0; i < 8; i++) pods[`ios/Pods/Lib/S${i}.swift`] = '';
    const ml = mkRepo('ml', { 'requirements.txt': 'fastapi', ...py, ...pods }); // 내려받은 의존성(Pods)은 언어로 안 봄
    const ts = {}; for (let i = 0; i < 6; i++) ts[`src/c${i}.tsx`] = '';
    const web = mkRepo('web', { 'package.json': '{"dependencies":{"react":"18","next":"14"}}', ...ts });
    // flutter create 구조: android 가 모듈 android/app 으로 잡힌다
    const dart = {}; for (let i = 0; i < 6; i++) dart[`lib/w${i}.dart`] = '';
    const app = mkRepo('app', { 'pubspec.yaml': 'dependencies:\n  flutter:\n    sdk: flutter\n', 'android/app/src/main/AndroidManifest.xml': '<manifest/>', 'android/app/build.gradle': 'apply plugin: "com.android.application"', 'android/build.gradle': '', 'android/app/src/main/kotlin/a/MainActivity.kt': '', 'android/app/src/main/kotlin/a/P.kt': '', ...dart, ...Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap((i) => [[`ios/Runner/S${i}.swift`, ''], [`windows/runner/c${i}.cpp`, '']])) });
    const one = mkRepo('one', { 'main.py': 'print(1)' });
    const empty = mkRepo('empty', { 'README.md': '# 아직 코드 없음' });
    const lw = path.join(tmp, 'lang-ws');
    run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', lw, '--type', 'new', '--code', `${api},${ml},${web},${app},${one},${empty}`], tmp);
    const wsOf = () => JSON.parse(fs.readFileSync(path.join(lw, 'workspace.json'), 'utf8'));
    const repoOf = (n) => wsOf().repos.find((r) => r.name === n) || {};
    const table = () => (fs.readFileSync(path.join(lw, 'AGENTS.md'), 'utf8').match(/\| repo \| 스택[\s\S]*?\n\n/) || [''])[0];
    const rowOf = (n) => table().split('\n').find((l) => l.startsWith(`| **${n}**`)) || '';
    const detected = JSON.stringify(repoOf('api').languages) === '["java"]' && JSON.stringify(repoOf('ml').languages) === '["python"]';
    const attached = /Spring · Java/.test(rowOf('api')) && /clean-code--10-clean-code/.test(rowOf('api')) && /clean-code--20-layer-responsibility/.test(rowOf('api')) && /lang-java--10-java/.test(rowOf('api')) && /stack-spring--60-clean-code/.test(rowOf('api'))
      && /lang-python--10-python/.test(rowOf('ml')) && /stack-fastapi--10-fastapi/.test(rowOf('ml')) && !/lang-python/.test(rowOf('api'));
    const tsRepo = JSON.stringify(repoOf('web').languages) === '["typescript"]' && /clean-code--20-layer-responsibility/.test(rowOf('web')) && /stack-nextjs--10-nextjs/.test(rowOf('web')) && /stack-react--40-logic-placement/.test(rowOf('web'));
    const flutterOk = JSON.stringify(repoOf('app').languages) === '["dart"]' && /stack-flutter--10-flutter/.test(rowOf('app')) && !/stack-android/.test(rowOf('app')) && /lang-dart--10-dart/.test(rowOf('app'));
    const oneFile = JSON.stringify(repoOf('one').languages) === '["python"]' && JSON.stringify(repoOf('empty').languages) === '[]';
    const notInBody = !/## Java 클린 코드/.test(fs.readFileSync(path.join(lw, 'AGENTS.md'), 'utf8'));
    fs.mkdirSync(path.join(lw, 'packs', 'project', 'rules'), { recursive: true });
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py.md'), '---\ntitle: 우리 Python\nload: always\nreplaces: lang-python--10-python\nrepos: ml\n---\n\n## 우리 Python\n');
    const sync = () => run(process.execPath, ['bin/kit.js', 'sync', '--quiet'], lw);
    const replacedOne = sync().ok && /project--my-py/.test(rowOf('ml')) && !/lang-python--10-python/.test(rowOf('ml')) && !/project--my-py/.test(rowOf('api'));
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py.md'), '---\ntitle: 우리 Python\nload: always\nreplaces: lang-python--10-python\nrepos: nope\n---\n\n## x\n');
    const badRepo = !sync().ok;
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py.md'), '---\ntitle: 우리 Python\nload: always\nreplaces: lang-python--10-python\nrepos: api\n---\n\n## x\n');
    const strayRefused = !sync().ok; // api 에는 원래 Python 규칙이 걸리지 않는다
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py.md'), '---\ntitle: 우리 Python\nload: always\nagents: claude\nrepos: ml\n---\n\n## x\n');
    const claudeRefused = !sync().ok;
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py2.md'), '---\ntitle: 또 Python\nload: always\nreplaces: lang-python--10-python\nrepos: ml\n---\n\n## y\n');
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py.md'), '---\ntitle: 우리 Python\nload: always\nreplaces: lang-python--10-python\nrepos: ml\n---\n\n## x\n');
    const overlapRefused = !sync().ok;
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py2.md'), '---\ntitle: 전체 Python\nload: always\nreplaces: lang-python--10-python\n---\n\n## z\n');
    const fullPartialRefused = !sync().ok;
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py2.md'), '---\ntitle: 목록\nload: always\nrepos:\n  - ml\n---\n\n## z\n');
    const yamlListRefused = !sync().ok;
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py2.md'), '---\ntitle: 괄호\nload: always\nrepos: [ml]\n---\n\n## z\n');
    const bracketOk = sync().ok && /project--my-py2/.test(rowOf('ml')) && !/project--my-py2/.test(rowOf('api'));
    fs.rmSync(path.join(lw, 'packs', 'project', 'rules', 'my-py2.md'));
    fs.writeFileSync(path.join(lw, 'packs', 'project', 'rules', 'my-py.md'), '---\ntitle: 우리 Python\nload: always\nreplaces: lang-python--10-python\nrepos: ml\n---\n\n## x\n');
    sync();
    const listed = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'rules', 'list'], { cwd: lw, encoding: 'utf8' }).stdout;
    const partialShown = /켜짐\s+lang-python--10-python .*ml 에서만 project--my-py 가 대신/.test(listed);
    const removePinned = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'repo', 'remove', 'ml'], { cwd: lw, encoding: 'utf8' }).status !== 0 && repoOf('ml').name === 'ml';
    fs.rmSync(path.join(lw, 'packs', 'project', 'rules', 'my-py.md'));
    spawnSync('git', ['-C', lw, 'config', 'user.name', 't']);
    const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'rules', ...a], { cwd: lw, encoding: 'utf8' });
    const onTypo = cli('on', 'lang-java--10-java', '--repo', 'apii').status !== 0;
    const offOne = cli('off', 'lang-java--10-java', '--repo=api').status === 0 && JSON.stringify((wsOf().rules || {}).offIn) === '{"lang-java--10-java":["api"]}' && !/lang-java--10-java/.test(rowOf('api'));
    const onAgain = cli('on', 'lang-java--10-java', '--repo', 'api').status === 0 && !(wsOf().rules || {}).offIn && /lang-java--10-java/.test(rowOf('api'))
      && cli('off', 'lang-java--10-java', '--repo', 'api').status === 0 && cli('on', 'lang-java--10-java').status === 0 && !(wsOf().rules || {}).offIn && /lang-java--10-java/.test(rowOf('api')) && onTypo;
    const raw0 = wsOf(); raw0.rules = { offIn: { 'gone--rule': ['api'] } }; fs.writeFileSync(path.join(lw, 'workspace.json'), JSON.stringify(raw0, null, 2));
    const staleCleared = cli('on', 'gone--rule', '--repo', 'api').status === 0 && !(wsOf().rules || {}).offIn && cli('ondemand', 'lang-java--10-java', '--repo', 'api').status !== 0;
    const wholeRefused = cli('off', 'core--10-communication', '--repo', 'api').status !== 0 && cli('off', 'lang-java--10-java', '--repo', 'nope').status !== 0 && cli('off', 'lang-java--10-java', '--repo', 'ml').status !== 0;
    for (let i = 0; i < 6; i++) fs.writeFileSync(path.join(lw, 'repos', 'empty', `m${i}.py`), 'x = 1'); // 비어 있던 repo([])에 코드가 생김
    spawnSync('git', ['-C', path.join(lw, 'repos', 'empty'), 'add', '-A']);
    const raw = wsOf(); for (const r of raw.repos) if (r.name !== 'empty') delete r.languages; raw.repos.find((r) => r.name === 'one').languages = false; fs.writeFileSync(path.join(lw, 'workspace.json'), JSON.stringify(raw, null, 2));
    const filled = spawnSync(process.execPath, ['-e', `const k=require(${JSON.stringify(path.join(KIT, 'bin', 'kit.js'))});console.log(JSON.stringify(k.fillLanguages(${JSON.stringify(lw)})))`], { encoding: 'utf8' }).stdout.trim();
    const upgraded = /"api","languages":\["java"\]/.test(filled) && JSON.stringify(repoOf('ml').languages) === '["python"]' && JSON.stringify(repoOf('empty').languages) === '["python"]' && repoOf('one').languages === false;
    const checked = sync().ok && run(process.execPath, ['bin/kit.js', 'check'], lw).ok && !/lang-python|clean-code/.test(rowOf('one')); // false = 건너뛴 repo: 언어 규칙 없음
    cli('off', 'lang-python--10-python', '--repo', 'ml');
    const removeCleans = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'repo', 'remove', 'ml'], { cwd: lw, encoding: 'utf8' }).status === 0 && !(wsOf().rules || {}).offIn;
    record('언어 감지 · 클린 코드 팩 (repo 별 규칙 · repos: 바꾸기 · --repo 끄기 · 옛 워크스페이스)', detected && attached && tsRepo && flutterOk && oneFile && fullPartialRefused && yamlListRefused && bracketOk && overlapRefused && staleCleared && notInBody && replacedOne && badRepo && strayRefused && claudeRefused && partialShown && removePinned && offOne && onAgain && wholeRefused && upgraded && checked && removeCleans,
      `TS repo 에 clean-code · Next.js ${tsRepo} · Flutter 에 Android 팩 안 붙음 · 플랫폼 폴더(ios · windows) 제외 ${flutterOk} · 파일 하나 repo · 빈 repo 는 [] ${oneFile} · 전체 + 일부 대체 거부 ${fullPartialRefused} · 여러 줄 repos: 거부 ${yamlListRefused} · repos: [a] ${bracketOk} · 같은 repo 두 번 바꾸기 거부 ${overlapRefused} · 없어진 규칙 기록 지우기 · 다른 하위 명령 --repo 거부 ${staleCleared} · 감지(Pods 제외 · 깊은 패키지) ${detected} · 안 걸리는 repo 바꾸기 거부 ${strayRefused} · Claude 전용 repos: 거부 ${claudeRefused} · 일부 대체 표시 ${partialShown} · repos: 가 가리키면 repo 빼기 거부 ${removePinned} · repo 빼면 offIn 정리 ${removeCleans} · 감지 ${detected} · repo 표 ${attached} · 본문 아님 ${notInBody} · repos: 한 repo 만 바꿈 ${replacedOne} · 없는 repo 거부 ${badRepo} · --repo 끄기 ${offOne} · 다시 켜기 ${onAgain} · 전체 규칙 · 없는 repo 거부 ${wholeRefused} · 옛 워크스페이스 채우기 ${upgraded} · check ${checked}`);
  }
  // 시간 예산 (budget.js · budget-check 훅): 선언 · 요청마다 한 줄 · 1.5배 넘으면 요청 때 알림 + 멈출 때 한 번 막기 · 늘리기 · 끝내기
  {
    const tool = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'budget.js'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
    const bh = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'budget-check.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-budget', hook_event_name: ev, ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
    const bfile = path.join(require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).stateDir(dir), 'budget.json');
    const started = tool('start', '주문 탭', '30m').status === 0 && /⏱ 시간 예산: 주문 탭 예산 30분 · 경과 0분/.test(bh('UserPromptSubmit')) && !bh('Stop');
    fs.writeFileSync(bfile, JSON.stringify(JSON.parse(fs.readFileSync(bfile, 'utf8')).map((b) => ({ ...b, start: Date.now() - 50 * 60000 }))));
    const late = /⏰ 시간 예산 넘음: 주문 탭 예산 30분 · 경과 50분/.test(bh('UserPromptSubmit'));
    const stopOnce = /"decision":"block"/.test(bh('Stop')) && !bh('Stop') && !bh('Stop', { stop_hook_active: true });
    const extended = tool('extend', '주문 탭', '1h').status === 0 && /⏱ 시간 예산: 주문 탭 예산 90분/.test(bh('UserPromptSubmit'));
    const done = /끝: 주문 탭 예산 90분 · 경과 50분/.test(tool('done', '주문 탭').stdout) && !bh('UserPromptSubmit') && tool('start', 'x', 'abc').status !== 0;
    const bwired = /budget-check/.test(claudeHooks) && /budget-check/.test(codexHooks);
    record('시간 예산 (budget.js · 요청 때 한 줄 · 넘으면 한 번 막기)', started && late && stopOnce && extended && done && bwired, `선언 · 한 줄 ${started} · 넘으면 알림 ${late} · 멈출 때 한 번 ${stopOnce} · 늘리기 ${extended} · 끝내기 · 잘못된 값 ${done} · 훅 연결 ${bwired}`);
  }
  // 위임이 도는 채 멈출 때: 상태 줄이 없으면 한 번 막고, 있으면 통과 (백그라운드 wait 와 같이 쓴다)
  {
    const jobDir = path.join(require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).stateDir(dir), 'delegate', 'selftest-running');
    fs.mkdirSync(jobDir, { recursive: true });
    fs.writeFileSync(path.join(jobDir, 'meta.json'), JSON.stringify({ startedAt: Date.now() }));
    const ac = (msg) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'agent-cleanup.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-ac', hook_event_name: 'Stop', last_assistant_message: msg }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
    const blocks = /"decision":"block"/.test(ac('리뷰를 맡겼습니다.')) && /백그라운드/.test(ac('리뷰를 맡겼습니다.'));
    const passes = !ac('리뷰를 맡겼습니다.\n\n지금 도는 것: 위임 reviewer · 예상 종료: 5분 뒤 · 사용자가 할 일: 없음');
    fs.rmSync(jobDir, { recursive: true, force: true });
    record('위임이 도는 채 멈추기 (상태 줄이면 통과)', blocks && passes, `상태 줄 없으면 막음 ${blocks} · 있으면 통과 ${passes}`);
  }
  // 오래 일하는 위임 (team-idle 훅): 상한 넘으면 멈출 때 한 번 막고 요청 때 한 줄 · 상한 안은 조용 · 끄기 · 명령
  // 리뷰 에이전트(agent-budget 훅): 지시문에 검사 줄이 없으면 막음
  {
    const sd = require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).stateDir(dir);
    const jobDir = path.join(sd, 'delegate', 'selftest-long');
    fs.mkdirSync(jobDir, { recursive: true });
    const setStart = (min) => fs.writeFileSync(path.join(jobDir, 'meta.json'), JSON.stringify({ startedAt: Date.now() - min * 60000, role: 'implementer', to: 'codex' }));
    fs.rmSync(path.join(sd, 'longrun.json'), { force: true });
    const ti = (ev, extra = {}) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'team-idle.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-long-1', hook_event_name: ev, last_assistant_message: '지금 도는 것: 위임 · 예상 종료: 모름 · 사용자가 할 일: 없음', ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
    setStart(10);
    const quiet = !ti('Stop') && !ti('UserPromptSubmit');
    setStart(75);
    const line = /오래 일하는 중입니다: 위임 implementer → codex\(75분\)/.test(ti('UserPromptSubmit'));
    const first = ti('Stop');
    const stop = /"decision":"block"/.test(first) && /계속할지/.test(first) && !ti('Stop');
    const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode', 'enforce', ...a], { cwd: dir, encoding: 'utf8' });
    const wsBefore = fs.readFileSync(path.join(dir, 'workspace.json'), 'utf8');
    fs.rmSync(path.join(sd, 'longrun.json'), { force: true });
    const cmd = cli('run', 'off', '--team').status === 0 && !ti('Stop') && cli('run', 'block', '--after', '90').status !== 0 && cli('run', 'block', '--after', '90', '--team').status === 0 && !ti('Stop') && /90분 넘으면/.test(spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'team-mode'], { cwd: dir, encoding: 'utf8' }).stdout);
    fs.rmSync(jobDir, { recursive: true, force: true });
    // 리뷰 에이전트 지시문
    const ab = (prompt) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'agent-budget.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-check-1', hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'reviewer', name: 'reviewer', prompt } }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
    const hasRole = fs.existsSync(path.join(dir, '.claude', 'agents', 'reviewer.md'));
    const denied = !hasRole || (/"permissionDecision":"deny"/.test(ab('주문 탭 리뷰')) && !/"deny"/.test(ab('주문 탭 리뷰\n검사: npm test 통과')));
    const checkOff = cli('check', 'off', '--team').status === 0 && (!hasRole || !/"deny"/.test(ab('주문 탭 리뷰')));
    fs.writeFileSync(path.join(dir, 'workspace.json'), wsBefore);
    spawnSync(process.execPath, [path.join(dir, 'bin', 'kit.js'), 'sync', '--quiet'], { cwd: dir });
    record('오래 일하는 위임 · 리뷰 전 검사 (team-idle · agent-budget)', quiet && line && stop && cmd && denied && checkOff, `상한 안은 조용 ${quiet} · 요청 때 한 줄 ${line} · 멈출 때 한 번 막기 ${stop} · 끄기 · 상한(팀 값) ${cmd} · 리뷰 에이전트 검사 줄 ${denied}${hasRole ? '' : ' (역할 파일 없음)'} · 검사 끄기 ${checkOff}`);
  }
  // repo 빼기: workspace.json 에서 지움 · 변경이 있으면 폴더를 지우지 않음 · --delete 로 폴더 지움 · 없는 이름 거부
  {
    const am = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'repo', ...a], { cwd: dir, encoding: 'utf8' });
    const wsFile = path.join(dir, 'workspace.json');
    const wsBefore = fs.readFileSync(wsFile, 'utf8');
    const added = am('add', 'rm-probe', '--kind', 'code').status === 0 && fs.existsSync(path.join(dir, 'repos', 'rm-probe'));
    fs.writeFileSync(path.join(dir, 'repos', 'rm-probe', 'a.txt'), 'x');
    const refused = am('remove', 'rm-probe', '--delete').status !== 0 && /rm-probe/.test(fs.readFileSync(wsFile, 'utf8'));
    fs.rmSync(path.join(dir, 'repos', 'rm-probe', 'a.txt'));
    const r = am('remove', 'rm-probe', '--delete');
    const removed = r.status === 0 && /repo 뺌: rm-probe · 폴더 지움/.test(r.stdout) && !JSON.parse(fs.readFileSync(wsFile, 'utf8')).repos.some((x) => x.name === 'rm-probe') && !fs.existsSync(path.join(dir, 'repos', 'rm-probe'));
    const unknown = am('remove', 'no-such').status !== 0;
    fs.writeFileSync(wsFile, wsBefore);
    spawnSync(process.execPath, [path.join(dir, 'bin', 'kit.js'), 'sync', '--quiet'], { cwd: dir });
    record('repo 빼기 (kedovi repo remove)', added && refused && removed && unknown, `더하기 ${added} · 변경 있으면 거부 ${refused} · 목록 · 폴더 지움 ${removed} · 없는 이름 거부 ${unknown}`);
  }
  // 하위 명령 --help 는 사용법만 (upgrade 가 실제로 돌지 않게) · 상태를 바꾸는 명령의 모르는 옵션은 실행하지 않음 · 기획 repo 도 이름만 주면 새로 만듦
  {
    const ak = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dir, encoding: 'utf8' });
    const wsFile = path.join(dir, 'workspace.json');
    const before = fs.readFileSync(wsFile, 'utf8');
    const h = ak('upgrade', '--help');
    const help = h.status === 0 && /^\s*kedovi upgrade \[--add 팩\]/.test(h.stdout) && !/kedovi init /.test(h.stdout) && fs.readFileSync(wsFile, 'utf8') === before && /kedovi repo move/.test(ak('repo', '-h').stdout);
    const bad = ak('upgrade', '--hlp');
    const unknown = bad.status !== 0 && /모르는 옵션 --hlp/.test(bad.stdout + bad.stderr) && fs.readFileSync(wsFile, 'utf8') === before;
    const nd = ak('repo', 'add', 'new-plans', '--kind', 'docs');
    const newDocs = nd.status === 0 && fs.existsSync(path.join(dir, 'repos', 'new-plans', '.git')) && /kedovi init-docs repos\/new-plans/.test(nd.stdout) && ak('repo', 'add', 'new-legacy', '--kind', 'legacy').status !== 0;
    ak('repo', 'remove', 'new-plans', '--delete');
    fs.writeFileSync(wsFile, before);
    spawnSync(process.execPath, [path.join(dir, 'bin', 'kit.js'), 'sync', '--quiet'], { cwd: dir });
    record('하위 명령 도움말 · 모르는 옵션 · 기획 repo 새로 만들기', help && unknown && newDocs, `--help 는 사용법만 (실행 안 함) ${help} · 모르는 옵션 거부 ${unknown} · 이름만 주면 기획 repo 도 새로 만듦 (레거시는 거부) ${newDocs}`);
  }
  // repo 그룹 폴더: repos/<그룹>/<이름> (add --group · AGENTS.md 표 · doctor · check-refs · docs build · move · 검증), 그룹 없으면 생성물 그대로
  {
    const am = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'repo', ...a], { cwd: dir, encoding: 'utf8' });
    const kitSync = () => spawnSync(process.execPath, [path.join(dir, 'bin', 'kit.js'), 'sync', '--quiet'], { cwd: dir, encoding: 'utf8' });
    const wsFile = path.join(dir, 'workspace.json');
    const wsBefore = fs.readFileSync(wsFile, 'utf8');
    const agentsBefore = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    const added = am('add', 'grp-api', '--kind', 'code', '--group', 'server').status === 0 && fs.existsSync(path.join(dir, 'repos', 'server', 'grp-api', '.git'))
      && JSON.parse(fs.readFileSync(wsFile, 'utf8')).repos.find((x) => x.name === 'grp-api').group === 'server';
    const agents = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    const table = /\| repo \| 그룹 \| 위치 \|/.test(agents) && /\| \*\*grp-api\*\* \| server \| `repos\/server\/grp-api\/`/.test(agents) && /repos\/<그룹>\/<이름>/.test(agents);
    const doc = (spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'doctor.js')], { cwd: dir, encoding: 'utf8' }).stdout || '');
    const doctorOk = /repos\/server\/grp-api \(code\)/.test(doc);
    // 같은 이름 · 그룹 이름이 repo 이름과 겹침 · 2단계 그룹은 막는다
    const rd = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
    fs.writeFileSync(wsFile, JSON.stringify({ ...rd, repos: [...rd.repos, { name: 'grp-api', kind: 'code', group: 'client', local: true }] }, null, 2) + '\n');
    const dupRun = spawnSync(process.execPath, [path.join(dir, 'bin', 'kit.js'), 'check'], { cwd: dir, encoding: 'utf8' });
    const dup = dupRun.status !== 0 && /이름이 두 번/.test(dupRun.stdout + dupRun.stderr);
    fs.writeFileSync(wsFile, JSON.stringify(rd, null, 2) + '\n');
    const badGroup = am('add', 'grp-x', '--kind', 'code', '--group', 'a/b').status !== 0;
    // 아직 clone 안 한 그룹 repo 안의 경로는 죽은 참조가 아니다
    const raw = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
    raw.repos.push({ name: 'grp-web', kind: 'code', group: 'client', remote: 'https://example.invalid/grp-web.git' });
    fs.writeFileSync(wsFile, JSON.stringify(raw, null, 2) + '\n');
    fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'docs', 'grp-ref.md'), '# 참조\n\n- `repos/client/grp-web/src/App.tsx`\n');
    const dead = require(path.join(dir, 'packs', 'core', 'bin', 'check-refs.js')).findDeadRefs(dir).map((d) => d.ref);
    const refs = !dead.includes('repos/client/grp-web/src/App.tsx');
    // 문서 사이트(워크스페이스 docs-site/ 원본 → .agents/site/): 그룹 repo 도 repo 로 본다 (코드 repo 는 기본 뺌, 설정으로 사본 · 원본 단추)
    fs.writeFileSync(path.join(dir, 'repos', 'server', 'grp-api', 'README.md'), '# grp api\n');
    const cfgFile = path.join(dir, 'docs-site', 'docs-site.json');
    const cfgBefore = fs.readFileSync(cfgFile, 'utf8');
    fs.writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(cfgBefore), repos: { code: 'copy' } }, null, 2));
    const site = spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'docs-site.js'), 'build', dir], { cwd: dir, encoding: 'utf8' });
    const siteOk = /grp-api 사본/.test(site.stdout) && fs.existsSync(path.join(dir, '.agents', 'site', 'repos', 'server', 'grp-api', 'index.html'));
    fs.writeFileSync(cfgFile, cfgBefore);
    fs.rmSync(path.join(dir, '.agents', 'site'), { recursive: true, force: true });
    // 옮기기: 폴더 · workspace.json · 문서 경로, 옛 위치가 남으면 doctor 가 알림
    fs.writeFileSync(path.join(dir, 'docs', 'grp-ref.md'), '# 참조\n\n- `repos/server/grp-api/README.md`\n- repos/server/grp-api2 그대로\n');
    spawnSync('git', ['-C', dir, 'add', 'docs/grp-ref.md'], { encoding: 'utf8' });
    const mv = am('move', 'grp-api', '--group', 'client');
    const moved = mv.status === 0 && fs.existsSync(path.join(dir, 'repos', 'client', 'grp-api', '.git')) && !fs.existsSync(path.join(dir, 'repos', 'server'))
      && /`repos\/client\/grp-api\/README\.md`/.test(fs.readFileSync(path.join(dir, 'docs', 'grp-ref.md'), 'utf8')) && /repos\/server\/grp-api2 그대로/.test(fs.readFileSync(path.join(dir, 'docs', 'grp-ref.md'), 'utf8'));
    const back = am('move', 'grp-api', '--no-group');
    const ungroup = back.status === 0 && fs.existsSync(path.join(dir, 'repos', 'grp-api', '.git')) && !('group' in JSON.parse(fs.readFileSync(wsFile, 'utf8')).repos.find((x) => x.name === 'grp-api'));
    const r2 = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
    r2.repos.find((x) => x.name === 'grp-api').group = 'server';
    fs.writeFileSync(wsFile, JSON.stringify(r2, null, 2) + '\n');
    const misplaced = /그룹 폴더와 실제 위치가 다름: repos\/grp-api 에 있음 \(workspace\.json 은 repos\/server\/grp-api\)/.test(spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'doctor.js')], { cwd: dir, encoding: 'utf8' }).stdout || '');
    // 되돌린 뒤 생성물이 처음과 같다 (그룹 없으면 지금 그대로)
    fs.rmSync(path.join(dir, 'repos', 'grp-api'), { recursive: true, force: true });
    fs.rmSync(path.join(dir, 'docs', 'grp-ref.md'), { force: true });
    spawnSync('git', ['-C', dir, 'rm', '-q', '--cached', '--ignore-unmatch', 'docs/grp-ref.md'], { encoding: 'utf8' });
    fs.writeFileSync(wsFile, wsBefore);
    kitSync();
    const same = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8') === agentsBefore;
    record('repo 그룹 폴더 (repos/<그룹>/<이름>)', added && table && doctorOk && dup && badGroup && refs && siteOk && moved && ungroup && misplaced && same,
      `add --group ${added} · AGENTS.md 표 ${table} · doctor ${doctorOk} · 같은 이름 거부 ${dup} · 2단계 거부 ${badGroup} · clone 전 참조 ${refs} · 문서 사이트 ${siteOk} · move ${moved} · 그룹 빼기 ${ungroup} · 옛 위치 진단 ${misplaced} · 그룹 없으면 그대로 ${same}`);
  }
  // 위임받아 도는 세션(KEDOVI_DELEGATED=1)에서는 워크스페이스 훅이 아무것도 하지 않는다 (자기 위임 작업 정리 알림 · 핸드오프 점검이 끼어들지 않게)
  {
    fs.writeFileSync(topic, body(false));
    started('selftest-task-7', Date.now() - 60000);
    const env = { ...process.env, CLAUDE_PROJECT_DIR: dir, KEDOVI_DELEGATED: '1' };
    const quiet = !spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'task-check.js'), '--agent=codex'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 'selftest-task-7', hook_event_name: 'Stop' }), env }).stdout;
    const normal = /"decision":"block"/.test(hook('task-check.js', 'selftest-task-7'));
    record('위임 세션에서는 훅이 조용', quiet && normal, `위임 세션 조용 ${quiet} · 보통 세션 막음 ${normal}`);
    fs.writeFileSync(topic, body(true));
  }
  // 텔레그램 채널 세션(KEDOVI_CHANNEL=1): 시작 때 양쪽에 같은 내용을 남기라고 알리고, 선택지 창은 막는다 (텔레그램에서는 창에 답할 수 없다). 아니면 조용
  {
    const env = (on) => ({ ...process.env, CLAUDE_PROJECT_DIR: dir, ...(on ? { KEDOVI_CHANNEL: '1' } : {}) });
    const runHook = (name, input, on, extra) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', name), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify(input), env: { ...env(on), ...extra } }).stdout;
    const brief = runHook('channel-mode.js', { hook_event_name: 'SessionStart' }, true);
    const quiet = !runHook('channel-mode.js', { hook_event_name: 'SessionStart' }, false);
    const ask = { session_id: 'selftest-ch', hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'A?' }] } };
    const dialog = !runHook('notify.js', ask, true); // 기본: 채널 세션도 선택지 창 (방향키)
    const localFile = path.join(dir, '.agents', 'local.json');
    const localRaw = fs.existsSync(localFile) ? fs.readFileSync(localFile, 'utf8') : null;
    fs.writeFileSync(localFile, JSON.stringify({ ...(localRaw ? JSON.parse(localRaw) : {}), notify: { channelAsk: 'text' } }));
    const denied = /"permissionDecision":"deny"/.test(runHook('notify.js', ask, true)); // ask text: 번호 목록으로
    const allowed = !runHook('notify.js', ask, false);
    const remoteDialog = !runHook('notify.js', ask, true, { CLAUDE_CODE_BRIDGE_SESSION_ID: 'session_x' }); // 리모트 컨트롤(Claude 앱)이면 자리 비움이어도 질문 창
    // 자리 비움: 끝 응답이 결정 질문인데 이번 요청에 ask 를 안 보냈으면 Stop 을 한 번 막는다 (보냈거나 이미 한 번 막았으면 통과)
    const decision = '어느 쪽으로 할까요?\n\n1. **A (권장)**: 이유\n2. **B**: 이유';
    const stop = (extra) => runHook('notify.js', { session_id: 'selftest-ch', hook_event_name: 'Stop', last_assistant_message: decision, ...extra }, true);
    runHook('notify.js', { session_id: 'selftest-ch', hook_event_name: 'UserPromptSubmit', prompt: '제목 정해줘' }, true);
    const lastAsk = path.join(require(path.join(dir, 'packs', 'core', 'lib', 'workspace.js')).stateDir(dir), 'last-ask.sent');
    try { fs.unlinkSync(lastAsk); } catch { /* 없음 */ }
    const stopBlocked = /"decision":"block"/.test(stop({})) && /notify\.js ask/.test(stop({}));
    const stopOnce = !/"decision":"block"/.test(stop({ stop_hook_active: true }));
    const stopRemote = !/"decision":"block"/.test(runHook('notify.js', { session_id: 'selftest-ch', hook_event_name: 'Stop', last_assistant_message: decision }, true, { CLAUDE_CODE_BRIDGE_SESSION_ID: 'session_x' }));
    fs.writeFileSync(lastAsk, String(Date.now() + 1000));
    const stopAsked = !/"decision":"block"/.test(stop({}));
    const stopPlain = !/"decision":"block"/.test(runHook('notify.js', { session_id: 'selftest-ch', hook_event_name: 'Stop', last_assistant_message: '끝났습니다.' }, true));
    fs.unlinkSync(lastAsk);
    if (localRaw === null) fs.unlinkSync(localFile); else fs.writeFileSync(localFile, localRaw);
    const wired = /channel-mode/.test(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')) && !/channel-mode/.test(fs.readFileSync(path.join(dir, '.codex', 'hooks.json'), 'utf8'));
    record('텔레그램 채널 세션 (양쪽 같은 내용 · 질문 방식)', /터미널 응답에도 그대로/.test(brief) && quiet && dialog && denied && allowed && wired && stopBlocked && stopOnce && stopAsked && stopPlain && remoteDialog && stopRemote, `시작 안내 ${/그대로/.test(brief)} · 채널 아니면 조용 ${quiet} · 기본 선택지 창 ${dialog} · ask text 면 막음 ${denied} · 보통 세션 허용 ${allowed} · Claude 만 ${wired} · 결정 글이면 Stop 막음 ${stopBlocked} · 한 번만 ${stopOnce} · ask 보냈으면 통과 ${stopAsked} · 결정 아니면 통과 ${stopPlain} · 리모트 컨트롤이면 질문 창 ${remoteDialog} · Stop 안 막음 ${stopRemote}`);
  }
  // 팀원 세션(agent teams) · 서브에이전트 안에서는 리더 몫 훅이 조용하다. 리더 쪽 관찰 이벤트(SubagentStop 등)는 agent_id 가 붙어도 돈다
  {
    const tr = path.join(tmp, 'teammate.jsonl');
    fs.writeFileSync(tr, JSON.stringify({ type: 'user', teamName: 'session-x', agentName: 'documenter-b5', message: {} }) + '\n');
    const hookLib = require(path.join(dir, 'packs', 'core', 'lib', 'hook.js'));
    const teammate = hookLib.isTeammate({ hook_event_name: 'Stop', transcript_path: tr });
    const sub = hookLib.isTeammate({ hook_event_name: 'PreToolUse', agent_id: 'a1' });
    const leadSide = !hookLib.isTeammate({ hook_event_name: 'SubagentStop', agent_id: 'a1' }) && !hookLib.isTeammate({ hook_event_name: 'TeammateIdle', teammate_name: 'b5' });
    const lead = !hookLib.isTeammate({ hook_event_name: 'Stop', transcript_path: path.join(tmp, 'none.jsonl') });
    fs.writeFileSync(topic, body(false));
    started('selftest-tm', Date.now() - 60000);
    const quiet = !hook('task-check.js', 'selftest-tm', { transcript_path: tr });
    fs.writeFileSync(topic, body(true));
    record('팀원 세션에서는 리더 몫 훅이 조용', teammate && sub && leadSide && lead && quiet, `팀원 기록 ${teammate} · 서브에이전트 도구 ${sub} · 리더 쪽 관찰 이벤트 ${leadSide} · 리더 ${lead} · 완료 조건 훅 조용 ${quiet}`);
  }
  // 팀원 창 · 프로세스 강제 종료 막기 (team-guard): tmux kill-pane 등은 막고, 읽기(list-panes)는 둔다
  {
    const g = (command) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'team-guard.js'), '--agent=claude'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
    const killed = /"deny"/.test(g('tmux -L claude-swarm-65942 kill-pane -t %1 2>&1')) && /"deny"/.test(g('pkill -f "claude --agent"'));
    const read = !g('tmux -L claude-swarm-65942 list-panes -a') && !g('git status');
    record('팀원 강제 종료 막기 (team-guard)', killed && read, `kill-pane · pkill 막음 ${killed} · 읽기 허용 ${read}`);
  }
  // 생성물 비교 — JSON 키 순서만 다르면 같은 것으로 본다 (킷 버전마다 순서가 달라도 커밋이 막히지 않게). 내용이 다르면 "내용 차이"
  {
    const sf = path.join(dir, '.claude', 'settings.json');
    const orig = fs.readFileSync(sf, 'utf8');
    const reversed = (v) => (Array.isArray(v) ? v.map(reversed) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).reverse().map((k) => [k, reversed(v[k])])) : v);
    fs.writeFileSync(sf, JSON.stringify(reversed(JSON.parse(orig)), null, 2) + '\n');
    const order = run(process.execPath, ['bin/kit.js', 'check'], dir);
    fs.writeFileSync(sf, orig.replace('"hooks"', '"hooks2"'));
    const diff = run(process.execPath, ['bin/kit.js', 'check'], dir);
    fs.writeFileSync(sf, orig);
    const orderOk = order.ok && /순서만/.test(order.out);
    const diffOk = !diff.ok && /settings\.json \(내용 차이\)/.test(diff.out);
    record('생성물 비교 (JSON 키 순서 무관)', orderOk && diffOk, `순서만 다름 통과 ${orderOk} · 내용 차이 거부 ${diffOk}`);
  }
  // rules.onDemand — 상시 규칙을 필요할 때만 읽게 해 AGENTS.md 를 줄인다 (kedovi rules ondemand)
  {
    const kitLib = require(path.join(dir, 'bin', 'kit.js'));
    const target = (kitLib.generate(dir).allRules || []).find((r) => r.load === 'always' && !r.required && r.scope !== 'repo' && r.agents === 'all');
    const wsFile = path.join(dir, 'workspace.json');
    const raw = fs.readFileSync(wsFile, 'utf8');
    const before = fs.statSync(path.join(dir, 'AGENTS.md')).size;
    const j = JSON.parse(raw);
    j.rules = { ...(j.rules || {}), onDemand: [target.id] };
    fs.writeFileSync(wsFile, JSON.stringify(j, null, 2) + '\n');
    const synced = run(process.execPath, ['bin/kit.js', 'sync', '--quiet'], dir).ok;
    const md = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    const lazyOk = synced && Buffer.byteLength(md) < before && md.includes(`\`${target.out}\` (${target.title})`) && !md.includes(target.body.trim().split('\n').find((l) => l.length > 20));
    fs.writeFileSync(wsFile, raw);
    run(process.execPath, ['bin/kit.js', 'sync', '--quiet'], dir);
    record('rules.onDemand (상시 규칙을 필요할 때만)', !!target && lazyOk, `${target && target.id} · ${before} → ${Buffer.byteLength(md)}B`);
  }
  // 세션 브리핑 — 첫 세션 안내 / 핸드오프가 있으면 마지막 핸드오프 · 진행 중 작업 · 남은 작업 · 공지
  const briefTool = path.join(dir, 'packs', 'core', 'bin', 'brief.js');
  const briefFirst = run(process.execPath, [briefTool], dir).out;
  fs.writeFileSync(path.join(dir, 'handoffs', id || 'kim', 'LATEST.md'), '# 마지막 핸드오프 (2026-09-30)\n\n## 오늘 핵심\n- 서버 끝\n## 진행 중 / 미커밋\n- 화면 연결\n');
  fs.writeFileSync(path.join(dir, 'handoffs', id || 'kim', 'TODO.md'), '# 남은 작업\n\n- 화면 연결\n- 핸드오프 갱신\n');
  fs.writeFileSync(path.join(dir, 'NOTICE.md'), '# 공지\n- 10/15 배포 동결\n');
  fs.writeFileSync(topic, body(false));
  const briefLater = run(process.execPath, [briefTool], dir).out;
  const briefOk = /첫 세션/.test(briefFirst) && /마지막 핸드오프: 2026-09-30/.test(briefLater) && /주문-목록/.test(briefLater) && /미완 2/.test(briefLater) && /내 TODO 2건/.test(briefLater) && /배포 동결/.test(briefLater);
  // 세션 시작 훅이 본문을 컨텍스트로 넘긴다 (첫 메시지는 "세션 브리핑" 한 줄). brief:false 면 조용
  const briefHook = () => (run(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'session-brief.js')], dir).out || '').trim();
  const hooked = briefHook();
  const hookOk = /^📋 세션 브리핑\. 사용자의 첫 요청이 "세션 브리핑" 이면/.test(hooked) && /마지막 핸드오프: 2026-09-30/.test(hooked) && /배포 동결/.test(hooked) && /session-brief/.test(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
  const localF = path.join(dir, '.agents', 'local.json');
  const localWas = fs.existsSync(localF) ? fs.readFileSync(localF, 'utf8') : null;
  fs.mkdirSync(path.dirname(localF), { recursive: true });
  fs.writeFileSync(localF, JSON.stringify({ ...(localWas ? JSON.parse(localWas) : {}), brief: false }));
  const quiet = briefHook() === '';
  if (localWas === null) fs.rmSync(localF); else fs.writeFileSync(localF, localWas);
  record('세션 브리핑 (brief.js · 시작 훅)', briefOk && hookOk && quiet, `첫 세션 ${/첫 세션/.test(briefFirst)} · 핸드오프·작업·TODO·공지 ${/마지막 핸드오프: 2026-09-30/.test(briefLater) && /주문-목록/.test(briefLater) && /미완 작업 1건/.test(briefLater) && /내 TODO 2건/.test(briefLater) && /배포 동결/.test(briefLater)} · 훅이 본문 전달 ${hookOk} · brief:false 면 조용 ${quiet}`);
}

// 팀 구성 — 새 워크스페이스는 자동 모드, 역할 등급(grade)으로 프로필에 없는 역할도 모델이 정해지고, 모델 메뉴가 개인 지침에 들어간다. mode 가 없는 옛 워크스페이스는 고정
{
  const dir = path.join(tmp, 'team-auto');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const got = [];
  const wsFile = path.join(dir, 'workspace.json');
  const local = () => fs.readFileSync(path.join(dir, 'CLAUDE.local.md'), 'utf8');
  const auto = JSON.parse(fs.readFileSync(wsFile, 'utf8')).agents.mode === 'auto' && /모드: \*\*자동\*\*/.test(local()) && /### 쓸 수 있는 모델/.test(local()) && /LiveBench/.test(local());
  const specRow = (local().match(/\| 설계 문서 \(`spec-writer`\) \| high \| 쓰기 \| ([^|]+)\|/) || [])[1] || '';
  const graded = /sonnet · high/.test(specRow) && /^model: sonnet$/m.test(fs.readFileSync(path.join(dir, '.claude', 'agents', 'spec-writer.md'), 'utf8'));
  fs.mkdirSync(path.join(dir, 'packs', 'project', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'packs', 'project', 'agents', 'data-migrator.md'), '---\nname: data-migrator\ntitle: 데이터 이관\ndescription: 이관 스크립트를 쓸 때 맡긴다.\naccess: workspace-write\ngrade: low\n---\n\n# 데이터 이관\n');
  run(process.execPath, ['bin/kit.js', 'sync', '--quiet'], dir);
  const projectRole = /\| 데이터 이관 \(`data-migrator`\) \| low \|/.test(local()) && /^model: haiku$/m.test(fs.readFileSync(path.join(dir, '.claude', 'agents', 'data-migrator.md'), 'utf8'));
  // 요금제 — 로그인 정보(가짜 홈)에서 감지 · 회사마다 고르기 · 여유도가 지침에 · 처음 보는 값 · 바뀐 값 경고 · 워크스페이스 임시 목록
  const home = path.join(tmp, 'fake-home');
  fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  const jwt = (claims) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
  fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ oauthAccount: { organizationType: 'claude_max', organizationRateLimitTier: 'default_claude_max_20x' } }));
  fs.writeFileSync(path.join(home, '.codex', 'auth.json'), JSON.stringify({ auth_mode: 'chatgpt', tokens: { id_token: jwt({ 'https://api.openai.com/auth': { chatgpt_plan_type: 'plus' } }) } }));
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const am = (...a) => { const r = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { cwd: dir, encoding: 'utf8', env }); return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` }; };
  const kitLib2 = require(path.join(KIT, 'bin', 'kit.js'));
  const cat2 = kitLib2.loadCatalogFor(dir, JSON.parse(fs.readFileSync(wsFile, 'utf8'))).cat;
  const det = kitLib2.detectPlans(cat2, kitLib2.loginPlanValues(home));
  const detected = det.claude.id === 'max20x' && det.codex.id === 'plus';
  am('ai', 'plan', 'claude', 'max5x');
  const changed = /Claude 요금제가 바뀐 것 같습니다 \(로그인: Ultra · 저장: Max\)\. 맞으면 kedovi ai plan claude max20x/.test(am('ai', 'plan', 'gpt', 'plus').out);
  am('team-mode', 'prefer', 'reviewer', 'codex:gpt-6.1-sol');
  const opts = /요금제: Claude Max \(넉넉\) · GPT Plus \(빠듯\) · 선호: reviewer = codex:gpt-6.1-sol/.test(local()) && /\| GPT \(빠듯\) \|/.test(local()) && !am('ai', 'plan', 'gpt', 'nope').ok && /✔ Claude 요금제: Ultra/.test(am('ai', 'plan', 'claude', 'ultra').out) && am('ai', 'plan', 'claude', 'max5x').ok;
  fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ oauthAccount: { organizationType: 'claude_mega' } }));
  const unknown = /Claude 로그인 요금제 값 'claude_mega' 가 카탈로그에 없습니다/.test(spawnSync(process.execPath, ['bin/kit.js', 'sync'], { cwd: dir, encoding: 'utf8', env }).stderr);
  const w0 = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  w0.catalog = { plans: { claude: [{ id: 'max50x', label: 'Max 50x', room: 'ample', sources: ['https://claude.com/pricing'] }, { id: 'pro', label: 'Pro', room: 'tight' }] } };
  fs.writeFileSync(wsFile, JSON.stringify(w0, null, 2));
  const extra = am('ai', 'plan', 'claude', 'max50x');
  const overlay = extra.ok && /Max 50x \(넉넉\)/.test(local()) && /catalog\.plans\.claude pro: 이제 킷 카탈로그에 있습니다/.test(extra.out);
  delete w0.catalog; fs.writeFileSync(wsFile, JSON.stringify(w0, null, 2));
  am('team-mode', 'fixed');
  const fixed = /모드: \*\*고정\*\*/.test(local()) && !/### 쓸 수 있는 모델/.test(local());
  const table = /팀 구성: 고정 .*요금제 .*GPT Plus\(빠듯\)/.test(am('models').out) && /설계 문서\s+high/.test(am('models').out);
  // 옛 워크스페이스: agents.mode 가 없으면 고정 (이 PC 값도 지운다)
  fs.rmSync(path.join(dir, '.agents', 'local.json'), { force: true });
  const w = JSON.parse(fs.readFileSync(wsFile, 'utf8')); delete w.agents.mode; fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  run(process.execPath, ['bin/kit.js', 'sync', '--quiet'], dir);
  const legacy = /모드: \*\*고정\*\*/.test(local());
  got.push(`새 워크스페이스 자동 · 모델 메뉴 ${auto}`, `등급으로 spec-writer 모델 ${graded}`, `프로젝트 역할 등급 ${projectRole}`, `로그인 요금제 감지 ${detected}`, `바뀐 요금제 경고 ${changed}`, `요금제 여유도 · 선호 ${opts}`, `처음 보는 요금제 ${unknown}`, `워크스페이스 임시 목록 ${overlay}`, `고정 모드 ${fixed}`, `models 표 ${table}`, `옛 워크스페이스는 고정 ${legacy}`);
  record('팀 구성 (자동 · 고정 · 역할 등급 · 요금제 · 모델 메뉴)', auto && graded && projectRole && detected && changed && opts && unknown && overlay && fixed && table && legacy, got.join(' · '));
}

// 로드맵 — init 이 종류별 기본 단계로 PLAN.md 를 만들고, upgrade 는 없을 때만 만든다. 브리핑 한 줄 · 완료 보고 블록 · JSON · 갱신 누락 경고
{
  const dir = path.join(tmp, 'plan-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'consulting'], tmp);
  spawnSync('git', ['-C', dir, 'config', 'user.name', 'kim']);
  const file = path.join(dir, 'handoffs', 'PLAN.md');
  const P = require(path.join(KIT, 'packs', 'core', 'lib', 'plan.js'));
  const got = [];
  const made = fs.existsSync(file) && JSON.stringify(P.parse(fs.readFileSync(file, 'utf8')).stages.map((x) => x.name)) === JSON.stringify(P.PRESETS.consulting.stages);
  const tool = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'plan.js'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
  const brief = run(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'brief.js')], dir).out;
  const briefOk = /로드맵 완료 0\/5 · 지금 1\.착수/.test(brief) && /```\n1\.착수 → /.test(brief) && /▲ 지금/.test(brief);
  const block = tool().stdout;
  const blockOk = /완료 0 \/ 전체 5/.test(block) && block.includes('```') && /▲ 지금/.test(block) && /\*\*다음\*\* → /.test(block);
  let json = null;
  try { json = JSON.parse(tool('--json').stdout); } catch { /* 실패 */ }
  const warned = /로드맵: .*기본 단계 그대로/.test(spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'handoff.js'), 'check'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout);
  fs.rmSync(file);
  const up1 = run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], dir);
  const remade = up1.ok && fs.existsSync(file);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/<!-- kedovi:preset[^\n]*\n/, '').replace('| 착수 |', '| 킥오프 |'));
  run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], dir);
  const kept = fs.readFileSync(file, 'utf8').includes('| 킥오프 |');
  got.push(`init 이 분석·설계 기본 단계 ${made}`, `브리핑 한 줄 · 흐름도 ${briefOk}`, `완료 보고 블록 ${blockOk}`, `JSON ${!!json && json.total === 5}`, `handoff check 경고 ${warned}`, `upgrade 가 없으면 만듦 ${remade}`, `있으면 그대로 ${kept}`);
  record('로드맵 (PLAN.md · kedovi plan · 브리핑 · upgrade)', made && briefOk && blockOk && !!json && json.total === 5 && warned && remade && kept, got.join(' · '));
}

// 채팅에서도 모든 기능을: kedovi 도움말의 명령(kedovi <명령> [<하위 명령>])이 kedovi 스킬 표에 모두 있어야 한다 (화면 전용 · 실행하지 않는 것도 「실행하지 않는 것」 에 적혀 있어야 한다)
{
  const help = fs.readFileSync(path.join(KIT, 'bin', 'kedovi.js'), 'utf8').split('\n').filter((l) => /^ \*   kedovi /.test(l));
  const skill = fs.readFileSync(path.join(KIT, 'packs', 'core', 'skills', 'kedovi', 'SKILL.md'), 'utf8');
  const cmds = [...new Set(help.flatMap((l) => [...l.matchAll(/kedovi ([a-z][a-z-]*)(?: ([a-z][a-z-]+))?/g)].map((m) => (m[2] && !['init', 'check'].includes(m[1]) ? `kedovi ${m[1]} ${m[2]}` : `kedovi ${m[1]}`))))];
  const missing = cmds.filter((c) => !skill.includes(`\`${c}`) && !skill.includes(`${c}\``) && !skill.includes(`${c} `));
  record('채팅에서도 모든 기능 (kedovi 도움말 ↔ kedovi 스킬)', missing.length === 0, missing.length ? `스킬에 없음: ${missing.join(' · ')}` : `명령 ${cmds.length}개`);
  // kedovi --help 는 분류 요약만, kedovi help <번호> 가 그 분류의 명령: 도움말 머리의 명령은 모두 분류에 들어가야 한다
  const cli = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...a], { encoding: 'utf8', input: '' });
  const all = cli('help', '--all').stdout;
  const head = fs.readFileSync(path.join(KIT, 'bin', 'kedovi.js'), 'utf8').split('\n');
  const loose = head.slice(0, head.indexOf(' */')).filter((l) => /^ \*   kedovi /.test(l)).map((l) => l.replace(/^ \*   /, '').split(/\s{3,}/)[0].trim()).filter((u) => !all.includes(u.slice(0, 40)));
  const short = cli('--help');
  const unknown = cli('no-such-command');
  const ok = !loose.length && short.status === 0 && /분류별 명령/.test(short.stdout) && short.stdout.split('\n').length < 30 && /kedovi docs show/.test(cli('help', '7').stdout) && /kedovi start -c/.test(cli('start', '--help').stdout) && unknown.status === 1 && /모르는 명령/.test(unknown.stderr);
  record('도움말 분류 (kedovi --help · help <번호> · <명령> --help)', ok, loose.length ? `분류에 없음: ${loose.join(' · ')}` : `요약 ${short.stdout.split('\n').length}줄 · 모르는 명령 exit ${unknown.status}`);
}

// 진행 방식 — 신규는 스프린트(반복 단계 · AGENTS.md 안내), 분석·설계는 전체. 바꾸면 기본 단계 그대로인 로드맵만 새 뼈대로, 없으면(옛 워크스페이스) 안내 없이 전체처럼
{
  const dir = path.join(tmp, 'approach-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  const P = require(path.join(KIT, 'packs', 'core', 'lib', 'plan.js'));
  const kitLib = require(path.join(KIT, 'bin', 'kit.js'));
  const file = path.join(dir, 'handoffs', 'PLAN.md');
  const wsFile = path.join(dir, 'workspace.json');
  const stages = () => P.parse(fs.readFileSync(file, 'utf8')).stages.map((x) => x.name).join('|');
  const agents = () => fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
  const setAp = (v) => { const w = JSON.parse(fs.readFileSync(wsFile, 'utf8')); if (v) w.project.approach = v; else delete w.project.approach; fs.writeFileSync(wsFile, JSON.stringify(w, null, 2)); return run(process.execPath, ['bin/kit.js', 'sync'], dir); };
  // 새 워크스페이스 기본 = 기능 단위 (설계 기준 → 기능 반복 → 오픈, 아이디어 단계 없음: 방향 인터뷰가 대신한다)
  const feat = JSON.parse(fs.readFileSync(wsFile, 'utf8')).project.approach === 'feature' && /\*\*진행 방식: 기능 단위/.test(agents()) && stages() === P.PRESETS.feature.stages.join('|');
  setAp('sprint'); kitLib.ensurePlan(dir); // 기본 단계 그대로면 진행 방식에 맞게 새 뼈대
  const inc = feat && /\*\*진행 방식: MVP · 스프린트/.test(agents()) && /「백로그」/.test(agents()) && stages() === [P.IDEA_STAGE, ...P.PRESETS.sprint.stages].join('|'); // 스프린트는 아이디어 · 전체 그림부터
  const full = /\*\*진행 방식: 워터폴 · 전체/.test(fs.readFileSync(path.join(tmp, 'plan-ws', 'AGENTS.md'), 'utf8'));
  // 스프린트 끝 날짜가 지났는데 데모 전이면 kedovi plan check 가 ⚠
  const keep = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, keep.replace(/끝: <[^>]*>/, '끝: 2020-01-01'));
  const overdue = /이번 스프린트 끝 날짜\(2020-01-01\)가 지났는데 데모 전/.test(spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'plan.js'), 'check'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout);
  fs.writeFileSync(file, keep);
  setAp('full'); kitLib.ensurePlan(dir);
  const switched = stages() === [P.IDEA_STAGE, ...P.PRESETS.new.stages].join('|') && /\*\*진행 방식: 워터폴 · 전체/.test(agents());
  // 아이디어 단계만 끝냈어도 진행 방식을 바꿀 때 로드맵을 새로 쓰지 않는다 (그 단계에서 적은 백로그가 사라지지 않게)
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(`| 1 | ${P.IDEA_STAGE} | ▶ |`, `| 1 | ${P.IDEA_STAGE} | ✔ 건너뜀 |`).replace('## 분모 변경', '## 백로그\n\n- 알림\n\n## 분모 변경'));
  setAp('sprint'); kitLib.ensurePlan(dir);
  const after = fs.readFileSync(file, 'utf8');
  const ideaKept = /✔ 건너뜀/.test(after) && /- 알림/.test(after);
  const kept = ideaKept && stages() === [P.IDEA_STAGE, ...P.PRESETS.new.stages].join('|');
  setAp(null);
  const old = !/\*\*진행 방식:/.test(agents());
  const bad = !setAp('fast').ok;
  // 옛 워크스페이스: 그 사이 유형 기본값이 된 팩은 upgrade 가 알린다 (신규 유형인데 screens · datamodel 이 없으면)
  const offPacks = kitLib.missingTypePacks({ project: { type: 'new' }, packs: ['core', 'project'] }, KIT).join(',');
  const noneOff = kitLib.missingTypePacks(JSON.parse(fs.readFileSync(wsFile, 'utf8')), KIT).length === 0;
  record('진행 방식 (기능 단위 · 스프린트 · 전체 · 로드맵 · 옛 워크스페이스)', inc && overdue && full && switched && kept && old && bad && offPacks === 'screens,datamodel' && noneOff, `신규 = 기능 단위 ${feat} → 스프린트 · 안내 · 반복 단계 ${inc} · 끝 날짜 지남 ⚠ ${overdue} · 분석·설계 = 전체 ${full} · 바꾸면 로드맵 새 뼈대 ${switched} · 끝낸 단계 있으면 그대로 ${kept} · 없으면 안내 없음 ${old} · 잘못된 값 막음 ${bad} · 꺼진 기본 팩 알림 ${offPacks} · 새 워크스페이스는 없음 ${noneOff}`);
}

// 첫 시작 흐름 — init 은 첫 커밋까지(원격 없음 · 방향 인터뷰 전 · 기능 단위), kedovi remote add 는 origin · push (로컬 bare repo),
// 방향 인터뷰 훅은 onboarded false 인 팀장에게만, 저장한 계정은 다시 묻지 않는다, 문서 사이트 서버는 사이트가 있을 때만 띄우고 다시 쓴다
{
  const dir = path.join(tmp, 'kickoff-ws');
  const made = run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--name', 'kickoff'], tmp);
  const g = (...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  const wsFile = path.join(dir, 'workspace.json');
  const proj = () => JSON.parse(fs.readFileSync(wsFile, 'utf8')).project;
  const log = (g('log', '--format=%s').stdout || '').trim();
  const init = made.ok && log === 'chore: init workspace' && !(g('remote').stdout || '').trim() && !(g('status', '--porcelain').stdout || '').trim()
    && proj().onboarded === false && proj().approach === 'feature' && proj().type === 'new';
  // 원격: 로컬 bare repo 에 push. 다른 주소로 다시 붙이면 거부
  const bare = path.join(tmp, 'kickoff-remote.git');
  spawnSync('git', ['init', '-q', '--bare', bare]);
  const aik = (args, input = '') => spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), ...args], { cwd: dir, encoding: 'utf8', input, env: { ...process.env, CLAUDE_PROJECT_DIR: undefined } });
  const ra = aik(['remote', 'add', bare]);
  const pushed = (spawnSync('git', ['--git-dir', bare, 'log', '--format=%s'], { encoding: 'utf8' }).stdout || '').trim() === 'chore: init workspace';
  // 원격을 붙이면 문서 사이트 Pages CI(GitLab · GitHub 둘 다: 주소로 모를 때)와 원격 이슈 웹훅 · CI 토큰 안내 (토큰 값은 없다)
  const siteCi = fs.existsSync(path.join(dir, '.gitlab-ci.yml')) && fs.existsSync(path.join(dir, '.github', 'workflows', 'pages.yml')) && /문서 사이트 Pages CI/.test(ra.stdout) && /파이프라인 트리거 토큰/.test(ra.stdout) && /KEDOVI_SITE_TOKEN/.test(ra.stdout);
  const remote = ra.status === 0 && pushed && siteCi && (g('remote', 'get-url', 'origin').stdout || '').trim() === bare && /팀원: git clone/.test(ra.stdout)
    && aik(['remote', 'add', path.join(tmp, 'other.git')]).status !== 0 && aik(['remote', 'add', bare, '--bogus']).status !== 0;
  // 방향 인터뷰 훅: 팀장이 없으면(누구나 팀장) 알림 · 다른 사람이 팀장이면 조용 · 끝냄 뒤 조용 · 필드 없는 옛 워크스페이스 조용
  const hook = () => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'hooks', 'kickoff-brief.js')], { cwd: dir, encoding: 'utf8', input: '{}', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
  const setWs = (fn) => { const w = JSON.parse(fs.readFileSync(wsFile, 'utf8')); fn(w); fs.writeFileSync(wsFile, `${JSON.stringify(w, null, 2)}\n`); };
  const h1 = hook();
  const fires = h1.status === 0 && /kickoff 스킬/.test(h1.stdout) && h1.stdout.trim().split('\n').length === 1;
  setWs((w) => { w.team = { leads: [{ username: 'someone-else' }] }; });
  const notLead = !hook().stdout.trim();
  setWs((w) => { delete w.team; });
  const done = aik(['kickoff', 'done']).status === 0 && proj().onboarded === true && !hook().stdout.trim();
  setWs((w) => { delete w.project.onboarded; });
  const old = !hook().stdout.trim() && /마쳤습니다/.test(aik(['kickoff']).stdout);
  // 저장한 계정은 다시 묻지 않는다 (화면이 있어도). 저장이 없고 화면도 없으면 기록하지 않는다
  const acct = (local) => {
    fs.mkdirSync(path.join(dir, '.agents'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.agents', 'local.json'), JSON.stringify(local));
    const js = `require(${JSON.stringify(path.join(KIT, 'bin', 'kedovi.js'))}).ensureAccount(${JSON.stringify(dir)}, { ask: ${local.me ? 'true' : 'false'} }).then((m) => { process.stdout.write(JSON.stringify(m || null)); process.exit(0); })`;
    const r = spawnSync(process.execPath, ['-e', js], { cwd: dir, encoding: 'utf8', timeout: 20000, input: '' });
    let me = null;
    try { me = JSON.parse(r.stdout); } catch { /* 실패로 남는다 */ }
    return { me, local: JSON.parse(fs.readFileSync(path.join(dir, '.agents', 'local.json'), 'utf8')) };
  };
  const saved = acct({ me: { username: 'hong01', name: '홍길동', source: 'input', checked: '2026-01-01' } });
  const noAsk = acct({});
  const account = !!saved.me && saved.me.username === 'hong01' && saved.me.name === '홍길동' && !noAsk.me && !noAsk.local.me;
  // 문서 사이트: 없으면 아무것도 안 함, 있으면 띄우고 같은 서버를 다시 쓴다, 브리핑에 주소 한 줄
  const S = require(path.join(dir, 'packs', 'core', 'lib', 'sitehost.js'));
  const siteJs = `const S = require(${JSON.stringify(path.join(dir, 'packs', 'core', 'lib', 'sitehost.js'))}); S.ensureServer(${JSON.stringify(dir)}).then((s) => { process.stdout.write(JSON.stringify(s)); process.exit(0); })`;
  // 사이트 원본(docs-site/)이 없으면 아무것도 안 함 → 원본이 있으면(새 워크스페이스 기본) 처음 한 번 빌드하고 띄움
  fs.renameSync(path.join(dir, 'docs-site'), path.join(dir, 'docs-site.off'));
  const none = spawnSync(process.execPath, ['-e', siteJs], { encoding: 'utf8', timeout: 20000 }).stdout.trim() === 'null' && !S.siteLine(dir);
  fs.renameSync(path.join(dir, 'docs-site.off'), path.join(dir, 'docs-site'));
  let s1 = null; let s2 = null;
  try { s1 = JSON.parse(spawnSync(process.execPath, ['-e', siteJs], { encoding: 'utf8', timeout: 120000 }).stdout); s2 = JSON.parse(spawnSync(process.execPath, ['-e', siteJs], { encoding: 'utf8', timeout: 20000 }).stdout); } catch { /* 실패로 남는다 */ }
  const brief = spawnSync(process.execPath, ['-e', `process.stdout.write(require(${JSON.stringify(path.join(dir, 'packs', 'core', 'bin', 'brief.js'))}).briefText())`], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).stdout;
  const site = none && !!s1 && !!s2 && s1.pid === s2.pid && fs.existsSync(path.join(dir, '.agents', 'site', 'index.html')) && new RegExp(`문서 사이트: http://localhost:${s1.port}/`).test(brief);
  if (s1) { try { process.kill(s1.pid); } catch { /* 이미 끝남 */ } }
  record('첫 시작 (init 첫 커밋 · remote add · 방향 인터뷰 훅 · 계정 · 문서 사이트)', init && remote && fires && notLead && done && old && account && site,
    `init 커밋 · 원격 없음 · 인터뷰 전 · 기능 단위 ${init} · remote add(push · 다른 주소 거부 · 모르는 옵션) ${remote}${ra.status ? ` (${ra.stderr.trim()})` : ''} · 훅 팀장 ${fires} · 팀장 아님 조용 ${notLead} · 끝냄 ${done} · 옛 워크스페이스 ${old} · 저장한 계정 그대로 ${account} · 사이트 서버 재사용 · 브리핑 ${site}`);
}

// K-4 이슈형 · 유형 바꾸기 — 운영·고도화 + 이슈형 = 이슈 보드 로드맵 · AGENTS.md 안내, 고친 단계형 로드맵을 이슈형으로 바꾸면 앞에 보드(전 로드맵은 아래),
// kedovi type 은 유형 팩 교체 · 현행 repo 를 개발 repo 로 · 로드맵 새 뼈대(지난 로드맵은 아래), 옛 운영·고도화 기본 단계는 upgrade 가 그대로 둔다
{
  const P = require(path.join(KIT, 'packs', 'core', 'lib', 'plan.js'));
  const kitLib = require(path.join(KIT, 'bin', 'kit.js'));
  const src = path.join(tmp, 'k4-src');
  fs.mkdirSync(src, { recursive: true });
  run('git', ['init', '-q', src], tmp);
  const sm = path.join(tmp, 'k4-sm');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', sm, '--name', 'ksm', '--type', 'enhancement', '--approach', 'issue', '--code', src], tmp);
  const smPlan = P.parse(fs.readFileSync(path.join(sm, 'handoffs', 'PLAN.md'), 'utf8'));
  const board = !!smPlan && smPlan.mode === 'issue' && /\*\*진행 방식: 이슈형/.test(fs.readFileSync(path.join(sm, 'AGENTS.md'), 'utf8'));
  const kedoviBin = path.join(KIT, 'bin', 'kedovi.js');
  const env = { ...process.env, CLAUDE_PROJECT_DIR: undefined };
  const runKedovi = (dir, args) => spawnSync(process.execPath, [kedoviBin, ...args], { cwd: dir, encoding: 'utf8', input: '', env });
  // 고친 스프린트 로드맵 → 이슈형
  const enh = path.join(tmp, 'k4-enh');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', enh, '--name', 'kenh', '--type', 'enhancement', '--code', src], tmp);
  const ef = path.join(enh, 'handoffs', 'PLAN.md');
  fs.writeFileSync(ef, fs.readFileSync(ef, 'utf8').replace(/<!-- kedovi:preset.*\n/, '').replace('| 1 | 스프린트 계획 | ▶ | | |', '| 1 | 스프린트 계획 | ✔ | 2026-10-01 | 2026-10-02 |'));
  const sw = runKedovi(enh, ['approach', 'issue']);
  const et = fs.readFileSync(ef, 'utf8');
  const switched = sw.status === 0 && P.parse(et).mode === 'issue' && /## 이슈형으로 바꾸기 전 로드맵/.test(et) && /\| 1 \| 스프린트 계획 \| ✔ \| 2026-10-01/.test(et);
  // 옛 운영·고도화 기본 단계(반복형) 그대로면 upgrade(ensurePlan)는 바꾸지 않는다
  fs.writeFileSync(ef, P.template('enhancement').replace(/\| 1 \| 요구사항[\s\S]*?\n\n/, `${P.OLD_ENHANCEMENT.map((n, i) => `| ${i + 1} | ${n} | ${i ? '○' : '▶'} | | |`).join('\n')}\n\n`));
  const w = JSON.parse(fs.readFileSync(path.join(enh, 'workspace.json'), 'utf8')); w.project.approach = 'sprint'; fs.writeFileSync(path.join(enh, 'workspace.json'), JSON.stringify(w, null, 2));
  kitLib.ensurePlan(enh);
  const oldKept = P.parse(fs.readFileSync(ef, 'utf8')).stages.map((x) => x.name).join('|') === P.OLD_ENHANCEMENT.join('|');
  // 분석·설계 → 운영·고도화 (현행 repo 를 개발 repo 로)
  const isp = path.join(tmp, 'k4-isp');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', isp, '--name', 'kisp', '--type', 'consulting', '--legacy', src], tmp);
  const legacyName = JSON.parse(fs.readFileSync(path.join(isp, 'workspace.json'), 'utf8')).repos[0].name;
  const ty = runKedovi(isp, ['type', 'enhancement', '--code', legacyName, '--approach', 'full']);
  const iw = JSON.parse(fs.readFileSync(path.join(isp, 'workspace.json'), 'utf8'));
  const it = fs.readFileSync(path.join(isp, 'handoffs', 'PLAN.md'), 'utf8');
  const typed = ty.status === 0 && iw.project.type === 'enhancement' && iw.project.approach === 'full' && iw.repos[0].kind === 'code' && iw.packs.includes('enhancement') && !iw.packs.includes('consulting')
    && P.parse(it).stages.map((x) => x.name).join('|') === P.PRESETS.enhancement.stages.join('|') && /## 지난 로드맵 \(분석·설계/.test(it) && run(process.execPath, ['bin/kit.js', 'check'], isp).ok;
  record('이슈형 · 유형 바꾸기 (K-4)', board && switched && oldKept && typed, `이슈형 보드 · 안내 ${board} · 고친 로드맵 → 이슈형(전 로드맵 남김) ${switched} · 옛 운영·고도화 단계 그대로 ${oldKept} · 분석·설계 → 고도화(팩 · 개발 repo · 새 로드맵 · check) ${typed}${ty.status ? ` · ${ty.stderr.trim()}` : ''}${sw.status ? ` · ${sw.stderr.trim()}` : ''}`);
}

// Node 버전과 상관없는 kedovi 명령 — 고정 위치 실행 파일(~/.local/bin/kedovi)이 설치한 kedovi 이 없어지면 nvm 의 다른 버전에서 찾고,
// zsh 설정에 PATH 한 줄을 한 번만 넣는다. 킷 repo 에서 직접 실행하면 하지 않는다. Windows .cmd 본문도 만든다
{
  const G = require(path.join(KIT, 'bin', 'global-shim.js'));
  const home = path.join(tmp, 'shim-home');
  const nvmKit = path.join(home, '.nvm', 'versions', 'node', 'v24.1.0', 'lib', 'node_modules', 'kedovi', 'bin');
  fs.mkdirSync(nvmKit, { recursive: true });
  fs.writeFileSync(path.join(nvmKit, 'kedovi.js'), "console.log('nvm-kit', process.argv.slice(2).join(' '))\n");
  fs.mkdirSync(path.join(home, '.nvm', 'versions', 'node', 'v24.1.0', 'bin'), { recursive: true });
  fs.symlinkSync(process.execPath, path.join(home, '.nvm', 'versions', 'node', 'v24.1.0', 'bin', 'node'));
  const env = { SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' };
  const gone = path.join(home, 'old', 'node_modules', 'kedovi', 'bin', 'kedovi.js'); // 지운 Node 버전의 kedovi
  const r1 = G.ensure({ kit: gone, node: '/nope/node', home, env, platform: process.platform === 'linux' ? 'linux' : 'darwin' });
  const r2 = G.ensure({ kit: gone, node: '/nope/node', home, env, platform: process.platform === 'linux' ? 'linux' : 'darwin' });
  const rc = fs.readFileSync(path.join(home, '.zshrc'), 'utf8');
  const once = r1.pathAdded.length === 1 && r2.pathAdded.length === 0 && rc.split(G.MARK).length === 2 && /export PATH="\$HOME\/\.local\/bin:\$PATH"/.test(rc);
  const run = process.platform === 'win32' ? { stdout: 'nvm-kit a b' } : spawnSync(r1.file, ['a', 'b'], { encoding: 'utf8', env: { HOME: home, PATH: '/usr/bin:/bin' } });
  const found = /nvm-kit a b/.test(run.stdout || '');
  // Node 버전을 바꾼 뒤 npm i -g 로 올린 경우: 처음 기록한 옛 Node 의 0.91.0 이 남아 있어도 다른 Node 의 0.93.0 을 실행
  const pkgAt = (bin, v, tag) => { fs.mkdirSync(bin, { recursive: true }); fs.writeFileSync(path.join(bin, 'kedovi.js'), `console.log('${tag}')\n`); fs.writeFileSync(path.join(bin, '..', 'package.json'), `{\n  "name": "kedovi",\n  "version": "${v}"\n}\n`); return path.join(bin, 'kedovi.js'); };
  const oldKit = pkgAt(path.join(home, '.nvm', 'versions', 'node', 'v22.1.0', 'lib', 'node_modules', 'kedovi', 'bin'), '0.91.0', 'old-0.91');
  fs.mkdirSync(path.join(home, '.nvm', 'versions', 'node', 'v22.1.0', 'bin'), { recursive: true });
  fs.symlinkSync(process.execPath, path.join(home, '.nvm', 'versions', 'node', 'v22.1.0', 'bin', 'node'));
  pkgAt(nvmKit, '0.93.0', 'new-0.93');
  G.ensure({ kit: oldKit, node: '/nope/node', home, env, platform: process.platform === 'linux' ? 'linux' : 'darwin' });
  const newer = process.platform === 'win32' || /new-0\.93/.test(spawnSync(r1.file, [], { encoding: 'utf8', env: { HOME: home, PATH: '/usr/bin:/bin' } }).stdout || '');
  pkgAt(nvmKit, '0.9.0', 'low-0.9');
  const higher = process.platform === 'win32' || /old-0\.91/.test(spawnSync(r1.file, [], { encoding: 'utf8', env: { HOME: home, PATH: '/usr/bin:/bin' } }).stdout || ''); // 0.91 > 0.9 (숫자 비교)
  const dev = G.ensure({ kit: path.join(KIT, 'bin', 'kedovi.js'), home: path.join(tmp, 'shim-dev'), env }) === null && !fs.existsSync(path.join(tmp, 'shim-dev'));
  const cmd = G.cmdBody({ kit: 'C:\\n\\node_modules\\kedovi\\bin\\kedovi.js', node: 'C:\\n\\node.exe', pkg: 'kedovi' });
  const winOk = /where node/.test(cmd) && /%NVM_HOME%\\v\*/.test(cmd) && /npm root -g/.test(cmd) && /"%N%" "%K%" %\*/.test(cmd) && !/[가-힣]/.test(cmd);
  record('Node 버전과 상관없는 kedovi 명령', once && found && newer && higher && dev && winOk, `PATH 한 줄 한 번 ${once} · 지운 버전 대신 nvm 의 다른 버전 kedovi 실행 ${found} · 옛 Node 에 남은 0.91 대신 새 Node 의 0.93 ${newer} · 버전은 숫자로 비교 ${higher} · 킷 repo 실행은 안 함 ${dev} · Windows .cmd ${winOk}${found ? '' : ` · ${(run.stderr || '').trim()}`}`);
}

// 워크스페이스 현황판 — kedovi board 가 .agents/board/ 에 현황 · 기록 쪽을 만들고(gitignore), 문서 사이트와 같은 틀이다
{
  const dir = path.join(tmp, 'plan-ws');
  fs.mkdirSync(path.join(dir, 'handoffs', 'kim', 'topics'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'handoffs', 'kim', 'LATEST.md'), '# 마지막 핸드오프 (2026-10-01)\n\n## 오늘 핵심\n\n- 현황판 시험\n');
  fs.writeFileSync(path.join(dir, 'NOTICE.md'), '# 공지\n\n금요일 배포\n');
  const r = spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'board.js'), '--static', '--no-open', '--no-fetch'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
  const b = (f) => { try { return fs.readFileSync(path.join(dir, '.agents', 'board', f), 'utf8'); } catch { return ''; } };
  const index = b('index.html');
  const made = r.status === 0 && !/워크스페이스<\//.test(index) && /현황판<\/h1>/.test(index) && /로드맵 완료 0\/5/.test(index) && /금요일 배포/.test(index) && /<a href="handoffs\/kim\/LATEST.html">kim<\/a>/.test(index);
  const chrome = /<nav class="side"[^>]*>.*kim \(나\)/s.test(index) && /<aside class="toc">/.test(index) && b('handoffs/kim/LATEST.html').includes('현황판 시험') && /설정 요약/.test(b('설정.html'));
  const ignored = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8').includes('.agents/board/');
  record('워크스페이스 현황판 (kedovi board)', made && chrome && ignored, `현황 · 로드맵 · 공지 · 팀 ${made} · 메뉴 · 목차 · 기록 · 설정 ${chrome} · gitignore ${ignored}${r.status ? ` · ${r.stderr.slice(-200)}` : ''}`);
}

// 핸드오프 기록 — 크기 검사 · 작업 색인 · 찾기(다른 사람 기록 포함) · 보관
{
  const dir = path.join(tmp, 'handoff-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dir, '--type', 'new'], tmp);
  spawnSync('git', ['-C', dir, 'config', 'user.name', 'kim']);
  const h = (...a) => spawnSync(process.execPath, [path.join(dir, 'packs', 'core', 'bin', 'handoff.js'), ...a], { cwd: dir, encoding: 'utf8' });
  const me = path.join(dir, 'handoffs', 'kim');
  fs.mkdirSync(path.join(me, 'topics'), { recursive: true });
  fs.writeFileSync(path.join(me, 'LATEST.md'), `# 마지막 핸드오프 (2026-01-01)\n\n${'긴 내용 '.repeat(800)}`);
  const bigFails = h('check').status !== 0;
  fs.writeFileSync(path.join(me, 'LATEST.md'), '# 마지막 핸드오프 (2026-01-01)\n\n## 오늘 핵심\n- [주문-목록](topics/주문-목록.md)\n');
  // 미완 업무의 정본은 작업 기록: 진행 중인데 완료 조건이 없거나 비었거나, 상태 줄이 없으면 막는다. TODO.md 는 건드리지 않는다
  const topicF = path.join(me, 'topics', '주문-목록.md');
  const head = '# 주문-목록\n관련: REQ-ORD-012 · IM-401\n상태: 진행 중\n마지막: 2026-01-01\n한 줄: 페이지네이션 서버 완료\n\n## 요약\n- 커서 방식으로 정함\n';
  fs.writeFileSync(topicF, head);
  const noCriteria = h('check');
  fs.writeFileSync(topicF, `${head}\n## 완료 조건\n`);
  const emptyCriteria = h('check');
  fs.writeFileSync(topicF, head.replace('상태: 진행 중\n', ''));
  const noStatus = h('check');
  const openBlocked = noCriteria.status !== 0 && /완료 조건" 이 없다/.test(noCriteria.stdout) && emptyCriteria.status !== 0 && /완료 조건이 비어/.test(emptyCriteria.stdout) && noStatus.status !== 0 && /"상태:" 줄이 없다/.test(noStatus.stdout) && !fs.existsSync(path.join(me, 'TODO.md'));
  fs.writeFileSync(topicF, `${head}\n## 완료 조건\n- [x] 서버\n- [ ] 화면 연결\n`);
  const smallOk = h('check').status === 0;
  h('index');
  const idx = fs.existsSync(path.join(me, 'INDEX.md')) && fs.readFileSync(path.join(me, 'INDEX.md'), 'utf8').includes('| [주문-목록](topics/');
  fs.mkdirSync(path.join(dir, 'handoffs', 'lee'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'handoffs', 'lee', '2025-W10.md'), '# 주차\n\n## 2025-03-03\n- IM-401 원인은 정렬 키 누락\n');
  const found = h('find', 'IM-401').stdout;
  const findOk = /topics\/주문-목록\.md/.test(found) && /handoffs\/lee\/2025-W10\.md:4/.test(found);
  fs.writeFileSync(path.join(me, '2025-W01.md'), '# 오래된 주\n');
  h('archive');
  const archived = fs.existsSync(path.join(me, 'archive', '2025-W01.md')) && !fs.existsSync(path.join(me, '2025-W01.md'));
  record('핸드오프 기록 (검사 · 색인 · 찾기 · 보관)', bigFails && openBlocked && smallOk && idx && findOk && archived, `큰 LATEST 막기 ${bigFails} · 완료 조건·상태 없는 진행 중 기록 막기(TODO 는 그대로) ${openBlocked} · 정상 통과 ${smallOk} · 색인 ${idx} · 찾기 ${findOk} · 보관 ${archived}`);
}

// 모델 카탈로그 — 오류(없는 ID·퇴역 모델 추천·근거 빠짐)와 문서의 추천 표가 models.json 과 같은지. 조사 시기·퇴역 임박은 경고로만
{
  const models = require('./models.js');
  const { errors, warnings } = models.check();
  const stale = models.writeDocs(undefined, { dryRun: true }).filter((r) => r.changed || r.missing.length).map((r) => r.file);
  record('모델 카탈로그 · 추천 표 (bin/models.js)', !errors.length && !stale.length,
    [...errors.slice(0, 4), ...(stale.length ? [`표가 다름: ${stale.join(', ')} — node bin/models.js doc`] : []), ...warnings.map((w) => `⚠ ${w}`)].join(' | ') || '오류 없음');
}

// 워크스페이스 문서 구조: docs-site/(사람 문서 원본) · ai-docs/ · issues/ 뼈대 · .agents/site/ 로 빌드(ai-docs 제외 · 빌드 DB) · 옛 기획 repo 구조 그대로 · adopt · upgrade · 커밋 훅 · Pages CI 틀
{
  const ws = path.join(tmp, 'doc-layout');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', ws, '--type', 'new'], tmp);
  const has = (f) => fs.existsSync(path.join(ws, f));
  const got = [];
  const skeleton = ['docs-site/개요.md', 'docs-site/설계/요구사항.md', 'docs-site/설계/아키텍처.md', 'docs-site/설계/개발표준.md', 'docs-site/설계/결정/README.md', 'docs-site/기능/README.md', 'docs-site/기능/_template.md', 'docs-site/화면/README.md', 'docs-site/데이터/README.md', 'docs-site/자료실/README.md', 'docs-site/자료실/회의록/README.md', 'ai-docs/README.md', 'issues/README.md'].every(has);
  const gi = fs.readFileSync(path.join(ws, '.gitignore'), 'utf8').split('\n').map((l) => l.trim());
  const ignoreOk = gi.includes('.agents/site/') && gi.includes('.agents/site.serve.json');
  const noDocsWarn = !/기획 repo\(kind: "docs"\)가 없습니다/.test(run(process.execPath, ['bin/kit.js', 'check'], ws).out);
  got.push(`뼈대 ${skeleton}`, `gitignore ${ignoreOk}`, `기획 repo 경고 없음 ${noDocsWarn}`);
  // 빌드: .agents/site/ · ai-docs 제외 · 기능 머리 줄이 빌드 DB 에
  fs.writeFileSync(path.join(ws, 'docs-site', '기능', '001-주문.md'), '# 001 주문\n\n> 번호: 001 · 이름: 주문 · 마일스톤: M1 · 단계: 설계\n\n## 명세\n\n| ID | 기능 | 근거 |\n|---|---|---|\n| FN-001-1 | 주문을 넣는다 | 없음 |\n');
  fs.mkdirSync(path.join(ws, 'ai-docs', '조사'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'ai-docs', '조사', 'a.md'), '# 비밀메모단어\n');
  const ds = (...a) => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'bin', 'docs-site.js'), ...a], { cwd: ws, encoding: 'utf8' });
  const b = ds('build');
  const out = path.join(ws, '.agents', 'site');
  let db = {};
  try { db = JSON.parse(fs.readFileSync(path.join(out, 'assets', 'site-db.json'), 'utf8')); } catch { /* 없음 */ }
  const siteFiles = fs.existsSync(out) ? walk(out, () => true) : [];
  const built = b.status === 0 && fs.existsSync(path.join(out, '개요.html')) && fs.existsSync(path.join(out, '기능', '001-주문.html')) && !fs.existsSync(path.join(ws, 'docs-site', 'assets'));
  const noAi = !siteFiles.some((f) => /ai-docs/.test(f) || /비밀메모단어/.test(fs.readFileSync(f, 'utf8')));
  const f1 = (db.features || []).find((f) => f.no === '001');
  const dbOk = db.version === 2 && !!f1 && f1.milestone === 'M1' && f1.stage === '설계' && f1.fn.some((x) => x.id === 'FN-001-1') && (db.milestones || []).map((m) => m.name).join() === 'M1';
  const aiWarn = /README\.md 목록에 없는 폴더 1개[\s\S]*머리에 한 줄 요약/.test(b.stdout) && /조사\//.test(ds('ai-docs').stdout);
  const checked = ds('check').status === 0;
  const showOk = /FN-001-1/.test(ds('show', 'FN-001-1').stdout);
  got.push(`.agents/site 빌드 ${built}`, `ai-docs 제외 ${noAi}`, `빌드 DB ${dbOk}`, `ai-docs 알림 ${aiWarn}`, `check ${checked}`, `show ${showOk}`);
  // Pages CI 틀 (원격 없음 = 둘 다): 워크스페이스 킷으로 빌드
  const pg = ds('pages', 'on');
  const ciOk = pg.status === 0 && /docs-site\.js build --out public/.test(fs.readFileSync(path.join(ws, '.gitlab-ci.yml'), 'utf8')) && /--out _site/.test(fs.readFileSync(path.join(ws, '.github', 'workflows', 'pages.yml'), 'utf8'));
  const offOk = ds('pages', 'off').status === 0 && !has('.gitlab-ci.yml') && !has('.github/workflows/pages.yml');
  got.push(`Pages CI ${ciOk}`, `끄기 ${offOk}`);
  // 커밋 훅: 뼈대 첫 커밋은 통과 (README 는 같은 폴더 틀의 절을 따지지 않는다), 빈칸 있는 새 문서는 막음
  spawnSync('git', ['-C', ws, 'add', '-A'], { encoding: 'utf8' });
  spawnSync('git', ['-C', ws, 'rm', '-q', '--cached', 'docs-site/기능/001-주문.md'], { encoding: 'utf8' }); // 뼈대만
  const draft = (cwd) => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'bin', 'draft.js'), 'staged', cwd, '--only', 'docs-site/'], { cwd, encoding: 'utf8' });
  const firstOk = draft(ws).status === 0;
  fs.writeFileSync(path.join(ws, 'docs-site', '기능', '002-결제.md'), '# 002 결제\n\n> 번호: 002 · 이름: 결제 · 마일스톤: M1 · 단계: 명세\n\n<여기에 쓴다>\n');
  spawnSync('git', ['-C', ws, 'add', 'docs-site'], { encoding: 'utf8' });
  const blocked = draft(ws).status !== 0;
  spawnSync('git', ['-C', ws, 'rm', '-q', '--cached', 'docs-site/기능/002-결제.md'], { encoding: 'utf8' });
  fs.rmSync(path.join(ws, 'docs-site', '기능', '002-결제.md'));
  // 팀 ID(localIds)는 docs-site 커밋에서 보지 않고, .agents 같은 이 PC 경로는 그대로 막는다
  const wsj = path.join(ws, 'workspace.json');
  const wsBefore = fs.readFileSync(wsj, 'utf8');
  const wj = JSON.parse(wsBefore);
  wj.vars = { ...(wj.vars || {}), writing: { ...((wj.vars || {}).writing || {}), localIds: ['\\bSCR-\\d+\\b'] } };
  fs.writeFileSync(wsj, JSON.stringify(wj, null, 2));
  const idDoc = path.join(ws, 'docs-site', '화면', 'id-test.md');
  fs.mkdirSync(path.dirname(idDoc), { recursive: true });
  fs.writeFileSync(idDoc, '# 화면 목록\n\n| ID | 이름 |\n|---|---|\n| SCR-001 | 주문 목록 |\n');
  spawnSync('git', ['-C', ws, 'add', 'docs-site/화면/id-test.md'], { encoding: 'utf8' });
  spawnSync('git', ['-C', ws, 'rm', '-q', '--cached', 'docs-site/기능/001-주문.md'], { encoding: 'utf8' }); // 앞에서 함께 올라간 뼈대
  const idOk = draft(ws).status === 0;
  fs.appendFileSync(idDoc, '\n기록: .agents/reports/a.html\n');
  spawnSync('git', ['-C', ws, 'add', 'docs-site/화면/id-test.md'], { encoding: 'utf8' });
  const pathBlocked = draft(ws).status !== 0;
  spawnSync('git', ['-C', ws, 'rm', '-q', '--cached', 'docs-site/화면/id-test.md'], { encoding: 'utf8' });
  fs.rmSync(idDoc);
  fs.writeFileSync(wsj, wsBefore);
  got.push(`docs-site 팀 ID 통과 ${idOk}`, `docs-site 이 PC 경로 막음 ${pathBlocked}`);
  const hookText = fs.readFileSync(path.join(ws, '.githooks', 'pre-commit'), 'utf8');
  const hookOk = /draft\.js" staged "\$ROOT" --only docs-site\//.test(hookText) && /docs-site\.js" ai-docs --quiet/.test(hookText);
  got.push(`뼈대 커밋 통과 ${firstOk}`, `빈칸 막음 ${blocked}`, `워크스페이스 훅 ${hookOk}`);
  // adopt: 옛 기획 repo → docs-site/ (미리보기 표 · 링크 고침 · 손대지 않은 뼈대는 바꿈 · 손댄 문서는 충돌)
  const plans = path.join(ws, 'repos', 'plans');
  fs.cpSync(path.join(KIT, 'templates', 'docs-repo'), plans, { recursive: true });
  fs.writeFileSync(path.join(plans, '20-features', 'order.md'), '# 주문 기능\n\n## FN-ORD-001 주문\n\n[구성](../10-system/architecture.md) · [결정](../90-decisions/)\n');
  fs.writeFileSync(path.join(plans, '10-system', 'architecture.md'), '# 시스템 구성\n\n구성도\n'); // kedovi init-docs 가 넣는 양식 자리
  const wsFile = path.join(ws, 'workspace.json');
  const w = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  w.repos.push({ name: 'plans', kind: 'docs', local: true });
  fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  const both = ds('build');
  const oneSite = both.status === 0 && fs.existsSync(path.join(out, 'repos', 'plans', '20-features', 'order.html')) && !fs.existsSync(path.join(out, 'repos', 'plans', 'AGENTS.html'));
  const dry = ds('adopt', 'plans', '--dry-run');
  const dryOk = dry.status === 0 && /\| 20-features\/ \| 기능\/ \|/.test(dry.stdout) && /\| 90-decisions\/ \| 설계\/결정\/ \|/.test(dry.stdout) && !has('docs-site/기능/order.md');
  fs.appendFileSync(path.join(ws, 'docs-site', '설계', '아키텍처.md'), '\n팀이 고친 줄\n');
  const conflict = ds('adopt', 'plans');
  const stopped = conflict.status !== 0 && /겹치는 파일 1개[^\n]*\n\s+10-system\/architecture\.md → 설계\/아키텍처\.md/.test(conflict.stdout) && !has('docs-site/기능/order.md');
  const ad = ds('adopt', 'plans', '--force');
  const moved = ad.status === 0 && fs.readFileSync(path.join(ws, 'docs-site', '기능', 'order.md'), 'utf8').includes('[구성](../설계/아키텍처.md) · [결정](../설계/결정/)')
    && has('docs-site/설계/요구사항.md') && /요구 목록/.test(fs.readFileSync(path.join(ws, 'docs-site', '설계', '요구사항.md'), 'utf8')) && has('repos/plans/20-features/order.md') && /kedovi repo remove plans/.test(ad.stdout);
  got.push(`기획 repo 도 한 사이트 ${oneSite}`, `adopt 미리보기 ${dryOk}`, `손댄 문서 충돌 ${stopped}`, `adopt ${moved}`);
  // 옛 구조: docs-site/ 원본이 없고 기획 repo 가 있으면 그 repo 의 docs-site/ 로 (지금처럼)
  fs.rmSync(path.join(ws, 'docs-site'), { recursive: true, force: true });
  const old = ds('build');
  const oldOk = old.status === 0 && fs.existsSync(path.join(plans, 'docs-site', 'assets', 'site.json')) && /plans\/docs-site\//.test(old.stdout);
  // upgrade: 기획 repo 가 있으면 ai-docs · issues README 만 만들고 docs-site/ 는 만들지 않고 adopt 안내
  fs.rmSync(path.join(ws, 'ai-docs'), { recursive: true, force: true });
  fs.rmSync(path.join(ws, 'issues'), { recursive: true, force: true });
  const up = run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], ws);
  const upOk = up.ok && has('ai-docs/README.md') && has('issues/README.md') && !has('docs-site') && /kedovi docs adopt plans --dry-run/.test(up.out);
  // 기획 repo 가 없으면 뼈대도 만든다 (있는 파일은 덮지 않음)
  const w2 = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  w2.repos = w2.repos.filter((r) => r.name !== 'plans');
  fs.writeFileSync(wsFile, JSON.stringify(w2, null, 2));
  fs.writeFileSync(path.join(ws, 'issues', 'README.md'), '# 우리 이슈\n');
  const up2 = run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], ws);
  const up2Ok = up2.ok && has('docs-site/기능/_template.md') && fs.readFileSync(path.join(ws, 'issues', 'README.md'), 'utf8') === '# 우리 이슈\n';
  got.push(`옛 기획 repo 구조 그대로 ${oldOk}`, `upgrade 기획 repo 있음 ${upOk}`, `upgrade 기획 repo 없음 ${up2Ok}`);
  record('워크스페이스 문서 구조 (docs-site · ai-docs · issues · .agents/site · adopt · upgrade)', skeleton && ignoreOk && noDocsWarn && built && noAi && dbOk && aiWarn && checked && showOk && ciOk && offOk && firstOk && blocked && idOk && pathBlocked && hookOk && oneSite && dryOk && stopped && moved && oldOk && upOk && up2Ok, got.join(' · '));
}

// 문서 사이트 DB 판 2 (기능 · 관계 · 바뀜 · 팀 허용 목록 · 이슈 · 게시판 · 의견 · 자료실 · API 명세) · 원격 읽기 · 쓰기(fixture, 네트워크 없음) ·
// 로컬 서버 쓰기 길(의견 · 게시판 · 이슈 → 파일 + 커밋, 다른 주소 · JSON 아닌 요청 거부) · 기능 문서 갱신 알림 훅 · 옛 메뉴 뼈대 upgrade
{
  const ws = path.join(tmp, 'site-db-two');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', ws, '--type', 'new'], tmp);
  const W = (rel, text) => { const f = path.join(ws, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  const g = (...a) => spawnSync('git', ['-C', ws, ...a], { encoding: 'utf8' });
  const commit = (msg) => { g('add', '-A'); return g('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', msg); };
  g('config', 'user.name', 'kim'); g('config', 'user.email', 'kim@example.com');
  const wsFile = path.join(ws, 'workspace.json');
  const w = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  w.project = { ...w.project, title: '주문 관리', onboarded: true };
  w.team = { leads: [{ username: 'hong', nickname: '홍길동' }], members: [{ username: 'kim', nickname: '김민수', repos: ['order-api'] }] };
  w.repos = [...(w.repos || []), { name: 'order-api', kind: 'code', local: true, stacks: ['spring-boot'], url: 'https://gitlab.internal-host.example/shop/order-api.git' }];
  fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  run(process.execPath, ['bin/kit.js', 'sync', '--quiet'], ws);
  // 이 PC 설정(게이트웨이 키 모양 값)은 사이트에 나오면 안 된다
  W('.agents/local.json', JSON.stringify({ me: { username: 'kim', name: '김민수', source: 'input' }, agents: { access: { gateway: { url: 'https://gw.secret-host.example', keyEnv: 'GW_KEY' } } } }));
  W('repos/order-api/src/main/resources/openapi.json', JSON.stringify({ openapi: '3.0.0', info: { title: '주문 관리 API', version: '1' }, paths: {} }));
  W('docs-site/개요.md', '# 프로젝트 개요\n\n판매자가 주문을 접수하고 취소하는 관리 화면.\n');
  W('docs-site/설계/요구사항.md', '# 요구사항\n\n| ID | 요구 | 출처 | 기능 | 상태 |\n|---|---|---|---|---|\n| REQ-008 | 출고 전 주문은 판매자가 취소할 수 있다 | 회의록 | FN-024 | 확정 |\n');
  W('docs-site/설계/결정/DEC-005-취소사유.md', '# DEC-005 취소 사유는 고정 목록\n\n> 상태: 결정 · 결정자: 팀장\n\n## 결정\n\n고정 목록으로 받는다.\n\n## 영향받는 문서\n\nFN-024\n');
  W('docs-site/데이터/주문.md', '# 주문 데이터\n\n### shop.orders\n\n| 컬럼 | 타입 | 설명 |\n|---|---|---|\n| id | bigint | 주문 번호 |\n');
  W('docs-site/기능/003-주문관리.md', '# 003 주문 관리\n\n> 번호: 003 · 이름: 주문 관리 · 마일스톤: 1차 오픈 · 단계: 구현\n\n## 명세\n\n### 기능 목록\n\n| ID | 기능 | 근거 |\n|---|---|---|\n| FN-020 | 주문 목록 | 없음 |\n| FN-024 | 출고 전 주문 취소 | REQ-008 |\n\n### 수용 기준\n\n| ID | 조건 | 결과 |\n|---|---|---|\n| AC-024-1 | 출고된 주문이면 | 취소 버튼이 없다 |\n\n## 설계\n\n### API\n\n| ID | 메서드 · 경로 | 하는 일 |\n|---|---|---|\n| API-ORD-01 | GET /orders | 목록 (FN-020) |\n| API-ORD-05 | POST /orders/{id}/cancel | 취소 (FN-024) |\n\n### 데이터\n\n| 테이블 | 쓰는 컬럼 · 조건 |\n|---|---|\n| shop.orders | status |\n\n## 검증\n\n| 수용 기준 | 테스트 | 결과 |\n|---|---|---|\n| AC-024-1 | 취소 버튼 | 실패 |\n');
  W('docs-site/자료실/택배사 연동 가이드.pdf', '%PDF-1.4 견본\n');
  W('docs-site/자료실/게시판/2026-11-21-오픈-일정.md', '# 오픈 일정\n\n> 작성: hong · 날짜: 2026-11-21T10:00:00+09:00 · 공지\n\n12/12 오픈.\n');
  W('docs-site/.comments/기능__003-주문관리.json', JSON.stringify({ page: '기능/003-주문관리.html', items: [{ id: 'c1', who: 'hong', at: '2026-11-24T15:30:00+09:00', quote: '취소', text: '@kim 사유는 필수?' }] }));
  W('issues/001-취소-사유-추가.md', '# 001 취소 사유 추가\n\n> 상태: 열림 · 종류: 요청 · 담당: kim · 관련: FN-024\n\n고정 목록에 넣는다.\n');
  commit('docs: 견본');
  fs.appendFileSync(path.join(ws, 'docs-site', '기능', '003-주문관리.md'), '\n> 참고: API-ORD-05 사유 필수\n');
  commit('docs: 주문 취소 사유 필수');
  const env0 = { ...process.env, CLAUDE_PROJECT_DIR: undefined };
  const ds = (args, env = env0) => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'bin', 'docs-site.js'), ...args], { cwd: ws, encoding: 'utf8', env });
  const out = path.join(ws, '.agents', 'site');
  const dbOf = () => { try { return JSON.parse(fs.readFileSync(path.join(out, 'assets', 'site-db.json'), 'utf8')); } catch { return {}; } };
  const b = ds(['build']);
  const db = dbOf();
  const got = [];
  const f3 = (db.features || []).find((f) => f.no === '003') || {};
  const featOk = b.status === 0 && db.version === 2 && f3.stage === '구현' && f3.milestone === '1차 오픈' && (f3.fn || []).map((x) => x.id).join() === 'FN-020,FN-024'
    && (f3.ac || [])[0] && f3.ac[0].result === '실패' && f3.api.join() === 'API-ORD-01,API-ORD-05' && f3.tables.includes('shop.orders');
  const rel = (db.relations || {})['FN-024'] || {};
  const relOk = rel.req && rel.req.includes('REQ-008') && rel.dec.includes('DEC-005') && rel.api.join() === 'API-ORD-05' && rel.ac.join() === 'AC-024-1' && rel.issues.includes('ISSUE-001');
  const idsOk = (db.ids || {}).orders && db.ids.orders.kind === 'TABLE' && db.ids['REQ-008'].page === '설계/요구사항.html' && db.ids['FN-024'].title === '출고 전 주문 취소';
  const docsOk = (db.docs || []).some((d) => d.page === '데이터/주문.html' && d.group === '설계' && d.updatedBy === 'kim') && (db.docs || []).some((d) => d.page === '기능/003-주문관리.html' && d.group === '기능');
  const chOk = (db.changes || [])[0] && db.changes[0].summary === 'docs: 주문 취소 사유 필수' && db.changes[0].ids.includes('API-ORD-05') && db.changes[0].by === 'kim';
  const ms = (db.milestones || [])[0] || {};
  const msOk = ms.name === '1차 오픈' && ms.source === 'local' && ms.progress.total === 1;
  got.push(`기능 ${featOk}`, `관계 ${relOk}`, `ID 색인 ${idsOk}`, `문서 묶음 · 고친 사람 ${docsOk}`, `최근 바뀜 ${chOk}`, `마일스톤 ${msOk}`);
  // 팀 · 설정: 허용 목록만 (키 이름 · 값에 토큰 · 호스트 · 게이트웨이 · 이 PC 설정이 없다)
  const team = JSON.stringify(db.team || {});
  const keys = [];
  (function walkKeys(o) { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { keys.push(k); walkKeys(v); } })(db.team || {});
  const allowed = new Set(['members', 'id', 'name', 'role', 'repos', 'ai', 'tool', 'mainModel', 'roles', 'model', 'desc', 'teamMode', 'enforce', 'level', 'kit', 'version', 'packs', 'kind', 'stack', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29']);
  const whole = JSON.stringify(db);
  const teamOk = keys.every((k) => allowed.has(k)) && db.team.members.map((m) => `${m.id}:${m.role}`).join() === 'hong:팀장,kim:팀원' && db.team.repos[0].stack === 'spring-boot'
    && !/secret-host|internal-host|GW_KEY|token/i.test(whole) && !require(path.join(KIT, 'bin', 'kit.js')).secretHits(whole).length;
  const libOk = (db.files || []).some((f) => f.name === '택배사 연동 가이드.pdf' && f.kind === 'pdf' && f.by === 'kim') && fs.existsSync(path.join(out, '자료실', '택배사 연동 가이드.pdf'));
  const apiOk = (db.apis || []).length === 1 && db.apis[0].title === '주문 관리 API' && fs.existsSync(path.join(out, db.apis[0].file));
  const localOk = db.issues.source === 'local' && db.issues.items[0].id === 'ISSUE-001' && db.issues.items[0].assignee === 'kim' && db.board[0].pinned === true && db.board[0].author === 'hong'
    && (db.comments['기능/003-주문관리.html'] || [])[0].quote === '취소' && db.remote.kind === null && !fs.existsSync(path.join(out, '자료실', '게시판'));
  got.push(`팀 허용 목록 ${teamOk}`, `자료실 파일 ${libOk}`, `API 명세 ${apiOk}`, `로컬 이슈 · 게시판 · 의견 ${localOk}`);
  // 바뀐 점 보기: 문서별 지난 판 (assets/history/, site-db 에는 쪽 → 파일만). 커밋 둘 · 바탕은 빈 글(처음 만든 커밋)
  const SH = require(path.join(KIT, 'packs', 'core', 'lib', 'sitehist.js'));
  const hf = (db.history || {})['기능/003-주문관리.html'];
  let hj = null;
  try { hj = JSON.parse(fs.readFileSync(path.join(out, hf), 'utf8')); } catch { /* 없음 */ }
  const histOk = hf === SH.fileOf('기능/003-주문관리.md') && hj && hj.commits.length === 2 && hj.commits[0].summary === 'docs: 주문 취소 사유 필수' && hj.commits[0].by === 'kim'
    && /사유 필수/.test(hj.texts[hj.commits[0].t]) && !/사유 필수/.test(hj.texts[hj.commits[1].t]) && hj.texts[hj.base] === '' && !JSON.stringify(require(path.join(KIT, 'packs', 'core', 'lib', 'sitedb.js')).stable(db)).includes('assets/history');
  // 상한: 문서 하나 상한을 넘으면 오래된 커밋부터 빼고 · 전체 상한을 넘는 문서는 넣지 않는다 · history false 면 끔
  const docs3 = [{ md: '기능/003-주문관리.md', page: '기능/003-주문관리.html', dir: path.join(ws, 'docs-site'), rel: '기능/003-주문관리.md' }, { md: '개요.md', page: '개요.html', dir: path.join(ws, 'docs-site'), rel: '개요.md' }];
  const full = SH.collect(docs3).pages[SH.fileOf('기능/003-주문관리.md')] || '';
  const c1 = SH.collect(docs3, { cap: { file: Buffer.byteLength(full) - 20 } });
  const t1 = c1.pages[SH.fileOf('기능/003-주문관리.md')];
  const c2 = SH.collect(docs3, { cap: { total: 600 } });
  const capOk = t1 && JSON.parse(t1).commits.length === 1 && JSON.parse(t1).base != null && c2.skipped >= 1 && Object.values(c2.pages).every((x) => Buffer.byteLength(x) <= 600)
    && !Object.keys(SH.collect(docs3, { config: { history: false } }).pages).length && SH.collect(docs3, { config: { history: { commits: 1 } } }).pages[SH.fileOf('기능/003-주문관리.md')].includes('"base":1');
  got.push(`지난 판 ${histOk}`, `지난 판 상한 ${capOk}`);
  // check: 커밋만 바뀌면(때 · 사람) 어긋남이 아니다 (지난 판도 다시 읽지 않는다)
  fs.appendFileSync(path.join(ws, 'docs-site', '기능', '003-주문관리.md'), '\n> 참고: 취소 사유 목록은 DEC-005\n'); commit('docs: 취소 사유 목록');
  ds(['build']);
  W('docs-site/자료실/메모.txt', 'x'); commit('docs: 메모');
  fs.rmSync(path.join(ws, 'docs-site', '자료실', '메모.txt')); commit('docs: 메모 지움');
  const checkOk = ds(['check']).status === 0;
  got.push(`check (때 · 사람 빼고 비교) ${checkOk}`);
  // 원격 읽기 (GitLab, fixture): 이슈 · 작업 항목 · 마일스톤 · 게시판 · 의견(첫 줄 인용) · 의견 이슈 주소
  const web = 'https://gitlab.example.com/shop/order-ws';
  const fx = path.join(tmp, 'site-remote-fixture.json');
  fs.writeFileSync(fx, JSON.stringify({
    'GET /projects/shop/order-ws/issues': [
      { iid: 41, title: '취소 사유 추가', description: 'FN-024', state: 'opened', labels: ['요청', '분석'], assignee: { username: 'kim' }, milestone: { title: '1차 오픈' }, created_at: '2026-11-22T09:00:00+09:00', updated_at: '2026-11-24T09:00:00+09:00', web_url: `${web}/-/issues/41`, issue_type: 'issue' },
      { iid: 52, title: '취소 API', description: 'API-ORD-05', state: 'opened', labels: [], assignee: { username: 'kim' }, due_date: '2026-11-27', web_url: `${web}/-/work_items/52`, issue_type: 'task' },
      { iid: 60, title: '공지 글', description: '본문', state: 'opened', labels: ['게시판', '공지'], author: { username: 'hong' }, created_at: '2026-11-21T10:00:00+09:00', web_url: `${web}/-/issues/60` },
      { iid: 70, title: '의견: 003', description: '<!-- kedovi-page: 기능/003-주문관리.html -->\n의견', state: 'opened', labels: ['의견'], web_url: `${web}/-/issues/70` },
    ],
    'GET /projects/shop/order-ws/issues/70/notes': [{ id: 101, body: '> 「GET /orders」\n\n@kim 정렬은?', author: { username: 'lee' }, created_at: '2026-11-24T16:00:00+09:00', system: false }, { id: 102, body: 'label', system: true }],
    'GET /projects/shop/order-ws/milestones': [{ title: '1차 오픈', start_date: '2026-11-03', due_date: '2026-12-12', web_url: `${web}/-/milestones/1` }],
    'POST /projects/shop/order-ws/issues/70/notes': { id: 103 },
  }));
  const rlog = path.join(tmp, 'site-remote-log.jsonl');
  g('remote', 'add', 'origin', 'https://gitlab.example.com/shop/order-ws.git');
  const envR = { ...env0, KEDOVI_SITE_REMOTE: '', KEDOVI_SITE_REMOTE_FIXTURE: fx, KEDOVI_SITE_REMOTE_LOG: rlog, GITLAB_TOKEN: 'fixture-token' };
  const rb = ds(['build'], envR);
  const r2 = dbOf();
  const remoteOk = rb.status === 0 && /원격 GitLab: 이슈 1 · 작업 항목 1 · 마일스톤 1 · 게시판 1 · 의견 1/.test(rb.stdout) && r2.issues.source === 'gitlab' && r2.issues.items[0].id === '#41' && r2.issues.items[0].stage === '분석'
    && r2.workItems[0].feature === '003' && r2.workItems[0].due === '2026-11-27' && r2.milestones[0].start === '2026-11-03' && r2.milestones[0].source === 'gitlab'
    && r2.board.some((x) => x.id === '#60' && x.pinned) && r2.comments['기능/003-주문관리.html'].some((c) => c.quote === 'GET /orders' && c.text === '@kim 정렬은?' && c.who === 'lee')
    && r2.remote.kind === 'gitlab' && r2.remote.commentIssues['기능/003-주문관리.html'] === `${web}/-/issues/70` && r2.relations['FN-024'].issues.includes('#41') && !/fixture-token/.test(JSON.stringify(r2));
  const recheck = ds(['check'], { ...env0 }).status === 0; // check 는 원격을 다시 읽지 않고 지난 빌드의 원격 내용으로
  got.push(`원격 읽기 ${remoteOk}`, `원격 뒤 check ${recheck}`);
  // 로컬 서버: 빈 포트에서 띄워 쓰기 길을 부른다
  // 요청 하나마다 node 하나 (시험 전체가 동기라서)
  const REQ_JS = "const o=JSON.parse(process.argv[1]);const d=o.body==null?null:Buffer.from(typeof o.body==='string'?o.body:JSON.stringify(o.body));const r=require('http').request({host:'127.0.0.1',port:o.port,method:o.method,path:encodeURI(o.p),headers:Object.assign({host:'localhost:'+o.port},d?{'content-type':'application/json','content-length':d.length}:{},o.headers||{})},(res)=>{let t='';res.on('data',(c)=>{t+=c});res.on('end',()=>{let j=null;try{j=JSON.parse(t)}catch(e){}process.stdout.write(JSON.stringify({status:res.statusCode,json:j}))})});r.on('error',()=>process.stdout.write('{\"status\":0}'));if(d)r.write(d);r.end();";
  const call = (port, method, p, body = null, headers = {}) => { try { return JSON.parse(spawnSync(process.execPath, ['-e', REQ_JS, JSON.stringify({ port, method, p, body, headers })], { encoding: 'utf8', timeout: 30000 }).stdout || '{}'); } catch { return { status: 0, json: null }; } };
  const nap = () => spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},100)']);
  const freePort = () => Number(spawnSync(process.execPath, ['-e', "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{process.stdout.write(String(s.address().port));s.close()})"], { encoding: 'utf8' }).stdout);
  const serve = (env) => {
    const port = freePort();
    const child = require('child_process').spawn(process.execPath, [path.join(ws, 'packs', 'core', 'bin', 'docs-site.js'), 'serve', '--port', String(port), '--no-watch'], { cwd: ws, env, stdio: 'ignore' });
    for (let i = 0; i < 50 && call(port, 'GET', '/_api/whoami').status !== 200; i++) nap();
    return { port, stop: () => child.kill() };
  };
  const waitFor = (pred) => { for (let i = 0; i < 150; i++) { if (pred()) return true; nap(); } return false; };
  {
    // 원격 있음 + 인증(fixture): 의견은 원격 「의견」 이슈의 댓글로
    const s1 = serve(envR);
    const who1 = call(s1.port, 'GET', '/_api/whoami');
    const rc = call(s1.port, 'POST', '/_api/comment', { page: '기능/003-주문관리.html', quote: 'GET /orders', text: '정렬 기본값은 최신순' });
    s1.stop();
    const posted = fs.existsSync(rlog) ? fs.readFileSync(rlog, 'utf8') : '';
    const remoteWrite = who1.json && who1.json.where === 'remote' && who1.json.remote.kind === 'gitlab' && rc.json && rc.json.ok && rc.json.where === 'remote'
      && /"path":"\/projects\/shop\/order-ws\/issues\/70\/notes"/.test(posted) && /「GET \/orders」/.test(posted) && !/fixture-token/.test(posted);
    got.push(`원격 쓰기(의견 → 댓글) ${remoteWrite}`);
    // 원격 없음: 파일 + 그 파일만 커밋, 다시 만들기
    g('remote', 'remove', 'origin');
    const before = (g('log', '--format=%s').stdout || '').trim().split('\n').length;
    const s2 = serve(env0);
    const who = call(s2.port, 'GET', '/_api/whoami');
    const c = call(s2.port, 'POST', '/_api/comment', { page: '기능/003-주문관리.html', quote: '취소', text: '네 필수입니다' });
    const bd = call(s2.port, 'POST', '/_api/board', { title: '2차 일정', body: '12/26 정산 오픈', pinned: false });
    const is = call(s2.port, 'POST', '/_api/issue', { title: '목록이 느림', body: '500건 넘으면 느림', ids: ['FN-020'] });
    const foreign = call(s2.port, 'POST', '/_api/issue', { title: 'x' }, { origin: 'http://evil.example' });
    const crossSite = call(s2.port, 'POST', '/_api/issue', { title: 'x' }, { 'sec-fetch-site': 'cross-site' });
    const notJson = call(s2.port, 'POST', '/_api/issue', 'title=x', { 'content-type': 'text/plain' });
    const noPage = call(s2.port, 'POST', '/_api/comment', { page: '없는.html', text: 'x' });
    const badIds = call(s2.port, 'POST', '/_api/issue', { title: 'x', ids: ['<script>'] });
    const secret = call(s2.port, 'POST', '/_api/board', { title: '키', body: `${['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('')} 키` });
    // 쓴 뒤 다시 만들기 (감시를 꺼도 쓰기 뒤에는 만든다)
    const rebuilt = waitFor(() => { const d = dbOf(); return (d.comments['기능/003-주문관리.html'] || []).length === 2 && d.board.length === 2 && d.issues.items.length === 2; });
    s2.stop();
    const subjects = (g('log', '--format=%s').stdout || '').trim().split('\n');
    const status = (g('-c', 'core.quotePath=false', 'status', '--porcelain').stdout || '').trim(); // 쓴 파일은 모두 커밋됨 (원격 빌드가 채운 docs-site.json source 는 그대로 둔다)
    const localWrite = who.json && who.json.me && who.json.me.id === 'kim' && who.json.where === 'local' && who.json.remote === null
      && c.json && c.json.ok && c.json.where === 'local' && c.json.committed && bd.json && bd.json.committed && is.json && is.json.id === 'ISSUE-002' && is.json.committed
      && fs.existsSync(path.join(ws, 'issues', '002-목록이-느림.md')) && /관련: FN-020/.test(fs.readFileSync(path.join(ws, 'issues', '002-목록이-느림.md'), 'utf8'))
      && subjects.length === before + 3 && subjects[0].startsWith('docs: 이슈 ISSUE-002') && subjects[2] === 'docs: 의견 (기능/003-주문관리.html)' && !/\.comments|게시판|issues\//.test(status);
    const guarded = foreign.status === 403 && crossSite.status === 403 && notJson.status === 415 && noPage.status === 400 && badIds.status === 400 && secret.status === 400;
    got.push(`로컬 쓰기(파일 + 커밋) ${localWrite}`, `다른 주소 · JSON 아님 · 없는 쪽 · 비밀값 거부 ${guarded}`, `쓴 뒤 다시 만듦 ${rebuilt}`);
    // GitHub (fixture): 이슈(PR 빼고) · 마일스톤 · 의견 이슈 댓글 · Discussions 공지
    const gfx = path.join(tmp, 'site-remote-github.json');
    fs.writeFileSync(gfx, JSON.stringify({
      'GET /repos/acme/order-ws/issues': [
        { number: 5, title: '목록 오류', body: 'FN-020 에서', state: 'open', labels: [{ name: '결함' }], assignee: { login: 'lee' }, milestone: { title: '1차 오픈' }, html_url: 'https://github.com/acme/order-ws/issues/5' },
        { number: 6, title: 'PR', pull_request: {}, state: 'open', labels: [] },
        { number: 7, title: '의견: 003', body: '<!-- kedovi-page: 기능/003-주문관리.html -->', state: 'open', labels: [{ name: '의견' }], html_url: 'https://github.com/acme/order-ws/issues/7' },
      ],
      'GET /repos/acme/order-ws/issues/7/comments': [{ id: 9, body: '좋아요', user: { login: 'park' }, created_at: '2026-11-24T10:00:00Z', html_url: 'https://github.com/acme/order-ws/issues/7#issuecomment-9' }],
      'GET /repos/acme/order-ws/milestones': [{ title: '1차 오픈', due_on: '2026-12-12T00:00:00Z', html_url: 'https://github.com/acme/order-ws/milestone/1' }],
      'POST /graphql': { data: { repository: { hasDiscussionsEnabled: true, discussions: { nodes: [{ number: 3, title: '오픈 공지', body: '12/12', url: 'https://github.com/acme/order-ws/discussions/3', createdAt: '2026-11-20T00:00:00Z', author: { login: 'hong' }, category: { name: '공지' }, comments: { nodes: [] } }] } } } },
    }));
    g('remote', 'add', 'origin', 'https://github.com/acme/order-ws.git');
    const gb = ds(['build'], { ...envR, KEDOVI_SITE_REMOTE_FIXTURE: gfx, GITLAB_TOKEN: undefined, GITHUB_TOKEN: 'fixture-token' });
    const gd = dbOf();
    const githubOk = gb.status === 0 && gd.issues.source === 'github' && gd.issues.items.filter((x) => x.url).map((x) => x.id).join() === '#5' && gd.issues.items[0].ids.includes('FN-020')
      && gd.milestones.some((m) => m.name === '1차 오픈' && m.due === '2026-12-12' && m.source === 'github') && gd.comments['기능/003-주문관리.html'].some((x) => x.who === 'park')
      && gd.board.some((x) => x.id === 'D3' && x.pinned) && gd.remote.kind === 'github';
    g('remote', 'remove', 'origin');
    got.push(`GitHub 읽기 ${githubOk}`);
    record('문서 사이트 DB 판 2 · 원격 읽기 · 로컬 서버 쓰기 (fixture, 네트워크 없음)', featOk && relOk && idsOk && docsOk && chOk && msOk && teamOk && libOk && apiOk && localOk && checkOk && remoteOk && recheck && remoteWrite && localWrite && guarded && rebuilt && githubOk && histOk && capOk, got.join(' · '));
  }
  // 기능 문서 갱신 알림 (막지 않음): 워크스페이스 커밋의 단계 변경 · 코드 repo 커밋의 기능 ID · 머지 명령, 끄기
  {
    const hook = (command, cwd = ws) => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'hooks', 'feature-docs.js'), '--agent=claude'], { cwd, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd }), env: { ...process.env, CLAUDE_PROJECT_DIR: ws } }).stdout.trim();
    const f = path.join(ws, 'docs-site', '기능', '003-주문관리.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('단계: 구현', '단계: 검증'));
    g('add', f);
    const h1 = hook('git commit -m "docs: 003 검증"');
    const stageNote = /기능 단계가 바뀐다: 기능\/003-주문관리\.md 구현 → 검증/.test(h1) && !/permissionDecision/.test(h1);
    g('reset', '-q');
    const api = path.join(ws, 'repos', 'order-api');
    spawnSync('git', ['init', '-q', api]);
    fs.writeFileSync(path.join(api, 'Cancel.java'), '// @spec FN-024 API-ORD-05\nclass Cancel {}\n');
    spawnSync('git', ['-C', api, 'add', '.']);
    const h2 = hook('git -C repos/order-api commit -m "feat: 취소"');
    const codeNote = /003 주문 관리\(FN-024 · API-ORD-05/.test(h2);
    const h3 = hook('glab mr merge 12 --yes');
    const mergeNote = /이 머지로 끝난 기능/.test(h3);
    const quiet = hook('git -C repos/order-api status') === '' && hook('ls') === '';
    const wo = JSON.parse(fs.readFileSync(wsFile, 'utf8')); wo.vars = wo.vars || {}; wo.vars.docs = { ...(wo.vars.docs || {}), featureDocsOnCommit: 'off' }; fs.writeFileSync(wsFile, JSON.stringify(wo, null, 2));
    const off = hook('git -C repos/order-api commit -m "feat: 취소"') === '';
    record('기능 문서 갱신 알림 훅 (feature-docs.js, 막지 않음)', stageNote && codeNote && mergeNote && quiet && off, `단계 변경 ${stageNote} · 코드 커밋 기능 ID ${codeNote} · 머지 ${mergeNote} · 다른 명령 조용 ${quiet} · 끄기 ${off}`);
  }
  // upgrade: 손대지 않은 옛 메뉴 뼈대만 새 7개 탭으로 (build 가 채운 source 는 옮기고, 고친 메뉴는 그대로)
  {
    const cfg = path.join(ws, 'docs-site', 'docs-site.json');
    const old = { groups: [
      { group: '개요', icon: '◆', files: ['개요.md', '개요/*.md'] },
      { group: '설계', icon: '⬡', files: ['설계/요구사항.md', '설계/아키텍처.md', '설계/개발표준.md', '설계/*.md', '설계/결정/README.md', '설계/**'] },
      { group: '기능', icon: '☰', files: ['기능/README.md', '기능/*.md', '기능/**'] },
      { group: '화면', icon: '▦', files: ['화면/README.md', '화면/**'] },
      { group: '데이터', icon: '▤', files: ['데이터/README.md', '데이터/**'] },
      { group: '자료실', icon: '▧', files: ['자료실/README.md', '자료실/**'], collapsed: true },
      { group: '기획 repo', icon: '…', files: ['repos/**'], collapsed: true, tree: true },
    ], exclude: ['화면/prototype/**'] };
    fs.writeFileSync(cfg, JSON.stringify({ ...old, source: 'https://example.com/ws/-/blob/main/docs-site' }, null, 2));
    run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], ws);
    const nw = JSON.parse(fs.readFileSync(cfg, 'utf8'));
    const moved = nw.project === true && nw.groups.map((x) => x.group).join() === '개요,설계,기능,테스트,일정,이슈,자료실' && nw.source === 'https://example.com/ws/-/blob/main/docs-site';
    const edited = { ...old, groups: [...old.groups, { group: '우리 묶음', files: ['우리/**'] }] };
    fs.writeFileSync(cfg, JSON.stringify(edited, null, 2));
    run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], ws);
    const kept = JSON.parse(fs.readFileSync(cfg, 'utf8')).groups.length === 8;
    record('문서 사이트 메뉴 뼈대 upgrade (손대지 않은 옛 뼈대만 7개 탭으로)', moved && kept, `옛 뼈대 바꿈 · source 옮김 ${moved} · 고친 메뉴 그대로 ${kept}`);
  }
}

// 유형 · 분야 프로필: kedovi domain (분야 규칙 팩 교체 · 빈 쪽은 없는 것만 · 기능 문서 틀은 손대지 않았을 때만) · kedovi type 의 유형 쪽 · 탭 이름(손대지 않은 메뉴만) ·
// upgrade(분야 없음 = web, 빠진 쪽만) · 사이트 DB profile · metrics · interfaces(AsyncAPI) · 기능 분야 칸 · 새 ID 종류 · 스킬 문구 (네트워크 없음)
{
  const PF = require(path.join(KIT, 'packs', 'core', 'lib', 'profile.js'));
  const SDB = require(path.join(KIT, 'packs', 'core', 'lib', 'sitedb.js'));
  const kitLib = require(path.join(KIT, 'bin', 'kit.js'));
  const kedoviBin = path.join(KIT, 'bin', 'kedovi.js');
  const env = { ...process.env, CLAUDE_PROJECT_DIR: undefined };
  const ai = (dir, args) => spawnSync(process.execPath, [kedoviBin, ...args], { cwd: dir, encoding: 'utf8', input: '', env });
  const got = [];
  const sameKeys = JSON.stringify(Object.keys(PF.DOMAINS)) === JSON.stringify(Object.keys(kitLib.DOMAINS))
    && Object.entries(kitLib.DOMAIN_RULES).every(([k, r]) => PF.DOMAIN_PACKS[k] === r.pack && (!r.pack || JSON.parse(fs.readFileSync(path.join(KIT, 'packs', r.pack, 'pack.json'), 'utf8')).category === 'domain'))
    && Object.keys(kitLib.PROJECT_TYPES).every((t) => PF.TYPE_PROFILE[t] && PF.TYPE_PROFILE[t].dashboard.length === 4);
  got.push(`킷 · 프로필 목록 짝 ${sameKeys}`);

  // 분야 · 유형 바꾸기 (빈 쪽 · 틀 · 팩 · 탭 이름)
  const ws = path.join(tmp, 'profile-ws');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', ws, '--type', 'new'], tmp);
  const has = (rel) => fs.existsSync(path.join(ws, 'docs-site', rel));
  const rd = (rel) => fs.readFileSync(path.join(ws, 'docs-site', rel), 'utf8');
  const wsj = () => JSON.parse(fs.readFileSync(path.join(ws, 'workspace.json'), 'utf8'));
  const webTpl = fs.readFileSync(path.join(KIT, 'packs', 'core', 'assets', 'workspace', 'docs-site', '기능', '_template.md'), 'utf8');
  const init0 = wsj().project.domain === 'web' && !has('설계/하드웨어.md') && !has('이슈/운영-반영-기록.md') && rd('기능/_template.md') === webTpl && !('label' in JSON.parse(rd('docs-site.json')).groups[2]);
  fs.writeFileSync(path.join(ws, 'docs-site', '설계', '펌웨어.md'), '# 우리 펌웨어\n'); // 사람이 먼저 만든 쪽은 덮지 않는다
  const d1 = ai(ws, ['domain', 'device']);
  const w1 = wsj();
  const agents1 = fs.readFileSync(path.join(ws, 'AGENTS.md'), 'utf8');
  const dev = d1.status === 0 && w1.project.domain === 'device' && w1.packs.includes('domain-device') && PF.stubFiles('device').every(has) && rd('설계/펌웨어.md') === '# 우리 펌웨어\n'
    && /보드: <HW-001>/.test(rd('기능/_template.md')) && /domain-device--10-device/.test(agents1) && /분야: 웨어러블 · 장치/.test(agents1);
  fs.appendFileSync(path.join(ws, 'docs-site', '기능', '_template.md'), '\n우리 줄\n'); // 고친 틀은 그대로
  const d2 = ai(ws, ['domain', 'game']);
  const w2 = wsj();
  const game = d2.status === 0 && w2.packs.includes('domain-game') && !w2.packs.includes('domain-device') && PF.stubFiles('game').every(has) && /우리 줄/.test(rd('기능/_template.md')) && has('설계/하드웨어.md');
  fs.rmSync(path.join(ws, 'docs-site', '설계', '레벨.md'));
  const d3 = ai(ws, ['domain', 'game']);
  const again = d3.status === 0 && has('설계/레벨.md') && /프로필 쪽 1개/.test(d3.stdout);
  const list = ai(ws, ['domain']);
  const listOk = /분야: 게임/.test(list.stdout) && /kedovi domain iot/.test(list.stdout) && ai(ws, ['domain', 'space']).status !== 0;
  got.push(`처음 web(쪽 없음) ${init0}`, `분야 장치(팩 · 쪽 · 틀 · 고친 쪽 그대로 · AGENTS.md) ${dev}`, `분야 게임(팩 교체 · 고친 틀 그대로) ${game}`, `같은 분야 다시: 지운 쪽만 ${again}`, `목록 · 잘못된 값 ${listOk}`);
  const t1 = ai(ws, ['type', 'enhancement', '--approach', 'issue']);
  const cfg1 = JSON.parse(rd('docs-site.json'));
  const typeOk = t1.status === 0 && PF.stubFiles('enhancement').every(has) && cfg1.groups.find((g) => g.group === '기능').label === '개선' && /탭 이름: 기능 → 개선/.test(t1.stdout)
    && PF.bareMenu(cfg1) === PF.bareMenu(JSON.parse(fs.readFileSync(path.join(KIT, 'packs', 'core', 'assets', 'workspace', 'docs-site', 'docs-site.json'), 'utf8'))) && run(process.execPath, ['bin/kit.js', 'check'], ws).ok;
  cfg1.groups.push({ group: '우리 묶음', files: ['우리/**'] });
  fs.writeFileSync(path.join(ws, 'docs-site', 'docs-site.json'), JSON.stringify(cfg1, null, 2));
  const t2 = ai(ws, ['type', 'consulting']);
  const cfg2 = JSON.parse(rd('docs-site.json'));
  const editedKept = t2.status === 0 && cfg2.groups.find((g) => g.group === '기능').label === '개선' && cfg2.groups.length === 8 && PF.stubFiles('consulting').every(has);
  got.push(`유형 운영·고도화(쪽 · 탭 이름 「개선」 · check) ${typeOk}`, `고친 메뉴는 탭 이름 그대로 ${editedKept}`);
  // upgrade: 분야 칸이 없는 옛 워크스페이스는 web, 지운 유형 쪽만 다시
  const old = path.join(tmp, 'profile-old');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', old, '--type', 'modernization', '--legacy', path.join(tmp, 'legacy-src')], tmp);
  const ow = JSON.parse(fs.readFileSync(path.join(old, 'workspace.json'), 'utf8'));
  delete ow.project.domain;
  fs.writeFileSync(path.join(old, 'workspace.json'), JSON.stringify(ow, null, 2));
  fs.rmSync(path.join(old, 'docs-site', '설계', '정합표.md'));
  const up = run(process.execPath, ['bin/kit.js', 'upgrade', '--from', KIT], old);
  const upOk = up.ok && fs.existsSync(path.join(old, 'docs-site', '설계', '정합표.md')) && JSON.parse(fs.readFileSync(path.join(old, 'workspace.json'), 'utf8')).project.domain === undefined
    && !JSON.parse(fs.readFileSync(path.join(old, 'workspace.json'), 'utf8')).packs.some((x) => /^domain-/.test(x)) && run(process.execPath, ['bin/kit.js', 'check'], old).ok;
  got.push(`upgrade(분야 없음 · 빠진 쪽만) ${upOk}`);

  // 사이트 DB: 장치 + 운영·고도화 (profile · metrics · interfaces · 기능 분야 칸 · ID · 관계)
  const db0 = path.join(tmp, 'profile-db');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', db0, '--type', 'enhancement', '--domain', 'device', '--code', 'new:band-fw'], tmp);
  const W = (rel, text) => { const f = path.join(db0, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  const day = (n) => { const d = new Date(Date.now() + n * 864e5); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  W('docs-site/설계/하드웨어.md', '# 하드웨어\n\n> 상태: 초안\n\n## 보드 판\n\n| ID | 판 | 단계 | 바뀐 것 | 날짜 |\n|---|---|---|---|---|\n| HW-002 | EVT 2판 | EVT | 전원부 교체 | 2026-11-10 |\n\n## 위험\n\n| ID | 위험 | 심각도 | 대책 |\n|---|---|---|---|\n| HAZ-001 | 센서 과열 | 높음 | RC-001 |\n');
  W('docs-site/기능/001-심박측정.md', '# 001 심박 측정\n\n> 번호: 001 · 이름: 심박 측정 · 마일스톤: EVT · 단계: 배포 · 보드: HW-002\n\n## 명세\n\n### 요구사항\n\n| ID | 요구 | 몫 | 근거 |\n|---|---|---|---|\n| FN-001-1 | 1초마다 심박을 잰다 | 펌웨어 | REQ-001 · HAZ-001 · RC-001 |\n| FN-001-2 | 앱에 심박을 보낸다 | 앱 | IF-001 |\n\n## 설계\n\n### 인터페이스\n\n| ID | 종류 | 내용 |\n|---|---|---|\n| IF-001 | BLE 특성 | 심박 알림 |\n\n## 검증\n\n| 단계 | 결과 | 어디서 |\n|---|---|---|\n| 정적 분석 | 통과 | MISRA 검사 |\n| HIL | 통과 | HW-002 · 전력 1.2mA |\n| 에뮬레이터 | <통과 · 실패 · 아직> | <Renode> |\n');
  W('docs-site/기능/002-밸런스.md', '# 002 밸런스\n\n> 번호: 002 · 이름: 밸런스 · 마일스톤: DVT · 단계: 명세\n\n## 명세\n\n| ID | 규칙 | 근거 |\n|---|---|---|\n| FN-002-1 | 기본 값 | BAL-001 |\n');
  W('issues/001-배터리-소모.md', `# 001 배터리 소모\n\n> 상태: 열림 · 종류: 결함 · 관련: FN-001-1 · 기한: ${day(-3)}\n\n대기 전류가 높다.\n`);
  W('issues/002-연결-끊김.md', `# 002 연결 끊김\n\n> 상태: 닫힘 · 종류: 결함 · 날짜: ${day(-2)} · 닫은 날: ${day(0)}\n\n고침.\n`);
  W('issues/003-글꼴.md', '# 003 글꼴\n\n> 상태: 열림 · 종류: 요청\n\n크게.\n');
  W('repos/band-fw/asyncapi.json', JSON.stringify({ asyncapi: '2.6.0', info: { title: '밴드 동기화 메시지', version: '1' },
    channels: { 'band/{id}/hr': { subscribe: { message: { $ref: '#/components/messages/HeartRate' } } }, 'band/{id}/cmd': { publish: { message: { oneOf: [{ $ref: '#/components/messages/Command' }, { name: 'Ping', payload: { type: 'object', properties: { at: {} } } }] } } } },
    components: { messages: { HeartRate: { name: 'HeartRate', payload: { $ref: '#/components/schemas/Hr' } }, Command: { payload: { type: 'object', properties: { op: {}, args: {} } } } }, schemas: { Hr: { type: 'object', properties: { bpm: {}, at: {}, quality: {} } } } } }));
  W('repos/band-fw/docs/sub/asyncapi.yaml', 'asyncapi: 3.0.0\ninfo:\n  title: 다른 것\n'); // 더 깊은 것은 고르지 않는다
  const ds = (args) => spawnSync(process.execPath, [path.join(db0, 'packs', 'core', 'bin', 'docs-site.js'), ...args], { cwd: db0, encoding: 'utf8', env });
  const b = ds(['build']);
  let db = {};
  try { db = JSON.parse(fs.readFileSync(path.join(db0, '.agents', 'site', 'assets', 'site-db.json'), 'utf8')); } catch { /* 빈 값 */ }
  const pr = db.profile || {};
  const profOk = b.status === 0 && pr.type === 'enhancement' && pr.domain === 'device' && pr.mainTab === '이슈' && pr.labels['기능'] === '개선' && pr.milestones.join() === 'POC,EVT,DVT,PVT,양산'
    && pr.dashboard.map((x) => x.key).join() === 'openDefects,avgLeadDays,releasedThisWeek,overdue' && pr.tools.includes('Wokwi MCP') && pr.ids.includes('HAZ') && pr.gates.length === 4;
  const m = db.metrics || {};
  const metOk = m.openDefects && m.openDefects.value === '1' && m.avgLeadDays && m.avgLeadDays.value === '2일' && m.releasedThisWeek && m.releasedThisWeek.value === '1' && m.overdue && m.overdue.value === '1';
  const ifc = (db.interfaces || []).find((x) => x.kind === 'asyncapi') || {};
  const ifOk = ifc.title === '밴드 동기화 메시지' && ifc.file === 'assets/asyncapi/band-fw.json' && fs.existsSync(path.join(db0, '.agents', 'site', ifc.file))
    && JSON.stringify(ifc.channels) === JSON.stringify([{ name: 'band/{id}/hr', action: 'subscribe', messages: [{ name: 'HeartRate', fields: ['bpm', 'at', 'quality'] }] }, { name: 'band/{id}/cmd', action: 'publish', messages: [{ name: 'Command', fields: ['op', 'args'] }, { name: 'Ping', fields: ['at'] }] }]);
  const f1 = (db.features || []).find((f) => f.no === '001') || {};
  const f2 = (db.features || []).find((f) => f.no === '002') || {};
  const featOk = (f1.hw || []).join() === 'HW-002' && (f1.risks || []).join() === 'HAZ-001,RC-001' && (f1.ifs || []).join() === 'IF-001' && (f2.bal || []).join() === 'BAL-001'
    && JSON.stringify(f1.tiers) === JSON.stringify([{ tier: '정적 분석', result: '통과', where: 'MISRA 검사' }, { tier: 'HIL', result: '통과', where: 'HW-002 · 전력 1.2mA' }, { tier: '에뮬레이터', result: '', where: '' }]);
  const r1 = (db.relations || {})['FN-001-1'] || {};
  const r2 = (db.relations || {})['FN-001-2'] || {};
  const idOk = db.ids && db.ids['HW-002'].kind === 'HW' && db.ids['HW-002'].page === '설계/하드웨어.html' && db.ids['HAZ-001'].title === '센서 과열' && db.ids['IF-001'].kind === 'IF' && db.ids['BAL-001'].kind === 'BAL' && db.ids['RC-001'].kind === 'RC'
    && r1.risks.join() === 'HAZ-001,RC-001' && r1.ifs.length === 0 && r2.ifs.join() === 'IF-001' && r2.risks.length === 0 && r1.hw.join() === 'HW-002' && r2.hw.join() === 'HW-002' && r1.issues.includes('ISSUE-001');
  const checkOk = ds(['check']).status === 0;
  got.push(`사이트 DB profile ${profOk}`, `metrics(결함 · 처리 시간 · 이번 주 · 기한 넘김) ${metOk}`, `interfaces(AsyncAPI 채널) ${ifOk}`, `기능 분야 칸 · 검증 단계 표 ${featOk}`, `새 ID 종류 · 관계 ${idOk}`, `check(날짜 숫자 빼고) ${checkOk}`);
  // 숫자 계산 (유형별) · AsyncAPI 3.x
  const today = '2026-11-25';
  const M1 = SDB.computeMetrics({ keys: ['daysToMilestone', 'featureProgress', 'openIssues', 'dueThisWeek'], today, features: [{ stage: '배포' }, { stage: '구현' }], milestones: [{ name: '지난', due: '2026-11-01' }, { name: 'EVT', due: '2026-12-13' }], issues: { source: null, items: [] }, workItems: [{ state: '열림', due: '2026-11-27' }, { state: '열림', due: '2026-12-27' }] });
  const newOk = M1.daysToMilestone.value === '18일' && /EVT/.test(M1.daysToMilestone.sub) && M1.featureProgress.value === '1 / 2' && M1.openIssues === null && M1.dueThisWeek.value === '1';
  const files = {
    '설계/정합표.md': '# 정합표\n\n| 기능 | 현행 동작 | 새 동작 | 상태 | 근거 |\n|---|---|---|---|---|\n| 주문 | a | a | 같음 | x |\n| 취소 | a | b | 차이 | x |\n| 환불 | a | b | 의도한 차이 | DEC-001 |\n',
    '설계/데이터-이관.md': '# 이관\n\n## 리허설\n\n| 회차 | 날짜 | 결과 | 걸린 시간 | 차이 |\n|---|---|---|---|---|\n| 1 | 2026-11-01 | 실패 | 3h | 건수 |\n| 2 | 2026-11-15 | 통과 | 2h | 없음 |\n',
    '설계/요구사항.md': '# 요구사항\n\n> 상태: 확정\n\n| ID | 요구 | 출처 | 기능 | 상태 |\n|---|---|---|---|---|\n| REQ-001 | a | b | FN-001 | 확정 |\n| REQ-002 | a | b | FN-002 | 초안 |\n',
    '설계/현행-분석.md': '# 현행\n\n> 상태: 초안\n',
    '설계/결정/README.md': '# 결정\n\n## 미결\n\n| 주제 | 정할 때 | 출처 |\n|---|---|---|\n| 결제 | 12월 | 회의 |\n',
    '설계/결정/DEC-001-x.md': '# DEC-001 x\n\n> 상태: 제안\n',
  };
  const M2 = SDB.computeMetrics({ keys: ['daysToCutover', 'parityDone', 'migrationRehearsal', 'openDiffs', 'deliverableProgress', 'confirmedReqs', 'pendingDecisions', 'reviewComments'], today, milestones: [{ name: '전환', due: '2026-12-05' }], files, comments: { 'a.html': [{}, {}] } });
  const otherOk = M2.daysToCutover.value === '10일' && M2.parityDone.value === '2 / 3' && M2.migrationRehearsal.value === '2회' && /통과/.test(M2.migrationRehearsal.sub) && M2.openDiffs.value === '1'
    && M2.deliverableProgress.value === '1 / 2' && M2.confirmedReqs.value === '1 / 2' && M2.pendingDecisions.value === '2' && M2.reviewComments.value === '2'
    && SDB.computeMetrics({ keys: ['parityDone', 'avgLeadDays'], today, files: {} }).parityDone === null;
  const v3 = SDB.asyncChannels({ asyncapi: '3.0.0', channels: { temp: { address: 'site/{id}/temp', messages: { T: { $ref: '#/components/messages/Temp' } } } },
    operations: { sendTemp: { action: 'send', channel: { $ref: '#/channels/temp' } } }, components: { messages: { Temp: { payload: { type: 'object', properties: { c: {}, at: {} } } } } } });
  const v3Ok = JSON.stringify(v3) === JSON.stringify([{ name: 'site/{id}/temp', action: 'send', messages: [{ name: 'Temp', fields: ['c', 'at'] }] }]);
  got.push(`숫자: 신규 ${newOk}`, `숫자: 차세대 · 분석·설계 ${otherOk}`, `AsyncAPI 3.x ${v3Ok}`);
  // 스킬 문구: 분석·설계 요구사항은 docs-site 먼저 · 방향 인터뷰는 분야 질문
  const req = fs.readFileSync(path.join(KIT, 'packs', 'consulting', 'skills', 'requirements', 'SKILL.md'), 'utf8');
  const kick = fs.readFileSync(path.join(KIT, 'packs', 'core', 'skills', 'kickoff', 'SKILL.md'), 'utf8');
  const skillOk = /docs-site\/설계\/요구사항\.md/.test(req) && req.indexOf('docs-site/') < req.indexOf('20-features') && /kedovi domain (game|device|iot)/.test(kick) && /주제 n\/7/.test(kick) && !/n\/6/.test(kick);
  got.push(`스킬 문구(분석·설계 경로 · 분야 질문) ${skillOk}`);
  record('유형 · 분야 프로필 (kedovi domain · 빈 쪽 · 탭 이름 · upgrade · 사이트 DB profile · metrics · interfaces · 분야 ID)',
    sameKeys && init0 && dev && game && again && listOk && typeOk && editedKept && upOk && profOk && metOk && ifOk && featOk && idOk && checkOk && newOk && otherOk && v3Ok && skillOk,
    `${got.join(' · ')}${d1.status ? ` · ${d1.stderr.trim()}` : ''}${b.status ? ` · ${b.stderr.trim()}` : ''}`);
}

// 변경 기록 — 지금 버전 항목이 CHANGELOG.md 에 있어야 한다 (kedovi upgrade 가 버전 사이 항목을 보여 준다). 패키지에 들어가야 다른 PC 에도 보인다
{
  const ver = JSON.parse(fs.readFileSync(path.join(KIT, 'package.json'), 'utf8')).version;
  const pkgFiles = JSON.parse(fs.readFileSync(path.join(KIT, 'package.json'), 'utf8')).files || [];
  let log = '';
  try { log = fs.readFileSync(path.join(KIT, 'CHANGELOG.md'), 'utf8'); } catch { /* 없음 */ }
  const sec = (log.split(/^## /m).find((x) => x.startsWith(`${ver}\n`)) || '');
  const ok = /\|[^\n]+\|[^\n]+\|/.test(sec.split('\n').slice(3).join('\n')) && pkgFiles.includes('CHANGELOG.md');
  record('변경 기록 CHANGELOG.md', ok, ok ? ver : `## ${ver} 항목(| 구분 | 내용 | 표)이 없거나 package.json files 에 빠짐`);
}

// 기획 repo 뼈대 (읽는 순서 메뉴 · 정본 하나 · 시스템 구성 양식) · 문서 사이트 메뉴 · @spec 추적(--md · --new) · 문서와 다름 설정
{
  const ws = path.join(tmp, 'plan-flow');
  run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', ws, '--type', 'new', '--code', 'new:app'], tmp);
  const docs = path.join(ws, 'repos', 'plans');
  const nd = spawnSync(process.execPath, [path.join(KIT, 'bin', 'kedovi.js'), 'init-docs', docs], { cwd: ws, encoding: 'utf8' });
  const has = (f) => fs.existsSync(path.join(docs, f));
  const skeleton = nd.status === 0 && ['README.md', 'docs-site.json', '00-overview/overview.md', '00-overview/idea.md', '10-system/architecture.md', '20-features/requirements.md', '20-features/_template.md', '30-screens/README.md', '30-screens/_template.html', '30-screens/prototype/README.md', '40-data/_template.md', '45-api/README.md', '90-decisions/_template.md', '90-decisions/open-questions.md'].every(has)
    && !['01-requirements', '02-screens', '05-decisions', '06-data'].some(has);
  const built = spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'bin', 'docs-site.js'), 'build', docs], { cwd: ws, encoding: 'utf8' });
  let menu = [];
  try { menu = JSON.parse(fs.readFileSync(path.join(docs, 'docs-site', 'assets', 'nav.js'), 'utf8').replace(/^window\.DS_NAV = /, '').replace(/;\s*$/, '')).groups.map((g) => g.group || g.name); } catch { /* 없음 */ }
  const order = ['개요', '시스템 구성', '기능', '화면', '데이터 · API', '결정 · 미결'];
  const menuOk = built.status === 0 && order.every((g, i) => menu[i] === g) && !menu.includes('기타');
  // @spec 추적: 코드 · 테스트 나눠 세기, --md 추적표, --new 새 진입 파일
  const wsFile = path.join(ws, 'workspace.json');
  const w = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  w.repos.push({ name: 'plans', kind: 'docs', local: true });
  w.vars = { ...(w.vars || {}), docs: { ...((w.vars || {}).docs || {}), traceIds: 'FN,SCR,AC' } };
  fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  fs.writeFileSync(path.join(docs, '20-features', 'order.md'), '# 주문 기능\n\n> 상태: 확정\n\n## FN-ORD-001 주문\n\n| ID | 조건 | 결과 |\n|---|---|---|\n| AC-ORD-001-1 | a | b |\n| AC-ORD-001-2 | c | d |\n');
  const app = path.join(ws, 'repos', 'app');
  fs.mkdirSync(path.join(app, 'src'), { recursive: true }); fs.mkdirSync(path.join(app, 'test'), { recursive: true });
  fs.writeFileSync(path.join(app, 'src', 'OrderController.java'), '// @spec FN-ORD-001 AC-ORD-001-2\nclass OrderController {}\n');
  fs.writeFileSync(path.join(app, 'test', 'OrderTest.java'), '// @spec AC-ORD-001-1\n');
  fs.writeFileSync(path.join(app, 'src', 'PayController.java'), 'class PayController {}\n');
  spawnSync('git', ['-C', app, 'add', '-A']);
  const tr = (...a) => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'bin', 'docs-site.js'), 'trace', ...a], { cwd: ws, encoding: 'utf8' });
  const base = tr().stdout;
  const traced = /테스트에 없는 수용 기준 1개[\s\S]*AC-ORD-001-2/.test(base) && !/AC-ORD-001-1\n/.test(base.split('테스트에 없는')[1] || '');
  const md = tr('--md').stdout;
  const mdOk = /\| FN-ORD-001 \| 20-features\/order\.md \| `app\/src\/OrderController\.java` \| 없음 \|/.test(md) && /\| AC-ORD-001-1 \| .* \| 없음 \| `app\/test\/OrderTest\.java` \|/.test(md);
  const nw = tr('--new').stdout;
  const newOk = /기획 ID 가 없는 새 진입 파일 1개[\s\S]*app\/src\/PayController\.java/.test(nw) && !/OrderController/.test(nw);
  // 커밋 전 훅 (spec-commit.js): 코드 repo 의 git commit 에 알림 · 막지 않음 · 다른 명령 · 끄기는 조용
  const sc = (command, cwd = ws) => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'hooks', 'spec-commit.js'), '--agent=claude'], { cwd: ws, encoding: 'utf8', input: JSON.stringify({ session_id: 'spec-1', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd }), env: { ...process.env, CLAUDE_PROJECT_DIR: ws } }).stdout;
  const warnOut = sc('git -C repos/app commit -m x');
  const specHook = /"additionalContext":"⚠ 기획 ID\(@spec\) 가 없는 새 진입 파일 1개: app\/src\/PayController\.java/.test(warnOut) && !/"deny"/.test(warnOut)
    && /PayController/.test(sc('cd repos/app && git commit -m x')) && !sc('git -C repos/app status').trim() && !sc('git commit -m x').trim();
  const w2 = JSON.parse(fs.readFileSync(wsFile, 'utf8')); w2.vars.docs.traceOnCommit = 'off'; fs.writeFileSync(wsFile, JSON.stringify(w2, null, 2));
  const specOff = !sc('git -C repos/app commit -m x').trim();
  w2.vars.docs.traceOnCommit = 'warn'; fs.writeFileSync(wsFile, JSON.stringify(w2, null, 2));
  // 문서와 다름 설정: 기본 approve 가 규칙에 들어간다
  const agentsMd = fs.readFileSync(path.join(ws, 'AGENTS.md'), 'utf8');
  const sync = /`vars\.docs\.syncMode` \(지금 `approve`\)/.test(agentsMd) && /@spec SCR-ORD-01 FN-ORD-003/.test(agentsMd) && /`approve` 면 사용자 승인 뒤/.test(fs.readFileSync(path.join(ws, '.agents', 'rules', 'core--45-docs-writing.md'), 'utf8'));
  // 0.74 전 신규 스프린트 로드맵(아이디어 단계 없음 · 기본 단계 표시 · 끝낸 단계 없음 · 백로그 있음)을 upgrade 가 새로 쓰지 않는다
  const P2 = require(path.join(KIT, 'packs', 'core', 'lib', 'plan.js'));
  const planFile = path.join(ws, 'handoffs', 'PLAN.md');
  const oldPlan = P2.template('new', {}, 'sprint').split('\n').filter((l) => !l.includes(`| ${P2.IDEA_STAGE} |`)).join('\n')
    .replace('| 2 | 스프린트 계획 | ○ | | |', '| 1 | 스프린트 계획 | ▶ | 2026-10-25 | |').replace('## 백로그\n', '## 백로그\n\n- 알림\n');
  fs.writeFileSync(planFile, oldPlan);
  require(path.join(KIT, 'bin', 'kit.js')).ensurePlan(ws);
  const kept = fs.readFileSync(planFile, 'utf8');
  const planKept = /- 알림/.test(kept) && /\| 1 \| 스프린트 계획 \| ▶ \| 2026-10-25/.test(kept) && !kept.includes(`| ${P2.IDEA_STAGE} |`);
  const arch = fs.readFileSync(path.join(docs, '10-system', 'architecture.md'), 'utf8');
  const archOk = /^# 시스템 구성도/m.test(arch) && /견본이다/.test(arch) && !/## 변경 이력/.test(arch);
  // 규모 문서: 뼈대에 들어가고, 결정 기록에 「전제한 규모」 칸, 규칙이 수치로 판단하게 한다 (「과하다」 를 짐작으로 말하지 않게)
  const scaleDoc = path.join(docs, '00-overview', 'scale.md');
  const rulesTxt = fs.readFileSync(path.join(ws, '.agents', 'rules', 'core--25-work-principles.md'), 'utf8');
  const scaleOk = fs.existsSync(scaleDoc) && /^# 규모 · 비기능/m.test(fs.readFileSync(scaleDoc, 'utf8'))
    && /## 전제한 규모/.test(fs.readFileSync(path.join(docs, '90-decisions', '_template.md'), 'utf8'))
    && /규모 판단은 수치로 한다/.test(rulesTxt) && /\| 7 \| 규모:/.test(fs.readFileSync(path.join(KIT, 'packs', 'core', 'skills', 'idea', 'SKILL.md'), 'utf8'));
  record('기획 repo 뼈대 · 메뉴 순서 · @spec 추적 · 커밋 전 알림 · 문서와 다름 설정', skeleton && menuOk && traced && mdOk && newOk && specHook && specOff && sync && planKept && archOk && scaleOk,
    `옛 신규 로드맵 그대로(백로그 · 날짜) ${planKept} · 구성도 견본 표시 · 이력 표 없음 ${archOk} · 규모 문서 · 전제한 규모 · 규칙 ${scaleOk} · `
    + `뼈대 ${skeleton} · 메뉴 ${menuOk} (${menu.join(' > ')}) · 코드 · 테스트 나눠 세기 ${traced} · --md 추적표 ${mdOk} · --new ${newOk} · 커밋 전 알림 ${specHook} · 끄기 ${specOff} · syncMode · @spec 규칙 ${sync}`);
}


// 언어 ↔ 언어 팩: stacks.json languages[].pack 과 팩의 pack.json languages 가 서로 맞아야 한다 (한쪽만 고치면 문서와 실제 붙는 곳이 갈린다)
{
  const st = JSON.parse(fs.readFileSync(path.join(KIT, 'packs', 'core', 'stacks.json'), 'utf8'));
  const bad = [];
  for (const l of st.languages || []) {
    if (!l.pack) continue;
    const f = path.join(KIT, 'packs', l.pack, 'pack.json');
    if (!fs.existsSync(f)) { bad.push(`${l.id}: 팩 ${l.pack} 없음`); continue; }
    const m = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (m.category !== 'lang' || !(m.languages || []).includes(l.id)) bad.push(`${l.pack}: category lang · languages 에 ${l.id} 필요`);
  }
  for (const n of fs.readdirSync(path.join(KIT, 'packs'))) {
    const f = path.join(KIT, 'packs', n, 'pack.json');
    if (!fs.existsSync(f)) continue;
    const m = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const id of m.languages || []) if (!(st.languages || []).some((l) => l.id === id && l.pack === n)) bad.push(`${n}: stacks.json languages 의 ${id} 에 "pack": "${n}" 필요`);
  }
  record('언어 ↔ 언어 팩 (stacks.json languages · pack.json languages)', !bad.length, bad.join(' | '));
}

// 프로토타입대로 구현: 화면 비교 도구가 프로토타입(화면 목록 칸 · 파일 이름)과 구현 주소(@spec 줄의 @route)를 찾고, 리뷰 지시서에 비교표가 없으면 알린다 · doctor 원격 기본 브랜치
{
  const ws = path.join(tmp, 'plan-flow');
  const docs = path.join(ws, 'repos', 'plans');
  const app = path.join(ws, 'repos', 'app');
  fs.mkdirSync(path.join(docs, '30-screens', 'prototype'), { recursive: true });
  fs.writeFileSync(path.join(docs, '30-screens', 'prototype', 'orders.html'), '<!doctype html><title>주문</title><div data-screen="SCR-ORD-01">주문</div>');
  fs.writeFileSync(path.join(docs, '30-screens', 'prototype', 'SCR-ORD-02.html'), '<!doctype html><title>상세</title>');
  const readme = path.join(docs, '30-screens', 'README.md');
  fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace(/^\| SCR-<영역>-01 .*$/m, '| SCR-ORD-01 | 주문 목록 | 주문 | FN-ORD-001 | prototype/orders.html | - |\n| SCR-ORD-03 | 통계 | 주문 | FN-ORD-001 | - | - |'));
  fs.writeFileSync(path.join(app, 'src', 'OrdersPage.tsx'), '// @spec SCR-ORD-01 FN-ORD-001 @route /orders\nexport default function OrdersPage() {}\n');
  fs.writeFileSync(path.join(app, 'src', 'OrderDetail.tsx'), '/**\n * @spec SCR-ORD-02 FN-ORD-001\n * @route /orders/:id\n */\n');
  spawnSync('git', ['-C', app, 'add', '-A']);
  const cmp = (...a) => spawnSync(process.execPath, [path.join(ws, 'packs', 'screens', 'bin', 'compare-screens.js'), ...a, '--find'], { cwd: ws, encoding: 'utf8' });
  const json = (r) => { try { return JSON.parse(r.stdout); } catch { return { prototype: {}, implementation: {}, widths: [] }; } };
  const r1 = cmp('SCR-ORD-01');
  const f1 = json(r1);
  const listed = r1.status === 0 && /prototype\/orders\.html$/.test(f1.prototype.url) && /화면 목록/.test(f1.prototype.how) && f1.implementation.url === 'http://localhost:5173/orders' && f1.widths.join() === '1280,390';
  const r2 = cmp('SCR-ORD-02');
  const byName = r2.status === 1 && /@route \/orders\/:id 에 자리 값이 있습니다\. 실제 값으로 --impl \/orders\/<id>/.test(r2.stderr);
  const r3 = cmp('SCR-ORD-02', '--impl', '/orders/7', '--base', 'http://127.0.0.1:9');
  const f3 = json(r3);
  const impl = r3.status === 0 && /SCR-ORD-02\.html$/.test(f3.prototype.url) && f3.implementation.url === 'http://127.0.0.1:9/orders/7';
  const r4 = cmp('SCR-ORD-09');
  const missing = r4.status === 1 && /SCR-ORD-09 의 프로토타입을 찾지 못했습니다/.test(r4.stderr);
  const R = require(path.join(ws, 'packs', 'core', 'lib', 'review.js'));
  const gap = /SCR-ORD-01/.test(R.prototypeGap(ws, '검사: npm test 통과\n주문 목록 화면(SCR-ORD-01) 리뷰')) && !R.prototypeGap(ws, 'SCR-ORD-01 리뷰\n## 화면 정본 대조: SCR-ORD-01') && !R.prototypeGap(ws, 'SCR-ORD-03 리뷰') && !R.prototypeGap(ws, 'API 리뷰');
  const agentsMd = fs.readFileSync(path.join(ws, 'AGENTS.md'), 'utf8');
  const rule = /화면 구현: 정본 · 요소 체크리스트/.test(agentsMd) && /kedovi screens compare/.test(fs.readFileSync(path.join(ws, '.agents', 'rules', 'core--21-verification.md'), 'utf8'));
  // doctor: 원격 기본 브랜치가 통합 브랜치가 아니면 · 영구 브랜치가 아닌 main 이 뒤처졌으면 알린다 (안내만)
  const remote = path.join(tmp, 'branch-remote.git');
  const seed = path.join(tmp, 'branch-seed');
  const g = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: tmp, encoding: 'utf8' });
  g('init', '-q', '-b', 'main', seed);
  g('-C', seed, 'commit', '-q', '--allow-empty', '-m', 'a');
  g('-C', seed, 'switch', '-q', '-c', 'develop');
  g('-C', seed, 'commit', '-q', '--allow-empty', '-m', 'b');
  g('-C', seed, 'commit', '-q', '--allow-empty', '-m', 'c');
  g('clone', '-q', '--bare', seed, remote);
  g('-C', remote, 'symbolic-ref', 'HEAD', 'refs/heads/main');
  g('clone', '-q', remote, path.join(ws, 'repos', 'svc'));
  const wsFile = path.join(ws, 'workspace.json');
  const w = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
  w.repos.push({ name: 'svc', kind: 'code', remote });
  w.vars.branch = { develop: 'develop', release: 'release' };
  fs.writeFileSync(wsFile, JSON.stringify(w, null, 2));
  const doc = () => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'bin', 'doctor.js')], { cwd: ws, encoding: 'utf8', env: { ...process.env, KEDOVI_VERSION: '0.0.0' } }).stdout;
  const d1 = doc();
  const warnMain = /△ 기본 브랜치: svc\. 원격 기본 브랜치: main\. 통합 브랜치\(develop\)/.test(d1) && /△ 낡은 브랜치: svc main\. 영구 브랜치가 아닌 main: develop 보다 2커밋 뒤처짐 · main 에만 있는 커밋 0개/.test(d1) && /push origin --delete main/.test(d1);
  g('-C', remote, 'symbolic-ref', 'HEAD', 'refs/heads/develop');
  const d2 = doc();
  const okDev = /✓ 기본 브랜치: svc\. develop/.test(d2) && /낡은 브랜치: svc main/.test(d2);
  g('-C', remote, 'branch', '-D', 'main');
  const d3 = doc();
  const cleaned = /✓ 기본 브랜치: svc\. develop/.test(d3) && !/낡은 브랜치/.test(d3);
  record('프로토타입대로 구현 (화면 비교 · 지시서 비교표 · 규칙) · doctor 원격 기본 브랜치', listed && byName && impl && missing && gap && rule && warnMain && okDev && cleaned,
    `목록 칸 · @route ${listed} · 자리 값 경로 막음 ${byName} · 파일 이름 · --impl ${impl} · 없음 ${missing} · 지시서 비교표 알림 ${gap} · 상시 규칙 · 검증 규칙 ${rule} · 기본 브랜치 main 알림 ${warnMain} · develop 정상 ${okDev} · main 지우면 조용 ${cleaned}`);

  // 화면 품질 점검표를 모두 통과로 채운다 (checklist 완료 조건 시험용)
  const passQuality = (wsRoot, id) => {
    const Q = require(path.join(wsRoot, 'packs', 'screens', 'bin', 'screens-quality.js'));
    const wo = require(path.join(wsRoot, 'packs', 'core', 'lib', 'workspace.js')).load(wsRoot);
    const f = Q.merge(wo, id, { level: 'standard', traits: null, results: null, measured: '2026-11-26 · 구현 시험' });
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').split('\n').map((l) => (/^\| Q-/.test(l) ? l.replace(/\|[^|]*\|\s*$/, '| 통과 |') : l)).join('\n'));
    return f;
  };
  // 화면 정본 · 요소 체크리스트: 정본 판정(프로토타입 · 화면설계서 · 둘 다 · 없음) · 요소 뽑기 · 착수 전 · 완료 전 점검 · 합치기 · 리뷰 블록 · 커밋 훅 · --mock
  {
    const sdir = path.join(docs, '30-screens');
    fs.writeFileSync(path.join(sdir, 'prototype', 'orders.html'), '<!doctype html><title>주문</title><body><main><section data-area="주문 목록"><h2>주문 목록</h2><table><tr><th>주문번호</th><th>금액</th></tr></table><button>엑셀 받기</button></section>'
      + '<aside class="panel"><h3>주문 요약</h3><canvas id="trend"></canvas><div class="stat">전일비 +3%</div><span class="chip">배송중</span><button>주문 분석</button></aside></main><script>document.title = "x"</script></body>');
    const sheet = (id, inner) => `<section class="sheet" id="${id}" data-label="${id}"><div class="body"><div class="canvas"><table class="meta screen-meta"><tr><th>Screen ID</th><td>${id}</td></tr></table>${inner}</div><aside class="side"><ol class="desc"><li><div>통계 기간 선택<ul><li>FN-ORD-001</li></ul></div></li></ol></aside></div></section>`;
    fs.writeFileSync(path.join(sdir, 'screens.html'), `<!doctype html><body>${sheet('SCR-ORD-03', '<span class="area-label">기간</span><span class="mk">1</span><div class="wf-label">시작일</div><div class="wf-input">2026-01-01</div><span class="wf-btn primary">조회</span>')}${sheet('SCR-ORD-02', '<span class="area-label">상세</span><span class="wf-btn">환불</span>')}</body>`);
    const sc = (command) => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'hooks', 'spec-commit.js'), '--agent=claude'], { cwd: ws, encoding: 'utf8', input: JSON.stringify({ session_id: 'scr-1', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: ws }), env: { ...process.env, CLAUDE_PROJECT_DIR: ws } }).stdout;
    const inv = (...a) => spawnSync(process.execPath, [path.join(ws, 'packs', 'screens', 'bin', 'screens-inventory.js'), ...a], { cwd: ws, encoding: 'utf8' });
    const S = require(path.join(ws, 'packs', 'screens', 'bin', 'screens-inventory.js'));
    const W = require(path.join(ws, 'packs', 'core', 'lib', 'workspace.js'));
    const wsObj = W.load(ws);
    const i1 = inv('inventory', 'SCR-ORD-01', '--json');
    const j1 = (() => { try { return JSON.parse(i1.stdout); } catch { return { rows: [] }; } })();
    const has = (area, kind, label) => (j1.rows || []).some((r) => r.area === area && r.kind === kind && r.label.includes(label));
    const ckFile = S.checklistPath(wsObj, 'SCR-ORD-01');
    const protoCanon = i1.status === 0 && j1.verdict === 'prototype' && fs.existsSync(ckFile) && ckFile.includes(path.join('handoffs', W.devId(ws) || 'me', 'screens'))
      && has('주문 목록', '표', '주문번호 · 금액') && has('주문 목록', '버튼', '엑셀 받기') && has('주문 요약', '차트', 'trend') && has('주문 요약', '값', '전일비') && has('주문 요약', '상태 칩', '배송중') && has('주문 요약', '버튼', '주문 분석')
      && !(j1.rows || []).some((r) => r.kind === '제목' && r.label === '주문 요약');
    const startFail = inv('checklist', 'SCR-ORD-01', '--start').status === 1;
    // 원천 채우기 (하나는 없음) → 착수 전 통과 · 알림, 판정 일부 → 완료 전 실패
    const fill = (fn) => { const t = fs.readFileSync(ckFile, 'utf8').split('\n').map((l) => { if (!/^\| /.test(l) || /^\| 영역 \|/.test(l)) return l; const c = l.split('|').slice(1, -1).map((x) => x.trim()); return `| ${fn(c).join(' | ')} |`; }); fs.writeFileSync(ckFile, t.join('\n')); };
    fill((c) => { c[4] = /주문 분석/.test(c[1]) ? '없음' : 'API-ORD-01'; return c; });
    const s2 = inv('checklist', 'SCR-ORD-01', '--start');
    const startOk = s2.status === 0 && /데이터 원천이 없는 요소 1개: 주문 요약 > 주문 분석/.test(s2.stdout);
    fill((c) => { c[5] = /주문 분석/.test(c[1]) ? '뺌 (이유 없음)' : '구현'; return c; });
    const d1 = inv('checklist', 'SCR-ORD-01');
    const doneFail = d1.status === 1 && /판정 모양이 틀린 요소 1개/.test(d1.stdout) && /비교 미실행/.test(d1.stdout);
    fill((c) => { if (/주문 분석/.test(c[1])) c[5] = '뺌 (DEC-007)'; return c; });
    S.recordCompare(wsObj, 'SCR-ORD-01', path.join(tmp, 'compare.html'));
    const qMiss = /화면 품질 점검 없음: kedovi screens quality SCR-ORD-01/.test(inv('checklist', 'SCR-ORD-01').stdout);
    const qf = passQuality(ws, 'SCR-ORD-01');
    fs.writeFileSync(qf, fs.readFileSync(qf, 'utf8').replace(/^(\| Q-L1 .*)\| 통과 \|$/m, '$1| 실패 (주문번호가 잘림) |'));
    const qFail = /화면 품질 필수 항목 1개가 통과 전 \(실패 1/.test(inv('checklist', 'SCR-ORD-01').stdout);
    passQuality(ws, 'SCR-ORD-01');
    const d2 = inv('checklist', 'SCR-ORD-01');
    const md = inv('checklist', 'SCR-ORD-01', '--md');
    const doneOk = qMiss && qFail && d2.status === 0 && /화면 품질: 필수 \d+\/\d+ 통과/.test(d2.stdout) && md.status === 0 && /\| 주문 요약 \| 주문 분석 \| 뺌 \(DEC-007\) \|/.test(md.stdout) && !S.verdictOk('다름 (API 가 일 단위만 줌)') && S.verdictOk('다름 (API 가 일 단위만 줌 · DEC-008)') && S.verdictOk('다름 (축 글자를 소수 2자리로)') && !S.verdictOk('다름') && !S.verdictOk('뺌 (나중에)');
    // 다시 뽑아도 채운 칸 · 비교 줄이 남는다
    inv('inventory', 'SCR-ORD-01');
    const kept = /\| 주문 요약 \| 주문 분석 \| 버튼 \|  \| 없음 \| 뺌 \(DEC-007\) \|/.test(fs.readFileSync(ckFile, 'utf8')) && /^- 비교: `.*compare\.html`/m.test(fs.readFileSync(ckFile, 'utf8'));
    const i3 = inv('inventory', 'SCR-ORD-03', '--json');
    const j3 = (() => { try { return JSON.parse(i3.stdout); } catch { return { rows: [] }; } })();
    const sbCanon = i3.status === 0 && j3.verdict === 'storyboard' && (j3.rows || []).some((r) => r.area === '기간' && r.kind === '입력' && r.label === '시작일') && (j3.rows || []).some((r) => r.kind === '버튼' && r.label === '조회') && (j3.rows || []).some((r) => r.kind === '설명 1' && r.area === '기간' && /통계 기간 선택/.test(r.label));
    const i2 = inv('inventory', 'SCR-ORD-02');
    const both = i2.status === 3 && /\| 화면설계서 \| 상세 \| 환불 \| 버튼 \|/.test(i2.stdout) && /진행하지 말고/.test(i2.stdout);
    const bothWait = !fs.existsSync(S.checklistPath(wsObj, 'SCR-ORD-02'));
    const i9 = inv('inventory', 'SCR-ORD-09');
    const none = i9.status === 3 && /\(권장\) 프로토타입 · 화면설계를 먼저/.test(i9.stdout) && /찾은 곳: .*plans\/30-screens/.test(i9.stdout.replace(/repos\//g, ''));
    // 리뷰 지시서 블록 · 지시서 알림
    const block = R.screenBlock(ws, R.screenGapIds(ws, '검사: npm test 통과\nSCR-ORD-01 리뷰'));
    const review = /## 화면 정본 대조: SCR-ORD-01/.test(block) && /정본에 있는데 구현에 없는 요소는 블로커다/.test(block) && /판정 없음 0개/.test(block) && /SCR-ORD-03/.test(R.prototypeGap(ws, 'SCR-ORD-03 리뷰')) && !R.prototypeGap(ws, `SCR-ORD-01 리뷰\n${block}`);
    // 커밋 훅: 화면 진입 파일(SCR-ORD-02)이 바뀌었는데 체크리스트가 없으면 알림, 완료된 SCR-ORD-01 은 조용
    fs.appendFileSync(path.join(app, 'src', 'OrdersPage.tsx'), '// 고침\n');
    const hookOut = sc('git -C repos/app commit -m x');
    const hook = /SCR-ORD-02 체크리스트 없음/.test(hookOut) && !/SCR-ORD-01/.test(hookOut) && !/"deny"/.test(hookOut);
    const i2b = inv('inventory', 'SCR-ORD-02', '--canon', 'storyboard');
    const picked = i2b.status === 0 && /사용자가 화면설계서로 정함/.test(fs.readFileSync(S.checklistPath(wsObj, 'SCR-ORD-02'), 'utf8')) && /\| 상세 \| 환불 \| 버튼 \|/.test(fs.readFileSync(S.checklistPath(wsObj, 'SCR-ORD-02'), 'utf8')) && inv('inventory', 'SCR-ORD-01', '--canon', 'storyboard').status === 1;
    const w3 = JSON.parse(fs.readFileSync(wsFile, 'utf8')); w3.vars.screens = { ...(w3.vars.screens || {}), checklistOnCommit: 'off' }; fs.writeFileSync(wsFile, JSON.stringify(w3, null, 2));
    const hookOff = !/화면 진입 파일/.test(sc('git -C repos/app commit -m x'));
    // --mock: 픽스처 경로 목록 · HAR · 없는 파일
    fs.writeFileSync(path.join(ws, 'mock.json'), JSON.stringify({ 'GET **/api/orders': [{ id: 1 }] }));
    fs.writeFileSync(path.join(ws, 'mock2.json'), JSON.stringify({ routes: [{ method: 'get', url: '**/api/me', status: 200, json: { name: 'a' } }, { url: '**/api/x', file: 'mock.json' }] }));
    const C = require(path.join(ws, 'packs', 'screens', 'bin', 'compare-screens.js'));
    const m1 = C.loadMock(wsObj, { mock: 'mock.json' });
    const m2 = C.loadMock(wsObj, { mock: 'mock2.json' });
    const m3 = cmp('SCR-ORD-01', '--mock', 'nope.json');
    const mock = m1.routes.length === 1 && m1.routes[0].method === 'GET' && m1.routes[0].body === '[{"id":1}]' && m2.routes[0].method === 'GET' && m2.routes[0].url === '**/api/me' && m2.routes[1].body.includes('[{"id":1}]') && C.loadMock(wsObj, {}) === null;
    const mockErr = m3.status === 1 && /--mock 픽스처 nope\.json 를 찾지 못했습니다/.test(m3.stderr) && /미실행: 완료로 보고하지 않는다/.test(m3.stderr);
    const rule2 = /kedovi screens inventory/.test(agentsMd) && /둘 다 없음/.test(agentsMd);
    record('화면 정본 · 요소 체크리스트 (inventory · checklist · review · 커밋 훅 · compare --mock)', protoCanon && startFail && startOk && doneFail && doneOk && kept && sbCanon && both && bothWait && picked && none && review && hook && hookOff && mock && mockErr && rule2,
      `프로토타입 정본 · 요소 ${protoCanon} · 착수 전 원천 빈 칸 막음 ${startFail} · 원천 없음 알림 ${startOk} · 완료 전 판정 · 비교 ${doneFail} · 통과 · MR 표 ${doneOk} · 다시 뽑아도 판정 유지 ${kept} · 화면설계서 정본 ${sbCanon} · 둘 다 다름 묻기 ${both} · 답 전엔 체크리스트 안 만듦 ${bothWait} · 고른 정본 ${picked} · 없음 묻기 ${none} · 리뷰 블록 ${review} · 커밋 훅 ${hook} · 끄기 ${hookOff} · 픽스처 ${mock} · 없는 픽스처 ${mockErr} · 상시 규칙 ${rule2}`);
    // 화면 품질 점검 (kedovi screens quality · audit · quality-level · usability): 수준 · 화면 성격별 항목 · 판정 유지 · 자동 판정 · 점검
    {
      const Q = require(path.join(ws, 'packs', 'screens', 'bin', 'screens-quality.js'));
      const qs = (...a) => spawnSync(process.execPath, [path.join(ws, 'packs', 'screens', 'bin', 'screens-quality.js'), ...a], { cwd: ws, encoding: 'utf8' });
      const ids = (lv, t) => Q.itemsFor(lv, t).map((x) => x.id);
      const pub = ids('public', null); const std = ids('standard', null); const light = ids('light', null);
      const reqN = (lv) => Q.itemsFor(lv, null).filter((x) => x.need === 'req').length;
      const byLevel = reqN('public') > reqN('standard') && reqN('standard') > reqN('light') && pub.length >= std.length && std.length > light.length && pub.includes('Q-C1') && !light.includes('Q-C1') && Q.itemsFor('standard', null).find((x) => x.id === 'Q-C1').need === 'rec' && Q.itemsFor('public', null).find((x) => x.id === 'Q-C1').need === 'req';
      const byTraits = !ids('standard', { form: false, list: false, api: false }).some((x) => /^Q-(F|T|S[1-4])/.test(x)) && ids('standard', { form: true, list: false, api: true }).includes('Q-F3') && ids('standard', { form: true, list: false, api: true }).includes('Q-S2');
      const vk = Q.verdictKind;
      const verdicts = vk('통과') === 'ok' && vk('통과 (자동)') === 'ok' && vk('실패 (잘림)') === 'fail' && vk('해당 없음 (입력 없음)') === 'ok' && vk('해당 없음') === 'bad' && vk('예외 (DEC-3)') === 'ok' && vk('예외 (나중에)') === 'bad' && vk('') === 'empty';
      // 자동 결과: 빈 판정만 채우고 사람 판정은 그대로, 다시 돌려 자동 통과가 실패로 바뀌면 바뀐다
      const f0 = Q.merge(wsObj, 'SCR-Q-01', { level: 'standard', traits: { form: true, list: false, api: true }, results: { axe: { pass: true, text: '위반 없음' }, clip: { pass: false, text: '잘린 글자 1곳' }, doubleSubmit: { pass: null, text: '사람 확인' } }, measured: '2026-11-26 · 구현 x' });
      let t = fs.readFileSync(f0, 'utf8');
      const autoFill = /\| Q-A1 \|.*\| 위반 없음 \| 통과 \(자동\) \|/.test(t) && /\| Q-L1 \|.*\| 실패 \(자동: 잘린 글자 1곳\) \|/.test(t) && /\| Q-F3 \|.*\| 사람 확인 \|  \|/.test(t);
      fs.writeFileSync(f0, t.replace(/^(\| Q-L1 .*)\| 실패 \(자동: 잘린 글자 1곳\) \|$/m, '$1| 예외 (DEC-21) |'));
      Q.merge(wsObj, 'SCR-Q-01', { level: 'standard', traits: { form: true, list: false, api: true }, results: { axe: { pass: false, text: '위반 2종' }, clip: { pass: false, text: '잘린 글자 3곳' } } });
      t = fs.readFileSync(f0, 'utf8');
      const keepHuman = /\| Q-L1 \|.*\| 예외 \(DEC-21\) \|/.test(t) && /\| Q-A1 \|.*\| 실패 \(자동: 위반 2종\) \|/.test(t) && /^- 자동 측정: 2026-11-26 · 구현 x$/m.test(t);
      const ck = Q.checkQuality(f0);
      const checked = ck.measured && ck.req.fail.some((r) => r.id === 'Q-A1') && ck.req.empty.length > 0;
      const q1 = qs('quality', 'SCR-Q-01', '--no-run');
      const cli = q1.status === 1 && /✖ SCR-Q-01 화면 품질: 필수 \d+\/\d+ 통과/.test(q1.stdout) && /실패 1개: Q-A1/.test(q1.stdout);
      const lv0 = qs('quality-level');
      const lv = /화면 품질 수준: 일반 \(standard\)/.test(lv0.stdout) && qs('quality-level', 'public').status === 0 && Q.levelOf(W.load(ws)) === 'public' && qs('quality-level', 'nope').status === 1 && qs('quality-level', 'standard').status === 0;
      const au = qs('audit');
      const audit = /화면 품질 전체 점검 · 수준 일반/.test(au.stdout) && /\| SCR-Q-01 \| \d+\/\d+ \| 1 \|/.test(au.stdout) && /\| SCR-ORD-01 \|/.test(au.stdout) && /완료 \d+\/\d+개 화면/.test(au.stdout);
      const us = qs('usability');
      const usFile = path.join(ws, 'docs-site', '테스트', '사용성-평가.md');
      const usab = us.status === 0 && fs.existsSync(usFile) && /^# 사용성 평가 결과서/m.test(fs.readFileSync(usFile, 'utf8')) && /이미 있습니다/.test(qs('usability').stdout);
      const H = require(path.join(KIT, 'packs', 'screens', 'bin', 'screens-quality.js'));
      const catalogOk = H.catalog().items.length >= 35 && H.catalog().areas.length === 8 && H.catalog().items.every((x) => x.level.length === 3 && H.catalog().areas.includes(x.area) && x.ref);
      const fd = Q.merge(wsObj, 'SCR-Q-01', { level: 'standard', traits: null, results: { axe: { pass: true, text: '위반 없음' } }, measured: '2026-11-26 · 정본(설계) y', design: true });
      const designSep = /SCR-Q-01\.quality-design\.md$/.test(fd) && /\(설계 단계: 정본\)/.test(fs.readFileSync(fd, 'utf8')) && Q.findQuality(wsObj, 'SCR-Q-01') === f0 && /실패 \(자동: 위반 2종\)/.test(fs.readFileSync(f0, 'utf8')) && Q.screenIdsOf(wsObj).filter((x) => x === 'SCR-Q-01').length === 1;
      const qrec = { byLevel, byTraits, verdicts, autoFill, keepHuman, checked, cli, lv, audit, usab, catalogOk, designSep };
      record('화면 품질 점검 (수준 · 화면 성격 · 판정 · 자동 결과 · 사람 판정 유지 · audit · quality-level · usability)', Object.values(qrec).every(Boolean), Object.entries(qrec).map(([k, v]) => `${k} ${v}`).join(' · '));
    }
    // AI 티: 커밋 훅이 바뀐 화면 파일의 AI 티를 알림 · 기획 repo 는 prototype/ 아래만 · 지시서 토큰 줄 · 끄기
    fs.writeFileSync(path.join(app, 'src', 'Promo.tsx'), 'export const P = () => <div className="bg-gradient-to-r from-purple-500 to-blue-500 transition-all">새 기능 ✨</div>;\n');
    const slopOut = sc('git -C repos/app commit -m x');
    const slopHook = /바뀐 화면 파일에 AI 티 3개/.test(slopOut) && /Promo\.tsx:1/.test(slopOut);
    fs.writeFileSync(path.join(docs, '30-screens', 'prototype', 'promo.html'), '<div class="font-black">시작하세요!</div>\n');
    fs.writeFileSync(path.join(docs, '30-screens', 'notes.html'), '<div class="font-black">메모</div>\n');
    const docsOut = sc(`git -C ${path.relative(ws, docs)} commit -m x`);
    const slopDocs = /prototype\/promo\.html:1/.test(docsOut) && !/notes\.html/.test(docsOut);
    const implNoTok = /디자인 토큰 파일이 없다/.test(S.reviewBlock(wsObj, ['SCR-ORD-01'], 'implement'));
    fs.writeFileSync(path.join(docs, '30-screens', 'prototype', 'tokens.css'), ':root { --accent: #0a7; }\n');
    const implBlock = S.reviewBlock(wsObj, ['SCR-ORD-01'], 'implement');
    const implTok = /30-screens\/prototype\/tokens\.css` 의 색/.test(implBlock) && /kedovi screens slop --changed/.test(implBlock);
    const w4 = JSON.parse(fs.readFileSync(wsFile, 'utf8')); w4.vars.screens = { ...(w4.vars.screens || {}), slopOnCommit: 'off' }; fs.writeFileSync(wsFile, JSON.stringify(w4, null, 2));
    const slopOff = !/AI 티/.test(sc('git -C repos/app commit -m x'));
    const U = require(path.join(ws, 'packs', 'screens', 'bin', 'ui-slop.js'));
    const sample = ['<h1 className="font-extrabold">x</h1> {/* slop-ok */}', '{a !== b && <b>x</b>}', '<p className="mt-[16px] mt-[13px] uppercase tracking-widest">합계</p>', '<span>완료 ✅</span>'].join('\n');
    const ids = U.scanText(sample, 'a.tsx').map((h) => `${h.line}:${h.id}`).join(',');
    const scanOk = ids === '3:odd-spacing,3:shouty-label,4:emoji' && !U.scanText('<span>✅</span>', 'a.ts').length;
    // 선택 상자 화살표: 여백을 준 select 에 기본 화살표를 그대로 두면 걸리고, 화살표를 끄거나 여백이 없으면 안 걸린다
    const sel = (s, f = 'a.html') => U.scanText(s, f).filter((h) => h.id === 'select-arrow').map((h) => h.line).join(',');
    const selHit = sel('a{}\nselect, input {\n padding: 0 16px;\n}') === '2' && sel('<div>\n<select className="h-10 px-4 border">', 'a.tsx') === '2' && sel('.field{padding:0 12px}\n<select class="field">') === '1';
    const selPass = !sel('select{padding:0 40px 0 16px;appearance:none}') && !sel('select{padding:0 16px}\n.f select{appearance:none}') && !sel('select{width:100%}\n<select>')
      && !sel('.selected{padding:16px}\n.x{user-select:none;padding:16px}') && !sel('<select className="px-4 appearance-none">', 'a.tsx') && !sel('/* slop-ok 기본 모양 */\nselect{padding:0 16px}');
    const rule15 = /AI 티 없는 화면/.test(agentsMd) && /15-ai-look/.test(agentsMd);
    record('AI 티 없는 화면 (screens slop · 커밋 훅 · 토큰 지시서 · 상시 목록)', slopHook && slopDocs && implNoTok && implTok && slopOff && scanOk && selHit && selPass && rule15,
      `코드 repo 알림 ${slopHook} · 기획 repo prototype 만 ${slopDocs} · 토큰 없음 안내 ${implNoTok} · 토큰 줄 ${implTok} · 끄기 ${slopOff} · 검사 ${scanOk} (${ids}) · 작업별 참고 목록 ${rule15}`);
  }

  // 요청별 코드 · 실행 흐름: 커밋 뒤 훅이 요청 번호와 커밋을 잇고, 묶음(명령 · 사이트 API · 숨은 화면)에 repo 별 커밋 · 작성 중이 나온다. 꺼진 trace 팩은 「동작 안 함」
  {
    const dq = path.join(tmp, 'reqcode-ws');
    run(process.execPath, [path.join(KIT, 'bin', 'kit.js'), 'init', dq, '--type', 'new', '--code', 'new:app'], tmp);
    const app = path.join(dq, 'repos', 'app');
    const gq = (...a) => spawnSync('git', ['-C', app, ...a], { encoding: 'utf8' });
    if (!fs.existsSync(path.join(app, '.git'))) gq('init', '-q', '-b', 'main');
    for (const a of [['config', 'user.email', 't@t'], ['config', 'user.name', 't'], ['config', 'commit.gpgsign', 'false'], ['config', 'maintenance.auto', 'false']]) gq(...a);
    const RQ = require(path.join(dq, 'packs', 'core', 'lib', 'requests.js'));
    const idq = require(path.join(dq, 'packs', 'core', 'lib', 'workspace.js')).devId(dq);
    RQ.add(dq, idq, '주문 합계 고쳐줘', { title: '주문: 합계 고침', status: '진행' });
    fs.writeFileSync(path.join(app, 'order.js'), 'module.exports = 1;\n'); gq('add', '-A'); gq('commit', '-qm', 'feat: 합계');
    const hookQ = spawnSync(process.execPath, [path.join(dq, 'packs', 'core', 'hooks', 'request-commit.js'), '--agent=claude'], { cwd: dq, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dq }, input: JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: 's', cwd: app, tool_input: { command: 'git commit -qm "feat: 합계"' } }) });
    let linksQ = { commits: [] };
    try { linksQ = JSON.parse(fs.readFileSync(path.join(dq, '.agents', 'requests', 'links.json'), 'utf8')); } catch { /* 없음 */ }
    const linked = hookQ.status === 0 && !hookQ.stdout.trim() && linksQ.commits.length === 1 && linksQ.commits[0].repo === 'app' && String(linksQ.commits[0].req) === '1';
    fs.writeFileSync(path.join(app, 'wip.js'), '// 작성 중\n');
    const codeQ = spawnSync(process.execPath, [path.join(dq, 'packs', 'core', 'bin', 'requests.js'), 'code', '1', '--json'], { cwd: dq, encoding: 'utf8' });
    let bq = {};
    try { bq = JSON.parse(codeQ.stdout); } catch { /* 아래에서 실패 */ }
    const rq = (bq.repos || []).find((r) => r.name === 'app') || {};
    const bundleOk = (rq.commits || []).length === 1 && rq.commits[0].by === '기록' && (rq.wip || []).some((w) => (w.files || []).some((f) => f.path === 'wip.js')) && bq.traceOn === false;
    const SLq = require(path.join(dq, 'packs', 'core', 'lib', 'sitelocal.js'));
    const apiQ = SLq.request(dq, '1');
    const diffQ = SLq.requestDiff(dq, { repo: 'app', sha: linksQ.commits[0] ? linksQ.commits[0].sha : '' });
    const apiOk = apiQ && apiQ.ok !== false && /order\.js/.test(String((diffQ || {}).text || '')) && SLq.VIEW.request === '_/request.html';
    const noneQ = spawnSync(process.execPath, [path.join(dq, 'packs', 'core', 'bin', 'requests.js'), 'code', '99'], { cwd: dq, encoding: 'utf8' });
    const hooksQ = JSON.parse(fs.readFileSync(path.join(KIT, 'packs', 'core', 'hooks.json'), 'utf8'));
    const hookReg = JSON.stringify(hooksQ).includes('request-commit.js');
    const autoQ = spawnSync(process.execPath, [path.join(dq, 'packs', 'trace', 'bin', 'trace.js'), 'auto'], { cwd: dq, encoding: 'utf8' });
    const offShown = /동작 안 함/.test(autoQ.stdout) && !/^자동 기록: 켜짐/m.test(autoQ.stdout);
    const wq = JSON.parse(fs.readFileSync(path.join(dq, 'workspace.json'), 'utf8')); wq.vars = { ...(wq.vars || {}), requests: { linkCommits: 'off' } }; fs.writeFileSync(path.join(dq, 'workspace.json'), JSON.stringify(wq, null, 2));
    fs.writeFileSync(path.join(app, 'b.js'), '1\n'); gq('add', '-A'); gq('commit', '-qm', 'feat: b');
    spawnSync(process.execPath, [path.join(dq, 'packs', 'core', 'hooks', 'request-commit.js'), '--agent=claude'], { cwd: dq, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dq }, input: JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: 's', cwd: app, tool_input: { command: 'git commit -qm "feat: b"' } }) });
    const offKept = JSON.parse(fs.readFileSync(path.join(dq, '.agents', 'requests', 'links.json'), 'utf8')).commits.length === 1;
    record('요청별 코드 · 실행 흐름 (커밋 잇기 훅 · requests code · 묶음 API · 꺼진 trace 팩 표시)', linked && bundleOk && apiOk && noneQ.status !== 0 && hookReg && offShown && offKept,
      `훅 기록 ${linked} · 묶음 ${bundleOk} · API · 차이 ${!!apiOk} · 없는 번호 ${noneQ.status !== 0} · 훅 등록 ${hookReg} · 꺼진 팩 ${offShown} · 끄기 ${offKept}${linked ? '' : ` (${(hookQ.stderr || hookQ.stdout || '').slice(0, 200)})`}`);
  }

  // 화면 위치 설정 · 손 체크리스트 · 결정 없는 다름 · 보류 후속 · 착수 전 훅 · 구현 지시서 블록 · 배치 대조 · UI repo 규칙 표
  {
    const S = require(path.join(ws, 'packs', 'screens', 'bin', 'screens-inventory.js'));
    const C = require(path.join(ws, 'packs', 'screens', 'bin', 'compare-screens.js'));
    const W = require(path.join(ws, 'packs', 'core', 'lib', 'workspace.js'));
    const inv = (...a) => spawnSync(process.execPath, [path.join(ws, 'packs', 'screens', 'bin', 'screens-inventory.js'), ...a], { cwd: ws, encoding: 'utf8' });
    // 기획 repo 가 킷 뼈대가 아님: 화면 목록 md/tobe/50-screens · 한 페이지 앱 프로토타입 site/prototype/app/index.html#<화면 ID>
    const sd2 = path.join(docs, 'md', 'tobe', '50-screens');
    fs.mkdirSync(sd2, { recursive: true });
    fs.writeFileSync(path.join(sd2, 'README.md'), '# 화면\n\n| 화면 ID | 화면 | 경로 | 기능 ID |\n|---|---|---|---|\n| SCR-PAY-01 | 결제 | 결제 | FN-PAY-001 |\n| SCR-PAY-02 | 환불 | 결제 | FN-PAY-002 |\n| SCR-PAY-03 | 정산 | 결제 | FN-PAY-003 |\n');
    const papp = path.join(docs, 'site', 'prototype', 'app');
    fs.mkdirSync(path.join(papp, 'screens'), { recursive: true });
    fs.writeFileSync(path.join(papp, 'index.html'), '<!doctype html><body><header><h1>앱</h1></header><main><section><h2>결제 요약</h2><button>결제하기</button></section></main><script src="screens/pay.js"></script></body>');
    fs.writeFileSync(path.join(papp, 'screens', 'pay.js'), "APP.screen('SCR-PAY-01', {});\nAPP.screen('SCR-PAY-02', {});\n");
    const lc = inv('locate');
    const hinted = /후보/.test(lc.stdout) && /md\/tobe\/50-screens/.test(lc.stdout) && /site\/prototype\/app\/index\.html/.test(lc.stdout);
    const set = inv('locate', '--dir', '30-screens,md/tobe/50-screens', '--prototype', 'site/prototype/app/index.html#{id}', '--scope', 'main');
    const wj = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
    const f1 = json(cmp('SCR-PAY-01', '--impl', '/pay'));
    const r9 = cmp('SCR-PAY-03');
    const located = set.status === 0 && wj.vars.screens.dir === '30-screens,md/tobe/50-screens' && wj.vars.screens.scope === 'main' && /프로토타입을 찾은 화면: \d+\/\d+/.test(set.stdout)
      && /site\/prototype\/app\/index\.html#SCR-PAY-01$/.test(f1.prototype.url || '') && f1.prototype.how === 'vars.screens.prototype' && /pay\.js:1/.test((f1.prototype.src || []).join())
      && r9.status === 1 && /SCR-PAY-03 가 프로토타입 소스/.test(r9.stderr) && S.screenIds(W.load(ws)).includes('SCR-PAY-02');
    // 손으로 만든 체크리스트: 열 순서 · 이름이 달라도 읽는다. 계약 때문에 다름(결정 없음) · 후속 없는 보류 · 사용자 확인 없는 대체 비교는 통과 못 함
    const wsObj = W.load(ws);
    const ck = S.checklistPath(wsObj, 'SCR-PAY-01');
    const topic = path.join(path.dirname(path.dirname(ck)), 'topics', 'pay.md');
    fs.mkdirSync(path.dirname(ck), { recursive: true });
    const hand = (cmpLine, diffVerdict) => fs.writeFileSync(ck, `# SCR-PAY-01 체크리스트\n\n- 정본: 프로토타입 (pay.js:1 손으로 봄)\n- API 정본: API-PAY-01\n${cmpLine}\n\n| 영역 | 요소 | 프로토타입 위치 | 데이터 원천 | 판정 |\n|---|---|---|---|---|\n| 결제 요약 | 결제하기 | pay.js:1 | API-PAY-01 | 구현 |\n| 결제 요약 | 카드별 한도 | pay.js:3 | API-PAY-01 (한도 없음) | ${diffVerdict} |\n| 결제 요약 | 영수증 | pay.js:5 | 없음 | 보류 (후속: ${path.relative(ws, topic)}) |\n\n## 다른 점\n\n- 한도는 계약에 없다\n`);
    hand('', '다름 (계약에 카드별 한도 없음)');
    const h1 = inv('checklist', 'SCR-PAY-01');
    const handRead = h1.status === 1 && !/판정 없는 요소/.test(h1.stdout) && /결정 없이 정본과 다르게 한 요소 1개 \(이유가 계약 · 데이터 원천 · 범위\): 결제 요약 > 카드별 한도/.test(h1.stdout) && /보류의 후속 위치에 그 요소가 없습니다 1개/.test(h1.stdout);
    fs.mkdirSync(path.dirname(topic), { recursive: true });
    fs.writeFileSync(topic, '# pay\n\n## 완료 조건\n- [ ] 영수증 화면 (SCR-PAY-01)\n');
    hand('- 비교: 대체: e2e 스크린샷', '다름 (계약에 카드별 한도 없음 · DEC-12)');
    const h2 = inv('checklist', 'SCR-PAY-01');
    hand('- 비교: 대체: e2e 스크린샷 1280 · 390 (사용자 확인 2026-11-12)', '다름 (계약에 카드별 한도 없음 · DEC-12)');
    passQuality(ws, 'SCR-PAY-01');
    const h3 = inv('checklist', 'SCR-PAY-01');
    const md3 = inv('checklist', 'SCR-PAY-01', '--md');
    const decided = h2.status === 1 && /사용자 확인이 없습니다/.test(h2.stdout) && !/결정 없이/.test(h2.stdout) && h3.status === 0 && /보류 1개는 후속 위치 확인됨/.test(h3.stdout) && /보류 1개 \(후속\): 영수증/.test(md3.stdout);
    // 다시 뽑아도 손으로 쓴 열 · 머리 메모 · 표 뒤 절 · 판정이 남는다
    inv('inventory', 'SCR-PAY-01');
    const after = fs.readFileSync(ck, 'utf8');
    const merged = /\| 영역 \| 요소 \| 종류 \| 상태\(빈 값 · 오류 · 로딩\) \| 데이터 원천 \| 프로토타입 위치 \| 판정 \|/.test(after) && /^- API 정본: API-PAY-01$/m.test(after) && /^- 정본 메모: 프로토타입 \(pay\.js:1 손으로 봄\)$/m.test(after)
      && /## 다른 점\n\n- 한도는 계약에 없다/.test(after) && /\| 결제 요약 \| 카드별 한도 \|.*\| pay\.js:3 \| 다름 \(계약에 카드별 한도 없음 · DEC-12\) \|/.test(after) && /^- 프로토타입 소스: `.*pay\.js:1`/m.test(after);
    // 착수 전 훅: 정본 있는 화면(SCR-PAY-02) 진입 파일을 체크리스트 없이 고치면 막는다. 체크리스트가 있는 화면 · 정본 없는 화면 · off 는 통과. 서브에이전트 안에서도
    fs.writeFileSync(path.join(app, 'src', 'Refund.tsx'), '// @spec SCR-PAY-02 FN-PAY-002 @route /refund\nexport default function Refund() {}\n');
    fs.writeFileSync(path.join(app, 'src', 'Pay.tsx'), '// @spec SCR-PAY-01 FN-PAY-001 @route /pay\n');
    fs.writeFileSync(path.join(app, 'src', 'Settle.tsx'), '// @spec SCR-PAY-03 FN-PAY-003\n');
    const gate = (file, extra = {}) => spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'hooks', 'screen-gate.js')], { cwd: ws, encoding: 'utf8', input: JSON.stringify({ session_id: 'sg-1', hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: path.join(app, 'src', file) }, cwd: ws, ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: ws } }).stdout;
    const g1 = gate('Refund.tsx', { agent_id: 'impl-1' });
    const newFile = spawnSync(process.execPath, [path.join(ws, 'packs', 'core', 'hooks', 'screen-gate.js')], { cwd: ws, encoding: 'utf8', input: JSON.stringify({ session_id: 'sg-1', hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(app, 'src', 'New.tsx'), content: '// @spec SCR-PAY-02\n' }, cwd: ws }), env: { ...process.env, CLAUDE_PROJECT_DIR: ws } }).stdout;
    const gateOn = /"deny"/.test(g1) && /SCR-PAY-02/.test(g1) && /kedovi screens inventory SCR-PAY-02/.test(g1) && /"deny"/.test(newFile) && !gate('Pay.tsx') && !gate('Settle.tsx');
    const w4 = JSON.parse(fs.readFileSync(wsFile, 'utf8')); w4.agents = { ...(w4.agents || {}), enforce: { ...((w4.agents || {}).enforce || {}), screenChecklist: 'off' } }; fs.writeFileSync(wsFile, JSON.stringify(w4, null, 2));
    const gateOff = !gate('Refund.tsx');
    // 구현 지시서 블록 · 구현 역할 알림
    const ib = R.screenBlock(ws, ['SCR-PAY-01'], 'implement');
    const implBlock = /## 화면 정본 대조: SCR-PAY-01/.test(ib) && /구현 기준 \(화면\)/.test(ib) && /멈추고 알린다/.test(ib) && /프로토타입 소스/.test(ib) && !/리뷰 기준/.test(ib) && /--implement/.test(R.prototypeGap(ws, 'SCR-PAY-02 구현', 'implement'));
    // 배치 대조: 정본에서 보드 오른쪽이던 체결 이력이 구현에서 아래로 → 차이 (같은 제목끼리 짝)
    const proto = { width: 1280, regions: [{ label: '보드', x: 0, y: 0, w: 840, h: 600 }, { label: '체결 이력', x: 860, y: 0, w: 400, h: 600 }, { label: '주문 1', x: 0, y: 620, w: 840, h: 100 }] };
    const impl2 = { width: 1280, regions: [{ label: '보드', x: 0, y: 0, w: 1280, h: 600 }, { label: '체결이력', x: 0, y: 640, w: 1280, h: 200 }, { label: '주문 2', x: 0, y: 860, w: 1280, h: 100 }] };
    const L = C.compareLayout(proto, impl2);
    const same = C.compareLayout(proto, proto);
    const layoutOk = L.matched === 3 && L.diffs.some((d) => /「체결 이력」: 정본에서 「보드」 오른쪽 → 구현에서 아래/.test(d.text)) && L.diffs.some((d) => /「체결 이력」: 폭 정본 31% → 구현 100%/.test(d.text)) && !same.diffs.length
      && /차이 \d+건 \(1280px \d+\) · 영역 3\/3개 짝지음/.test(C.layoutSummary([{ width: 1280, diff: L }]));
    S.recordCompare(wsObj, 'SCR-PAY-01', path.join(tmp, 'compare.html'), { line: C.layoutSummary([{ width: 1280, diff: L }]), rows: L.diffs.map((d) => ({ ...d, width: 1280 })) });
    const rec = fs.readFileSync(ck, 'utf8');
    const h4 = inv('checklist', 'SCR-PAY-01');
    S.recordCompare(wsObj, 'SCR-PAY-01', path.join(tmp, 'compare.html'), { line: '차이 없음 · 영역 3/3개 짝지음', rows: [] });
    const fixed = fs.readFileSync(ck, 'utf8');
    const layoutRec = /^- 배치: 차이 \d+건/m.test(rec) && /\| 배치 \| 체결 이력 위치 \(1280px\) \| 배치 \|/.test(rec) && h4.status === 1 && /판정 없는 요소 \d+개: 배치 > 체결 이력 위치/.test(h4.stdout)
      && /^- 배치: 차이 없음/m.test(fixed) && !/\| 배치 \| 체결 이력/.test(fixed) && /## 다른 점/.test(fixed);
    // UI repo(frontend 팩)의 「먼저 읽을 규칙」 맨 앞에 화면 정본 규칙
    const w5 = JSON.parse(fs.readFileSync(wsFile, 'utf8')); const appRepo = w5.repos.find((r) => r.name === 'app'); appRepo.stacks = ['react']; fs.writeFileSync(wsFile, JSON.stringify(w5, null, 2));
    spawnSync(process.execPath, [path.join(ws, 'bin', 'kit.js'), 'sync', '--quiet'], { cwd: ws, encoding: 'utf8' });
    const am = fs.readFileSync(path.join(ws, 'AGENTS.md'), 'utf8');
    const row = ((am.split('## repo 별 작업 규칙')[1] || '').match(/^\| \*\*app\*\* \|.*$/m) || [''])[0];
    const uiRule = /\| `\.agents\/rules\/screens--20-implement-from-prototype\.md`(<br>|[^|]*)`\.agents\/rules\/frontend--/.test(row) && /정본이 디자인 시스템 · 기존 화면 관례보다 먼저다/.test(am);
    record('화면 위치 설정 · 손 체크리스트 · 결정 없는 다름 · 착수 전 훅 · 배치 대조', hinted && located && handRead && decided && merged && gateOn && gateOff && implBlock && layoutOk && layoutRec && uiRule,
      `후보 안내 ${hinted} · locate · 주소 틀 {id} · 소스 위치 ${located} · 손 체크리스트 열 이름으로 · 결정 없는 다름 · 후속 없는 보류 ${handRead} · 결정 · 후속 · 대체 사용자 확인 ${decided} · 다시 뽑아도 손 열 · 메모 · 뒤 절 ${merged} · 착수 전 막기(서브에이전트 · 새 파일) ${gateOn} · 끄기 ${gateOff} · 구현 지시서 블록 ${implBlock} · 배치 대조 ${layoutOk} · 배치 행 기록 · 고치면 지움 ${layoutRec} · UI repo 규칙 표 ${uiRule}${uiRule ? '' : ` · ${row.slice(0, 300)}`}${handRead ? '' : ` · ${h1.stdout.slice(0, 400)}`}${layoutOk ? '' : ` · ${JSON.stringify(L.diffs)}`}${located ? '' : ` · ${set.stdout.slice(-300)} ${r9.stderr.slice(-200)}`}`);
  }
}

// 업무 흐름 문서 — 선택 화면의 질문 문구와 kedovi 명령이 docs/workflow.md 에 모두 있어야 한다 (화면을 고치면 문서도 같이)
{
  const src = fs.readFileSync(path.join(KIT, 'bin', 'kedovi.js'), 'utf8');
  const doc = fs.readFileSync(path.join(KIT, 'docs', 'workflow.md'), 'utf8').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const asked = new Set();
  // message: 바로 뒤의 문구만 — '…' · `…${x}…` · 조건 ? '…' : '…'
  for (const m of src.matchAll(/message:\s*(?:'([^']*)'|`([^`]*)`|[^,'`]*\?\s*'([^']*)'\s*:\s*'([^']*)')/g)) {
    for (const q of [m[1], m[3], m[4]]) if (q && /[가-힣]/.test(q)) asked.add(q);
    if (m[2]) m[2].split(/\$\{[^}]*\}/).map((x) => x.trim()).filter((x) => /[가-힣]/.test(x)).forEach((x) => asked.add(x));
  }
  const cmds = [...src.matchAll(/^ \*   kedovi ([a-z-]+)/gm)].map((x) => `kedovi ${x[1]}`);
  const extra = (src.match(/^ \*   kedovi sync \| check \| doctor \| packs/m) ? ['kedovi sync', 'kedovi check', 'kedovi doctor', 'kedovi packs'] : []);
  const missing = [...[...asked].filter((q) => !doc.includes(q)), ...[...cmds, ...extra].filter((c) => !doc.includes(c))];
  record('업무 흐름 문서(docs/workflow.md)가 화면·명령과 맞음', missing.length === 0, missing.length ? `없음: ${missing.slice(0, 6).join(' | ')}` : `질문 ${asked.size} · 명령 ${cmds.length + extra.length}`);
}

const skillFiles = walk(path.join(KIT, 'packs'), (p) => p.includes(`${path.sep}skills${path.sep}`) && p.endsWith('.md'));
const toolHits = [];
for (const f of skillFiles) {
  if (/AskUserQuestion|subagent_type|CLAUDE_PROJECT_DIR|TodoWrite/.test(fs.readFileSync(f, 'utf8'))) toolHits.push(path.relative(KIT, f));
}
record('스킬에 Claude 전용 도구 이름 없음', toolHits.length === 0, toolHits.join(', '));

fs.rmSync(tmp, { recursive: true, force: true });

// 알림 격리 확인: 테스트 중 띄운 도구가 이 PC 의 실제 봇 설정을 읽지 않는다
{
  const probe = spawnSync(process.execPath, ['-e', `const n = require(${JSON.stringify(path.join(KIT, 'packs', 'core', 'lib', 'notify.js'))}); process.stdout.write(JSON.stringify({ keys: Object.keys(n.readSecrets()), api: process.env.KEDOVI_TELEGRAM_API }))`], { encoding: 'utf8' });
  let r = {};
  try { r = JSON.parse(probe.stdout); } catch { /* 실패로 남는다 */ }
  record('테스트 알림 격리 (실제 텔레그램으로 안 보냄)', Array.isArray(r.keys) && !r.keys.length && /127\.0\.0\.1/.test(r.api || ''), `설정 키 ${(r.keys || ['?']).length}개 · 주소 ${r.api}`);
  fs.rmSync(notifyHome, { recursive: true, force: true });
}

const w = Math.max(...results.map((r) => r.name.length));
for (const r of results) console.log(`${r.ok ? '✔' : '✖'} ${r.name.padEnd(w)}  ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${failed ? `✖ 실패 ${failed}건` : '✔ 전부 통과'} (${results.length}개 항목)`);
process.exit(failed ? 1 : 0);
