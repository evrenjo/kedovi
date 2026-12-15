# 업무 흐름

팀 리더(워크스페이스를 만드는 사람)와 팀원(합류하는 사람)이 **무엇을 고르고, 그 선택이 어디에 저장되는지**를 처음부터 끝까지 그린다.
화면의 질문 문구는 실제 선택 화면과 같다.

> 이 문서는 선택 화면·명령과 한 쌍이다. 질문·선택지·저장 위치를 바꾸면 같은 커밋에서 고친다.
> `npm test` 가 코드의 질문 문구와 명령이 이 문서에 모두 있는지 검사한다.

## 1. 전체 그림

```mermaid
flowchart TD
    A["설치 (PC 마다 1번)<br/>npm i -g kedovi"] --> B{"누구인가"}
    B -->|"팀 리더 (새로 만든다)"| D["kedovi init<br/>(3절) 프로젝트명 · repo → 첫 커밋"]
    D --> E["팀과 나눌 때: kedovi remote add &lt;주소&gt;<br/>(origin 추가 · push)"]
    B -->|"팀원 (합류한다)"| F["워크스페이스 repo clone"]
    F --> G["kedovi install<br/>(6절)"]
    E --> H["kedovi start<br/>(7절) 매일 · 처음엔 방향 인터뷰"]
    G --> H
    H --> I["작업 · 인계 (handoffs/)"]
    I -->|"바꿀 것이 생기면"| J["kedovi models · agent · detect · upgrade<br/>(8절)"]
    J --> H
```

## 2. 설치 (PC 마다 1번)

```mermaid
flowchart TD
    A["Node.js 설치"] --> B["npm i -g kedovi<br/>(사내 레지스트리면 registry 설정 · npm login 먼저)"]
    B --> C["kedovi --version 으로 확인"]
    C --> D{"에이전트 도구가 있는가"}
    D -->|"없음"| E["Claude Code 또는 Codex 설치<br/>(Codex 앱만 있어도 앱이 받은 CLI 를 찾는다)"]
    D -->|"있음"| F["끝"]
    E --> F
    G["킷 새 버전이 나오면"] --> B
```

- 명령과 확인 순서는 [설치](../README.md#설치-pc-마다-1번) 한 곳에 있다. 새 버전은 같은 설치 명령을 다시 실행한다.
- AI 게이트웨이(여러 회사 모델을 한 주소로 주는 서버)를 쓰면 init·install 의 "AI 연결 방식" 에서 고른다. 킷이 이 PC 설정에서 찾아 모델 목록을 조회한다 (5절). 키 값은 저장하지 않는다.
  팀 설정(workspace.json)에서 온 게이트웨이는 https(또는 이 PC 안 주소)여야 하고, `kedovi start` 가 처음 한 번 "팀 설정(workspace.json)의 게이트웨이로 키를 보낼까요?" 를 묻는다 (처음 보는 주소면 아니오). 승인은 이 PC(`.agents/local.json`)에 남는다. 공유 파일 한 줄 수정으로 키가 다른 서버로 가지 않게 하려는 것이다.
  연결 방식을 정하지 않은 워크스페이스는 서비스 직접으로 본다. 이 PC 의 Claude Code 가 게이트웨이로 이어져 있으면 `kedovi ai show` · `kedovi doctor` 가 그 주소를 알리고 `kedovi ai gateway` 로 맞추라고 한다.

## 3. 팀 리더 (`kedovi init`)

빈 폴더(또는 막 clone 한 repo)에서 실행한다. 묻는 것은 프로젝트명과 repo 뿐이다. **프로젝트 유형 · 진행 방식은 묻지 않는다**: 첫 `kedovi start` 의 방향 인터뷰(7절)가 정한다.
**Esc = 이전 질문** (워크스페이스를 만든 뒤의 스택 · 에이전트 질문도 같다), 첫 질문에서 Esc 는 취소, Ctrl+C 는 전체 취소.
"이대로 만들까요?" 에서 예를 누르기 전에는 아무것도 만들지 않는다.

```mermaid
flowchart TD
    S(["kedovi init"]) --> IN{"지금 폴더가 워크스페이스 안?"}
    IN -->|"예"| STOP(["멈춤: 유형 바꾸기는 그 워크스페이스에서 kedovi type"])
    IN -->|"아니오"| N["프로젝트명<br/>영문 소문자와 -"]
    N --> K{"repo 등록: 종류<br/>코드 · 참고 자료 (레거시) · 기존 기획 repo 연결 · 없음(처음만)"}
    K -->|"없음"| H
    K --> M["방식 → 값<br/>clone (git 주소) · 기존 로컬 폴더 · 새로 만들기 (코드만)"]
    M --> AD{"repo 등록<br/>추가 (기본) · 확정"}
    AD -->|"추가"| K
    AD -->|"확정"| H{"주소만으로 GitHub·GitLab 을<br/>모르는 호스트가 있는가"}
    H -->|"있음"| H1["&lt;호스트&gt; 의 협업 도구<br/>GitLab · GitHub · 기타·없음"]
    H -->|"없음"| GQ
    H1 --> GQ{"repo 3개 이상이고 주소 경로 · 이름 앞부분이<br/>두 repo 이상 겹치는가"}
    GQ -->|"예"| GP["repo 폴더 묶기<br/>주소 경로 기준 · 이름 앞부분 기준 · 묶지 않음<br/>→ repos/&lt;그룹&gt;/&lt;이름&gt;"]
    GQ -->|"아니오"| OK
    GP --> OK{"이대로 만들까요?"}
    OK -->|"아니오"| X(["만들지 않고 끝"])
    OK -->|"예"| MK["워크스페이스 생성 · repo clone<br/>스택 자동 감지<br/>workspace.json: 유형 new (임시) · 분야 web (임시) · 진행 방식 기능 단위 · onboarded false"]
    MK --> RF{"clone 하지 못한 repo 가 있는가"}
    RF -->|"있음"| RA{"받지 못한 repo n개를 지금 다시 받을까요?<br/>(git clone 그대로, 인증을 물으면 입력 · 아니오면 나중에 kedovi install)"}
    RA --> ST
    RF -->|"없음"| ST["스택 확인 (4절)"]
    ST --> AG["쓰는 AI · 팀 기본 모델 프로필 · 메인(리드) 모델 · 이 PC 의 실행 인자 (5절)"]
    AG --> CM["첫 커밋: chore: init workspace<br/>(git init 이 필요하면 먼저. 원격 · push 없음)"]
    CM --> END(["repo 상태 표 → 다음: kedovi start (방향 인터뷰)<br/>팀과 나누기: kedovi remote add &lt;주소&gt;"])
```

- repo 는 하나씩 등록한다: **종류**(코드 · 참고 자료(레거시) · 기존 기획 repo 연결)를 고른 뒤 **방식**을 고르고 값을 넣는다: **clone**(git 주소) · **기존 로컬 폴더**(경로, `repos/<이름>` 에 링크. 원격 없이 로컬에서만 커밋하는 repo 도 됨, `~` 가능) · **새로 만들기**(이름, `repos/<이름>` 에 git init. 코드만).
- 등록할 때마다 「추가」 가 기본이다. 다 넣었으면 「확정」 을 직접 고른다. 아직 repo 가 없으면 첫 종류 선택에서 「없음」 (나중에 `kedovi repo add`). 같은 주소 · 이름은 다시 넣지 못한다. Esc 는 한 단계 앞(값 → 방식 → 종류), 「추가 · 확정」 에서 Esc 는 마지막 등록을 지운다.
- 이슈 repo 는 init 에서 묻지 않는다. 이미 이슈 repo 를 쓰는 옛 워크스페이스는 그대로 동작한다 (`kedovi repo add --kind issues`).
- init 은 원격을 붙이지 않는다. 첫 커밋까지만 하고, 팀과 나눌 때 `kedovi remote add <주소>` 로 origin 을 붙이고 push 한다 (아래 「원격 연결」).
- 킷의 clone 은 인증을 묻지 않게 막고 돈다 (진행 표시 뒤에서 멈추지 않게). 그래서 직접 `git clone` 하면 인증을 물어 받아지는 repo 가 빠질 수 있다. 생성 직후 받지 못한 repo 를 보이고 인증을 물을 수 있는 `git clone` 으로 다시 받을지 묻는다.
- 그래도 빠진 repo 는 끝 화면의 repo 상태 표에 이유와 함께 남는다. 다시 받기는 `kedovi install` (있는 repo 는 건너뛴다. `kedovi sync` 는 받지 않는다).
- 유형 · 진행 방식은 방향 인터뷰가 `kedovi type <유형>` · `kedovi approach <방식>` 으로 정한다. 분석·설계를 끝낸 같은 팀이 구축 · 고도화로 넘어갈 때도 새 워크스페이스를 만들지 않고 그 워크스페이스에서 `kedovi type <유형>` (팀장) 으로 바꾼다. 지난 로드맵은 PLAN.md 아래에 남는다.
- 분석·설계 워크스페이스의 산출물 repo 를 참고하려면 「기존 기획 repo 연결」 로 그 repo 를 넣는다 (로컬에만 있으면 기존 로컬 폴더). 원격 없는 repo 를 로컬 폴더로 넣으면 두 워크스페이스가 링크로 같은 파일을 쓴다. 기획 repo 의 커밋 훅과 문서 사이트(`kedovi docs build`)는 원래 워크스페이스 것을 쓴다.
- 킷이 넣은 규칙 확인은 init 에서 묻지 않는다. 방향 인터뷰의 마지막 주제가 `kedovi rules` 로 확인한다.

### 원격 연결 (`kedovi remote add`)

```mermaid
flowchart TD
    R(["kedovi remote add &lt;주소&gt; [--yes] [--no-push]"]) --> E{"origin 이 이미 있는가"}
    E -->|"다른 주소"| EX(["멈춤: git remote set-url origin 으로 직접"])
    E -->|"없음 · 같은 주소"| V{"공개 repo 인가<br/>(로그인 없이 받아지면 공개)"}
    V -->|"공개"| VQ{"공개 repo 입니다. 그래도 워크스페이스 repo 로 쓸까요?<br/>(기본 아니오 · 화면 없으면 --yes 필요)"}
    VQ -->|"아니오"| VN(["붙이지 않음"])
    VQ -->|"예"| AO
    V -->|"비공개 · 모름 · 로컬 폴더"| AO["origin 추가 · 호스트 판별 (GitLab · GitHub · 기타)<br/>커밋이 없으면 첫 커밋"]
    AO --> PQ{"지금 push 할까요?<br/>(화면에서만 묻는다 · --yes 면 바로 · --no-push 면 하지 않음)"}
    PQ -->|"예"| PU["git push -u origin HEAD"]
    PQ -->|"아니오"| NX
    PU --> NX["다음 안내: 팀원 clone → kedovi install · 계정 확인 kedovi team whoami --refresh"]
    NX --> SC["문서 사이트 연결 (docs-site/ 가 있을 때)<br/>Pages CI 파일 · Pages 주소(workspace.json project.pagesUrl)"]
    SC --> SH{"호스트"}
    SH -->|"GitLab + 토큰(권한 api)"| GA["파이프라인 트리거 + 웹훅(이슈 · 댓글) 을 API 로 만듦"]
    SH -->|"GitLab, 토큰 없음 · 모르는 호스트"| GM["손으로 하는 법 안내<br/>(트리거 토큰 → 웹훅 주소 · 이벤트)"]
    SH -->|"GitHub"| GH["pages.yml 이 이슈 · 댓글 · Discussions 이벤트에도 돎"]
    GA --> TK(["CI 변수 KEDOVI_SITE_TOKEN (read_api) 안내<br/>다시 하기: kedovi remote setup"])
    GM --> TK
    GH --> TK
```

- 워크스페이스 repo 는 작업 기록(`handoffs/`) · `workspace.json` 이 올라가므로 비공개로 둔다. 공개 repo 면 한 번 더 묻고, `kedovi doctor` 도 공개면 ⚠ 로 알린다. 워크스페이스 커밋 훅은 올리려는 파일에 비밀값 모양(키 · 토큰 · 개인키)이 있으면 커밋을 막는다.
- 채팅에서도 된다: 「원격 붙여줘 &lt;주소&gt;」 → 에이전트가 `kedovi remote add <주소> --yes` 를 실행한다.
- 문서 사이트 연결만 다시 하려면(토큰을 넣은 뒤 등) `kedovi remote setup`. 토큰 값은 어디에도 찍지 않는다. 자세히는 [문서 사이트](docs-site.md) 「원격 연결」.

## 4. 스택 확인 (init · `kedovi detect`)

코드 repo 마다 한 번씩 묻는다. 감지가 맞으면 한 화면으로 끝난다.

```mermaid
flowchart TD
    R(["repos/&lt;이름&gt; 스택"]) --> Q{"감지 결과가 있는가"}
    Q -->|"있음"| V{"맞음 · 고치기 · 건너뛰기"}
    V -->|"맞음"| SAVE
    V -->|"건너뛰기"| NONE["스택 없이 공통 규칙만"]
    V -->|"고치기"| W1
    Q -->|"없음"| W1{"repos/&lt;이름&gt; 은(는) 무엇인가요?"}
    W1 -->|"서버"| F1["서버 프레임워크"]
    W1 -->|"클라이언트"| K["클라이언트 종류<br/>웹·데스크톱·모바일·워치·TV (여러 개)"]
    W1 -->|"서버 + 클라이언트"| K
    W1 -->|"인프라만"| IF
    W1 -->|"건너뛰기"| NONE
    K -->|"서버 + 클라이언트"| F1
    K -->|"클라이언트"| F2["&lt;층&gt; 프레임워크<br/>(고른 클라이언트 종류마다)"]
    F1 -->|"서버 + 클라이언트"| F2
    F1 -->|"서버"| IF
    F2 --> IF["배포·인프라 도구<br/>Docker·Kubernetes·Terraform·Ansible (없으면 Enter)"]
    IF --> SUB["&lt;프레임워크&gt; 세부 (세부가 있는 것만)"]
    SUB --> DQ{"서버가 있는가"}
    DQ -->|"예"| DB["쓰는 DB"]
    DQ -->|"아니오"| SAVE
    DB --> SAVE["workspace.json repos[].stacks · stackPaths 저장<br/>→ AGENTS.md repo 별 규칙 갱신"]
    NONE --> SAVE
```

- 프레임워크·인프라 도구·세부·DB 는 여러 개를 고를 수 있고, 없거나 모르면 Enter 로 건너뛴다. 인프라 도구(Dockerfile · 매니페스트 · IaC)는 서버 · 클라이언트 repo 에도 함께 있을 수 있어 건너뛰기가 아니면 묻는다.
- 멀티모듈 repo 는 스택마다 모듈 경로(`api/`, `client/`)가 붙는다.
- 사내 라이브러리를 거쳐 못 잡는 스택은 `kedovi detect --hint <스택> --contains <정규식>`.

## 5. AI 연결 방식과 모델 프로필

연결 방식은 init(팀 리더)과 install·`kedovi agent`(팀원·개인)에서 묻고, 사람마다 다르므로(구독·게이트웨이) **이 PC 에만** 저장한다.
직접 연결이면 고른 회사마다 **요금제**를 묻는다. 요금제는 여유도(빠듯 · 넉넉 · 종량)로 바뀌어 자동 팀 구성에서 리더가 회사별로 모델을 나누는 기준이 된다. 이 PC 로그인 정보(`~/.claude.json` · `~/.codex/auth.json`)의 요금제를 미리 골라 두고, 나중에 로그인 값이 저장한 값과 달라지면 sync 가 알린다. 게이트웨이는 종량으로 본다. 화면 없이: `kedovi ai plan claude|gpt <요금제> [--team]`.
모델 프로필과 메인(리드) 모델은 init 에서만 묻는다(팀 기본값, 메인은 `workspace.json` `agents.main`). 프로필을 고른 뒤 메인만 따로 올릴 수 있다(예: 표준 + 메인 Opus). 팀원의 이 PC 프로필은 `kedovi models profile <이름>` 으로만 두고, 팀과 같거나 낮은 것만 적용된다.

```mermaid
flowchart TD
    S{"쓰는 AI"} -->|"Claude 만 · GPT 만 · Claude + GPT"| PL{"Claude 요금제 → ChatGPT 요금제<br/>(고른 회사마다 차례로. 이 PC 로그인 정보의 요금제를 미리 골라 둠)"}
    PL -->|"Pro · Max · Ultra · Team 좌석 · Enterprise · API 키<br/>Free · Go · Plus · Business · Pro · Enterprise · API 키"| T
    S -->|"AI 게이트웨이"| G1{"게이트웨이"}
    G1 -->|"이 PC 설정에서 찾음"| G3["모델 목록 조회 (GET /v1/models)<br/>Claude · GPT · 기타로 묶어 보여 줌"]
    G1 -->|"직접 입력"| G2["게이트웨이 주소 → 키가 든 환경변수 이름"]
    G2 --> G3
    G3 --> GM{"메인 모델<br/>(두 회사 모델이 있을 때)"}
    GM --> T
    T["시작 도구 · 역할 구성 자동: Claude 있음 = Claude Code, GPT 만 = Codex<br/>두 회사 = 섞기, 한 회사 = 한 회사 모델만 (단일 모델은 kedovi ai compose single)"] --> P{"팀 기본 모델 프로필<br/>(init 에서만. install·agent 는 건너뛴다)"}
    P -->|"최고 · 표준 · 절약"| MM{"메인(리드) 모델 (init 에서만)<br/>프로필대로 · 목록 · 직접 입력<br/>예: 표준 프로필 + 메인만 Opus"}
    MM --> SV
    P -->|"역할별로 직접 고르기"| B["기준 프로필 → 역할마다 모델<br/>(목록 · 프로필대로 · 직접 입력, Esc 는 앞 역할로)"]
    B --> SV
    SV["저장: 연결 방식 = .agents/local.json agents.access<br/>프로필 · 메인 모델 = workspace.json(init)"] --> ARG{"&lt;명령&gt; 에 항상 붙일 인자<br/>(이 PC 전용)"}
    ARG -->|"자주 쓰는 조합: 없음 · 계획 먼저 · 파일 수정은 자동"| SYNC
    ARG -->|"확인 없이 실행 · 계획 먼저, 승인 뒤엔 확인 없이"| RISK{"권한 확인 없이 실행할까요?<br/>(기본 아니오 · 아니오면 인자 고르기로)"}
    RISK -->|"예"| SYNC
    ARG -->|"직접 입력"| ARGI["&lt;명령&gt; 에 붙일 인자 직접 입력<br/>(확인을 끄는 인자면 위 질문)"]
    ARGI --> SYNC
    SYNC["sync: 역할 에이전트 파일 · 개인 지침(역할 상한 · 팀 구성(역할 · 모델 메뉴) · 위임 표)을 이 PC 값으로"]
```

| 구성 | 역할 모델 |
|---|---|
| 두 회사 모델 섞기 | 아래 표 그대로. 리뷰·테스트 등을 다른 회사 모델이 맡는다 |
| 한 회사 모델만 | 다른 회사 칸은 같은 회사 대체 모델(`fallback`)로. 교차 검토는 쓰지 않는다 |
| 단일 모델 | 모든 역할이 메인 모델. 역할 에이전트는 그대로 불러 대화 context 를 아낀다 |

구성은 "쓰는 AI" 에서 자동으로 정해진다 (두 회사 = 섞기, 한 회사 = 한 회사 모델만). 단일 모델은 `kedovi ai compose single`.

다른 회사 모델을 쓰는 방법은 연결 방식에 따라 다르다.

| 연결 | Claude Code 세션의 GPT 역할 | Codex 세션의 Claude 역할 |
|---|---|---|
| AI 서비스 직접 | 역할 위임 도구로 Codex 에 위임 | 역할 위임 도구로 Claude Code 에 위임 |
| AI 게이트웨이 | **하위 에이전트로 바로** (역할 파일 모델 = 게이트웨이 모델 ID). GPT 를 메인으로도 쓸 수 있다 | 위임 (Codex 안에서 Claude 모델은 도구 호출이 끊겨 쓰지 않는다) |

Codex 는 역할 파일(`.codex/agents`)을 하위 에이전트에 적용하지 않아서(0.158 확인), 개인 지침의 「팀 구성」 표(자동이면 리더가 고른 모델)대로 리더가 `spawn_agent` 에 모델·추론 강도를 넣는다.

팀 구성 모드는 새 워크스페이스가 **자동**(리더가 작업마다 역할 · 등급 · 모델을 골라 구성을 한 줄로 알리고 시작), `agents.mode` 가 없는 옛 워크스페이스가 **고정**(프로필대로)이다. `kedovi team-mode` 로 바꾼다.

진행 방식은 새 워크스페이스가 유형마다 정해진다 (신규 구축은 init 에서 MVP · 워터폴, 운영·고도화는 이슈형 · 스프린트 · 전체 중 고른다): 신규 · 운영·고도화 = **MVP · 스프린트**(기능 단위 스프린트. 끝까지 동작하는 최소 기능부터 만들고 나머지는 백로그, 스프린트마다 데모 · 회고하며 하나씩 붙임), 차세대 · 분석·설계 = **워터폴 · 전체**(전체 범위를 설계한 뒤 구축). 신규 구축은 두 방식 모두 첫 단계가 「아이디어 · 전체 그림」(무엇을 왜 만드는지 대화 → 기능 지도 → MVP 범위, 건너뛸 수 있음)이다. `project.approach` 가 없는 옛 워크스페이스는 전체처럼 동작하고, `kedovi upgrade` 가 고르는 법을 알린다. `kedovi approach` 로 바꾼다. 이슈마다 운영에 반영하는 운영 · 유지보수는 **이슈형**(단계 대신 이슈 보드)이다.
프로필 선택 화면은 시작 도구와 연결 방식을 반영한 표를 보여 준다.
역할 에이전트 상한은 프로필마다 정해져 있다: 메인이 직접 부르는 동시 · 요청당 모두 · 작업 리더 동시 × 리더당 팀원 동시 (절약 2 · 6 · 1×2, 표준 4 · 15 · 3×2, 최고 6 · 30 · 4×3). 이 PC 의 Claude 요금제 여유도가 리더 · 팀원 · 모두를 더 낮춘다 (빠듯 1×2 · 6, Max 2×2 · 10, 넉넉 3×2 · 15, Ultra · 종량 4×3 · 30). `workspace.json`·`.agents/local.json` 의 `agents.limits` 로 바꾼다. 이 PC 값은 팀 값보다 낮게만 적용된다.

서로 독립인 작업 단위가 2개 이상이면 메인 → 작업 리더(`lead`, 단위마다) → 팀원 세 층으로 나눠 함께 돌린다 (Claude Code. Codex 는 2층). 같은 repo 를 여러 리더가 고치면 리더마다 작업 폴더(`kedovi worktree`)를 준다. 자세한 구성은 [팀 에이전트와 모델](team-models.md).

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

괄호는 추론 강도(effort). 없으면 역할 정의(`packs/core/agents/*.md`)의 값. 메인의 추론 강도는 `kedovi start` 가 넘긴다 (Claude `--effort`, Codex `-c model_reasoning_effort`).

모델이 정해지는 순서: **프로필 → 팀이 역할별로 직접 고른 값 → 이 PC 에서 직접 고른 값.**
이 PC 프로필은 팀과 같거나 낮은 것만 적용한다 (높은 것은 리더가 `kedovi models allow-higher on` 으로 허용). 상한은 팀 값 이내.

> 참고: 모델 목록 원본은 `packs/core/models.json`
팀과 다른 값이 적용 중이면 세션 시작 줄과 `kedovi start` 에 `모델 프로필: 이 PC 절약 (팀 표준 대신) · 되돌리기 kedovi models profile team · 상한 동시 2 · 모두 5 (팀 4 · 10)` 로 보인다.

## 6. 팀원 (`kedovi install`)

```mermaid
flowchart TD
    S(["워크스페이스 repo clone → kedovi install"]) --> R["repos/ 채우기<br/>remote 는 clone · path 는 링크<br/>local(원격 없음)은 건너뜀: 아직 원격 없음"]
    R --> F{"clone 실패?"}
    F -->|"인증 필요"| FA["이 호스트의 git 인증을 설정하고 다시 kedovi install"]
    F -->|"성공"| D["스택 감지 결과 표시"]
    D --> HK["git 훅 등록<br/>core.hooksPath = .githooks"]
    HK --> SY["sync: AGENTS.md · CLAUDE.md · .claude · .codex · .agents 생성<br/>repos/* 에 commit-msg 훅 (AI 서명 제거)"]
    SY --> Q{"이 PC 에 연결 방식이 정해졌나"}
    Q -->|"아니오 (처음)"| AG["AI 연결 방식 · 항상 붙일 인자 (5절)"]
    Q -->|"예"| PQ
    AG --> PQ{"이 PC 에 응답 언어 · 대화 스타일이 있나"}
    PQ -->|"없음"| PL["응답 언어 (한국어 · English)<br/>대화 스타일 (학습 · 일반 · 전문가)"]
    PL --> PM{"Claude Code 이고 claude-mermaid 가 없음 (처음 한 번)"}
    PM -->|"예"| PMQ["그림을 브라우저로 띄우는 claude-mermaid 플러그인을 설치할까요?<br/>(기본 아니오 · 없으면 텍스트 그림)"]
    PM -->|"아니오"| RP
    PMQ --> RP
    RP{"Claude Code 이고 요청작업 패널을 아직 안 정함"}
    RP -->|"예"| RPQ["요청작업 패널을 켤까요?<br/>(기본 예 · Claude Code 플러그인, 설치 없음)"]
    RP -->|"아니오"| J
    RPQ --> J
    PQ -->|"있음"| PM
    J{"원격에 내 합류 기록이 있나"}
    J -->|"없음"| JQ{"팀에 합류 기록을 올릴까요?"}
    JQ -->|"예"| JP["handoffs/&lt;id&gt;/.account 를 워크스페이스 repo 에 push<br/>→ 팀 현황에 합류함"]
    JQ -->|"아니오"| E
    J -->|"있음"| E
    JP --> E(["다음: kedovi start"])
```

## 7. 매일 (`kedovi start`)

시작하면 브리핑이 나온다: 프로젝트 · 로드맵(완료 n/N · 지금 단계 · 다음 한 줄 + 단계 흐름도 + 지금 단계 표) · 참고 자료 상태(기획·레거시·이슈 repo 가 비어 있는지) · 공지(워크스페이스 루트 `NOTICE.md`, 있을 때) · 마지막 핸드오프 · 미완 작업(진행 중 작업의 완료 조건) · 내 TODO(사용자가 등록한 것). 처음이면 시작 안내.
`--no-brief` 나 `.agents/local.json` 의 `brief: false` 로 끈다 (훅도 조용해진다).

> 참고: 본문은 세션 시작 훅이 컨텍스트로 넘기고 첫 메시지는 "세션 브리핑" 한 줄이라 화면에 전문이 찍히지 않는다.

**문서 사이트**: 만든 문서 사이트가 있으면 `kedovi start` 가 이 PC 에서 백그라운드로 띄우고(이미 떠 있으면 그대로) 브리핑에 `문서 사이트: http://localhost:<포트>/` 한 줄을 넣는다 (Pages 주소를 알면 함께). 사이트가 없으면 아무 말도 하지 않는다. 서버 상태는 `.agents/status/site-server.json`.

**첫 시작의 계정**: 팀이 있는 워크스페이스는 이 PC 사용자를 한 번 확인한다. 원격에서 저장소 계정을 읽으면 그대로 쓰고, 못 읽으면(원격이 없는 새 워크스페이스 포함) 「아이디」 와 「이름」 을 묻는다 (git · GitLab 에서 쓰는 아이디와 같게 적으면 커밋 · 이슈 · 담당 repo 추적이 쉽다). `.agents/local.json` 의 `me` 에 저장하고 다시 묻지 않는다. 원격이 없고 init 이 git user.name 으로 적은 팀장이 이 사람이면 그 자리를 적은 아이디 · 이름으로 바꾼다.

**방향 인터뷰** (`kickoff` 스킬): 새 워크스페이스(`workspace.json` 의 `project.onboarded` 가 `false`)에서 팀장이 처음 시작하면 세션 시작 훅이 인터뷰를 먼저 하라고 넣는다. 한 번에 한 질문(주제 n/7): 무엇 · 누가 쓰나 → 유형(새로 · 운영 중 · 이전 → `kedovi type`) → 분야(웹 · 앱 · 게임 · 웨어러블 · 장치 · IoT → `kedovi domain`) → 기존 자료 위치 → 첫 기능 목록 · 마일스톤 → 개발 표준 · 스택 → 규칙 켜고 끄기(`kedovi rules`). 결과는 `docs-site/개요.md` · `docs-site/설계/` 의 요구사항 · 아키텍처 · 개발표준 초안 · `docs-site/기능/NNN-이름.md` (머리에 번호 · 이름 · 마일스톤 · 단계, 분야별 기능 문서 틀). 유형 · 분야를 정하면 그 프로필의 빈 쪽이 `docs-site/` 에 생긴다 ([문서 사이트](docs-site.md) 「유형 · 분야 프로필」). 사이트를 다시 만들고 `kedovi kickoff done` 으로 끝낸다. 필드가 없는 옛 워크스페이스는 인터뷰를 하지 않는다 (하려면 `kedovi kickoff again`).

지난 대화를 이어서 하려면 `kedovi start -c`(마지막 대화) · `kedovi start -r <세션 ID>`(`/exit` 때 나온 ID) · `kedovi start -r`(목록에서 고르기). 브리핑은 넣지 않고 모델 · 텔레그램 채널은 그대로 적용한다. Codex 는 `codex resume --last` · `resume <ID>` 로 바꿔 넘긴다.
`kedovi start --pixel-agents` 는 이 PC 에 설치된 [Pixel Agents](https://github.com/pablodelucca/pixel-agents)(`npm i -g pixel-agents`)를 워크스페이스에서 띄우고 브라우저로 연다. 메인 에이전트 · 팀원 · 서브에이전트가 사무실 캐릭터로 움직인다(Claude Code 만). 세션이 끝나면 서버도 끈다. 설치돼 있지 않으면 알리고 화면 없이 시작한다. 처음 열 때 그 화면이 `~/.claude/settings.json` 에 훅을 넣을지 묻는다.

```mermaid
flowchart TD
    S(["kedovi start [--claude | --codex] [-c | -r ID] [--pixel-agents] [-- 인자]"]) --> W["워크스페이스 찾기<br/>(위 폴더 → 바로 아래 폴더)"]
    W --> AC{"이 PC 사용자를 저장했나 (팀이 있을 때)"}
    AC -->|"아니오 · 원격에서 읽음"| RS
    AC -->|"아니오 · 못 읽음 (원격 없음 포함)"| AI["아이디 · 이름 입력<br/>→ .agents/local.json me"]
    AI --> RS
    AC -->|"예"| RS
    RS{"명단 제한이 켜져 있고<br/>내 id 가 명단에 없나"}
    RS -->|"예"| RX(["멈춤. 리더에게 kedovi team add 요청"])
    RS -->|"아니오"| A{"시작 도구가 정해졌나"}
    A -->|"아니오"| AG["AI 연결 방식 (5절)"]
    A -->|"예 · --claude/--codex 로 이번만 지정"| V
    AG --> V["새 버전이 나왔으면 npm i -g 안내 (하루 한 번 확인)<br/>설치본이 워크스페이스보다 새로우면 「킷 새 버전을 지금 올릴까요」 (권장: 올리고 시작)<br/>팀장 아님 · 받지 않은 커밋 · 커밋 안 한 변경이면 알리기만<br/>repos/ 에 없는 repo 가 있으면 kedovi install 안내"]
    V --> M["메인 모델·추론 강도 = 프로필·팀·개인 + 연결 방식<br/>Claude --model · --effort, Codex -m · -c model_reasoning_effort 로 넘김 (Codex 는 웹 검색 --search 도 기본)<br/>게이트웨이면 게이트웨이 모델 이름으로. Claude Code 에 게이트웨이 설정이 없으면 저장한 주소·키 환경변수로 연결"]
    M --> SITE["문서 사이트가 있으면 백그라운드로 띄움 (재사용)<br/>→ 브리핑에 http://localhost:&lt;포트&gt;/"]
    SITE --> PX{"--pixel-agents 인가"}
    PX -->|"예 · pixel-agents 설치됨"| PXO["Pixel Agents 서버를 띄우고 브라우저로 열기<br/>(세션이 끝나면 함께 끔)"]
    PX -->|"예 · 설치 안 됨"| PXW["npm i -g pixel-agents 안내"]
    PX -->|"아니오"| RQ
    PXO --> RQ
    PXW --> RQ["요청 목록 자리 맞춤: .agents/requests/ 가 없으면 만들고<br/>옛 자리의 내 요청 목록을 옮김 (옮기면 한 줄 알림)"]
    RQ --> RPS{"Claude Code 이고 요청작업 패널을 아직 안 정함"}
    RPS -->|"예"| RPSQ["요청작업 패널을 켤까요?<br/>(이 PC 에 저장 · kedovi prefs request-pane on|off)"]
    RPS -->|"아니오"| RUN
    RPSQ --> RUN["에이전트 실행<br/>(패널이 켜져 있으면 claude --plugin-dir 로 함께 띄움)"]
    RUN --> SS["세션 시작 훅: repo 갱신 확인 · 생성물 동기화 확인 · 내 마지막 핸드오프 한 줄"]
    SS --> KO{"방향 인터뷰 전이고 팀장인가<br/>(project.onboarded false)"}
    KO -->|"예"| KI["kickoff 스킬: 주제 n/7 한 질문씩<br/>→ docs-site 초안 · kedovi type · kedovi domain · rules · 사이트 빌드 → kedovi kickoff done"]
    KO -->|"아니오"| WORK
    KI --> WORK["작업: 규칙(AGENTS.md) · 스킬 · 역할 에이전트<br/>(AI 가 필요할 때 스스로 부르고 정리. 한 요청 상한을 넘으면 훅이 막는다)"]
    WORK -->|"독립 단위 2개 이상"| TIER["메인 → 작업 리더(단위마다) → 팀원<br/>같은 repo 면 kedovi worktree add · merge<br/>머지 전 보기 kedovi worktree diff · open<br/>진행 보기 kedovi agents watch"]
    WORK --> STOP["세션 끝 훅: 인계(handoffs/) 점검 · 끝나지 않은 위임 작업 알림"]
```

## 8. 바꿀 때

```mermaid
flowchart TD
    Q{"무엇을 바꾸나"}
    Q -->|"모델"| MO["kedovi models"]
    MO --> MW{"무엇을 바꿀까요?"}
    MW -->|"프로필 바꾸기"| SC1{"적용 범위<br/>내 PC 만 · 팀 기본값"}
    SC1 --> PF["프로필 고르기 → sync<br/>(역할별로 직접 고르기 → 기준 프로필 → 역할마다)"]
    PF -->|"직접 넣어 둔 상한이 새 프로필보다 낮으면"| LIM{"직접 넣어 둔 상한을 지우고 프로필 · 요금제대로 쓸까요?"}
    LIM -->|"예"| LC["kedovi models limits clear (팀 값이면 --team)"]
    MW -->|"역할별로 한 번에 고르기"| SC3{"적용 범위"}
    SC3 --> TL4["어느 도구의 역할"]
    TL4 --> RL["메인 → 역할 전부 → 교차 검토(상대 도구)<br/>각각 프로필대로 · 목록 · 직접 입력 → sync"]
    MW -->|"역할 에이전트 하나"| TL1["어느 도구의 모델"]
    TL1 --> SC2{"적용 범위"}
    SC2 --> MD["&lt;도구&gt; 모델<br/>(목록 · 메인과 같게 · 직접 입력 → &lt;도구&gt; 모델 ID)"]
    MW -->|"메인 모델 (팀 기본값)"| TL2["어느 도구의 모델 → 모델"]
    MW -->|"교차 검토 모델"| TL3["어느 도구의 모델 → 모델"]
    Q -->|"퇴역 모델 교체"| MG["kedovi models --migrate"]
    Q -->|"팀 구성 방식"| TMO["kedovi team-mode auto · fixed<br/>prefer &lt;역할&gt; &lt;도구:모델&gt;<br/>enforce name off · warn · block (팀 모드에서 이름 없는 역할 에이전트)<br/>enforce roster off · warn (첫 역할 에이전트 때 구성표 알림)<br/>enforce review off · warn · block (commit · push 전 리뷰 확인, 기본 꺼짐)<br/>enforce idle off · warn · block (대기로 오래 남은 팀원 알림)<br/>enforce status off · block (기다리며 멈출 때 상태 줄)<br/>enforce ask off · block (결정 질문을 글로 끝낼 때)<br/>enforce run off · warn · block (오래 일하는 팀원 · 위임, 기본 60분)<br/>enforce check off · warn · block (리뷰 전 검사 줄)<br/>enforce plan off · warn · block (코드 수정 전 착수 전 확인)<br/>enforce edge off · warn · block (어긋나는 경우 표)<br/>enforce hot off · warn (자주 고치는 파일 알림)<br/>enforce clarity off · warn (채팅 답 읽기 쉬움 알림)<br/>enforce answer off · warn · block (질문에 먼저 답하기)<br/>enforce main off · warn · block (메인 대화 전담)<br/>enforce msg off · block (작업 중 받은 메시지)<br/>enforce browser off · block (브라우저 닫기)<br/>enforce long off · block (긴 답은 보고 페이지로)<br/>enforce report off · warn · block (에이전트 보고 보관)<br/>enforce screens off · warn · block (화면 착수 전 체크리스트)<br/>enforce perm off · block (서브에이전트 권한 질문 거절)<br/>--team 은 팀 기본값(팀장) → sync"]
    Q -->|"비밀값 (토큰)"| SEC["kedovi secret set &lt;이름&gt; [--global] (숨김 입력)<br/>list · test &lt;이름&gt; · rm · import · exec -- &lt;명령&gt;<br/>→ OS 저장소 (키체인 · 자격 증명 팀장 · libsecret)"]
    Q -->|"남은 파일 정리"| TDY["kedovi tidy [--new]<br/>이번 작업 새 파일 · 안 쓰는 자료 · 링크 없는 문서 · 백업 이름 (읽기만)<br/>지우기는 tidy 스킬: 표 → 승인 → 지움 → 검증"]
    Q -->|"기존 폴더 가져오기"| IMP["kedovi import &lt;폴더&gt;<br/>분류 · 절대경로 · 비밀값 의심 줄 (읽기만)<br/>옮기기는 import 스킬: 계획 → 승인 → 반영"]
    Q -->|"리뷰 확인"| RVW["kedovi review status · mark · skip --reason &lt;사유&gt;<br/>commit · push 전 리뷰 안 된 줄 수 (훅이 알림 · 막기)<br/>켜기: kedovi team-mode enforce review warn · block --team"]
    Q -->|"파이프라인 보기"| GLP["kedovi gitlab pipeline [--ref 브랜치 · --mr 번호 · --id ID] [--log]<br/>최근 목록 · 단계별 작업 상태 · 실패한 작업의 로그 끝부분 (읽기만)"]
    Q -->|"수동 작업 실행 · 다시 실행"| GLJ["kedovi gitlab pipeline --id ID --play 작업 · --retry 작업 --yes<br/>manual 이 될 때까지 기다린 뒤 실행 · 끝날 때까지 상태<br/>--yes 없으면 확인 문구만 (운영 배포는 사용자 승인 뒤)"]
    Q -->|"배포 연쇄"| GLW["kedovi gitlab create --json → wait --mr 번호 → merge 번호 --yes<br/>→ wait --ref 브랜치 → play --id ID --job 작업 --yes<br/>열린 MR 은 다시 씀 · 지금 커밋의 파이프라인을 기다림<br/>머지 · 취소는 vars.gitlab.agentMerge 가 true 일 때만"]
    Q -->|"운영 배포"| REL["kedovi release [repo] [--deploy] [--yes] [--dry-run]<br/>판정(같은 트리 develop 파이프라인 · CI 설정 · 확인 명령, 실패면 develop 부터)<br/>→ release MR → MR 파이프라인 → 머지 → release 파이프라인 → 배포 작업<br/>파이프라인은 하나씩 · 일시 오류만 다시 실행 · --yes 없으면 계획만"]
    Q -->|"CI 러너 감시"| RW["kedovi gitlab runner-watch add [--repo R] [--dry-run]<br/>디스크 · 대기열 · 작업 시간 급증 → 알림, docker 캐시 상한<br/>→ launchd plist · systemd timer (등록은 사람이) · kedovi gitlab busy (겹침 확인)"]
    Q -->|"compose 운영 검증"| OPS["kedovi ops add lifecycle · alerts · preflight · all [--repo R] [--dry-run]<br/>수명 시험 + CI job · 지표 cron + 경보 규칙(anon · file) · preflight + 설정 → repo 의 ops/<br/>kedovi ops preflight [서비스…] [-- 배포 명령] (위험하면 멈춤, --force) · kedovi ops lifecycle"]
    Q -->|"화면 정본 · 요소"| SCI["kedovi screens inventory &lt;화면 ID&gt;<br/>정본 판정(프로토타입 · 화면설계서 · 둘 다 · 없음)<br/>→ handoffs/나/screens/화면 ID.md 요소 체크리스트<br/>kedovi screens checklist --start · 완료 전 · kedovi screens review [--implement]"]
    Q -->|"AI 티 없는 화면"| SLP["프로토타입 작업 시작 → 방향 5줄 제안 · 승인<br/>→ 언슬롭 스킬로 손질 (없으면 설치 안내) → prototype/tokens.css<br/>kedovi screens slop [경로] [--changed] (AI 티를 파일:줄로 경고)<br/>→ 구현은 토큰대로 · 커밋 때 바뀐 화면 파일의 AI 티를 훅이 알림"]
    Q -->|"화면 위치"| SCL["kedovi screens locate [--dir 폴더] [--list 목록 파일] [--prototype 파일#{id}] [--scope main]<br/>후보 폴더 · 프로토타입 찾기 → workspace.json vars.screens"]
    Q -->|"화면 이름 대조"| VWC["kedovi views check<br/>component-web: 프론트 화면 폴더 ↔ 백엔드 web/views/화면<br/>대소문자 · - · _ 무시 · 화면 폴더 커밋 때 훅이 알림"]
    Q -->|"화면 비교"| SCC["kedovi screens compare &lt;화면 ID&gt; [--mock 픽스처]<br/>프로토타입 ↔ 구현을 같은 폭(PC · 폰)으로 찍어 compare.html<br/>구현 주소 = @spec 줄의 @route 또는 --impl · 배치 대조(옆 · 아래 · 폭)<br/>→ 체크리스트 비교 · 배치 줄 · 배치 행"]
    Q -->|"응답 언어 · 대화 스타일 · 글 형식"| PRF["kedovi prefs language ko · en · style learn · normal · expert [--team]<br/>writing bullet · prose · writing-except 대상,… · none (개조식에서 뺄 글)<br/>값 team = 이 PC 값 지우기 · mermaid [install] · setup (화면: 응답 언어 · 대화 스타일 · 글 형식)<br/>→ .agents/local.json (팀은 workspace.json) → sync"]
    Q -->|"문서 사이트 · 옛 기획 repo 옮기기"| DOC["kedovi docs build · check · serve [--stop]<br/>docs-site/ (사람 문서 원본, 연결한 기획 repo 포함) → .agents/site/ (커밋 안 함)<br/>kedovi docs adopt &lt;기획 repo&gt; --dry-run → 표 확인 → adopt → kedovi repo remove &lt;기획 repo&gt;<br/>kedovi docs pages on (CI 가 빌드해 Pages 로) · kedovi docs ai-docs (AI 자료 규칙)<br/>serve 가 떠 있으면 사이트에서 의견 · 게시판 · 이슈 쓰기, docs-site/ · issues/ 가 바뀌면 다시 만듦"]
    Q -->|"사람이 읽는 글 틀 · 검사"| DRF["kedovi draft template 형식 · check --file 파일 --type 형식<br/>작업 항목 · 결함 · MR · 완료 댓글 · 주간보고 · 보고 · 기획 문서<br/>빈칸 · 빠진 절 · 긴 글머리 · 이 PC 링크 → gitlab 도구 · gh · glab · 기획 repo 커밋이 막음"]
    Q -->|"시험 케이스"| CSE["kedovi cases (케이스 없는 대상 · 필수 관점 구멍 · 시험과 잇지 못한 케이스 · 판정)<br/>kedovi cases md (추적표) · cases new (바뀐 대상) · cases check --changed (바뀐 대상의 필수 관점)<br/>← docs-site/테스트/ 관점표 · 케이스 · 대응표 + JUnit 보고서"]
    Q -->|"검증 2단 · 무거운 시험"| VRF["kedovi verify areas --repo R --run (바뀐 파일 → 영역 시험, vars.verify.areaMap)<br/>kedovi verify full --repo R (전체 실제 스택 시험, 릴리스 직전 한 번 · 통과 커밋 기록)<br/>kedovi heavy run -- 명령 · heavy status (줄 · 부하 · 예상 시작 · 끝) · heavy set (코어당 부하 기준)<br/>→ .agents/verify · .agents/heavy · 릴리스 MR 때 기록이 낡았으면 경고"]
    Q -->|"작업 리더 진행판"| LDB["kedovi team step --unit 단위 --stage 단계 (리더, 단계마다 · 15분마다)<br/>kedovi team board (단계 · 끝난 것 · 다음 · 예상 종료 = 실측 범위)<br/>--left 남은 단계 · 단계 종류별 실측 · 무거운 시험 기록 · 예상과 실제 비율 보정<br/>→ .agents/status · 요청 시작 때 바뀐 단위만 훅이 메인에 넣음 · 끝난 리더 단위는 저절로 닫음"]
    Q -->|"요청 장부"| REQ["기록 방식 kedovi requests mode auto · explicit (안 정하면 세션마다 한 번 물음)<br/>explicit: 요청작업으로 남겨줘 · 토픽으로 관리해 라고 할 때만<br/>auto: 요청 시작 훅이 업무로 보이는 말을 후보로 기록 → 에이전트가 맥락으로 접수 · 합침(merge) · 답함<br/>애매하면 #번호 등록할까요? 한 줄 (맞장구 · 붙여 넣은 표 빼고 · 끼어든 메시지 포함)<br/>kedovi requests set 번호 --status 진행 · 완료 --agent 이름 --progress % --result 결과<br/>표의 요청 칸 = 정리한 제목 (set · merge --title, 대상: 할 일 ① ②) · 채팅 원문은 장부의 원문 칸 · 제목 없으면 한 번 되돌림 (enforce title)<br/>→ .agents/requests/id.md (이 PC 에만) · 열린 요청은 답변 끝 표 (enforce req)<br/>커밋하면 훅이 요청 번호와 커밋을 잇는다 → kedovi requests code 번호 (repo 별 커밋 · 작성 중 · 실행 흐름 기록)"]
    Q -->|"답변 시각 표시"| TS["kedovi timestamp on · off · team [--team]<br/>답변 첫 줄에 요청 받은 시각 (기본 켜짐, Claude Code)<br/>→ .agents/local.json (팀은 workspace.json)"]
    Q -->|"진행 방식"| APR["kedovi approach feature · sprint · full · issue (팀장)<br/>기능 단위(기본): 설계 기준 뒤 기능마다 명세 → 설계 → AI 구현 → 검증 → 배포 · 스프린트: 최소 기능부터, 스프린트마다 데모 · 회고 · 전체: 전체 설계 뒤 구축 · 이슈형: 단계 대신 이슈 보드<br/>→ sync · 기본 단계 그대로인 로드맵은 새 뼈대 (이슈형은 고친 로드맵 앞에도 이슈 보드)"]
    Q -->|"유형 바꾸기"| TYP["kedovi type &lt;유형&gt; [--approach a] [--code 이름,…] (팀장)<br/>고칠 repo (현행 → 개발 repo) → 진행 방식<br/>→ 유형 팩 교체 · 로드맵 새 뼈대 (지난 로드맵은 아래에 남김) → sync<br/>→ 그 유형의 빈 문서 쪽 (없는 것만) · 탭 이름 (손대지 않은 메뉴만)"]
    Q -->|"분야"| DOM["kedovi domain web · game · device · iot (팀장)<br/>분야 규칙 팩 교체 (domain-game · domain-device · domain-iot) → sync<br/>→ 그 분야의 빈 문서 쪽 (없는 것만) · 기능 문서 틀 (손대지 않은 틀만)"]
    Q -->|"요금제"| PLN["kedovi ai (화면) · kedovi ai plan claude|gpt &lt;요금제&gt;<br/>--team 은 팀 기본값 → sync"]
    Q -->|"연결 방식 · 인자"| AGT["kedovi agent (5절)"]
    Q -->|"내 프로필 (팀과 같거나 낮게)"| MP["kedovi models profile (화면에서 고름)<br/>인자: rich · standard · lean · team (되돌리기)"]
    Q -->|"팀원의 높은 프로필 허용"| AH["kedovi models allow-higher (팀장)<br/>팀원이 팀보다 높은 프로필을 써도 되나요? · 인자 on · off"]
    Q -->|"AI 연결 방식만"| AIC["kedovi ai (화면) · kedovi ai show<br/>kedovi ai direct claude,gpt · gateway [--url --key-env] · refresh<br/>kedovi ai compose mix · vendor · single · main claude · gpt [--team]"]
    Q -->|"repo 스택"| DT["kedovi detect (4절)"]
    Q -->|"팀 상황 · 인수"| TM["kedovi team [id] [--take 번호] (9절)"]
    Q -->|"팀장 · 담당 repo"| TLD["kedovi team lead add · add --nick --repos · repos · nick<br/>workspace.json team.leads · members[].repos<br/>kedovi team whoami --refresh (이 PC 사용자: .agents/local.json me)<br/>계정을 못 읽으면 묻기: 아이디 · 이름"]
    Q -->|"설정 수정 권한"| LK["kedovi team edit allow · deny<br/>kedovi team admins &lt;id&gt;<br/>deny: 팀장만 workspace.json · 팩 수정, 팀원은 자기 handoffs/ 와 로드맵만 커밋"]
    Q -->|"알림 · 텔레그램"| NS["kedovi notify setup: 무엇을 설정할까요?<br/>알림 수준(전체 · 결과와 결정 · 진행 현황 · 끄기) · 양방향 대화(이 프로젝트 봇 토큰 · 다시 점검 · 끄기 · 제거) · 자리 비움<br/>개인 알림 봇(개인 봇 토큰 · 바꾸기 · 제거) · 팀 방 알림(팀 봇 토큰 · 팀 방 ID · 팀 봇 제거)<br/>고급(결과 알림 기준 · PC 앞이면 생략 · 진행 현황 알림) · 시험 메시지 · 알림 설정을 모두 지울까요?<br/>→ .agents/local.json · ~/.config/kedovi/telegram.env (팀 방은 workspace.json)"]
    Q -->|"이 PC 설정을 처음 상태로"| RST["kedovi reset: 무엇을 초기화할까요?<br/>이 PC 설정 · 텔레그램 채널 · 세션 임시 기록 · 개인 지침 · 텔레그램 토큰<br/>→ 선택한 항목을 초기화할까요? → sync<br/>팀 설정 · repos · 핸드오프는 그대로. 화면 없이: kedovi reset local,channel --yes"]
    Q -->|"팀 명단"| TA["kedovi team add · remove &lt;id&gt; · members<br/>kedovi team restrict on · off (명단 밖 kedovi start 막기)<br/>→ workspace.json team → commit · push"]
    Q -->|"규칙"| RL["kedovi rules (켤 규칙 고르기)<br/>kedovi rules list · off &lt;ID&gt; · on &lt;ID&gt; [--repo &lt;이름&gt;]<br/>kedovi rules ondemand · always &lt;ID&gt; (AGENTS.md 줄이기)"]
    RL --> RL2["끈 규칙은 AGENTS.md 에서 빠짐 → workspace.json commit · push<br/>바꾸기: packs/project/rules 에 replaces: &lt;ID&gt;"]
    Q -->|"repo 빼기"| RRM["kedovi repo remove &lt;이름&gt; [--delete] (팀장)<br/>workspace.json · 리뷰 대상에서 지움 → sync<br/>이름이 남은 문서 알림 · 폴더는 --delete 때만"]
    Q -->|"repo 지침"| RG["kedovi repo guides [&lt;이름&gt; follow · kit · ignore] [--rescan]<br/>workspace.json repos[].guides · guidesMode → sync"]
    Q -->|"repo 추가"| RA["kedovi repo add [주소 · 폴더 · 이름] [--group &lt;그룹&gt;]"]
    RA --> RK{"repo 종류"}
    RK --> RI["repository<br/>방식: clone · 기존 로컬 폴더 · 새로 만들기 (레거시 제외)<br/>→ git 주소 · 폴더 경로 · 이름"]
    RI --> RG["그룹 폴더 (이미 그룹을 쓰는 워크스페이스만)<br/>기존 그룹 · 그룹 없음 · 새 그룹 → 새 그룹 이름<br/>→ repos/&lt;그룹&gt;/&lt;이름&gt;"]
    RG --> RH["이 repo 의 협업 도구<br/>(주소로 GitHub·GitLab 을 모를 때만)"]
    RH --> RX["clone · 링크 · 새로 만들기 → 스택 확인 → sync"]
    Q -->|"repo 를 그룹 폴더로"| RMV["kedovi repo move &lt;이름&gt; --group &lt;그룹&gt; · --no-group (팀장)<br/>폴더 옮김 · worktree 다시 잇기 · workspace.json group · 문서의 옛 경로 → sync"]
    Q -->|"repo 를 주소별 폴더로 한 번에"| RGP["kedovi repo group: 추천 표 (주소 경로, 없으면 이름 앞부분)<br/>--apply [--by remote · name] 로 모두 옮김 (팀장)"]
    Q -->|"새로 만든 repo 를 원격에 올림"| RP["git -C repos/&lt;이름&gt; remote add origin &lt;주소&gt; → push"]
    RP --> RF["sync 가 workspace.json 에 remote 기록 (local 삭제)<br/>→ workspace.json commit · push → 팀원 git pull · kedovi install"]
    Q -->|"명령 찾기"| HLP["kedovi --help: 자주 쓰는 명령 · 분류 목록<br/>분류를 고르세요 (터미널) → 그 분류의 명령과 설명<br/>kedovi help &lt;번호&gt; · kedovi help --all · kedovi &lt;명령&gt; --help"]
    Q -->|"이 PC 워크스페이스 모두"| UPA["kedovi upgrade --all [--scan &lt;폴더&gt;]<br/>목록 · 건너뛸 것 → 「옛 버전 워크스페이스를 올릴까요」 → 하나씩 upgrade<br/>끝나면 워크스페이스마다 commit · push"]
    Q -->|"킷 새 버전 반영"| UP["kedovi upgrade [--add 팩]<br/>bin·팩 교체 → sync → commit · push<br/>몇 버전 뒤져도 한 번에 · 꺼진 기본 팩 · 진행 방식은 알림만"]
    Q -->|"워크스페이스 지우기"| RM["kedovi remove [이름] [--force]"]
    RM --> RW{"여기가 워크스페이스 루트인가 (이름을 줬으면 목록에서 찾음)"}
    RW -->|"아니오"| RX(["안내: 그 루트에서 kedovi remove 또는 kedovi remove &lt;이름&gt; (kedovi list)"])
    RW -->|"예"| RC{"저장 안 된 작업이 있나"}
    RC -->|"있음"| RS(["멈춤. 커밋·push 하거나 --force"])
    RC -->|"없음"| RN{"이 워크스페이스를 지울까요? (이름을 줬으면 &lt;경로&gt; 를 지울까요?)"}
    RN -->|"예"| RD(["비움 (.git·README·LICENSE 는 남김 · .gitignore 는 킷 줄 제거)"])
    RN -->|"아니오"| RK(["그대로 둠"])
```

| 명령 | 하는 일 |
|---|---|
| `kedovi list` | 이 PC 에서 만들거나 쓴 워크스페이스 목록 |
| `kedovi version` | 설치된 kedovi · 이 워크스페이스 킷 버전 (어긋나면 할 일). `kedovi --version` 은 첫 줄 설치판, 워크스페이스 안이면 킷 버전도 |
| `kedovi help [번호\|명령\|--all]` | 명령 도움말: 분류별로 보기 (`kedovi --help` 는 자주 쓰는 명령 · 분류 목록만) |
| `kedovi sync` | 정본(`packs/`·`workspace.json`)으로 생성물을 다시 만든다 |
| `kedovi check` | 생성물이 정본과 같은지 (pre-commit 이 부른다) |
| `kedovi doctor` | 설치·설정 진단, 메모리(Claude Code 세션 · 남은 브라우저 · MCP · Docker VM) |
| `kedovi notify setup` | 알림 설정 화면: 알림 수준(전체 · 결과와 결정 · 진행 현황 · 끄기) · 양방향 대화 · 자리 비움 · 개인 봇 · 팀 방 · 고급 |
| `kedovi notify my remote done\|quiet\|send` | 리모트 컨트롤로 Claude 앱에 이어진 세션: done = 작업 끝만 텔레그램(기본, 결정은 앱이 알린다) · quiet = 쉼 · send = 모두 |
| `kedovi notify my desk <초>\|off` | PC 앞이면(그 안에 키보드 · 마우스를 만짐, 기본 120초) 요청 결과 · 위임 끝 · 음성 알림을 보내지 않는다. 결정 대기는 보낸다 |
| `kedovi notify my voice on\|off` | 음성 알림: 결정 질문(기본) · 끝남 보고를 읽어 음성 메시지로 (`scope` · `name <목소리>` · `test`). 대화로 "음성 켜줘" 도 된다 |
| `kedovi voice` | 스피커 음성 보고: 채팅 「스피커 켜」 · 「스피커 꺼」 로 세션마다 켜고, 켠 세션의 답변 중 [보고] 줄을 이 PC 스피커로 읽는다 (`here on\|off` · `off --all` · `scope` · `name` · `rate` · `prefix` · `tail` (끝 무음) · `test`) |
| `kedovi notify [my\|team …]` | 화면 없이 같은 일: `my level` · `my away` · `my setup` · `my channel on` 은 봇 토큰을 숨김 입력으로 받는다 (봇 바꾸기 `--new`). `my channel on` 은 양방향 대화(기본 꺼짐, 프로젝트마다 전용 봇, `kedovi start` 가 `--channels` 를 붙인다) |
| `kedovi handoff find <작업>` | 핸드오프 기록 찾기 (`check` · `index` · `archive` · `organize` 도). push 뒤 핸드오프 묻기 · 자동 · 끄기는 `kedovi handoff after-push ask\|auto\|off [--bundle 시간]` |
| `kedovi budget report` | 시간 예산 월간 집계: 끝낸 작업 수 · 예산 초과율 · 걸린 시간 중앙값 (`--month YYYY-MM`, 이력은 이 PC 만) |
| `kedovi defects report` | 운영 결함 월간 집계: 분류별 건수 · 잠복 · 해소 시간 (`check` 는 발견 · 분류 · 해소 칸 검사) |
| `kedovi defects trend` · `kedovi defects draft` | 구현 뒤 결함 측정: 수정 비율 · 배포 뒤 수정 · 수정이 만든 문제의 수정 · 원인 분류 (`--days 14`) · 배포 뒤 수정의 결함 기록 초안 (`--write`) |
| `kedovi team-mode` | 팀 구성: 자동(리더가 작업마다 역할 · 모델) · 고정(프로필대로), `prefer` 역할별 선호 모델. `enforce <대상>` 은 훅으로 지키게 하는 수준(off · warn · block)이고, 대상(pace · name · roster · idle · status · ask · run · check · plan · answer · main · msg · browser · long · review · perm · draft · hold)과 기본값은 [명령](commands.md). `--team` 은 팀 기본값 |
| `kedovi ai plan claude\|gpt <요금제>` | 회사별 요금제 (빠듯 · 넉넉 · 종량). 보통은 `kedovi ai` 화면에서 |
| `kedovi secret` | 비밀값(토큰): `set <이름> [--global]`(숨김 입력) · `list` · `test <이름>`(권한 · 만료) · `rm` · `import`(옛 telegram.env · gitlab-token · 환경변수에서) · `exec -- <명령>`(그 명령에만 주입). OS 저장소에 프로젝트별 · 전역으로, 값은 출력하지 않는다 |
| `kedovi prefs` | 응답 언어(한국어 · English) · 대화 스타일(학습 · 일반 · 전문가) · 글 형식(개조식 · 서술식)과 개조식에서 뺄 대상 · 그림 미리보기(claude-mermaid). `language` · `style` · `writing` · `writing-except` 이 PC · 값 `team` 이 PC 값 지우기 · `--team` 팀 기본값(팀장) · `mermaid install` · `setup` 화면. 인자 없이 = 지금 값 |
| `kedovi cases` | 시험 케이스 대조: 케이스 없는 대상 · 필수 관점 구멍 · 시험과 잇지 못한 케이스 · 판정 (`md` 추적표 · `list` · `new` 바뀐 대상). 틀은 `docs-site/테스트/` |
| `kedovi verify` | 검증 2단: `areas --repo <이름> [--run]`(바뀐 파일 → 영역 시험, `vars.verify.areaMap`) · `full`(전체 실제 스택 시험을 무거운 시험 줄에서, 통과 커밋 기록. `vars.verify.fullSuite` = release 면 릴리스 직전 한 번) · `mark` · `status` |
| `kedovi library` | 참고 자료 찾기 · 넣기: `ai-docs/` · `docs-site/자료실/` 을 한 번에. 조사 전에 훅이 맞는 자료를 먼저 알린다 (`kedovi team-mode enforce library`) |
| `kedovi usage` | 주간 사용량 속도 · 오늘 몫: 사용률 · 단계 · 줄어든 상한. 빠르거나 오늘 몫이 줄면 훅이 상한을 줄이고, 다 쓰면 한 번 멈춘다 (`kedovi team-mode enforce pace`, 더 허용 `kedovi usage continue`) |
| `kedovi heavy` | 무거운 시험 순번: `run [--name 이름] -- <명령>`(줄을 서고 차례에 돌림) · `status`(도는 것 · 기다리는 것 · 부하 · 예상 시작 · 끝, 같은 이름 최근 시간 기준) · `set --max-load 코어당 값`(기다리는 작업도 바로 따름) |
| `kedovi team step` · `kedovi team board` | 작업 리더 진행판: 리더가 단계마다 · `vars.team.leadReportMinutes` 분마다 단계 · 끝난 것 · 다음 · 예상 종료를 적고, 메인 · 사용자가 표로 본다 (tmux 창 없이도). 팀원이 도는 채 끝내는 리더는 훅이 되돌린다 (`kedovi team-mode enforce hold`). 끝났거나 멈춘 단위는 저절로 닫는다. 예상 종료는 단계 종류별 실측 범위로 계산한다 (`--left` 남은 단계) |
| `kedovi requests` | 요청 장부: `list` · `code <번호>`(그 요청의 repo 별 커밋 · 작성 중 변경 · 실행 흐름 기록) · `set <번호> --status … --title "제목" --agent … --result …` · `merge <후보> <업무> --title "새 제목"` · `table`(답변 끝 표, 요청 칸은 정리한 제목) · `link`(문서 사이트의 「요청작업」 화면 주소) · `add` · `mode auto\|explicit\|ask`(저절로 · 말할 때만). 자동이면 요청 시작 훅이 요청마다 기록하고, 열린 요청은 답변 끝 표로 보인다 (빠지면 되돌림, `kedovi team-mode enforce req`) |
| `kedovi draft` | 사람이 읽는 글의 틀과 올리기 전 검사: `template <형식>`(작업 항목 · 결함 · MR · 완료 댓글 · 주간보고 · 보고 · 기획 문서) · `check --file <파일> --type <형식>`(빈칸 자리표시자 · 필수 절 · 긴 글머리 · 이 PC 에만 있는 것 · 소스 코드 표현). 수준은 `kedovi team-mode enforce draft` |
| `kedovi timestamp` | 답변 첫 줄 시각 표시 (Claude Code, 기본 켜짐): 요청 받은 시각 yyyy-MM-dd HH:mm:ss. `on\|off` 이 PC · `team` 이 PC 값 지우기 · `--team` 팀 기본값(팀장). 인자 없이 = 지금 값 |
| `kedovi approach` | 진행 방식: MVP · 스프린트(최소 기능부터 기능 단위로 하나씩) · 워터폴 · 전체(전체 설계 뒤 구축) · 이슈형(운영 · 유지보수: 이슈마다 운영 반영, 이슈 보드). 인자 없이 = 지금 값 (팀장) |
| `kedovi type` | 유형 바꾸기 (분석·설계 → 구축 · 고도화 등): 현행 repo 중 고칠 것을 개발 repo 로 · 진행 방식 · 유형 팩 교체 · 로드맵 새 뼈대 · 그 유형의 빈 문서 쪽 · 탭 이름. 인자 없이 = 지금 값 (팀장) |
| `kedovi domain` | 분야: 웹 · 앱(기본) · 게임 · 웨어러블 · 장치 · IoT · 임베디드. 분야 규칙 팩 · 빈 문서 쪽(없는 것만) · 기능 문서 틀(손대지 않았을 때만). 인자 없이 = 지금 값 · 목록 (팀장) |
| `kedovi plan` | 로드맵(`handoffs/PLAN.md`): 단계 흐름 · 지금 단계 표 · 이번에 생긴 것 · 다음. 이슈형은 이슈 보드(상태별 건수 · 진행 중 이슈 · 멈춘 이슈 ⚠) (`--short` · `--json` · `--report` 기간 보고 · `init` · `check` 도) |
| `kedovi docs build [repo]` | 워크스페이스 `docs-site/`(사람 문서 원본) → `.agents/site/` (커밋 안 함, 연결한 기획 repo 는 같은 사이트의 `repos/<이름>/`, `ai-docs/` 는 넣지 않음). `docs-site/` 가 없는 옛 구조면 기획 repo 의 md · 화면설계서 장 → 그 repo 의 `docs-site/`. 정의 ID 앵커 · 근거 색인 · 정의서 폴더마다 ERD, 묶음 · 포함 범위는 `docs-site.json`. `check` 는 md 와 어긋났는지. 둘 다 문서 점검 경고와 mermaid 문법 오류를 낸다. 자세히는 [문서 사이트](docs-site.md) |
| `kedovi docs adopt <기획 repo> [--dry-run]` | 옛 기획 repo(00-overview · 10-system · 20-features …)를 워크스페이스 `docs-site/` 새 자리(개요 · 설계 · 기능 · 화면 · 데이터 · 자료실)로 옮긴다. 미리보기 표 먼저 · 링크 고침 · 원본 repo 는 그대로 · 손댄 문서와 겹치면 멈춤(`--force`). 다음 할 일(연결 끊기 · 커밋)을 알린다 |
| `kedovi docs ai-docs` | AI 자료(`ai-docs/`) 규칙 알림: 맨 위 파일 · README 목록에 없는 폴더 · 머리 줄(한 줄 요약 · 날짜 · 관련 ID) 없는 파일. 워크스페이스 커밋 훅도 알린다 (막지 않음) |
| `kedovi docs show <ID>` · `refs <ID>` | 기획 문서를 ID 단위로: 정의 부분만 출력 · 그 ID 가 나오는 곳(기획 · 코드 · 이슈 repo, 파일:줄, ★ 정의 · [동결]) |
| `kedovi delegate watch [id]` · `status [id]` · `list` | 다른 도구에 맡긴 작업(위임)의 진행: 상대 에이전트가 읽고 실행하는 것을 줄마다 · 지금 현황 한 번 · 목록 |
| `kedovi team watch` | 팀원 tmux 창에 붙기: 지금 팀의 소켓(`claude-swarm-<번호>`)을 찾아 읽기 전용으로 (`--rw` 입력도 · `--print` 명령만) |
| `kedovi report new "<제목>"` · `link` · `list` · `check` · `open` · `serve` · `stop` | 보고 페이지: 채팅은 결론 · 핵심 · `자세히: <링크>`, 자세한 보고는 `.agents/reports/` → 문서 사이트의 「기록 › 보고」 화면 (서버는 문서 사이트 서버 하나, 채우지 않은 보고는 「작성 중」) |
| `kedovi trace run --test <테스트>` · `run --request "<METHOD> <주소>"` · `run --web "<조작 단계>"` · `run … --req <요청 번호>` · `run … --also <repo>@<포트>` · `list` · `open` · `auto` · `keep` · `pin` | 실행 흐름 디버깅 (trace 팩, Java · Python · 웹 화면 · Node): 테스트 · 로컬 서버 요청 · 화면 조작 한 번을 줄마다 값 · SQL · 요청과 함께 기록 → 이 PC 웹 페이지. 리뷰 · 테스트 뒤 바뀐 코드의 테스트를 자동 기록, 문서 사이트 「테스트 › 디버깅 기록」 |
| `kedovi tips` | 화면 보기 안내: `/tui fullscreen` · `/focus` · `Ctrl+O` (start 가 처음 한 번) |
| `kedovi suggest` | 기능 추천 기록: 대화 중 추천받은 기능 · 결정(씀 · 안 씀) 보기 · 다시 묻기 · 끄기 |
| `kedovi agents watch` | 에이전트 진행 보기: 메인 → 작업 리더 → 팀원 나무로 상태 · 마지막 행동 (Claude Code, 이름 없는 서브에이전트도). `--once` · `--all` · `--json` · `--tmux` |
| `kedovi worktree add <repo> <단위>` · `merge` · `remove` · `list` · `clean` · `diff` · `open` | 작업 폴더: 같은 repo 를 여러 작업 리더가 동시에 고칠 때 리더마다 `.worktrees/<repo>/<단위>`, merge 는 본 작업 트리에 커밋하지 않은 변경으로 옮김. diff · open 은 머지 전 변경을 터미널 · 지금 쓰는 IDE 비교 탭으로 봄. clean 은 끝난 작업 폴더를 지우고 킷 밖에 만든 것을 `.worktrees/` 로 옮김 |
| `kedovi debate list` · `watch [id]` · `status [id]` · `models` | 토론 모드: 목록 · 실시간 보기(모델별 주장 · 판정) · 지금 회차와 모델별 상태 · 쓸 수 있는 모델과 패널 예시 (시작은 채팅에서 "토론해줘") |
| `kedovi docs serve [repo]` | 문서 사이트를 이 PC 에서 웹 주소(`http://localhost:<포트>/`)로 보기. 전체 인쇄와 새로고침 없는 이동까지 된다. 워크스페이스 사이트는 이미 떠 있으면 그 주소, 뒤에서 띄운 서버는 `--stop` 으로 끈다. 워크스페이스 사이트는 화면에서 의견 · 게시판 · 이슈를 쓰고, `docs-site/` · `issues/` 가 바뀌면 다시 만든다 (`--no-watch` 로 끔) |
| `kedovi docs pages [on\|off] [repo]` | 문서 사이트를 Pages 로 올리기 켜고 끄기 · 상태. 워크스페이스 사이트: on = 원격(GitLab · GitHub)에 맞는 CI 파일(`.gitlab-ci.yml` · `.github/workflows/pages.yml`)을 두고 CI 가 워크스페이스의 킷으로 빌드한다 (생성물은 커밋하지 않음, 원격이 없으면 둘 다), off = 우리 CI 파일을 지운다. 옛 기획 repo: on = CI 파일 · `docs-site/` 커밋 대상, off = `.gitignore` 에 `/docs-site/`. 인자 없이 = 상태 |
| `kedovi docs trace` | 기획 ID(`vars.docs.traceIds`)와 코드의 `@spec` 주석 대조: 코드에 표시 없는 ID(⚠) · 테스트에 없는 수용 기준(⚠) · 기획에 정의 없는 ID(✖). `--md` 추적표 · `--new` 새 진입 파일 중 ID 없는 것 |
| `kedovi repo add … --group <그룹>` · `kedovi repo move <이름> --group <그룹>` · `kedovi repo group [--apply]` | 그룹 폴더 `repos/<그룹>/<이름>`: 더할 때 그룹을 주거나(이미 그룹을 쓰면 화면에서 고름) 있는 repo 를 옮긴다(폴더 · `workspace.json` · 문서의 옛 경로, `--no-group` 은 빼기). `repo group` 은 주소 경로 기준 추천대로 한 번에 (팀장) |
| `kedovi repo remove <이름>` | repo 빼기: `workspace.json` · 리뷰 대상에서 지우고 sync, 이름이 남은 문서를 알린다. 폴더는 `--delete` 일 때만 (커밋 안 한 변경 · push 안 한 커밋이 있으면 거부) (팀장) |
| `kedovi tidy` | 정리 후보 찾기 (읽기만): 이번 작업 새 파일 · 안 쓰는 자료 · 링크 없는 문서 · 백업 이름. 지우기는 `tidy` 스킬 (표 → 승인 → 지움 → 검증) |
| `kedovi import` | 기존 AI 작업 폴더 훑기 (읽기만): 종류별 분류 · 큰 폴더 · 문서 속 절대경로 · 비밀값 의심 줄. 옮기기는 `import` 스킬 (계획 → 승인 → 반영) |
| `kedovi review` | 리뷰 확인 (기본 꺼짐, `kedovi team-mode enforce review warn\|block --team` 으로 켠다): `status` 대상 repo 마다 리뷰 안 된 줄 수 · `mark` 지금 상태를 리뷰했다고 기록 · `skip --reason` 사용자 승인 뒤 한 번 생략 |
| `kedovi gitlab pipeline` | GitLab 파이프라인 조회 (gitlab 팩): 최근 목록 · 단계별 작업 상태 · `--ref` · `--mr` · `--id` · `--log`(실패한 작업의 로그 끝부분). `--id <ID> --play <작업>` · `--retry <작업>` 은 수동 작업 실행 · 다시 실행 (manual 이 될 때까지 기다리고 끝날 때까지 상태, `--yes` 없으면 확인 문구만. `play … --retry` 는 이미 실패한 작업을 다시 실행) |
| `kedovi gitlab wait` · `merge` · `create` · `play` · `retry` · `cancel` | 배포 연쇄 (gitlab 팩): 지금 커밋의 파이프라인이 끝날 때까지 대기 · 머지할 수 있는지 확인 뒤 머지(머지 커밋 SHA) · 열린 MR 다시 쓰기 · 수동 작업 실행 · 실패한 작업 다시 실행 · 겹친 파이프라인 취소. 머지 · 취소는 `vars.gitlab.agentMerge` 가 true 일 때만, 모두 `--yes` 없으면 확인 문구만 |
| `kedovi release` | 운영 배포 연쇄 (gitlab 팩): 배포 전 판정(같은 트리 develop 파이프라인 성공 · 그 뒤 CI 설정 안 바뀜 · repo 확인 명령, 실패면 develop 파이프라인부터) → develop → release MR → MR 파이프라인 → 머지 → release 파이프라인 → `--deploy` 면 배포 작업. 파이프라인은 하나씩, 일시 오류만 다시 실행, `--yes` 없으면 계획만 |
| `kedovi gitlab busy` · `runner-watch` | 자원 경합 확인(같은 러너의 도는 파이프라인 · 이 PC 의 무거운 프로세스) · 러너 감시 넣기(디스크 · 대기열 · 작업 시간 급증 알림, docker 캐시 상한, launchd · systemd 파일) |
| `kedovi board` | 기록 보기: 문서 사이트의 「기록」 탭(보고 · 로드맵 · 핸드오프)을 브라우저로 연다. 문서 사이트 원본이 없는 옛 구조에서는 현황판을 이 PC 의 `.agents/board/` 에 만든다 (보기 전용) |
| `kedovi screens inventory <화면 ID>` | 화면 정본 판정 + 정본 요소 체크리스트 `handoffs/<나>/screens/<화면 ID>.md` (screens 팩). 둘 다 있고 다르거나 둘 다 없으면 멈추고 묻는다 |
| `kedovi screens checklist <화면 ID>` | 체크리스트 점검: `--start` 착수 전(데이터 원천) · 기본 완료 전(판정 · 결정 없는 다름 · 후속 없는 보류 · 배치 · 비교) · `--md` MR 본문 표 |
| `kedovi screens review <화면 ID…> [--implement]` | 구현 · 리뷰 지시서용 화면 정본 대조 블록 (`kedovi delegate` 는 역할에 맞게 저절로) |
| `kedovi screens slop [경로…] [--changed]` | AI 티 검사: 보라 그라데이션 · 번짐 그림자 · 이모지 아이콘 · `transition-all` · 일회성 간격 · 800~900 굵기 · 느낌표 문구 등을 파일:줄로 (경고만, 일부러 쓴 줄은 `slop-ok`). 화면 전체 손질은 프로토타입에서 언슬롭 스킬로 |
| `kedovi screens locate` | 화면 폴더 · 화면 목록 파일(조각) · 프로토타입 위치 보기 · 정하기 (`--dir` · `--list "README.md,README-p{n}.md"` · `--prototype "<파일>#{id}"` · `--scope`, workspace.json `vars.screens`) |
| `kedovi screens compare <화면 ID>` | 프로토타입과 구현 화면을 같은 폭(PC 1280 · 폰 390)으로 찍어 나란히 보는 `compare.html` 과 배치 대조(옆 · 아래 · 폭이 바뀐 영역) (screens 팩, Playwright). 프로토타입 = 화면 목록의 「프로토타입」 칸 · `prototype/` 파일 이름, 구현 = `@spec` 줄의 `@route` · `--impl`. 백엔드 없이 `--mock <픽스처>` |
| `kedovi screens check [repo]` | 화면설계서 검사 (screens 팩): 근거 ID 가 색인에 있는지 · 화면 ID 중복 · 기능 ID 누락(「화면 없음」 행은 뺀다) · 화면 목록과 장 대조 (이어지는 장 `data-continues` 는 뺀다) |
| `kedovi datamodel check [repo]` | 데이터 설계 검사 (datamodel 팩): 참조 대상 · 기본키 · 중복 · 표 형식(✖), 논리명 · 컨벤션(`vars.datamodel`) · 기능 ID 대조 · 논리 참조 대상 · 고정 스키마 기본키(⚠). ERD 는 `kedovi docs build` 가 정의서 폴더마다 `erd.html` 로 만든다 |
| `kedovi archrules spring\|react\|fastapi\|nestjs\|django` | 구조 검사 템플릿을 repo 에: Spring ArchUnit 테스트 · React eslint-plugin-boundaries 설정 · FastAPI import-linter 계약과 역할 파일 검사 · NestJS dependency-cruiser · Django import-linter (component-web 이면 web → feature → shared 방향까지, 구조 · 도우미 기준은 workspace.json vars, 있는 파일은 덮지 않는다) |
| `kedovi views check` | 화면 이름 대조 (component-web): 프론트 화면 폴더 ↔ 백엔드 `web/views/<화면>` (backend 팩) |
| `kedovi writes add` · `kedovi writes check` · `kedovi writes open` | 쓰기 보고서: 기록기를 repo 에 넣기(jooq · jdbc · sqlalchemy · node-pg) · 기능 문서 「저장」 표와 대조(표에 없는 쓰기 · 안 쓴 컬럼 · 타입 범위) · 보고서 화면 열기 |
| `kedovi apiledger add` · `kedovi apiledger check` | 외부 API 동작 장부: 장부 · 시뮬레이터 · 대조 시험 · 실패 주입 세트를 repo 에 넣기(node · python · java) · 형식 · 미확인 · 오래된 확인일 · 시험 대조 검사 |
| `kedovi apiledger facts` | 외부 API 사실 대장: 가정 · 상태(실측 · 문서 · 미확인) · 확인일 · 쓰는 코드 (`--changed` 는 바뀐 코드가 쓰는 것만) |
| `kedovi e2e guard` · `kedovi e2e check` | e2e 흉내 응답 누락 검사: 흉내 내지 않은 API 호출이 있으면 시험을 실패시키는 Playwright 공통 틀 넣기 · 거치지 않는 시험 찾기 (frontend 팩) |
| `kedovi screens worst` | 화면 최악값 검사: 가장 긴 값을 넣고 폭 경계마다 글자 잘림 · 겹침 · 안쪽 가로 스크롤 · 높이 0 (`--check` 는 바뀐 화면의 결과가 없거나 낡았는지, 배포 전 `kedovi release` 가 본다) |
| `kedovi extremes add` · `kedovi extremes check` · `kedovi extremes fixture` | 실데이터 극값: 운영 DB 집계 SQL(원문 없음) · 칸 길이 · 여유 검사 · 극값 fixture |
| `kedovi ops add` · `kedovi ops preflight` · `kedovi ops lifecycle` | compose 스택 운영 검증 (infra 팩): release 수명 시험 · 운영 수명 경보(메모리 anon/file) · 배포 전 확인 템플릿을 repo 에 넣기 · 배포 전 확인 실행(위험하면 멈춤, `--force`) · 수명 시험 실행 |
| `kedovi packs` | 팩 목록 |
| `kedovi init-docs [폴더]` | 기획자 repo 뼈대: 개요 · 아이디어 · 규모 → 시스템 구성(아키텍처) → 기능(요구 목록 · 기능 문서) → 화면(목록 · 정책 · 프로토타입) → 데이터 · API → 결정 · 미결 (메뉴 `docs-site.json` · 장 양식 · Pages CI 포함) |

## 9. 인수인계

handoff(기록) · resume(내 작업 재개) · takeover(남의 작업 인수) · 팀 현황.

```mermaid
flowchart TD
    subgraph S["이개발 (다음 세션)"]
      S1["세션 시작 훅: 로드맵(흐름도 · 지금 단계 표) · 마지막 핸드오프 · 진행 중 · 미완 작업 N건 · 내 TODO N건"] --> S2["재개 (resume, 본인 전용) → 이어서 작업"]
    end
    subgraph A["이개발 (작업 뒤)"]
      H1["핸드오프"] --> H2{"진행 중 코드가<br/>이 PC 에만 있나"}
      H2 -->|"있음"| H3["작업 브랜치로 push 할까요?"]
      H3 -->|"예"| H4["브랜치 push · 「작업 브랜치」에 기록"]
      H3 -->|"아니오"| H5["「이 PC 에만 있음」 기록"]
      H2 -->|"없음"| H6
      H4 --> H6["handoffs/이개발/<br/>topics/&lt;작업&gt;.md (자세히, 완료 조건 [ ] = 미완 작업) · 주간 기록 (날짜마다 한두 줄)<br/>LATEST · INDEX · TODO(사용자가 넣어 달라고 할 때만, 이 PC 에만)"]
      H6 --> HP["로드맵 handoffs/PLAN.md (팀 공용)<br/>끝낸 칸 · 단계 상태를 바꿀까요? → 예면 고침"]
      HP --> HC["kedovi handoff archive · index · check<br/>(LATEST 4KB · 하루 3KB · 진행 중인데 완료 조건 없음 ✖ · 로드맵 갱신 누락 ⚠)"]
      H5 --> H6
      HC --> H7["git pull --rebase → push (워크스페이스 repo)"]
      H7 --> HR{"보고 끝: 로드맵을 볼까요? (선택지 질문)"}
      HR -->|"보기"| HM["kedovi plan 블록<br/>(흐름도 · 지금 단계 표 · 이번에 생긴 것 · 다음)"]
    end
    subgraph B["김팀장 · 새 팀원"]
      T1["팀 현황 · kedovi team"] --> T2["git fetch → 원격의 모든 handoffs/*/ 를 읽기만"]
      T2 --> T3["로드맵 한 줄 · 사람마다 마지막 날짜 · 핵심 · 진행 중 · 작업 브랜치 · 미완 작업 · TODO · N일째 갱신 없음"]
      T3 --> R1["인수인계 이개발 (takeover) · kedovi team 이개발"]
      R1 --> R2{"어떤 미완 작업을 인수할까요?"}
      R2 -->|"번호 · 전부"| R3["미완 작업 → 내 작업별 기록 (이개발 에게서 인수)<br/>TODO 는 개인 할 일이라 대상 아님"]
      R3 --> R4["작업 브랜치가 push 돼 있으면 그 브랜치에서 이어서"]
      R4 --> R5["다음 핸드오프에서 push → 팀 현황에 인수됨"]
    end
    H7 -.-> T2
    H7 -.-> S1
```

- 팀원은 `kedovi install` 때 합류 기록(`handoffs/<id>/.account`)을 올려 바로 팀 현황에 보인다. 리더는 `kedovi init` 때 만들어져 첫 커밋에 함께 올라간다.
- 리더가 명단(`kedovi team add`)을 두면 팀 현황에 "미합류"(명단에만 있음)와 "명단에 없음"(합류했지만 명단 밖)도 보인다.
- 각자 자기 폴더(`handoffs/<id>/`)만 쓴다. 예외는 팀 공용 로드맵 `handoffs/PLAN.md` 하나로, 단계 상태를 바꾼 사람이 고친다 (설정 잠금이어도 팀원이 커밋할 수 있다).
- 로드맵은 `kedovi init` 이 유형 · 진행 방식 · 스택마다 기본 단계로 만든다. 전체 방식은 화면이 있으면 화면설계(시안 → 프로토타입)를 요구사항 뒤 · 설계 앞에, DB 가 있으면 데이터 설계를 구현 앞에 넣고, 스프린트 방식은 「스프린트 계획 → 구현 → 데모 → 회고」 를 반복하며 `## 이번 스프린트`(목표 · 끝 날짜(선택) · 기능 = 구현 단계의 하위 작업) · `## 백로그` · `## 지난 스프린트` 를 둔다. 끝 날짜가 지났는데 데모 전이면 `kedovi plan check` 가 ⚠ 로 알린다. `kedovi upgrade` 는 없을 때 만들고, 기본 단계 그대로면 스택 단계를 더한다. 사람이 고친 로드맵에 그 단계가 없으면 `kedovi plan` 이 ⚠ 로 알린다. 단계·영역을 끝낸 보고에는 `kedovi plan` 블록(흐름도 · 지금 단계 표 · 이번에 생긴 것 · 다음)이 붙고, PLAN.md 가 바뀐 push 는 팀 방에 알린다.
- 본인 작업 재개는 `resume`, 다른 사람 작업 이어받기는 `takeover`(인수인계)로 나눈다.
- 인수해도 원래 사람 폴더는 그대로다. 팀 현황이 다른 사람 TODO 의 인수 표시를 보고 "인수됨" 으로 센다.

## 10. 저장 위치

| 파일 | 누가 쓰나 | 공유 | 들어가는 것 |
|---|---|---|---|
| `workspace.json` | init · detect · models(팀) · team-mode(팀) · team add · rules · kickoff · type · domain · upgrade | git 공유 | 유형 · 분야(`project.domain`, 없으면 web) · 진행 방식 · 방향 인터뷰 여부(`project.onboarded`, 새 워크스페이스는 `false`) · repo · 스택 · 팀 모델 프로필 · 팀 구성(`agents.mode` · `save` · `prefer`) · 훅 강제 수준 · 리뷰 확인 대상 · 대기 팀원 시간(`agents.enforce`) · 팀원의 높은 프로필 허용(`agents.allowHigherProfile`) · 팀 직접 지정 모델 · 팀 명단 · 팀장 · 설정 수정 권한(`team`) · 끈 규칙(`rules.off`) · 필요할 때만 읽는 규칙(`rules.onDemand`) |
| `.agents/local.json` | install · agent · ai · models(내 PC) · start(첫 계정) | 이 PC 만 | 이 PC 사용자(`me`: 아이디 · 이름 · 읽은 곳) · 시작 도구 · 인자 · AI 연결 방식(`agents.access`: 게이트웨이 주소·키 환경변수 이름·모델 목록, 키 값은 없음) · 내 프로필(팀과 같거나 낮은 것만) · 내가 직접 고른 모델 · 역할 상한(`agents.limits`, 팀 값 이내) |
| `.claude/agents` · `.codex/agents` | sync | 이 PC 만 (사람마다 모델이 달라서) | 역할 에이전트 파일 |
| `.worktrees/<repo>/<단위>/` | kedovi worktree add · clean | 이 PC 만 (gitignore) | 작업 폴더 · 로컬 임시 브랜치 `kedovi/<단위>` (merge · remove · clean 때 지운다). 작업 폴더는 여기에만 만든다 (`git worktree add` 로 repo 옆에 만들면 훅이 막는다) |
| `CLAUDE.local.md` · `AGENTS.override.md` · `.claude/settings.local.json` | sync | 이 PC 만 | 개인 지침 · 역할 위임 표 · 설정 잠금 지침과 편집 금지(팀원) |
| `AGENTS.md` · `CLAUDE.md` · `.claude/settings.json` · `.codex/config.toml` | sync | git 공유 | 규칙 · 스킬 · 훅 · 팀 메인 모델 |
| `handoffs/<id>/` | handoff · 인수(resume <id> · kedovi team --take) | git 공유 (워크스페이스 repo) | 본인 작업별 기록(미완 작업의 정본) · LATEST · 주간 기록. TODO(개인 할 일)는 이 PC 에만 (gitignore). 각자 자기 폴더만 |
| `handoffs/PLAN.md` | init · upgrade(없을 때 · 기본 단계 그대로일 때 스택 단계 더함) · handoff(묻고 상태 갱신) | git 공유 (워크스페이스 repo) | 로드맵: 단계 · 상태 · 시작·완료 날짜 · 단계별 하위 작업 · 분모 변경 · 지난 릴리스 |
| `handoffs/MODELS.md` | team 스킬(웹 검색으로 모델을 조사했을 때) | git 공유 (워크스페이스 repo) | 모델 조사: 모델 · 회사 · 확인일 · 작업 유형별 강점 · 출처 |
| `.agents/status/site-server.json` | `kedovi start` | 이 PC 만 (gitignore) | 백그라운드 문서 사이트 서버 (pid · 포트 · 폴더). 떠 있으면 다음 start 가 다시 쓴다 |
| `.agents/board/` | `kedovi board` · `kedovi report` | 이 PC 만 (gitignore) | 현황판 HTML (문서 사이트 원본이 없는 옛 구조에서만 만든다) |
| `.agents/requests/<id>.md` | 요청 시작 훅 · `kedovi requests` | 이 PC 만 (gitignore) | 요청 목록 (내가 에이전트에게 한 요청. 문서 사이트의 「나 › 요청작업」 이 읽는다) |
| `.agents/requests/links.json` | 커밋 뒤 훅 (요청 번호와 커밋 잇기) | 이 PC 만 (gitignore) | 요청 번호별 커밋 기록. 「요청작업 › 코드 · 실행 흐름」 이 읽는다 |
| `.agents/reports/<날짜>/<시각>.md` | `kedovi report new` | 이 PC 만 (gitignore) | 보고 원본 (채팅의 `자세히: <링크>` 가 가리키는 곳. 문서 사이트의 「기록 › 보고」 가 읽는다) |
| `.agents/traces/<날짜>/<시각>-<대상>.json` | `kedovi trace run` · 리뷰 · 테스트 뒤 자동 기록 | 이 PC 만 (gitignore) | 실행 흐름 기록 (값 · SQL · 지나간 소스 · 바뀐 줄 포함, 실제 데이터가 들어 있다). 목록 `index.json` · 핀 `pins.json` · 자동 기록 로그 `auto.log`. 200건 · 500MB 넘으면 옛것부터 지움 |
| `docs-site/` | 사람 · 에이전트 · `kedovi docs adopt` · init(뼈대) · upgrade(기획 repo 가 없을 때 뼈대) | git 공유 (워크스페이스 repo) | 사람 문서 원본: 개요 · 설계 · 기능(기능마다 한 파일) · 화면 · 데이터 · 자료실, 메뉴 `docs-site.json`. 새로 쓰는 md 는 워크스페이스 커밋 훅이 글 형식을 본다 |
| `.agents/site/` · `.agents/site.serve.json` | `kedovi docs build` · `kedovi docs serve` | 이 PC 만 (gitignore) | 워크스페이스 문서 사이트 HTML · 빌드 DB(`assets/site-db.json`) · 떠 있는 서버 주소. Pages 는 CI 가 따로 빌드한다 |
| `.agents/site.remote.json` | `kedovi docs build` | 이 PC 만 (gitignore) | 빌드 때 원격(GitLab · GitHub)에서 읽은 이슈 · 작업 항목 · 마일스톤 · 게시판 · 의견. `kedovi docs check` 가 다시 읽지 않고 이것으로 비교한다 |
| `docs-site/.comments/<쪽>.json` · `docs-site/자료실/게시판/<날짜>-<제목>.md` · `issues/<번호>-<제목>.md` | 로컬 사이트(`kedovi docs serve`)의 의견 · 게시판 · 이슈 쓰기 (원격이 없거나 이 PC 인증이 없을 때) | git 공유 (서버가 그 파일만 커밋) | 원격이 있고 인증되면 파일 대신 원격 이슈 · 댓글로 간다 |
| `ai-docs/` | 에이전트 | git 공유 (워크스페이스 repo) | AI 참고 자료: 성격별 폴더 · README 목록 한 줄 · 파일 머리에 요약 · 날짜 · 관련 ID. 사이트에 넣지 않는다 |
| `issues/README.md` · `issues/*.md` | 사람 · 에이전트 | git 공유 (워크스페이스 repo) | 이슈 관리 위치 · ID 거는 법 · 외부 PMS. 원격이 없을 때 이슈 파일 |
| `.gitlab-ci.yml` · `.github/workflows/pages.yml` (워크스페이스) | `kedovi docs pages on` | git 공유 (워크스페이스 repo) | 워크스페이스 문서 사이트를 CI 가 빌드해 Pages 로 올린다 |
| `repos/<기획 repo>/docs-site.json` | 사람 · `kedovi docs build`(원본 주소를 처음 한 번) | git 공유 (기획 repo) | 문서 사이트 메뉴 묶음 · 사이트 이름 · 버전 · 원본 보기 주소 · 포함 범위 |
| `repos/<기획 repo>/docs-site/` | `kedovi docs build` | Pages 켜짐: git 공유 (기획 repo) · 꺼짐: 이 PC 만 (.gitignore) | 문서 사이트 · 근거 색인(`assets/ids.json`) · 뷰어 파일. 커밋하는 repo 는 md 와 어긋나면 pre-commit 이 막는다 |
| `repos/<기획 repo>/.gitlab-ci.yml` · `.github/workflows/pages.yml` | `kedovi init-docs` · `kedovi docs pages on` | git 공유 (기획 repo) | Pages 로 올리는 CI. `docs-site/` 를 커밋했을 때만 돈다 |
| `repos/<이름>/` · `repos/<그룹>/<이름>/` | install · repo add | 각자 clone (워크스페이스 git 제외) | 개발 repo. 이력은 원래 repo 로 push. 그룹은 `repos[].group` |
| `~/.kedovi/workspaces.json` | init · 킷 명령 | 이 PC 만 | 워크스페이스 목록 (`kedovi list`) |
