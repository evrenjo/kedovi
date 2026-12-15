# 명령

아래 명령은 모두 `kedovi start` 로 띄운 AI 채팅에서 말로도 된다 ("스프린트로 바꿔줘" · "FN-001 어디서 써?" · "리뷰는 GPT 로"). core 의 `kedovi` 스킬이 말을 명령으로 바꿔 실행하고, 팀 범위 설정은 실행 전에 무엇이 바뀌는지 보여 주고 확인받는다. 채팅 안에서 하지 않는 것은 `kedovi start`(에이전트 안에서 또 띄움) · `kedovi init` · `kedovi remove`(선택 화면 · 삭제) · `kedovi notify setup`(터미널 화면) 뿐이고, 그때는 AI 가 명령을 알려 준다.

`kedovi --help` 는 자주 쓰는 명령과 분류 8개(시작 · 설치 · AI · 모델 · 프로젝트 설정 · 팀 · 팀 규칙 점검 · 진행 · 기록 · 문서 · 알림 · 연동)만 보인다. 터미널에서는 분류를 골라 그 명령들을 보고, `kedovi help <번호>` 는 그 분류만, `kedovi help --all` 은 전체다. 명령마다 `--help` · `-h` 를 붙이면 그 명령의 사용법만 보이고 실행하지 않는다 (`kedovi upgrade --help`). `upgrade` · `reset` · `install` 은 모르는 옵션이 있으면 실행하지 않는다.

| 명령 | 언제 | 하는 일 |
|---|---|---|
| `kedovi init [프로젝트명]` | 프로젝트당 1번 (리드) | 선택 화면으로 워크스페이스 생성 → 이어서 install → 첫 커밋(`chore: init workspace`, 원격 없음). 묻는 것은 프로젝트명 · repo(종류: 코드 · 참고 자료 · 기존 기획 repo) · 스택 · AI 설정뿐이고, 유형 · 진행 방식은 첫 `kedovi start` 의 방향 인터뷰가 정한다. clone 한 repo 안이면 그 자리에, 아니면 `./<이름>` 에 만든다. 워크스페이스 안에서 하면 막고 `kedovi type` 을 알린다 (유형이 바뀌어도 새로 만들지 않는다) |
| `kedovi remote add <주소> [--yes] [--no-push]` | 팀과 나눌 때 (리드) | 워크스페이스 repo 에 origin 을 붙이고 `git push -u origin HEAD`. GitLab · GitHub 를 주소로 판별하고, 공개 repo 면 확인한다(화면이 없으면 `--yes` 필요). 화면에서는 push 전에 묻는다. 인자 없이 `kedovi remote` = 지금 원격. 이미 다른 origin 이 있으면 바꾸지 않는다. 붙인 뒤 문서 사이트 연결(Pages CI · Pages 주소 · GitLab 웹훅 또는 그 방법 안내)까지 한다 |
| `kedovi remote setup` | 토큰을 넣은 뒤 · CI 파일을 지운 뒤 | 문서 사이트 원격 연결만 다시: Pages CI 파일, `workspace.json` 의 `project.pagesUrl`(GitHub 은 주소를 안다), GitLab 이면 파이프라인 트리거 + 웹훅(이슈 · 댓글 → 사이트 다시 만들기, 토큰(권한 api)이 있으면 API 로, 없으면 손으로 하는 법), CI 변수 `KEDOVI_SITE_TOKEN` 안내 |
| `kedovi kickoff [done\|again]` | 방향 인터뷰를 끝냈을 때 | 새 워크스페이스는 `workspace.json` 의 `project.onboarded` 가 `false` 이고, 팀장의 첫 세션에서 `kickoff` 스킬이 방향 인터뷰를 한다. `done` = 끝냄(`true`) · `again` = 다음 시작에서 다시 · 인자 없이 = 지금 상태 (팀장) |
| `kedovi install` | clone 직후 1번 (팀원) | ① `workspace.json` 의 repo 를 `repos/` 에 clone (repo 마다 `(3/15)` 순번 · 받은 양 · 속도 · 걸린 시간 한 줄. 받는 속도가 60초 동안 1KB/s 아래면 끊고 ✖) ② git 훅 등록 ③ 두 도구용 파일 생성 ④ AI 연결 방식 · 실행 인자 (처음 한 번. 모델 프로필은 팀 값을 따른다) |
| `kedovi start [--no-brief] [--no-channel] [--pixel-agents]` | 매번 | 이 워크스페이스에 정한 에이전트(claude/codex)를 실행. 세션 시작 훅이 브리핑(프로젝트 · 로드맵(흐름도 · 지금 단계 표) · 공지 `NOTICE.md` · 마지막 핸드오프 · 미완 작업(진행 중 작업의 완료 조건) · 내 TODO)을 넘기고, 첫 메시지 "세션 브리핑" 한 줄에 에이전트가 표로 보여 준다. 워크스페이스 안 어느 폴더에서든, 또는 바로 위 폴더에서. `--pixel-agents`: 설치된 [Pixel Agents](https://github.com/pablodelucca/pixel-agents)(`npm i -g pixel-agents`)로 에이전트 · 팀원을 캐릭터로 보여 주는 화면을 브라우저로 연다. 세션이 끝나면 함께 끈다. 없으면 알리고 화면 없이 시작. Claude 세션 제목은 `-n` 없이도 `[yyyy.MM.dd] <워크스페이스 폴더 이름>` 으로 붙는다 (`/resume` 목록 · 터미널 탭, 틀은 `vars.session.title`, `off` 면 Claude Code 가 첫 요청으로 제목을 만든다. `-n` · `/rename` 으로 붙인 제목은 그대로) |
| `kedovi start --codex` | 가끔 | 이번 한 번만 다른 에이전트로. `-- <인자>` 로 에이전트 인자 전달 |
| `kedovi start -c` · `-r <세션 ID>` · `-r` | `/exit` 뒤 이어서 할 때 | 지난 대화 이어서: `-c` 마지막 대화 · `-r <ID>` 그 세션(`/exit` 때 나온 ID) · `-r` 목록에서 고르기. 브리핑 없이, 모델 · 텔레그램 채널은 그대로. Claude `--continue` · `--resume`, Codex `resume --last` · `resume <ID>` 로 바꿔 넘긴다 |
| `kedovi agent` | 필요할 때 | AI 연결 방식·항상 붙일 인자를 다시 고른다 (시작 도구는 연결 방식으로 정해진다) |
| `kedovi ai` · `ai show` | 구독·게이트웨이가 바뀌었을 때 | 쓰는 AI(Claude · GPT · 둘 다 · AI 게이트웨이)만 다시 고른다 / 지금 값 보기 |
| `kedovi ai direct claude,gpt` · `gateway [--url <주소> --key-env <변수>]` · `refresh` · `compose mix\|vendor\|single` · `main claude\|gpt` | AI 에게 시킬 때 | 화면 없이 같은 일. `refresh` 는 게이트웨이 모델 목록을 다시 받는다. `--key-env` 를 빼면 이 PC 설정에서 같은 주소의 키 이름(`ANTHROPIC_AUTH_TOKEN` 등)을 찾아 쓴다. `--team` 이면 팀 기본값 |
| `kedovi models` | 필요할 때 | 모델 프로필, 또는 역할별(한 번에 차례로·하나씩)·교차 검토 모델을 **팀 기본값** 또는 **이 PC 만** 바꾼다. 화면 없이 실행하면 표(팀 구성 · 역할별 등급과 출처), `--json` 은 JSON |
| `kedovi approach [feature\|sprint\|full\|issue]` | 진행 방식을 바꿀 때 | 기능 단위(새 워크스페이스 기본: 설계 기준을 먼저 정하고 기능마다 명세 → 설계 → AI 구현 → 검증 → 배포, 기능별 단계는 기능 문서 머리가 정본) · MVP · 스프린트(기능 단위. 끝까지 동작하는 최소 기능부터, 스프린트마다 데모 · 회고하고 백로그에서 하나씩) · 워터폴 · 전체(전체 설계 뒤 구축) · 이슈형(운영 · 유지보수: 이슈마다 운영 반영, 단계 대신 이슈 보드). 인자 없이 = 지금 값. 기본 단계 그대로인 로드맵은 새 뼈대로 바꾸고, 이슈형으로 바꾸면 고친 로드맵에도 맨 앞에 이슈 보드를 끼운다 (전 단계 표는 아래에 남김) (팀장) |
| `kedovi domain [web\|game\|device\|iot]` | 분야를 정할 때 (방향 인터뷰가 부른다) | 웹 · 앱(기본) · 게임 · 웨어러블 · 장치 · IoT · 임베디드. 분야 규칙 팩(`domain-game` · `domain-device` · `domain-iot`)을 바꿔 켜고 → sync → 그 분야의 빈 문서 쪽(설계 · 테스트, 없는 것만) · 분야용 기능 문서 틀(손대지 않은 틀만). 같은 분야를 다시 고르면 지운 쪽만 채운다. 인자 없이 = 지금 값 · 목록 (팀장). 자세히는 [문서 사이트](docs-site.md) 「유형 · 분야 프로필」 |
| `kedovi type [유형] [--approach a] [--code 이름,…]` | 분석·설계를 끝내고 구축 · 고도화로 넘어갈 때 | 같은 워크스페이스에서 유형을 바꾼다: 고칠 repo (현행 → 개발 repo, 화면에서 고름) · 진행 방식 · 유형 팩 교체 · 로드맵 새 뼈대(지난 로드맵은 아래 「지난 로드맵」 절에 남김) → sync → 그 유형의 빈 문서 쪽(`docs-site/`, 없는 것만) · 탭 이름(손대지 않은 메뉴만, 운영·고도화 「개선」 · 분석·설계 「요구 영역」). 기획 · 이슈 repo 와 작업 기록은 그대로 이어진다. 로드맵을 다 끝내면 `kedovi plan` 의 「다음」 이 이 명령을 알린다. 인자 없이 = 지금 값 (팀장) |
| `kedovi team-mode [auto\|fixed]` · `prefer <역할> <claude\|codex>:<모델>` `[--team]` | 팀 구성 방식을 바꿀 때 | 자동(리더가 작업마다 역할·모델) · 고정(프로필대로), 역할별 선호 모델. `--team` 은 팀 기본값(팀장), 없으면 이 PC 만 |
| `kedovi team-mode enforce review off\|warn\|block` `[--repos a,b\|*] [--min-lines N] [--paths p1,p2] --team` · `kedovi review status` · `mark` · `skip --reason "<사유>"` | 리뷰 없이 commit · push 하는 것을 잡을 때 | 기본 꺼짐. 켜면 에이전트(Claude Code)가 코드 · 기획 repo 에서 `git commit` · `git push` 할 때 리뷰 기록과 비교해 리뷰 안 된 줄 수가 기준을 넘으면 알리거나(warn) 막는다(block). 리뷰 기록은 reviewer 역할 에이전트 · reviewer 위임 · 교차 검토 때 남고, 리뷰 뒤 고치면 고친 만큼만 다시 센다. `mark` 는 직접 기록, `skip` 은 사용자 승인 뒤 한 번 생략. 핸드오프 기록은 세지 않는다 |
| `kedovi tidy` `[--new] [--repo <이름>] [--count] [--json]` | 방향을 바꾸거나 고친 뒤 남은 파일을 찾을 때 | 읽기만 하는 보고서: 이번 작업 새 파일(커밋 안 한 것 · push 안 한 커밋), 어느 글에도 이름이 없는 이미지 · 동영상 · PDF, 링크 없는 문서, 백업 이름(`_old` · `.bak` · 번호 사본). 코드는 프로젝트 도구(knip · vulture · detekt 등)를 알려 준다. 지우기는 채팅에서 "안 쓰는 파일 정리해줘" (`tidy` 스킬: 표 → 승인 → 지움 → 검증) |
| `kedovi import <폴더>` `[--json]` | 예전 AI 작업 폴더(지침 파일 · 룰 · 메모 · 핸드오프 · 스크립트)를 워크스페이스로 옮길 때 | 읽기만 하는 보고서: 종류별 분류, 큰 폴더(산출물 후보), 문서 속 개인 폴더 절대경로, 비밀값 의심 줄(값은 찍지 않는다). 옮기기는 채팅에서 "기존 폴더 가져와" (`import` 스킬: 계획 → 승인 → 반영) |
| `kedovi prefs` · `language ko\|en\|team` · `style learn\|normal\|expert\|team` · `writing bullet\|prose\|team` · `writing-except <대상,…>\|none\|team` `[--team]` · `mermaid [install]` · `request-pane [on\|off]` · `setup` | AI 의 답하는 언어 · 설명 정도 · 글 형식을 바꿀 때 | 응답 언어(한국어 · English)는 진행 알림 · 중간 설명까지 그 언어로 (값이 바뀌거나 요청 10번 · 30분마다, 긴 작업 중에도 다시 한 줄). 대화 스타일은 학습(단계마다 왜 · 어떻게, 용어 풀이) · 일반(지금 수준) · 전문가(부가 설명 없이 현업 용어 · 결과 · 근거 표와 그림). 이 PC 값이 팀 값보다 먼저, `team` 은 이 PC 값을 지운다. `--team` 은 팀 기본값(팀장). 글 형식은 사람이 읽는 글의 개조식(기본) · 서술식, `writing-except` 는 개조식에서 뺄 대상(chat · issue · mr · comment · report · weekly · plan). `mermaid install` 은 그림을 브라우저로 띄우는 플러그인 설치. `request-pane` 는 요청작업 패널. 인자 없이 = 지금 값 |
| `kedovi prefs ide off\|auto\|intellij\|vscode\|cursor\|team` · `ide-max <1~20>\|team` · `change-report on\|off\|team` `[--team]` | 에이전트가 무엇을 바꿨는지 따라가기 어려울 때 (repo 가 많을 때) | 차례가 끝나면 이번 차례에 바뀐 repos/ 파일을 IDE 에 띄운다: 수정 = diff(이번 차례 시작 때 ↔ 지금), 새 파일 = 열기, 삭제 · 생성물 · 잠금파일 = 표에만. 한 번에 최대 `ide-max` 개(기본 5), 같은 내용은 다시 띄우지 않는다. IDE 창은 앞으로 가져온다. 팀 기본값은 끔. 함께 차례 끝 보고 표(repo · 브랜치 · 커밋 · 푸시 · 바뀐 파일)가 화면에 바로 뜬다(기본 켬, 에이전트가 다시 쓰지 않는다) |
| `kedovi timestamp [on\|off\|team]` `[--team]` | 답변 첫 줄 시각 표시를 끄거나 켤 때 | 켜짐(기본)이면 Claude Code 답변 첫 줄에 요청 받은 시각(yyyy-MM-dd HH:mm:ss)이 나온다. 작업 시작 시각이고 끝 시각은 아니다. 이 PC 값이 팀 값보다 먼저, `team` 은 이 PC 값을 지운다. `--team` 은 팀 기본값(팀장) |
| `kedovi team-mode enforce run off\|warn\|block` `[--after 분] [--team]` | 팀원 · 위임이 오래 돌 때 | 일하는 팀원(Claude Code 팀 모드) · 위임 작업의 경과가 상한(기본 60분, 팀 값)을 넘으면 멈출 때 한 번 막고 계속할지 사용자에게 묻게 한다(기본). 같은 대상은 상한만큼 지나 다시 |
| `kedovi team-mode enforce answer off\|warn\|block` `[--team]` | 질문에 답보다 작업 보고가 먼저 나올 때 | 요청이 질문(물음표 · 「~지 않나 · 맞아 · 돼」)이면 답 첫 줄을 그 답으로 하라고 알리고, 답의 기준은 글자가 아니라 직전 대화에서 사용자가 확인하려는 것이라고 함께 알린다(단계가 있는 질문은 나눠 답하기, 정반대로 갈리면 되묻기). 멈출 때 **마지막 답변 글**의 첫 문장에 판단(예 · 아니오 · 모름 · 「○○ 까지는 끝났고 남은 건 △△」 · 기준을 묻는 되물음)이 없으면 한 번 막는다(기본). 「없지만 · ~것입니다 · ~가 좋습니다」 처럼 이어 말하거나 설명으로 맺은 답도 판단으로 본다. 막히면 앞 답을 되풀이하지 않고 질문의 답 한 줄만 덧붙인다 (앞 답은 이미 화면에 나갔으므로). 알림이면 요청 때 한 줄만 |
| `kedovi team-mode enforce plan off\|warn\|block` `[--team]` | 코드를 고치기 전에 계획을 보였는지 | 요청마다 코드 repo 첫 수정 전에 답변에 `착수 전 확인:` 머리말이 없거나 그 안에 목적(왜) · 성공 기준 칸이 없으면 알린다(기본: 요청마다 한 번, `단순 수정 (이유)` 한 줄은 예외). 메인이 코드 repo 수정을 에이전트에게 맡길 때(조사 · 리뷰 제외)도 보고, 맡기기는 알림 수준에서도 첫 번 한 번 되돌린다 (맡긴 뒤의 알림은 늦기 때문). 막기면 보일 때까지 수정을 막는다. 문서 · 스타일 두 줄 이하는 제외 |
| `kedovi team-mode enforce edge off\|warn\|block` `[--team]` | 상태 · 주문 · 돈 · 동시 실행 · 공유 상태를 바꾸는 작업에서 어긋나는 경우를 빠뜨릴 때 | 착수 전 확인에 「어긋나는 경우」 표(상태 × 사건 → 기대 결과 → 근거 ID → 시험 이름)가 없거나 비었으면 알린다(기본: 요청마다 한 번). 완료를 보고할 때 시험 이름이 빈 행이 있으면 한 번 되돌린다. `해당 없음 (이유)` 한 줄과 단순 수정은 예외. 막기면 표가 보일 때까지 수정을 막는다. Claude Code |
| `kedovi team-mode enforce clarity off\|warn` `[--team]` | 채팅 답의 「ai가 · 서버가」 가 누구인지 되묻게 될 때 | 답에 주체가 모호한 말이 있거나 상태 줄이 에이전트 이름뿐이면 다음 요청 때 에이전트에게 한 줄 알린다(기본). 막지 않는다. 「ai · 서버 · 배치」 는 그 말로 불릴 수 있는 repo 가 여럿일 때만 보고, 더할 말은 `vars.writing.vagueActors` |
| `kedovi team-mode enforce hot off\|warn` `[--team]` | 같은 파일을 수정으로 여러 번 고치고 있을 때 | 최근 14일에 수정(fix) 커밋이 5건 이상인 파일을 고치려 하면 파일마다 한 번 알리고, 구조부터 볼지 판단을 적게 한다(기본). 기간 · 건수는 `vars.hotfile.days` · `vars.hotfile.fixes`. Claude Code |
| `kedovi team-mode enforce main off\|warn\|block` `[--team]` | 메인이 작업하느라 대화를 못 할 때 | 메인 대화 전담(기본 막기): Claude Code 메인이 repo 파일을 직접 고치면 훅이 막고 백그라운드 에이전트(작은 수정은 대화 사본)에 맡기게 한다. 알림이면 요청마다 한 번. 워크스페이스 기록 · 밖은 제외. 끄면 한두 파일은 메인이 |
| `kedovi team-mode enforce browser off\|block` `[--team]` | 브라우저 MCP 의 Chrome 이 남을 때 | 메인 · 서브에이전트 · 팀원이 브라우저 MCP(playwright · chrome-devtools 등)로 브라우저를 열고 닫지 않은 채 끝내면 한 번 막고 닫게 한다(기본). Claude Code |
| `kedovi team-mode enforce msg off\|block` `[--team]` | 작업 중에 보낸 메시지가 처리되지 않고 넘어갈 때 | 멈출 때 그 사이 끼어 든 사용자 메시지를 찾아, 답변에 `작업 중 받은 메시지: … → 처리함 \| 할 일로 남김` 줄이 없으면 한 번 되돌린다(기본). Claude Code |
| `kedovi team-mode enforce check off\|warn\|block` `[--team]` | 리뷰 전에 검사를 돌렸는지 | 리뷰 위임 · 리뷰 에이전트 지시서에 `검사: <명령> 통과` 줄이 없으면 막는다(기본). 순서: 구현 → 해당 검사 → 리뷰 → 수정 → 해당 검사. 검사가 없는 변경은 `검사: 없음 (사유)` |
| `kedovi team-mode enforce ask off\|block` `[--team]` | 에이전트가 결정을 선택지 창 없이 글로 물을 때 | Claude Code 에서 번호 선택지 2개 이상인 결정 질문을 질문 창 없이 끝내면 훅이 한 번 막고 질문 창으로 다시 묻게 한다(기본). 자리 비움(텔레그램 결정) 세션은 제외 |
| `kedovi team-mode enforce status off\|block` `[--team]` | 에이전트가 기다리며 멈췄는데 사용자가 일하는 중으로 알고 기다리는 것을 막을 때 | Claude Code 에서 팀원(일하는 중 · 대기)이나 리더의 백그라운드 작업이 남은 채 멈추는데 답변에 `지금 도는 것: … · 예상 종료: … · 사용자가 할 일: …` 줄이 없으면 훅이 한 번 막는다(기본). 끝남 알림(텔레그램)에도 일하는 팀원 · 대기 팀원 · 백그라운드 작업 수가 한 줄 붙는다 |
| `kedovi team-mode enforce idle off\|warn\|block` `[--after <분>] [--remind <분>] [--team]` | 일을 마친 팀원이 대기로 오래 남는 것을 잡을 때 | Claude Code agent teams 에서 대기 10분을 넘긴 팀원이 있으면 리더가 멈출 때 훅이 한 번 막고 이름과 대기 시간을 알린다(기본). 리더는 종료하거나 보고에 대기 사유를 적는다. 같은 팀원은 30분 뒤에 다시 알린다. `warn` 은 요청 시작 때 한 줄만, `off` 는 끈다. 훅은 팀원을 종료하지 않는다. 시간(`--after` · `--remind`)은 팀 값 |
| `kedovi team-mode enforce name off\|warn\|block` · `roster off\|warn` `[--team]` | 역할 에이전트 규칙을 훅으로 지키게 할 때 | `name`: Claude Code agent teams 가 켜진 PC 에서 역할 에이전트를 이름(`name`) 없이 띄우면 훅이 막는다(기본) · 경고만 · 끈다. `roster`: 한 요청의 첫 역할 에이전트 때 실행 방식 · 구성표를 알렸는지 한 줄을 넣는다(기본, 막지 않는다) · 끈다. 이 PC 값은 팀 값보다 세게만 |
| `kedovi ai plan claude\|gpt <요금제>` `[--team]` | 요금제를 바꿨을 때 | 회사별 요금제(여유도 빠듯 · 넉넉 · 종량). 보통은 `kedovi ai` 화면에서 고르고, 이 PC 로그인 정보의 요금제가 미리 골라져 있다. 요금제는 id(`max20x`)나 화면 이름(`ultra` · `max`)으로 쓴다 |
| `kedovi models profile <이름> [--team]` · `models set <역할> <도구> <모델> [--team]` · `models allow-higher on\|off` · `kedovi agent --claude\|--codex` | AI 에게 시킬 때 | 화면 없이 같은 일을 한다. AI 콘솔에서 "리뷰는 GPT 로 바꿔줘" 처럼 말하면 `kedovi` 스킬이 이 명령을 쓴다 |
| `kedovi team edit allow\|deny` · `admins [id…]` | 팀장이 설정 수정 권한을 정할 때 | 불가면 팀장만 `workspace.json` · 팩을 바꾸고, 팀원은 자기 핸드오프와 로드맵(`handoffs/PLAN.md`)만 커밋한다 |
| `kedovi team lead add\|remove <username>` · `leads` · `add <username> --nick 이름 --repos a,b` · `repos <username> <a,b\|->` · `nick <username> <이름>` | 팀장 · 팀원 · 담당 repo · 부를 이름을 정할 때 (팀장) | 팀원은 담당 repo 만 고치고 나머지는 훅 · 커밋 검사가 막는다. 에이전트는 nickname 으로 부른다 |
| `kedovi team whoami [--refresh]` | 이 PC 가 누구로 판정되는지 볼 때 | 저장소 계정 username · nickname · 팀장/팀원 · 고칠 수 없는 repo |
| `kedovi team add\|remove <id…>` · `members` · `restrict on\|off` | 리더가 팀 명단을 관리할 때 | `workspace.json` 의 `team` 에 명단을 둔다 (id = 그 사람 워크스페이스의 `git user.name`). `restrict on` 이면 명단 밖 사람은 `kedovi start` 가 멈춘다 |
| `kedovi team watch` `[--rw] [--print]` | tmux 팀원 창을 볼 때 | 지금 이 워크스페이스 팀의 팀원 tmux 창(소켓 `claude-swarm-<번호>`, 세션마다 바뀜)을 찾아 읽기 전용으로 붙는다. `--rw` 는 입력도, `--print` 는 명령만 (복사해 다른 터미널에서). 나오기: Ctrl+B 뒤 D |
| `kedovi team [id] [--take 번호…\|all]` | 팀 상황을 볼 때 · 인수할 때 | 모두의 핸드오프를 모아 누가 언제 무엇을 얼마나 했는지 (원격 기준, 읽기만). id 를 주면 그 사람 자세히, `--take` 는 옛 워크스페이스에서 커밋돼 있던 그 사람 TODO 항목을 내 TODO 로 옮긴다 (TODO 는 개인 할 일이라 이제 커밋하지 않는다). 이 PC 에서 띄운 agent teams 팀원은 실제 상태(일하는 중 · 대기 · 종료 요청 뒤 남음 · 종료됨(등록만 남음))와 경과 · 창 위치(tmux 창 · 메인 안)를 보이고, 대기가 길거나 종료 요청에 승인이 없으면 ⚠ 로 알린다 |
| `kedovi notify setup` | 텔레그램 알림을 켜고 바꿀 때 | 설정 화면 하나에서 알림 수준 · 양방향 대화 · 자리 비움 · 개인 봇 · 팀 방 · 고급 · 시험 발송을 고른다. 이미 한 것은 바꾸기 · 제거 |
| `kedovi reset` | 이 PC 설정을 처음 상태로 되돌릴 때 | 이 PC 설정(`.agents/local.json`) · 텔레그램 채널 · 세션 임시 기록 · 개인 지침 · 텔레그램 토큰 중 골라서 지운다. 팀 설정 · repos · 핸드오프는 그대로. 워크스페이스를 통째로 지우는 것은 `kedovi remove` |
| `kedovi notify` · `notify my …` · `notify team …` | 화면 없이 (AI 에게 시킬 때) | 알림 상태 · 개인 봇 연결과 켜고 끄기 · 팀 봇 연결과 팀 방 지정 · 공지 ([알림](notify.md)) |
| `kedovi handoff find <티켓·기능>` · `check` · `index` · `archive` · `organize` | 지난 기록을 찾을 때 · 기록이 커졌을 때 | 모든 사람의 핸드오프 기록에서 파일:줄로 찾기 · 크기 검사 · 색인 · 보관 · 정리 후보. `check` 는 운영 결함 기록의 빈 칸(발견 · 분류 · 해소)도 막는다 |
| `kedovi budget start\|extend "<작업>" <시간>` · `done` · `status` · `report [--month YYYY-MM]` | 작업 시간을 재고 돌아볼 때 | 시간 예산(1.5배 넘으면 계속할지 묻는다). `report` 는 월간 집계: 끝낸 작업 수 · 예산 초과율 · 1.5배 넘김 · 걸린 시간과 예산 대비 중앙값. 이력은 이 PC 의 `.agents/history/budget.jsonl` (커밋하지 않는다) |
| `kedovi defects check` · `report [--month YYYY-MM]` | 운영 결함을 기록 · 회고할 때 | 작업별 기록 머리가 「종류: 운영 결함」 인 기록의 발견 · 분류 · 해소 칸 검사, 월간 집계(분류별 건수 · 잠복 = 원인 커밋부터 발견까지 · 해소 시간 = 발견부터 해소까지). 분류 목록은 `vars.defects.categories` |
| `kedovi defects trend [--days 14] [--repo R] [--json]` | 구현 뒤 결함이 줄고 있는지 잴 때 (2주마다 같은 방식으로) | 코드 repo 의 최근 커밋 중 수정(fix) 비율, 배포 뒤 수정(고친 줄을 넣은 커밋이 수정 전에 이미 배포 브랜치에 있던 것), 수정이 만든 문제의 수정, 원인 분류별 건수. 같은 원인이 배포 뒤에 3건이면 검사 · 린트 후보로 알린다. 원인 커밋은 `git blame` 추정, 배포 브랜치는 `vars.defects.deployBranch` |
| `kedovi defects draft [--days 14] [--repo R] [--write]` | 배포 뒤 수정을 결함으로 남길 때 | 배포 뒤 수정 가운데 결함 기록이 없는 것의 초안. `--write` 면 `handoffs/<나>/topics/결함-<repo>-<커밋>.md` 로 쓴다 (원인 분류 추정 · 왜 못 잡았나 · 같은 모양을 찾은 결과 · 막는 장치 칸). 수정 커밋 전에 훅이 알린다 (`vars.defects.onCommit`) |
| `kedovi plan` · `--short` · `--json` · `--report [시작 [끝]]` · `init` · `check` | 진행 정도를 볼 때 · 단계를 끝냈을 때 · 주간 보고 | 로드맵(`handoffs/PLAN.md`): 단계 흐름 · 지금 단계 표 · 이번에 생긴 것(커밋 · 새 파일 · ID) · 다음. 이슈형은 이슈 보드: 상태별 건수 · 진행 중 이슈 표 · 멈춘 이슈 ⚠ · 개선 후보. `--report` 는 이슈형 기간 보고(기본 오늘까지 7일: 운영 반영 · 진행 중 · 새 접수 · 보류 · 멈춘 이슈). `--json` 은 다른 도구(전광판 등)용, `check` 는 갱신 누락 경고. `external "<위치>"` · `external off` 는 일정 정본이 밖(GitLab 마일스톤 등)일 때 그 위치를 적어 PLAN.md 경고를 끈다 |
| `kedovi docs build [repo]` · `check` | 사람 문서 · 화면설계서 · 테이블 정의서를 고쳤을 때 | 워크스페이스 `docs-site/`(사람 문서 원본) → `.agents/site/` (커밋 안 함, 연결한 기획 repo 도 같은 사이트). `docs-site/` 가 없는 옛 구조면 기획 repo 의 md → 그 repo 의 `docs-site/`. 정의 ID 앵커 · 근거 색인 · 뷰어 · 정의서 폴더마다 ERD. `check` 는 md 와 생성물이 어긋났는지 (기획 repo pre-commit 도 막는다). 옵션 · 경고는 아래 「docs build 자세히」 |
| `kedovi docs adopt <기획 repo> [--dry-run]` | 옛 기획 repo 를 워크스페이스 문서로 옮길 때 | 00-overview · 10-system · 20-features · 25-policies · 30-screens · 40-data · 45-api · 90-decisions · md · originals 를 `docs-site/` 의 개요 · 설계 · 기능 · 화면 · 데이터 · 자료실로. 미리보기 표 먼저, 링크 고침, 원본 repo 는 그대로, 손댄 문서와 겹치면 멈춤(`--force`). 끝나면 다음 할 일(`kedovi repo remove` · 커밋)을 알린다 |
| `kedovi docs ai-docs` | AI 자료 규칙을 볼 때 | `ai-docs/` 의 맨 위 파일 · README 목록에 없는 폴더 · 머리 줄(한 줄 요약 · 날짜 · 관련 ID) 없는 파일을 알린다 (막지 않음) |
| `kedovi delegate watch [id]` · `status [id]` · `list` | 다른 도구에 맡긴 리뷰 · 작업(Claude Code ↔ Codex)이 지금 무엇을 하는지 볼 때 | `watch` = 상대 에이전트가 읽은 파일 · 찾기 · 실행한 명령 · 고친 파일 · 중간에 한 말을 생기는 대로 한 줄씩(다른 터미널에서), 끝나면 요약. `status` = 경과 · 개수 · 최근 동작을 한 번. id 를 빼면 마지막 실행 중 작업 |
| `kedovi models limits` · `set <parallel\|total\|leaders\|members>=<수> …` · `clear` `[--team]` | 상한이 생각보다 낮게 묶일 때 | 실제 적용 값과 정한 곳(프로필 · 팀 직접 값 `workspace.json agents.limits` · 이 PC 직접 값 · 요금제)을 표로. `set` 직접 값 넣기, `clear` 직접 값 지우고 프로필 · 요금제대로. 이 PC 값은 팀 값보다 낮게만. `kedovi ai show` 의 `limits` 에도 적용 값과 정한 곳 |
| `kedovi report new "<제목>"` · `link <파일>` · `list` · `check` · `open [파일]` · `serve` · `stop` | 보고가 길어 채팅에서 읽기 힘들 때 | 자세한 보고(바뀐 파일 · 검증 표 · 근거 · 남은 것)를 `.agents/reports/<날짜>/<시각>.md`(이 PC, 커밋 안 함)에 쓰고 문서 사이트의 「기록 › 보고」 화면으로 본다. `new` 가 틀 · 링크를 주고 문서 사이트 서버를 뒤에서 띄운다 (아래 「기록 탭 자세히」). 틀만 만들고 채우지 않은 보고는 목록에 「작성 중」 으로 나오고 `check` 가 알린다 |
| `kedovi draft list` · `template <형식>` · `check --file <파일> [--type <형식>] [--repo <이름>]` · `config --file <파일>` | 이슈 · MR · 완료 댓글 · 주간보고 · 보고를 쓰거나 올리기 전에 | 형식별 틀(작업 항목 `task` · 결함 `bug` · `mr` · 완료 댓글 `done` · 주간보고 `weekly` · 보고 · 위키 `report` · 기획 문서 `plan`)을 꺼내고, 빈칸 자리표시자 · 필수 절 · 긴 글머리(개조식) · 이 PC 에만 있는 것(보고 링크 · `.agents` · 임시 폴더 · 로컬 브랜치 · push 안 한 커밋) · 소스 코드 표현(파일:줄 · 소스 파일명 · 함수 호출은 막고, 클래스 · 변수 이름 모양은 알림만)을 본다. repo 에 GitLab · GitHub 틀이 있으면 그 절이 먼저. 쉬운 글 항목은 알리기만 한다. `config` 는 설정 파일 주석을 본다. 같은 검사를 gitlab 팩 도구 · `gh` · `glab` 명령 훅 · 기획 repo 커밋 훅이 한다 |
| `kedovi team-mode enforce long off\|block` `[--team]` | 답이 길게 올라올 때 | 마지막 답이 `vars.report.maxLines`(기본 25)줄이나 표 12줄을 넘는데 `자세히: <링크>` 가 없으면 보고 페이지로 옮기라고 한 번 되돌린다(기본). 되돌아온 답은 앞 답을 되풀이하지 않고 `자세히: <링크>` 한 줄만 덧붙인다. 요청에 「자세히 · 전부 · 길게」 가 있으면 보지 않는다. 정기 진행 현황(첫 줄 「진행 현황 · 진행 상황」)은 `vars.report.progressLines`(기본 50)줄까지 · 표 줄 수는 보지 않는다. Claude Code |
| `kedovi team-mode enforce perm off\|block` `[--team]` | 밤새 맡긴 에이전트가 권한 질문에 멈출 때 | 서브에이전트(작업 리더 · 그 아래 팀원)의 권한 질문(위험한 rm · 셸이 풀지 못하는 복합 명령 · ask 규칙)은 메인 화면에만 떠서 아무도 답하지 않으면 몇 시간씩 멈춘다. 기본은 바로 거절하고 다른 방법(명령 나누기 · 스크립트 파일, 삭제는 경로를 보고로 넘기기)을 알린다. 메인 세션의 질문은 그대로. Claude Code |
| `kedovi team-mode enforce draft off\|warn\|block` `[--team]` | 이슈 · MR · 댓글에 빈칸이 올라가거나 기획 문서가 긴 글머리로 쌓일 때 | 사람이 읽는 글을 올리기 전(gitlab 팩 이슈 · MR 도구, `gh` · `glab` 이슈 · PR · MR 명령)과 기획 repo 커밋 때 `kedovi draft check` 와 같은 검사를 한다. 기본은 막기, `warn` 은 알리고 통과. 기획 repo 커밋은 더한 줄만 보고, 새 문서는 같은 폴더 `_template.md` 의 절까지 본다 |
| `kedovi team-mode enforce hold off\|block` `[--team]` | 작업 리더 보고가 중간에 끊길 때 | 작업 리더가 자기 팀원이 도는 채 차례를 끝내려 하면 한 번 되돌려, 끝남 알림을 기다리며 단계 보고를 하게 한다 (Claude Code, 기본 막기) |
| `kedovi trace run --test <테스트>` · `run --request "<METHOD> http://localhost:<포트>/<경로>"` `[--data '<본문>'] [-H 'K: V'] [--serve "<명령>"] [--attach <디버그 포트>]` · `run --web "<조작 단계>"` · `run --web --manual` · `list` · `open [파일]` · `auto [on\|off\|run]` · `keep [<건수> [<MB>]]` · `pin\|unpin <파일>` | API · 함수 · 배치 · 화면 동작이 어떤 값으로 어떻게 도는지 볼 때 (trace 팩) | 테스트 한 건 · 로컬 서버 요청 한 번 · 화면 조작을 기록해 이 PC 웹 페이지로 연다: 왼쪽 탄 함수 단계(웹은 사용자 동작부터) · 오른쪽 코드(실행된 줄을 펼치면 회차마다 바뀐 값 · 부른 함수 · SQL · 요청) · 아래 데이터 상세. Java · Kotlin · Python · JS · TS · Node 서버. 리뷰 · 테스트 뒤 자동 기록, 지난 기록은 문서 사이트 「테스트 › 디버깅 기록」. 자세히: [실행 흐름 디버깅](trace.md) |
| `kedovi trace run … --req <요청 번호>` | 기록에 요청작업 번호를 붙인다. 안 주면 진행 중인 요청이 하나일 때 그 번호 |
| `kedovi trace run … --also <repo>@<포트>[=<서버 명령>]` | 부르는 서버도 함께 기록해 한 흐름으로 잇는다 (여러 번 줄 수 있다) |
| `kedovi team-mode enforce report off\|warn\|block` `[--team]` | 서브에이전트 · 리더 보고가 길게 넘어올 때 | 마지막 보고가 `vars.report.agentLines`(기본 20)줄을 넘으면 원문을 `.agents/reports/` 보고 페이지 파일로 보관하고, 킷 역할 에이전트(구현 · 테스트 · 리뷰 · 리더 등)면 결론 · 핵심 · `자세히: <링크>` 로 다시 끝내게 한 번 되돌린다(기본). 알림이면 보관만. 조사 · 계획 같은 다른 에이전트는 보관만. Claude Code |
| `kedovi team-mode enforce screens off\|warn\|block` `[--team]` | 화면을 체크리스트 없이 고치기 시작할 때 (screens 팩) | 정본(프로토타입 · 화면설계서)이 있는 화면의 진입 파일(`@spec` 화면 ID)을 정본 요소 체크리스트 없이 고치면 막는다(기본). 알림이면 화면마다 한 번. 팀원 · 서브에이전트 · 위임 세션 안에서도 돈다. Claude Code · Codex |
| `kedovi tips` | 출력이 너무 많이 올라가 읽기 힘들 때 | Claude Code 화면 기능 안내: `/tui fullscreen`(입력창 고정 · 도구 결과 접힘) · `/focus`(마지막 질문 · 도구 한 줄 요약 · 최종 답만) · `Ctrl+O`(상세 기록 검색). `kedovi start` 가 이 PC 에서 처음 한 번 보여 준다 |
| `kedovi suggest` | 추천받은 킷 기능 · 내 결정 보기, 그만 묻기 · 다시 묻기 | 대화 주제 · 워크스페이스 상태에 맞는 기능(팩 · 명령 · 설정)을 에이전트가 한 세션에 2개까지 답 끝에 한 줄로 묻는다. `set <id> yes\|no` 로 정하면 다시 묻지 않는다 (`--all` = 이 PC 의 모든 프로젝트). `reset [<id>]` 다시 묻기 · `off\|on [--all]` 끄기 |
| `kedovi agents watch` `[--once] [--all] [--json] [--tmux]` | 작업 리더 · 역할 에이전트가 지금 무엇을 하는지 볼 때 (Claude Code) | 메인 → 리더 → 팀원 나무로 상태와 마지막 행동을 2초마다 다시 그린다. 상태: ● 도는 중 · ⏳ 도구 실행 중(긴 시험 등) · ⏲ sleep 명령 · ⏸ 도구 대기(권한 질문일 수 있음: 결과 없는 바로 끝나는 도구가 1분 넘음 · 권한 훅이 질문을 적음) · ◌ 기록 없이 5분 넘음 · ⏹ 끊김(메인 · 사용자가 멈춤) · ✔ 끝남. 이름 없는 서브에이전트(리더 · 리더 아래 팀원)는 tmux 창이 없어 이것으로 본다. `--tmux` 는 tmux 안이면 오른쪽 창으로. 읽기만 |
| `kedovi handoff after-push` `[ask\|auto\|off] [--bundle 시간]` | push 할 때마다 「핸드오프 할까요?」 가 번거로울 때 | 작업 repo 로 push 한 뒤 핸드오프가 없을 때: `ask` 묻기(기본) · `auto` 묻지 않고 기록(이 설정이 기록 커밋 · push 승인, 오늘 섹션이 있으면 덧붙임) · `off` 보지 않기. `--bundle` 은 오늘 핸드오프 뒤 그 시간 안의 push 를 묶어서 시간이 지난 뒤 한 번에 기록(기본 3, 0 = push 마다). 값 없이 실행하면 지금 값. workspace.json `vars.handoff` (팀 값) |
| `kedovi worktree add <repo> <단위>` · `merge <repo> <단위>` · `remove <repo> <단위> [--force]` · `list [--json]` | 같은 repo 를 작업 리더 여럿이 함께 고칠 때 (메인이 한다) | `add` = `.worktrees/<repo>/<단위>/` 에 작업 폴더 (로컬 임시 브랜치 `kedovi/<단위>`, 원격에 안 올림). 있는 브랜치는 `--branch`, 기준 바꾸기는 `--base`. `merge` = 본 작업 트리에 **커밋하지 않은 변경**으로 옮기고 작업 폴더를 지운다. 겹치면 아무것도 지우지 않는다. `list` = 모든 repo 의 작업 폴더와 상태 |
| `kedovi worktree diff [<repo>] [<단위>] [파일]` · `open [<repo>] <단위> [파일] [--max N]` | 작업 리더가 고친 파일을 머지 전에 볼 때 | 작업 폴더를 찾아가 IDE 를 따로 열지 않고 본다. `diff` 만 = 모든 작업 폴더의 바뀐 파일 표(수정 · 새 파일 · 삭제), 단위를 주면 만들 때 시작 지점 대비 diff (커밋한 것 · 커밋 안 한 것 · git 에 안 더한 새 파일까지. 작업 폴더의 색인은 건드리지 않는다). `open` = 그 단위의 바뀐 파일을 지금 쓰는 IDE 에 비교 탭(시작 지점 ↔ 지금)으로, 새 파일은 열기로 띄운다 (`kedovi prefs ide` 의 IDE, 꺼져 있으면 찾아서. 한 번에 `kedovi prefs ide-max` 개, `--max` 로 늘림). 단위 이름이 여러 repo 에 있으면 repo 를 앞에 |
| `kedovi worktree clean [--dry-run] [--branches] [--now]` | 작업 폴더가 쌓였을 때 (세션이 6시간마다 알린다) | 바뀐 파일이 없고 브랜치 내용이 기준 브랜치에 있는(squash 머지 포함) 것을 지운다. 진행 중인데 킷 밖에 있는 것은 `.worktrees/<repo>/` 로 옮긴다. 다른 브랜치는 `--branches` 일 때만 지운다 |
| `kedovi debate list` · `watch [id] [--once]` · `status [id]` · `models [--task code\|design\|docs]` | 토론 모드(여러 모델이 따로 보고 서로 반박)를 볼 때. 시작은 채팅에서 "토론해줘" | `watch` = 다른 터미널에서 모델별 주장 · 판정 · 회차 정리를 실시간으로 (끝나면 닫힘). `--once` = 지금까지만 보여 주고 끝 (채팅에서 물을 때). `models` = 이 PC 에서 쓸 수 있는 모델과 강점 점수, 작업에 맞춘 패널 예시. `status` = 지금 회차 · 모델별 상태 |
| `kedovi docs serve [repo]` · `serve --stop` | Pages 없이 이 PC 에서 문서 사이트를 볼 때 | 생성물을 `http://localhost:<포트>/` 로 연다 (`--port` · `--open`, 이미 떠 있으면 그 주소). 뒤에서 띄운 서버는 `--stop` 으로 끈다. `file://` 로 열면 쪽 이동이 새로고침이 되고 전체 인쇄가 안 된다 워크스페이스 사이트는 화면에서 의견 · 게시판 · 이슈를 쓰고(원격 인증이 있으면 원격 이슈 · 댓글, 없으면 파일 + 그 파일만 커밋), `docs-site/` · `issues/` 가 바뀌면 다시 만든다 (`--no-watch` 로 끔) |
| `kedovi docs pages [on\|off] [repo]` | 문서 사이트를 Pages 로 올릴지 정할 때 | 워크스페이스 사이트: on = CI 가 워크스페이스의 킷으로 빌드해 올리는 CI 파일 (생성물은 커밋하지 않음), off = 그 CI 파일을 지움. 옛 기획 repo 는 CI 파일과 그 repo 의 `docs-site/` 를 커밋 대상으로 두고, 끌 때는 `.gitignore` 로 뺀다. 인자 없이 = 상태 |
| `kedovi docs show <ID>` · `refs <ID>` | 근거를 볼 때 · 결정이 바뀌어 고칠 곳을 찾을 때 | `show` = 그 ID 의 정의 부분만(제목 절 · 표 행 · 문단 · 화면설계서 장). `refs` = 그 ID 가 나오는 곳(기획 · 코드 · 이슈 repo, 파일:줄, ★ 정의 · [동결]). 에이전트도 큰 문서를 통째로 열지 않고 이것을 쓴다 |
| `kedovi docs trace` `[--md] [--new]` | 기획대로 만들었는지 볼 때 | 기획 ID(`vars.docs.traceIds`, 예: FN,SCR,API,AC)와 코드의 `@spec` 주석을 대조. ⚠ 코드에 표시 없는 ID · ⚠ 테스트에 없는 수용 기준(AC-) · ✖ 기획에 정의 없는 ID(오타 · 지운 기능), 각각 파일:줄. `--md` = 추적표(ID · 정의 · 코드 · 테스트), `--new` = 새로 만들거나 고친 진입 파일(컨트롤러 · 화면 · 라우트 등) 중 기획 ID 가 없는 것 (커밋 전) |
| `kedovi gitlab pipeline` | MR · 배포 뒤 파이프라인을 볼 때 | 최근 파이프라인 목록과 맨 위(또는 `--id`) 파이프라인의 단계별 작업 상태. `--ref <브랜치>` · `--mr <번호>`(MR 파이프라인이 없으면 머지 커밋의 것) · `--log`(실패한 작업의 로그 끝부분) · `--json`. 읽기만 한다 (gitlab 팩, `GITLAB_TOKEN`) |
| `kedovi gitlab pipeline --id <ID> --play <작업> --yes` · `--retry <작업> --yes` | 수동 작업(배포 등)을 실행하거나 실패한 작업을 다시 돌릴 때 | `--play` 는 앞 작업이 끝나 manual 이 될 때까지 기다린 뒤 실행하고(created 일 때 눌러 생기는 `400 Unplayable Job` 을 피한다), 끝날 때까지 상태가 바뀔 때마다 한 줄. 앞 작업이 실패해 skipped 면 멈춘다. `--retry` 는 failed · canceled · success 작업만. `--yes` 가 없으면 실행할 내용과 「운영 배포 · 데이터를 바꾸는 작업은 사용자 승인 뒤에만」 확인 문구만 보이고 끝 코드 3. `--timeout 분`(기본 30) |
| `kedovi gitlab wait --mr <번호>` · `--id <ID>` · `--ref <브랜치 · 태그> [--sha <커밋>]` | MR · 머지 · push 뒤 파이프라인이 끝나길 기다릴 때 | 지금 커밋(MR 머리 · 머지 커밋 · 브랜치 · 태그 머리, 짧은 SHA 도 된다)의 파이프라인이 이미 있으면 바로 잡고, 없으면 생길 때까지 먼저 기다리고(다시 push 했으면 옛 파이프라인이 아니라 새 것), 끝날 때까지 상태가 바뀔 때마다 한 줄. 끝 코드: 성공 0 · 실패 · 취소 1 · 시간 초과 4 · 파이프라인이 안 생김 5. 수동 작업에서 멈추면 0 과 `play` 명령 |
| `kedovi gitlab merge <번호> --yes` | 지시받은 MR 을 머지할 때 | 충돌 · 초안 · 토론 · 승인을 확인하고(막 만든 MR 이라 판정 중이거나 파이프라인이 아직 안 생겼으면 몇 초 간격으로 다시 본다), 파이프라인이 돌고 있으면 끝날 때까지 기다린 뒤 MR 머리 커밋으로 머지한다(그사이 push 가 있으면 거부). 머지 커밋 SHA(`merge_commit_sha=…`, `--json`)를 낸다. 이미 머지됐으면 결과만. `vars.gitlab.agentMerge` 가 true 이거나 사람이 터미널에서 칠 때만 한다 |
| `kedovi gitlab create … --json` | 배포 연쇄에서 MR 을 만들 때 | 같은 source→target 의 열린 MR 이 있으면 새로 만들지 않고 그것을 쓴다 (`{iid, url, reused}`) |
| `kedovi gitlab play` · `retry` · `cancel` | 수동 작업 실행 · 다시 실행 · 겹친 파이프라인 취소 | `play --id <ID> --job <작업>` = `pipeline --play` (`--retry` 를 더하면 그 작업이 이미 실패 · 취소됐을 때 다시 실행). `retry --id <ID> --job <작업>` = `pipeline --retry <작업>`, 실패 안내에 나오는 다시 실행 명령도 이 꼴이다. `retry --id <ID>` 는 `--job` 이 없으면 실패한 작업 전부. `cancel --ref <브랜치> [--sha <커밋>]` 은 도는 파이프라인만 (agentMerge 가 true 일 때). 모두 `--yes` 가 없으면 확인 문구만 (끝 코드 3) |
| `kedovi release [repo] [--deploy] [--job <작업>] [--yes] [--dry-run]` | develop 을 운영(release)에 올릴 때 | 배포 전 판정 → release MR(열린 것 다시 씀) → MR 파이프라인 → 머지 → release 파이프라인 → (`--deploy`) 배포 작업을 끝까지. `--yes` 없으면 계획과 판정만 (끝 코드 3). 아래 「release 자세히」 |
| `kedovi gitlab busy [--repo R]` | 로컬 장애 · 시간 시험 전 · CI 가 느릴 때 | 같은 repo · 러너 그룹의 도는 파이프라인과 이 PC 의 무거운 프로세스. 러너가 이 PC 면(`vars.gitlab.localRunner`) 둘이 겹칠 때 경고하고 끝 코드 2. 읽기만 한다 |
| `kedovi gitlab runner-watch add [--repo R] [--interval 초] [--dry-run]` · `check` · `status` | CI 러너 디스크가 차거나 대기열이 밀리는 것을 미리 알고 싶을 때 | 디스크 사용률 · 대기 작업 수와 대기 시간 · 작업 시간 급증(최근 중앙값 대비)을 텔레그램으로 알리고 docker 캐시를 상한에 맞춰 정리한다. 아래 「runner-watch 자세히」 |
| `kedovi team board` `[--all] [--json]` · `kedovi team step --unit <단위> --stage <단계> [--left "남은 단계,…"] [--done …] [--next …] [--eta HH:MM] [--req <요청 번호>]` · `--end 완료\|막힘\|결정 필요` | 작업 리더가 어디까지 했는지 볼 때 | 리더 · 그 팀원은 서브에이전트라 tmux 창이 없다. 리더가 단계마다 · `vars.team.leadReportMinutes`(기본 15)분마다 적은 단계 · 끝난 것 · 다음 · 예상 종료를 표로 보인다. 보고 주기의 두 배 넘게 소식 없으면 ⚠. 리더가 끝난 뒤 10분 · 보고 주기 4배(최소 2시간) 넘게 소식이 없으면 저절로 닫고, 다시 적으면 이어서 연다. **예상 종료는 실측으로, 단계를 적을 때마다 다시 계산한다** (아래 「예상 종료 계산」) |
| `kedovi requests` `[list [--all] [--json] · set <번호> --status 후보\|접수\|진행\|완료\|보류\|취소\|물음\|답함 [--title "제목"] [--agent 이름] [--progress 0~100] [--result "결과"] · merge <후보> <업무> [--title "새 제목"] · table [--codeblock\|--markdown] · link · add "<제목>" · mode [auto\|explicit\|ask] [--team]]` | 내가 말한 일이 반영됐는지 · 끝났는지 볼 때 | 기록 방식(`mode`)은 두 가지다. 자동(`auto`)은 아래처럼 업무로 보이는 말을 저절로 적는다. 말할 때만(`explicit`)은 「요청작업으로 남겨줘」 · 「토픽으로 관리해」 라고 할 때만 적고, 「토픽」 이면 그 일의 작업 기록도 만든다 (이미 적은 업무에 붙는 「진행해」 는 이어 붙임). 정하지 않았으면 조용히 두고 업무로 보이는 첫 말에서 세션마다 한 번 「요청 작업으로 남겨 추적할까요?」 를 묻는다 (이 PC 값 → 팀 값 `--team`). 자동일 때 요청 시작 훅이 업무로 보이는 말을 「후보」 로 `.agents/requests/<id>.md` 에 적고, 에이전트가 그 차례 안에 대화 맥락으로 정한다: 새 업무(접수) · 열린 업무에 합침(merge) · 업무 아님(답함). 애매하면 답 끝에 「#번호 새 작업으로 등록할까요?」 한 줄을 묻고 「응 · ㅇㅋ」 면 접수로. 정하지도 묻지도 않으면 멈출 때 한 번 되돌린다. 후보는 표에 나오지 않는다 (낱말로는 「배포까지 했는데 왜 멈춤?」 과 「배포해」 를 못 가르기 때문). 맞장구 · 백그라운드 작업 알림 · 다른 세션 · 에이전트 메시지 · 예약 실행 · 붙여 넣은 요청 표는 빼고, 짧은 승인 · 「하던 거 계속」 · 「일단 중단」 같은 조작 말은 직전 요청에 붙임. 열린 요청과 같은 말 · 30초 안 같은 말은 새로 적지 않는다. 「얼마나 했어?」 · 「이거 맞음」 · 「배포만 하면 됐었나?」 같은 질문(업무 낱말이 있어도 물음 꼴로 끝나면)은 「물음」 으로 적고 답하면 「답함」 으로 닫으며 업무 표에 올리지 않는다. 질문 뒤 「그럼 고쳐줘」 · 「진행해」 면 그 질문을 이어 업무로 올린다. 진행(%)은 그 요청의 진행판 단위들(리더가 `--req <번호>` 로 남김 · 맡은 에이전트와 같은 이름 · 「#번호」 로 시작)을 합쳐 저절로 계산한다: 끝난 단위는 100, 단위마다 같은 몫, 여럿이면 「1/5 42%」(끝난 단위/전체). 단위가 없으면 `--progress` 로 적은 값 (완료 = 100%). 30분 넘게 진행판 소식 · 진행 갱신이 없으면 결과 앞에 「갱신 없음 n분」. 표의 요청 칸은 채팅 원문 대신 정리한 제목(`--title`)이다 (아래 「요청 제목 자세히」). 열린 요청이 있으면 답변 끝에 표가 붙고, 빠지면 멈출 때 한 번 되돌린다 (`kedovi team-mode enforce req off\|warn\|block`) |
| `kedovi requests code <번호>` `[--json]` | 그 요청으로 바뀐 코드(repo 별 커밋 · 작성 중 변경)와 그 번호의 실행 흐름 기록 묶음. 화면은 문서 사이트 「나 › 요청작업」 의 「코드 · 실행 흐름」 |
| `kedovi team-mode enforce title off\|block` `[--team]` | 요청 표에 채팅 원문이 그대로 보일 때 · 제목 검사를 끄고 싶을 때 | 이번 차례에 업무로 정한 요청(접수 · 「응」 으로 올림 · merge 로 붙인 업무)에 정리한 제목이 없으면 멈출 때 「#번호 제목 정리 안 됨」 으로 한 번 되돌린다 (Claude Code, 기본 막기, 요청 장부가 막기일 때만) |
| `kedovi team-mode requests-format codeblock\|markdown\|team` `[--team]` | 폰(리모트 컨트롤)에서 답변 끝 요청 표가 행마다 카드로 펼쳐져 길어질 때 | 답변 끝 요청 표의 모양. codeblock(기본) = 코드 블록 안 고정폭 표(번호 · 상태 · 맡은 · 요청 · 진행 · 결과, 머리 아래 ─ 줄, 한글은 2칸으로 세어 맞추고 요청 34칸 · 결과 30칸을 세 줄까지 감싼 뒤 … 로 자름) · markdown = 마크다운 표. 멈춤 훅은 두 모양 모두 표로 인정한다 |
| `kedovi cases` `[check\|md\|list\|new] [--strict]` | 시험 구멍 · 추적표를 볼 때 | 대상(기능 · API · 화면) → 케이스 → 자동 시험을 두 방향으로 대조해 판정(통과 · 실패 · 미실행 · 해당 없음)을 센다. 코드에 ID 를 못 다는 프로젝트는 대응표 · 자동 근거로. 자세히: [시험 케이스](test-cases.md) |
| `kedovi cases check --changed [--strict] [--json]` | 이번 작업의 시험 구멍만 볼 때 | 이번에 바뀐 기능 · API · 화면만 필수 관점(날짜 경계 · 일부 실패 · 동시 실행 · 외부 응답 이상, `vars.cases.changedViews`)을 본다. 밀린 구멍은 수만 알린다 |
| `kedovi verify areas` `[--repo R] [--base B] [--run]` · `full [--repo R] [--cmd "명령"]` · `mark --repo R` · `status` | 작업마다 무거운 시험을 전부 돌려 검증이 오래 걸릴 때 | 작업마다는 바뀐 파일의 영역 시험만(`vars.verify.areaMap`: 경로 글롭 → 명령), 전체 실제 스택 시험(`vars.verify.fullCmd`)은 `vars.verify.fullSuite` = `release`(기본)면 릴리스 직전 한 번. `full` 은 통과 커밋을 기록하고, 릴리스 MR(gitlab 팩)이 기록이 낡았으면 경고 |
| `kedovi library` `find <말…> · list · add <파일\|주소> --to <폴더> --summary "<한 줄>" [--ids A,B] [--people]` | 전에 모은 자료를 찾거나 받은 자료를 넣을 때 | AI 자료(`ai-docs/`)와 자료실(`docs-site/자료실/`)을 한 번에 찾는다. 넣으면 머리 줄(요약 · 날짜 · ID)과 폴더 목록을 맞추고, PDF 같은 파일은 짝 설명 파일을 만든다. 웹 검색 · 조사 요청 때 훅이 맞는 자료를 먼저 알린다 |
| `kedovi usage` `[--json]` | 주간 한도가 빨리 찰 때 | 주간 사용률 · 지금 시점 기준 · 오늘 몫 · 단계(보통 · 알림 · 줄임 · 절약) · 줄어든 상한. Pro · Max · Ultra 공통 |
| `kedovi usage continue` `[<%>]` | 오늘 몫을 다 써 멈췄을 때 | 오늘 몫을 더 허용 (기본 5%). 채팅에서 「계속」 과 같다 |
| `kedovi team-mode enforce pace off\|warn\|block` `[--team]` | 주간 사용량 조절을 바꿀 때 | 속도가 빠르면 상한을 줄이고 절약 단계에서 implementer-deep 밖의 Opus 호출을 Sonnet 으로 바꿔 띄운다 (Claude Code, 기본 막기. warn 이면 줄이지 않고 알림만) |
| `kedovi heavy run` `[--name 이름] -- <명령 …>` · `status [--json]` · `set [--max-load 코어당 값]` | 이 PC 에서 겹치면 안 되는 시험을 여럿이 돌릴 때 | 줄을 세워 하나씩(`vars.verify.heavySlots`) 돌리고, 줄 · 예상 시작 · 예상 끝(같은 이름의 최근 성공 시간 중앙값)을 보인다. 코어당 부하 기준(`vars.verify.heavyMaxLoad`)을 주면 부하가 높을 때 기다리고, 오래 기다리면 하나는 시작한다. 기다리는 작업도 바꾼 기준을 바로 따른다. mise 설정이 있으면 mise exec 안에서 돌린다 |
| `kedovi board` | 로드맵 · 핸드오프 · 보고를 사이트로 볼 때 | 문서 사이트의 「기록」 탭을 연다 (보고 · 로드맵 · 핸드오프). 문서 사이트 원본이 없는 옛 구조에서는 현황판을 이 PC 의 `.agents/board/` 에 만들어 연다. 보기 전용 |
| `kedovi screens compare <화면 ID>` | 프로토타입이 있는 화면을 구현한 뒤 | 프로토타입과 구현을 같은 폭(기본 PC 1280 · 폰 390)으로 찍어 나란히 보는 `compare.html` 과 배치 대조(옆 · 아래 · 폭이 바뀐 영역)를 만든다 (screens 팩, Playwright). 결과는 체크리스트 「비교」 · 「배치」 줄로 들어간다. 못 찍으면 「미실행」 이고 완료가 아니다. 찾는 곳 · 옵션은 아래 |
| `kedovi screens inventory <화면 ID>` | 화면 개발 착수 전 | 정본을 정한다: 프로토타입이 있으면 프로토타입, 화면설계서만 있으면 화면설계서, 둘 다 있는데 요소 이름이 다르면 다른 점 표를 보이고 멈춘다(끝 코드 3), 둘 다 없으면 물을 선택지를 보인다(끝 코드 3). 정본의 영역별 요소를 `handoffs/<나>/screens/<화면 ID>.md` 체크리스트(영역 · 요소 · 종류 · 상태 · 데이터 원천 · 판정)로 만든다. 다시 하면 채운 칸을 살려 합친다(`--force` 는 새로) |
| `kedovi screens checklist <화면 ID>` | 착수 전(`--start`) · 완료 전 | `--start`: 데이터 원천 빈 칸이면 실패, 원천 없는 요소는 사용자에게 알릴 목록. 기본: 판정(`구현` · `다름 (이유)` · `뺌 (결정 ID)` · `보류 (후속: 위치)`) 빈 칸, 계약 · 데이터 원천 · 범위 때문에 다른데 결정 ID 없음, 후속 위치에 없는 보류, 판정 없는 배치 차이, 비교 미실행(대체는 사용자 확인이 있어야)이면 실패(완료 아님). 손으로 만든 체크리스트도 열 이름으로 읽는다. `--md` 는 MR 본문 표 |
| `kedovi screens review <화면 ID…> [--implement]` | 화면 구현 · 리뷰를 맡길 때 | 지시서에 넣을 화면 정본 대조 블록: 정본 경로 · 프로토타입 소스 · 요소 체크리스트 · 비교 스크린샷 · 리뷰 기준 「정본에 있는데 구현에 없는 요소 = 블로커」. `--implement` 는 구현 기준 「정본대로 만들고, 계약 · 원천 때문에 못 하면 멈추고 알린다」. `kedovi delegate` 는 역할에 맞게 저절로 넣는다 |
| `kedovi screens slop [경로…] [--changed] [--json]` | 프로토타입을 확정하기 전 · 화면을 고친 뒤 | 화면 파일에서 기계로 잡히는 AI 티(보라 그라데이션 · 그라데이션 글자 · 번짐 그림자 · 흐린 색 덩어리 · 이모지 아이콘 · `transition-all` · 4px 단위가 아닌 일회성 간격 · 800~900 굵기 · 대문자 넓은 자간 · 튀는 반복 애니메이션 · 느낌표 문구 · Lorem 같은 자리 채우기 · 오른쪽 끝에 붙는 선택 상자 화살표)를 파일:줄과 고칠 방향으로 보인다. 경고만 하고 막지 않는다. 경로가 없으면 지금 폴더, `--changed` 는 git 에서 바뀐 파일만. 브랜드라서 일부러 쓴 줄은 `slop-ok` 주석. 커밋 때도 바뀐 화면 파일을 훅이 본다 (`vars.screens.slopOnCommit`). 화면 전체를 다듬는 일은 프로토타입 단계에서 언슬롭 스킬로 한다 (아래) |
| `kedovi screens quality <화면 ID> [--design] [--no-run] [--impl <주소\|/경로>] [--proto <파일\|주소>] [--mock <픽스처>] [--storage <상태.json>]` | 화면을 만든 뒤 (설계 단계는 `--design`) | 8개 영역(레이아웃 · 입력 · 목록 · 상태 · 상호작용 · 호환성 · 접근성 · 사용성)의 점검표를 만들고 자동 측정으로 채운다. 아래 「화면 품질 자동 측정」 표 |
| `kedovi screens audit [--run] [--design] [--json]` | 킷을 업그레이드한 뒤 · 마일스톤 · 배포 전 | 모든 화면의 필수 통과 · 실패 · 판정 없음 · 권장 남음 표. `--run` 이면 화면마다 자동 측정. 절차는 `screen-audit` 스킬 |
| `kedovi screens worst <화면 ID> [--impl <주소\|/경로>] [--mock <픽스처>] [--widths <폭,…>]` | 화면을 만들거나 고친 뒤 | 프로젝트가 정한 가장 긴 값(`screens-worst.json`: 픽스처 · 선택자별 글자 · 숫자 자릿수)을 넣고, 기본 폭과 코드 breakpoint 마다 -1 · 0 · +1 폭에서 글자 잘림 · 겹침 · 안쪽 가로 스크롤 · 높이 0 을 잰다. 결과는 `handoffs/<나>/screens/<화면 ID>.worst.md`. 설정 뼈대는 `--init` |
| `kedovi screens worst --check [--base <브랜치>] [--all] [--strict]` | 배포 전 | 바뀐 화면 파일의 화면마다 결과가 없거나 · 낡았거나(잰 뒤 화면 파일이 바뀜) · 실패가 남았는지. `kedovi release` 가 함께 보고 `vars.screens.worstGate` 가 `block` 이면 막는다 (기본은 알림) |
| `kedovi screens quality-level [public\|standard\|light]` | 프로젝트 성격이 정해졌을 때 (첫 시작 인터뷰가 묻는다) | 공공 사업: KRDS · KWCAG 2.2 · 전자정부 웹사이트 품질관리 지침(브라우저 3종 · 모바일 2종 필수) · 일반 서비스: WCAG 2.2 AA · 사내 도구: 핵심만 |
| `kedovi screens usability` | 마일스톤마다 실제 사용자 평가를 할 때 | 사용성 평가 결과서 뼈대(`docs-site/테스트/사용성-평가.md`, ISO 25062 형식: 과업 · 성공률 · 시간 · 만족도 · 발견한 문제) |
| `kedovi screens import <HTML 파일> <화면 ID> [--from <시안 링크>] [--to <경로>] [--measure]` | 시안(아티팩트 · Pencil 내보내기 · HTML)을 사용자가 확정했을 때 | 프로토타입 정본으로 저장하고 화면 목록 「프로토타입」 칸에 파일과 시안 링크를 남긴다. 저장 위치는 화면 목록 칸 → 이름에 화면 ID 가 든 파일 → `<화면 폴더>/prototype/<화면 ID>.html`. 한 페이지 앱 프로토타입이면 덮지 않는다. `--measure` 면 설계 단계 품질 측정까지 |
| `kedovi screens locate [--dir <폴더,…>] [--list "README.md,README-p{n}.md"] [--prototype "<파일>#{id}"] [--scope <CSS>]` | 화면 폴더 · 프로토타입을 못 찾을 때 | 지금 설정 · 화면 ID 수 · 프로토타입을 찾은 화면 수와, 기획 repo 의 후보(「화면 ID」 표가 있는 폴더 · `prototype/…/index.html`)를 보인다. 인자를 주면 workspace.json `vars.screens` 에 적는다. 한 페이지 앱 프로토타입은 `#{id}` 처럼 화면 ID 자리를 둔다. 큰 화면 목록은 제목 경계에서 `README-p2.md` · `README-p3.md` … 로 나눠도 화면 도구(inventory · compare · import · 커밋 훅)가 모두 읽고, import 는 그 화면 행이 있는 조각을 고친다. 다른 이름이면 `--list "<파일>,<파일-p{n}>"` |
| `kedovi screens check [repo]` | 화면설계서를 쓴 뒤 | 근거 ID 가 색인에 있는지 · 화면 ID 중복 · Description 줄이 결론 한 줄인지(60자 넘음 · 날짜 · 결정 경위는 ⚠) · 기능 ID 누락(`vars.screens.functionIds`, 화면 목록의 「화면 없음」 행은 뺀다) · 화면 목록과 장 대조 (이어지는 장 `data-continues` 는 뺀다) |
| `kedovi datamodel check [repo]` | 테이블 정의서를 쓴 뒤 | ✖ 참조 대상 없음 · 기본키 없음 · 테이블 · 컬럼 중복 · 표 형식. ⚠ 논리명 없음 · 컨벤션 위반(`vars.datamodel`) · 기능 ID 없는 테이블 · 테이블 없는 기능(「없음」 으로 적은 것은 뺀다) |
| `kedovi archrules spring\|react\|fastapi\|nestjs\|django [--repo R] [--dry-run]` | 패키지 구조를 정했을 때 · 구조 규칙을 문장 대신 검사로 지키게 할 때 | 구조 검사 템플릿을 repo 에 쓴다 (있는 파일은 덮지 않고, 넣을 의존성 · 실행 명령을 알려 준다). 무엇이 들어가는지는 아래 「archrules 자세히」 |
| `kedovi views check [--json]` | `vars.backend.layout = component-web` 에서 화면을 더하거나 이름을 바꿨을 때 | 프론트 화면 폴더(화면 루트 아래 `@spec` 화면 ID 가 있는 폴더)와 백엔드 `web/views/<화면 경로>` 폴더를 상대 경로로 비교한다 (대소문자 · `-` · `_` 무시, `customer/<고객>/web/views` 포함). 한쪽에만 있으면 exit 1, 짝이 필요 없는 화면은 `vars.backend.viewsIgnore`. 화면 폴더가 바뀐 커밋에서는 훅이 알린다 |
| `kedovi writes add jooq\|jdbc\|sqlalchemy\|node-pg [--repo R] [--dir 모듈] [--dry-run]` | 저장 로직을 시험으로 지키고 싶을 때 · 시험이 DB 에 무엇을 쓰는지 보고 싶을 때 | 쓰기 보고서 기록기를 repo 에 넣는다 (있는 파일은 덮지 않고, 설정 파일은 없는 키만 더한다. spring.factories 는 같은 키의 값 목록에 덧붙인다). 넣을 의존성 · 시험 연결 · 실행 · 기대값 고정 명령을 알려 준다. 아래 「writes 자세히」 |
| `kedovi writes check [--repo R] [--report <index.json>] [--strict]` | 시험을 돌린 뒤 · 저장 로직 리뷰 때 | 쓰기 보고서와 기능 문서의 「저장」 표를 기능 ID 별로 대조: 표에 없는 쓰기 · 안 쓴 컬럼 · 타입 범위 위험. `--strict` 면 위반 시 exit 1 |
| `kedovi writes open [--repo R]` | 보고서를 화면으로 볼 때 | 최신 보고서 화면(index.html) 경로를 찍고 연다 |
| `kedovi apiledger add node\|python\|java [--repo R] [--dir 모듈] [--dry-run]` | 외부 API 연동을 만들거나 고칠 때 · 장애 시험을 넣을 때 | 외부 API 동작 장부 예시 · 시뮬레이터 · 장부 대조 시험 · 실패 주입 세트 · CI 작업 예시를 repo 에 넣는다 (있는 파일은 덮지 않는다). 자세히는 「운영 검증」 |
| `kedovi apiledger check [--repo R \| --file 장부] [--stale-days N] [--strict]` | 연동 코드를 고친 뒤 · 정기 점검 | 장부 형식 · 미확인 목록 · 확인일이 오래된 것 · timeout 근거 · 시험이 장부 항목을 다 다루는지. 형식 오류면 exit 1, `--strict` 면 오래된 것 · 안 다룬 것도 |
| `kedovi apiledger facts [--repo R \| --file 장부] [--unverified] [--changed]` | 외부 API 가정을 한눈에 볼 때 · 리뷰 전 | 외부 API 사실 대장: 가정 · 상태(실측 · 문서 · 미확인) · 확인일 · 쓰는 코드. `--changed` 는 바뀐 코드가 쓰는 가정만. 리뷰 지시서에 미확인 가정을 쓰는 바뀐 코드가 붙는다. 한 API 의 실측을 다른 API 근거로 쓰면 `check` 가 알린다 |
| `kedovi e2e guard [--repo R] [--dir e2e] [--api "/api/"] [--dry-run]` | e2e 가 흉내 응답으로 돌 때 | 흉내 내지 않은 API 호출이 하나라도 있으면 그 시험을 실패시키는 Playwright 공통 틀을 e2e 폴더에 넣는다 (있는 파일은 덮지 않는다, frontend 팩) |
| `kedovi e2e check [--repo R] [--strict] [--json]` | 공통 틀을 넣은 뒤 | 공통 틀을 거치지 않고 `@playwright/test` 의 `test` 를 바로 쓰는 시험 파일을 알린다. 실제 백엔드로 도는 폴더는 `vars.e2e.guardSkip` |
| `kedovi extremes add postgres` · `check <집계.csv> [--against design] [--strict]` · `fixture <집계.csv> [--out 파일]` | 칸 길이 · 정밀도를 정하거나 바꿀 때 · 실데이터 모양 시험 | 운영 DB 집계 SQL(원문 없이 길이 · null · 최솟값 · 최댓값)을 repo 에 넣고, 칸 정의 대비 여유를 검사하고, 극값 fixture 를 만든다 |
| `kedovi ops add lifecycle\|alerts\|preflight\|all [--repo R] [--dir compose 폴더] [--dry-run]` | compose 스택을 운영에 올리기 전 · 수명 결함(재시작 루프 · 누수 · 좀비)을 막을 때 | release 수명 시험 스크립트 + GitLab CI job · 운영 수명 지표 수집(cron) + Prometheus 경보 규칙 · 배포 전 확인 스크립트 + 설정을 repo 의 `ops/` 에 넣는다 (있는 파일은 덮지 않는다). 자세히는 아래 「ops 자세히」 |
| `kedovi ops preflight [서비스...] [--repo R \| --dir 배포 폴더] [--force] [-- 명령]` | 배포 직전 · 서버에서 수동 작업 전 | 재생성될 컨테이너 · 그때 사라지는 상태 · 도는 배치를 보이고 위험하면 exit 1. 분 주기 작업만 돌면 끝나는 틈을 기다린 뒤 `--` 뒤 명령을 바로 실행 |
| `kedovi ops lifecycle [서비스...] [--repo R \| --dir compose 폴더]` | 수명 시험을 이 PC 에서 먼저 볼 때 | 떠 있는 compose 스택에 release 수명 시험을 돌린다 (실패 있으면 exit 1) |
| `kedovi rules [list \| off <ID> \| on <ID>]` `[--repo <이름,…>]` | 규칙이 팀에 맞지 않을 때 | 킷이 넣은 규칙을 켜고 끈다 (필수 규칙 제외). `--repo` 는 스택 · 언어 규칙을 그 repo 에서만. 바꾸기는 `packs/project/rules` 에 `replaces` (`repos:` 를 더하면 그 repo 만) |
| `kedovi rules ondemand\|always <ID…\|repo-tasks>` | AGENTS.md 가 Codex 한도를 넘을 때 | 상시 규칙을 필요할 때만 읽게 한다 (`rules.onDemand`). `repo-tasks` 는 「repo 별 작업 규칙」의 작업별 표를 `.agents/rules/repo-tasks.md` 로 뺀다. sync 경고가 큰 절을 알려 준다 |
| `kedovi repo add [주소·폴더·이름]` | repo 를 더할 때 | clone · 링크(원격 없는 로컬 repo 도), 또는 이름만 주면 `repos/<이름>` 에 원격 없이 새로 만든다. 인자 없이 = 화면에서 방식(clone · 기존 로컬 폴더 · 새로 만들기)을 먼저 고른다 (레거시 제외. 기획 repo 면 뼈대는 `kedovi init-docs`) → 스택 확인 → sync |
| `kedovi repo add … --group <그룹>` | repo 가 많아 폴더를 나눌 때 | `repos/<그룹>/<이름>` 에 받는다. 이미 그룹을 쓰는 워크스페이스면 화면에서 고른다 ([그룹 폴더](workspace.md#repo-그룹-폴더)) |
| `kedovi repo move <이름> --group <그룹>` · `--no-group` | 있는 repo 를 그룹 폴더로 옮길 때 | 폴더 · worktree 연결 · `workspace.json` · 사람이 쓴 md 의 옛 경로를 고치고 sync (팀장) |
| `kedovi repo group [--apply] [--by remote\|name]` | repo 가 `repos/` 한 단계에 섞여 있을 때 | 주소 경로 기준 그룹 추천 표를 보인다 (겹침이 없으면 이름 앞부분 기준). `--apply` 면 모두 옮긴다 (팀장) |
| `kedovi repo guides` · `<이름> follow\|kit\|ignore` · `--rescan [<이름>]` | 받은 repo 에 원래 CLAUDE.md · AGENTS.md · 룰 · 스킬이 있을 때 | 목록과 따르는 방식을 보여 주고 바꾼다. follow = repo 지침 우선(기본), kit = 킷 규칙 우선, ignore = 무시. 자세히는 [repo 자체 지침](workspace.md#repo-자체-지침) (팀장) |
| `kedovi repo remove <이름> [--delete]` | repo 를 뺄 때 | `workspace.json` · 리뷰 대상에서 지우고 sync, 이름이 남은 문서(README 등)를 알린다. 폴더는 `--delete` 일 때만 지운다 (커밋 안 한 변경 · push 안 한 커밋이 있으면 거부) |
| `kedovi detect` | repo 스택이 바뀌었을 때 | 코드 repo 의 기술 스택을 다시 감지하고 고친다 → repo 별 규칙이 바뀐다 |
| `kedovi detect --hint <스택> --contains <정규식>` | 사내 라이브러리를 거쳐 쓰는 프레임워크가 감지되지 않을 때 | 감지 힌트를 `workspace.json` 의 `stackHints` 에 더하고 다시 감지한다 |
| `kedovi version` `[--latest] [--json]` · `kedovi --version` `[-g\|--ws]` | 설치된 kedovi 버전과 이 프로젝트의 킷 버전을 볼 때 | `version` 은 설치된 kedovi · 이 워크스페이스 킷 · 어긋나면 할 일(`kedovi upgrade` 또는 `npm i -g`) · 이 PC 의 옛 워크스페이스를 표로, `--latest` 면 배포된 최신판도. `--version` 첫 줄은 설치판 숫자(스크립트용), 터미널이고 워크스페이스 안이면 아래에 킷 버전. `-g` = 설치판만, `--ws` = 킷만 |
| `kedovi list` | 워크스페이스를 찾을 때 | 이 PC 의 워크스페이스 이름·킷 버전·경로. init 으로 만들거나 그 폴더에서 `kedovi` 명령을 한 번 쓰면 오른다 (`~/.kedovi/workspaces.json`, 지운 폴더는 자동으로 빠진다) |
| `kedovi help [번호\|명령\|--all]` | 명령을 찾을 때 | 인자 없이 = 자주 쓰는 명령과 분류 목록 (터미널이면 분류를 골라 보기). 번호 = 그 분류의 명령, 명령 이름 = 그 명령의 사용법, `--all` = 전체 |
| `kedovi remove [이름] [--force]` | 다시 만들 때 | 이름을 주면 `kedovi list` 에서 찾아 어디서든, 없으면 지금 폴더의 워크스페이스를 비운다 (`repos/` 포함, `.git`·README·LICENSE 는 남기고 `.gitignore` 는 킷이 넣은 줄만 걷어 내 그 자리에서 다시 init 할 수 있다). 커밋·push 안 한 작업이 있으면 멈추고, 예/아니오 확인 뒤 실행된다. 워크스페이스가 아닌 곳에서 이름 없이 실행하면 안내만 한다. |
| `kedovi init-docs [폴더]` | 기획 repo 가 없을 때 | 기획자 repo 뼈대 생성 (읽는 순서대로: 개요 · 아이디어 · 규모 → 시스템 구성(아키텍처 양식) → 기능(요구 목록 · 영역별 기능 문서 · 업무 규칙) → 화면(목록 · 정책 · 프로토타입) → 데이터 · API → 결정 · 미결, 메뉴 `docs-site.json`)  기획 repo 를 두지 않는 프로젝트는 `workspace.json` 에 `"docsRepo": false` 를 넣으면 sync 의 "기획 repo 가 없습니다" 경고가 꺼진다 (운영·고도화 유형은 처음부터 경고하지 않는다) |
| `kedovi sync` · `check` · `doctor` · `packs` | 필요할 때 | 생성 · 생성물 검사 · 환경 진단 · 팩 목록. `doctor` 의 「메모리」 는 이 PC 의 Claude Code 세션마다 메모리 · 경과 · 하위 프로세스(MCP · 브라우저)와 주인 없이 남은 브라우저 · MCP, Docker VM 을 보인다 (macOS · Linux) |
| `kedovi upgrade [--add 팩]` | 킷 새 버전 후 | 워크스페이스의 생성 도구와 팩을 이 킷 버전으로 (project 팩은 그대로). 몇 버전 뒤져도 한 번에 올라가고 그 사이 변경 기록을 모두 보여 준다. 저절로 켜지 않는 것은 한 줄씩 알린다: 그 유형의 기본 팩인데 꺼진 팩(`--add` 로 켬) · 진행 방식 · 새로 감지되는 스택. 워크스페이스가 이 PC 의 kedovi 보다 높은 버전이면 덮어쓰지 않고 멈춘다 (전역 kedovi 을 먼저 올린다. 일부러 내리려면 `--allow-downgrade`) |
| `kedovi upgrade --all` `[--scan <폴더>] [--yes]` | `npm i -g` 로 새 버전을 받은 뒤 이 PC 의 워크스페이스를 모두 올릴 때 | `kedovi list` 의 워크스페이스(`--scan` 이면 그 폴더 아래에서 찾아 더함)를 버전과 함께 보이고, 옛 버전만 묻고 올린다. 팀장 아님 · 원격에 받지 않은 커밋(팀원이 먼저 올렸을 수 있음) · 커밋 안 한 변경이 있으면 건너뛴다. 끝나면 워크스페이스마다 commit · push 명령을 보여 준다. 새 버전을 받은 뒤 첫 kedovi 명령이 옛 버전 워크스페이스 수를 한 번 알린다 |

### 예상 종료 계산

진행판의 「예상 종료」 는 `18:20쯤 (18:10~18:40, 실측 · 이 작업 속도 ×0.8)` 처럼 보인다. 처음에는 범위가 넓고, 단계를 끝낼수록 이 작업의 실제 속도를 따라가며 좁아진다.

| 요소 | 계산 |
|---|---|
| 단계별 실측 | 단계 종류(계획 · 구현 · 검증 · 빌드 · E2E · 리뷰 · 머지 · 배포)별 최근 실제 시간과 무거운 시험 기록의 25 · 50 · 75% |
| 이 작업 속도 | 이 작업에서 끝낸 단계의 실제 시간 ÷ 같은 종류 실측. 끝낸 양이 많을수록 더 믿는다 (실측 20분어치면 반, 60분어치면 3/4) |
| 배율 | 이 작업 속도와 지난 작업들의 예상 대비 실제 비율을 위 믿음만큼 섞는다 |
| 지금 단계 | 배율을 곱한 실측에서 이 단계에 쓴 시간을 뺀다. 이미 넘겼으면 쓴 시간의 30% 쯤 더 걸린다고 본다 |
| 기록 없는 단계 | 보고 · 확인 · 재실행 같은 마무리는 5분, 나머지는 전체 단계 실측으로 대신 세고 리더의 `--eta` 를 함께 보인다 |
| 범위 | 단계별 오차를 제곱합으로 합친다. 작업 속도를 많이 알수록 좁힌다 |

AI 티 없는 화면 (screens 팩):

| 단계 | 하는 일 |
|---|---|
| 방향 | 프로토타입 · 시안 · 화면 디자인을 만들거나 다듬자는 말이 오면 훅이 순서를 넣어, 에이전트가 손대기 전에 방향 5줄(제품 · 성격 · 세계 · 색을 쓸 순간 · 시그니처)을 제안하고 승인받는다. 따로 부르지 않아도 된다 (한 세션에 한 번, 「AI 티 · 촌스럽」 처럼 직접 말하면 다시) |
| 손질 | 언슬롭(unslop) 스킬이 있으면 그 스킬로 간격 · 색 · 아이콘 · 문구 · 글꼴 · 배치 · 세부 · 그림 · 움직임 순으로 다듬는다. 없으면 깔았을 때 얻는 것(AI 티를 위치까지 짚음 · 제품에 맞는 방향 · 단계별 손질 · 라이브 주소 점검)을 보이고 권하며, 좋다고 하면 설치까지 한다. 안 쓰기로 하면 다시 권하지 않는다: Claude Code `claude plugin install unslop --marketplace heydamir/unslop` (이 PC 의 모든 프로젝트, 팀 공유는 `--scope project`) · Codex 는 저장소의 `skills/unslop` 폴더를 `~/.agents/skills/` 에 복사 |
| 토큰 | 정한 값을 `<화면 폴더>/prototype/tokens.css` 에 둔다. 구현 지시서(`kedovi screens review --implement`)가 이 파일로 테마를 맞추라고 적는다 |
| 검사 | `kedovi screens slop` 이 0개이거나 남은 줄에 `slop-ok` 이유가 있으면 확정하고 스크린샷을 찍는다 |

`kedovi screens compare` 찾는 곳 · 옵션:

| 항목 | 내용 |
|---|---|
| 프로토타입 | `--proto` → 화면 목록의 「프로토타입」 칸 (`README.md` 와 조각 `README-p2.md` … 모두, 이름 틀은 `vars.screens.list`) → `prototype/` 아래 이름에 화면 ID 가 든 파일 → `vars.screens.prototype` 주소 틀 (`kedovi screens locate`) |
| 구현 | `--impl <주소 · /경로 · 파일>` → 화면 진입점 `@spec` 줄의 `@route /경로` (앞부분 `vars.screens.appUrl`) |
| 배치 대조 | 제목이 있는 영역(카드 · 패널 · section · `data-area`)을 제목으로 짝지어 비교. 범위 `--scope <CSS>` · `vars.screens.scope` |
| 그 밖 | `--widths` · 로그인 `--storage <상태.json>` · 백엔드 없이 `--mock <픽스처.json · .har>`(기본 `vars.screens.mock`) · `--find`(찍지 않고 찾은 것만) |

### docs build 자세히

- `--out` 은 대상 폴더(워크스페이스 사이트는 워크스페이스 루트) 기준 상대 경로 또는 절대 경로.
- 워크스페이스 사이트는 `assets/site-db.json`(기능 머리 줄 · 마일스톤 · 문서 목록 · repo 넣은 방식)도 만든다.
- 원본 주소 파일 `docs-site.json` 은 이미 있거나 기획 repo · 워크스페이스 루트일 때만 만든다. 그 밖(제품 repo 의 `docs/` 등)은 `--write-config` 를 줄 때만.
- 정의서 폴더가 git 무시 대상이면 ⚠ 한 줄.
- 문서 점검 경고: 큰 문서 · 머리말 이력 · 같은 문장 · 긴 표 칸 · 문단형 표 · 칸 안 경위 · 그림 없는 큰 문서 · 메뉴 「기타」 · 규모 문서 없음.

### archrules 자세히

| 스택 | 쓰는 파일 | 검사 |
|---|---|---|
| Spring | ArchUnit 테스트 (`src/test/java/<기준 패키지>/archrules/`) | 패키지 배치 · 접미사 → 계층 · 기능 경계 · static 은 Logger 만 · 중첩 타입 금지 · 인스턴스 필드 private |
| React | `eslint.boundaries.config.js` | FSD 레이어 방향 · 다른 slice 는 index 로만 · 생성 API 값은 api 세그먼트에서만 |
| FastAPI | `.importlinter` + 역할 파일 검사 도구 | 기능 안 계층 방향 · config · shared → feature 금지 · 파일 허용 목록 · 역할 파일 클래스 · 상수 |
| NestJS (component-web) | `.dependency-cruiser.cjs` | feature → web 금지 · config · shared → feature · web 금지 · 화면끼리 금지 · web → 기능 저장소 금지 · 공통 → customer 금지 · 기능 안 컨트롤러 금지 |
| Django (component-web) | `.importlinter` + 화면 구조 검사 도구 | feature → web 금지 · config · shared → feature · web 금지 · 기능 앱 안 views · urls · serializers 금지 · web 파일 목록 · 화면끼리 금지 · web 은 기능의 services · selectors · models · exceptions 만 · 고객사 경계 |

`vars.backend.layout = component-web` 이면 Spring 과 FastAPI 에도 web 층 검사가 더해진다: 최상위 feature · web · config · shared · customer, `web/views/<화면 경로>/<계층>` · `web/api/<묶음>/<계층>` 배치, 기능 안 진입점 금지, feature → web 금지, 화면끼리 금지, web 은 기능의 공개 계층만, 공통 → customer 금지. 이때 `spring.packageLayout = feature-first` · `fastapi.packageLayout = feature` 여야 한다 (아니면 sync 가 알리고 archrules 가 멈춘다).

구조는 `vars.spring.packageLayout` · `vars.react.packageLayout` · `vars.fastapi.packageLayout` · `vars.backend.layout` 으로 고른다. 역할 클래스 도우미 0개 검사는 `vars.cleanCode.helperMethods` 가 `none` 일 때만 켜진다.

### writes 자세히

| 스택 | 기록 방식 | 출력 · 승인본 |
|---|---|---|
| `jooq` | jOOQ 실행 리스너 (Spring 시험) | `build/write-report` · `target/write-report`, 승인본은 시험 리소스의 `write-report/approved` |
| `jdbc` | DataSource 감싸기 (JdbcTemplate · JPA 의 JDBC) | 위와 같음 |
| `sqlalchemy` | SQLAlchemy 엔진 이벤트 (pytest) | `.write-report`, 승인본 `tests/write-report/approved` |
| `node-pg` | pg 풀 감싸기 | `.write-report`, 승인본 `test/write-report/approved` |

`check` 판정: 표에 없는 쓰기 · ✖ 타입 범위(자릿수 · 길이 초과, 넓은 값 출처 · DB 오류 22003 · 22001)는 위반, 안 쓴 컬럼 · ⚠(한도에 닿음 · 소수 반올림)은 경고. 보고서 시험의 기능 ID(수용 기준 ID 포함)로 기능 절에 묶는다. 무엇을 · 어떻게는 [쓰기 보고서](write-report.md).

### 기록 탭 자세히

보고 · 로드맵 · 핸드오프는 문서 사이트 한 곳에서 본다. 서버도 문서 사이트 서버 하나다 (`kedovi docs serve`, `kedovi start` 가 뒤에서 띄운다).

| 화면 | 내용 | 원본 |
|---|---|---|
| 기록 › 보고 | 보고 목록과 본문. 자리 글이 남은 보고는 「작성 중」 | `.agents/reports/` (이 PC 에만, 커밋 안 함) |
| 나 › 요청작업 | 이 PC 사용자 본인의 요청만 (여럿이 써도 남의 것은 안 보임). 열린 업무 · 업무 전체 · 물음과 후보까지. 정리한 제목과 원문 | `.agents/requests/<id>.md` |
| 기록 › 로드맵 · 핸드오프 | 로드맵 · 공용 기록 · 사람별 핸드오프와 작업 기록 | `handoffs/` (커밋하는 기록) |

| 항목 | 내용 |
|---|---|
| 보이는 곳 | 이 PC 의 문서 사이트에서만 탭이 보인다. 사이트 빌드(Pages)에는 넣지 않는다 |
| 넣지 않는 까닭 | 보고 · 요청작업은 이 PC 에만 있고(커밋 안 함), 핸드오프는 세션마다 바뀌어 서버가 작업 폴더를 그때그때 읽는다 |
| 보고 링크 | `kedovi report new` · `link` 가 문서 사이트 주소로 준다 |
| 옛 보고 링크 | 전에 받은 보고 서버 주소는 문서 사이트 서버가 그 포트를 듣고 새 화면으로 넘긴다 |
| 요청작업 링크 | `kedovi requests link`. 답변 끝 요청 표가 길면 표 대신 「요청작업: <주소>」 한 줄을 쓴다 |
| 요청작업 패널 | Claude Code 에서 채팅 옆에 열린 요청만 보여 준다 (끝난 요청 · 물음은 숨기고 후보는 건수만). 플러그인이지만 따로 설치하지 않는다: `kedovi start` 가 처음 한 번 켤지 묻고, 켜면 함께 띄운다. `claude` 를 직접 띄우면 안 보인다. 켜고 끄기 `kedovi prefs request-pane on\|off`, 세션 안에서 다시 열기 `/request-pane`. Codex 에는 없다 |
| 요청 목록 자리 | `kedovi start` 가 `.agents/requests/` 가 없으면 만들고, 옛 자리(`handoffs/<id>/topics/`)에 내 요청 목록이 있으면 옮긴 뒤 한 줄로 알린다 |
| 옛 구조 | 문서 사이트 원본(`docs-site/`)이 없는 워크스페이스는 전처럼 보고 서버와 현황판을 따로 쓴다 |

### 요청 제목 자세히

요청 표의 요청 칸에는 채팅 원문이 아니라 에이전트가 정리한 작업 제목이 나온다.

| 항목 | 내용 |
|---|---|
| 제목 꼴 | 「대상: 할 일」. 할 일이 여럿이면 ① ② ③ |
| 조건 · 결정 | 사용자가 정한 것만 괄호로 한 번 (예: 잔액 추정 없음) |
| 넣지 않는 것 | 구어체 · 감탄 · 되묻는 말. 한 항목은 40자 안팎 |
| 넣는 때 | 업무로 정할 때 `set <번호> --status 접수 --title "…"` |
| 합칠 때 | `merge <후보> <업무> --title "…"` 로 그 업무의 제목을 고친다 (할 일 번호를 더하거나 조건을 고침) |
| 원문 | 채팅 원문과 이어 붙인 말은 장부의 원문 칸에 남는다. 표에는 나오지 않는다 |
| 손으로 더한 줄 | `add` 로 적은 글이 그대로 제목이 된다 |
| 옛 행 | 제목이 없는 행은 지금처럼 원문을 보인다 |
| 검사 | 업무로 정한 요청에 제목이 없으면 멈출 때 한 번 되돌린다 (`kedovi team-mode enforce title`) |

예: 「팝업 · 폼 버튼: ① 오른쪽 정렬 (전 화면) ② 사용량 표시 (잔액 추정 없음)」

### release 자세히

| 단계 | 하는 일 | 멈출 조건 |
|---|---|---|
| 1. 배포 전 확인 | develop 머리와 같은 트리의 develop 파이프라인이 성공했는지, 그 파이프라인 뒤로 CI 설정(include 의 다른 프로젝트 파일 · ref)이 바뀌지 않았는지, repo 확인 명령(`releaseCheck`)이 통과하는지 | 실패면 develop 파이프라인을 새로 돌리고 다시 판정. 그래도 실패면 멈춤 |
| 2. release MR | develop → release MR. 열린 MR 은 다시 쓴다 | MR 을 만들 수 없음 |
| 3. MR 파이프라인 | 끝까지 기다린다 | 실패 · 취소 · 시간 초과 |
| 4. 머지 | 충돌 · 승인 · 파이프라인을 확인하고 머지 (`vars.gitlab.agentMerge`) | 머지할 수 없음 |
| 5. release 파이프라인 | 머지 커밋의 파이프라인을 끝까지 | 실패 · 안 생김 |
| 6. 운영 배포 (`--deploy`) | 배포 수동 작업을 실행하고 끝까지 | 작업 없음 · 배포 실패 |

- 파이프라인은 하나씩: 같은 repo(`repos[].gitlab.runnerGroup` 이 같으면 그 repo 들까지)에 도는 파이프라인이 있으면 끝난 뒤 다음 단계로 간다.
- 일시 오류: 실패한 작업 로그 끝부분이 레지스트리 · 네트워크 일시 오류 모양(i/o timeout · connection reset · TLS handshake timeout · proxyconnect · 레지스트리 502/503/504 · 러너 시스템 실패)이면 그 작업만 `vars.gitlab.retryMax`(기본 2)번까지 다시 실행한다. 모양은 `vars.gitlab.retryPatterns` 로 더한다. 그 밖의 실패는 바로 멈춘다. 운영 배포 작업은 일시 오류여도 다시 실행하지 않고 다시 실행 명령을 보이며 멈춘다 (반쯤 적용된 배포 보호, `vars.gitlab.retryDeploy` 를 켜면 다시 실행).
- repo 설정(`workspace.json` 의 `repos[].gitlab`): `deployJob`(배포 작업 이름) · `releaseCheck`(확인 명령. 환경변수 `KEDOVI_RELEASE_SHA` · `KEDOVI_RELEASE_TREE` · `KEDOVI_RELEASE_PIPELINE` 을 받고 끝 코드 0 이면 통과) · `runnerGroup`.
- 끝 코드: 0 끝 · 1 실패 · 3 승인 · 선택 필요 · 4 시간 초과 · 5 파이프라인이 안 생김. 쓰는 법은 [운영 검증](ops-verify.md) 의 「release 명령」.

### runner-watch 자세히

- `add` 는 설정(`runner-watch.json`) · macOS launchd plist(기본 600초) · Linux systemd service · timer 를 만들고 등록 명령을 보인다. 등록은 러너가 도는 머신에서 사람이 한다. 기본 폴더는 이 PC 의 `~/.config/kedovi/runner-watch/<프로젝트>/`, `--repo R` 이면 `repos/R/ops/runner-watch/` 에 스크립트까지 복사한다 (다른 머신으로 옮겨도 돈다).
- `check` 는 새로 생기거나 풀린 경보만 알린다 (같은 경보는 `notify.repeatMin` 분마다). 알림 명령이 실패 코드를 내면 다음 주기에 다시 보낸다. `--dry-run` 은 알림 · 정리 없이 보이기만.
- 캐시 상한: docker 빌드 캐시가 `cache.docker.builderKeepGB` 를 넘으면 그만큼만 남기고, 회수 가능한 이미지 중 `imageUntilHours` 지난 것을 지운다. 러너 캐시 폴더(`cache.dirs`)는 `maxGB` 를 넘으면 경보, `cache.clean` 을 켜면 오래된 것부터 지운다.
- 토큰은 파일에 쓰지 않는다: 환경변수 → `kedovi secret` → git credential.

### ops 자세히

| 넣는 것 | 파일 (`<compose 폴더>/ops/`) | 도는 곳 |
|---|---|---|
| `lifecycle` | `lifecycle-test.sh` · `lifecycle.gitlab-ci.yml` | release 브랜치 CI (개발 루프 대기 0) · 이 PC (`kedovi ops lifecycle`) |
| `alerts` | `container-metrics.sh` · `container-lifecycle.rules.yml` | 서버 cron 1분 → node_exporter textfile → Prometheus 경보 |
| `preflight` | `preflight.sh` · `preflight.conf` | 배포 폴더 (서버에 kedovi 이 없어도 bash 로) · 이 PC (`kedovi ops preflight`) |

- 스크립트는 docker CLI 와 bash 만 쓴다 (jq 없음). 값은 `workspace.json` vars: `ops.repo`(대상 repo) · `ops.dir`(기본 `ops`) · `ops.metricsPrefix`(지표 접두사) · `branch.release`(CI job 이 도는 브랜치).
- `preflight` 끝 코드: 0 통과 · 1 위험해서 멈춤 · 2 설정 · 환경 오류. 강제는 `--force` 또는 `PREFLIGHT_FORCE=1`. 설정 형식과 판정은 [운영 검증](ops-verify.md) 의 「배포 전 확인」.

AI 연결 방식과 시작 도구는 **워크스페이스마다** 정하고 `.agents/local.json` 에 저장한다 (이 PC 전용, git 공유 안 함). 구독·게이트웨이는 사람마다 다르기 때문이다.

## `kedovi init` 화면

```screen
◇ 프로젝트명           영문 소문자와 - 만, 문자로 시작 (예: new-stocker). 지금 폴더 아래 <이름>/ 을 만든다
◇ repo 등록: 종류       ● 코드 ○ 참고 자료 (레거시) ○ 기존 기획 repo 연결 ○ 없음(처음만)
   → 방식 (clone · 기존 로컬 폴더 · 새로 만들기(코드만)) → 값
◇ repo 등록             ● 추가 ○ 확정   (기본은 추가. 다 넣었으면 확정을 직접 고른다)
◇ <호스트> 의 협업 도구  github.com·gitlab 이 든 주소는 자동 판단, 모르는 호스트만 묻는다
◇ repo 폴더 묶기        repo 3개 이상이고 주소 경로 · 이름 앞부분이 겹칠 때만
◇ 이대로 만들까요?
   … 워크스페이스 생성 · repo clone · 스택 감지 …
◇ repos/<이름> 스택     감지 결과 [맞음] [고치기] [건너뛰기]  (repo 마다)
   고치기 → 서버/클라이언트 → (클라이언트면) 웹·데스크톱·모바일·워치·TV → 프레임워크 → 세부(예: Spring MVC·WebFlux·Batch…) → DB
   모르는 단계는 Enter 로 건너뛴다
◇ 쓰는 AI              ○ Claude 만  ○ GPT 만  ● Claude + GPT  ○ AI 게이트웨이
   게이트웨이 → 찾은 주소 확인(또는 주소 · 키 환경변수 이름) → 모델 목록 조회 → 메인 모델 Claude · GPT
   역할 구성은 자동 (두 회사 = 섞기, 한 회사 = 한 회사 모델만). 단일 모델은 kedovi ai compose single
◇ 팀 기본 모델 프로필   최고 · 표준 · 절약 · 역할별로 직접 고르기
◇ claude 에 항상 붙일 인자   없음 · 계획 먼저 · 파일 수정은 자동 · 확인 없이 실행 · 직접 입력 (이 PC 전용)
   … 첫 커밋 chore: init workspace (원격 없음) → 다음: kedovi start (방향 인터뷰) · 팀과 나누기: kedovi remote add <주소>
```

**Esc 는 이전 질문으로**(첫 질문에서는 취소), Ctrl+C 는 전체 취소. 폴더는 마지막 "이대로 만들까요?" 에서 예를 누른 뒤에만 만든다.
프로젝트 폴더를 미리 만들 필요 없이 **상위 폴더에서** `kedovi init` 한다 (그 이름의 빈 폴더 안에서 해도 겹쳐 만들지 않는다). 안에 파일이 있는 폴더·이미 워크스페이스인 곳은 막는다. 워크스페이스 안에서 실행하면 바로 멈추고 `kedovi type` 을 알린다 (분석·설계 → 구축처럼 유형이 바뀌어도 같은 워크스페이스에서 바꾼다).
repo 이름은 주소 끝 폴더명에서 자동으로 정한다. 스택·역할·브랜치는 `workspace.json` 에서 고치고 `kedovi sync`.
스크립트로 만들 때는 `node <킷>/bin/kit.js init <폴더> [--type new|modernization|enhancement|consulting] [--approach feature|sprint|full|issue] --packs … --code … --docs … --legacy …` (유형 기본 new · 진행 방식 기본 기능 단위. 첫 커밋까지 하고, 방향 인터뷰 전 상태로 만든다).

## 화면 품질 자동 측정

`kedovi screens quality` 가 실제 브라우저(Playwright)로 재는 것. 저장 요청(GET 이 아닌 요청)은 서버로 보내지 않고 가짜 성공으로 답한다.

| 항목 | 재는 방법 | 근거 |
|---|---|---|
| 잘린 글자 · 겹침 | 넘쳐서 잘린 글자, 전체 값 보기 없는 말줄임, 버튼 · 입력 · 제목 상자 겹침 | KRDS 레이아웃 |
| 해상도 · 리플로우 · 확대 | 1280 · 768 · 390 스크린샷, 320px 가로 넘침(표 · 스크롤 영역 예외), 절반 폭(200% 확대) | WCAG 1.4.10 · 1.4.4 |
| 상태 화면 | 목록 요청을 빈 값 · 500 · 끊김 · 403 · 4초 지연으로 바꿔 안내 문구 · 로딩 표시 | KRDS 피드백 |
| 중복 제출 | 입력을 채우고 제출을 두 번 눌러 같은 저장 요청이 몇 번 나가는지 | ISO 25010 사용자 오류 방지 |
| 키보드 · 포커스 · 누르는 영역 | Tab 으로 모든 조작 요소에 닿는지, 포커스 표시, 24px 미만이면서 이웃과 가까운 대상 | WCAG 2.1.1 · 2.4.7 · 2.5.8 |
| 접근성 규칙 | axe-core WCAG 2.2 AA (명도 대비 · 대체 텍스트 · 라벨 · 언어 등) | WCAG 2.2 AA · KWCAG 2.2 |
| 호환성 | Chromium · Firefox · WebKit, Android · iOS 기기 흉내 | 전자정부 웹사이트 품질관리 지침 |
| 오류 · 속도 | 페이지 · 콘솔 오류, 가장 큰 내용이 그려진 시간(참고값) | ISO 25010 신뢰성 · 성능 효율성 |

> 자동 측정은 문제의 일부만 잡는다. 낭독기 · 문구 · 대화상자 · 되돌리기 · 사용성은 사람이 보고 점검표 판정 칸에 적는다. 도구가 없으면(axe-core · Firefox · WebKit) 그 항목은 「미실행」 으로 남고 받는 명령이 함께 나온다.

