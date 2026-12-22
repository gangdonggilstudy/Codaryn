# Codaryn 개발 문서

Codaryn의 범용 작업 엔진, CLI 우선 설계, 코딩과 자기 개발 루프, 민감정보 처리, 검증과 협업 절차를 관리한다. 사용자가 제품 방향을 정하고 Codex가 최종 기술 판단과 개발 관리를 맡는다(위임 기간에는 임시 PM).

현재 PM은 사용자 지시 D01(2026-11-28)로 인수한 Claude Code `cdr-claude05`(`w3:pP`)다. 권한 기준은 관리용 main의 [pm-control.json](pm-control.json)의 `pm-20261128-claude-01`·`active`·`owner_pane=w3:pP`이며, 현재 배정과 운영 상태는 [PM 상태](pm-status.md)의 최신 체크포인트와 [D01 인계](operations/pm-handoff-2026-11-28.md)를 따른다. 작업자는 넷이다: codex-worker(`w3:pJ`, 이전 PM), codex-worker-2(`w3:pK`)·codex-worker-3(`w3:pM`)·codex-worker-4(`w3:pN`). 2026-12-22 사용자 지시 D06부터 넷 모두 Claude Code 세션이고 슬롯 이름은 도구·기록의 고정 ID이며, 각 작업자는 PM이 사전 교육 보고를 읽고 ACK한 뒤 배정받는다. 작업마다 전문 페르소나를 지정한다.

이력(2026-11-27, D01 전): PM은 codex-worker(`w3:pJ`)였다. 권한 기준은 `pm-20261127-codex-01`·`active`·`owner_pane=w3:pJ`, 인계는 [2026-11-27 인계](operations/pm-handoff-2026-11-27.md)였다. 작업자는 Codex인 codex-worker-2(`w3:pK`)·codex-worker-3(`w3:pM`)·codex-worker-4(`w3:pN`)였다. 새 작업자 3·4는 PM이 사전 교육 보고를 읽고 수동 ACK하여 교육을 통과했다(2026-11-27 추가 배정 지시). 그때는 Claude에 새 일을 배정하지 않았다.

현재 상태(판정과 최신 수치는 [PM 상태](pm-status.md)의 최신 체크포인트를 따른다. 아래는 체크포인트가 바뀌어도 오래 유지되는 사실이다):
- 2026-11-15 사용자 결정으로 새 저장소에서 다시 시작했다. 그 전의 커밋 해시는 private `Codaryn-archive`의 이력을 가리킨다.
- 실제 Anthropic API와 실제 OpenAI API는 아직 호출하지 않았다. 키 없는 Windows 수동 점검 12항목은 모두 NOT_RUN이다. GUI는 이 PC에서 만든 로컬 zip 꾸러미가 있고(GU-9, CP-64, 2026-11-24), 코드 서명·설치 파일·외부 게시(GUI-D9, DR-67)는 승인되지 않았다.

당시 상태(2026-11-13, main `3aca6b5`):
- 단계 1a·2·3의 오프라인 구현, 두 제공자(Anthropic, OpenAI), `codaryn models`가 main에 있다. 1b는 모의 API 검증까지다.
- 그 위에 단계 4 범용 작업의 P0와 P1 묶음 가운데 Markdown 규칙(U-116), 앱 계층과 독립 GUI, 실행 중 권한 확인(엔진·앱 계층·CLI는 U-74, U-108~U-110, U-137, GUI의 OS 대화상자는 U-124)이 있다.
- **실제 Anthropic API와 실제 OpenAI API는 한 번도 호출하지 않았다.**
- 사용성 개선 N-1~N-28은 main에 들어 있다(N-28은 시험 수정). N-11은 단계 5로 미뤘고, N-13은 DR-20이 대체했다.
- 단계 4는 P0와 P1 묶음 가운데 Markdown 규칙까지 구현했다. 단계 5는 독립 GUI를 구현했지만 완료가 아니다(CLI의 앱 계층 이행과 설치 패키지가 없다). 단계별 판정은 [설계 대조 조사](reviews/2026-11-13-design-gap-survey.md) 3절에 있다.

세부는 [개발 진행 현황](progress.md)과 [PM 상태](pm-status.md), 단계별 완료 기준은 [단계별 계획](roadmap.md)을 따른다.

## 문서 목록

### 기준 문서

| 문서 | 내용 |
| --- | --- |
| [사용 안내](usage.md) | 설치, 키 없는 체험, 처음 설정(`init`·키·모델), 설정, 점검(`doctor`), 실행, 재수정 반복, 결과, 되돌리기, 가릴 값, 정책, 실제 호출 점검, 점검표, 한계, 문제 해결, 범용 작업(18절), GUI의 파일 보기(19절) |
| [아키텍처](architecture.md) | 요구사항, 모듈 경계, 실행 흐름, Anthropic 연결, 자기 개발 구조. 구현·결정만·설계만을 구분한다 |
| [단계별 계획](roadmap.md) | 단계별 범위와 완료 기준, 현재 상태 |
| [설계 결정](decisions.md) | 확정 사항, 선택 근거, 작업 지시서와 설계 문서 결정의 요약, 미정과 사용자 확인 대기 |
| [CLI·공통 계약](cli-contract.md) | 실행 형식, task와 대본 파일, 도구, 종료 코드, 상태 디렉터리, 설정, 재수정 반복, 보호 경로, 스냅샷과 되돌리기, 단계 3 계약(보호 대상 무결성·`report`·`doctor`·준비 점검·`init`의 제공자 질문), `models`, 사용성 계약, 범용 작업 명령, 제공자 선택 |
| [민감정보 처리](privacy.md) | 치환과 복원, 원문 보호, 외부 전송과 실행 경계 |
| [결정 등록부](decision-register.md) | 결정 번호를 주제별로 찾는 색인 |
| [사람이 직접 하는 점검](manual-checks.md) | 개발 환경에서 확인하지 못해 사람이 직접 해 봐야 하는 점검표 |
| [실제 API 실행 계획](acceptance/live-api-plan.md), [키 없는 Windows 수동 인수](acceptance/windows-keyless-cp54.md) | 인수 자료: 실제 API 실행 계획(아직 실행하지 않음)과 키 없는 수동 인수 절차 |
| [테스트 전략](testing.md) | 자동 테스트, 실제 API 검증, 후보 버전 채택 기준 |
| [유닛 테스트 계획](unit-test-plan.md) | 핵심 계약과 실패 경로, 우선순위, 구현 단계별 테스트 기준 |
| [자기 개발 절차](self-development.md) | 후보 준비, 무결성 확인, 보고서와 검토 순서 |

### 설계 문서 ([색인](design/README.md))

| 문서 | 내용 |
| --- | --- |
| [사용성 검토](design/usability-review.md) | CLI를 처음 쓰는 사람의 관점으로 찾은 문제와 개선안 |
| [UX 설계](design/ux-design.md) | CLI·GUI 공통 UX: 흐름, 문구, 상태 표현, 위험한 동작 확인, 접근성과 언어 |
| [구현 위치표](design/implementation-map.md) | 기능별 구현 파일, 결정 번호, 시험 |
| [어댑터 계약](design/adapter-contract.md) | 어댑터 공통 앱 계층, 이벤트·취소·확인 질문, 줄 프로토콜, CLI 이행 |
| [VS Code 확장](design/vscode-extension.md) | 실행마다 CLI 자식을 부르는 확장의 화면, 명령, 설정, 시험. 설계 기록이다: DR-20으로 만들지 않는다(독립 GUI 하나만) |
| [범용 작업과 작업 종류](design/general-tasks.md) | 문서 작성·자료 분석·파일 정리, 계획 확인과 적용, 사람 확인 |
| [독립 GUI](design/standalone-gui.md) | 비개발자용 GUI의 화면 흐름, 형태 후보와 권고, 보안 경계. 만드는 GUI는 이것 하나다(DR-20, Electron, `gui/`) |
| [GU-9 꾸러미 제안서](design/gu9-packaging-proposal.md) | GUI 로컬 zip 꾸러미(GU-9)의 승인 제안과 사용자 결정. 채택해 실행했다(CP-61, CP-64). 코드 서명·설치 파일·외부 게시는 승인 전이다(GUI-D9) |
| [두 번째 제공자](design/second-provider.md) | OpenAI(Codex 계열)를 두 번째 API 제공자로 더한 설계: 제공자 중립화, 설정에서 제공자 고르기, Responses API 연결, 시험과 보안 점검 |
| [두 번째 제공자 사실 확인](design/second-provider-facts.md) | OpenAI(Responses API)에 대해 공식 문서로 확인한 사실과 미확인 항목. 두 번째 제공자 결정(DR-31)의 사실 기준 |
| [텍스트 편집 UX 검토](design/text-editing-ux.md) | 텍스트 편집 기능의 UX 검토(DR-71): 에이전트의 부분 편집과 GUI에서 사람이 파일을 고치는 화면. 기능 가능성(계약·보안)은 따로 검토한다 |
| [CLI 실행체 이전 준비 점검](design/readiness-check.md) | 빌드·실행 전제 조건 확인(`scripts/check-readiness.mjs`)의 설계와 결정(CP-98) |
| [AX 중간 점검](design/ax-midpoint-review.md), [사용성 중간 점검](design/ux-midpoint-review.md), [첫 사용 준비 검토](design/first-run-contract-review.md) | 설계 중에 한 점검·검토 기록 |

### 협업과 작업 지시

| 문서 | 내용 |
| --- | --- |
| [전문 페르소나](personas.md) | 설계, 구현, 보안, 검증 역할과 제출 기준 |
| [개발 절차](development-workflow.md) | worktree 분리, 작업 배분, 커밋, 검토, 통합과 보고 |
| [개발 진행 현황](progress.md) | 작업 배분, 검토 단계와 실제 검증 결과 |
| [PM 상태](pm-status.md) | PM 체크포인트, 세션 현황, 사용자 확인 대기, 회수 시 인계 방법 |
| [임시 PM 인수인계](pm-handoff.md), `pm-control.json` | 위임 범위, 작업 상태와 PM 회수 절차 |
| [세션 통신](workflows/session-communication.md) | PM과 작업자 세션 사이의 정식 통신 절차 |
| [사용자 결정 대기 항목](operations/pending-user-decisions.md) | 사용자가 정할 항목을 한곳에 모은 정리. 후보 자료: [O-2 후보 표](operations/pending-user-decisions-o2.md), [문구 후보](operations/pending-user-decisions-wording.md) |
| [2026-11-15 인계](operations/pm-handoff-2026-11-15.md), [PM 주기 감시](operations/pm-monitor-2026-11-27.md) | 지난 인계와 PM 감시 운영 기록 |
| [단계 1a 기능 작업 지시서](work-orders/phase-1a.md) | 단계 1a의 기능 범위와 수용 기준 A1~A12(채택 완료) |
| [단계 1a 작업 배분](work-orders/phase-1a-assignments.md) | 세션별 worktree·브랜치·소유 파일, 통합 순서, PM 결정 P |
| [설정 작업 지시](work-orders/phase-1b-config.md) | 설정과 Anthropic 제공자, 결정 C |
| [단계 2 작업 지시](work-orders/phase-2-repair-loop.md) | 재수정 반복과 교차 검토 수정, 결정 R, S, T |
| [단계 3 작업 지시](work-orders/phase-3-self-development.md) | 자기 개발 준비와 `models`, 결정 U(단계 3), V, W, X, Y |
| [사용성 개선 지시](work-orders/phase-4-usability.md) | 사용성 결정 N-1~N-28과 구현 배정 |
| [단계 4·5 설계 지시](work-orders/phase-4-5-design.md) | 설계 배정, 설계 결정(AC, VX, GT, GUI), 교차 검토 뒤 결정(DR-1~DR-9, 앞의 채택보다 우선)과 1차 구현 배정 |
| `reviews/` | 교차 검토·검증 원문 보관. 2026-11-15 정리에서 다른 파일이 이름이나 묶음 패턴으로 가리키지 않는 원문 126개와 옛 지침 사본 `guidelines.md`, 옛 인계 `session-handoff.md`를 지웠다. 날짜 와일드카드로 언급된 원문과 후속 정리한 병합 검토 R-13·R-15·R-21의 전문은 private 저장소 `Codaryn-archive`의 `5b7946cd`에서 같은 경로로 찾을 수 있다. 단계 4·5 설계 검토는 [R-1 검토 보고](reviews/2026-11-12-r1-review-stage-4-5-designs.md) |

## 문서 적용 원칙

사용자의 최신 지시가 문서에 우선한다. 확정된 요구와 관리자 판단, 아직 결정하지 않은 항목을 구분해 기록한다. 문서가 충돌하면 임의로 구현하지 말고 관리자(기본은 Codex, 위임이 active인 동안은 그 위임의 PM)가 해결한다. 설계 문서 사이의 알려진 어긋남은 [설계 문서 색인](design/README.md)에 모은다.

검증은 층을 나눠 기록한다.
- 설계 문서: 문서 간 충돌과 Git 작업 분리를 확인한다.
- 코드: 유닛, 실제 CLI 프로세스 통합, 가짜 HTTP 서버를 쓴 모의 API로 확인한다. GUI는 `gui/tests`의 유닛 시험과 연기 시험(`test:smoke`)으로 확인한다.
- 실제 API 검증: 로컬 자격증명과 모델 설정이 준비된 뒤 사용자가 `tests/live`로 한다. 모의 응답 테스트와 구분한다.
