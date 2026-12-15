# 변경 기록

`kedovi upgrade` 가 올린 버전 사이의 항목을 표로 보여 준다. 배포할 때 이번 버전 항목을 맨 위에 더한다 (`## 버전` 아래 `| 구분 | 내용 |` 표, 한 줄씩 짧게).

## 0.129.0

| 구분 | 내용 |
|---|---|
| 기능 | 기본 상태 줄 (Claude Code): 전역 상태 줄 설정이 없는 PC 에서도 `kedovi start` 만 하면 모델 · 맥락 사용률 · 폴더 · repo 와 브랜치, 5시간 · 주간 사용률과 초기화 시각이 두 줄로 나옴 |
| 설정 | `vars.statusline.style`: `full`(기본) · `short`(예전처럼 주간 사용률 한 줄). 전역 상태 줄이 있으면 그것을 그대로 씀 |
| 적용 | `kedovi upgrade` 뒤 `kedovi start` 를 다시 함 |

## 0.128.0

| 구분 | 내용 |
|---|---|
| 기능 | 주체 밝히기: 동작 · 흐름을 설명할 때 「누가 → 누구에게 → 무엇을」 을 정확한 이름으로. 「AI · 서버 · 배치」 처럼 여러 대상을 가리키는 말은 혼자 쓰지 않음 (커뮤니케이션 룰 + 글 형식 룰의 예시) |
| 기능 | 사람이 읽는 채팅 답: 내부 이름 · 가운데점 나열 대신 짧은 문장, 되물으면 그 부분만 풀이. 학습 · 일반 · 전문가 모든 대화 스타일에 공통 |
| 기능 | 채팅 답 읽기 쉬움 알림: 답에 주체가 모호한 말이 있거나 상태 줄이 에이전트 이름뿐이면 다음 요청 때 한 줄 (막지 않음, 같은 말은 세션에 한 번). `kedovi team-mode enforce clarity off|warn` |
| 변경 | 상태 줄 「지금 도는 것」 안내: 에이전트 이름 대신 하는 일(작업 제목 · 번호), 이름은 괄호로만 |
| 설정 | `vars.writing.vagueActors`: 모호하다고 볼 말을 더함. 「ai · 서버 · 배치」 는 그 말로 불릴 수 있는 repo 가 여럿일 때 저절로 봄 |
| 적용 | `kedovi upgrade` 뒤 `kedovi start` 를 다시 함. 같은 내용을 개인 메모리에 적어 뒀으면 지워도 됨 |

## 0.127.0

| 구분 | 내용 |
|---|---|
| 기능 | 요청별 「코드 · 실행 흐름」 화면: 문서 사이트 「나 › 요청작업」 행마다, 그 요청으로 바뀐 코드(repo 별 커밋 · 차이 · 작성 중 변경)와 그 번호의 실행 흐름 기록 · 진행 단계를 한 화면에 (`kedovi requests code <번호>`) |
| 기능 | 커밋과 요청 잇기: 진행 중 요청이 하나면 커밋 뒤 훅이 그 번호를 기록하고, 커밋 메시지의 `#번호` 도 찾음 (끄기: `requests.linkCommits`) |
| 기능 | 실행 흐름 기록에 요청 번호: `kedovi trace run … --req <번호>` (안 주면 진행 중 요청이 하나일 때 그 번호). 자동 기록 · `kedovi trace list` 에도 표시 |
| 기능 | 여러 서버 한 흐름: `kedovi trace run … --also <repo>@<포트>` 로 불리는 서버를 함께 기록하고 W3C traceparent 로 이음 (Java · Python · JS 기록기). 헤더가 없는 호출은 메서드 · 경로로 이음 |
| 기능 | 요청을 완료로 바꾸면 그 요청의 커밋에 든 시험을 3건까지 자동 기록 (낮은 우선순위, 무거운 시험 줄 사용. 끄기: `requests.traceOnDone`) |
| 수정 | trace 팩이 꺼진 워크스페이스에서 `kedovi trace auto` · 디버깅 기록 화면이 「켜짐」 으로 보이던 문제 |
| 수정 | 문서 사이트: 선택 상자 화살표가 오른쪽 끝에 붙던 모양 |
| 적용 | `kedovi upgrade` 뒤 `kedovi start` 를 다시 함. 그 뒤의 커밋부터 요청 번호가 이어짐 |

## 0.126.2

| 구분 | 내용 |
|---|---|
| 변경 | `kedovi screens slop`: 「오른쪽 끝에 붙는 선택 상자 화살표」 항목 추가. 여백을 준 select 에 브라우저 기본 화살표를 그대로 두면 알림 (기본 화살표는 여백을 따르지 않음). 커밋 때도 같은 검사 |
| 변경 | 「AI 티 없는 화면」 기준: 선택 상자는 기본 화살표를 끄고 직접 그림 (화살표 오른쪽 여백 = 글자 왼쪽 여백) |
| 적용 | `kedovi upgrade` 뒤 `kedovi screens slop <프로토타입 폴더>` 로 이미 만든 화면을 찾음. 일부러 둔 줄은 `slop-ok` 주석 |

## 0.126.1

| 구분 | 내용 |
|---|---|
| 수정 | 요청작업 패널: 에이전트가 셸에서 repo 폴더로 들어가면 「요청 목록이 아직 없습니다」 로 바뀌었다가 돌아오던 문제. 목록 자리를 세션이 시작한 폴더 기준으로 읽음 |
| 적용 | `kedovi upgrade` 뒤 `kedovi start` 를 다시 하면 패널이 새 판으로 바뀜 |

## 0.126.0

| 구분 | 내용 |
|---|---|
| 기능 | 어긋나는 경우 표: 상태 · 주문 · 돈 · 동시 실행 · 공유 상태를 바꾸는 작업은 착수 전 확인에 표(상태 × 사건 → 기대 결과 → 근거 ID → 시험 이름)를 넣음. 없으면 알리고, 완료 보고 때 시험 없는 행이 있으면 한 번 되돌림 (`kedovi team-mode enforce edge`) |
| 기능 | `kedovi screens worst`: 가장 긴 값(`screens-worst.json`)을 넣고 기본 폭 + 코드 breakpoint 마다 -1 · 0 · +1 에서 글자 잘림 · 겹침 · 안쪽 가로 스크롤 · 높이 0. `kedovi release` 가 바뀐 화면의 결과가 없거나 낡았는지 봄 |
| 기능 | `kedovi defects trend`: 수정 비율 · 배포 뒤 수정 · 수정이 만든 문제의 수정 · 원인 분류 (2주마다 같은 방식으로). `kedovi defects draft`: 배포 뒤 수정의 결함 기록 초안. 수정 커밋 전에 훅이 알림 |
| 기능 | `kedovi e2e guard` · `check`: 흉내 내지 않은 API 호출이 있으면 그 시험을 실패시키는 Playwright 공통 틀 (frontend 팩) |
| 기능 | `kedovi cases check --changed`: 이번에 바뀐 대상만 필수 관점 검사. 관점표에 날짜 경계 · 일부 실패 · 동시 실행 · 외부 응답 이상 추가 |
| 기능 | `kedovi apiledger facts`: 외부 API 사실 대장(가정 · 실측 · 문서 · 미확인 · 확인일 · 쓰는 코드). 리뷰 지시서에 미확인 가정을 쓰는 바뀐 코드가 붙고, 다른 API 의 실측을 근거로 쓰면 알림 |
| 기능 | 자주 고치는 파일 알림: 최근 14일 수정 커밋 5건 이상인 파일을 고치기 전에 한 번 (`kedovi team-mode enforce hot`) |
| 변경 | 테스터 · 리뷰 지시서: 시험 기대값은 정본에서, 돈 · 주문 · 안전 경로는 기대값 먼저, 「시험이 잘못된 동작을 정답으로 굳혔는가」 |
| 적용 | 모두 알림 수준으로 시작. 막기: `enforce edge block` · `vars.screens.worstGate block` · 각 검사의 `--strict`. 자세히는 문서 「구현 뒤 결함 예방」 |

## 0.125.0

| 구분 | 내용 |
|---|---|
| 기능 | 요청작업 패널: Claude Code 에서 채팅 옆에 열린 요청만 보여 줌 (끝난 요청 · 물음은 숨김). 플러그인이지만 설치 없이 `kedovi start` 가 함께 띄움 |
| 기능 | `kedovi start` · `kedovi install` 이 패널을 켤지 한 번 물음. 켜고 끄기 `kedovi prefs request-pane on\|off`, 세션 안에서 다시 열기 `/request-pane` |
| 변경 | `kedovi start` 가 `.agents/requests/` 가 없으면 만들고, 옛 자리의 내 요청 목록을 옮긴 뒤 한 줄로 알림 (전에는 처음 읽을 때 옮김) |
| 적용 | 패널은 Claude Code 2.1.339 이상에서 확인. 낮으면 경고하고 패널 없이 시작. `claude` 를 직접 띄우면 안 보임. Codex 에는 없음 |

## 0.124.0

| 구분 | 내용 |
|---|---|
| 기능 | 보고 서버와 문서 사이트를 한 사이트 · 한 서버로: 문서 사이트에 「기록」 탭(보고 · 로드맵 · 핸드오프), 이 PC 에서만 보이고 사이트 빌드(Pages)에는 넣지 않음 |
| 기능 | 나 공간에 「요청작업」 화면(본인 요청만) · `kedovi requests link`(표가 길면 표 대신 「요청작업: <주소>」 한 줄) |
| 기능 | `kedovi report check`: 틀만 만들고 채우지 않은 보고 찾기. 목록 · 화면에 「작성 중」 |
| 변경 | 보고 링크는 문서 사이트 주소로. 전에 받은 보고 서버 링크는 같은 서버가 옛 포트를 듣고 새 화면으로 넘김 |
| 변경 | `kedovi board` 는 문서 사이트의 「기록」 탭을 엶 (문서 사이트 원본이 없는 옛 구조만 현황판) |
| 변경 | 요청 목록은 이 PC 에만: `.agents/requests/<id>.md` (커밋 안 함). 옛 `topics/요청-목록.md` 는 자동으로 옮김 (git 에 삭제로 잡히니 한 번 커밋) |
| 변경 | 개인 할 일 `handoffs/<id>/TODO.md` 는 커밋 안 함(gitignore). 커밋돼 있던 내 것은 핸드오프 점검이 추적만 풂. PC 가 여럿이면 다른 PC 에서 pull 할 때 그 파일이 지워지니 내용을 먼저 옮길 것 |
| 변경 | 팀 합류 기록은 TODO.md 대신 `handoffs/<id>/.account`. TODO 항목 인수는 옛 커밋이 있을 때만 |
| 변경 | 나 공간 「내 일」 → 「TODO」 |

## 0.123.0

<!-- readme: skip -->

| 구분 | 내용 |
|---|---|
| 기능 | 요청 표의 요청 칸을 채팅 원문 대신 정리한 제목으로: `kedovi requests set <번호> --title "<대상: 할 일 ① ②>"` · `merge <후보> <업무> --title "새 제목"` |
| 변경 | 채팅 원문과 이어 붙인 말 「(+ …)」 은 장부의 원문 칸에 남고 표에는 제목만 보임. 제목이 없는 옛 행은 지금처럼 원문 |
| 변경 | 요청 훅 안내가 접수 · merge 때 `--title` 을 함께 쓰게 함. `kedovi requests add` 로 적은 글은 그대로 제목 |
| 검사 | 업무로 정한 요청에 제목이 없으면 멈출 때 「#번호 제목 정리 안 됨」 으로 한 번 되돌림 (`kedovi team-mode enforce title off\|block`, 기본 막기) |
| 변경 | 표의 요청 칸은 항목 번호(② ③) 앞에서 줄을 바꿈 |

## 0.122.0

| 구분 | 내용 |
|---|---|
| 기능 | 머지 전 작업 폴더 변경 보기 `kedovi worktree diff [<단위>] [파일]`: 단위별 바뀐 파일 표 · 시작 지점 대비 diff (커밋 · 미커밋 · 새 파일 모두) |
| 기능 | `kedovi worktree open <단위> [파일]`: 지금 쓰는 IDE 에 비교 탭(시작 지점 ↔ 지금)으로 띄움. IDE 창을 새로 열지 않음 |

## 0.121.0

<!-- readme: skip -->

| 구분 | 내용 |
|---|---|
| 기능 | 요청 기록 방식 `kedovi requests mode auto\|explicit\|ask`: 저절로 기록 · 「요청작업으로 남겨줘」 · 「토픽으로 관리해」 라고 할 때만 기록 |
| 변경 | 기록 방식을 정하지 않았으면 저절로 적지 않고 세션마다 한 번 「요청 작업으로 남겨 추적할까요?」 를 물음. 지금처럼 쓰려면 `kedovi requests mode auto` |
| 수정 | 「배포만 하면 됐었나?」 처럼 업무 낱말이 든 질문을 작업 후보로 적던 것 |
| 수정 | 질문 답 · 긴 답 검사가 막을 때 같은 답이 두 번 나오던 것: 답 한 줄 · 「자세히: <링크>」 한 줄만 덧붙임 |
| 수정 | 「없지만 · ~것입니다 · ~가 좋습니다」 로 답한 첫 문장도 답으로 인정 |

## 0.120.0

<!-- readme: skip -->

| 구분 | 내용 |
|---|---|
| 기능 | 음성 보고 끝 무음 (기본 0.7초): 블루투스 스피커에서 마지막 음절이 잘리지 않게. `kedovi voice tail <ms>\|off` (PC 설정) |
| 기능 | GPT(Codex) 팀원 맥락: `kedovi ai refresh` 가 게이트웨이 모델의 맥락 길이를 받아, 팀원 파일 · `kedovi start --codex` · 위임 실행에 맥락 창과 자동 압축 기준(90%)을 넣음 |
| 설정 | `codex.contextWindow` · `codex.compactPct` (팀이 정하는 맥락 창 · 압축 비율) |
| 검사 | `kedovi doctor`: 전역 Codex 설정의 자동 압축 기준이 모델 맥락보다 크게 낮으면 경고 |
| 기능 | 요청 진행률 합산: 한 요청을 여러 작업 리더 단위가 맡으면 「1/3 42%」, 30분 넘게 소식이 없으면 「갱신 없음 n분」. `kedovi team step --req <번호>` (빠지면 저절로 붙임) |

## 0.119.0

<!-- readme: skip -->

| 구분 | 내용 |
|---|---|
| 변경 | 요청 장부: 업무로 보이는 말은 「후보」 로 적고 에이전트가 대화 맥락으로 정함 (새 업무 · 열린 업무에 합침 · 업무 아님). 애매하면 「#n 새 작업으로 등록할까요?」 한 줄, 응이면 접수 |
| 수정 | 붙여 넣은 요청 표 · 열린 업무와 같은 말(시간 제한 없음) · 「하던 거 계속」 이 새 요청으로 쌓이던 것 |
| 기능 | `kedovi requests merge <후보> <업무>`: 후보를 열린 업무에 붙임 |

## 0.118.0

<!-- readme: skip -->

| 구분 | 내용 |
|---|---|
| 변경 | 새 세션 제안은 대화 맥락이 70%(`session.renewContextPct`)를 넘을 때만. 「/compact 로 이어 가기」 · 「핸드오프 뒤 새 세션」 중 하나를 권하고, 세션이 몇 시간째인지는 이유로 들지 않음 |
| 설정 | `session.longHours` 기본 8 → 0 (세션 시간 알림 끔). upgrade 가 옛 기본값 그대로인 워크스페이스만 바꿈 |
| 기능 | 요청 표에 진행(%) 칸: 진행판 단위(맡은 에이전트 이름 · `#번호`)에서 계산, 없으면 `kedovi requests set <번호> --progress 40` |
| 변경 | 요청 표 칸을 넓힘 (요청 34칸 · 결과 30칸 · 맡은 12칸), 긴 내용은 세 줄까지 감쌈 |
| 킷 | 팩 변수 `oldDefaults`: 기본값을 바꿀 때 옛 기본값을 둔 워크스페이스만 upgrade 가 새 값으로 |

## 0.117.0

<!-- readme: skip -->

| 구분 | 내용 |
|---|---|
| 기능 | 화면 목록을 조각 파일(`README.md` · `README-p2.md` · `README-p3.md` …)로 나눠도 화면 도구(inventory · compare · import · 커밋 훅 · locate)가 모두 읽음. import 는 그 화면 행이 있는 조각을 고침 |
| 설정 | `vars.screens.list`: 화면 목록 파일 이름 틀 (쉼표로 여럿, `{n}` = 조각 번호, 기본 `README.md,README-p{n}.md`). `kedovi screens locate --list` 로 정함 |

## 0.116.1

| 구분 | 내용 |
|---|---|
| 변경 | 진행판 예상 종료를 단계를 적을 때마다 이 작업의 실제 속도(끝낸 단계 실제 ÷ 실측)로 다시 계산. 처음엔 넓고 진행할수록 좁아짐 (`18:20쯤 (18:10~18:40, 실측 · 이 작업 속도 ×0.8)`) |
| 수정 | 예상 범위가 너무 넓던 것: 단계별 범위를 그냥 더하지 않고 제곱합으로 합침 |
| 수정 | 예상이 너무 빠듯하던 것: 예상을 넘긴 단계 · 기록 없는 마무리 단계(보고 · 확인)를 0분으로 세지 않음 |
| 수정 | 공개판 내보내기에서 `.playwright-mcp/` 제외 |

## 0.116.0

| 구분 | 내용 |
|---|---|
| 기능 | 디버깅 기록 자동화: 리뷰 · 테스트가 끝나면 바뀐 코드를 지나는 테스트(최대 3건)를 뒤에서 실행 흐름으로 기록 (`kedovi trace auto on\|off\|run`) |
| 기능 | 문서 사이트 「테스트 › 디버깅 기록」: 지난 기록을 하나씩 넘겨 보기 · 고정 · 바뀐 줄 초록 · 「바뀐 함수만」 (이 PC 사이트만) |
| 기능 | 디버깅 기록 보관 한도 `kedovi trace keep` (기본 200건 · 500MB, 고정한 기록은 지우지 않음) · `kedovi trace pin\|unpin` |
| 기능 | 시험 케이스 관리 `kedovi cases` (`check` · `md` · `list` · `new`): 케이스 없는 대상 · 빠진 필수 관점 · 시험과 잇지 못한 케이스 · 판정 |
| 기능 | 시험 문서 틀 `docs-site/테스트/` (안내 · 관점표 10개 · 대응표 · 케이스 틀) + 분야별 관점표 (게임 · 장치 · IoT) |
| 기능 | 케이스와 시험 잇기: 시험 코드의 케이스 ID · 대응표 · 자동 근거(API 경로 · 작업 번호 커밋), 판정은 JUnit 결과로 통과 · 실패 · 미실행 · 해당 없음 |
| 기능 | 문서 사이트 「테스트 › 시험 케이스」 화면, 커밋 때 케이스 없는 새 대상 알림 (막지 않음, `vars.cases.onCommit`) |
| 기능 | 리뷰 모드 단일 · 교차 · 토론: 기본 단일, 크거나 위험한 변경이면 교차 권유. 판정은 다수결이 아니라 실패 테스트 · 재현으로 |
| 기능 | 교차 리뷰 `--rebut <지적 파일>`: 다른 회사 모델이 1차 지적을 작성 모델 이름 없이 반박 |
| 기능 | Antigravity CLI(`agy`)를 세 번째 회사로 (`kedovi delegate --to agy` · 토론 패널 · 교차 리뷰). 읽기 전용만, 파일이 바뀌면 결과를 버림 |
| 변경 | 리뷰 토론 기본 2회 (반박 1차례), 다른 역할은 3회 그대로 |
| 변경 | 검증 판정 말을 통과 · 실패 · 미실행 · 해당 없음 으로 통일 |
| 설정 | `vars.cases.ids` (기본 TC) · `targets` · `link` (spec,map,auto) · `onCommit` (warn) |
| 주의 | `agy` 는 아직 실제 계정으로 확인하지 못함. 문서 사이트 Pages 판에서는 시험 결과가 없어 판정이 「미실행」 으로 보임 (이 PC 사이트 · `kedovi cases` 에서 확인) |

## 0.115.0

| 구분 | 내용 |
|---|---|
| 기능 | 스피커 음성 보고: 채팅에 「스피커 켜」 · 「스피커 꺼」 로 세션마다 켜고, 답변의 `[보고]` 줄(결론 · 결정 요청 · 실패 1~3줄)을 이 PC 스피커로 읽음. 모델 호출 없음, 여러 세션은 차례로 |
| 기능 | `kedovi voice` (`here on\|off` · `off --all` · `scope report\|done\|decisions\|all` · `name` · `rate` · `prefix` · `test`) |
| 변경 | Codex 추천 모델 GPT-6.1 Sol → GPT-6.2 Sol (같은 가격), 최고 설계 GPT-6 Astra → GPT-6.2 Astra (20% 쌈) |
| 기능 | CLI 최소 버전 검사: 고른 모델에 Codex · Claude Code CLI 가 낮으면 `kedovi doctor` 실패 · `kedovi start` 경고 (6.2 = Codex 0.171 이상) |
| 변경 | 퇴역 공지: Opus 4.5 (2027-01-22 종료, 대체 Opus 5.5) |
| 수정 | 요금제 알림이 이름으로 (로그인: Ultra · 저장: Max), `kedovi ai plan claude ultra` 처럼 이름으로도 고름 |
| 주의 | Codex 를 쓰는 PC 는 `npm i -g @openai/codex@latest` (0.171 이상) |

## 0.114.0

| 구분 | 내용 |
|---|---|
| 기능 | 하루 사용량 몫: 남은 주간 한도를 초기화까지 고르게 나눈 「오늘 몫」, 다 쓰면 요청을 한 번 멈추고 「계속」 이면 이어 감 (`kedovi usage continue`) |
| 기능 | 작업 리더 · 팀원도 남은 오늘 몫을 알림으로 받아 동시 수 · 범위를 판단, 다 쓰면 새 에이전트를 띄우지 않음 |
| 기능 | 참고 자료 `kedovi library find · list · add`: `ai-docs/` 와 `docs-site/자료실/` 을 한 번에 찾고, 넣을 때 머리 줄 · 폴더 목록 · 파일 짝 설명을 맞춤 |
| 기능 | 웹 검색 · 조사 요청 전에 이미 모은 자료를 먼저 알림 (`kedovi team-mode enforce library off\|warn`) |
| 기능 | `kedovi version [--latest]`: 설치된 kedovi · 이 프로젝트 킷 버전 · 어긋나면 할 일. `kedovi --version` 은 워크스페이스 안이면 킷 버전도 (`-g` 설치판만 · `--ws` 킷만) |
| 기능 | README 「작동 원리」: 하네스 엔지니어링 관점의 동작 구조 |
| 수정 | 요청 장부: 구어체 질문(「얼마 안 걸리나? …」 · 「이거 맞음」 · 「알아줘」)은 물음으로, 「일단 중단」 같은 조작 말은 직전 업무 메모로, 30초 안에 두 번 온 같은 말은 한 건으로 (질문에만 답한 차례에 업무 표를 요구하지 않음) |
| 수정 | 문서 사이트(`docs-site/`) 커밋은 로컬 ID 규칙(`vars.writing.localIds`)을 보지 않음 |
| 설정 | `vars.usage.daily` · `dailyStep`(기본 5) · `dailyReserve`(기본 0) · `vars.library.maxMB`(기본 10) |

## 0.113.0

| 구분 | 내용 |
|---|---|
| 기능 | 디자인 역할 `designer` (screens 팩): 방향 5줄 → 대표 화면 시안 · 토큰 → 확정 → 전체 화면 프로토타입 → 설계 단계 품질 점검 |
| 기능 | `kedovi screens import <HTML 파일> <화면 ID> --from <시안 링크>`: 확정 시안(아티팩트 · Pencil 내보내기 · HTML)을 프로토타입 정본으로 저장 · 화면 목록 등록 |
| 기능 | 시안은 아티팩트로 보여 주고(Claude Code), 확정하면 repo 프로토타입으로 가져옴 |
| 변경 | 화면설계 단계를 요구사항 뒤 · 설계 앞으로 (기본 단계 그대로인 로드맵은 upgrade 때 순서만 바뀜), 기능 단위 「설계 기준」 에 시안 · 디자인 토큰 |

## 0.112.0

| 구분 | 내용 |
|---|---|
| 기능 | 화면 품질 점검 `kedovi screens quality <화면 ID>`: 레이아웃 · 입력 · 목록 · 상태 · 상호작용 · 호환성 · 접근성 · 사용성 8개 영역, 필수 항목이 남으면 화면 작업 완료 아님 |
| 기능 | 자동 측정: axe(WCAG 2.2 AA) · 320px · 200% 확대 · 잘린 글자 · 겹침 · 키보드 · 포커스 · 24px · 빈 값 · 오류 · 끊김 · 권한 없음 · 로딩 · 중복 제출 · 브라우저 3종 · 모바일 2종 |
| 기능 | 수준 `kedovi screens quality-level public\|standard\|light` (공공: KRDS · KWCAG 2.2 · 품질관리 지침), 첫 시작 인터뷰에서 물음 |
| 기능 | 설계 단계부터: 프로토타입 · 화면설계에 상태 · 오류 문구 · 라벨 · 24px · 320px 기준, `--design` 으로 정본 측정 |
| 기능 | 전체 점검 `kedovi screens audit [--run]` · `screen-audit` 스킬 (업그레이드 뒤 한 번에), 사용성 평가 결과서 `kedovi screens usability` |
| 기능 | 문서 사이트 테스트 › 화면 품질 |
| 기능 | 답변 끝 요청 표를 코드 블록 고정폭 표로 (폰 리모트 컨트롤에서 한 덩어리), `kedovi team-mode requests-format codeblock\|markdown` |
| 주의 | 화면 완료 조건에 품질 점검이 들어감: 업그레이드 뒤 `kedovi screens audit --run` 을 한 번 돌린다 |

## 0.111.0

| 구분 | 내용 |
|---|---|
| 기능 | 의도 인터뷰(`interview` 스킬): 목적 · 성공 기준 · 범위 · 제약이 빠진 요청은 만들기 전에 하나씩 묻고, 판단이 갈리는 보기로 이해를 확인한 뒤 `ai-docs/의도/` 에 남김 |
| 기능 | 착수 전 확인 맨 앞에 목적 · 성공 기준 칸, 없으면 훅이 알림. 메인이 코드 수정을 에이전트에게 맡길 때도 점검(첫 번 한 번 되돌림) |
| 기능 | 차례 끝 변경 보고 표(repo · 브랜치 · 커밋 · 푸시 · 바뀐 파일)를 화면에 바로 띄움 (`kedovi prefs change-report`, 기본 켬) |
| 기능 | 바뀐 파일을 IDE 에 diff 로 띄우기 (`kedovi prefs ide off\|auto\|intellij\|vscode\|cursor`, 팀 기본 끔): 이번 차례 시작 때 대비, 최대 `ide-max` 개, 창 앞으로 |
| 수정 | 질문은 글자가 아니라 직전 대화 맥락으로 답함: 단계가 있는 질문은 나눠 답하고(「개발은 끝났고 남은 건 배포」), 정반대로 갈리면 되물음 |
| 수정 | 긴 세션 경고에 맥락 놓침 주의 한 줄 |

## 0.110.0

| 구분 | 내용 |
|---|---|
| 기능 | 분야 프로필 `kedovi domain` (웹 · 게임 · 웨어러블 장치 · IoT): 설계 · 테스트 쪽, 기능 문서 틀, 검증 단계(시뮬레이터 · HIL · 플레이테스트), 마일스톤 이름, 사람 관문, 분야 규칙 팩 |
| 기능 | 유형 프로필: 유형마다 탭 이름(개선 · 요구 영역) · 중심 탭 · 대시보드 숫자(유지보수는 열린 결함 · 평균 처리 시간 등) · 유형 쪽 문서 |
| 기능 | 인터페이스 명세: OpenAPI(Scalar)에 AsyncAPI 채널 · 메시지 표, 보드 판 · 위험 · 밸런스 ID |
| 기능 | 바뀐 점 보기: 지난 방문 이후 · 커밋별로 더한 줄 · 뺀 줄 비교 (최근 20개 커밋 · 180일) |
| 기능 | 일정 › 백로그: 로드맵(handoffs/PLAN.md)의 백로그 · 개선 후보를 읽기만, 추가한 날 표시 |
| 기능 | 첫 시작 인터뷰에 분야 질문 (주제 7개) |
| 수정 | 멈춤 훅이 되돌릴 때 앞 답을 되풀이하지 않음, 요청 표는 업무 요청이 있던 차례에만 요구 |
| 수정 | 「새로」 표시가 크게 보이던 문제 (작게), 분석 · 설계 요구사항 스킬이 새 문서 위치(docs-site/)에 씀 |

## 0.109.1

| 구분 | 내용 |
|---|---|
| 수정 | Pages CI 안에서 원격 정보를 CI 가 받아 온 워크스페이스에만 씀 (다른 폴더의 빌드에 CI 원격이 붙지 않게) |

## 0.109.0

| 구분 | 내용 |
|---|---|
| 변경 | `kedovi init` 을 짧게: 프로젝트명 · repo 등록(종류 고르기, 기본 「추가」) · AI 설정만. 시작 유형 · 개발 방식 · 규칙 확인 · 원격 주소 질문을 뺌, 첫 커밋까지만 하고 원격은 나중에 `kedovi remote add` |
| 기능 | 첫 `kedovi start`: 아이디 · 이름 입력(원격이 없어도), 문서 사이트를 띄워 주소 표시, 팀장은 방향 인터뷰(무엇 · 누가 · 유형 · 첫 기능 · 개발 표준 · 규칙)로 문서 초안 (`kedovi kickoff`) |
| 기능 | 기본 진행 방식 「기능 단위」: 설계 기준 → 기능마다 명세 → 설계 → AI 구현 → 검증 → 배포, 기능은 마일스톤에 묶음 |
| 변경 | 워크스페이스에 `docs-site/`(사람 문서) · `ai-docs/`(AI 자료, 사이트에 안 올림) · `issues/` 가 생기고 사이트는 `.agents/site/` 에 빌드. 옛 기획 repo 는 그대로 연결, 옮기기는 `kedovi docs adopt` |
| 기능 | 프로젝트 사이트: 상단 메뉴 개요 · 설계 · 기능 · 테스트 · 일정 · 이슈 · 자료실, 대시보드, 가운데 검색 창, 추적표, 간트, 이슈 처리 보드, 게시판, API 명세(Scalar), ERD · 화면설계서를 메뉴 안에 |
| 기능 | 보는 사람 기능: 지난 방문 이후 바뀐 것 · ID 관계 · 내 일 · 즐겨찾기 · 저장한 보기 · 개인 메모 · 공지 읽음, 「나」 공간 |
| 기능 | 의견 · 글자 의견 · @멘션 · 멘션 알림함. 원본은 GitLab 이슈 댓글(GitHub 은 이슈), 로컬 사이트는 이 PC 인증으로 쓰고 원격이 없으면 파일 + 커밋 |
| 기능 | `kedovi remote add` · `kedovi remote setup`: Pages CI, 원격 이슈가 바뀌면 다시 빌드(GitLab 웹훅 · GitHub 이벤트) |
| 기능 | 기능 문서의 단계가 바뀐 커밋에 문서 갱신 알림, 로컬 사이트는 문서가 바뀌면 다시 빌드 |
| 보안 | 숨긴 것은 흔적 없이: 사이트에 내보내는 설정은 허용 목록, 응답 · 화면에 「무엇을 뺐다」 를 남기지 않음 |

## 0.108.2

| 구분 | 내용 |
|---|---|
| 문서 | npm 소개 글을 255자 안으로 다시 씀 (npm 이 앞 255자까지만 저장해 뒤 기능이 안 보이던 문제) |

## 0.108.1

| 구분 | 내용 |
|---|---|
| 문서 | README 「주요 특징」 에 세션 제목 줄 · npm 소개에 진행판 실측 예상 · 질문은 물음 · 세션 제목 반영 |

## 0.108.0

| 구분 | 내용 |
|---|---|
| 수정 | 요청 장부가 백그라운드 알림 · 다른 세션 · 에이전트 메시지 · 예약 실행을 요청으로 적지 않음 |
| 기능 | 질문(「얼마나 했어?」)은 「물음」 으로 적고 답하면 닫음 (업무 표에 안 올림). 질문 뒤 「그럼 고쳐줘」 · 「진행해」 면 이어서 업무로 |
| 기능 | 진행판 예상 종료를 실측으로: 단계 종류별 지난 시간 · 무거운 시험 기록의 범위, 남은 단계 `--left`, 지난 예상과 실제 비율로 보정 |
| 변경 | 리더 · 메인이 예상 종료를 감으로 늘리거나 여유를 더하지 않고 실측을 그대로 전함 |

## 0.107.0

| 구분 | 내용 |
|---|---|
| 기능 | Claude 세션 제목을 `-n` 없이도 `[yyyy.MM.dd] <워크스페이스 폴더 이름>` 으로 붙임 (`/resume` 목록 · 터미널 탭) |
| 설정 | 틀은 `vars.session.title` (`{date}` · `{folder}` · `{project}`), `off` 면 Claude Code 자동 제목. `-n` · `/rename` 으로 붙인 제목은 그대로 |

## 0.106.0

| 구분 | 내용 |
|---|---|
| 기능 | 프로토타입 · 시안 · 화면 디자인 요청이 오면 훅이 순서를 넣음: 손대기 전에 방향 5줄 제안 · 승인 |
| 기능 | 언슬롭(unslop) 스킬 연계: 있으면 그 스킬로 손질, 없으면 깔면 얻는 것을 보이고 권함 (안 쓰기로 하면 다시 안 권함) |
| 기능 | `kedovi screens slop`: 보라 그라데이션 · 번짐 그림자 · 이모지 아이콘 · transition-all · 일회성 간격 · 과한 굵기 · 느낌표 문구를 파일:줄로 경고 |
| 기능 | 커밋 때 바뀐 화면 파일(코드 repo · 기획 repo 의 prototype/)의 AI 티를 알림 (`vars.screens.slopOnCommit`) |
| 기능 | 프로토타입 `tokens.css`: 구현 지시서가 그 값으로 테마를 맞추라고 적음 · 한국어 화면 기준(글꼴 · 굵기 · 문구 · 줄바꿈) |

## 0.105.1

| 구분 | 내용 |
|---|---|
| 수정 | 워크스페이스가 이 PC 의 kedovi 보다 높은 버전이면 `kedovi upgrade` 가 덮어쓰지 않고 멈춤 (전역 kedovi 올리는 명령 안내 · 일부러 내리기 `--allow-downgrade`) |

## 0.105.0

| 구분 | 내용 |
|---|---|
| 수정 | 전역 kedovi 이 낮아도 `kedovi team step` · `board` 가 진행판으로 감. 낮으면 세션 · 명령에서 올리라고 알림 |
| 기능 | 진행판이 끝났거나 멈춘 리더 단위를 저절로 닫음. 요청 시작 때는 바뀐 단위만 넣음 |
| 변경 | 역할 에이전트를 팀원용 지침(발췌본)으로 띄워 처음 맥락을 절반쯤으로 (`vars.team.memberBrief`) |
| 기능 | 리더 · 팀원 맥락이 기준(200K 또는 창의 70%)을 넘으면 인계 파일 틀을 자동 생성 |
| 기능 | 리더 기다리기 명령: 팀원을 기다리는 리더가 메인에 중간 알림을 반복해 보내지 않게 |
| 기능 | `kedovi heavy`: 코어당 부하 기준(선택) · 오래 기다리면 하나는 시작 · 기다리는 작업도 `kedovi heavy set` 기준을 바로 따름 · mise 설정이 있으면 mise exec 안에서 |
| 기능 | GitLab 작업 항목 닫기: `gitlab-issue.js close --iid N [--reason-file]` (사유 댓글 뒤 닫음) |
| 수정 | 사용량 조절이 warn 이면 알림이 「줄였다」 대신 「줄이지 않음 · 권장」 |
| 변경 | 사용량 절약 단계는 Opus 호출을 막지 않고 Sonnet 으로 바꿔 띄움 (리더 포함) |
| 변경 | 요청마다 넣는 시각 · 응답 언어 · 진행 중 작업 줄은 바뀔 때만 (반복으로 메인 맥락이 차는 것을 줄임) |
| 기능 | 요청 장부 `kedovi requests`: 요청마다 번호 · 맡은 에이전트 · 상태 · 결과를 자동 기록, 열린 요청은 답변 끝 표 (`enforce req`) |

## 0.104.0

| 구분 | 내용 |
|---|---|
| 기능 | `kedovi init`: repo 가 3개 이상이면 「repo 폴더 묶기」 질문 (주소 경로 기준 · 이름 앞부분 기준 · 묶지 않음) |
| 기능 | `kedovi repo group [--apply]`: 기존 워크스페이스의 repo 를 그룹 폴더로 한 번에 옮김. 작업 폴더 연결도 다시 이음 |
| 기능 | `kedovi worktree clean`: 끝난 작업 폴더(squash 머지 포함) 정리, 킷 밖에서 진행 중인 것은 `.worktrees/` 로 옮김 |
| 기능 | `kedovi worktree list` 가 모든 작업 폴더(직접 · Claude 것 포함)와 상태를 보여 줌. `add --branch` · `--base` |
| 검사 | `.worktrees/` 밖에 `git worktree add` 하면 훅이 막음 (메인 · 리더 · 팀원 모두) |
| 알림 | 하루 넘게 손대지 않았거나 킷 밖에 있는 작업 폴더를 6시간마다 한 줄 알림 |
| 변경 | `git.cleanupMerged` 는 브랜치 삭제만 뜻함. 작업 폴더 정리는 늘 제안 |

## 0.103.0

| 구분 | 내용 |
|---|---|
| 규칙 | 사람이 읽는 글의 기본을 두괄식 · 개조식 · 간결성 · 가독성 4대 원칙으로 정리 |
| 기능 | 글 형식 검사와 문서 점검이 긴 문장 · 가운데점 나열 · 긴 괄호 · 긴 단락 · 번역 투를 알림 (막지 않음) |
| 기능 | `kedovi draft config --file <파일>`: 환경 · 설정 파일 주석 검사. 에이전트가 고치면 자동 알림 |
| 설정 | 기준값 `vars.writing.sentenceMax` · `dotMax` · `parenMax` · `paragraphMax` |
| 변경 | 킷 기본 설정 파일의 주석을 새 기준으로 정리 |
| 문서 | 문서 사이트에 「글쓰기 기준」 추가 |

## 0.102.0

| 구분 | 내용 |
|---|---|
| 기능 | 주간 사용량 속도 조절 `kedovi usage`: 주간 사용률을 지금 시점 기준과 견줘 알림 · 줄임(상한 절반) · 절약(상한 3분의 1, Opus 호출 제한) |
| 기능 | 5시간 창 값이 오는 계정(Max · 인증 전 Ultra)은 85% 이상이면 줄임 단계. 수준 `kedovi team-mode enforce pace`, 기준 `vars.usage.*` |
| 설정 | 상태 줄이 사용률을 기록한다. 전역 상태 줄은 그대로 보인다 |
| 변경 | 표준 성향 구현(`implementer`)을 Sonnet 으로, 틀리면 비싼 구현(`implementer-deep`)만 Opus |
| 변경 | Ultra 상한을 3×2 · 20 으로 (주간 한도가 Max 의 2배) |
| 기능 | 리더 · 팀원 맥락이 200K 토큰을 넘으면 인계 알림 (`vars.team.memberContextK`) |

## 0.101.0

| 구분 | 내용 |
|---|---|
| 검사 | 사람이 읽는 글의 소스 코드 표현 검사: 파일:줄 · 소스 파일명 · 소스 경로 · 함수 호출은 이슈 · MR · 댓글 · 위키 · 보고에서 막음 (`kedovi team-mode enforce draft`) |
| 검사 | 클래스 · 변수 이름 모양은 알림만. 기획 repo 커밋 · 문서 사이트 점검은 모두 알림 |
| 설정 | 괜찮은 이름은 `vars.writing.codeAllow` (정규식 목록) |
| 변경 | 인용구 안의 파일:줄도 잡음. `kedovi docs refs-quote` 삭제 |
| 변경 | 이슈 · MR 어조 규칙 · 티켓 · 컨설팅 지침 · 보고 틀에서 파일:라인 안내를 기능 · 동작 이름으로 |
| 문서 | 팩 종류의 도구 · 훅 파일 목록을 개수로, 사용자용 문서의 소스 파일명 정리 |

## 0.100.0

| 구분 | 내용 |
|---|---|
| 기능 | 검증 2단 `kedovi verify`: 작업마다 바뀐 영역 시험(`vars.verify.areaMap`), 전체 실제 스택 시험은 릴리스 직전 한 번(`vars.verify.fullSuite`) |
| 기능 | `kedovi verify full` 이 통과 커밋을 기록, 릴리스 MR · `kedovi release` 때 기록이 낡았으면 경고 |
| 기능 | 무거운 시험 순번 `kedovi heavy run · status`: 줄 · 예상 시작 · 예상 끝 (`vars.verify.heavySlots`) |
| 기능 | 리뷰: 시험과 나란히, 1차 블로커 0 이면 끝 · 상한 2차 (`vars.review.*`). 위임 `--auto-model` 은 작은 변경을 빠른 모델로 |
| 기능 | 구현 역할 2벌: `implementer`(high) · `implementer-deep`(xhigh, 계약 · 스키마 · 보안 · 원인 분석). 「최고」 성향 구현도 high |
| 기능 | 작업 리더 진행판 `kedovi team step · board`, 15분마다 보고 알림(`vars.team.leadReportMinutes`) |
| 검사 | 팀원이 도는 채 끝내는 리더를 한 번 되돌림 (`kedovi team-mode enforce hold`, 기본 막기) |
| 기능 | 대화 맥락 사용량이 70% 를 넘으면 새 세션 제안 (`vars.session.renewContextPct`) |

## 0.99.0

| 구분 | 내용 |
|---|---|
| 기능 | 사람이 읽는 글 형식 룰(core--12): 두괄식 · 개조식 · 한 글머리 한 가지 · 비교는 표 · 인사말 없음 · 보고 4단 |
| 기능 | `kedovi draft template`: 작업 항목 · 결함 · MR · 완료 댓글 · 주간보고 · 보고 틀 (기획 문서는 `_template.md`) |
| 기능 | `kedovi draft check`: 빈칸 자리표시자 · 빠진 필수 절 · 긴 글머리 · 이 PC 에만 있는 것(보고 링크 · 임시 경로 · push 안 한 커밋 등) |
| 검사 | 올리기 전에 막음: GitLab 이슈 · MR 도구, `gh` · `glab` 이슈 · PR · MR 명령(새 훅), 기획 repo 커밋(더한 줄 · 새 문서의 빠진 절) |
| 설정 | `kedovi team-mode enforce draft off\|warn\|block` (기본 막기) · 팀 ID 모양 `vars.writing.localIds` |
| 설정 | `kedovi prefs writing bullet\|prose` · `writing-except <대상>`: 개조식 · 서술식과 예외 대상 (팀 · 개인) |
| 변경 | `kedovi report new` · `plan --report` 가 보고 4단 · 주간보고 틀로 출력 |

## 0.98.1

| 구분 | 내용 |
|---|---|
| 킷 개발 | 공개판 내보내기에 gitleaks 검사: 공개 repo CI 와 같은 판으로 push 전에 비밀값 모양을 잡는다 |
| 수정 | secret-guard 시험의 가짜 토큰이 공개 repo 비밀값 검사에 걸리던 것 |

## 0.98.0

| 구분 | 내용 |
|---|---|
| 기능 | 서브에이전트(리더 · 팀원) 권한 질문은 기다리지 않고 거절하고 다른 방법을 알림 (`kedovi team-mode enforce perm`, 기본 켬) |
| 기능 | 리더는 이정표 · 최종 보고 · 결정 요청을 메인에게 메시지로 먼저, 리더 하나에 작업 하나. 멈춘 팀원은 메인이 끈다 |
| 기능 | `kedovi agents watch`: ⏳ 도구 실행 중 · ⏲ sleep · ⏸ 도구 대기(권한 질문) · ⏹ 끊김을 따로 |
| 기능 | `kedovi handoff after-push ask\|auto\|off [--bundle 시간]`: push 뒤 핸드오프를 묻지 않고 기록 · 3시간 안 push 는 묶기 |
| 기능 | autopilot: 프로젝트 규칙이 정했으면 push · MR · 머지까지. `vars.autopilot.merge = reversible` 이면 되돌릴 수 있는 임시 결정만 남았을 때 머지 |
| 보안 | 토큰이 든 에이전트 설정 파일(`~/.claude/settings.json` 등)의 통째 출력 · 인자 없는 `env` · `printenv` 막기 (키 이름만은 됨) |
| 동작 | 정기 진행 현황은 긴 답 기준을 따로 (50줄, 표 줄 수 안 셈) · 기다릴 때 sleep 반복 대신 끝남 알림 · Monitor |
| 수정 | worktree 에서 돌린 위임이 `kedovi delegate list` 에 안 보이던 것 (상태 폴더를 본 작업 트리 · 실제 경로 기준으로) |

## 0.97.2

| 구분 | 내용 |
|---|---|
| 수정 | 답 첫 줄의 요청 시각을 첫 문장으로 읽어, 질문에 답했는데도 같은 답을 한 번 더 쓰게 하던 것 |
| 수정 | 작업 끝 알림 요약에 요청 시각이 들어갈 수 있던 것 |

## 0.97.1

| 구분 | 내용 |
|---|---|
| 알림 | 작업 끝 알림에 무슨 작업인지 몇 단어: 「✅ [프로젝트] 답 첫 문장 (Claude · 15분 33초)」. 답이 비면 요청 첫 줄, 그것도 없으면 예전 문구 |

## 0.97.0

| 구분 | 내용 |
|---|---|
| 기능 | 실행 흐름 디버깅 Next.js: 화면(브라우저)과 서버(서버 컴포넌트 · API 라우트 · 서버 액션)를 한 기록으로. 화면이 보낸 요청의 서버 호출은 그 화면 호출 아래에 붙는다 |
| 기능 | Next.js 방식: 기존 Playwright e2e · 조작 단계(`--web`) · 직접 조작 · 로컬 요청(`--request`, 킷이 계측한 개발 서버를 따로 띄움) |
| 동작 | Turbopack · webpack 모두 (14 · 15 · 16 확인). next.config 는 고치지 않고, 이미 띄운 next dev 와 같이 돈다. next dev 가 고친 tsconfig · AGENTS.md 등은 끝나면 되돌린다 |
| 화면 | Next.js 라우트 처리기(`app/**/route.ts` · `pages/api`)는 「POST /api/orders」 진입점으로 |
| 수정 | 세미콜론 없는 `'use client'` 같은 지시문 뒤에 끼운 기록 코드가 붙어 문법 오류가 나던 것 |

## 0.96.0

| 구분 | 내용 |
|---|---|
| 기능 | 실행 흐름 디버깅 Python: pytest 테스트 · 로컬 서버 요청(FastAPI · Flask · Django) 기록. 3.12+ `sys.monitoring`, 3.11 이하 settrace. SQL = sqlite3 · psycopg · SQLAlchemy |
| 기능 | 실행 흐름 디버깅 웹 화면(Vite: React 등): 기존 Playwright e2e · 조작 단계(`--web "goto /x; click …"`) · 직접 조작(`--web --manual`). 사용자 동작 → 핸들러 → 요청 · 응답 → 다시 그리기 |
| 기능 | 실행 흐름 디버깅 JS · TS: Vitest · Jest 테스트, Node 서버 요청(빌드한 JS · tsx, 원본 TS 줄로). SQL = node:sqlite · pg · mysql2 |
| 화면 | 「사용자 동작」 · 「요청」(주소 · 상태 · 요청 · 응답 본문) 단계, 언어별 코드 색, 라우트 · 미들웨어 진입점 판단 (`@app.post` · `@Post` · `app.post(…)`) |
| 동작 | 도구가 만든 코드는 기록 안 함, 화면은 사용자 동작마다 3000단계 · 같은 함수 20번까지 |
| 명령 | `kedovi trace run --test` 가 테스트 모양으로 언어를 고른다 (`클래스#메서드` · `tests/x.py::이름` · `파일::이름`), `--serve` · `--web` · `--manual` |

## 0.95.1

| 구분 | 내용 |
|---|---|
| 수정 | 실행 흐름 디버깅: 긴 코드 줄이 화면 밖으로 넘쳐 옆 내용을 볼 수 없던 것. 코드 칸만 가로 스크롤 |
| 화면 | 옆으로 밀어도 줄 번호 · 실행 표시 · 펼친 값 상자는 제자리, 인자가 많으면 인자 줄만 스크롤 (약 2줄 높이) |

## 0.95.0

| 구분 | 내용 |
|---|---|
| 기능 | 대화 중 기능 추천: 대화 주제 · 워크스페이스 상태에 맞고 아직 안 쓰는 킷 기능(팩 · 명령 · 설정)을 에이전트가 답 끝에 한 줄로 묻는다 (한 세션 2개 · 요청 4개 간격, 훅 `feature-suggest`) |
| 명령 | `kedovi suggest`: 추천 · 결정 보기, `set <id> yes\|no [--all]`(다시 묻지 않음, `--all` = 이 PC 의 모든 프로젝트) · `reset` · `off\|on` |
| 화면 | 실행 흐름 디버깅: 기본 보기가 진입점(컨트롤러 · 대상 함수)부터, 서블릿 필터 · 가로채기 · 테스트 코드는 숨김 (「보기」로 넓힘) |
| 화면 | 실행 흐름 디버깅: 「파일」 고르기(그 파일의 함수만 · 단계 이동도 그 안), 변수 이름에 마우스를 올리면 그 단계의 값 툴팁 |
| 수정 | 실행 흐름 디버깅: 이전 · 다음 단계 버튼이 글자 길이에 따라 움직이던 것 고정, 스크롤바를 얇게 테마 색으로 |

## 0.94.0

| 구분 | 내용 |
|---|---|
| 기능 | `kedovi screens locate`: 기획 repo 화면 폴더 · 프로토타입 후보를 찾아 알리고 `--dir` · `--prototype "<파일>#{id}"`(한 페이지 앱) · `--scope` 로 설정 |
| 기능 | 착수 전 막기 `enforce screens`: 정본 있는 화면 진입 파일을 체크리스트 없이 고치면 훅이 막음 (서브에이전트 · 위임 세션 안에서도. `off\|warn\|block`) |
| 기능 | 배치 대조: `kedovi screens compare` 가 영역을 제목으로 짝지어 옆 · 아래 · 폭이 바뀐 곳을 체크리스트 「배치」 행으로 넣음 |
| 검사 | 판정 `보류 (후속: 위치)` 추가. 계약 · 데이터 원천 · 범위 때문의 다름 · 뺌은 결정 ID 필수, 대체 비교는 사용자 확인 필수 |
| 수정 | 손으로 만든 체크리스트를 열 이름으로 읽음. 다시 만들어도 손 열 · 머리 메모 · 표 뒤 절 보존 |
| 규칙 | 구현 지시서에도 정본 블록(`screens review --implement`), UI repo 규칙 표 맨 앞에 화면 규칙, 정본 > 디자인 시스템 우선순위, API 계약은 화면 정본과 대조 |
| 경고 | 지침 크기 경고에 가장 큰 상시 규칙 표시 |
| 적용 | 한 페이지 앱 프로토타입이면 `kedovi screens locate --dir <화면 폴더> --prototype "<파일>#{id}" --scope main` |

## 0.93.1

| 구분 | 내용 |
|---|---|
| 수정 | Node 버전을 바꾼 뒤 `npm i -g` 로 올려도 `kedovi --version` 이 옛 버전으로 나오던 문제: `~/.local/bin/kedovi` 이 여러 Node 버전에 깔린 kedovi 중 버전이 가장 높은 것을 실행 (Windows 는 지금 Node 의 것을 먼저) |
| 바로 고치기 | 이미 옛 버전이 도는 PC: `node "$(npm root -g)/kedovi/bin/kedovi.js" --version` 한 번 |

## 0.93.0

| 구분 | 내용 |
|---|---|
| 기능 | 새 팩 `trace` (실행 흐름 디버깅): "주문 API 디버깅 보여줘" 로 테스트 한 건 · 로컬 서버 요청 한 번을 기록해 이 PC 웹 페이지로 (`debug-trace` 스킬) |
| 화면 | 왼쪽 탄 함수 단계(필터 · 컨트롤러 · 서비스 · 저장소) · 오른쪽 코드(줄을 펼치면 회차마다 바뀐 값 · 부른 함수 · SQL, 이전 · 다음 단계) · 아래 데이터 상세(객체 나무 · SQL 바인딩 값) |
| 명령 | `kedovi trace run --test <클래스>#<메서드>` · `run --request "<METHOD> http://localhost…"` · `list` · `open`. 켜기 `kedovi upgrade --add trace` |
| 방식 | JVM(Java · Kotlin, Gradle · Maven). 코드는 고치지 않고 디버그 포트로 기록, 값은 필드만 읽음(지연 로딩 그대로), 비밀번호 · 토큰 가림, SQL 은 기록할 때만 datasource-proxy (Gradle) |
| 문서 | README 「실행 흐름 디버깅」 (채팅 예 · 화면 그림), 문서 사이트 「실행 흐름 디버깅」 |

## 0.92.0

| 구분 | 내용 |
|---|---|
| 기능 | 에이전트 보고 보관: 서브에이전트 · 리더의 마지막 보고가 20줄(`vars.report.agentLines`)을 넘으면 훅이 원문을 보고 페이지(`.agents/reports/<날짜>/<시각>-<역할>.md`)에 보관 |
| 기능 | 킷 역할 에이전트(구현 · 테스트 · 리뷰 · 리더 등)는 결론 · 핵심 · `자세히: <링크>` 로 다시 끝내게 한 번 되돌림. 받는 쪽 맥락이 줄고 메인은 링크를 그대로 건넴 (`enforce report off\|warn\|block`, 알림 = 보관만) |
| 문서 | README 맨 위 「에이전트가 일하고 대화하는 방식」(흐름도 · 장면별 동작), npm 소개 갱신 |

## 0.91.0

| 구분 | 내용 |
|---|---|
| 기능 | 보고 페이지: 긴 보고는 `kedovi report new "<제목>"` 의 파일에 쓰고 채팅은 결론 · 핵심 · `자세히: <링크>` (이 PC 웹 페이지, 현황판 틀 · 「보고 (이 PC)」 메뉴). 긴 답은 훅이 한 번 되돌림 (`enforce long`, `vars.report.maxLines` 25) |
| 변경 | 대화 스타일 「일반」 = Claude Code 공식 Concise 위에 (직접 고른 다른 스타일은 그대로), 역할 구성은 표 대신 한 줄 (표는 승인 필요할 때만) |
| 명령 | `kedovi tips`: 화면 출력 줄이기 (`/tui fullscreen` · `/focus` · `Ctrl+O`). `kedovi start` 가 처음 한 번 알림 |
| 명령 | `kedovi team watch`: 팀원 tmux 창(소켓 `claude-swarm-<번호>`)에 바로 붙기 (`--rw` · `--print`). 팀원을 띄울 때 · 상태 줄 · `kedovi team` 에 그 명령 |
| 기능 | `kedovi team` 이 팀원마다 실제 상태(일하는 중 · 대기 · 종료 요청 뒤 남음 · 종료됨(등록만 남음)) · 경과 · 창 위치 |
| 기능 | 종료 요청 뒤 1분 넘게 남은 팀원은 TaskStop 하라고 한 번 막음 (`enforce idle`) |
| 변경 | 질문 답 검사 기본 막기: 마지막 답변 글 첫 줄에 답이 없으면 한 번 되돌림 (`enforce answer`) |
| 기능 | MCP 를 역할에만: `workspace.json mcp.<이름>.roles` 면 `.mcp.json` 에서 빼고 그 역할 파일 `mcpServers` 로. 브라우저 MCP 에 roles 가 없으면 sync 경고 |
| 기능 | 브라우저 닫기 검사: 브라우저 MCP 로 연 브라우저를 닫지 않고 끝내면 한 번 막음 (`enforce browser`) |
| 기능 | 메모리: Claude Code 프로세스 합계 8GB 초과 · 세션 8시간 초과면 요청 시작 때 한 줄, `kedovi doctor` 「메모리」 (세션 · 남은 브라우저 · MCP · Docker VM). 팀원 tmux 기록 50000줄 (`vars.session.*`) |
| 적용 | `kedovi upgrade`. 브라우저 MCP 는 `workspace.json` 에 `roles` 를 적고 `kedovi sync` |

## 0.90.0

| 구분 | 내용 |
|---|---|
| 명령 | `kedovi agents watch`: 메인 → 작업 리더 → 팀원을 나무로, 상태 · 마지막 행동을 2초마다 (이름 없는 서브에이전트도). `--once` · `--all` · `--json` · `--tmux` |
| 수정 | 작업 리더가 팀원을 이름 붙여 부르면 팀원 세션이 되어 보고가 메인으로 가고 리더가 결과 없이 끝나던 문제: 리더 안에서는 이름 없이 부르게 훅이 막고, 리더는 완료 알림을 기다린다 |
| 명령 | `kedovi models limits` · `set k=N` · `clear [--team]`: 적용 상한과 정한 곳(프로필 · 팀 직접 값 · 이 PC · 요금제). `kedovi ai show` 에도 적용 상한 |
| 기능 | `kedovi models profile` 때 직접 넣어 둔 상한이 새 프로필보다 낮으면 알리고 (화면이면) 지울지 묻는다 |
| 수정 | 죽은 참조 검사: 외부 주소 링크의 글자는 보지 않음 · `<!-- refs:ignore-start -->` … `<!-- refs:ignore-end -->` 구역 · `<!-- refs:ignore-file -->` 문서 제외 · 출력의 파일 이름이 `undefined` 로 나오던 것 |
| 적용 | `kedovi upgrade` |

## 0.89.0

| 구분 | 내용 |
|---|---|
| 기능 | 메인 대화 전담 (Claude Code, 기본): 메인이 repo 파일을 직접 고치면 훅이 막고 백그라운드 에이전트에 맡기게 한다 (작은 수정은 대화 사본). 맡기고 바로 차례를 끝내 다음 메시지를 놓치지 않는다. `kedovi team-mode enforce main off\|warn\|block` |
| 기능 | 작업 중 받은 메시지 점검: 멈출 때 그 사이 끼어 든 사용자 메시지를 찾아, 답변에 처리 줄이 없으면 한 번 되돌린다. `kedovi team-mode enforce msg off\|block` |
| 변경 | 세션 시작 줄에 「메인 방식」, 규칙 「역할 에이전트 쓰기」 · `team` 스킬에 메인 대화 전담 · 작업 중 받은 메시지 줄 |
| 변경 | Claude Max(옛 Max 5x) 의 작업 리더 상한을 3×2 · 15 → 2×2 · 10 으로 낮춤 (5시간 한도에 자주 닿음). 다른 요금제는 그대로 |
| 모델 | `fable` 별칭이 Fable 5.2 (2026-11-09, API $8 · $40). 독립 측정이 없어 기본 추천은 그대로, 선택지로 |
| 모델 | 작업 리더 모델을 프로필마다 따로: 최고 Opus 5.5 medium · 표준 Sonnet 5.5 medium · 절약 Sonnet 5.5 low (리더 수만큼 늘어나 메인보다 한 단계 낮게) |
| 요금제 | Claude 요금제 이름 변경 반영: Max 5x → Max ($100), Max 20x → Ultra ($200 · 주간 10배 · 5시간 제한 없음). 이미 고른 값은 그대로 |
| 적용 | `kedovi upgrade`. 예전처럼 한두 파일은 메인이 고치게 하려면 `kedovi team-mode enforce main off --team` (팀장) |

## 0.88.0

| 구분 | 내용 |
|---|---|
| 기능 | 팀 에이전트 3층: 서로 독립인 작업 단위가 2개 이상이면 메인 → 작업 리더(새 역할 `lead`, 단위마다) → 팀원. 기획 · 개발 · 테스트 단계별 구성은 `team` 스킬 「작업 리더」 |
| 기능 | 요금제별 상한 (리더 동시 × 리더당 팀원 동시 · 요청당 모두): 빠듯 1×2 · 6 · 넉넉 3×2 · 15 · Max 20x · 종량 4×3 · 30. 팀 프로필 값(절약 1×2 · 6, 표준 3×2 · 15, 최고 4×3 · 30)보다 높지 않다 |
| 수정 | 상한 훅이 층별로 센다: 메인이 부른 리더 · 리더가 부른 팀원 · 모든 층 합계 (전에는 서브에이전트 안의 호출을 세지 않고, 끝날 때만 줄여 숫자가 틀어졌다) |
| 명령 | `kedovi worktree add\|merge\|remove <repo> <단위>` · `list`: 같은 repo 를 여러 리더가 동시에 고칠 때 리더마다 작업 폴더. merge 는 본 작업 트리에 커밋하지 않은 변경으로 옮기고, 겹치면 멈춘다. 통합 브랜치 직접 운영이어도 된다 |
| 기능 | sync 가 Claude Code 중첩 깊이를 2층으로 (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=2`), `kedovi team` 현황에 지금 도는 리더 · 팀원 수 |
| 변경 | 표준 프로필의 요청당 모두 10 → 15, 절약 5 → 6, 최고 20 → 30 (리더 · 팀원을 합친 수) |
| 문서 | README 「주요 특징」 을 기능 묶음 8개로 다시 정리, npm 소개 · 키워드 |
| 적용 | `kedovi upgrade` 뒤 sync. 요금제를 아직 안 골랐으면 `kedovi ai` (로그인 정보로 맞춘 요금제를 먼저 쓴다) |

## 0.87.1

| 구분 | 내용 |
|---|---|
| 개선 | 유형이 바뀌어도(분석·설계 → 구축, 구축 → 운영·고도화) 새 워크스페이스를 만들지 않고 같은 워크스페이스에서 `kedovi type <유형>` (팀장). repo · 기록은 그대로, 지난 로드맵은 PLAN.md 아래에 남는다 |
| 개선 | 로드맵을 다 끝내면 `kedovi plan` · 세션 브리핑의 「다음」 이 다음 유형 명령을 알린다 |
| 개선 | 워크스페이스 안에서 `kedovi init` 을 하면 멈추고 `kedovi type` 을 알린다. 「분석·설계 워크스페이스에서 이어 만들까요?」 안내도 같은 팀이면 `kedovi type` 을 권한다 |
| 적용 | `kedovi upgrade` |

## 0.87.0

| 구분 | 내용 |
|---|---|
| 기능 | 백엔드 구조 선택지 `vars.backend.layout = existing \| component-web`: 기능 핵심 `feature/<기능>` + 화면 기준 `web/views/<화면>` · `web/api/<묶음>` (+ 선택 `customer/<고객>`). 켜면 공통 규칙과 스택 대응 규칙(Spring · NestJS · FastAPI · Django)이 생긴다. 기본은 그대로 |
| 명령 | `kedovi views check`: 프론트 화면 폴더 ↔ 백엔드 `web/views/<화면>` 상대 경로 대조 (대소문자 · - · _ 무시, `vars.backend.viewsIgnore`). 화면 폴더가 바뀐 커밋에 어긋나면 훅이 알림 |
| 명령 | `kedovi archrules nestjs\|django` (dependency-cruiser · import-linter + web 배치 검사). component-web 이면 spring · fastapi 에도 web → feature → shared · 화면끼리 · 고객사 경계 검사 |
| 기능 | 화면 체크리스트 · 리뷰 블록에 그 화면의 백엔드 화면 API 경로 (component-web) |
| 수정 | `kedovi archrules` 가 workspace.json 에 stack 이 없어도 스택 감지로 repo 를 고른다 |
| 적용 | `kedovi upgrade` 뒤 sync. 쓰려면 `vars.backend.layout` 을 component-web 으로 (Spring 은 `spring.packageLayout` feature-first, FastAPI 는 `fastapi.packageLayout` feature) → `kedovi archrules <스택>` |

## 0.86.0

| 구분 | 내용 |
|---|---|
| 명령 | `kedovi screens inventory <화면 ID>`: 화면 정본 판정(프로토타입 · 화면설계서 · 둘 다 다름 · 없음은 묻기, `--canon` 으로 고름) + 정본 요소 체크리스트 `handoffs/<나>/screens/<화면 ID>.md` |
| 명령 | `kedovi screens checklist <화면 ID>`: 착수 전(`--start` 데이터 원천) · 완료 전(판정 · 비교) 점검, `--md` MR 본문 표 |
| 명령 | `kedovi screens review <화면 ID…>`: 리뷰 지시서용 정본 대조 블록 (정본에 있는데 구현에 없는 요소 = 블로커). `kedovi delegate` 리뷰는 저절로 넣음 |
| 기능 | `kedovi screens compare --mock <픽스처.json\|.har>` (`vars.screens.mock`): 백엔드 없이 구현 화면 찍기, 실패한 API 요청 · 찾은 경로 안내, 체크리스트 비교 줄 기록 |
| 기능 | 커밋 전 알림: 화면 진입 파일(@spec 화면 ID)이 바뀌었는데 요소 판정 · 비교가 없으면 (`vars.screens.checklistOnCommit`) |
| 규칙 | 화면 구현: 정본 결정 순서 · 착수 전 체크리스트 · 원천 없는 요소 먼저 알림 · 판정 없는 요소나 비교 미실행이면 완료 아님 (screens · core · frontend · go · team · MR) |
| 규칙 | 백엔드 테스트: 실제 엔진을 브로커 · 캐시까지 · 테스트 컨테이너 실행당 한 벌 · 쓰는 인프라만 · 공유 시 격리 · 층은 아래로. Spring 테스트 인프라 룰 신설 |
| 적용 | `kedovi upgrade` 뒤 sync. 화면 작업 전 `kedovi screens inventory <화면 ID>` |

## 0.85.0

| 구분 | 내용 |
|---|---|
| 명령 | `kedovi release <repo> [--deploy]`: 배포 전 판정(같은 트리 develop 성공 · CI 설정 그대로 · repo 확인 명령) → release MR → 머지 → release 파이프라인 → 배포. 일시 오류 재시도 · 하나씩 실행 · 운영 배포는 자동 재실행 안 함(`gitlab.retryDeploy`) |
| 명령 | `kedovi apiledger add\|check`: 외부 API 동작 장부 · 시뮬레이터(미확인은 최악 응답) · 대조 시험 · 실패 주입 세트(429 · 지연 · 빈 응답 · 일시 404 · 토큰 지연, CI 병렬 job) |
| 명령 | `kedovi extremes add\|check\|fixture`: 운영 DB 집계(원문 없음)로 칸 길이 · 여유 검사와 극값 fixture |
| 명령 | `kedovi ops add lifecycle\|alerts\|preflight` · `ops preflight` · `ops lifecycle`: compose release 수명 시험 · 수명 경보(anon/file/기동 시각) · 배포 전 확인 |
| 명령 | `kedovi gitlab runner-watch` · `gitlab busy`: 러너 디스크 · 대기열 · 작업 시간 급증 알림, 캐시 상한, CI · 로컬 자원 경합 |
| 명령 | `kedovi defects check\|report` · `kedovi budget report`: 운영 결함 필수 칸(발견 · 해소 · 분류) 검사와 월간 집계(잠복 · 해소 시간 · 예산 초과율) |
| 기능 | 문서 신선도: 「확인일」 칸이 30일 지난 환경 사실을 읽으면 재확인 알림 · 문서 점검 경고. 환경 양식에 「확인 명령 · 확인일」 |
| 규칙 | 백엔드: 호출 체인의 시간 예산 · 실측 범위만 가정 · 운영 결함 검증 표(고치기 전 실패 → 고친 뒤 통과) |
| 수정 | `notify.js say` 등: 전송 실패 1 · 설정 없음 2 · 사용법 3 으로 끝남 (전에는 0). `kedovi gitlab play --retry` · 다시 실행 안내 문구 |
| 적용 | `kedovi upgrade` 뒤 sync. 필요한 장치만 `--dry-run` 으로 보고 넣는다 (`kedovi ops add` · `apiledger add` · `gitlab runner-watch add`) |

## 0.84.1

| 구분 | 내용 |
|---|---|
| 문서 | 설치 절에 권한 오류(EACCES) 대처: 전역 설치 위치를 홈 폴더로 (관리자 암호 없이) · 폴더 주인 되돌리기 · npx |

## 0.84.0

| 구분 | 내용 |
|---|---|
| 규칙 | 물은 것에 먼저 답한다 (첫 줄 = 예 · 아니오 · 모름 + 이유, 작업 보고는 그 뒤) · 사용자가 말하지 않은 문제 · 결정 질문을 만들지 않는다 |
| 규칙 | 「제대로가 기본」 의 사이드이펙트 점검은 코드 · 데이터 · 계약을 바꿀 때만. 결정 질문은 실제로 갈리는 것만 |
| 훅 | answer-first: 요청이 질문이면 답 첫 줄을 그 답으로 하라고 알림 (기본). `kedovi team-mode enforce answer off\|warn\|block` 으로 막기 · 끄기 |
| 적용 | `kedovi upgrade` 뒤 sync |

## 0.83.1

| 구분 | 내용 |
|---|---|
| 진단 | kedovi doctor: 게이트웨이 목록에 없는 모델 환경변수(ANTHROPIC_DEFAULT_*_MODEL 등)를 실패로 알리고 같은 계열 최신 모델을 후보로 (ai gateway · refresh · 세션 시작도) |

## 0.83.0

| 구분 | 내용 |
|---|---|
| 명령 | `kedovi writes add jooq\|jdbc\|sqlalchemy\|node-pg`: 쓰기 보고서 기록기(시험 전용, 운영 코드 · 의존성 추가 없음)를 repo 에 씀 |
| 기능 | 쓰기 보고서: 시험 본문이 DB 에 쓴 테이블 · 컬럼 · 값 · 결과(SQLState · 롤백 · savepoint)를 시험별 YAML 과 DB GUI 형 화면(index.html)으로 |
| 기능 | 기대값 고정: `assertMatches` · `assert_writes` · `assertWrites` 로 핵심 테이블만 승인본과 비교. 갱신은 승인 속성 · 환경 변수를 켰을 때만 |
| 기능 | 정규화(생성 ID · UUID · 시각 · JSON 키 · 로케일 메시지) · 마스킹(비밀 컬럼 · 모르는 바인드 · SQL 리터럴) · 소음 제외(updatesOnly) |
| 명령 | `kedovi writes check`: 쓰기 보고서와 기능 문서 「저장」 표 대조 (표에 없는 쓰기 · 안 쓴 컬럼 · 타입 범위 위험). `kedovi writes open`: 화면 열기 |
| 문서 | 기획 repo 기능 양식에 「저장」 표. 문서 사이트에 기능별 「저장 데이터」 페이지 (저장 표 · 예시 행 · 보고서 링크) |
| 규칙 | 저장 로직을 바꾸면 쓰기 보고서 · 기대값을 함께 갱신 (승인본은 사용자 확인 뒤), 완료 보고에 그 테이블을 붙임 |
| 적용 | `kedovi upgrade` 뒤 sync. 코드 repo 에 `kedovi writes add <스택> --dry-run` 으로 넣을 파일을 보고 붙임 |

## 0.82.0

| 구분 | 내용 |
|---|---|
| 설정 | `vars.gitlab.branchMode`: `feature`(기본, 작업 브랜치 → MR) · `trunk`(작업 브랜치 · worktree 없이 통합 브랜치 직접 커밋 · push, 운영 배포만 MR). trunk 면 팀원의 새 브랜치 · worktree 를 훅이 막음 |
| 수정 | mr 스킬: 통합 → 운영 MR 뒤 운영 브랜치로 옮겨 가던 것. source 가 영구 브랜치면 그대로 남음 |
| 설정 | `vars.git.cleanupMerged` (기본 false): 켜면 머지 확인된 로컬 브랜치 · worktree 를 머지 직후 정리 (원격 삭제는 건마다 승인) |
| 규칙 | 팀원은 커밋까지(지시서 「커밋: 허용」일 때), push 는 리더. 종료 응답 형식(shutdown_response 객체) 안내, 응답이 없으면 1분 뒤 TaskStop |
| 규칙 | clean-code 「private 함수」를 「도우미 메서드(접근 제한자 무관)」로. `vars.cleanCode.helperMethods`: few(기본) · none(0개) |
| 명령 | `kedovi archrules spring\|react\|fastapi`: 구조 검사 템플릿(ArchUnit · eslint-plugin-boundaries · import-linter + 역할 파일 검사)을 repo 에 씀 |
| 설정 | 패키지 구조 선택: `vars.spring.packageLayout`(layer-first · feature-first, jOOQ 안내 포함) · `vars.react.packageLayout`(fsd) · `vars.fastapi.packageLayout`(feature) |
| 기능 | 팩 규칙 머리말 `if: vars.키=값` (설정값으로 규칙 고르기) · 변수 `choices` 에 없는 값은 sync 가 경고 |
| 수정 | `kedovi gitlab wait --ref`: 짧은 SHA · 이미 끝난 파이프라인 · 태그 ref 를 못 찾던 것. `merge`: 막 만든 MR(판정 중 · 파이프라인 아직 없음)에서 바로 실패하던 것 |
| 수정 | secret-guard: 라우팅 키 · 큐 이름 · 설정 키 · 경로(ROUTING_KEY= · *_KEY= · PATH=)를 비밀값으로 알리던 것 |
| 기능 | ERD: 선을 누르면 그 관계의 두 테이블 · 두 컬럼 · 선만 진하게. 「관계」 배치가 논리 참조도 배치 힌트로 씀 |
| 기능 | datamodel DB 종류에 sqlite (타입 INTEGER · TEXT · REAL · BLOB · NUMERIC 검사) · 정의서 폴더가 git 무시 대상이면 경고 |
| 수정 | `kedovi docs build --out` 절대 경로가 대상 폴더 안으로 붙던 것. `docs-site.json` 은 기획 repo · 이미 있을 때만 (그 밖은 `--write-config`) |
| 수정 | 핸드오프 작업명 후보 등 한글 경로가 8진수로 깨지던 것 (git quotepath) |
| 명령 | `kedovi plan external <위치>\|off`: GitLab 마일스톤 등 외부 일정이 정본이면 로드맵 경고 대신 그 위치를 안내 |
| 변경 | 커밋 훅: 지난 커밋 때와 같은 경고는 한 줄로 줄임. `kedovi doctor`: 1M 모델이 아닌 별칭(옛 Haiku 등)에 `[1m]` 이 붙어 있으면 알림 (웹 문서 읽기 실패 원인) |
| 적용 | `kedovi upgrade` 뒤 sync. trunk 운영이면 workspace.json `vars.gitlab.branchMode` 를 `"trunk"` 로 (project 팩의 대체 규칙은 지워도 된다) |

## 0.81.0

| 구분 | 내용 |
|---|---|
| 안전 | 팀원 · 하위 에이전트 · 위임 세션: 워크스페이스 루트 repo 의 git 쓰기(commit · reset · checkout · clean · stash 등) · 모든 push 를 막음. cd 뒤 `&&` · `set -e` 없이 이어진 git 쓰기는 `git -C <절대경로>` 로 안내, 스크립트 안도 봄. 리더는 경고만 (훅 git-guard) |
| 안전 | 비밀값 파일(.pgpass · .env · ~/.ssh · *.pem · *.key · 러너 config.toml)의 내용 출력 · 읽기를 막음 (존재 · 줄 · 칸 수 · 키 이름은 됨). 출력에 토큰 · 개인 키 · DB 비밀번호 모양이 보이면 알리고 교체를 묻게 함 (훅 secret-guard) |
| 명령 | `kedovi gitlab wait`(지금 커밋의 파이프라인이 생길 때까지 · 끝까지) · `merge`(확인 → 머지 → 머지 커밋 SHA) · `play` · `retry`(작업 없으면 실패 전부) · `cancel`. `create` 는 열린 MR 을 다시 씀 · `--json` |
| 설정 | `vars.gitlab.agentMerge` (기본 false): 켜면 사용자가 지시한 MR 만 에이전트가 머지 · 취소 (mr 스킬 「배포 연쇄」) |
| 변경 | 역할 에이전트 상한 기본값: 표준 4 · 10, 최고 6 · 20, 절약 2 · 5 |
| 규칙 | team 스킬 「여러 repo 작업」 구성(계약 먼저 → repo 별 동시 구현 → 묶음 리뷰 → 통합 검증) · 보고는 한 번 · 커밋 type 에 ci · build · 일회성 토큰 화면은 캡처 말고 복사 · 비밀값 파일은 형식 확인도 값 칸 빼고 |
| 적용 | `kedovi upgrade` 뒤 sync. 에이전트 머지를 쓰려면 팀장이 workspace.json `vars.gitlab.agentMerge` 를 true 로 |

## 0.80.0

| 구분 | 내용 |
|---|---|
| 규칙 | 프로토타입이 있는 화면은 구현이 구성 · 스타일(카드 머리 · 상태 칩 색 · 막대 · 타일 · 간격)까지 따른다. 다른 곳은 「프로토타입 요소 \| 구현 \| 다른 이유」 표로 보고 · MR 에 (screens 팩 상시 규칙) |
| 명령 | `kedovi screens compare <화면 ID>`: 프로토타입과 구현을 같은 폭(PC 1280 · 폰 390)으로 찍어 나란히 보는 compare.html. 구현 주소는 진입점 `@spec` 줄의 `@route /경로` 또는 `--impl` |
| 검증 | 화면 완료 조건에 프로토타입 나란히 비교. 리뷰 위임 지시서에 비교표가 없으면 ⚠ |
| 진단 | `kedovi doctor`: 원격 기본 브랜치가 통합 브랜치(`vars.branch.develop`)가 아니면 · 남은 main · master 가 뒤처졌으면(고유 커밋 수) 알림과 바꾸는 방법 (바꾸지는 않음) |
| 수정 | MR 의 source 브랜치 지우기 제안이 main · master 를 늘 영구로 보던 것: 설정한 브랜치와 원격 기본 브랜치만 지킴 |
| 기능 | 작업 기록 완료 조건 날짜 예약 `- [>] 2026-11-02 할 일`: 그날 전에는 미완으로 안 셈, 그날은 「오늘 예정」 · 지나면 「지난 예약」 으로 세션 시작 줄 · 진행 중 알림 · 브리핑에 |
| 명령 | `kedovi gitlab pipeline --id N --play <작업> --yes` · `--retry <작업> --yes`: manual 이 될 때까지 기다린 뒤 실행 · 끝날 때까지 상태. `--yes` 없으면 확인 문구만 |
| 변경 | 핸드오프 끝 「로드맵을 볼까요?」 를 선택지 질문(보기 · 안 보기)으로 |
| 적용 | `kedovi upgrade` 뒤 sync. 화면 진입점에 `@route` 를 달면 compare 가 주소를 찾는다 |

## 0.79.1

| 구분 | 내용 |
|---|---|
| 명령 | `kedovi debate watch --once`: 지금까지의 모델별 주장 · 판정 · 회차 정리만 보여 주고 끝 (채팅에서 "토론 어디까지 됐어?") |
| 적용 | `kedovi upgrade` 뒤 sync |

## 0.79.0

| 구분 | 내용 |
|---|---|
| 기능 | 토론 실시간 보기 `kedovi debate watch [id]`: 다른 터미널에서 모델이 끝날 때마다 주장 · 판정 · 근거, 회차 정리(합의 · 갈림과 누가 어느 쪽인지)가 붙음. 끝나면 닫힘 |
| 기능 | 리더가 사회자처럼 회차마다 채팅에 중계 (`debate.js wait <id> --round`). 시작할 때 watch 명령도 알려 줌 |
| 기능 | 텔레그램 진행 알림을 켰으면 회차 끝마다 한 줄 |
| 수정 | 판정 뒤에 괄호를 붙이거나(「보류 (강도는 권장)」) 구분 기호 없이 근거를 쓰면 그 판정을 놓치던 것 |
| 적용 | `kedovi upgrade` 뒤 sync |

## 0.78.1

| 구분 | 내용 |
|---|---|
| 수정 | Codex 세션에서 토론: 샌드박스 안이면 시작 전에 멈추고 시작 명령만 샌드박스 밖 실행 승인을 받게 안내 (전에는 시작 뒤 모델이 모두 네트워크에 막혀 빠짐) |
| 수정 | `debate.js --help` 가 도움말을 보여 주고도 실패로 끝나던 것 |
| 적용 | `kedovi upgrade` 뒤 sync |

## 0.78.0

| 구분 | 내용 |
|---|---|
| 기능 | 토론 모드 (`debate` 스킬): 여러 모델(다른 회사 포함 2~4개)이 따로 보고, 이름을 가린 주장 목록에 서로 동의 · 반대한 뒤 갈린 것만 다시 봄. 결과 = 합의 · 갈림(양쪽 근거) · 기각 · 한 모델만 · 빠진 모델. 코드 · 설계 · 요구 · 문서 어떤 작업이든 |
| 기능 | 패널은 이 PC 에서 쓸 수 있는 모델(설치된 CLI · `kedovi ai` 설정 · 로그인 요금제) 중 작업에 맞게 에이전트가 고름: `kedovi debate models --task code\|design\|docs` |
| 기능 | 결과가 미덥다는 말("마음에 안 들어" · "맞아?" · "다시 봐")이면 토론을 사용량과 함께 제안 (훅 `settings-hint`, 같은 세션 30분에 한 번). "토론해줘" 면 바로 |
| 모델 | Codex 세션의 리뷰도 다른 회사 모델: Claude 위임 (최고 · 표준 Opus, 절약 Sonnet). claude 가 없는 PC 는 GPT-6.1 Sol |
| 명령 | `kedovi debate list` · `status [id]` · `models` |
| 적용 | `kedovi upgrade` 뒤 sync. Codex 는 훅이 바뀌어 `/hooks` 에서 다시 신뢰 |

## 0.77.2

| 구분 | 내용 |
|---|---|
| 수정 | `kedovi team whoami --refresh` 가 계정 입력 창을 띄우다 `TypeError (reading 'log')` 로 죽던 것 |
| 수정 | 화면 없는 실행(에이전트)에서 저장소 계정을 못 읽으면 이유(원격 없음 · gh · glab 로그인 · ssh 키 · git credential)를 한 줄 알림 |

## 0.77.1

| 구분 | 내용 |
|---|---|
| 수정 | 임시 폴더(시스템 임시 폴더 · `/private/tmp` · `/var/folders` · `~/.claude/jobs`)의 워크스페이스를 이 PC 목록에 넣지 않음. 이미 있으면 `kedovi list` · `upgrade --all` 때 정리 |
| 수정 | 공개판 CI 의 GitHub action 을 Node 24 판으로 (Node 20 지원 종료 경고), setup-node 자동 캐시 끔 |

## 0.77.0

| 구분 | 내용 |
|---|---|
| 기능 | 팀장 · 팀원 · 담당 repo: `workspace.json` `team.leads` `[{ username, nickname }]` (모든 repo · 설정) · `team.members[].repos` (담당 repo 만, 한 repo 에 여러 명). 담당 없는 repo 는 누구나. 옛 `team.admins` 는 팀장으로 읽음 |
| 기능 | 담당 아닌 repo 수정 막기: Claude 편집 · Codex `apply_patch` · 셸 쓰기 명령(훅 `repo-guard`), repo 커밋(pre-commit). 읽기 · `git pull` 은 된다. 막을 때 담당자 · 팀장 이름으로 안내 |
| 기능 | 이 PC 사용자를 저장소 계정으로 확인 (ssh · gh · glab · git credential, 못 읽으면 한 번 묻기). `kedovi team whoami [--refresh]` |
| 기능 | 명령 `kedovi team lead add\|remove` · `leads` · `add <username> --nick 이름 --repos a,b` · `repos` · `nick` |
| 규칙 | 사람을 nickname 으로 부름 (개인 지침 「팀과 담당」). 관리자 → 팀장으로 용어 통일 |
| 기능 | 설정 안내: "왜 이래 · 이런 거 안 되나 · 매번 …" 같은 불만이 킷 설정으로 풀리면 설정 · 범위(이 PC · 팀) · 명령을 알리고 바꿀지 물음 (훅 `settings-hint`, 설정 지도 `packs/core/settings-map.json`) |
| 문서 | README 「플러그인 · MCP · 도구」 (필수 · 권장 · 선택), `kedovi doctor` 가 권장 플러그인 · MCP 점검 |
| 적용 | Codex 는 훅이 바뀌어 `/hooks` 에서 다시 신뢰해야 한다. 팀장은 `kedovi team lead add <계정> --nick 이름` 뒤 팀원 담당을 `kedovi team add <계정> --nick 이름 --repos …` 로 |

## 0.76.1

| 구분 | 내용 |
|---|---|
| 모델 | Claude `haiku` = Haiku 5.5 (2026-10-07 출시, API $0.10·$0.50, effort 지원). 설명 · 가격 · 벤치마크 갱신 |
| 모델 | 표준 · 절약의 Claude 테스트 담당: GPT-6 Luna(Codex 위임) → Haiku 5.5 xhigh (LiveBench 같은 점수, 더 쌈, 위임 없음). 게이트웨이에서 haiku 가 4.5 면 GPT-6 Luna max |
| 모델 | Codex 선택지에 GPT-6.1 Terra (글쓰기 · 화면 이해 · 컴퓨터 사용, 추천에는 안 씀). GPT-6 Sol 은 Codex 목록에서 빠졌다고 표시 |
| 수정 | `npm run models:livebench`: LiveBench 데이터가 `/v1/` 로 옮겨 404 나던 것 |
| 적용 | 별칭을 쓰므로 `kedovi upgrade` 뒤 sync 만 하면 새 추천이 들어간다 (직접 고른 모델은 그대로) |

## 0.76.0

| 구분 | 내용 |
|---|---|
| 규칙 | 규모 판단은 수치로: 「과하다 · 이 규모엔 필요 없다 · 충분하다」 는 기록된 수치(사용자 · 동시 접속 · 하루 데이터 건수 · 증가량 · 보존 기간)로만. 수치가 없으면 묻고 남김. 서버 · 코드 · 요구 · 기능 · 화면 모두 |
| 규칙 | 실제 수치가 기록과 다르면 바로 알리고, 그 수치를 전제로 한 결정을 다시 볼지 물음. 「지금 필요 없는 일반화」 도 요구 · 기록된 규모로 판단 (core · clean-code) |
| 기능 | 기획 repo 규모 문서 `00-overview/scale.md` (지금 · 1년 · 3년 · 근거, 목표, 실측과 차이). 결정 기록 양식에 「전제한 규모」 칸 |
| 기능 | `idea` 스킬이 규모를 물음 (8가지, 기획서가 있어 건너뛰어도 규모는 물음). `architecture` 스킬은 부하 수치를 규모 문서에서 가져옴 |
| 기능 | `kedovi docs build` · `check` 문서 점검: 결정 · 구성 문서는 있는데 규모 문서가 없거나 「지금」 칸이 비었으면 경고 (기획 repo 만) |
| 수정 | 머리말이 인용구(`> 상태: 동결`)인 문서도 동결로 봄 (문서 점검 · 추적에서 뺌) |
| 적용 | 이미 있는 기획 repo 는 `packs/core/assets/scale/template.md` 를 `00-overview/scale.md` 로 복사하고, `docs-site.json` 개요 묶음에 `00-overview/scale.md` 를 `idea.md` 다음에 넣는다 |

## 0.75.1

| 구분 | 내용 |
|---|---|
| 기능 | Codex 도 응답 언어 한 줄을 요청마다 · 긴 작업 중(도구 15번 · 4분마다) 넣음. Codex 는 훅이 바뀌어 `/hooks` 에서 다시 신뢰해야 돈다 |
| 기능 | 코드 repo 에서 `git commit` 하기 전에 기획 ID(`@spec`)가 없는 새 진입 파일을 에이전트에게 알림 (Claude Code, 막지 않음, 끄기 `vars.docs.traceOnCommit: off`) |
| 수정 | 설정 수정이 잠긴 팀의 팀원 PC 에서 sync 가 repo 지침을 `workspace.json` 에 적어 커밋할 수 없던 것: 알리기만 하고 관리자가 sync 할 때 기록 |
| 규칙 | repo 지침 우선이면 repo 안의 스킬은 SKILL.md 를 직접 읽고 따름 (워크스페이스에서는 스킬 목록에 오지 않음) |

## 0.75.0

| 구분 | 내용 |
|---|---|
| 기능 | repo 자체 지침: 받은 repo 안의 CLAUDE.md · AGENTS.md · 룰 · 스킬을 sync 가 찾아 `repos[].guides` 에 기록, AGENTS.md 「repo 자체 지침」 표 |
| 기능 | 따르는 방식 `kedovi repo guides <이름> follow\|kit\|ignore` (follow = repo 지침 우선, 기본 · kit = 킷 규칙 우선 · ignore = 무시, Claude 가 그 CLAUDE.md · 룰을 불러오지 않게 막음). 지침이 바뀌면 sync 가 알림 |
| 규칙 | 제대로가 기본: 권장안은 요구사항 전체 + 사이드이펙트까지 처리하는 안 (작업량이 적다는 것은 권장 이유가 아님). 간단한 안은 빠지는 것과 함께 보기로, 착수 전 확인에 「방식」 칸 |
| 규칙 | 시간 예산을 넘으면 남은 일 · 예상 시간을 보이고 묻기 (계속이 권장). MVP 는 기능 수만 줄이고 완성도는 줄이지 않음 |
| 기능 | 남은 파일 정리: `kedovi tidy` (읽기만: 이번 작업 새 파일 · 안 쓰는 이미지 · 문서 · 백업 이름) + `tidy` 스킬 (표 → 승인 → 지움 → 검증). 방향이 바뀌면 정리할지 묻는 규칙, 핸드오프 · 단계 완료 보고에 정리 후보 개수 |
| 기능 | `kedovi upgrade --all [--scan <폴더>]`: 이 PC 의 워크스페이스를 한꺼번에 새 버전으로 (관리자 아님 · 받지 않은 커밋 · 커밋 안 한 변경이면 건너뜀). `npm i -g` 뒤 첫 명령이 옛 버전 워크스페이스 수를 알림 |
| 수정 | 한국어로 정해도 긴 작업 중 진행 알림이 영어로 바뀌던 것: 요청 시작 때만 넣던 언어 한 줄을 작업 중에도 도구 15번 · 4분마다 다시 넣음 (Claude Code) |
| 화면 | `kedovi start` 가 워크스페이스가 옛 버전이면 「킷 새 버전을 지금 올릴까요」 (올릴 수 없으면 알리기만) |
| 적용 | upgrade 뒤 첫 sync 가 받은 repo 의 지침을 `workspace.json` 에 적는다. 그 `workspace.json` 도 commit · push |

## 0.74.0

| 구분 | 내용 |
|---|---|
| 기능 | 신규 구축의 첫 단계 「아이디어 · 전체 그림」: 무엇을 왜 만드는지 대화 → 기능 지도 → MVP 범위 (`idea` 스킬, `✔ 건너뜀` 으로 건너뜀) |
| 화면 | `kedovi init` 신규 구축에서 개발 방식 선택: MVP · 스프린트(권장) · 워터폴 · 전체 |
| 기능 | 기획 repo 뼈대를 읽는 순서로: 개요 → 시스템 구성(서버 아키텍처 양식) → 기능(요구 목록 · 영역별 기능 문서 · 수용 기준 · 업무 규칙) → 화면(목록 · 정책 · 스크린샷, 정본은 프로토타입) → 데이터 · API → 결정 · 미결. ID 규칙 한 표 |
| 규칙 | 사실마다 정본 하나 (다른 문서는 ID 링크), 결정 · 이력은 본문에 쌓지 않음 |
| 규칙 | 코드 · 화면이 문서와 다르면 판정 후 `vars.docs.syncMode` 대로 (approve = 승인 뒤 정본 고침, 기본 · ask = 미결 목록 · 확인 요청만). 기획자가 기획 repo 를 따로 관리하는 팀은 upgrade 뒤 `workspace.json` 의 `vars.docs.syncMode` 를 `ask` 로 |
| 기능 | `@spec` 주석 추적: `kedovi docs trace` 가 테스트에 없는 수용 기준을 알림, `--md` 추적표, `--new` 새 진입 파일 중 ID 없는 것. 머리말을 비우면 `FN,SCR,API` + 수용 기준 `AC` (`vars.docs.acceptanceIds`) |
| 적용 | 기존 기획 repo 는 그대로 (새 뼈대는 `kedovi init-docs` 로 만드는 repo 부터). 옛 신규 로드맵에는 아이디어 단계를 끼우지 않음 |

## 0.73.0

| 구분 | 내용 |
|---|---|
| 기능 | 언어 감지(`repos[].languages`): Java · Kotlin · Python · C · C++ · Swift · Dart · TypeScript · JavaScript · Go · C# |
| 기능 | 클린 코드 규칙: 언어 공통(`clean-code`) + 언어별(`lang-*`). 이름 · 함수 · 클래스 · 주석 · 읽히는 코드 |
| 기능 | 레이어 책임: 컨트롤러 · 서비스 · 설정 · 컴포넌트에 private 상수 · 함수를 늘어놓지 않고 공통 로직을 정해진 위치 · 이름으로 |
| 기능 | 새 스택 팩: FastAPI · Django · NestJS · Next.js · Android · Flutter. Spring · React 에 레이어 책임 규칙 |
| 명령 | `kedovi rules off <ID> --repo <이름>` (repo 별 끄기 · `rules.offIn`), project 규칙 머리말 `repos:` (그 repo 만 바꾸기) |
| 문서 | 「클린 코드 규칙」 쪽: 붙는 규칙 · repo 별로 바꾸기 · 검사 도구 · 근거 |
| 적용 | `kedovi upgrade` 가 repo 언어를 감지해 채운다 |

## 0.72.0

| 구분 | 내용 |
|---|---|
| 기능 | 응답 언어 (한국어 · English): 진행 알림 · 중간 설명까지 고른 언어로. Claude `language` 설정 · 개인 지침 맨 앞 · 요청마다 한 줄 |
| 기능 | 대화 스타일: 학습(단계마다 왜 · 어떻게) · 일반(지금 수준) · 전문가(현업 용어 · 결과 · 근거 표와 그림). Claude 는 출력 스타일로도 |
| 기능 | 그림: claude-mermaid 가 있으면 브라우저로 띄우고, 없으면 텍스트 그림 |
| 명령 | `kedovi prefs` · `language ko\|en` · `style learn\|normal\|expert` · `--team` · `mermaid install` · `setup` |
| 화면 | `kedovi install` 이 이 PC 의 응답 언어 · 대화 스타일과 claude-mermaid 설치를 물음 |

## 0.71.1

| 구분 | 내용 |
|---|---|
| 개선 | `kedovi --help` 를 자주 쓰는 명령 · 분류 8개로 줄임. 터미널에서는 분류를 골라 그 명령들을 봄 |
| 명령 | `kedovi help <번호\|명령>` · `kedovi help --all`. 명령 설명은 화면 폭에 맞춰 줄바꿈 |

## 0.71.0

| 구분 | 내용 |
|---|---|
| 수정 | 게이트웨이 1M 모델 이름에 `[1m]` 을 붙임 (Claude Code 가 200k 로 보고 일찍 압축하던 문제) |
| 개선 | 게이트웨이마다 다른 Claude 모델 이름 모양을 같은 모델로 알아봄 |
| 진단 | `kedovi doctor` 가 `ANTHROPIC_DEFAULT_*_MODEL` 에 `[1m]` 이 빠진 것을 알림 |
| 기능 | GitHub · GitLab 이슈 스킬 (`github-issue` · `gitlab-issue`): 찾기 · 읽기 · 등록 · 조치 보고 댓글 |
| 보안 | 이슈 · 댓글을 올리기 전에 비밀값 · 개인 경로 · 이메일 · 사설 IP · 금지 낱말(`vars.issue.forbid`) 검사, 공개 repo 경고 |

## 0.70.1

| 구분 | 내용 |
|---|---|
| 문서 | 공개판 GitHub 주소 · 문서 사이트를 evrenjo 로 |

## 0.70.0

| 구분 | 내용 |
|---|---|
| 보안 | 워크스페이스 커밋 훅이 비밀값 모양(키 · 토큰 · 개인키)을 찾으면 커밋을 막음 (값은 찍지 않고 파일:줄만, 예외는 gitleaks:allow) |
| 보안 | `kedovi init` 이 워크스페이스 repo 가 공개면 한 번 더 묻고, `kedovi doctor` 가 공개면 알림 (작업 기록 · workspace.json 이 보이므로 비공개 권장) |
| 규칙 | 핸드오프 스킬: 명령 결과 · 로그를 옮길 때 토큰 · 비밀번호는 *** 로 가림 |

## 0.69.6

| 구분 | 내용 |
|---|---|
| 수정 | 여러 개 고르기 화면(규칙 켜고 끄기 등)에서 커서 줄을 › · 굵은 청록으로 표시 |
| 문서 | 공개판 README · npm 소개에 개발 중 · 사용 책임 안내 |

## 0.69.5

| 구분 | 내용 |
|---|---|
| 수정 | `npm test` 의 금지 낱말 검사가 목록을 못 읽던 것 · 한글 낱말을 못 잡던 것 |
| 개선 | 금지 낱말을 repo 안 `banned.local.txt`(git 제외)에도 적을 수 있음, 공개판 내보내기가 비밀값 모양도 검사 |
| 개선 | 배포: CI 에서 test 단계를 빼고 배포 전에 이 PC 에서 한 번 (배포 시간 단축) |

## 0.69.4

| 구분 | 내용 |
|---|---|
| 보안 | workspace.json 의 repo · 그룹 이름 `..` · `-` 로 시작을 막음 (repos/ 밖 clone · 지우기 방지) |
| 보안 | git 주소 `ext::` · `-` 로 시작을 막음, git grep 패턴 주입 막음 |
| 보안 | 비밀값 범위 이름 검사 (키체인 명령 주입 · 폴더 밖 쓰기 방지) |
| 보안 | 문서 사이트: 위험한 SVG(우회 표기 포함)를 넣지 않음, `kedovi docs serve` 가 다른 Host · NUL 경로를 거부 |
| 보안 | GitHub Pages 견본 · CI: 액션을 커밋 SHA 로 고정, 자격 증명 남기지 않음, 설치 스크립트 끔 (`kedovi docs pages on` 을 다시 하면 새 견본) |
| 보안 | 문서 사이트 라이브러리 받기에 sha512 대조 |

## 0.69.3

| 구분 | 내용 |
|---|---|
| 문서 | 이름을 「AI 협업 워크스페이스 킷」으로 (README 제목 · 패키지 설명) |

## 0.69.2

| 구분 | 내용 |
|---|---|
| 개선 | kedovi 스킬: "워크스페이스 문서 사이트 만들어줘" 로 `kedovi docs build .` (여러 repo 산출물을 한 사이트로) |
| 문서 | README 구조 그림을 실제 폴더대로 (workspace.json · packs · docs-site · repos 의 clone · 링크 · 새 repo), 문서 사이트를 만드는 말 표 |

## 0.69.1

| 구분 | 내용 |
|---|---|
| 수정 | init 에서 고른 AI 연결 방식(게이트웨이)이 프로필 단계에서 지워지던 것 |
| 개선 | `kedovi ai gateway --url` 만 주면 이 PC 설정에서 같은 주소의 키 환경변수를 찾아 씀 |
| 개선 | 연결 방식을 안 정했는데 이 PC 가 게이트웨이로 이어져 있으면 `ai show` · `doctor` 가 알림 |
| 개선 | init 이어 만들기: 가져온 repo 를 「가져옴 n개」 로 나눠 보이고 「확정 (가져온 그대로)」 기본, 목록 사이 중복 막기 |
| 개선 | init: clone 하지 못한 repo 를 생성 직후 보이고 인증을 물을 수 있는 git clone 으로 다시 받기, 끝 화면에 repo 상태 표 |
| 개선 | 권한 확인을 끄는 실행 인자를 고르면 한 번 더 확인 |

## 0.69.0

| 구분 | 내용 |
|---|---|
| 위임 진행 보기 | 새 명령 `kedovi delegate watch · status · list`: Claude Code ↔ Codex 에 맡긴 리뷰 · 작업이 읽은 파일 · 실행한 명령 · 중간에 한 말을 줄마다. 기다리는 동안에도 진행 현황 표시 |
| 팀 모드 | 팀원 창에 승인 질문이 떠 멈추면 리더(다음 요청 · 턴 끝)와 텔레그램에 알림. 시작 줄에 「팀원 창에서 승인해야 시작」 안내 |
| 권한 | 읽기 · 조회 명령(git log · diff · grep · `kedovi docs show` 등)을 프로젝트 설정에 미리 허용 (팀원이 승인 대기로 멈추지 않게) |
| 문서 사이트 | 사이드바 머리 줄(🏠 홈 + 모두 접기 ↔ 펴기 토글)을 문서 · ERD 공통으로 |
| 문서 사이트 | 짧은 쪽으로 옮기거나 본문이 줄면 아래가 비고 사이드바가 끊기던 문제 · 검색칸에 칠 때 화면이 올라가던 문제 고침 |
| ERD | 두 손가락 확대 · 표 위에서 끌기 (iPad), 좁은 화면 조작 막대 「보기 ▾」, 머리 줄 배치, 미니맵 보이는 곳 표시 |

## 0.68.0

| 구분 | 내용 |
|---|---|
| 문서 사이트 | 앱으로 다시 만듦 (Preact): 메뉴 · 링크 · 검색 결과로 옮겨도 새로고침 없음, 뒤로 가기는 읽던 자리로. 주소는 그대로 |
| 문서 사이트 | 검색이 본문까지 찾는다 (맞은 곳 앞뒤 글자 표시) |
| 문서 사이트 | md 해석을 GitHub · GitLab 과 같은 규칙으로 (markdown-it). 한국어 조사가 붙은 굵게 · 목록 안 코드 · 이스케이프 · 표 칸 접기 고침 |
| 펜 필기 | 필압 · 속도에 따라 굵기가 바뀌는 선, 켠 채 다른 쪽으로 옮겨도 켜져 있음 |
| ERD · 화면설계서 | 뷰어를 같은 앱 틀로 다시 만듦. 화면설계서 ☰(미리보기 목록 접기) 동작 |
| 문서 사이트 | 다시 만들면 옛 메뉴 파일을 쓰지 않음(파일 버전). 옮긴 문서의 옛 주소는 새 주소로 넘김 |
| 문서 사이트 | 메뉴 접기 화살표를 크게 · 새 명령 `kedovi docs serve` (이 PC 에서 웹 주소로 보기) |
| 기획 repo | 다른 워크스페이스에서 링크로 빌린 repo 는 커밋 훅을 덮지 않음 (빌려 쓰는 쪽 sync 로 원래 쪽 커밋이 막히던 문제) |
| 화면 | init 체크박스 · 질문 번호 · 위임 검사 줄 · 개인 봇 안내 문구 다듬음 |

## 0.67.0

| 구분 | 내용 |
|---|---|
| 보안: 문서 사이트 | 파일 이름이 `javascript:` 처럼 보여도 상대 주소로 링크. 「원본」 버튼은 http(s) 만. 스크립트가 든 SVG 는 넣지 않고 알림 |
| 문서 사이트 | 줄 앞의 `<!-- … -->` 주석은 보이지 않음 (GitHub 와 같게) |
| 라이선스 | MIT `LICENSE` · 외부 라이브러리 고지 `THIRD_PARTY_NOTICES.md` |
| 킷 개발 | 공개판 내보내기 `npm run export:public`, 금지 낱말 목록은 repo 밖(`KEDOVI_BANNED` · `~/.config/kedovi/banned.txt`) |

## 0.66.0

| 구분 | 내용 |
|---|---|
| 보안: 게이트웨이 키 | 팀 설정(workspace.json)에서 온 게이트웨이는 https(또는 이 PC 안 주소)만, 그리고 이 PC 에서 처음 한 번 승인한 뒤에만 키를 보냄 |
| 보안: GitLab 토큰 | `gitlab.apiBase` 가 `gitlab.host` 와 같은 호스트의 https 일 때만 토큰을 보냄 (MR · 파이프라인 · secret test · doctor) |
| 보안: npm 토큰 확인 | `kedovi secret test` 가 워크스페이스의 `.npmrc` 가 아닌 내 PC 레지스트리, https 로만 확인 |
| 보안: Windows secret exec | .cmd 명령에 넘기는 인자를 따옴표로 묶고 `"` `%` `!` 가 든 인자는 거절 (명령 주입 막기) |
| 보안: 문서 사이트 검색 | 검색 결과 링크의 따옴표를 바꿔 넣음 (파일 이름으로 스크립트가 끼어들지 않게) |
| 보안: 상태 폴더 | 임시 상태 폴더를 사용자마다 따로 두고 권한 700 |
| 패키지 | npm 패키지에서 테스트 파일 · 파이썬 캐시 제외 |

## 0.65.6

| 구분 | 내용 |
|---|---|
| 필기 손가락 | 펜이 닿은 뒤 한 손가락 = 화면 이동. 필기를 켠 동안 확대를 막아 두 손가락이 확대와 겹치지 않음 |

## 0.65.5

| 구분 | 내용 |
|---|---|
| 필기 손가락 스크롤 | 펜이 닿은 뒤 손가락은 브라우저 기본 스크롤 · 확대 (두 손가락 이동이 위아래로 튀던 것). 펜을 대고 있는 동안은 막음 |

## 0.65.4

| 구분 | 내용 |
|---|---|
| 필기 두 손가락 이동 | 펜을 쥔 손바닥이 닿았다 떨어져도 화면이 떨지 않고 손가락만큼 움직임 |
| 필기 지우개 | 누른 채 움직이면 지나간 길의 획을 모두 지움 (아이패드에서 획을 찍고 끌면 멈추던 것 · 빠르게 움직이면 건너뛰던 것) |
| 필기 도구 막대 | 펜 · 형광펜에서 막대가 두 줄로 꺾여 X 단추가 아래로 떨어지던 것 |

## 0.65.3

| 구분 | 내용 |
|---|---|
| 필기 Esc | 필기 중 Esc 를 어디에 초점이 있든 받아 필기를 끝냄 (다른 스크립트가 막아도). 펜 단추에 「끝내기: Esc」 표시 |

## 0.65.2

| 구분 | 내용 |
|---|---|
| 펜 감지 | Apple Pencil · S Pen 이 닿으면 펜 = 필기, 한 손가락 = 무시, 두 손가락 = 화면 이동 |
| 펜 없을 때 | 한 손가락 = 필기, 두 손가락 = 화면 이동 |
| 필기 중 스크롤 | 두 손가락 · 휠 · 트랙패드는 그 자리의 요소(넓은 표 · 코드 · 그림)부터 움직이고, 없으면 쪽 전체 |
| 자 | 필기 도구 막대의 자: 흔들려도 곧은 선 (가로 · 세로 · 45° 에 붙음, 마우스는 Shift 도) |

## 0.65.1

| 구분 | 내용 |
|---|---|
| 펜 필기 (iPad) | 애플펜슬을 대면 화면이 움직이며 획이 취소되던 문제 수정. 펜을 쓴 뒤 손가락은 기본 스크롤로 화면 이동 |
| 필기 중 | 본문 글자 선택 · 길게 누름 메뉴를 막음 |

## 0.65.0

| 구분 | 내용 |
|---|---|
| 전역 kedovi 명령 | nvm 등으로 기본 Node 를 바꿔도 `kedovi` 이 그대로 실행. `~/.local/bin/kedovi` (Windows `%LOCALAPPDATA%\kedovi\bin\kedovi.cmd`) 를 두고 PATH 에 한 번 넣는다. 끄기 `KEDOVI_NO_GLOBAL_SHIM=1` |
| 문서 사이트 펜 필기 | 펜 · 형광펜 · 지우개, 색 5 · 크기 4단계, 되돌리기, 쪽마다 이 기기에 저장, PNG 받기, 인쇄 포함. 끄기 `docs-site.json` `"ink": false` |
| 머리 줄 아이콘 | 펜 필기 · 인쇄 · 테마를 같은 크기 선 아이콘으로 |
| 메뉴 접기 | 모든 묶음을 접고 펴고, 「모두 펴기 · 접기」 가 전체에 듣는다 |
| 표 · 인쇄 | 표 칸의 긴 코드는 칸 안에서 줄바꿈, 인쇄 때 표를 쪽 너비에 맞춤 |
| 전체 인쇄 | `"printAll": { "autoPrint": false }` 면 인쇄 창 없이 안내만 |
| 로고 | 사이트 이름 첫 낱말이 2~3자 영문 약어면 그대로 대문자 (「XD 분석」 → XD) |
| 이 repo 덧붙임 | 기획 repo 의 `docs-site.extra.css` · `.js` 를 사이트에 붙이고, check · pre-commit 도 붙인 결과로 비교 |
| 근거 분리 | `kedovi docs refs-quote <파일…>`: 본문 괄호 속 파일:줄을 아래 「> 근거:」 인용구로 |

## 0.64.0

| 구분 | 내용 |
|---|---|
| 문서 제목 | 제목 · 헤더는 명사 · 명사구로 (~다 · ~요 · ~까 · ~나 · ~가 · ~기 · ? 금지). 문서 점검 「문장형 제목」 경고 |
| 코드 · 줄 번호 | 사람이 읽는 문서는 표 · mermaid + 짧은 설명으로. 「긴 코드 블록」(`vars.docs.codeMax` 15줄) · 「파일:줄 참조」 경고 |
| 근거 · 출처 | 부가 설명 · 근거 · 출처는 인용구(`> 근거: …`)로. 「본문에 쓴 근거 · 출처」 경고, 인용구 안 파일:줄은 허용 |
| 인용구 모양 | 흐린 회색 막대 · 흐린 작은 글씨, 「출처: · 근거: · 참고:」 줄은 더 작게 |
| 기본 메뉴 | 루트 묶음 이름 「시작하기」 → 「시작」 |
| 분석·설계 | 현행 분석 근거 · 요구사항 출처 위치를 인용구로 |
| 킷 문서 | 제목 20곳 명사형으로, 부가 근거를 인용구로 |

## 0.63.0

| 구분 | 내용 |
|---|---|
| 이슈형 진행 방식 | 운영·고도화용 `kedovi approach issue`: 단계 대신 이슈 보드 (접수 · 분석 · 수정 · 검증 · 운영 반영 · 보류, `상태:` 줄로 변경) |
| 멈춘 이슈 | 갱신 뒤 14일 지나면 ⚠ (`멈춤 기준: N일`), 핸드오프 때 이슈 줄 갱신을 물음 |
| 주간 보고 | `kedovi plan --report [시작 [끝]]`: 운영 반영 · 진행 중 · 새 접수 · 보류 · 멈춘 이슈 |
| init 진행 방식 | 운영·고도화를 고르면 진행 방식(이슈형 · 스프린트 · 전체)을 물음 |
| init 이어 만들기 | 분석·설계 워크스페이스를 고르면 기획 · 이슈 repo 를 채움 |
| `kedovi type` | 유형 바꾸기: 현행 → 개발 repo 전환, 팩 교체, 새 로드맵 (지난 로드맵은 아래 절에 보관) |
| 고도화 단계 | 전체 = 요구사항 → 설계 → 구현 → 테스트 → 오픈. 옛 기본 단계(접수 → … → 배포)는 그대로 둠 |
| 기존 운영·고도화 | upgrade 때 `kedovi approach issue` 안내 한 줄 |

## 0.62.3

| 구분 | 내용 |
|---|---|
| 문서 사이트 인쇄 | 테마 버튼 옆 ⎙: 이 문서 인쇄 · 전체 문서 인쇄 (메뉴 순서대로 모든 문서를 이어 한 번에, PDF 저장 가능) |
| 전체 인쇄 | 웹 주소(Pages)로 열었을 때만. `file://` 는 안내만 |
| 인쇄 공통 | 접힌 곳을 펴고 그림을 그린 뒤 인쇄 (Ctrl+P 도) |

## 0.62.2

| 구분 | 내용 |
|---|---|
| repo 입력 | init 의 repo 질문 · `kedovi repo add` 화면에서 방식부터 고름: clone · 기존 로컬 폴더 · 새로 만들기 · 없음 |
| 로컬 repo | 원격 없이 로컬에서만 커밋하는 repo 는 기존 로컬 폴더로 (`repos/<이름>` 링크, `~` · 공백 경로 가능) |
| init 기획 · 이슈 | 새로 만들기 (git init) 가능 |

## 0.62.1

| 구분 | 내용 |
|---|---|
| repo clone | `init` · `install` · `repo add` 가 repo 마다 진행 한 줄 (`(3/15)` 순번 · 받는 % · 받은 양 · 속도 · 걸린 시간), 끝나는 대로 결과 줄 |
| clone 멈춤 | 30초 넘게 연결 중이면 확인 안내, 60초 동안 1KB/s 아래면 끊고 ✖ |
| init 메인 모델 | 프로필 다음에 「메인(리드) 모델」을 따로 고름 (예: 표준 + 메인 Opus). `workspace.json` `agents.main` |

## 0.62.0

| 구분 | 내용 |
|---|---|
| 문서 사이트 메뉴 | 쪽마다 넣지 않고 `assets/nav.js` 한 파일 (문서 1,000개 견본 87.5MB → 2.6MB) |
| 메뉴 접기 · 트리 | `docs-site.json` 묶음에 `collapsed` · `tree`. 지금 문서가 든 묶음 · 폴더만 펴고 접힘 상태 기억, 「모두 펴기 · 모두 접기」 |
| docs-site.json | `files` 의 `폴더/**` 가 그 폴더 아래 전부와 맞음 |
| INDEX.md | README 처럼 폴더 쪽. 대소문자만 다른 출력 경로는 ✖ 로 알리고 쓰지 않음 |
| 문서 점검 | 사이트에 넣는 문서만 검사 (`include` · `exclude` 밖은 경고 안 함) |
| 명령 | 모든 하위 명령 `--help` · `-h` 는 사용법만 (`upgrade --help` 가 실행되던 것 고침) · `upgrade` · `reset` · `install` 은 모르는 옵션이면 실행 안 함 |
| repo add | 이름만 주면 기획 · 이슈 repo 도 새로 만듦 (레거시 제외) |

## 0.61.0

| 구분 | 내용 |
|---|---|
| repo 그룹 폴더 | `repos[].group` 이 있으면 `repos/<그룹>/<이름>` 에 받음 (한 단계, 이름은 그룹이 달라도 하나만). 없으면 그대로 |
| 명령 | `kedovi repo add … --group <그룹>` (이미 그룹을 쓰면 화면에서 고름) · `kedovi repo move <이름> --group <그룹>` · `--no-group` |
| AGENTS.md | 그룹이 있으면 repo 표에 그룹 칸 · 그룹 순서로 묶음 |
| 점검 | doctor 가 「그룹 폴더와 실제 위치가 다름」 을 알림 · 문서 사이트(루트) · check-refs 가 그룹 repo 를 앎 |

## 0.60.1

| 구분 | 내용 |
|---|---|
| docs-site/ 옮기기 | CI 파일의 `cp` · `artifacts` · 주석의 `html/` 경로까지 바꾸고 고친 줄 수를 알림. 못 고친 줄은 「⚠ N행에 html/ 경로가 남음」 |
| 칸 안 경위 경고 | 「개정」 · 「다시 엶」 은 같은 칸에 날짜가 있을 때만 셈 (「개정 후보」 같은 용어는 경고 안 함) |
| 위임 리뷰어 | 읽기 전용 Claude 리뷰어가 읽기용 셸(`git diff` · `git show` · `git log` · `grep` 등)을 돌림 |
| 위임 사용량 한도 | 429 로 실패하면 결과에 「상대 도구로 다시:」 명령 한 줄 (지시서는 작업 폴더 `task.md`) |

## 0.60.0

| 구분 | 내용 |
|---|---|
| 문서 기준 | 규칙 `core--45-docs-writing`: 표 칸은 한두 문장 · 결정 기록 표는 ID · 결정 한 줄 · 정본 · 상태 · 흐름은 mermaid · 개요 문서 순서 · 미결은 목록 하나 |
| 문서 점검 경고 | 긴 표 칸(`vars.docs.cellMax` 400) · 문단형 표(`cellAvg` 80) · 칸 안 경위 · 그림 없는 큰 문서(`figureKB` 20) · 메뉴 「기타」 문서 · ASCII 그림 전체 요약 |
| 문서 사이트 표 | 긴 칸은 첫 문장 + 「더 보기」(`vars.docs.cellFold` 200) · 결정 기록 표는 한 줄 목록 + 펼침 카드 · 넓은 표는 좁은 화면에서 카드 |
| docs-site.json | `split` 에 `[glob]`(그 파일만 쪽 나누기) · `labels`(메뉴 이름) · `groups.files` 는 나열 순서대로 |
| 기획 repo 견본 | 결정 표에 정본 칸 · 결정 끝 「결정 경위」 · 개요 순서(범위 → 구성 → 흐름 → 결정 → 미결) · 미결 목록 `00-overview/open-questions.md` (새 기획 repo 부터) |
| 킷 가이드 | 프로젝트 문서 사이트와 같은 생성기로 `docs-site/` (메뉴 5묶음). README 는 소개 · 설치만, 나머지는 주제별 문서로 |

## 0.59.0

| 구분 | 내용 |
|---|---|
| 출력 폴더 | 문서 사이트를 `html/` 대신 `docs-site/` 에 만든다. 옛 `html/` 은 처음 `kedovi docs build` 때 옮긴다 (git mv · 킷이 만든 CI 경로 · .gitignore 도) |
| Pages 선택 | `kedovi docs pages on \| off [repo]` 로 repo 마다 켜고 끈다 (인자 없이 = 상태). on = 원격에 맞는 CI 파일만 두고 `docs-site/` 커밋, off = `.gitignore` 에 `/docs-site/` |
| init | 기획 repo 를 넣으면 「기획 문서 사이트를 Pages 로 올릴까요?」 를 묻는다 (기본 아니오) |
| 모바일 서랍 | 메뉴를 연 동안 본문 스크롤을 잠그고 머리 띠를 맨 위에 고정한다 |

## 0.58.2

| 구분 | 내용 |
|---|---|
| 모바일 메뉴 | 문서 사이트 · 현황판 · 킷 가이드가 좁은 화면(760px 이하)에서 메뉴를 ☰ 서랍으로 숨기고 본문을 바로 보인다. 링크 · 바깥 · Esc 로 닫힘 |
| 모바일 검색 | 검색창이 서랍 맨 위에 고정된다 (넓은 화면은 머리 띠 그대로). 프로젝트 사이트는 `kedovi docs build` 로 다시 만들면 적용 |

## 0.58.1

| 구분 | 내용 |
|---|---|
| Description | 화면설계서 설명은 마커마다 결론 한 줄(60자 안). 날짜 · 결정 번호 · 바뀐 경위 · 세부 조건은 근거 문서에 두고 근거 ID 로 잇는다 (screens 스킬 「Description 쓰는 법」 · 「이미 쓴 설계서 다듬기」) |
| 검사 | `kedovi screens check` 가 60자 넘음 · 날짜 · 결정 경위가 든 설명 줄을 장 · 줄 번호와 함께 ⚠ 로 알린다 |

## 0.58.0

| 구분 | 내용 |
|---|---|
| 내부 정보 | 화면설계서 뷰어가 Check Point · 근거 줄 · 마커별 근거 ID · `class="sb-dev"` 요소를 기본 보기 · 인쇄에서 숨긴다. 「내부 정보」 버튼 · I 키로 보이고 켠 상태를 기억한다. 켠 채 인쇄하면 함께 인쇄 |
| 마커 호버 | 와이어프레임 마커와 설명 줄을 같은 색으로 짝지어 강조하고, 그 줄의 근거 ID 를 흐린 유리 카드로 보인다 |
| 넘침 기준 | 「⚠ 한 쪽 넘침」 은 토글과 상관없이 기본 보기(내부 정보 제외) 높이로 잰다. 이미 만든 장도 HTML 을 고치지 않고 적용 |
| 색 | 기본 포인트 색을 인디고로. `vars.screens.theme` 로 blue · teal · orange(이전 색) · rose 를 고른다 |

## 0.57.2

| 구분 | 내용 |
|---|---|
| 팀원 막기 | 채널 세션의 PATH 앞에 `bun` 대리 실행을 두어 `--channels` 로 시작한 세션만 텔레그램 서버를 띄운다. 팀원 · 위임 · 채널 아닌 세션이 리더 수신을 끊지 않는다 (`kedovi start -c` 로 다시 시작해야 켜짐) |
| 끊김 알림 | 마지막 띄움 · 막음 기록과 수신을 가져간 쪽(팀원 이름 · pid), 바로 할 일 한 줄을 붙인다 |

## 0.57.1

| 구분 | 내용 |
|---|---|
| 끝남 알림 | 이어서 시작(-c)해 세션 ID 가 바뀐 리더도 팀을 찾아, 일하는 팀원이 남은 동안 「모든 작업 끝」 을 보내지 않는다 (팀 설정 leadSessionId · 대화 기록의 team_name) |
| 팀원 점검 | 대기 팀원 · 오래 일하는 팀원 점검도 같은 방법으로 팀을 찾는다 |

## 0.57.0

| 구분 | 내용 |
|---|---|
| 리모트 컨트롤 | Claude 앱 연결 중에도 작업 끝은 텔레그램으로 「모든 작업 끝」 한 줄 (기본). 결정 · 입력 대기는 앱이 알린다 |
| 명령 | `kedovi notify my remote done\|quiet\|send`: 작업 끝만(기본) · 쉼 · 모두 |

## 0.56.1

| 구분 | 내용 |
|---|---|
| 테스트 | 채널 세션(`kedovi start`) · 리모트 컨트롤 세션 안에서 돌려도 알림 테스트가 같게 (`KEDOVI_CHANNEL` 등 환경 변수를 지우고 시작) |

## 0.56.0

| 구분 | 내용 |
|---|---|
| 리모트 컨트롤 | 세션이 리모트 컨트롤로 Claude 앱에 이어져 있으면 텔레그램을 보내지 않고 결정은 질문 창으로. `kedovi notify my remote quiet\|send` (기본 쉼) |
| 자리에 있을 때 | 결정 대기는 「선택할 것이 있습니다」 한 줄, 작업 끝은 「모든 작업 끝」 한 줄 (일하는 팀원 · 백그라운드 작업이 남았으면 쉼) |
| 자리 비움 | 지금처럼 설명 · 보기 · 답 앞부분까지. 에이전트 진행 · 진행 현황도 자리 비움(또는 전체 수준)일 때만 |

## 0.55.0

| 구분 | 내용 |
|---|---|
| 원본 링크 | 워크스페이스 사이트의 하위 repo 문서는 그 repo 원격 + 기본 브랜치 + repo 안 경로로. 원격이 없으면 버튼 숨김 |
| 포함 범위 | `docs-site.json` 의 `include` · `exclude`, 워크스페이스 루트는 repo 마다 `copy` · `link` · `off` (legacy 는 기본 제외) |
| 크기 | `kedovi docs build` 가 `html/` 파일 수 · 크기 · 묶음별 내역을 한 줄로, 20MB 넘으면 ⚠ |
| upgrade | 아직 커밋한 적 없는 `html/` 은 `git add` 안내에서 빼고 따로 알림 |

## 0.54.0

| 구분 | 내용 |
|---|---|
| ERD 배치 | 「영역 · 스키마 · 관계」 배치. 영역 배치는 영역 덩어리를 화면 비율 바둑판으로, 덩어리 안은 부모 → 자식 위에서 아래로, 덩어리 사이 선은 숨김 |
| 영역 개요 | 영역이 있으면 영역마다 카드(이름 · 테이블 수 · 대표 테이블)로 연다. 카드 · 사이드바 ⌖ 를 누르면 그 덩어리로 확대 |
| 논리 참조 | 참조 칸 `논리: 스키마.테이블[.컬럼]` (DB 외래키 없이 앱이 지킴): FK 경고 없음, ERD 에서 켜면 점선 · 덩어리 사이는 요약선 하나에 개수 |
| 검사 | 설명 줄 `고정 스키마: <근거>`: 기본키 없음 ⚠ · 이름 · 공통 컬럼 · 타입 규칙 건너뜀. `vars.datamodel.jsonReason`: JSON 컬럼에 「JSON 허용: <사유>」 |

## 0.53.0

| 구분 | 내용 |
|---|---|
| mermaid 그림 | 문서 사이트가 ```mermaid 블록을 그림으로: 라이트/다크 다시 그리기 · 확대 · 새 창 · 오류면 원문과 오류 문구. 11.17.2 를 넣어 오프라인 · file:// 에서도 |
| 검사 | `kedovi docs build` · `check` 가 mermaid 문법 오류 ✖ (check · pre-commit 실패), ASCII 그림 ⚠ |
| 구성도 | architecture 스킬: 서비스 · DB 스키마 · 미들웨어 · 외부 · 서버 사양을 단계별 mermaid 그림과 표로 (견본 `packs/core/assets/architecture/template.md`) |
| 읽기 | 날짜 항목이 쌓인 긴 표 칸 접기(나머지 n건 보기) · ID 링크 배지 · 표 칸 너비 · 줄 간격 |

## 0.52.1

| 구분 | 내용 |
|---|---|
| 화면 | `kedovi start --pixel-agents`: 설치된 Pixel Agents(`npm i -g pixel-agents`)로 에이전트 · 팀원을 캐릭터 화면으로 띄움. 세션이 끝나면 함께 끔 · 없으면 안내만 |

## 0.52.0

| 구분 | 내용 |
|---|---|
| ERD 선 숨김 | 툴바 「참조 많은 표 선 숨김」(기본 꺼짐): 들어오는 관계 10개 이상 · 「분류: 코드」 · 「ERD: 선 숨김」 · `vars.datamodel.erdHideEdgesTo` 로 가는 선을 빼고 배치. 그 표를 고르면 보임 |
| ERD 주제 영역 | 설명 줄 「영역: 주문」 → 상단 「영역」 선택, 영역 밖 관계는 「→ 영역 밖: …」, 사이드바 스키마 → 영역 → 표 |
| 검사 | 영역 꼬리표가 일부 테이블에만 있으면 ⚠ |
| Export | PDF · 영역마다 한 쪽 (A4 가로) |
| 적용 | 정의서에 꼬리표를 달고 `kedovi docs build` |

## 0.51.2

| 구분 | 내용 |
|---|---|
| ERD 넓게 배치 | 많이 참조되는 테이블이 있어도 세로로 길어지지 않게 층마다 테이블 수에 상한 (124표 견본: 가로:세로 0.43 → 1.45) |
| 스키마 묶기 | 스키마마다 따로 배치한 상자를 나란히 놓는다. 스키마 사이 관계선은 옅게, 선택하면 강조 |
| 적용 | 기획 repo 에서 `kedovi docs build` 로 html 을 다시 만든다 |

## 0.51.1

| 구분 | 내용 |
|---|---|
| ERD 미니맵 | 오른쪽 아래에 전체 배치(스키마 색)와 지금 보이는 영역. 누르거나 끌면 이동, 접고 펴기 기억, 인쇄 · SVG 에는 없음 |
| ERD 스키마 접기 | 사이드바 스키마 제목 줄로 표 목록 접기 · 펴기, 모두 접기 · 펴기, 검색에 맞으면 펼침, 브라우저에 기억. ⌖ 는 스키마 묶기를 켜고 그 스키마에 맞춤 |
| 적용 | 기획 repo 에서 `kedovi docs build` 로 html 을 다시 만든다 |

## 0.51.0

| 구분 | 내용 |
|---|---|
| PC 앞이면 생략 | 2분 안에 키보드 · 마우스를 만졌으면 요청 결과 · 위임 끝 · 에이전트 진행 · 음성 알림을 보내지 않는다 (질문 · 권한 대기는 보냄, macOS). `kedovi notify my desk <초>\|off` |
| 음성 | 기본 범위를 결정 질문만으로. 끝남 보고도 읽게 하려면 `kedovi notify my voice scope both` |
| 위임 끝 알림 | 진행 현황 · 전체 수준에서만 보낸다 |

## 0.50.0

| 구분 | 내용 |
|---|---|
| 착수 전 확인 | 요청마다 코드 repo 첫 수정 전에 답변에 `착수 전 확인:` 머리말이 없으면 알린다 (기본: 요청마다 한 번). 막기면 보일 때까지 수정을 막는다. 문서 · 스타일 두 줄 이하와 repo 밖은 제외. `kedovi team-mode enforce plan off\|warn\|block [--team]` |
| 리뷰 위임 | 결과의 `[반복]` 은 2차부터, 블로커 줄에 붙은 것만 센다 (인용한 문구는 세지 않음) |

## 0.49.0

| 구분 | 내용 |
|---|---|
| 오래 일하는 팀원 · 위임 | 일하는 팀원이나 위임 작업이 상한(기본 60분)을 넘으면 요청 때 한 줄, 멈출 때 한 번 막고 계속할지 묻게 한다. 같은 대상은 상한만큼 지나 다시. `kedovi team-mode enforce run off\|warn\|block [--after 분] [--team]` |
| 리뷰 전 검사 | 리뷰 지시서에 `검사: <명령> 통과` 줄이 없으면 위임(`delegate.js`)과 리뷰 에이전트를 막는다. 검사가 없으면 `검사: 없음 (사유)`. `kedovi team-mode enforce check off\|warn\|block [--team]` |
| 리뷰어 | 회귀는 머리로 판정하지 않는다. 검사가 덮지 않는 갈래는 "검사로 확인 필요" |
| team 스킬 | 순서: 구현 → 해당 검사 → 리뷰 → 수정 → 해당 검사 |

## 0.48.0

| 구분 | 내용 |
|---|---|
| 답변 시각 | Claude Code 답변 첫 줄에 요청 받은 시각(yyyy-MM-dd HH:mm:ss). 기본 켜짐, `kedovi timestamp on\|off\|team [--team]` |
| 리뷰 위임 | 블로커 기준을 지시서에 늘 붙인다 (재현 경로 없는 경쟁 조건 · 범위 밖 구조 개선은 권장 이하). `delegate.js start --scope <라벨>` 로 같은 범위 차수를 세고, 앞 차수 블로커를 붙이며 같은 영역은 `[반복]`, 3차부터 경고 |
| 위임 결과 | 머리에 실패 원인(사용량 한도 429 · 로그인 · 시간 초과 · 네트워크)과 대안, 실행 중 대상이 바뀌면 "결과가 낡았을 수 있음" |
| 위임 중 멈추기 | 위임이 도는 채 멈춰도 답변에 "지금 도는 것:" 상태 줄이 있으면 막지 않는다 (`wait` 는 백그라운드로) |
| 시간 예산 | `node packs/core/bin/budget.js start "<작업>" 30m` · `extend` · `done`. 요청마다 경과 한 줄, 1.5배를 넘으면 멈출 때 한 번 막고 계속할지 묻게 한다 |
| 착수 전 확인 | 상시 룰: 세션 중간의 새 기능 · 공유 상태 변경도 `go` 스킬 3단계 먼저. 계획표에 공유 상태 · 구조 결정, 시간 예산 칸 |
| 결정 질문 | 미리보기는 모든 보기에, 모양 비교가 아니면 쓰지 않는다 |
| repo 빼기 | `kedovi repo remove <이름> [--delete]`: workspace.json · 리뷰 대상에서 지우고 sync, 이름이 남은 문서 알림. 폴더는 `--delete` 때만 |
| 프로토타입 | screens 팩 룰: 프로토타입은 화면 · 흐름까지, 서버 몫은 예시와 "서버 책임" 표시 |
| 그 밖 | 팀원의 늦은 알림은 "앞 지시 기준 보고" 한 줄로. 이슈 repo 가 없으면 documenter 가 둘 곳을 묻는다 |

## 0.47.0

| 구분 | 내용 |
|---|---|
| 결정 질문 점검 | Claude Code 에서 번호 선택지 2개 이상인 결정 질문을 질문 창 없이 글로 끝내면 훅이 한 번 막고 질문 창으로 다시 묻게 한다. `kedovi team-mode enforce ask off\|block [--team]` (기본 막기). 자리 비움 세션은 제외 |
| "진행해" 범위 | 상시 룰: 답하지 않은 질문이 남은 채 온 "진행해" 는 그 항목을 뺀 승인이다. 남은 항목은 다시 묻는다 |
| kedovi import | `kedovi import <폴더> [--json]`: 기존 AI 작업 폴더 훑기 (읽기만). 지침 · 룰 · 스킬 · 메모 · 핸드오프 · 스크립트 분류, 큰 폴더, 문서 속 절대경로, 비밀값 의심 줄(값은 찍지 않는다) |
| import 스킬 | "기존 폴더 가져와": 훑기 → 옮길 계획 표 → 승인 → 반영 → 점검. 킷과 겹치는 룰은 버리고 프로젝트 사실만 `packs/project/` 로 |
| 스크립트 위치 | 필요할 때 읽는 룰: 프로젝트 공용 도구는 `packs/project/bin/`, 다시 만들 수 있는 큰 산출물은 gitignore 하고 각자 만든다 |
| 프로젝트 룰 템플릿 | 새 워크스페이스의 `packs/project/rules/00-project.md` 에 채울 항목 안내 (기존 워크스페이스는 그대로) |
| 기획 repo 경고 | 운영·고도화 유형은 "기획 repo 가 없습니다" 를 알리지 않는다. 다른 유형은 `workspace.json` 의 `"docsRepo": false` 로 끈다 |

## 0.46.0

| 구분 | 내용 |
|---|---|
| 상태 줄 점검 | Claude Code 에서 팀원(일하는 중 · 대기)이나 리더의 백그라운드 작업이 남은 채 멈추는데 답변에 `지금 도는 것: … · 예상 종료: … · 사용자가 할 일: …` 줄이 없으면 훅이 한 번 막는다. 팀 모드가 아니어도 백그라운드 명령이 있으면 본다 |
| 설정 | `kedovi team-mode enforce status off\|block [--team]` (기본 막기). `workspace.json` 의 `agents.enforce.waitStatus` |
| 끝남 알림 | 남은 것이 있으면 텔레그램 끝남 알림에 일하는 팀원 · 대기 팀원 · 리더의 백그라운드 작업 수를 한 줄 덧붙인다 |
| 종료 규칙 | 상시 룰 · team 스킬: 다시 맡길 일이 정해져 있지 않은 팀원은 종료한다. 대기 중인 팀원은 상태 줄에 일하는 것으로 적지 않는다 |

## 0.45.0

| 구분 | 내용 |
|---|---|
| 대기 팀원 점검 | 팀 모드(Claude Code agent teams)에서 일을 마친 팀원이 대기로 10분 넘게 남으면, 리더가 멈출 때 훅이 한 번 막고 이름 · 대기 시간을 알린다. 요청 시작 때도 한 줄. 같은 팀원은 30분 뒤 다시 |
| 리더가 할 일 | 종료하거나, 남겨 둘 것이면 보고에 "대기 중: <역할> · 사유" 를 적는다. 훅은 팀원을 종료하지 않는다 |
| 설정 | `kedovi team-mode enforce idle off\|warn\|block [--after <분>] [--remind <분>] [--team]` (기본 막기. 시간은 팀 값). `workspace.json` 의 `agents.enforce` (`idleTeammates` · `idleMinutes` · `idleRemindMinutes`) |
| 종료 절차 | 정식 종료 요청 뒤 몇 분 지나도 팀원 목록에 남아 있으면 `TaskStop`(`task_id` 에 팀원 이름)으로 멈춘다 (등록까지 빠진다). team 스킬 · 창 강제 종료를 막는 훅의 안내 문구 |

## 0.44.0

| 구분 | 내용 |
|---|---|
| 팀원 이름 검사 | 팀 모드(Claude Code agent teams)인데 역할 에이전트를 이름(`name`) 없이 띄우면 훅이 막는다 (이름이 없으면 서브에이전트로 돈다). `kedovi team-mode enforce name off\|warn\|block` (기본 막기) |
| 요약 뒤 재주입 | 「역할 에이전트 실행 방식」 줄을 세션 시작뿐 아니라 이어서 시작 · 비우기 · 대화 요약 뒤에도 다시 넣는다 |
| 구성표 알림 | 한 요청의 첫 역할 에이전트 때 실행 방식 · 구성표를 알렸는지 한 줄 (막지 않는다). `kedovi team-mode enforce roster off\|warn` (기본 알림) |
| 리뷰 확인 | 기본 꺼짐. 켜면 에이전트의 `git commit` · `git push` 때 리뷰 안 된 줄 수가 기준을 넘으면 알리거나 막는다. `kedovi team-mode enforce review warn\|block [--repos a,b\|*] [--min-lines N] [--paths p1,p2] --team` |
| kedovi review | `status`(대상 repo 마다 리뷰 안 된 줄 수 · 마지막 리뷰) · `mark`(지금 상태를 리뷰했다고 기록) · `skip --reason "<사유>"`(사용자 승인 뒤 한 번 생략) |
| 리뷰 기록 | reviewer 역할 에이전트 · reviewer 위임 · 교차 검토 때 자동으로 남는다. 리뷰 뒤 고치면 더한 줄만 다시 센다. 핸드오프 기록 · 워크스페이스 repo 는 세지 않는다 |
| 설정 | `workspace.json` 의 `agents.enforce` (`teammateName` · `rosterAnnounce` · `reviewBeforePush` · `reviewRepos` · `reviewMinLines` · `reviewPaths`). 이 PC 값은 팀 값보다 세게만 |

## 0.43.0

| 구분 | 내용 |
|---|---|
| kedovi gitlab pipeline | GitLab 파이프라인 조회 (gitlab 팩, 읽기만): 최근 목록 · 맨 위(또는 `--id`) 파이프라인의 단계별 작업 상태. `--ref <브랜치>` · `--mr <번호>` · `--limit` · `--json` |
| MR 파이프라인 | `--mr` 은 MR 파이프라인이 없으면 머지 커밋(머지 전이면 source 커밋)의 파이프라인을 찾는다 |
| 실패 로그 | `--log [줄 수]` 는 실패한 작업의 로그 끝부분 (기본 40줄) |
| 봇 토큰 숨김 입력 | `kedovi notify my setup` · `team setup` · `my channel on` 이 토큰을 숨김 입력(또는 표준 입력)으로 받는다. 봇 바꾸기는 `--new`. 인자로 주는 옛 방식은 동작하되 ⚠ 를 낸다 |
| 알림 설정 화면 | 토큰 입력을 가리고 표준 입력으로 넘긴다 (프로세스 목록에 남지 않는다) |
| kedovi 스킬 | 봇 토큰 연결은 AI 가 하지 않고 사용자에게 터미널 명령을 알린다 |

## 0.42.0

| 구분 | 내용 |
|---|---|
| kedovi docs trace | 기획 ID 와 코드 주석의 구현 표시 대조: ⚠ 코드에 표시 없는 ID · ✖ 기획에 정의 없는 ID(오타 · 지운 기능), 각각 파일:줄. `--strict` 면 ✖ 에 exit 1 |
| 변수 | `vars.docs.traceIds` (예: FN). 비우면 `screens.functionIds`. 「다음 스프린트」 · 동결 문서 ID 는 누락에서 뺀다 |
| 룰 | 구현한 기획 ID 는 진입 함수·클래스 머리 주석에 한 번 적는다 (`// FN-001 수동 주문`) |

## 0.41.0

| 구분 | 내용 |
|---|---|
| kedovi secret | 비밀값(토큰)을 OS 저장소에: macOS 키체인 · Windows 자격 증명 관리자 · Linux libsecret (못 쓰면 본인만 읽는 파일). `set`(숨김 입력) · `list` · `test` · `rm` · `import` · `exec` |
| 범위 | 프로젝트(workspace.json 프로젝트 이름) · 전역. 찾는 순서: 환경변수 > 프로젝트 > 전역 > 옛 파일. 값은 어떤 출력에도 나오지 않는다 |
| GitLab 토큰 | gitlab-mr 이 저장소에서 읽음 (`kedovi secret set GITLAB_TOKEN`). 401 이면 git 비밀번호는 API 에 못 쓴다고 안내 |
| 텔레그램 토큰 | 저장소를 먼저 읽고 기존 telegram.env 도 그대로 동작. `kedovi secret import` 로 옮기기 |
| 팩 선언 · doctor | `pack.json` 의 `secrets`(이름 · 범위 · 용도 · 권한 · 확인 방법). doctor 가 없음 · 옛 파일 · 권한 부족 · 만료 30일 이내를 알림 |
| 위임 | 다른 AI 에게 맡길 때 비밀값 이름을 모두 뺀 환경으로 |
| 텔레그램 답 버튼 | 보기마다 한 줄에 보기 이름(`1-1 ✅ 보기 이름`). 한 번 누르면 접힘(⌨ 로 다시). 답을 받고 작업이 끝나면 끝남 알림이 버튼을 걷음 |

## 0.40.0

| 구분 | 내용 |
|---|---|
| kedovi docs show | 기획 문서에서 ID 하나의 정의 부분만 출력 (제목 절 · 표 행 · 문단 · 화면설계서 장). 큰 문서를 통째로 읽지 않는다 |
| kedovi docs refs | 그 ID 가 나오는 곳 (기획 · 코드 · 이슈 repo, 파일:줄, ★ 정의 · [동결]) |
| 근거 룰 | 기획 문서는 ID 단위로 읽기 (show · refs), 동결 문서는 고치지 않기 |
| 기획 문서 쓰기 룰 | 사실 하나 = 문서 하나 · 다른 층은 ID 링크만 · 변경 이력은 결정 문서 · 60KB 넘으면 나누기 · 구현 끝나면 동결 (필요할 때만 읽는 룰) |
| 문서 점검 경고 | `kedovi docs build` · `check` 가 큰 문서(`vars.docs.maxKB`, 기본 60KB) · 머리말에 쌓인 변경 이력 · 여러 문서에 같은 문장을 알림 (막지 않음) |
| 동결 | 문서 머리말 `상태: 동결 (날짜, 정본: <repo/경로>)`. 점검에서 빠지고 show · refs 에 [동결] |
| upgrade | 그 유형의 기본 팩인데 꺼진 팩을 알림 (예: 옛 신규 워크스페이스의 screens · datamodel, 켜기 `kedovi upgrade --add`) |
| 채팅에서 말로 | kedovi 스킬에 빠졌던 명령 추가 (진행 방식 · 로드맵 · docs show/refs · datamodel check · models --migrate · 팩 켜기 등) |

## 0.39.0

| 구분 | 내용 |
|---|---|
| 진행 방식 | `workspace.json` 의 `project.approach`: 스프린트 `sprint` · 전체 `full`. 새 워크스페이스는 신규 · 운영·고도화 = 스프린트, 차세대 · 분석·설계 = 전체 |
| 스프린트 | 기능 단위(기간 아님). 첫 스프린트는 끝까지 동작하는 최소 기능 하나, 나머지는 백로그. 설계 · 화면설계 · 데이터 설계도 이번 스프린트만. 끝은 데모 · 회고 |
| 로드맵 | 스프린트면 스프린트 계획 → 구현 → 데모 → 회고 반복, `## 이번 스프린트`(목표 · 끝 날짜(선택) · 기능) · `## 백로그` · `## 지난 스프린트`. 끝 날짜가 지났는데 데모 전이면 ⚠ |
| kedovi approach | 진행 방식 보기 · 바꾸기 (관리자). 기본 단계 그대로인 로드맵은 새 뼈대로 |
| 화면 · 데이터 검사 | 「다음 스프린트」 로 적은 기능은 누락으로 세지 않음 |
| 기존 워크스페이스 | 진행 방식이 없으면 지금처럼(전체) 동작. 바꾸려면 `kedovi approach sprint` |

## 0.38.0

| 구분 | 내용 |
|---|---|
| 화면설계서 넘침 표시 | A4 한 쪽을 넘는 장은 뷰어에서 장 위에 「⚠ 한 쪽 넘침」, 썸네일에 ⚠ (인쇄 · 발표에는 안 나옴) |
| screens 스킬 | 한 장 = A4 가로 한 쪽. 넘치면 설명 축약 → 결정 경위는 정책 · 결정 문서로 → 그래도 길면 「(계속)」 장으로 나눔 |
| 이어지는 장 | `data-continues="<화면 ID>"` 를 단 장은 `kedovi screens check` 가 화면 목록 대조에서 뺌. 원래 화면 장이 없으면 ✖ |
| 반영 | `kedovi upgrade` 뒤 `kedovi docs build` 로 기획 repo 의 html/ 을 다시 만든다 |

## 0.37.3

| 구분 | 내용 |
|---|---|
| 가이드 | 화면설계서 인쇄 설명에 「설명이 길어 넘치는 장은 한 쪽에 맞춰 더 줄임」 (0.37.1 동작) |

## 0.37.2

| 구분 | 내용 |
|---|---|
| 퇴역 모델 | `gpt-5.2` 계열 · `gpt-5.3-codex` 를 퇴역 목록에 추가 (Codex 에서 이미 지원 중단). 쓰고 있으면 sync 가 알리고 `kedovi models --migrate` 가 gpt-6.1-sol 로 바꿈 |

## 0.37.1

| 구분 | 내용 |
|---|---|
| 화면설계서 인쇄 | 설명이 길어 한 쪽을 넘는 장의 아래가 잘리던 것 (넘치는 장만 한 쪽에 맞춰 더 줄임) |

## 0.37.0

| 구분 | 내용 |
|---|---|
| 새 계층 팩 infra | Docker · Compose · Kubernetes(Helm) · Terraform·OpenTofu · Ansible 을 감지해 그 repo 에 인프라 원칙(환경 확정 · plan/diff 먼저 · 파괴적 작업 승인 · 비밀은 출처만 · 버전 고정)을 붙임. 상시 룰 1개, 나머지는 필요할 때 |
| 새 역할 dba · infra | DB 스택 repo 면 `dba`(스키마 · 마이그레이션 · SQL 파일, 실행은 승인 뒤), 인프라 스택 repo 면 `infra`(plan · diff 근거, 반영은 승인 뒤). 둘 다 grade high |
| 역할 grade 수정 | repo 스택으로 붙은 팩의 역할이 grade 를 무시하고 메인 모델로 돌던 것, project 팩의 같은 이름 역할이 덮이던 것 |
| 스택 선택 화면 | 「인프라만」 종류와 「배포·인프라 도구」 질문 |
| 기존 워크스페이스 | 스택이 이미 정해진 repo 는 다시 감지하지 않는다. 인프라 스택을 받으려면 `kedovi detect` |
| 자리 비움 | 끝 응답이 결정 질문인데 텔레그램 버튼 질문(ask)을 안 보냈으면 한 번 막고 보내게 함. `away on` 때 알림이 꺼져 있으면 「결과와 결정」 으로 켬 |
| 핸드오프 | `handoff check` 끝에 「로드맵을 볼까요?」 를 물으라는 줄 (보고 끝 질문을 놓치던 것) |
| 모델 주간 점검 | CI 로그에 알림을 보냈는지(보냄 · 건너뜀 · 실패) 남김. 실패 · CI 변수 없음이면 작업 실패 |
| 킷 테스트 알림 격리 | `npm test` 가 이 PC 의 실제 텔레그램 봇으로 「채널 끊김」 알림을 보내던 것 (빈 설정 · 닫힌 로컬 주소로 격리, 격리 검사 추가) |
| 개인 봇 겹침 경고 | 개인 알림 봇이 다른 프로젝트의 양방향 채널 봇과 같으면 `kedovi notify` 가 ⚠ (그 프로젝트 대화방으로 섞여 들어가는 것) |
| ChatGPT Pro 요금제 | 금액별 배수 안내: $100 = Plus 5배 · $200 = 20배 (공식) · $500 = 약 25배 |

## 0.36.1

| 구분 | 내용 |
|---|---|
| kedovi plan 분모 변경 (최근) | 목록에 적은 순서(위가 최신 · 아래가 최신)와 상관없이 날짜가 가장 늦은 줄을 보임 (최신을 위에 적는 PLAN.md 에서 가장 오래된 줄이 나오던 것) |

## 0.36.0

| 구분 | 내용 |
|---|---|
| 새 팩 datamodel (데이터 설계) | md 테이블 정의서(「### 스키마.테이블 논리명」 + 컬럼 표) → `kedovi docs build` 가 폴더마다 ERD 뷰어 `erd.html`. 신규 · 차세대 기본, 다른 유형은 `kedovi upgrade --add datamodel` |
| ERD 뷰어 | 관계 중심 배치(elkjs, 킷에 포함) · 스키마 묶기 · 이름 보기 3종 · 표시 수준 자동 전환 · 돋보기 · 상세 드로어 · 기능 · 결정 ID 근거 패널 · Export SQL DDL(DB 종류별) · SVG · PDF |
| 문서 사이트 | 데이터 설계 개요 쪽 맨 위에 ERD 블록, 메뉴 묶음 제목 옆 ▶ ERD 보기, 뷰어 「← 문서」 는 개요로 |
| kedovi datamodel check | 참조 · 기본키 · 중복 · 표 형식(✖), 논리명 · 컨벤션 · 기능 ID 대조(⚠). 「없음」 으로 적은 것은 세지 않음 |
| datamodel 스킬 | 진행 방식 합의 → DB 컨벤션(하나씩 질문, `vars.datamodel` 에 저장) → 엔티티 목록 → 정의서 → ERD · 검사 |
| 로드맵 | 스택에 DB 가 있으면 「데이터 설계」, 화면이 있으면 「화면설계」 를 구현 앞에. 단계별 스킬 안내. 기본 단계 그대로인 PLAN.md 는 upgrade 가 단계를 더하고, 고친 PLAN.md 는 ⚠ 한 줄만 |
| 기획 repo 뼈대 | `06-data/` (엔티티 목록 · 컨벤션 · 정의서 양식) |
| screens check | 화면 목록의 「화면 없음」 행 기능을 미배치로 세지 않음 |

## 0.35.0

| 구분 | 내용 |
|---|---|
| 새 스킬 common-practice | 흔한 방식 · 업계 관례 · 표준을 웹 검색으로 확인해 출처 링크가 있는 비교표로 답함. 검색할 수 없으면 「검색 불가: 내 지식 기준」 을 밝힘 |
| 근거와 검증 (상시 룰) | 「보통은 ~」 을 말하려면 common-practice 로 확인한다는 한 줄 |
| Codex 웹 검색 | `kedovi start` 가 Codex 에 `--search` 를 기본으로 붙임. 끄기 `workspace.json` 의 `agents.webSearch: false` |
| 스킬 이름 겹침 | project 팩 사본이 킷 기본 스킬과 같으면 지우라고 sync 경고에 안내 (예: `packs/project/skills/common-practice/` 삭제) |

## 0.34.2

| 구분 | 내용 |
|---|---|
| 화면설계 개요 | 설계서 블록(장 수 · 묶음별 화면 · 설계서 보기)을 README 쪽 맨 위에 (긴 화면 목록 README 아래에 묻혀 안 보이던 것) |
| 뷰어 「← 문서」 | 개요 블록 위치(`#sheet-docs`)로 바로 |
| 새 버전 알림 | `kedovi start` 가 npm 레지스트리의 최신 버전을 하루 한 번 확인해, 이 PC 설치본보다 새로우면 `npm i -g` → `kedovi upgrade` 를 알림 (2초 · 실패하면 조용히, 끄기 `KEDOVI_NO_UPDATE_CHECK=1`) |

## 0.34.1

| 구분 | 내용 |
|---|---|
| 문서 목록 | 폴더 · README 쪽의 문서 표를 메뉴 묶음마다 제목 + 표로 |
| 화면설계 메뉴 | 장 파일은 메뉴에 따로 두지 않음. 묶음 첫 항목 = 개요(장 수 · 묶음별 화면 · 설계서 보기), 묶음 제목 옆 ▶ 로 설계서 |
| 화면설계서 뷰어 | 상단 바 「← 문서」(개요로), 휴대폰 폭에서는 장을 원래 배치 그대로 줄여 보임(두 손가락 확대) |
| 화면설계 안내 | 설계서 하나 = 장 파일 하나, 구분은 `data-group` (screens 스킬) |
| 스크롤바 | 뷰어 · 문서 사이트 · 가이드를 화면 색에 맞춘 가는 스크롤바로 |

## 0.34.0

| 구분 | 내용 |
|---|---|
| 문서 사이트 화면 틀 | `kedovi docs build` 결과가 가이드와 같은 틀: 상단 바(검색 ⌘K · 버전 · 라이트/다크) · 왼쪽 구분 메뉴 · 본문 머리(구분 · 상태 · 원본 버튼) · 오른쪽 목차 · 이전/다음. 쪽 주소 · ID 앵커 · ids.json 은 그대로 |
| 메뉴 묶음 | 기본은 폴더 · 파일 이름 앞 번호 띠로 묶고 이름은 문서 제목의 공통 낱말. 루트 README 는 `##` 마다 한 쪽. 바꾸기는 기획 repo 의 `docs-site.json` (groups · title · version · source) |
| 검색 | 문서 제목 · 소제목 · 정의 ID (file:// 로도) |
| 원본 버튼 | `docs-site.json` 의 source. 없으면 첫 build 가 origin 으로 채워 둠 |
| 워크스페이스 현황판 | `kedovi board`: 로드맵 · 팀원별 마지막 핸드오프 · 미완 작업 · 공지 + 기록 쪽을 `.agents/board/` 에 만들어 연다 (보기 전용) |
| Pages | 기획 repo 뼈대에 GitHub 워크플로(`.github/workflows/pages.yml`) 추가, build 가 원격에 맞는 Pages 방법을 알려 줌 |
| 가이드 | 문서 사이트와 같은 스타일 파일을 씀, 화면 폭 상한을 없애고 메뉴 · 목차 칸이 넓어짐, 가로줄 `---` 표시 |

## 0.33.0

| 구분 | 내용 |
|---|---|
| 문서 사이트 | `kedovi docs build [repo]`: 기획 repo 의 md 를 같은 경로 구조의 `html/` 로. 정의 ID 에 앵커, 본문 ID 는 정의로 링크, 근거 색인 `html/assets/ids.json`. `kedovi docs check` · 기획 repo pre-commit 이 md 와 어긋남을 막음 |
| 화면설계서 (새 팩 `screens`) | 장 양식(표지 · 이력 · 메뉴 구조 · 정책 · 화면) · 뷰어(썸네일 · 발표 · A4 인쇄 · 근거 패널) · `screens` 스킬 · `kedovi screens check`. 신규 · 차세대는 기본, 다른 유형은 `kedovi upgrade --add screens` |
| 기획 repo 뼈대 | `02-screens/` 가 화면 목록 + 장 양식 `_template.html` 로 바뀜, GitLab Pages CI(`.gitlab-ci.yml`) 추가 |
| 변수 | `vars.docs.ids`(정의 없는 ID 경고 머리말) · `vars.screens.functionIds`(기능 ID 누락 검사) |
| 음성 알림 | 보고하듯 문장만 읽음: 표 · 코드 · 기호 · 해시 · ID · 파일 이름은 빼고, 날짜 · 시각 · `n / N` · 단축키는 말로 |

## 0.32.0

| 구분 | 내용 |
|---|---|
| 자리 비움 결정 질문 | 텔레그램으로 머리 메시지 + 결정마다 메시지(굵은 제목 · 배경 인용 · ✅ 권장안) + 답 버튼(`1-1 ✅` · `1 ✏️` · `모두 권장안`). 버튼 · `1-1, 2-1` · `2: 내용` 으로 답함 |
| 직접 입력 | `✏️` 버튼을 누르면 그 결정에 답장하는 입력창이 열림. 답을 다 받으면 버튼을 걷음 |
| 텔레그램 서식 | 제목 앞 빈 줄 · 인용 블록 · 긴 보고는 앞부분만 보이고 나머지는 접힘 (`notify.js say`) |
| 음성 | `kedovi notify my voice on` 이면 결정 질문 · 끝남 보고를 짧게 읽어 음성 메시지로 (기본 꺼짐 · Yuna · macOS 기본 도구). 범위 · 목소리는 `voice scope` · `voice name` 또는 대화로 |

## 0.31.0

| 구분 | 내용 |
|---|---|
| 팀 구성 자동 | 새 워크스페이스 기본. 리더가 작업마다 역할 · 등급 · 모델을 골라 구성표를 알리고 시작 (웹 검색 모델 · high 4개 이상이면 승인). 옛 워크스페이스는 고정 유지, `kedovi team-mode auto` 로 켬 |
| 요금제 | `kedovi ai` 에서 회사마다 요금제를 묻고(이 PC 로그인 값을 미리 골라 둠) 여유도(빠듯 · 넉넉 · 종량)로 모델을 나눔. `kedovi ai plan claude\|gpt <요금제>` |
| 모델 메뉴 | 개인 지침 「팀 구성」 에 역할 목록 · 쓸 수 있는 모델(등급 · LiveBench 분야별 점수 · 부르는 법) · 고르는 규칙 |
| 역할 등급 | 역할 머리말 `grade: high\|standard\|low` 로 팩 · 프로젝트가 더한 역할도 성향에 맞는 모델. 새 역할 `spec-writer`(설계 문서) |
| 선호 모델 | `kedovi team-mode prefer <역할> <도구:모델>` |
| 문서 검사 | `check-docs.js` 에 `--cover`(원본 ID 전수) · `§` 참조 · `--link A:B` · 금지 표시(`vars.docs.forbid`) |
| models 표시 | 팀 구성 · 요금제 · 역할별 등급과 출처. 화면 없이 실행해도 표 (`--json` 은 JSON) |
| 카탈로그 | 요금제(`plans`) · 분야별 점수. 워크스페이스 임시 목록 `workspace.json` 의 `catalog`. 모델 조사는 팀 공용 `handoffs/MODELS.md` |
| 로드맵 | `kedovi start` 브리핑에 흐름도 · 지금 단계 표. 핸드오프가 끝나면 "로드맵을 볼까요?" |
| Codex 한도 | 개인 지침 몫을 12KB 로 잡아 넘으면 한도를 자동으로 올림 (팀 구성 절이 잘리지 않게) |

## 0.30.1

| 구분 | 내용 |
|---|---|
| TODO | 사용자가 등록한 것만: "TODO 에 넣어줘" 할 때만 넣고, 지우는 것도 사용자가 정함. 에이전트가 미완 업무를 알아서 옮기지 않음 |
| TODO 정리 | "TODO 정리해줘": 목록을 보이고 항목마다 끝남 · 진행 중(작업 기록으로 옮길지) · 그대로를 고르게 함 |
| 미완 작업 | 남은 일의 정본은 작업별 기록(진행 중 + 완료 조건 `[ ]`). 브리핑 · 재개 · 팀 현황에 미완 작업 · 내 TODO 를 나눠 보여 줌 |
| 검사 | `kedovi handoff check` 가 진행 중인데 완료 조건이 없거나 비었거나 `상태:` 줄이 없는 작업 기록을 ✖ 로 막음 |
| 인수인계 | 미완 작업은 내 작업 기록으로, TODO 는 고른 항목만 내 TODO 로 |

## 0.30.0

| 구분 | 내용 |
|---|---|
| 로드맵 | `handoffs/PLAN.md` (팀 공용): 프로젝트 전체 단계와 상태의 정본. init 이 유형별 기본 단계로 만들고, upgrade 는 없을 때만 만든다 |
| kedovi plan | 단계 흐름도 · 지금 단계 표(영역 × 하위 작업) · 이번에 생긴 것(커밋 · 새 파일 · ID) · 다음. `--short` · `--json` · `init` · `check` |
| 보고 | 세션 브리핑 · 재개 · 팀 현황에 로드맵 한 줄, 단계를 끝낸 보고에 전체 블록. 진행은 `완료 n / 전체 N` |
| 갱신 누락 | `kedovi handoff check` 가 기본 단계 그대로 · 진행 단계 없음 · 다 끝났는데 단계가 그대로 같은 것을 알림. 핸드오프 때 상태를 묻고 고침 |
| 질문 제목 | 결정 질문이 여러 개면 제목 끝에 `주제 n/N`, 하위 질문은 `(m/k)` |
| 팀 | 설정 잠금이어도 팀원이 `handoffs/PLAN.md` 는 커밋할 수 있음. PLAN.md 가 바뀐 push 는 팀 방에 알림 |

## 0.29.0

| 구분 | 내용 |
|---|---|
| 알림 수준 | 개인 알림을 수준 하나로: 전체 · 결과와 결정(기본) · 진행 현황 · 끄기. 결과와 결정은 오래 걸린 요청의 답 앞부분과 질문 · 권한 확인만. 응답 뒤 "입력 대기" 알림은 없앰. 옛 설정은 가까운 수준으로 읽음 |
| 자리 비움 | `kedovi notify my away on\|off` (옛 `channel ask text\|dialog`): 질문을 번호 목록으로, 결과는 시간과 상관없이 |
| 설정 화면 | 알림 수준 · 양방향 대화 · 자리 비움 · 개인 봇 · 팀 방 · 고급(결과 기준 · 진행 현황 간격) 순서로 정리 |

## 0.28.7

| 구분 | 내용 |
|---|---|
| 텔레그램 표시 | 마크다운을 텔레그램 형식으로 바꿔 보냄: 표 → "• 항목: 내용" 목록, 굵게 · 코드 · 제목 · 링크. Claude 가 reply 로 보낼 때도 표 대신 목록으로 |

## 0.28.6

| 구분 | 내용 |
|---|---|
| 알림 설정 화면 | `kedovi notify setup` 하나로 개인 봇 · 자동 알림 · 양방향 대화 · 질문 방식 · 진행 현황 · 팀 방 · 시험 발송. 이미 한 것은 바꾸기 · 제거, 모두 지우기 |
| 초기화 | `kedovi reset`: 이 PC 의 개인 설정(이 PC 설정 · 텔레그램 채널 · 임시 기록 · 개인 지침 · 토큰)을 골라 처음 상태로. 팀 설정 · repos 는 그대로 |
| 진행 현황 | 채널 세션에서 사용자 입력 없이 5분 넘게 작업하면 5분마다 지금 하는 일(경과 · 도구 수 · 최근 작업)을 텔레그램으로. `kedovi notify my channel progress <분\|off>` |

## 0.28.5

| 구분 | 내용 |
|---|---|
| doctor | kit check 줄에 경고 마지막 줄 대신 결과(생성물 일치 · AGENTS.md 크기)를 보여 줌 |
| 설치 안내 | 문서 사이트(설치 · 빠르게 시작하기)에 이미 등록 · 로그인 · 설치돼 있는지 확인하는 순서 추가 · Node 기준을 20.19 로 통일 (doctor 포함) |

## 0.28.4

| 구분 | 내용 |
|---|---|
| 질문 방식 | 채널 세션도 기본은 터미널 선택지 창(방향키 · 직접 입력), 텔레그램에는 질문과 선택지를 알림으로. 자리를 비울 때 `kedovi notify my channel ask text` 로 번호 목록 |
| 팀원 정리 | 팀원 종료는 정식 종료 요청 → 팀원 승인으로만 (team 스킬). tmux 창 · 프로세스 강제 종료는 훅이 막음 (등록만 남아 대기 팀원이 쌓이던 원인) |

## 0.28.3

| 구분 | 내용 |
|---|---|
| 채널 끊김 감시 | 채널 세션에서 요청마다 · 끝날 때 수신 상태를 보고, 끊기면 텔레그램 · 터미널에 한 번 알림(/mcp 재연결 안내), 다시 붙으면 알림 |
| 진행 상황 | 채널 세션에서 역할 에이전트 · 팀원 시작 · 끝 · 대기를 텔레그램에 한 줄씩. 일하는 동안 텔레그램 질문에는 누가 무엇을 하는지 바로 답 |
| 팀원 세션 | 팀원(agent teams) · 서브에이전트 안에서는 리더 몫 훅(완료 조건 · 핸드오프 · 위임 정리 · 알림)이 돌지 않음 |
| 끊김 원인 막기 | `channel on` 이 플러그인을 이 워크스페이스 전용(local)으로 설치하고 user 범위 · 워크스페이스 안 다른 폴더 설치를 지움 · 기본 폴더의 같은 봇 토큰을 끔(409 충돌) · 위임 세션은 서버를 띄우지 않음 · doctor 경고 |

## 0.28.2

| 구분 | 내용 |
|---|---|
| 이어서 시작 | `kedovi start -c` 마지막 대화 · `-r <세션 ID>` 그 세션(`/exit` 때 나온 ID) · `-r` 목록에서 고르기. 모델 · 텔레그램 채널 그대로, 브리핑 없이 (Codex 는 resume 으로) |

## 0.28.1

| 구분 | 내용 |
|---|---|
| 텔레그램 채널 | 프로젝트마다 전용 봇 · 상태 폴더(`~/.claude/channels/telegram-<프로젝트>/`). 다른 프로젝트가 쓰는 봇은 거부 |
| 텔레그램 알림 | 채널을 켠 워크스페이스는 개인 알림도 그 프로젝트 봇으로 |
| 채널 세션 | 터미널 요청의 질문 · 답을 텔레그램으로, 텔레그램 요청의 답은 터미널에도 전문으로 · 선택지 창 대신 번호 목록(양쪽에서 답) |
| channel on | 연결 방식 · Claude Code · Bun · 봇 · 내 채팅 · 플러그인 · 상태 폴더를 한 줄씩 보여 준다. 봇이 없으면 만드는 순서 안내 |
| upgrade | 버전 변화 · 변경 내용 표 · 바뀐 파일 요약 · 다음 할 일 |

## 0.28.0

| 구분 | 내용 |
|---|---|
| 새 명령 | `kedovi notify my\|team …` · `kedovi handoff find\|check\|…` · `kedovi rules ondemand\|always` · `kedovi start --no-channel` |
| 텔레그램 | setup 이 자동 알림까지 켬 · 질문 · 권한 확인 · 입력 대기 문구 구분 · 위임 끝 알림 · 양방향 채널 `kedovi notify my channel on` (기본 꺼짐) |
| 생성 · 검사 | JSON 생성물은 키 순서 무관 비교 · `rules.onDemand` 로 AGENTS.md 줄이기 |
| doctor | 전역 · 워크스페이스 킷 버전 차이 · 플러그인 실행 파일(bun 등) · 채널 상태 |
| 훅 | 완료 조건은 이번 세션에 손댄 작업만, `[~]` 제외 · 같은 작업 안내는 한 줄로 · 위임 세션에서는 훅이 돌지 않음 |
| 위임 · 문서 | `delegate wait` 경과 · 마지막 로그 · 문서 검사 `check-docs.js` · idle 에이전트 정리 순서 |
