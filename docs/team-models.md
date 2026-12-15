# 팀 에이전트와 모델

에이전트 도구의 서브에이전트 기능으로 **역할 에이전트**를 만든다 (core 일반 역할 7개와 작업 리더 + 팩·프로젝트가 더한 역할). 리드(메인 세션)는 합의된 작업 안에서 일을 나눌 때는 **묻지 않고** 역할 에이전트를 불러 나누고, 끝나면 정리한다 (규칙 `core--29-agents` · `team` 스킬). 단계 전환(분석 → 기획 → 설계 → 구축)과 그 단계의 진행 방식은 사용자와 정한 뒤 시작한다 (규칙 `core--10-communication`). 조사처럼 많이 읽는 일을 맡기고 결론만 받아 메인 대화 context 를 아끼므로 더 오래 일할 수 있다.

실행 방식은 세션 시작 때 훅이 환경으로 정한다 (이어서 시작 · 대화 요약 뒤에도 그 줄을 다시 넣는다). 팀 모드인데 역할 에이전트를 이름 없이 띄우면 서브에이전트로 돌기 때문에 훅이 막는다 (`kedovi team-mode enforce name`, `agents.enforce.teammateName`). 한 요청의 첫 역할 에이전트 때는 실행 방식과 구성표를 알렸는지 훅이 한 줄로 짚는다 (`enforce roster`, `agents.enforce.rosterAnnounce`). 일을 마친 팀원이 대기로 10분 넘게 남으면 리더가 멈출 때 훅이 한 번 막고 알린다 (`enforce idle`, `agents.enforce.idleTeammates`). 팀원이나 백그라운드 작업이 남은 채 멈출 때 답변에 상태 줄(`지금 도는 것:`)이 없어도 한 번 막는다 (`enforce status`, `agents.enforce.waitStatus`). 종료 요청(shutdown_request)을 보내고 1분이 지나도 팀원이 남으면 TaskStop 하라고 한 번 막는다 (같은 `enforce idle`). 화면의 팀원 목록은 대기여도 일하는 중처럼 돌아가 보이므로, 실제 상태(일하는 중 · 대기 · 종료 요청 뒤 남음 · 종료됨(등록만 남음))는 `kedovi team` 이 팀 메시지함으로 판정해 보여 준다. Claude Code 의 agent teams(팀원 세션)가 가능하면 **팀 모드**, 아니면 **서브에이전트**. `teammateMode` 가 `tmux` 면 tmux 가 설치돼 있어야 하고(세션 밖이면 Claude Code 가 tmux 세션을 만들어 입력창 오른쪽에 이름을 보여 준다. 다른 터미널에서 `tmux attach -t <이름>`), 없으면 사유와 함께 서브에이전트로 간다. 어느 쪽이든 상한·역할 모델은 같고, 리더는 작업 시작 때 어느 방식인지 한 줄로 알린다.

| 역할 | 하는 일 | 권한 | 등급 |
|---|---|---|---|
| 분석 `analyst` | 현행 코드·요구사항·레거시 조사 | 읽기 전용 | high |
| 설계 `architect` | 설계안·변경 계획·영향 범위 | 읽기 전용 | high |
| 설계 문서 `spec-writer` | 합의된 결정을 설계서·기능정의서·대응표로 빠짐없이 옮김 (`check-docs --cover`) | 쓰기(문서) | high |
| 구현 `implementer` | repo 관례대로 최소 변경 + 검사 (표준 성향은 Sonnet) | 쓰기 | high |
| 테스트 `tester` | 재현·테스트 작성·검증표 | 쓰기 | standard |
| 리뷰 `reviewer` | diff 검토 (정확성·보안·회귀·테스트 누락) | 읽기 전용 | high |
| 문서화 `documenter` | README·사용법·이슈 문서 | 쓰기(문서) | low |
| 작업 리더 `lead` | 독립 단위 하나를 맡아 팀원을 부르고 끝까지 진행 (아래 「작업 리더 (3층)」) | 읽기 전용 (코드 안 씀) | standard |

팩이 더하는 역할: 디자인 `designer` (screens 팩: 방향 5줄 → 대표 화면 시안 → 확정 시 `kedovi screens import` 로 프로토타입 정본 → 전체 화면 · 상태별 모습 → `screens quality --design`, 쓰기(기획 · 프로토타입), high) · DBA `dba` (db 팩) · `infra` (infra 팩).

- **많이 부르지 않는다**: 한 요청(사용자 메시지 하나)에 메인이 직접 부르는 동시 · 모든 층 합계 상한이 있다 (절약 2 · 6, 표준 4 · 15, 최고 6 · 30, `agents.limits` 로 바꾼다. 이 PC 값은 팀 값보다 낮게만). 작업 리더 상한은 아래 「작업 리더 (3층)」. Claude Code 는 넘으면 훅이 막고 AI 가 이유와 함께 사용자에게 묻는다. Codex 는 `config.toml` 의 동시 상한과 규칙으로 지킨다. 같은 역할은 새로 부르지 않고 앞 에이전트에게 이어서 맡긴다.
- project 팩의 `agents/` 에 같은 이름을 두면 덮어쓰고, 새 이름이면 역할이 추가된다. 역할 머리말에 `grade: high | standard | low` 를 두면 프로필에 그 역할이 없어도 성향에 맞는 모델이 정해진다 (예: 표준의 high = Sonnet high).

> 참고: 역할 정의 원본은 `packs/core/agents/*.md` 하나다. sync 가 Claude Code 용 `.claude/agents/*.md` 와 Codex 용 `.codex/agents/*.toml` 로 만든다.

## 화면 출력 줄임

작업이 길면 도구 실행 · 중간 글이 계속 올라가 결론을 찾기 어렵다. 킷은 답을 짧게 쓰게 하고, 보는 쪽은 Claude Code 화면 기능으로 줄인다.

| 무엇 | 하는 일 | 켜는 법 |
|---|---|---|
| 대화 스타일 「일반」 | Claude Code 공식 Concise 스타일 위에 킷의 「결론 먼저」 규칙. 첫 문장이 결과이고 앞뒤 설명 · 단계 중계 · 마무리 요약이 없다. 오류 · 실패 · 경고는 다 쓴다 | 기본 (`kedovi prefs`). 직접 고른 다른 출력 스타일이 있으면 그대로 둔다 |
| 구성 한 줄 | 역할 에이전트를 부를 때 구성을 표 대신 한 줄로. 같은 세션에서 같으면 생략 | 기본. 표는 승인이 필요할 때만 |
| `/tui fullscreen` | 입력창이 아래에 고정되고 도구 결과는 접힌다 (클릭하면 펼침). 위로 올려 읽는 동안 끌려 내려가지 않는다 | Claude Code 안에서 |
| `/focus` | 마지막 질문 · 도구 한 줄 요약 · 최종 답만 보인다. 다음 세션에도 유지 | 전체 화면에서, 다시 치면 끔 |
| `Ctrl+O` | 상세 기록: `/` 검색 · `{` `}` 질문 단위 이동 · `v` 편집기로 | 작업 중 언제든 |
| **보고 페이지** | 답이 길면(기본 25줄 · 표 12줄 초과) 채팅은 결론 · 핵심 · `자세히: <링크>` 만, 자세한 보고(바뀐 파일 · 검증 표 · 근거 · 남은 것)는 문서 사이트의 「기록 › 보고」 화면으로. 링크를 누르면 브라우저가 열린다 | 기본 (`kedovi report`, 긴 답은 훅이 한 번 되돌림 `enforce long`) |
| **에이전트 보고 보관** | 서브에이전트 · 리더의 마지막 보고가 길면(기본 20줄 초과) 훅이 원문을 보고 페이지 파일로 옮기고, 킷 역할 에이전트에게는 결론 · 핵심 · `자세히: <링크>` 로 다시 끝내게 한다. 메인 · 리더가 받는 글이 짧아지고, 메인은 그 링크를 사용자에게 그대로 건넨다. 조사 · 계획 같은 다른 에이전트는 보관만 | 기본 (`enforce report`, 알림 = 보관만) |
| **화면 착수 전 확인** | 정본(프로토타입 · 화면설계서)이 있는 화면의 진입 파일을 정본 요소 체크리스트 없이 고치면 막는다. 구현 팀원 · 위임 안에서도 돌고, 구현 지시서에는 「정본대로, 계약 · 원천 때문에 못 하면 멈추고 알린다」 블록이 들어간다 (screens 팩) | 기본 (`enforce screens`, 알림 = 화면마다 한 번) |
| 끝남 알림 | 화면을 지켜보지 않고 결과만 텔레그램으로 | `kedovi notify` |

- `kedovi start` 가 이 PC 에서 처음 한 번 위 화면 기능을 알려 준다. 다시 보기: `kedovi tips`.
- 너무 줄이면 AI 가 지나가며 본 문제까지 빠질 수 있다. 오류 · 실패 · 경고는 Concise 에서도 다 쓴다.

> 근거: Claude Code 문서 「Output styles」 · 「Fullscreen rendering」 · 「Interactive mode」, 이슈 #25066 (도구 출력을 아예 숨기는 모드는 요청만 있고 없음). 2026-11-11 확인

## 메인 대화 전담

메인이 작업을 붙들고 있으면, 그 사이 보낸 메시지가 작업 중간에 끼어 들어가 놓치는 일이 있다 (Claude Code 에 같은 이슈가 여럿 올라와 있다). 그래서 기본은 **메인은 대화, 작업은 백그라운드 에이전트**다.

```mermaid
flowchart LR
    U["사용자"] <--> M["메인 (대화 전담)"]
    M -->|"작은 수정"| F["대화 사본<br/>(지금 대화를 이어받음)"]
    M -->|"여러 파일 · 기능"| R["역할 에이전트"]
    M -->|"독립 단위 2개 이상"| L["작업 리더"]
    F & R & L -.->|"끝나면 알림"| M
```

| 장치 | 하는 일 | 바꾸기 |
|---|---|---|
| 메인 수정 막기 | 메인이 repo 파일을 직접 고치면 훅이 막고 맡기라고 알린다. 워크스페이스 기록(핸드오프 · 로드맵 · 주제 메모)은 메인이 쓴다 | `kedovi team-mode enforce main off\|warn\|block` (기본 막기) |
| 작업 중 받은 메시지 | 멈출 때 그 사이 끼어 든 메시지를 대화 기록에서 찾아, 답변에 처리 줄(`작업 중 받은 메시지: … → 처리함 \| 할 일로 남김`)이 없으면 한 번 되돌린다 | `kedovi team-mode enforce msg off\|block` (기본 막기) |
| 세션 시작 줄 | 「메인 방식: 대화 전담 \| 직접 작업도 한다」 를 알린다 | 위 `main` 값을 따른다 |

- 맡기면 메인은 「맡김: 무엇 → 누구」 한 줄로 보고하고 차례를 끝낸다. 결과는 다음 차례에 알림으로 온다.
- 비용: 작은 수정도 에이전트를 띄운다. 대화 사본은 대화 캐시를 함께 써서 새 에이전트보다 싸지만, 메인이 직접 고치는 것보다는 토큰이 든다. 사용량 한도가 빠듯하면 `enforce main off` 로 예전 방식(한두 파일은 메인이)으로 돌린다.
- Codex 는 메인이 작은 수정을 직접 한다 (하위 에이전트가 메인을 비워 두지 않는다).

**작업 중에 쓸 수 있는 키 (Claude Code)**

| 키 | 하는 일 |
|---|---|
| `Ctrl+Enter` (어느 터미널이든 `Ctrl+X Ctrl+S`) | 대기 중인 메시지를 지금 보낸다 |
| `Esc` | 지금 작업을 끊고 대기 중인 메시지를 바로 보낸다 (한 작업은 남는다) |
| `/btw <질문>` | 작업을 끊지 않고 곁질문 (도구 없이 지금 대화로만 답한다) |
| 입력창 첫 줄에서 `↑` | 대기 중인 메시지를 되돌려 고친다 |

> 근거: Claude Code 문서 「Queue messages while Claude works」 · 「Run subagents in foreground or background」 · 「Fork the current conversation」, 이슈 #20431 · #1124 · #97575 (2026-11-11 확인)

## 작업 리더 (3층)

서로 독립인 작업 단위(이슈 · 기능 · 문서 영역 · 테스트 영역)가 2개 이상이면 세 층으로 나눠 함께 돌린다. 단위가 하나거나 서로 강하게 묶였으면 지금처럼 메인이 역할을 직접 부른다.

```mermaid
flowchart TD
    M["메인 (총괄)<br/>단위로 쪼개기 · 공유 계약 먼저 · 합치기 · 보고"] --> L1["작업 리더 A<br/>(lead · Sonnet · 코드 안 씀)"]
    M --> L2["작업 리더 B"]
    L1 --> A1["analyst"] --> I1["implementer"] --> T1["tester ∥ reviewer"]
    L2 --> S2["analyst"] --> W2["spec-writer"] --> R2["reviewer"]
    T1 -. "보고 20줄" .-> M
    R2 -. "보고 20줄" .-> M
```

| 층 | 맡는 일 | 하지 않는 일 |
|---|---|---|
| 메인 | 단위 나누기, 공유 계약(API · 스키마 · 문서 ID 범위) 먼저 확정, 리더 배정, `kedovi worktree merge` 로 합치기, 통합 검사, 사용자 보고 | 직접 편집 |
| 작업 리더 (`lead`) | 맡은 단위에서 팀원을 순서대로 부르고 리뷰 반영까지 끝내 짧게 보고 | 코드 작성, 다른 리더 부르기, 다른 단위 파일 |
| 팀원 | 분석 · 설계 · 문서 · 구현 · 테스트 · 리뷰 (위 역할) | 소유 밖 파일 |

- **리더 기다리기**: 리더는 팀원이 도는 동안 차례를 끝내지 않고 기다리기 명령(`packs/core/bin/agent-wait.js`)을 앞에서 돌린다. 차례를 끝내면 그때마다 메인에 중간 알림이 가서 메인이 한 차례씩 돈다.
- **팀원용 지침**: 리더 밖 역할 에이전트는 워크스페이스 · 개인 지침 전체 대신 발췌본으로 띄운다 (`vars.team.memberBrief`, 기본 켜짐, Claude Code 2.1.271 이상). 사용자 대화 · 팀 구성 · 스킬 목록처럼 메인 · 리더만 쓰는 규칙(룰 머리 `member: skip`)을 빼 처음 읽는 지침이 절반쯤으로 준다.

| 단계 | 독립 단위 | 리더 아래 팀원 |
|---|---|---|
| 기획 (문서) | 기능 묶음 · 화면 묶음 · 데이터 영역 (영역마다 문서 ID 범위를 미리 나눔) | analyst → spec-writer → reviewer |
| 개발 | 이슈 · 기능 하나 (백엔드부터 화면까지 세로로) | analyst → implementer → tester ∥ reviewer |
| 테스트 | 기능별 시나리오 · 층 | tester ∥ tester → reviewer (결함은 그 기능의 개발 리더에게) |

**상한 (요금제별 기본값)**: 이 PC 의 Claude 요금제 여유도로 정해지고, 팀 프로필 값보다 높지 않다. 넘으면 훅이 층별로 세어 막는다.

| 여유도 | 리더 동시 | 리더당 팀원 동시 | 요청당 모두 |
|---|---|---|---|
| 빠듯 (Pro · Team 표준 · 요금제 모름이면 팀 값) | 1 (사실상 2층) | 2 | 6 |
| Max (월 $100 · 5시간 한도에 자주 닿아 따로 낮춤) | 2 | 2 | 10 |
| 넉넉 (Team 프리미엄) | 3 | 2 | 15 |
| Ultra (월 $200 · 주간 한도 Max 의 2배 · 인증 계정은 5시간 제한 없음) | 3 | 2 | 20 |
| 종량 (API · Enterprise · 게이트웨이) | 4 | 3 | 30 |

- 팀 프로필 상한: 절약 1×2 · 6, 표준 3×2 · 15, 최고 4×3 · 30. 그래서 Ultra 라도 팀이 표준이면 3×2 · 15, 최고면 3×2 · 20 이다.
- **띄우는 법 (Claude Code)**: 리더는 팀 모드여도 이름 없이 서브에이전트로 띄우고(이름을 주면 팀원이 되어 그 아래 팀원이 병렬로 돌지 않는다), 리더도 팀원을 **이름 없이** 서브에이전트로 부르고 완료 알림을 받을 때까지 기다린다 (리더 안에서 이름을 주면 팀원 세션이 되어 보고가 메인으로 가고 리더는 결과 없이 끝난다. 훅이 막는다). sync 가 중첩 깊이를 2층(`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=2`)으로 정한다. Codex 는 하위 에이전트 중첩이 공식 문서에 없어 2층이다.
- **세션 · 메모리**: 팀원(agent teams)은 각자 따로 프로세스라 프로젝트 MCP 를 팀원마다 새로 띄운다. 브라우저 MCP 는 `workspace.json mcp.<이름>.roles` 로 화면 작업 역할에만 붙인다 ([워크스페이스 구조](workspace.md)). 브라우저를 열고 닫지 않고 끝내면 훅이 막는다(`enforce browser`). Claude Code 프로세스 합계가 `vars.session.memoryWarnGB`(기본 8GB)를 넘으면 요청 시작 때 한 줄로 알리고, 자세한 목록은 `kedovi doctor` 의 「메모리」. 새 세션 제안은 대화 맥락이 `vars.session.renewContextPct`(기본 70%)를 넘을 때만 한다 (`/compact` 로 이어 가기 또는 핸드오프 뒤 새 세션). 세션이 몇 시간째인지로는 제안하지 않는다 (`vars.session.longHours` 를 정하면 켜짐, 기본 0). tmux 서버가 돌면 팀원 창 기록을 `vars.session.tmuxHistory`(기본 50000줄)로 올린다.
- **진행 보기**: 이름 없는 리더 · 팀원은 tmux 창이 없다. `kedovi agents watch` 가 메인 → 리더 → 팀원 나무로 상태와 마지막 행동을 2초마다 보여 준다 (tmux 안이면 `--tmux` 로 오른쪽 창에). 긴 시험(⏳) · sleep 대기(⏲) · 권한 질문일 수 있는 도구 대기(⏸) · 끊은 에이전트(⏹)를 따로 보인다.
- **리더 보고는 메시지로 먼저**: 백그라운드 리더의 끝남 알림은 그 아래 팀원 · 백그라운드 명령이 모두 끝나야 메인에 간다 (Claude Code 동작). 그래서 리더는 이정표 · 최종 보고 · 결정 요청을 먼저 메인에게 메시지로 보내고, 리더 하나에 단위 하나만 맡는다.
- **멈춘 에이전트는 메인이 끈다**: 리더는 자기 팀원을 강제로 끝낼 수 없다. 리더가 「끊어 달라」 고 보내거나 진행 보기에 ⏸ · ◌ 가 보이면 메인이 확인하고 끈다.
- **서브에이전트 권한 질문**: 리더 · 팀원의 권한 질문(위험한 rm · 셸이 풀지 못하는 복합 명령 · ask 규칙)은 메인 화면에만 떠서 자리를 비우면 몇 시간씩 멈춘다. 훅이 바로 거절하고 다른 방법(명령 나누기 · 스크립트 파일, 삭제는 경로를 보고로)을 알린다. 메인 세션의 질문은 그대로 (`kedovi team-mode enforce perm`).
- **주간 사용량 속도**: 대화형 세션의 상태 줄이 받는 주간 사용률을 지금 시점 기준(7일 중 지난 비율)과 견준다. 전역 상태 줄은 그대로 보인다. 전역 상태 줄 설정이 없는 PC 에서는 킷이 기본 상태 줄을 그린다: 첫 줄에 모델 · 맥락 사용률 · 폴더 · repo 와 브랜치, 둘째 줄에 5시간 · 주간 사용률과 초기화 시각 (한 줄로 줄이기: `vars.statusline.style` 을 `short`). Pro · Max · Ultra 모두 같은 기준이고, 값이 없거나 2시간 넘게 낡으면 조절하지 않는다. 보기 `kedovi usage`, 수준 `kedovi team-mode enforce pace`, 기준 `vars.usage.*`.
- **오늘 몫**: 남은 주간 한도를 초기화까지 남은 날로 고르게 나눈다 (예: 넷째 날 시작에 40% 썼으면 오늘 몫 15%). 덜 쓴 날의 몫은 남은 날로 넘어간다.

  | 오늘 몫 남음 | 동작 |
  |---|---|
  | 절반 이상 | 그대로. 리더는 처음에 남은 몫을 받고 큰 일을 단계로 나눈다 |
  | 절반 아래 | 상한 절반, 리더는 팀원을 줄인다 |
  | 4분의 1 아래 | 상한 3분의 1 · Opus 제한, 리더는 지금 단계만 마친다 |
  | 다 씀 | 메인 요청을 한 번 멈추고 요청을 보관한다. 다음 말이 「그만」 · 「내일 하자」 같은 말이 아니면 5% 더 허용하고, 말뜻(이어 가자 · 질문 · 새 요청)대로 보관한 요청을 잇는다. 새 에이전트는 띄우지 않고, 도는 리더 · 팀원은 지금 변경을 마치고 보고한다 |

  끄기 `vars.usage.daily off`, 더 허용 단위 `vars.usage.dailyStep`, 예비 `vars.usage.dailyReserve`.

  | 앞선 정도 | 단계 | 동작 |
  |---|---|---|
  | +10 | 알림 | 메인에 알림, 상태 줄 경고 |
  | +20 | 줄임 | 리더 · 팀원 · 요청당 상한 절반 |
  | 5시간 창 85% 이상 (값이 오는 계정) | 줄임 | 위와 같다. 인증된 Ultra 처럼 값이 없으면 주간만 본다 |
  | +30 (또는 90% 이상이면서 앞섬) | 절약 | 상한 3분의 1, `implementer-deep` 밖의 Opus 호출(리더 포함)은 Sonnet 으로 바꿔 띄움 |

- **맥락 교체**: 리더 · 팀원의 맥락이 `vars.team.memberContextK`(기본 200K 토큰)나 맥락 창의 `vars.session.renewContextPct`(기본 70)% 중 작은 값을 넘으면 훅이 인계 파일 틀(`.agents/reports/<날짜>/<시각>-handoff-<역할>.md`, 작업 폴더 · 브랜치 · 바뀐 파일 · 진행판 단계를 채움)을 만들고 인계를 알린다. 큰 맥락은 호출마다 다시 읽혀 주간 한도를 빠르게 쓴다.
- **GPT(Codex) 맥락 창 · 자동 압축**: 게이트웨이 모델 목록의 맥락 길이(`kedovi ai refresh` 가 받음)로 Codex 팀원 파일 · `kedovi start --codex` · 위임 실행에 맥락 창과 자동 압축 기준(맥락의 `vars.codex.compactPct`, 기본 90%)을 넣는다. 전역 Codex 설정에 작은 압축 기준(예 18만)이 남아 있으면 긴 맥락 모델도 10~15분마다 압축 · 교대하기 때문이다. 팀이 `vars.codex.contextWindow` 를 정하면 커밋되는 Codex 프로젝트 설정에도 들어가 모든 PC 가 같게 쓴다. 전역 값이 모델 맥락보다 크게 낮으면 `kedovi doctor` 가 알린다.
- **상한 확인**: `kedovi models limits` 가 실제 적용 값과 정한 곳(프로필 · 팀 직접 값 · 이 PC 직접 값 · 요금제)을 보여 준다. 프로필을 올렸는데 예전에 넣어 둔 `agents.limits` 가 더 낮으면 `kedovi models profile` 이 알리고 화면이면 지울지 묻는다. 지우기: `kedovi models limits clear [--team]`.
- **같은 repo**: 리더마다 `kedovi worktree add <repo> <단위>` 로 작업 폴더(`.worktrees/<repo>/<단위>/`, 로컬 임시 브랜치)를 주고, 끝나면 메인이 `kedovi worktree merge` 로 본 작업 트리에 커밋하지 않은 변경으로 옮긴다. 옮기기 전 변경은 `kedovi worktree diff` (터미널) · `kedovi worktree open <단위>` (지금 쓰는 IDE 비교 탭)으로 본다. 통합 브랜치 직접 운영이어도 쓸 수 있다 (임시 브랜치는 이 PC 에만 있다). `git worktree add` 로 repo 옆(`repos/<repo>-wt/`)에 만들면 훅이 막고, 남은 작업 폴더는 `kedovi worktree clean` 이 정리한다.
- **진행 보기**: `kedovi team` 현황의 「지금 도는 에이전트」 줄 (작업 리더 수 · 리더별 팀원 수).

> 근거: Claude Code 서브에이전트 중첩(메인 아래 3층까지 · 동시 20)과 훅 입력의 agent_id 는 공식 문서(code.claude.com/docs/en/sub-agents · /hooks), agent teams 의 중첩 팀 불가는 /agent-teams. 2026-11-11 Claude Code 2.1.322 에서 리더 2명 아래 팀원 4명이 함께 도는 것을 확인. 여러 에이전트는 채팅의 약 15배 토큰을 쓴다 (anthropic.com/engineering/multi-agent-research-system). 그래서 독립 단위가 있을 때만 쓴다.

## 팀 구성: 자동 · 고정

| 모드 | 동작 |
|---|---|
| **자동** (새 워크스페이스 기본) | 리더가 작업마다 필요한 역할 · 등급 · 모델을 골라 구성을 한 줄로 알리고 바로 시작한다. 웹 검색으로 고른 모델이 있거나 high 가 4개 이상이면 이유 표를 보이고 승인을 받는다 |
| **고정** (옛 워크스페이스 기본) | 역할마다 프로필 모델 그대로 |

- **옵션**: 성향(최고 · 표준 · 절약 = 프로필) · 역할별 선호 모델(`kedovi team-mode`). 대화로 "품질 우선" 처럼 말하면 그 세션 동안 따른다.
- **요금제 여유도**: 직접 연결이면 `kedovi ai` 에서 고른 회사마다 요금제를 묻는다 (이 PC 로그인 정보의 값을 미리 골라 둠, 팀 기본값은 `--team`). 리더는 **빠듯**한 회사 모델을 선호 역할과 대신할 수 없는 high 작업에만 쓰고, **넉넉**한 회사에 high 작업을 먼저 주고, **종량**(API 키 · Enterprise · 게이트웨이)은 같은 품질이면 싼 모델을 쓴다. 요금제는 사람마다 이 PC 에 저장되어 다른 사람 구성에 영향을 주지 않는다.

| 여유도 | Claude | ChatGPT |
|---|---|---|
| 빠듯 | Pro · Team 표준 좌석 | Free · Go · Plus · Business |
| 넉넉 | Max · Ultra · Team 프리미엄 좌석 | Pro · Enterprise · Edu |
| 종량 | Enterprise · API 키 | API 키 |

- **새 모델 · 요금제**: 목록은 킷 카탈로그(`packs/core/models.json` 의 `tools` · `plans`, 출처 · 확인일 필수) 한 곳이다. 킷 repo 의 주 1회 예약 점검(`npm run models:watch`)이 새 모델 · 카탈로그 오래됨 · 요금제 페이지 변경을 팀장 텔레그램으로 알리고, 팀장이 `docs/model-catalog.md` 절차로 반영해 새 버전으로 낸다. 그 전에 팀이 먼저 써야 하면 `workspace.json` 의 `catalog.tools` · `catalog.plans` 에 출처와 함께 덧붙인다 (킷에 들어오면 sync 가 지우라고 알린다). 로그인 정보에 목록에 없는 요금제가 보이면 sync 가 가장 가까운 것을 고르라고 알리고, 그전엔 빠듯으로 본다.
- **모델 메뉴**: sync 가 개인 지침(`CLAUDE.local.md` · `AGENTS.override.md`)의 「팀 구성」 절에 이 PC 가 쓸 수 있는 모델(연결 방식 · 게이트웨이 반영)을 등급과 LiveBench 분야별 점수(코딩 · 에이전트 코딩 · 추론 · 데이터 분석 · 지시 따르기, 출처 포함)와 함께 적는다. 리더는 이 메뉴 안에서 고른다.
- **웹 검색은 필요할 때만**: 메뉴에 없는 모델(게이트웨이 전용 · 새 모델), 카탈로그 확인일 45일 경과, 사용자 요청. 결과는 팀 공용 `handoffs/MODELS.md` 에 날짜 · 출처와 함께 남겨 다음 사람이 다시 찾지 않는다 (설정 잠금이어도 팀원이 커밋할 수 있다).
- 목록에 없는 역할이 필요하면 리더가 지시서에 임시 역할(목적 · 소유 파일 · 금지)을 적어 가장 가까운 역할로 띄운다.

## 모델 프로필

프로필(**최고 · 표준 · 절약**)이 역할마다 모델과 추론 강도를 정한다. 실행 도구(Claude Code · Codex)마다 표가 따로 있다.
"위임" 이 붙은 칸은 상대 회사 모델이 맡는 역할이다 (아래 "Claude · GPT 혼용"). 이 PC 의 연결 방식(쓰는 AI · 구성)에 따라 실제 값이 바뀐다 (아래 "AI 연결 방식").

**Claude Code 로 실행할 때**

<!-- models:claude: node bin/models.js doc 가 packs/core/models.json 으로 쓴다. 손으로 고치지 않는다 -->
| 역할 | 최고 | **표준** (추천 기본) | 절약 |
|---|---|---|---|
| 메인(리드) | Opus 5.5 (xhigh) | `opusplan` (계획 Opus · 실행 Sonnet) | Sonnet 5.5 |
| 작업 리더 | Opus 5.5 (medium) | Sonnet 5.5 (medium) | Sonnet 5.5 (low) |
| 분석 | Opus 5.5 (xhigh) | Opus 5.5 (high) | GPT-6.2 Sol (Codex 위임 · high) |
| 설계 | Opus 5.5 (max) | Opus 5.5 (xhigh) | Sonnet 5.5 (high) |
| 설계 문서 | Opus 5.5 (xhigh) | Sonnet 5.5 (high) | Sonnet 5.5 (medium) |
| 구현 | Opus 5.5 (high) | Sonnet 5.5 (high) | Sonnet 5.5 |
| 구현 (깊게) | Opus 5.5 (xhigh) | Opus 5.5 (xhigh) | Sonnet 5.5 (high) |
| 리뷰 | GPT-6.2 Sol (Codex 위임 · high) | GPT-6.2 Sol (Codex 위임 · high) | GPT-6.2 Sol (Codex 위임 · medium) |
| 테스트 | GPT-6.2 Sol (Codex 위임 · high) | Haiku 5.5 (xhigh) | Haiku 5.5 (xhigh) |
| 문서화 | Haiku 5.5 | Haiku 5.5 | Haiku 5.5 |
| 교차 검토 → Codex | GPT-6.2 Sol (high) | GPT-6.2 Sol (high) | GPT-6.2 Sol (medium) |
<!-- /models:claude -->

**OpenAI Codex 로 실행할 때**

<!-- models:codex: node bin/models.js doc 가 packs/core/models.json 으로 쓴다. 손으로 고치지 않는다 -->
| 역할 | 최고 | **표준** (추천 기본) | 절약 |
|---|---|---|---|
| 메인(리드) | GPT-6.2 Sol (high) | GPT-6.2 Sol (high) | GPT-6.2 Sol (medium) |
| 작업 리더 | GPT-6.2 Sol (high) | GPT-6.2 Sol (medium) | GPT-6 Luna (high) |
| 분석 | GPT-6.2 Sol (xhigh) | GPT-6.2 Sol (xhigh) | GPT-6.2 Sol (high) |
| 설계 | Opus 5.5 (Claude 위임 · max) | GPT-6.2 Sol (xhigh) | GPT-6.2 Sol (high) |
| 설계 문서 | GPT-6.2 Sol (xhigh) | GPT-6.2 Sol (high) | GPT-6.2 Sol (medium) |
| 구현 | Opus 5.5 (Claude 위임 · high) | Sonnet 5.5 (Claude 위임 · high) | GPT-6.2 Sol (medium) |
| 구현 (깊게) | Opus 5.5 (Claude 위임 · xhigh) | Opus 5.5 (Claude 위임 · xhigh) | GPT-6.2 Sol (high) |
| 리뷰 | Opus 5.5 (Claude 위임 · xhigh) | Opus 5.5 (Claude 위임 · high) | Sonnet 5.5 (Claude 위임 · high) |
| 테스트 | GPT-6.2 Sol (high) | GPT-6 Luna (max) | GPT-6 Luna (max) |
| 문서화 | GPT-6 Luna (high) | GPT-6 Luna (medium) | GPT-6 Luna (medium) |
| 교차 검토 → Claude | Opus 5.5 (xhigh) | Opus 5.5 (high) | Sonnet 5.5 |
<!-- /models:codex -->

괄호 안은 추론 강도(effort)다. 없으면 역할 정의(`packs/core/agents/*.md`)의 값을 쓴다.

## 모델 선택 이유

독립 측정 LiveBench 를 우선하고, 벤더 발표 수치는 보조로 쓴다.

| 판단 | 근거 요약 |
|---|---|
| 설계·구현은 Opus 5.5 | Fable 5.1 과 전체 점수가 같고(83.2 대 83.4) 에이전틱 코딩은 더 높다(71.7 대 66.1). 값은 40% |
| 분석은 Opus 5.5 · GPT-6.2 Sol | 추론·데이터 분석 상위. Sonnet 5.5 · Luna 는 낮아 분석에 쓰지 않는다 |
| Codex 코딩은 GPT-6.2 Sol (high) | OpenAI 의 기본 코딩 모델 (6.1 Sol 과 같은 가격, 6.1 은 이전 세대). 6.1 Sol 의 측정에서 high 가 코딩에 가장 좋았다. Codex CLI 0.171 이상 |
| Claude 테스트는 Haiku 5.5 (xhigh) | Luna max 와 점수가 같고(72.1 대 72.0, 에이전틱 코딩 51.4 대 51.2) 문항당 $0.013 으로 더 싸다. 같은 회사라 위임 없이 서브에이전트로 돈다 |
| Codex 테스트는 Luna (max) | effort 를 올리면 점수가 크게 오르고 문항당 $0.02 |
| 리뷰는 상대 회사 모델 | 구현과 다른 엔진이 봐야 독립 검토가 된다 |

## AI 연결 방식

개인은 Claude 나 GPT 하나만 구독하고, 회사는 게이트웨이로 두 회사 모델을 함께 쓴다. 그래서 init · install 에서 먼저 연결 방식을 묻고 거기에 맞춰 역할 모델을 정한다 (`kedovi ai` 로 언제든 바꾼다).

| 연결 | 쓰는 AI | 시작 도구 | 상대 회사 모델 |
|---|---|---|---|
| AI 서비스 직접 | Claude 만 | Claude Code | 쓰지 않음 (GPT 칸은 같은 회사 대체 모델) |
| AI 서비스 직접 | GPT 만 | Codex | 쓰지 않음 |
| AI 서비스 직접 | 둘 다 | Claude Code | 역할 위임 도구로 상대 도구에 위임 |
| AI 게이트웨이 | 게이트웨이 모델 목록으로 정함 | Claude Code | **하위 에이전트로 바로** (GPT 를 메인으로도 가능) |

게이트웨이(Bedrock · Vertex · Foundry)는 `haiku` 가 아직 Haiku 4.5 다. 그래서 표준 · 절약의 Claude 테스트 담당은 게이트웨이에서 GPT-6 Luna (max) 로 바뀐다. GPT 가 없는 게이트웨이면 Haiku 4.5 를 추론 강도 없이 쓰고 sync 가 알린다.

| 구성 | 역할 모델 |
|---|---|
| 두 회사 모델 섞기 | 프로필 표 그대로 (두 회사를 쓸 수 있을 때만) |
| 한 회사 모델만 | 메인과 같은 회사 모델로만. 교차 검토는 쓰지 않는다 |
| 단일 모델 | 모든 역할이 메인 모델. 역할 에이전트는 그대로 불러 context 를 아낀다 |

**게이트웨이**: 킷이 이 PC 의 설정(셸 환경변수 · `~/.claude/settings.json` 의 env · `~/.codex/config.toml` 의 `model_provider`)에서 찾고 `GET /v1/models` 로 모델 목록을 받아 보여 준다. 킷 모델 ID 를 게이트웨이 이름(`gpt-6.2-sol` → `codex/gpt-6.2-sol`)으로 바꿔 쓴다.
저장하는 것은 주소 · 키가 든 **환경변수 이름** · 모델 목록뿐이고 키 값은 어디에도 쓰지 않는다. Claude Code 에 게이트웨이 설정이 없으면 `kedovi start` 가 저장한 주소와 키 환경변수로 잇는다. 게이트웨이에 새 모델이 올라오면 `kedovi ai refresh`.

확인한 동작 (2026-09-30, Claude Code 2.1.284 · Codex 0.158, 게이트웨이 1곳): Claude Code 는 게이트웨이로 GPT 를 메인 · 하위 에이전트(읽기 · 수정 · 명령 실행)로 정상 실행하고 추론 강도도 넘긴다. Codex 안에서 Claude 모델은 도구 호출이 끊기거나 오류가 나서 쓰지 않는다 (Codex 의 Claude 역할은 계속 위임).

## 선택 · 변경

| 언제 | 누가 | 무엇을 | 저장 위치 |
|---|---|---|---|
| `kedovi init` | 리더 | 팀 기본 프로필 · 메인(리드) 모델 | `workspace.json` 의 `agents.profile` · `agents.main` (팀 공유) |
| `kedovi install` · `kedovi agent` | 팀원 | 묻지 않는다. 팀 프로필을 따른다 | |
| 요금제가 팀보다 빠듯할 때 | 팀원 | `kedovi models profile` (화면에서 고른다. 인자 `rich\|standard\|lean\|team`, `team` = 되돌리기) → 내 프로필. **팀과 같거나 낮은 것만** | `.agents/local.json` (이 PC 만) |
| 팀원이 더 높은 프로필을 써도 될 때 | 리더 | `kedovi models allow-higher on` | `workspace.json` 의 `agents.allowHigherProfile` |
| Codex 웹 검색을 끌 때 | 리더 | `kedovi start` 는 Codex 에 `--search` 를 기본으로 붙인다 (흔한 방식 확인 · 근거 검색용). 끄려면 `"webSearch": false` | `workspace.json` 의 `agents.webSearch` |
| 언제든 | 누구나 | `kedovi models` → 프로필 바꾸기 · 역할별로 한 번에 고르기 | 범위를 팀 또는 이 PC 로 고른다 |

개인 값은 팀 값을 넘지 않는다. 팀보다 높은 이 PC 프로필은 적용하지 않고(sync 가 경고), 역할 에이전트 상한(동시 · 모두)도 팀 값 이내다.
팀과 다른 값이 적용 중이면 세션 시작 줄과 `kedovi start` 에 보인다: `모델 프로필: 이 PC 절약 (팀 표준 대신) · 되돌리기 kedovi models profile team · 상한 동시 2 · 모두 5 (팀 4 · 10)`.

**역할별로 직접 고르기**: 기준 프로필을 고른 뒤 메인 → 역할 전부 → 교차 검토 순으로 하나씩 고른다.

- "프로필대로" 를 고르면 직접 고른 값을 지운다.
- 프로필과 같은 모델을 고르면 저장하지 않는다 (프로필이 바뀌면 따라가게).
- 역할에는 상대 회사 모델(`… (Codex 위임)`)도 고를 수 있다. 메인은 실행 도구의 모델만.

**모델이 정해지는 순서** (뒤가 이긴다)

1. 프로필
2. 팀이 역할별로 직접 고른 값 (`workspace.json` 의 `agents`)
3. 이 PC 에서 직접 고른 값 (`.agents/local.json` 의 `agents`)

## 알아 두면 좋은 것

| 항목 | 내용 |
|---|---|
| 추론 강도 덮기 | 같은 자리에 `effort`. 두 도구 공통 `"effort": "max"`, 도구별 `{ "claude": "max", "codex": "xhigh" }` |
| 메인 모델 전달 | `kedovi start` 가 `--model`·`--effort`(Claude), `-m`·`-c model_reasoning_effort`(Codex)로 넘긴다. 전역 설정보다 우선 |
| 역할 에이전트 파일 | 사람마다 모델이 다를 수 있어 git 에 올리지 않고 각자 sync 가 만든다 |
| Fable 과금 | Claude Pro·표준 좌석은 첫 요청부터 사용량 크레딧, Max·프리미엄 좌석은 주간 한도 50% 까지 포함 |
| AI 게이트웨이 | 위 "AI 연결 방식". 별칭(`opus` 등)이 게이트웨이 모델로 이어져 있으면(`ANTHROPIC_DEFAULT_*_MODEL`) 별칭 그대로, 아니면 게이트웨이 모델 ID 로 바꿔 쓴다. 아래 「게이트웨이 모델 이름」 |
| 여러 repo 작업 | 리더가 계획과 repo 간 계약(API · 이벤트 필드)을 먼저 정하고, repo 마다 구현 팀원 1~2명을 동시에 띄운다. 리뷰는 관련 변경 묶음 단위, 끝에 리더가 계약 양쪽을 함께 검증한다. 한 repo 안은 백엔드 · 프론트 · 도메인 단위로 나눈다 (team 스킬) |
| 팀원 git 안전장치 | 팀원 · 하위 에이전트 · 위임 세션은 워크스페이스 루트 repo 에 git 쓰기(commit · reset · checkout · clean · stash 등)와 어디서든 push 를 못 한다 (훅 `git-guard`). `cd` 를 따라가며 실제 위치를 보고, `cd` 가 실패하면 루트에서 도는 것으로 본다. `bash x.sh` 로 부른 스크립트 안도 본다. 위치를 알 수 없으면(`$변수`) `git -C repos/<이름>` 으로 쓰게 한다. push 는 리더만 |
| 팀원 승인 질문 | 팀 모드 팀원 창에 권한 승인이 뜨면 팀원은 멈추고 리더 화면에는 보이지 않는다. 훅이 승인 대기를 적어 리더의 다음 요청 · 턴 끝에 알리고(텔레그램을 켰으면 바로 「🔐 팀원 … 승인 대기」), 사용자가 그 창에서 승인하면 풀린다 |
| 미리 허용한 조회 명령 | 승인 없이 쓰는 읽기 전용 명령: `git log · show · diff · status · blame · grep · ls-files · rev-parse`, `ls · cat · head · tail · wc · grep · rg · tree · pwd`, `kedovi docs show · refs · trace` (`.claude/settings.json` 의 `permissions.allow`, sync 가 만든다). 더 넣을 것은 팀이면 `workspace.json` 의 `claude.settings.permissions.allow`, 나만이면 `.claude/settings.local.json` |
| Codex 역할 모델 | Codex(0.158)는 역할 파일(`.codex/agents`)을 하위 에이전트에 적용하지 않는다. 개인 지침(`AGENTS.override.md`)의 역할 모델 표대로 리더가 `spawn_agent` 에 모델 · 추론 강도를 넣는다 |

### 게이트웨이 모델 이름

| 항목 | 내용 |
|---|---|
| 이름 모양 | 게이트웨이마다 다른 모양을 같은 모델로 알아본다: `claude/claude-opus-5-5` · `anthropic/Claude-Opus-5.5` · `us.anthropic.claude-opus-5-5-v1:0` · `claude-opus-5-5@날짜` · `opus-5-5` |
| 1M 창 | 1M 창 모델이면 이름 끝에 `[1m]` 을 붙여 넘긴다. Claude Code 는 모르는 이름을 200k 로 보고 일찍 압축하기 때문이다 (보낼 때는 뗀다) |
| 별칭 연결 | `ANTHROPIC_DEFAULT_*_MODEL` 값 끝에 `[1m]` 이 있어야 한다. 빠지면 `kedovi doctor` 가 알린다 |
| 목록에 없는 모델 | Claude Code 모델 환경변수(`ANTHROPIC_DEFAULT_*_MODEL` · `ANTHROPIC_MODEL` · `ANTHROPIC_SMALL_FAST_MODEL`)가 게이트웨이 목록에 없는 모델(옛 ID 등)을 가리키면 그 모델을 쓰는 도구 · 하위 에이전트가 실패한다. `kedovi doctor` 가 실패로 알리고 같은 계열 최신 모델을 고칠 값으로 보인다 (`kedovi ai gateway` · `refresh` · 세션 시작에도 알림, 설정 파일은 고치지 않음) |

## 모델 버전 관리

| 무엇 | 어떻게 |
|---|---|
| 모델 목록·추천 | 킷의 `packs/core/models.json` 한 곳 (목록 버전 · 퇴역 목록 · 모델별 확인일·출처·벤치마크). 킷에서 고쳐 push → 워크스페이스는 `kedovi upgrade` |
| 새 모델 | 킷이 새 모델을 조사해 추천을 바꾸면 킷 새 버전으로 나온다. `kedovi upgrade` 로 받는다 |
| 퇴역 모델 | sync 가 팀·개인 설정의 퇴역·퇴역 예정·목록에 없는 모델을 경고, `kedovi models --migrate` 가 일괄 교체 |
| 킷 새 버전 | `kedovi start` 가 두 가지를 알린다: npm 레지스트리에 이 PC 설치본보다 새 버전이 나왔으면 `npm i -g kedovi` (하루 한 번 확인, 2초 · 실패하면 조용히, 끄기 `KEDOVI_NO_UPDATE_CHECK=1`), 설치본이 워크스페이스보다 새로우면 `kedovi upgrade` |

## Claude · GPT 혼용

각 회사 서비스에 직접 연결하면 두 도구 모두 서브에이전트는 **자기 회사 모델만** 쓸 수 있다. 그래서 상대 회사 모델이 맡는 역할은 **그 도구에게 일을 넘긴다(위임)**. 두 도구가 공식 지원하는 비대화형 실행(`codex exec` · `claude -p`)을 쓴다. AI 게이트웨이를 쓰는 Claude Code 는 위임 없이 하위 에이전트로 바로 쓴다 (위 "AI 연결 방식").

```mermaid
flowchart LR
  subgraph CC["Claude Code 로 실행 (표준)"]
    L1["리드: Claude (opusplan)"] --> A1["분석 · 설계 · 구현<br/>서브에이전트 (Opus)"]
    L1 -->|"codex exec · 읽기"| R1["리뷰: GPT-6.2 Sol"]
    L1 --> T1["테스트: 서브에이전트 (Haiku 5.5)"]
  end
  subgraph CX["Codex 로 실행 (표준)"]
    L2["리드: GPT-6.2 Sol"] --> A2["분석 · 설계<br/>Codex 에이전트 (6.2 Sol)"]
    L2 -->|"claude -p · 쓰기"| I2["구현: Opus"]
    L2 -->|"claude -p · 읽기"| R2["리뷰: Opus"]
    L2 --> T2["테스트: Codex 에이전트 (Luna)"]
  end
```

화살표에 명령이 붙은 칸이 상대 회사 도구에게 넘기는(위임) 역할이다.

| 항목 | 내용 |
|---|---|
| 동작 | 위임 역할은 서브에이전트 파일 대신 이 PC 전용 지침(`CLAUDE.local.md` · `AGENTS.override.md`)의 **역할 위임 표**에 오른다. 리더가 `packs/core/bin/delegate.js start` 로 상대 도구를 백그라운드로 실행하고 `wait` 로 결과를 받는다 (아직이면 경과 시간 · 마지막 로그 한 줄). 위임 세션 안에서는 워크스페이스 훅이 돌지 않는다 |
| 권한 | 쓰기 역할은 워크스페이스 안 쓰기, 읽기 역할은 읽기 전용(Claude 는 읽기용 셸 `git diff` · `git show` · `git log` · `grep` 등만 돌린다). 위임받은 쪽은 커밋·push 하지 않는다 |
| 맥락 | 위임받은 쪽은 리더의 대화를 모른다. 리더가 완결된 작업 지시서(목적 · 근거 · 소유 파일 · 검증 명령)를 넘긴다 |
| Codex 가 리더일 때 | 샌드박스가 네트워크를 막아 위임 명령만 **샌드박스 밖 실행을 승인**한다. 메인 세션의 네트워크는 열지 않는다 |
| 필요한 것 | 두 도구 모두 설치·로그인, 비용은 각 구독. 상대 도구가 없는 PC 는 같은 회사 대체 모델로 바뀌고 sync 가 알린다 |
| 사용량 한도(429) | 결과 머리에 「상대 도구로 다시: …」 명령 한 줄이 나온다. 같은 지시서(`task.md`)로 다른 도구에 맡긴다 |

**교차 검토** (`cross-review` 스킬): 변경을 상대 회사 모델에게 읽기 전용으로 검토받아 두 의견을 대조한다. 모델은 `kedovi models` 의 "교차 검토 모델".

## 리뷰 모드

| 모드 | 언제 | 진행 |
|---|---|---|
| 단일 (기본) | 평소 | 리뷰어 하나 (다른 회사 모델이 있으면 그것) |
| 교차 | 「교차 리뷰」 라고 할 때. 변경이 크거나 위험 영역(인증 · 권한 · 결제 · DB 스키마 · 데이터 삭제 · 보안 설정)이면 에이전트가 한 줄로 권한다 | 단일 리뷰 뒤 다른 회사 상위 모델이 두 가지를 따로 한다: ① 1차 지적 반박(누가 썼는지 지움) ② 1차를 보지 않은 독립 리뷰 |
| 토론 | 「토론 리뷰」 라고 할 때만 | 서로 다른 회사 모델 셋이 따로 리뷰 → 이름 지운 지적에 반박 한 차례 → 증거 판정 |

- **판정은 증거로 한다.** 반박되지 않은 지적은 실패하는 시험이나 재현 명령을 실제로 돌린다. 증거가 있으면 확정, 반박되면 기각, 둘 다 없으면 사람 확인. 다수결 · 만장일치로 정하지 않는다. 재현용 시험은 커밋하지 않는다.
- **세 번째 회사**: Antigravity CLI(`agy`, Gemini CLI 의 후속, 2026-05). 설치(`curl -fsSL https://antigravity.google/cli/install.sh | bash`) · 로그인(`agy`, 개인 Google 계정 무료 · Pro · Ultra 또는 Gemini API 키)한 PC 에서 패널에 든다. 이 킷에서 실제 실행은 아직 확인 전이라 읽기 전용으로만 쓴다. 끝난 뒤 파일 상태가 바뀌었으면 그 보고를 버린다. 없으면 두 회사로 하고 그렇게 알린다.

> 근거: 같은 모델 2회보다 다른 회사 모델을 섞을 때 더 많이 찾는다 (56.7% 대 42.7%, [arXiv 2610.01471](https://arxiv.org/html/2610.01471)). 반박을 1 · 2 · 3차례로 늘리면 정밀도가 96 → 87 → 81 로 떨어진다 ([VulTrial, arXiv 2505.10961](https://arxiv.org/html/2505.10961v2)). 누가 썼는지 지우면 맞던 답이 뒤집히는 비율이 64% 준다 ([arXiv 2510.07517](https://arxiv.org/html/2510.07517v4)). 만장일치로 인정한 가짜 지적을 시험 하나가 걸러 냈다 ([arXiv 2604.19049](https://arxiv.org/html/2604.19049v1)). 두 번째 회사 모델에서 효과가 가장 크고 그 뒤는 줄어든다 ([Zenodo 20519585](https://zenodo.org/records/20519585)). Gemini CLI → Antigravity CLI: [Google Developers Blog](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/)

## 토론 모드

평소 리뷰는 다른 회사 모델 하나가 본다. 사용자가 "토론해줘" 라고 하거나 결과가 미덥다는 말("마음에 안 들어" · "맞아?" · "다시 봐")을 하면, 에이전트가 토론을 제안하고 확인받은 뒤 여러 모델(2~4개, 다른 회사 모델 포함: Claude · GPT · Gemini(agy))이 같은 문제를 본다. 코드 리뷰 · 설계 · 요구 · 문서 · 원인 분석 어떤 작업이든 된다 (`debate` 스킬).

```mermaid
flowchart LR
  A["평소: 모델 1개"] -->|"토론해줘 · 결과가 미덥다"| B["1차: 따로 보기<br/>모델마다 주장 · 근거"]
  B --> C["2차: 서로 판정<br/>이름을 가린 주장 목록에 동의 · 반대 + 놓친 것"]
  C -->|"갈린 것만 (리뷰 밖 작업)"| D["3차: 다시 판정"]
  C --> E["리더가 증거로 판정 · 보고<br/>실패하는 시험 · 재현"]
  D --> E
```

| 항목 | 내용 |
|---|---|
| 패널 고르기 | 이 PC 에서 쓸 수 있는 모델(설치된 CLI · `kedovi ai` 설정 · 로그인 요금제) 중 작업에 맞는 것을 에이전트가 고른다. 다른 회사 모델을 꼭 넣고, 작업 강점(코드 = 코딩 점수, 설계 = 추론, 문서 = 언어)을 보고, 가장 비싼 급은 하나만. 목록: `kedovi debate models --task code` |
| 판정 | 근거(코드 위치 · 확인한 내용) 없는 동의 · 반대는 보류로 센다. 누가 냈는지 가려 자기 주장 편들기를 줄인다 |
| 결과 | 합의 · 갈림(양쪽 근거) · 기각 · 한 모델만. 리더가 발견마다 직접 확인해 판정하고, 갈린 것은 근거를 놓고 정하거나 사용자에게 묻는다 |
| 실패 | 사용량 한도 · 로그인으로 빠진 모델은 다른 모델로 대신하지 않고 「빠진 모델」로 적는다. 2개 미만이면 멈춘다 |
| Codex 가 리더일 때 | 샌드박스가 네트워크를 막아 토론 시작이 멈춘다. 시작 명령만 샌드박스 밖 실행을 승인하면 된다 (기다리기 · 진행 보기는 안에서 된다) |
| 회차 | 리뷰는 기본 2회(따로 보기 + 반박 한 차례), 설계 · 문서 등은 3회. `--rounds` 로 2~4 |
| 비용 | 모델 수 × 회차라 보통 평소 리뷰의 5~7배. 요청할 때만 돈다. 읽기 전용이다 |
| 보기 | 리더가 회차마다 채팅에 중계한다 (모델별 주장 수 · 합의 · 갈림과 누가 어느 쪽인지). 자세히 보려면 다른 터미널에서 `kedovi debate watch [id]`: 모델이 끝날 때마다 주장 · 판정 · 근거가 붙는다. 목록 `kedovi debate list` · 상태 `kedovi debate status [id]` |

> 근거: 같은 모델끼리의 토론은 비슷한 답으로 다수결이 되고, 다른 회사 모델을 섞을 때 정확도가 오른다 ([arXiv 2502.08788](https://arxiv.org/abs/2502.08788v3) · [2410.12853](https://arxiv.org/abs/2410.12853v1) · [2601.05746](https://arxiv.org/abs/2601.05746)). 진행 방식은 공개 프로젝트를 참고했다: 따로 답한 뒤 이름을 가려 서로 평가(karpathy/llm-council), 모두 동의할 때까지 비판하고 근거 없는 동의를 다시 묻기(spec-debate), 빠진 모델 기록(claude-octopus).
