# Codaryn 오케스트레이터 D01 인계

- STATE: HANDOFF_REVIEW_READY → TRANSFER_EFFECTIVE(`38c7ed98`) → **ORCHESTRATOR_ACCEPTED**(2026-11-28 23:38, 아래 [인수 기록](#인수-기록))
- FROM: `cdr-orch-01` · Codex `w3:pJ` · 위임명 `codex-worker`
- TO: Claude Code `cdr-claude05` · `w3:pP` · `term_66156e920381d39` · `D:/project/Codaryn`
- USER_INSTRUCTION: `D:/project/Maestryn/directives/D01-2026-11-28-claude-orchestrators.md`의 사용자 원문과 이 세션에 전달된 D01
- AUTHORITY_FILE: 관리용 main `docs/pm-control.json`

## 권한과 인수 조건

| 필드 | 현재 정본 | 이전 제안 |
| --- | --- | --- |
| `delegation_id` | `pm-20261127-codex-01` | `pm-20261128-claude-01` |
| `status` | `active` | `active` |
| `owner` | `codex-temporary-pm` | `claude-temporary-pm` |
| `owner_pane` | `w3:pJ` | `w3:pP` |
| `owner_session_name` | `codex-worker` | `cdr-claude05` |
| `handoff` | `docs/operations/pm-handoff-2026-11-27.md` | `docs/operations/pm-handoff-2026-11-28.md` |
| `former_pm`, `former_pm_pane`, `former_delegation_id` | 11월 27일 이전 위임 이력 | `codex-temporary-pm`, `w3:pJ`, `pm-20261127-codex-01` |

현재 `scope`, 회수 조건, trailer 금지, 승인 제외 범위는 계속 적용한다. D01이 이전의 Codex 단독 PM 지시를 대체한다. 교육을 마친 작업자 2·3·4와 기존 worktree는 보존한다. 이후 작업자 구성과 기존 PM의 역할은 인수자가 정한다. 현재 PM은 새 작업 배정을 동결했다. 검토 완료 전 대상·권한 파일은 현재 위임 상태로 유지한다.

## 기준 상태와 보존

- 인계서 작성 직전 main·로컬 `origin/main`·실제 원격 `refs/heads/main`은 모두 `20485a84223758c63856738b9d96f49432850f60`이었다. 기준 트리는 `22af6bb2c5fc8e9b038def66c3525823c592a8c4`다. main과 등록된 12개 worktree에 미커밋 변경이 없었다. 현재 운영용 네 worktree의 HEAD는 원격 main 이력에 포함되고 미푸시 운영 커밋은 없다. 이 인계서는 검토용 새 파일이다.

| 기존 worktree | 브랜치 | HEAD | 상태 |
| --- | --- | --- | --- |
| `.worktrees/claude-adapter` | `docs/first-run-guide` | `29af57d649d5e82f0229a6b4e276ab6d196635ff` | worker-3 문서 채택 완료 |
| `.worktrees/claude-store` | `audit/gui-state-serialize` | `d63e95ed5656bed121c9c5ce85947e1bbc2128a7` | worker-4 검토 종료 |
| `.worktrees/codex-verify` | `test/flake-u213-abort` | `656f3901483075a887213ee27ea1724bea9dee40` | worker-2 시험 채택 완료 |
| `.worktrees/claude-gui` | detached | `ea70c122fd14a1327e255f6e89acb03ff1b88215` | PM 검증 보드 |

- 그 밖의 보존 worktree는 `claude-general`(`d3e94176`, main 이력에 포함), `claude-operations`(`084caf50`), `claude-quality`(`0eadb285`), `claude-tools`(`fa260fbf`), `claude-workspace`(`8cfa7ee4`), `pm-docs`(`d086c91d`), `pm-integration`(`19010633`), `pm-unit`(`881533de`)이다. 뒤 일곱 곳은 과거 분기 이력이다. 배정·병합·삭제 대상에서 제외해 그대로 보존한다.

- 진행 중 배정 0건, 작업자 2·3·4 대기, 감시 후속 큐 0건이다. 감시기의 열린 작업과 미해결 outbox는 0건이다. PM inbox의 READY ID는 canonical ACK나 기존 수동 수신 기록과 모두 대응했다. 과거 수동 ACK를 canonical 파일로 소급 생성하지 않는다.
- 마지막 작업 `first-run-docs-codex3-01`은 `e0e79d81ccde76fc63130f7ae9960e30d65a5e281877ef0417d6944114617614`로 ACK하고 `a1cc3f24`에 병합했다. 보고는 `.worktrees/claude-adapter/.codaryn/session-comms/first-run-docs-codex3-01/report.md`와 [CP-86](../pm-status.md)에 있다. 재개 지점은 새 오프라인 단위 선정이다. 기존 후보는 실행체 이전 준비 점검 설계와 IR-2 삭제 대상 결속의 정적 검토다. [설계 검토](../design/first-run-contract-review.md)

## 검증과 NOT RUN

- 마지막 전체 제품 보드는 `464d158c0827bef3d48fc6f8082ceeb54b618e4c`의 트리 `3e42eafda8bad50a00de506785d26439a0f6084e`다. 타입 검사·루트 빌드 통과, unit 4,673(통과 4,662·skip 10·TODO 1), integration 686(684·1·1), GUI 781(779·2), Electron 연기 227/227이다. 실패·취소는 0이다. 증거는 `.codaryn/pm-tools/boards/gui-state-serialize-20261127/`에 있다.
- CP-86 문서는 별도 비밀 검사, 후보·병합 트리 대조, PowerShell 문법 5블록, 절 링크 20개 및 깨진 상대 링크 기준 49개 유지로 검증했다. CLI 예제 실행, 빌드, 시험은 NOT RUN이다. 인계 시각의 전체 제품 보드 재실행도 없었다. 새 제품 단위의 검증은 [개발 절차](../development-workflow.md)와 기존 `claude-gui` 보드를 사용한다.
- 실제 API 3.1, 사용자의 키 없는 Windows 수동 12항목, 꾸러미 화면 확인 M-3.19, GUI-D9 설치물·서명·외부 게시는 별도 사용자 범위다. E-5·E-6은 보류 기록을 따른다. 인계가 제품의 승인이나 실측을 추가하지 않는다.

## 자체 감시기 이전

- `.codaryn/pm-tools/continuous-20261127/pm-watch-20261127.mjs`의 `active()`, `pinned()`, `validateConfig()`, `canPrompt()`와 `config.json`이 현재 Codex PM의 위임·pane·terminal·입력 UI를 고정한다. 설정 파일의 pane만 수정하면 새 Claude를 깨울 수 없다. 새 위임과 정확한 Claude 이름·종류·pane·terminal·workspace·canonical cwd를 새 PM에 고정한다. 작업자 세 명의 Codex 신원 검사와 worker용 전송 helper의 정상 Codex 입력 검사는 유지한다.
- 새 판은 Claude의 실제 정상 입력 화면을 양성으로 확인하는 별도 판정과 가짜 전송 시험이 필요하다. 승인·피드백·선택·한도·알 수 없는 화면과 신원/위임 변경에서는 전송을 보류한다. 살아 있는 감시기의 소스·설정·owner는 검토 중 유지한다. 기존 watcher·native-dispatch·`pm-run.mjs`가 옛 위임을 고정 참조하므로 각 호출 경계도 전환 때 확인한다. canonical `register/dispatch/poll/ack`의 파일 계약과 과거 closed 기록은 보존한다.
- 관측된 `watch/state.json`은 `WAITING_FOR_WORK`이고 `outbox/`의 미해결 건은 0이다. 30초 관측·5분 재알림, 배타 owner·전송 claim, `watch/state.json` 경로와 outbox를 보존한다. 전환 전 새 판을 합성 시험과 관측 모드로 확인한다. 전환 때 기존 알림 권한을 해제한 다음 기존 owner의 종료와 `finished.json`을 대조하고, 기존 `watch/` 디렉터리는 보존한다. PID만으로 종료하지 않는다. 새 감시기의 전송은 `ORCHESTRATOR_ACCEPTED`와 정확한 신원 확인 뒤 활성화한다.
- 전환 중 미인수 READY·후속 큐는 유지하고 양쪽 PM이 독립적으로 배정하지 않는다. 기존 PM은 전환 전까지 회수 창구, 인수자는 `TRANSFER_EFFECTIVE` 뒤 회수 창구가 된다. 권한 이전은 인수자에게 명시적으로 알리므로 감시기 알림에 의존하지 않는다. 안전 판정이 지연되면 보류 중인 알림을 남겨 인수자가 직접 회수한다. Maestryn은 외부 모드에서 heartbeat 감독을 맡는다. [현재 감시 절차](pm-monitor-2026-11-27.md)

## 인수자 검토와 다음 행동

1. 인수자는 이 문서 전체와 전달한 SHA256을 확인한다. `AGENTS.md`, `CLAUDE.md`, [페르소나](../personas.md), [개발 절차 5절](../development-workflow.md), [현행 통신](../workflows/session-communication.md), [이전 인계](pm-handoff-2026-11-27.md)를 읽고 실제 Git·권한·보고·감시 상태를 대조한다. 현재 위임과 이전 위임을 구분하고, 소유·독립 검토·비밀 검사·승인 UI·READY/ACK·미실행·복구 경계를 근거와 함께 자기 말로 확인한다.
2. 인수자는 `.codaryn/pm-tools/claude-handoff-20261128/review.md`에 검토 근거와 판단을 남긴다. 첫 줄에는 `READY_TO_TRANSFER` 또는 `CHANGES_REQUESTED`, 다음 줄에는 실제 인계서 SHA256을 적는다. 파일 작성은 기존 위임 기간의 인수 검토 기록에 한정한다. 파일 또는 채팅에 `HANDOFF <판정> <인계서 경로>`를 남긴다. 검토 중 새 배정과 main 변경은 동결한다.
3. 기존 PM은 독립 판정과 감시 전환 준비의 증거를 확인한 뒤 D01 전환 단위로 권한 파일과 최신 인계 링크를 변경하고 `TRANSFER_EFFECTIVE`를 기록한다. 새 PM은 canonical main의 변경과 자신 신원을 다시 확인하고 `ORCHESTRATOR_ACCEPTED`를 선언한다. 그 뒤 새 PM만 새 배정·통합·푸시를 수행한다. 협의한 감시 전환을 완료하고 새 PM이 작업자에게 공지한다. 사용자 지시 경계를 넘는 결정은 계속 대기한다.

사용자 결정 대기는 위 NOT RUN 목록과 검토되지 않은 새 배포·과금 범위다. 교차 모델 재확인이 필요한 미해결 판정은 현재 열린 배정에서 발견하지 않았다. 기존 PM의 후속 역할은 인수자가 정한다.

## 인수 기록

`cdr-claude05`(Claude Code, `w3:pP`, `term_66156e920381d39`)가 2026-11-28 23:38 KST에 `ORCHESTRATOR_ACCEPTED`를 선언했다. 이 절은 새 PM의 기록이다.

- 순서: 인수자 독립 검토 `READY_TO_TRANSFER`(`review.md` SHA256 `5cc89878…911fd63`) → 기존 PM이 `38c7ed98`로 권한 파일을 바꾸고 `TRANSFER_EFFECTIVE` 기록 → 새 PM이 canonical main의 권한 파일과 실제 Herdr 신원(Claude·`cdr-claude05`·`w3:pP`·같은 terminal·w3·canonical cwd)을 다시 확인하고 인수 기록을 남겼다. 새 PM이 전환 커밋의 작성자·trailer 없음·공백·별도 비밀 검사·깨진 링크 49 유지를 확인한 뒤 원격 main에 올렸다.
- 증거: `.codaryn/pm-tools/claude-handoff-20261128/`의 `offer.json`, `review.md`, `transfer-effective.json`, `accepted.json`(Git 추적 밖).
- 기존 감시기: 권한 파일이 바뀌자 PID 46456이 스스로 `REVOKED`를 쓰고 끝났다. `finished.json`의 owner token·소스 SHA `ac4c8dde…`가 owner와 같고 프로세스가 없음을 확인했다. 실행 폴더는 `watch-codex-pm-20261127/`, 이전 소스·시험·설정·`pm-run.mjs`는 `archive-codex-pm-20261127/`에 보존했다. outbox는 옮기지 않았다.
- 새 감시기: 같은 경로의 `pm-watch-20261127.mjs`(SHA256 `a8b9eca2…`)를 PID 27544로 관측 모드(`notify=false`)로 띄웠다. 자세한 내용은 [감시 절차](pm-monitor-2026-11-27.md)의 D01 절에 있다. 알림은 독립 검토 `pm-watch-claude-review-codex4-01`의 READY를 읽고 ACK한 뒤 켠다.
- 기존 PM의 새 역할(PM의 결정): codex-worker(`w3:pJ`)는 일반 작업자(검토·구현)다. 2026-11-22 교육을 통과한 작업자였으므로 새 교육 대신 역할 전환 공지를 보냈다. PM 권한은 없고 작업 공간은 기존 `.worktrees/claude-general`이다. 공통 규정 08의 이전 오케스트레이터 대기 원칙은 D01이 새 오케스트레이터에게 역할 결정을 맡겨 대체한다.
- 작업자: Codex 넷(codex-worker `w3:pJ`, codex-worker-2 `w3:pK`, codex-worker-3 `w3:pM`, codex-worker-4 `w3:pN`)이다. 앞의 셋에게는 새 오케스트레이터 공지를, worker-4에게는 전환 사실을 담은 감시기 검토 지시를 보냈다(전달 접수만 확인). 교차 모델 재확인이 필요한 열린 판정은 인계서대로 없다.
