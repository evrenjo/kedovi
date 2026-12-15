---
name: kedovi
description: 워크스페이스 설정을 바꾸거나 확인하는 요청을 kedovi 명령으로 처리한다 (비밀값(토큰) 확인 · 옮기기 · 텔레그램 알림 · 팀 공지 · 모델·프로필·AI 연결 방식(구독·게이트웨이)·시작 도구·규칙 켜고 끄기·팀 명단·설정 수정 권한·repo 추가·스택 감지·진단·팀 현황·킷 업그레이드 · 팩 켜기 · 원격 붙이기 · 방향 인터뷰 끝냄 · 진행 방식(기능 단위 · 스프린트 · 전체 · 이슈형) · 유형 바꾸기 · 분야(웹 · 게임 · 장치 · IoT) · 로드맵 보기 · 문서 사이트 · 기획 문서 ID 찾기 · 화면설계 · 데이터 설계 검사). "모델 바꿔줘", "리뷰는 GPT 로", "이제 Claude 만 써", "게이트웨이 모델 다시 받아", "이 규칙 꺼줘", "repo 추가해줘", "팀원 추가", "설정 잠가줘", "킷 업데이트", "텔레그램 알림 켜줘", "팀 방에 공지해줘", "스프린트로 바꿔줘", "로드맵 보여줘", "FN-001 어디서 써?", "GitLab 토큰 확인해줘", "토큰 옮겨줘" 같은 요청에 쓴다.
---

# kedovi: 워크스페이스 설정을 명령으로

워크스페이스 설정은 파일을 직접 고치지 않고 **kedovi 명령**으로 바꾼다 (생성물이 함께 맞춰진다). 명령은 모두 화면 없이 도는 형태로 쓴다.

`kedovi` 이 없다고 나오면(에이전트 셸의 PATH 에 없을 때) 워크스페이스 루트의 `.agents/bin/kedovi` 을 같은 인자로 실행한다 (이 PC 의 kedovi 을 가리킨다). 그것도 없으면 사용자에게 터미널에서 `kedovi` 명령을 한 번 실행해 달라고 한다.

## 1. 요청 → 명령

| 요청 | 명령 | 범위 |
|---|---|---|
| 지금 모델 보기 | `kedovi models` (화면 없이 실행하면 표: 팀 구성 · 성향 · 역할별 등급과 출처, `--json` 은 JSON) | 보기 |
| 원격 붙이기 · push ("원격 붙여줘 <주소>", "GitLab 에 올려줘") | `kedovi remote add <주소> --yes` (origin 추가 · GitLab · GitHub 판별 · 공개 repo 확인 · `push -u origin HEAD`, push 없이는 `--no-push`). 지금 원격 = `kedovi remote`. 공개 repo 면 실행 전에 사용자에게 확인받는다. 붙인 뒤 문서 사이트 Pages CI · 웹훅 안내까지 | 팀 (팀장) |
| 문서 사이트 원격 연결 다시 ("사이트 웹훅 다시 설정해줘", "Pages 연결해줘") | `kedovi remote setup` (Pages CI · Pages 주소 · GitLab 파이프라인 트리거 + 웹훅. 토큰이 없으면 손으로 하는 법을 그대로 전한다) | 팀 (팀장) |
| 방향 인터뷰 끝냄 · 다시 | `kedovi kickoff` (지금 상태) · `kedovi kickoff done` (인터뷰 결과를 남긴 뒤) · `kedovi kickoff again` (다음 시작에서 다시). 인터뷰 자체는 `kickoff` 스킬 | 팀 (팀장) |
| 진행 방식 보기 · 바꾸기 | `kedovi approach` (지금 값) · `kedovi approach feature\|sprint\|full\|issue` (기능 단위: 설계 기준 뒤 기능마다 명세 → 설계 → AI 구현 → 검증 → 배포, 새 워크스페이스 기본 · MVP · 스프린트: 최소 기능부터 기능 단위 스프린트 · 데모 · 회고, 워터폴 · 전체: 전체 설계 뒤 구축, 이슈형: 운영 · 유지보수의 이슈 보드). 기본 단계 그대로인 로드맵은 새 뼈대로 바뀐다. "작게 시작하자" · "스프린트로" · "이슈 단위로 관리" 같은 말에 쓴다 | 팀 (팀장) |
| 유형 바꾸기 | `kedovi type <new\|modernization\|enhancement\|consulting> [--approach a] [--code 이름,…]` (분석·설계 → 구축 · 고도화 등. 현행 repo 중 고칠 것을 개발 repo 로 · 진행 방식 · 로드맵 새 뼈대, 지난 로드맵은 남김 · 그 유형의 빈 문서 쪽과 탭 이름). 바꾸기 전에 무엇이 바뀌는지 보여 주고 확인받는다 | 팀 (팀장) |
| 분야 보기 · 바꾸기 | `kedovi domain` (지금 값 · 목록) · `kedovi domain web\|game\|device\|iot` (웹 · 앱 · 게임 · 웨어러블 · 장치 · IoT · 임베디드. 분야 규칙 팩을 켜고, 문서 사이트에 그 분야의 빈 쪽 · 기능 문서 틀을 더한다. 고친 파일은 그대로) | 팀 (팀장) |
| 역할 에이전트 상한 확인 · 바꾸기 | `kedovi models limits` (적용 값 · 정한 곳 표) · `set total=30 leaders=3 … [--team]` · `clear [--team]` (직접 값 지우고 프로필 · 요금제대로) | 이 PC · 팀 |
| 팀원 tmux 창 보기 (Claude Code agent teams) | `kedovi team watch` (읽기 전용으로 붙음) · `--rw` (입력도) · `--print` (명령만, 채팅에서는 이것을 사용자에게 보여 준다) | 읽기만 |
| 보고 페이지 (긴 보고를 채팅 대신 문서 사이트의 「기록 › 보고」 화면으로) | `kedovi report new "<제목>"` (파일 · 링크를 준다. 그 파일에 쓰고 채팅엔 결론 · 핵심 · `자세히: <링크>`) · `link <파일>` · `list` (채우지 않은 보고는 「작성 중」) · `check` (자리 글이 남은 보고 찾기) · `open [파일]` · `serve` (문서 사이트 서버 하나) · `stop` · 긴 답 검사 `kedovi team-mode enforce long off\|block [--team]` · 에이전트 보고 보관 `kedovi team-mode enforce report off\|warn\|block [--team]` | 이 PC |
| 사람이 읽는 글 틀 · 검사 ("이슈 틀 줘" · "MR 본문 검사해줘" · "주간보고 형식") | `kedovi draft list` · `kedovi draft template task\|bug\|mr\|done\|weekly\|report\|plan` (틀을 꺼내 쓴다) · `kedovi draft check --file <파일> [--type <형식>] [--repo <이름>]` (빈칸 자리표시자 · 필수 절 · 긴 글머리 · 이 PC 에만 있는 것 · 소스 코드 표현 · 쉬운 글 알림) · `kedovi draft config --file <파일>` (환경 · 설정 파일 주석) · 수준 `kedovi team-mode enforce draft off\|warn\|block [--team]` (기본 막기: gitlab 도구 · gh · glab · 기획 repo 커밋) | 이 PC · 팀 |
| 시험 케이스 (구멍 · 추적표 · 판정. "시험 구멍 어디야" · "케이스 없는 기능" · "추적표 만들어줘") | `kedovi cases` (요약 · 케이스 없는 대상 · 필수 관점 구멍 · 시험과 잇지 못한 케이스 · 실패) · `cases md` (추적표) · `cases list [--verdict 실패]` · `cases new` (바뀐 대상 중 케이스 없는 것) · `cases check --changed` (바뀐 대상만 필수 관점). 쓰는 법은 규칙 「시험 케이스 쓰기」, 틀은 `docs-site/테스트/` | 보기 |
| 실행 흐름 디버깅 (trace 팩, Java · Python · 웹 화면 · Node: API · 함수 · 배치 · 화면 동작을 줄마다 값 · SQL · 요청과 함께 웹으로) | `kedovi trace run --test <테스트>` (Java `<클래스>#<메서드>` · Python `tests/<파일>.py::<이름>` · JS `<파일>::<이름>`, Playwright e2e 면 화면까지) · `run --request "<METHOD> http://localhost:<포트>/<경로>" [--data '<본문>'] [-H 'K: V'] [--serve "<명령>"] [--attach <디버그 포트>]` (로컬 서버 요청 한 번) · `run --web "goto /x; click text=…"` · `run --web --manual` (화면) · `list` · `open [파일]` · 공통 `[--repo <이름>] [--dir <경로>] [--sql off]`. 리뷰 · 테스트 뒤 자동 기록 `auto [on|off]` · 지금 `auto run [--dry-run]` · 보관 `keep [<건수> [<MB>]]` · `pin|unpin <파일>`. 지난 기록은 문서 사이트 「테스트 › 디버깅 기록」. 순서는 debug-trace 스킬 · 요청작업 번호 붙이기 `run … --req <번호>` (안 주면 진행 중 요청) · 여러 서버 한 흐름 `run … --also <repo>@<포트>` (부르는 서버도 함께 기록) | 이 PC |
| 화면이 너무 많이 올라가 읽기 힘들 때 | `kedovi tips` (Claude Code `/tui fullscreen` · `/focus` · `Ctrl+O` 안내, 사용자가 직접 친다) | 읽기만 |
| 기능 추천 보기 · 그만 묻기 · 다시 묻기 · 끄기 (훅의 「기능 추천」 에 사용자가 답했을 때 기록) | `kedovi suggest` · `set <id> yes\|no [--all]` · `reset [<id>]` · `off\|on [--all]` | 이 PC (`--all` = 모든 프로젝트) |
| 에이전트 진행 보기 (Claude Code: 작업 리더 · 역할 에이전트 · 리더 아래 팀원, 이름 없는 서브에이전트도) | `kedovi agents watch` (2초마다 새로 그림) · `--once` (채팅에서는 이것) · `--all` (끝난 것까지) · `--json` · `--tmux` (tmux 안이면 오른쪽 창에) | 읽기만 |
| 작업 폴더 (worktree) | `kedovi worktree add <repo> <단위> [--base <ref> \| --branch <브랜치>]` (`.worktrees/<repo>/<단위>`) · `merge <repo> <단위>` (본 작업 트리에 커밋하지 않은 변경으로 옮기고 작업 폴더 · 임시 브랜치 삭제, 겹치면 멈춤) · `remove <repo> <단위> [--force]` · `list` (모든 repo 의 작업 폴더 · 상태). 같은 repo 를 여러 작업 리더가 동시에 고칠 때 (`team` 스킬 「작업 리더」). `git worktree add` 를 직접 쓰지 않는다 (훅이 막는다) | 개인 |
| 리더가 고친 것 머지 전에 보기 ("리더 작업 보여줘" · "작업 폴더 변경 보여줘" · "IDE 로 띄워줘") | `kedovi worktree diff` (모든 작업 폴더의 바뀐 파일 표) · `kedovi worktree diff [<repo>] <단위> [파일]` (시작 지점 대비 diff, 커밋 안 한 것 · 새 파일까지) · `kedovi worktree open [<repo>] <단위> [파일] [--max N]` (지금 쓰는 IDE 에 비교 탭으로, 새 IDE 창을 열지 않음) | 이 PC |
| 끝난 작업 폴더 정리 ("worktree 정리해줘") | `kedovi worktree clean [--dry-run] [--branches] [--now]`: 바뀐 파일 없고 브랜치 내용이 기준 브랜치에 있는(squash 머지 포함) 작업 폴더를 지운다. 진행 중인데 킷 밖에 있는 것은 `.worktrees/<repo>/` 로 옮긴다 | 개인 |
| 로드맵 보기 · 점검 | `kedovi plan` (흐름도 · 지금 단계 표 · 다음, 이슈형은 이슈 보드) · `kedovi plan --short` (한 줄) · `kedovi plan check` (갱신 누락 ⚠) · `kedovi plan --report [시작 [끝]]` (이슈형 주간 보고) | 보기 |
| 일정 정본을 밖에 둘 때 (GitLab 마일스톤 · 외부 일정표) | `kedovi plan external "<위치>"` (workspace.json `vars.plan.external` 에 적고 handoffs/PLAN.md 갱신 경고를 내지 않는다) · `kedovi plan external off` (PLAN.md 를 다시 정본으로) · `kedovi plan external` (지금 값). "일정은 GitLab 마일스톤에서 관리해" 같은 말에 쓴다 | 팀 |
| 팀 구성 바꾸기 | `kedovi team-mode auto\|fixed` · `prefer <역할> <claude\|codex>:<모델>` (`--team` 은 팀 기본값, 팀장) | 이 PC · 팀 |
| 훅 강제 수준 (팀 모드에서 이름 없는 역할 에이전트 · 구성표 알림) | `kedovi team-mode enforce name off\|warn\|block [--team]` (기본 막기) · `kedovi team-mode enforce roster off\|warn [--team]` (한 요청의 첫 역할 에이전트 때 실행 방식 · 구성표를 알렸는지 한 줄, 기본 알림). 이 PC 값은 팀 값보다 세게만, 낮추려면 팀장이 `--team`. 지금 값은 `kedovi team-mode` | 이 PC · 팀 |
| 메인 대화 전담 · 작업 중 받은 메시지 (Claude Code) | `kedovi team-mode enforce main off\|warn\|block [--team]` (기본 막기: 메인이 repo 파일을 직접 고치면 막고 백그라운드 에이전트에 맡기게) · `kedovi team-mode enforce msg off\|block [--team]` (기본 막기: 작업 사이 끼어 든 메시지를 처리했는지 멈출 때 한 번 되묻기) · `kedovi team-mode enforce browser off\|block [--team]` (기본 막기: 브라우저 MCP 로 연 브라우저를 닫지 않고 끝내면 한 번) · `kedovi team-mode enforce long off\|block [--team]` (기본 막기: 긴 답은 보고 페이지로) · `kedovi team-mode enforce perm off\|block [--team]` (기본 막기: 서브에이전트의 권한 질문은 기다리지 않게 거절하고 다른 방법을 알린다) | 이 PC · 팀 |
| 대기 팀원 점검 (Claude Code 팀 모드에서 일을 마치고 오래 남은 팀원) | `kedovi team-mode enforce idle off\|warn\|block [--after <분>] [--remind <분>] [--team]`. 막기(기본): 멈출 때 한 번 막고 팀원 이름 · 대기 시간을 알림 · 알림: 요청 시작 때 한 줄 · 끔. 대기 상한(기본 10분) · 같은 팀원을 다시 알리는 간격(기본 30분)은 팀 값(`--team`, 팀장) | 이 PC · 팀 |
| 상태 줄 점검 (Claude Code. 팀원 · 백그라운드 작업이 남은 채 멈출 때) | `kedovi team-mode enforce status off\|block [--team]`. 막기(기본): 답변에 「지금 도는 것: … · 예상 종료: … · 사용자가 할 일: …」 줄이 없으면 멈출 때 한 번 막음 · 끔 | 이 PC · 팀 |
| 결정 질문 점검 (Claude Code. 결정 질문을 글로 끝낼 때) | `kedovi team-mode enforce ask off\|block [--team]`. 막기(기본): 번호 선택지 2개 이상인 결정 질문을 질문 창 없이 끝내면 한 번 막고 질문 창으로 다시 묻게 함 · 끔 | 이 PC · 팀 |
| 응답 언어 · 대화 스타일 · 글 형식 ("영어로 답해줘" · "전문가 모드로" · "설명 자세히" · "개조식으로 써줘" · "채팅은 문장으로" 같은 말) | `kedovi prefs` (지금 값) · `kedovi prefs language ko\|en [--team]` · `kedovi prefs style learn\|normal\|expert [--team]` (학습: 단계마다 왜 · 어떻게 · 일반: 지금 수준 · 전문가: 현업 용어 · 결과 · 근거 표와 그림 위주) · 값 자리에 `team` = 이 PC 값 지우고 팀 따름 · `kedovi prefs writing bullet\|prose [--team]` (사람이 읽는 글: 개조식 · 서술식) · `kedovi prefs writing-except chat,plan…\|none [--team]` (개조식에서 뺄 대상: chat · issue · mr · comment · report · weekly · plan) · `kedovi prefs mermaid [install]` (그림을 브라우저로 띄우는 claude-mermaid 플러그인) · `kedovi prefs request-pane [on\|off]` (채팅 옆 요청작업 패널. Claude Code 플러그인이고 `kedovi start` 가 함께 띄운다. "요청 패널 켜줘 · 꺼줘") · `kedovi prefs setup` (터미널 화면). 언어 줄은 다음 요청부터, 출력 스타일은 새 세션부터 | 이 PC · 팀 |
| 바뀐 파일을 IDE 에 띄우기 · 차례 끝 변경 보고 ("바뀐 거 IDE 로 보여줘" · "diff 띄워줘" · "인텔리제이로 열어줘" · "변경 표 끄기" 같은 말) | `kedovi prefs ide off\|auto\|intellij\|vscode\|cursor [--team]` (차례가 끝날 때 이번 차례에 바뀐 repos/ 파일을 IDE 에 diff · 새 파일로 띄움, 팀 기본값은 끔) · `kedovi prefs ide-max <1~20>` (한 번에 띄울 수, 기본 5) · `kedovi prefs change-report on\|off` (차례 끝 repo · 브랜치 · 커밋 · 푸시 · 바뀐 파일 표, 기본 켬). 원격 · 컨테이너에서는 띄우지 않는다 | 이 PC (`--team` 이면 팀) |
| 답변 첫 줄 시각 표시 (Claude Code. "시간 표시 꺼줘" 같은 말) | `kedovi timestamp` (지금 값) · `kedovi timestamp on\|off [--team]` · `kedovi timestamp team` (이 PC 값 지우고 팀 따름). 켜면(기본) 요청 받은 시각(yyyy-MM-dd HH:mm:ss)을 답변 첫 줄에 쓴다 | 이 PC · 팀 |
| 오래 일하는 팀원 · 위임 점검 | `kedovi team-mode enforce run off\|warn\|block [--after <분>] [--team]`. 막기(기본): 일하는 팀원(Claude Code 팀 모드) · 위임 작업의 경과가 상한(기본 60분)을 넘으면 멈출 때 한 번 막고 계속할지 묻게 함 · 알림: 요청 시작 때 한 줄 · 끔. 상한은 팀 값(`--team`, 팀장) | 이 PC · 팀 |
| 질문에 먼저 답하기 | `kedovi team-mode enforce answer off\|warn\|block [--team]`. 막기(기본): 요청이 질문이면 답 첫 줄을 그 답으로 하라고 한 줄 + 마지막 답변 글 첫 문장에 판단(예 · 아니오 · 모름)이 없으면 멈출 때 한 번 막음 (도구를 쓴 차례면 마지막 보고에 다시), 알림: 한 줄만. "질문에 답부터 해" · "보고만 하지 말고 답해" 같은 말에 쓴다 | 이 PC · 팀 |
| 착수 전 확인 | `kedovi team-mode enforce plan off\|warn\|block [--team]`. 알림(기본): 요청마다 코드 repo 첫 수정 전에 답변에 「착수 전 확인:」 이 없으면 한 번 알림, 막기: 보일 때까지 수정을 막음. 문서 · 스타일 두 줄 이하는 제외 | 이 PC · 팀 |
| 채팅 답 읽기 쉬움 알림 (모호한 주체 · 에이전트 이름뿐인 상태 줄) | `kedovi team-mode enforce clarity off\|warn [--team]` (알림 기본: 걸리면 다음 요청 때 한 줄, 막지 않음. 더할 말은 `vars.writing.vagueActors`) | 이 PC · 팀 |
| 어긋나는 경우 표 · 자주 고치는 파일 알림 (Claude Code) | `kedovi team-mode enforce edge off\|warn\|block [--team]` (알림 기본: 상태 · 주문 · 돈 · 동시 실행 · 공유 상태를 바꾸는 작업의 착수 전 확인에 「어긋나는 경우」 표가 없거나 비었으면 알림, 완료 보고 때 시험 없는 행이 있으면 한 번 되돌림) · `kedovi team-mode enforce hot off\|warn [--team]` (알림 기본: 최근 14일 수정 커밋 5건 이상인 파일을 고치기 전에 한 번) | 이 PC · 팀 |
| 리뷰 전 검사 | `kedovi team-mode enforce check off\|warn\|block [--team]`. 막기(기본): 리뷰 위임 · 리뷰 에이전트 지시서에 「검사: <명령> 통과」 줄이 없으면 막음 (검사가 없는 변경은 「검사: 없음 (사유)」) | 이 PC · 팀 |
| 남은 파일 정리 | 찾기 `kedovi tidy [--new] [--repo <이름>] [--count] [--json]` (읽기만: 이번 작업 새 파일 · 안 쓰는 자료 · 링크 없는 문서 · 백업 이름). 지우기는 `tidy` 스킬 절차로 표를 보여 주고 승인 뒤에. "안 쓰는 파일 정리해줘" 같은 요청 | 읽기 |
| 기존 AI 작업 폴더 가져오기 | 훑기 `kedovi import <폴더> [--json]` (읽기만: 분류 · 절대경로 · 비밀값 의심 줄). 옮기기는 `import` 스킬 절차로 계획을 보여 주고 승인 뒤에 | 읽기 |
| 요금제 바꾸기 | `kedovi ai plan claude\|gpt <요금제>` (`--team` 은 팀 기본값). 요금제는 id(`max20x`)나 화면 이름(`ultra`)으로, 틀리면 목록을 보여 준다 | 이 PC · 팀 |
| 프로필 바꾸기 | `kedovi models profile <rich\|standard\|lean\|team> [--team]` (이 PC 값은 팀과 같거나 낮은 것만. `team` = 이 PC 값 지우고 팀 따름. 인자 없이 실행하면 화면에서 고른다) | 이 PC · `--team` 은 팀 |
| 팀원이 팀보다 높은 프로필을 쓰게 | `kedovi models allow-higher on\|off` | 팀 (팀장) |
| 퇴역 모델을 대체 모델로 | `kedovi models --migrate` (sync 가 퇴역 · 퇴역 예정 경고를 냈을 때. 팀 값이 바뀌면 `workspace.json` commit · push) | 이 PC · 팀 |
| 역할 모델 바꾸기 | `kedovi models set <역할> <claude\|codex> <모델\|-> [--team] [--effort <e>]` | 이 PC · 팀 |
| 역할을 상대 회사 모델로 | `kedovi models set reviewer claude codex:gpt-6.2-sol` (Claude 세션의 리뷰를 GPT 에게 위임) | 이 PC · 팀 |
| 연결 방식 보기 | `kedovi ai show` (연결 · 쓰는 AI · 구성 · 게이트웨이 · 역할 모델 · 상한 경고) | 보기 |
| 쓰는 AI 바꾸기 (구독) | `kedovi ai direct <claude\|gpt\|claude,gpt>` | 이 PC |
| 게이트웨이 쓰기 · 모델 목록 다시 받기 | `kedovi ai gateway [--url <주소> --key-env <키가 든 환경변수 이름>]` · `kedovi ai refresh` | 이 PC |
| 역할 구성 | `kedovi ai compose mix\|vendor\|single` (섞기 · 한 회사만 · 단일 모델) | 이 PC |
| 게이트웨이에서 메인 모델 회사 | `kedovi ai main claude\|gpt` | 이 PC |
| 역할 에이전트 상한 | `.agents/local.json` 의 `agents.limits` `{ "parallel": 4, "total": 10 }` 를 고치고 `node bin/kit.js sync` (팀은 `workspace.json`). 이 PC 값은 팀 값보다 낮게만 | 이 PC · 팀 |
| 지난 대화 이어서 시작 | `kedovi start -c`(마지막 대화) · `kedovi start -r <세션 ID>` · `kedovi start -r`(목록). 세션 안에서는 할 수 없으니 사용자에게 명령을 알려 준다 | 이 PC |
| 에이전트 · 팀원을 캐릭터 화면으로 보기 | `kedovi start --pixel-agents`. 이 PC 에 `pixel-agents`(`npm i -g pixel-agents`)가 있어야 한다. 브라우저로 열고 세션이 끝나면 끈다. 세션 안에서는 할 수 없으니 사용자에게 명령을 알려 준다 | 이 PC |
| 시작 도구 바꾸기 | `kedovi agent --claude\|--codex [--args "<인자>"]` | 이 PC |
| 규칙 목록 · 끄기 · 켜기 | `kedovi rules list` · `kedovi rules off <ID…>` · `kedovi rules on <ID…>` · 한 repo 에서만: 끝에 `--repo <이름,…>` (스택 · 언어 규칙) | 팀 |
| AGENTS.md 줄이기 (상시 규칙을 필요할 때만) | `kedovi rules ondemand <ID…\|repo-tasks>` · 되돌리기 `kedovi rules always <ID…>` | 팀 |
| 팀 현황 · 한 사람 · 인수 | `kedovi team` · `kedovi team <id>` · `kedovi team <id> --take <번호\|all>` | 보기 · 내 TODO |
| 팀 명단 · 제한 | `kedovi team add\|remove <id…>` · `kedovi team members` · `kedovi team restrict on\|off` | 팀 |
| 팀장 · 팀원 · 담당 repo · 부를 이름 | `kedovi team lead add\|remove <username> [--nick 이름]` · `kedovi team leads` · `kedovi team add <username> --nick <이름> --repos a,b` · `kedovi team repos <username> <a,b\|->` · `kedovi team nick <username> <이름>`. 팀장은 모든 repo · 설정, 팀원은 담당 repo 만 고친다 (훅 · 커밋 검사가 막는다). "민수 담당은 api" · "지은이도 api 같이 맡아" 같은 말 | 팀 (팀장) |
| 이 PC 사용자 확인 | `kedovi team whoami [--refresh]` (저장소 계정 username · nickname · 팀장/팀원 · 고칠 수 없는 repo). "나 누구로 돼 있어?" · "왜 이 repo 못 고쳐?" 같은 말 | 보기 |
| 설정 수정 권한 | `kedovi team edit allow\|deny` · `kedovi team admins [id…]` | 팀 |
| repo 추가 | `kedovi repo add <git 주소\|폴더\|새 이름> [--kind code\|docs\|issues\|legacy] [--group <그룹>]` (그룹이면 `repos/<그룹>/<이름>`. 이름만 주면 원격 없이 새로 만든다, 레거시 제외) | 팀 |
| repo 그룹 폴더로 옮기기 | `kedovi repo move <이름> --group <그룹>` · `--no-group` (폴더 · workspace.json · 문서의 옛 경로를 고치고 sync) | 팀 (팀장) |
| repo 를 주소 · 이름별 폴더로 묶기 ("repo 폴더 정리해줘") | `kedovi repo group` (주소 경로 기준 추천 표, 겹침이 없으면 이름 앞부분 기준) · `--apply [--by remote\|name]` (모두 옮김: 폴더 · worktree 연결 · 문서 경로 · sync) | 팀 (팀장) |
| repo 안의 기존 AI 지침 | `kedovi repo guides` (보기) · `kedovi repo guides <이름> follow\|kit\|ignore` (follow = repo 지침 우선, 기본 · kit = 킷 규칙 우선 · ignore = 무시) · `kedovi repo guides --rescan [<이름>]` (다시 훑기). "이 repo 의 CLAUDE.md 는 무시해줘" 같은 요청 | 팀 (팀장) |
| repo 빼기 | `kedovi repo remove <이름> [--delete]` (workspace.json · 리뷰 대상에서 지우고 sync, 이름이 남은 문서를 알림. 폴더는 `--delete` 일 때만, 커밋 안 한 변경 · push 안 한 커밋이 있으면 거부) | 팀 (팀장) |
| 스택 다시 감지 | `kedovi detect` · 감지 힌트 `kedovi detect --hint <스택> --contains <정규식>` | 팀 |
| 진단 | `kedovi doctor` | 보기 |
| 비밀값(토큰) 보기 · 확인 | `kedovi secret list [--all]` (이름 · 범위 · 저장소 · 지금 읽는 곳, 값 없음) · `kedovi secret test <이름>` (유효성 · 권한 · 만료) | 보기 |
| 비밀값 넣기 | **AI 가 하지 않는다.** 사용자에게 별도 터미널에서 `kedovi secret set <이름>` (전역은 `--global`) 을 실행하라고 알린다. 값은 숨김 입력이라 대화에 오지 않는다. 사용자가 값을 대화에 붙여 넣으면 쓰지 말고 다시 발급하라고 알린다 | 이 PC |
| 비밀값 지우기 · 옛 위치에서 옮기기 | `kedovi secret rm <이름> [--global]` · `kedovi secret import --global\|--project` (telegram.env · gitlab-token · 환경변수 → OS 저장소, 옛 파일은 *.migrated) | 이 PC |
| 명령에 토큰 넣어 실행 | `kedovi secret exec [--only A,B] -- <명령>` (그 명령에만 환경변수로. 값은 출력하지 않는다) | 이 PC |
| 생성물 다시 맞추기 · 검사 | `kedovi sync` (정본 → AGENTS.md · 스킬 · 훅) · `kedovi check` (생성물이 정본과 같은지 · 예산) | 이 PC |
| 이 PC 의 워크스페이스 목록 | `kedovi list` | 보기 |
| 버전 확인 ("kedovi 몇 버전이야?" · "프로젝트 킷 버전") | `kedovi version` (설치판 · 워크스페이스 킷 · 할 일, `--latest` 최신판) · `kedovi --version` `[-g\|--ws]` | 보기 |
| 명령 도움말 (분류별 · 명령 하나) | `kedovi help [번호\|명령]` · `kedovi <명령> --help` | 보기 |
| 알림 설정 화면 (사용자가 직접) | `kedovi notify setup`: 터미널 화면이라 AI 가 대신 못 한다. 사용자에게 명령을 알려 주고, AI 가 바꿀 때는 아래 명령 | 이 PC |
| 이 PC 설정 초기화 | `kedovi reset <local,channel,state,guide,secrets> --yes` (팀 설정 · repos 는 그대로). 지우기 전에 사용자에게 무엇을 지울지 확인한다 | 이 PC |
| 텔레그램 개인 봇 | 연결은 **AI 가 하지 않는다**: 사용자에게 별도 터미널에서 `kedovi notify my setup` (토큰은 숨김 입력, 봇 바꾸기는 `--new`) 을 실행하라고 알린다. 사용자가 토큰을 대화에 붙여 넣으면 쓰지 말고 다시 발급하라고 알린다. AI 가 하는 것: 제거 `kedovi notify my remove` · 상태 `kedovi notify` · `kedovi notify my test` | 이 PC |
| 알림 수준 · 자리 비움 | `kedovi notify my level all\|decisions\|progress\|off`(전체 · 결과와 결정 · 진행 현황 · 끄기) · `kedovi notify my away on\|off`(결정을 텔레그램 버튼 질문으로. 자리에 있으면 선택 대기 · 작업 끝(무슨 작업인지 몇 단어) 한 줄만) · 리모트 컨트롤(Claude 앱) 연결 중 텔레그램 `remote done\|quiet\|send`(기본 작업 끝만) · 결과 기준 `min <초>` · PC 앞이면 끝남 알림 생략 `desk <초>\|off`(기본 120초, "자리에 있을 땐 알림 꺼줘") · 진행 현황 간격 `channel progress <분\|off>` | 이 PC |
| 음성 알림 | `kedovi notify my voice on\|off` · `scope both\|decisions\|done\|all`(결정+끝남 · 결정만(기본) · 끝남만 · 모두) · `name <목소리>`(macOS 한국어 Yuna · Reed · Eddy · Flo 등) · `test`. "음성 켜줘" · "목소리 남자로" · "결정만 음성으로" 같은 말에 쓴다 | 이 PC |
| 스피커 음성 보고 ("스피커 켜" · "스피커 꺼" · "보고 소리로 읽어줘") | 채팅에 「스피커 켜」 · 「스피커 꺼」 (이 세션만, 훅이 처리) · `kedovi voice` (설정 보기) · `kedovi voice here on\|off` · `off --all` · `scope report\|done\|decisions\|all` · `name <목소리>` · `rate <n>\|off` · `prefix on\|off` · `tail <ms>\|off` (글 끝 무음, 기본 700ms: 블루투스 출력이 마지막 음절을 자르지 않게) · `test`. 켠 세션의 답변 중 줄머리 [보고] 줄을 이 PC 스피커로 읽음 (모델 호출 없음) | 이 PC |
| 양방향 텔레그램 (프로젝트 전용 봇 · 기본 꺼짐) | `kedovi notify my channel on` · `off` · `status`. 봇 토큰은 사용자가 터미널에서 숨김 입력으로 넣는다 (처음 켤 때 · 봇 바꾸기 `channel on --new`). 이미 등록된 봇이면 AI 가 `channel on` 으로 다시 점검할 수 있다. 켜면 `kedovi start` 가 `--channels` 를 붙이고 이 워크스페이스 알림도 그 봇으로 (Bun · claude.ai 로그인 필요) | 이 PC · 이 프로젝트 |
| 팀 방 알림 · 공지 | `kedovi notify team setup` (팀 봇 토큰은 사용자가 터미널에서 숨김 입력) · `kedovi notify team chat <그룹방 ID\|off>` · `kedovi notify team announce "<내용>"` | 이 PC · `chat` 은 팀 |
| 지난 작업 기록 찾기 | `kedovi handoff find <티켓·기능 이름>` | 보기 |
| push 뒤 핸드오프 묻기 · 묻지 않고 기록 · 끄기 | `kedovi handoff after-push ask\|auto\|off [--bundle 시간]` (오늘 핸드오프 뒤 그 시간 안의 push 는 묶어서 한 번에, 기본 3) | 팀 (workspace.json) |
| 시간 예산 · 월간 집계 | `kedovi budget start "<작업>" 30m` · `extend` · `done` · `status` · `kedovi budget report [--month YYYY-MM]` (끝낸 작업 수 · 예산 초과율 · 걸린 시간 중앙값). "이번 달 예산 얼마나 넘었어?" 에 쓴다 | 이 PC |
| 운영 결함 검사 · 월간 집계 | `kedovi defects check` (발견 · 분류 · 해소 칸) · `kedovi defects report [--month YYYY-MM]` (분류별 건수 · 잠복 · 해소 시간). "이번 달 장애 통계" 에 쓴다 | 보기 |
| 구현 뒤 결함 측정 · 배포 뒤 수정 기록 ("수정 비율 얼마야" · "배포 뒤 수정 몇 건" · "결함 줄었어?" 같은 말) | `kedovi defects trend [--days 14] [--repo <이름>]` (수정 비율 · 배포 뒤 수정 · 수정이 만든 문제의 수정 · 원인 분류, 같은 원인 3건이면 검사 후보) · `kedovi defects draft [--days 14] [--write]` (배포 뒤 수정의 결함 기록 초안: 왜 못 잡았나 · 같은 모양을 찾은 결과 · 막는 장치) | 보기 · 기록 |
| 문서 사이트 만들기 · 어긋남 검사 | `kedovi docs build` · `kedovi docs check` (워크스페이스 `docs-site/` 원본 → `.agents/site/`, 연결한 기획 repo 도 같은 사이트의 `repos/<이름>/`. `docs-site/` 가 없는 옛 구조면 기획 repo 마다 그 repo 의 `docs-site/`) | 팀 |
| 옛 기획 repo 를 워크스페이스 문서로 옮기기 | `kedovi docs adopt <기획 repo> --dry-run` 으로 옮길 자리 표를 먼저 보이고, 확인 뒤 `kedovi docs adopt <기획 repo>` (원본 repo 는 그대로, 손댄 문서와 겹치면 멈춤, 덮기 `--force`). 끝나면 `kedovi repo remove <기획 repo>` · 커밋 | 팀 |
| AI 자료 규칙 점검 | `kedovi docs ai-docs` (`ai-docs/` 맨 위 파일 · README 목록에 없는 폴더 · 머리 줄 없는 파일, 알림만) | 보기 |
| 워크스페이스 루트 전체를 한 사이트로 (옛 구조) | `docs-site/` 원본이 없는 워크스페이스 루트에서 `kedovi docs build .` (`repos/` 의 repo 마다 사본 · 링크 · 뺌은 루트 `docs-site.json` 의 `repos`) | 팀 |
| 문서 사이트를 Pages 로 올리기 켜고 끄기 · 상태 | `kedovi docs pages on` · `kedovi docs pages off` · `kedovi docs pages` (워크스페이스 사이트 = CI 가 빌드하는 CI 파일만 두고 생성물은 커밋하지 않는다. 옛 기획 repo 는 `kedovi docs pages on <repo>`: CI 파일 · `docs-site/` 커밋) | 팀 |
| Codex 웹 검색 끄기 · 켜기 | `workspace.json` 의 `agents.webSearch` 를 `false` 로 (지우면 켬. `kedovi start` 가 Codex 에 `--search` 를 붙인다) | 팀 |
| 작업 리더 진행판 ("리더 지금 어디까지 했어?" · "진행판 보여줘") | `kedovi team board [--all] [--json]` (단위마다 단계 · 끝난 것 · 다음 · 예상 종료 · 갱신, 소식 없는 리더 ⚠) · 리더가 적기 `kedovi team step --unit <단위> --stage <단계> [--left "남은 단계,…"] [--done "…"] [--next "…"] [--eta HH:MM] [--req <요청 번호>]` (예상 종료는 실측 범위: 단계 종류별 지난 시간 · 무거운 시험 기록, `--eta` 는 기록 없을 때만) · 닫기 `--end 완료\|막힘\|결정 필요` · 보고 주기 `vars.team.leadReportMinutes` (기본 15분) · 팀원이 도는 채 끝내는 리더 되돌리기 `kedovi team-mode enforce hold off\|block [--team]` | 이 PC |
| 요청 장부 ("내가 말한 거 어떻게 됐어?" · "요청 목록 보여줘") | `kedovi requests` (열린 요청: 번호 · 요청 · 맡은 에이전트 · 상태 · 진행(%) · 결과, `--all` 이면 끝난 것까지 · `--json`) · 고치기 `kedovi requests set <번호> --status 후보\|접수\|진행\|완료\|보류\|취소\|답함 [--title "제목"] [--agent 이름] [--progress 0~100] [--result "결과"]` (진행은 그 요청의 진행판 단위들(`kedovi team step --req <번호>` · 맡은 에이전트와 같은 이름 · 「#번호」)을 합쳐 저절로, 30분 넘게 소식이 없으면 「갱신 없음」) · 답변 끝 표 `kedovi requests table [--codeblock\|--markdown]` (기본은 코드 블록 고정폭 표: 번호 · 상태 · 맡은 · 요청 · 진행 · 결과, 폰 리모트 컨트롤에서도 한 덩어리. 모양 바꾸기 `kedovi team-mode requests-format codeblock\|markdown [--team]`) · 후보 합치기 `kedovi requests merge <후보> <업무> [--title "새 제목"]` · 손으로 더하기 `kedovi requests add "<제목>"` · 제목 정리 ("요청 표를 작업 항목으로 정리해줘" · "#12 제목 고쳐줘") `kedovi requests set <번호> --title "<대상: 할 일 ① ②>"` (표의 요청 칸은 채팅 원문 대신 제목: 여럿이면 ① ② ③, 조건 · 결정은 괄호로 한 번. 원문은 장부의 원문 칸에 남음) · 기록 방식 `kedovi requests mode auto\|explicit\|ask [--team]` ("요청작업으로 남겨줘" · "토픽으로 관리해" 라고 할 때만 적기 = explicit, 안 정하면 세션마다 한 번 물음) · 자동이면 요청 시작 훅이 업무로 보이는 말을 후보로 기록하고 에이전트가 맥락으로 접수 · 합침 · 답함을 정함 (애매하면 「#n 새 작업으로 등록할까요?」 한 줄, 응이면 접수)(handoffs/<id>/topics/요청-목록.md, 맞장구 · 백그라운드 알림 · 에이전트 메시지 · 붙여 넣은 표는 빼고, 질문은 물음으로 받아 답하면 닫고, 짧은 승인은 직전 요청에 붙임) · 요청작업 화면 주소 ("요청 장부 링크 줘") `kedovi requests link` (문서 사이트의 「나 › 요청작업」. 표가 길면 표 대신 「요청작업: <주소>」 한 줄) · 답변 끝 표 검사 `kedovi team-mode enforce req off\|warn\|block [--team]` · 제목 검사 (업무로 정한 요청에 제목이 없으면 한 번 되돌림) `kedovi team-mode enforce title off\|block [--team]` · 요청의 코드 · 실행 흐름 `kedovi requests code <번호>` (repo 별 커밋 · 작성 중 변경 · 그 번호의 실행 흐름 기록. "3번 요청으로 뭐가 바뀌었어?") | 이 PC |
| 검증 2단 ("바뀐 데만 시험" · "전체 시험 돌려" · "릴리스 전 전체 시험 기록") | `kedovi verify areas [--repo R] [--run]` (바뀐 파일 → 영역 시험, `vars.verify.areaMap`) · `kedovi verify full [--repo R] [--cmd "명령"]` (전체 실제 스택 시험을 무거운 시험 줄에서, 통과 커밋 기록) · `kedovi verify mark --repo R [--sha S] [--by "CI"]` · `kedovi verify status` · 시점 `vars.verify.fullSuite` release(기본 · 릴리스 직전 한 번) \| per-item | 이 PC · 설정은 팀 |
| 참고 자료 찾기 · 넣기 ("전에 조사한 자료 있어?" · "이 PDF 자료실에 넣어줘" · "참고 자료 모아 둔 곳") | `kedovi library find <말…>` (ai-docs · 자료실 함께, 낡은 자료 표시) · `kedovi library list` · `kedovi library add <파일\|주소> --to <폴더> --summary "<한 줄>" [--ids A,B] [--people]` (머리 줄 · 폴더 목록, 큰 파일은 위치만) · 조사 전 알림 `kedovi team-mode enforce library off\|warn` | 넣기는 실행 |
| 주간 사용량 속도 · 오늘 몫 ("이번 주 한도 얼마나 썼어?" · "한도 금방 차" · "오늘 얼마나 남았어?") | `kedovi usage [--json]` (주간 사용률 · 오늘 몫 · 단계 · 줄어든 상한) · 오늘 몫 더 허용 `kedovi usage continue [<%>]` (채팅에서는 「계속」) · 조절 수준 `kedovi team-mode enforce pace off\|warn\|block [--team]` · 기준 `vars.usage.*` | 보기 |
| 무거운 시험 순번 ("시험 줄 몇 번째야?" · "언제 끝나?") | `kedovi heavy run [--name 이름] -- <명령 …>` (줄을 서고 차례에 돌림, 백그라운드로) · `kedovi heavy status [--json]` (도는 것 · 기다리는 것 · 예상 시작 · 끝 · 지금 부하) · `kedovi heavy set --slots N --max-load 코어당 값 --load-wait 분` (이 PC 기준, 기다리는 작업도 바로 따름) · 기본값 `vars.verify.heavySlots` · `heavyMaxLoad` · `heavyLoadWaitMin` | 이 PC |
| 기록 보기 ("핸드오프 · 로드맵 사이트로 보여줘" · "현황판 열어줘") | `kedovi board` (문서 사이트의 「기록」 탭을 연다: 보고 · 로드맵 · 핸드오프. 이 PC 에서만. 문서 사이트 원본이 없는 옛 구조에서는 현황판을 `.agents/board/` 에 만든다) | 이 PC |
| 다른 도구에 맡긴 작업(위임) 진행 보기 | `kedovi delegate watch [작업 id]` (상대 에이전트가 읽고 실행하는 것이 줄마다) · `kedovi delegate status [작업 id]` (지금 현황 한 번) · `kedovi delegate list` | 워크스페이스 |
| 토론 모드 보기 · 쓸 수 있는 모델 | `kedovi debate list` · `kedovi debate watch [토론 id]` (실시간: 모델별 주장 · 판정 · 회차 정리. 터미널용이라 끝날 때까지 안 닫힌다. 채팅에서 "토론 어디까지 됐어?" 는 `--once`: 지금까지만 보여 주고 끝) · `kedovi debate status [토론 id]` · `kedovi debate models [--task code\|design\|docs]` (토론 시작은 debate 스킬: "토론해줘") | 워크스페이스 |
| 문서 사이트를 이 PC 에서 웹 주소로 보기 | `kedovi docs serve [repo]` (`http://localhost:<포트>/`, 이미 떠 있으면 그 주소. `--open` 이면 브라우저도 연다. 끝내기 Ctrl+C, 뒤에서 띄운 서버는 `kedovi docs serve --stop`). 워크스페이스 사이트는 화면에서 의견 · 게시판 글 · 이슈를 쓰고(원격 인증이 있으면 원격, 없으면 파일 + 커밋), `docs-site/` · `issues/` 가 바뀌면 다시 만든다(`--no-watch` 로 끔) | 보기 |
| 문서 사이트 메뉴 묶음 · 이름 · 버전 바꾸기 | `docs-site/docs-site.json`(옛 구조는 기획 repo 의 `docs-site.json`)을 고치고 `kedovi docs build` | 팀 |
| 기획 문서 ID 하나 보기 · 쓰는 곳 찾기 | `kedovi docs show <ID> [--in <파일 조각>] [--all]` (정의 부분만) · `kedovi docs refs <ID> [--docs]` (기획 · 코드 · 이슈 repo 의 파일:줄). "FN-001 내용" · "이 결정 어디서 써?" 같은 말에 쓴다 | 보기 |
| 기획과 코드 대조 | `kedovi docs trace [--ids FN] [--all] [--md] [--new]` (`--md` 추적표 · `--new` 새 진입 파일 중 ID 없는 것) (코드 주석에 구현 표시가 없는 기획 ID · 기획에 정의 없는 코드의 ID). "기획대로 다 만들었어?" · "코드랑 문서 어긋난 곳" 같은 말에 쓴다. 머리말은 `vars.docs.traceIds` | 보기 |
| 리뷰 확인 (commit · push 전에 리뷰를 거쳤나) | 상태 `kedovi review status` (대상 repo 마다 리뷰 안 된 줄 수 · 마지막 리뷰) · 훅이 알 수 없는 방법으로 리뷰했으면 `kedovi review mark [--repo <이름>] [--by "<누가>"]` · 생략은 **사용자에게 먼저 묻고 승인받았을 때만** `kedovi review skip --reason "<사유>"` (다음 한 번). 켜기 · 수준 · 대상은 `kedovi team-mode enforce review off\|warn\|block [--repos a,b\|*] [--min-lines N] [--paths p1,p2] --team` (기본 꺼짐) | 이 PC · 수준은 팀 |
| GitLab 파이프라인 보기 | `kedovi gitlab pipeline [--repo <이름>] [--ref <브랜치> \| --mr <번호> \| --id <파이프라인 ID>] [--limit N] [--log] [--json]` (최근 목록 · 단계별 작업 상태 · `--log` 는 실패한 작업의 로그 끝부분. 읽기만 한다, gitlab 팩). "파이프라인 통과했어?" · "배포 왜 깨졌어?" 같은 말에 쓴다. MR 은 MR 파이프라인이 없으면 머지 커밋의 것을 찾는다 | 보기 |
| GitLab 수동 작업 실행 · 다시 실행 | `kedovi gitlab pipeline --id <파이프라인 ID> --play <작업> --yes` · `--retry <작업> --yes` (manual 이 될 때까지 기다린 뒤 실행 · 끝날 때까지 상태. `--yes` 없이 부르면 확인 문구만 나온다). "배포 job 눌러 줘" · "실패한 거 다시 돌려" 같은 말에 쓴다. **운영 배포 · 데이터를 바꾸는 작업은 사용자에게 선택지 질문으로 승인받은 뒤에만 `--yes` 로** | GitLab |
| GitLab 파이프라인 끝까지 기다리기 | `kedovi gitlab wait [--repo <이름>] --mr <번호> \| --id <파이프라인 ID> \| --ref <브랜치>` (지금 커밋의 파이프라인이 생길 때까지 먼저 기다린다: 다시 push 했으면 새 파이프라인). 성공 0 · 실패 1 · 수동 작업에서 멈추면 0 과 실행 명령. "파이프라인 끝나면 알려 줘" 같은 말에 쓴다 | GitLab |
| GitLab MR 머지 | `kedovi gitlab merge <번호> [--repo <이름>] --yes` (머지할 수 있는지 확인 → 도는 파이프라인 대기 → 머지 → 머지 커밋 SHA). `vars.gitlab.agentMerge` 가 true 인 워크스페이스에서 사용자가 그 MR 의 머지를 지시했을 때만. false 면 "머지는 GitLab 에서 직접" 으로 답한다 | GitLab |
| GitLab MR 만들기 (배포 연쇄) | `kedovi gitlab create --repo <이름> --source <브랜치> [--target <브랜치>] --title "…" --description-file <파일> --json` (열린 MR 이 있으면 그것을 쓴다). 미리보기 · 승인 절차는 `mr` 스킬 | GitLab |
| GitLab 작업 실행 · 다시 실행 · 취소 | `kedovi gitlab play --id <ID> --job <작업> [--retry] --yes` (`--retry`: 그 작업이 이미 실패 · 취소됐으면 다시 실행) · `kedovi gitlab retry --id <ID> [--job <작업>] --yes` (작업 이름 없으면 실패한 작업 전부) · `kedovi gitlab cancel --ref <브랜치> [--sha <커밋>] --yes` (도는 파이프라인만, agentMerge 가 true 일 때). 모두 사용자 승인 뒤에만 `--yes` | GitLab |
| 운영 배포 (develop → release → 배포 작업) | `kedovi release [<repo>] [--deploy] [--job <배포 작업>]` 를 먼저 `--yes` 없이 불러 계획 · 배포 전 판정(같은 트리 develop 파이프라인 성공 · 그 뒤 CI 설정 안 바뀜 · `releaseCheck`)을 보이고, **사용자에게 선택지 질문으로 승인받은 뒤에만** 같은 명령에 `--yes`. 판정 실패면 develop 파이프라인부터 다시 돌린다. 파이프라인은 하나씩, 레지스트리 · 네트워크 일시 오류는 다시 실행. "운영 배포해줘" · "release 올려 줘" 같은 말에 쓴다 (gitlab 팩, `vars.gitlab.agentMerge` 가 true 일 때) | GitLab |
| CI 와 로컬 작업이 겹치는지 | `kedovi gitlab busy [--repo <이름>]` (같은 repo · 러너 그룹의 도는 파이프라인 · 이 PC 의 무거운 프로세스. 러너가 이 PC 면 겹칠 때 경고, 끝 코드 2). 로컬 장애 · 시간 시험 전에 쓴다 | 보기 |
| CI 러너 감시 넣기 | `kedovi gitlab runner-watch add [--repo <이름>] [--interval 600] [--dry-run]` (디스크 · 대기열 · 작업 시간 급증 → 텔레그램 알림, docker 캐시 상한. launchd plist · systemd timer 를 만들고 등록 명령을 보인다. 등록은 사람이) · `runner-watch check --config <파일> [--dry-run]` · `runner-watch status` | 이 PC |
| 기획 repo 새로 만들기 | `kedovi init-docs <폴더>` 로 뼈대를 만들고 `kedovi repo add <폴더> --kind docs` 로 등록 | 팀 |
| 화면 비교 (프로토타입 ↔ 구현) | `kedovi screens compare <화면 ID> [--impl <주소\|/경로>] [--proto <파일\|주소>] [--widths 1280,390] [--storage <상태.json>] [--mock <픽스처.json\|.har>] [--find]` (같은 폭으로 두 장씩 찍어 `compare.html`. 구현 주소는 진입점 `@spec` 줄의 `@route`, 백엔드 없이는 `--mock`, screens 팩 · Playwright). "프로토타입이랑 비교해 줘" · "디자인 맞게 됐어?" 같은 말에 쓴다. 찍으면 체크리스트의 비교 줄에 적힌다 | 보기 |
| 화면 정본 · 요소 체크리스트 | `kedovi screens inventory <화면 ID> [--proto <파일\|주소>] [--force]` (정본 판정: 프로토타입 · 화면설계서 · 둘 다 · 없음, 정본의 영역별 요소를 `handoffs/<나>/screens/<화면 ID>.md` 로. 끝 코드 3 = 사용자에게 물을 것). "이 화면 만들기 전에 요소 세 줘" · "정본이 뭐야?" 같은 말에 쓴다 | 쓰기 |
| 요소 체크리스트 점검 | `kedovi screens checklist <화면 ID> [--start] [--md]` (`--start` = 착수 전 데이터 원천 빈 칸 · 원천 없음, 기본 = 완료 전 판정 빈 칸 · 결정 없는 다름(계약 · 원천 · 범위) · 후속 없는 보류 · 배치 차이 · 비교 미실행, `--md` = MR 본문 표). "빠진 요소 없어?" 같은 말에 쓴다 | 보기 |
| 화면 지시서 블록 | `kedovi screens review <화면 ID…> [--implement]` (리뷰: 정본 경로 · 요소 체크리스트 · 비교 스크린샷 · 「정본에 있는데 구현에 없는 요소 = 블로커」, `--implement`: 구현 기준 「정본대로 만들고, 계약 · 원천 때문에 못 하면 멈추고 알린다」. `kedovi delegate` 는 역할에 맞게 저절로 넣는다) | 보기 |
| 화면 품질 점검 ("UI 테스트" · "접근성 검사" · "사용성 체크" · "이 화면 품질 봐줘" 같은 말) | `kedovi screens quality <화면 ID> [--design] [--no-run] [--impl <주소\|/경로>] [--mock <픽스처>] [--storage <상태.json>]` (8개 영역: 레이아웃 · 입력 · 목록 · 상태 · 상호작용 · 호환성 · 접근성 · 사용성. axe-core WCAG 2.2 AA · 320px · 200% · 잘림 · 겹침 · Tab · 포커스 · 24px · 빈 값 · 오류 · 끊김 · 권한 없음 · 로딩 · 중복 제출 · 브라우저 3종 · 모바일 2종을 자동 측정해 `handoffs/<나>/screens/<화면 ID>.quality.md` 에 판정, 사람이 볼 항목은 판정 칸에. `--design` = 정본(설계) 측정. 필수 항목이 남으면 `kedovi screens checklist` 가 완료로 보지 않음) | 보기 |
| 화면 품질 전체 점검 ("화면 전체 점검" · "업그레이드했는데 전체 검사" 같은 말) | `kedovi screens audit [--run] [--design] [--json]` (모든 화면의 필수 통과 · 실패 · 판정 없음 · 권장 남음 표, `--run` 이면 화면마다 자동 측정). 절차는 `screen-audit` 스킬 | 보기 |
| 화면 최악값 검사 ("긴 값 넣으면 깨져?" · "좁은 폭에서 잘려" · "breakpoint 경계 봐줘" 같은 말) | `kedovi screens worst <화면 ID> [--impl <주소\|/경로>] [--mock <픽스처>]` (가장 긴 값을 넣고 기본 폭 + 코드 breakpoint 마다 -1 · 0 · +1 에서 글자 잘림 · 겹침 · 안쪽 가로 스크롤 · 높이 0) · `kedovi screens worst --check [--strict]` (바뀐 화면의 결과가 없거나 낡았는지) · `kedovi screens worst --init` (최악값 설정 `screens-worst.json` 뼈대) | 보기 · 기록 |
| 화면 품질 수준 · 사용성 평가 | `kedovi screens quality-level [public\|standard\|light]` (공공: KRDS · KWCAG 2.2 · 전자정부 웹사이트 품질관리 지침 · 브라우저 3종 · 모바일 2종 필수 · 일반: WCAG 2.2 AA · 사내 도구: 핵심만) · `kedovi screens usability` (사용성 평가 결과서 뼈대 `docs-site/테스트/사용성-평가.md`, ISO 25062 형식) | 팀 · 보기 |
| 시안 확정 · 프로토타입 가져오기 ("이 시안 확정" · "아티팩트로 만든 거 프로토타입으로" · "Pencil 에서 내보낸 거 넣어줘" 같은 말) | `kedovi screens import <HTML 파일> <화면 ID> [--from <시안 링크>] [--to <경로>] [--measure]` (화면 목록 「프로토타입」 칸의 파일 → prototype/ 아래 이름에 화면 ID 가 든 파일 → `<화면 폴더>/prototype/<화면 ID>.html` 에 저장, 머리에 출처 주석, 화면 목록 칸을 파일 · 시안 링크로, 덮으면 더한 · 뺀 줄 수, `--measure` 면 `screens quality --design`). 아티팩트는 링크를 읽어 받은 HTML 파일을 넘긴다. 시안 · 프로토타입 작업은 `designer` 역할 | 보기 |
| AI 티 검사 | `kedovi screens slop [경로…] [--changed] [--json]` (보라 그라데이션 · 번짐 그림자 · 이모지 아이콘 · transition-all · 일회성 간격 · 800~900 굵기 · 느낌표 문구 등을 파일:줄로, 경고만. 일부러 쓴 줄은 `slop-ok` 주석, screens 팩). "AI 티 나" · "촌스러워" · "화면 다듬어 줘" 같은 말에 쓴다. 화면 전체 손질은 프로토타입에서 언슬롭 스킬로 (screens 팩 「AI 티 없는 화면」 규칙) | 보기 |
| 화면 폴더 · 프로토타입 위치 | `kedovi screens locate [--dir <폴더,…>] [--list "README.md,README-p{n}.md"] [--prototype "<파일>#{id}"] [--scope <CSS>]` (인자 없으면 지금 설정 · 찾은 화면 수 · 후보 폴더. 기획 repo 가 `30-screens` 가 아니거나 한 페이지 앱 프로토타입이면 정한다: workspace.json `vars.screens`). "프로토타입을 못 찾아" · "화면 폴더 바꿔줘" 같은 말에 쓴다 | 팀 |
| 화면 착수 전 확인 (screens 팩) | `kedovi team-mode enforce screens off\|warn\|block [--team]`. 막기(기본): 정본이 있는 화면의 진입 파일(`@spec` 화면 ID)을 정본 요소 체크리스트 없이 고치면 막음. 팀원 · 서브에이전트 · 위임 안에서도 | 이 PC · 팀 |
| 화면설계서 검사 | `kedovi screens check [기획 repo]` (근거 ID · 화면 ID 중복 · 기능 ID 누락). 화면설계서 작성 절차는 `screens` 스킬 | 보기 |
| 데이터 설계 검사 | `kedovi datamodel check [기획 repo]` (참조 · 기본키 · 중복 · 표 형식 · 컨벤션 · 기능 ID 대조). 작성 절차는 `datamodel` 스킬 | 보기 |
| 화면 이름 대조 (component-web) | `kedovi views check [--json]` (프론트 화면 폴더 ↔ 백엔드 `web/views/<화면>` 을 상대 경로로 비교, 대소문자 · `-` · `_` 무시, 한쪽에만 있으면 exit 1). "화면 API 폴더 맞아?" 같은 말에 쓴다 | 보기 |
| 구조 검사 넣기 (패키지 구조 · 계층 경계를 테스트 · 린트로) | `kedovi archrules spring\|react\|fastapi\|nestjs\|django [--repo <이름>] [--dry-run]` (Spring ArchUnit · React eslint-plugin-boundaries · FastAPI import-linter + 역할 파일 검사 · NestJS dependency-cruiser · Django import-linter + web 배치 검사. `backend.layout = component-web` 이면 web → feature → shared 방향 · 화면끼리 · 고객사 경계까지. 있는 파일은 덮지 않는다). "구조 검사 넣어줘" · "패키지 규칙 테스트로" 같은 말에 쓴다. 먼저 `--dry-run` 으로 만들 파일을 보이고, 기존 코드 위반은 범위를 사용자와 정한다 | 코드 repo |
| 쓰기 보고서 붙이기 (시험이 DB 에 쓴 것을 테이블로 보고 기대값으로 고정) | `kedovi writes add jooq\|jdbc\|sqlalchemy\|node-pg [--repo <이름>] [--dir <모듈>] [--dry-run]` (있는 파일은 덮지 않는다). "쓰기 보고서 붙여줘" · "DB 에 뭐 쓰는지 보이게" 같은 말에 쓴다. 먼저 `--dry-run` 으로 넣을 파일을 보이고, 출력된 의존성 · 시험 연결은 사용자 확인 뒤 | 코드 repo |
| 저장 표 대조 · 보고서 보기 | `kedovi writes check [--repo <이름>] [--strict]` (기능 문서 「저장」 표와 대조: 표에 없는 쓰기 · 안 쓴 컬럼 · 타입 범위 위험) · `kedovi writes open [--repo <이름>]` (보고서 화면). 기대값(승인본) 갱신은 차이를 보이고 사용자 확인 뒤에만 | 코드 repo |
| 외부 API 동작 장부 붙이기 · 검사 (실측만 기대, 미확인은 최악 응답으로 시험 · 실패 주입) | `kedovi apiledger add node\|python\|java [--repo <이름>] [--dry-run]` (장부 예시 · 시뮬레이터 · 대조 시험 · 실패 주입 세트 · CI 작업. 있는 파일은 덮지 않는다) · `kedovi apiledger check [--repo <이름>] [--strict]` (형식 · 미확인 · 오래된 확인일 · timeout 근거 · 시험이 다 다루는지). "외부 API 장부 만들어줘" · "장애 시험 넣어줘" 같은 말에 쓴다. 먼저 `--dry-run` 으로 넣을 파일을 보인다 | 코드 repo (backend 팩) |
| 외부 API 사실 대장 · e2e 흉내 응답 누락 검사 | `kedovi apiledger facts [--unverified] [--changed]` (가정 · 상태(실측 · 문서 · 미확인) · 확인일 · 쓰는 코드) · `kedovi e2e guard [--repo <이름>] [--api "/api/"]` (흉내 내지 않은 API 호출이 있으면 시험을 실패시키는 Playwright 공통 틀을 e2e 폴더에) · `kedovi e2e check [--strict]` (공통 틀을 거치지 않는 시험 파일) | 보기 · repo 에 파일 |
| 실데이터 극값 · 칸 여유 검사 | `kedovi extremes add postgres [--repo <이름>]` (집계 SQL, 원문 없음) · `kedovi extremes check <집계.csv> [--against design]` (칸 길이 · 정밀도 여유) · `kedovi extremes fixture <집계.csv> --out <파일>` (극값 시험 데이터). 집계 SQL 은 사람이 읽기 전용 계정으로 돌린다 | 코드 repo (backend 팩) |
| compose 스택 운영 검증 넣기 (release 수명 시험 · 운영 수명 경보 · 배포 전 확인) | `kedovi ops add lifecycle\|alerts\|preflight\|all [--repo <이름>] [--dir <compose 폴더>] [--dry-run]` (수명 시험 스크립트 + CI job · 지표 수집 cron + Prometheus 경보 규칙(메모리 anon/file 분리) · preflight 스크립트 + 설정. 있는 파일은 덮지 않는다). "수명 시험 넣어줘" · "컨테이너 경보 만들어줘" · "배포 전 확인 넣어줘" 같은 말에 쓴다. 먼저 `--dry-run` 으로 넣을 파일을 보인다 | 코드 repo (infra 팩) |
| 배포 전 확인 · 수명 시험 실행 | `kedovi ops preflight [<서비스>…] [--repo <이름> \| --dir <배포 폴더>] [-- <배포 명령>]` (재생성될 컨테이너 · 사라지는 상태 · 도는 배치, 위험하면 exit 1) · `kedovi ops lifecycle [<서비스>…]` (떠 있는 스택에 수명 시험). `--force` 는 **사용자가 위험을 보고 진행하라고 한 뒤에만** 붙인다 | 코드 repo (infra 팩) |
| 팩 켜기 (upgrade 가 「꺼져 있음」 이라 알린 기본 팩 · 다른 유형의 screens · datamodel 등) | `kedovi upgrade --add <팩,팩>` | 팀 |
| 킷 새 버전 반영 | `kedovi upgrade` (워크스페이스가 더 높은 버전이면 멈춤: 전역 kedovi 먼저 올림) | 팀 |
| 이 PC 의 워크스페이스 모두 새 버전으로 | `kedovi upgrade --all [--scan <폴더>] [--yes]` (목록 · 건너뛸 것을 보인 뒤 묻고 올림. 팀장 아님 · 원격에 받지 않은 커밋 · 커밋 안 한 변경이면 건너뜀. 채팅에서는 목록을 보여 주고 승인받은 뒤 `--yes`) | 팀 |

- 역할 이름: `analyst` · `architect` · `implementer` · `tester` · `reviewer` · `documenter`, 메인 `main`, 교차 검토 `crossReview`.
- 모델 이름은 `kedovi models` 결과나 `packs/core/models.json` 의 목록에서 고른다. 없는 이름을 지어내지 않는다.
- 규칙 ID 는 `kedovi rules list` 로 확인한다. 킷 규칙을 **우리 방식으로 바꾸려면** 끄지 말고 `packs/project/rules/<이름>.md` 에 `replaces: <ID>` 를 둔다. 일부 repo 에서만 바꾸려면 `repos: <이름,…>` 도 적는다.

## 2. 실행 전에

- **범위가 "팀" 인 명령은 실행 전에 사용자에게 무엇이 바뀌는지 보여 주고 확인받는다.** `workspace.json` 이 바뀌고, commit · push 하면 팀 전체에 적용된다.
- 이 PC 범위(`--team` 없는 models · agent)는 요청이 분명하면 바로 실행한다.
- 설정 수정이 막혀 있다고 나오면(팀장이 아님) 우회하지 않고 사용자에게 팀장에게 요청하라고 알린다.
- 게이트웨이 키 **값**을 묻거나 대화·파일에 적지 않는다. 키가 든 환경변수 **이름**만 쓴다.

## 3. 실행하지 않는 것

- `kedovi start` (에이전트 안에서 에이전트를 또 띄운다) · `kedovi init` · `kedovi remove` (선택 화면·삭제). 필요하면 사용자에게 터미널에서 직접 하라고 안내한다.
- 설정 파일(`workspace.json` · `packs/` · 생성물)을 손으로 고치는 것. 명령이 없는 설정만 직접 고치고, 고친 뒤 `node bin/kit.js sync` 를 돌린다.

> Codex: 샌드박스가 네트워크를 막는다. 네트워크가 필요한 명령(`kedovi install` 의 clone, `kedovi team` 의 fetch, `kedovi ai gateway` · `refresh` 의 모델 조회)이 막히면 샌드박스 밖 실행 승인을 요청한다.

## 4. 보고

실행한 명령 · 바뀐 것(전후) · 팀 범위면 "`workspace.json` 을 commit · push 해야 팀에 적용" 을 알린다. 모델을 바꿨으면 명령이 보여 준 결과로 적용된 값을 확인해 적는다.
