# PM 주기 감시와 후속 배정 (2026-11-27, D01 전환 2026-11-28)

## D01 전환: Claude PM 감시 (2026-11-28, 현재)

사용자 지시 D01로 PM이 Claude Code `cdr-claude05`(`w3:pP`)가 되었다. 감시기는 같은 경로 `.codaryn/pm-tools/continuous-20261127/`에서 계속 돌고, 대상 PM만 바뀌었다. 아래 2026-11-27 절의 동작(30초 관측, 5분 재알림, 배타 owner·claim, outbox 복원, 상위 경로 링크 거부, 모드별 ACK, 보고 본문 비열람, 자동 배정·ACK 없음)은 그대로다.

- **권한·신원:** `pm-20261128-claude-01`·`active`·`owner_pane=w3:pP`·`owner_session_name=cdr-claude05`가 아니면 멈춘다. 이전 위임에서도 멈춘다. PM은 Claude 종류, 이름 `cdr-claude05`, `w3:pP`, `term_66339167f457d4`(2026-12-12 재부팅 뒤 2026-12-22 D06 재결속, 그 전 `term_6617461dbfb3d4`(D03, [CP-97](../pm-status.md))), w3, canonical cwd에 고정한다. 이전 PM codex-worker(`w3:pJ`, 작업 공간 `claude-general`)를 넷째 worker로 더했다. D06([CP-105](../pm-status.md))부터 worker 넷도 Claude 종류이며 슬롯 이름(`codex-worker`~`codex-worker-4`)을 고정 ID로 유지한다. 이름 없는 신원은 PM·worker 모두 받지 않고, 입력은 PM 신원(이름·pane·terminal)일 때만 한다.
- **입력 판정:** PM 창을 `--format ansi`로 읽는다. Claude의 입력 상자(가로선, `❯` 줄, 가로선)가 있고 그 아래가 빈 줄이나 알려진 대기 상태 줄(`⏵⏵ auto mode on`과 `(shift+tab to cycle)`·`N shell(s)`·`N background task(s)`·`↓ to manage` 구간, `? for shortcuts`, 정확한 `Update available! Run: winget upgrade Anthropic.ClaudeCode`)뿐일 때만 입력 가능으로 본다. `❯` 뒤 글자는 Claude Code의 다음 입력 제안처럼 모든 글자가 흐림(SGR 2)일 때만 받는다. 흐림이 아닌 글자, 알 수 없거나 불완전한 SGR, 메뉴 항목처럼 시작하는 글, 선택 화면 문구, 권한·한도·모델 전환·피드백·설문 화면, `esc to interrupt`가 붙은 작업 중 상태, 알 수 없는 줄은 보내지 않고 다음 관측으로 남긴다.
- **활성화:** `config.json`의 `notify`가 true이고 `.codaryn/pm-tools/claude-handoff-20261128/accepted.json`에 이 PM의 정확한 `ORCHESTRATOR_ACCEPTED` 기록이 있을 때만 알린다. 2026-11-29 03:38 KST에 codex-worker-4의 세 번째 재검토(`pm-watch-claude-rereview-codex4-03`, 보고 `2b4647ab…`)가 새 발견 0건으로 활성화를 권고해 PM이 `notify` 한 항목만 true로 바꿨다(CP-89). 실제 알림 접수는 다음 READY 때 outbox의 ACCEPTED 기록으로 따로 확인한다.
- **전환 기록:** 이전 감시기 PID 46456은 권한 변경을 관측해 스스로 `REVOKED`로 끝났다(`finished.json`의 owner·소스 SHA 일치). 실행 폴더는 `watch-codex-pm-20261127/`, 이전 소스·시험·설정·launcher·`pm-run.mjs`는 `archive-codex-pm-20261127/`에 있다. 새판은 독립 검토 네 번을 거쳐 v1(`a8b9eca2…`, PID 27544) → v2(`ec3b9a42…`, PID 45172, PWC-1) → v3(`05ca431a…`, PID 17852, PWC-1-R1과 실제 대기 화면) → v4(`bc976f38…`, PID 32224, PWC-2·PWC-3)로 바뀌었다. 매번 `stop.json`으로 끝내고 실행 폴더(`watch-claude-observe-v1`~`v3`)를 보존한 뒤 다시 띄웠다. v4 자기 시험은 43/43, 검토자 재현 13/13이다. 배치된 v4 소스로 실제 PM 창을 읽은 판정은 사용 한도 안내가 있을 때 보류, 정상 대기 화면에서 입력 가능이었다(`claude-handoff-20261128/idle-check-v4*.json`). 장기 운영은 아직 확인하지 않았다. 이전 PM이 따로 만든 `pm-watch-20261128-claude.mjs`·`start-watch-20261128-claude.mjs`는 배치하지 않았고, 그중 인수 기록 확인은 새판에 들였다.
- **보류 표시와 저장 실패 처리(v5, 2026-12-08, [CP-104](../pm-status.md)):** 총괄 지휘관 협의 C03 후속으로 `watch/state.json` 최상위에 `hold_reason`·`pm_misses`를 더했다(WH-D1). 2026-12-04 13:53 KST에 v4가 `state.json` 교체 rename의 `EPERM`으로 끝난 일(기록 `watch-v4-eperm-20261204/`)을 고쳐 저장 실패가 루프를 끝내지 않게 했다(WH-D2). 멈춤·회수 확인을 진단 PM 조회보다 먼저 하고(WH-D1a), `NOTIFIED`는 연속 실패 수를 0으로 되돌린다(WH-D1b). WH-D1은 codex-worker-3가 구현하고 codex-worker-4가 검토했다(High·Medium 0). WH-D2·D1a·D1b는 사용자 지시 D05로 PM이 구현하고 독립 문맥 Claude 하위 에이전트가 검토했다(High·Medium 0, Low 6 중 3 보완·3 수용, 보완분 재확인). 자기 시험 59/59. 임시 v4(`40252b81…`, PID 46732)를 `stop.json`으로 끝내고 실행 폴더 `watch-v4-interim-20261206/`, 소스 `archive-v4-40252b81/`을 보존한 뒤 v5(`602c61a4…`)를 띄웠다.

## 2026-11-27 Codex PM 감시 (이력)

사용자가 임시 PM에게 세션 상태를 주기적으로 확인해 후속 배정이 멈추지 않게 하고, 같은 workspace에 추가한 Codex 세션을 교육 후 쓰라고 지시했다. 권한 기준은 관리용 main의 `docs/pm-control.json`에 있는 `pm-20261127-codex-01`·`active`·`owner_pane=w3:pJ`다. 이 운영은 실제 API·키 조회·설치/서명/외부 게시의 승인을 넓히지 않는다.

| 담당 | pane | 도구 작업 공간 | 교육 |
| --- | --- | --- | --- |
| 임시 PM codex-worker | w3:pJ | 관리 main | 기존 작업자, 사용자 임시 위임 |
| codex-worker-2 | w3:pK | codex-verify | 기존 통과 |
| codex-worker-3 | w3:pM | claude-adapter | 보고 전체/SHA·14답 확인, 수동 ACK·통과 |
| codex-worker-4 | w3:pN | claude-store | 보고 전체/SHA·14답 확인, 수동 ACK·통과 |

작업 공간은 모두 기존 `.worktrees` 아래 공간을 재사용한다. claude-gui는 PM 보드다. Claude 두 세션에는 새 일을 배정하지 않는다. 도구 cwd와 Herdr TUI cwd는 구분하며 다른 프로젝트의 pane이나 표시된 session ID를 추정해 사용하지 않는다.

## 감시와 알림

- 이 환경에 로컬 Codex 세션을 깨우는 예약 API가 없어 PM 소유의 로컬 Node 감시기를 사용한다. 경로는 main `.codaryn/pm-tools/continuous-20261127/`이며 소스는 `pm-watch-20261127.mjs`, 설정은 `config.json`, 후속 처리 메모는 `continuation.md`다. 이 폴더는 Git 추적 대상이 아닌 실제 운영 근거다.
- 30초마다 등록한 작업의 READY/ACK와 세 작업자의 실제 Herdr 상태를 읽는다. config의 pane·terminal·workspace·Codex 종류·cwd를 대조한다. PM의 표시 이름이 사라지는 현상에는 고정된 PM pane/terminal/cwd만 허용하고, 다른 명시 이름이나 worker 이름 소실을 허용하는 변경은 아니다.
- READY, 보고 없이 대기/차단한 작업자, 명시적 후속 큐가 있으면 PM이 idle/done인 정상 `Ask Codex` 입력 상태일 때만 PM에게 점검 prompt를 보낸다. working/신원 불일치/알 수 없는 UI/선택 화면이면 입력하지 않고 다음 관측에 남긴다. 반복 알림의 최소 간격은 5분이다.
- 감시기는 보고 본문을 읽거나 ACK/채택하거나 worker에게 작업을 자동 전송하지 않는다. 깨어난 PM이 실제 본문 전체·SHA·증거를 읽고 ACK한 뒤 독립 검토·검증·후속 배정을 수행한다. 정상 worker 전달도 실제 상태/입력 UI 확인 뒤 명시 pane으로 한 번만 한다. 전송 접수는 STARTED/READY/인수가 아니다.
- `watch/state.json`의 최상위 `hold_reason`은 정상일 때 `null`, 전송 보류나 비정상 관측일 때 사유 문자열이다. 우선순위는 `delivery_unresolved`(전송 결과 미확인·기록 실패) → `orchestrator_unavailable`(PM 신원 진단 조회 연속 2회 이상 실패) → `ui_unconfirmed`(PM 화면 미확인·차단)이고, 그 밖의 보류·중지·회수 상태는 상태 이름의 소문자다. `pm_misses`는 그 연속 실패 수다. 작업자 신원 불일치는 `workers[].status`에만 남긴다.
- 매 관측은 `stop.json`과 위임 회수를 먼저 확인하고, 아니면 일이 없어도 고정 PM 신원을 진단 조회한다. 이 조회는 전송 근거가 아니며 실제 전송은 기존 신원·화면·재확인·claim 조건을 모두 통과해야 한다. 전송에 성공한 `NOTIFIED`는 연속 실패 수를 0으로 되돌린다.
- `state.json` 교체 rename이 다른 프로세스의 열람 등으로 `EPERM`·`EACCES`·`EBUSY`가 되면 50·100·200·400·800ms 간격으로 다시 시도한다(합계 1.55초). 그래도 실패하면 그 저장만 건너뛰고 `watch/stderr.log`에 오류 코드·관측 번호·시각 한 줄을 남긴 뒤 다음 관측에서 다시 저장한다. 루프는 멈춤·회수로만 끝난다. `at`이 오래되고 stderr에 줄이 쌓이면 저장 실패가 이어지는 것이다.
- 새 작업은 canonical 통신 도구의 register/dispatch → started/ready → PM 전체 읽기·hash/ACK를 쓴다. 새 3/4의 교육과 첫 배정 때 쓴 수동 보고/ACK는 별도 근거로 보존한다. [통신 절차](../workflows/session-communication.md)의 고정된 옛 PM 자동 전송 gate를 위장하지 않는다.

## 종료·재시작·모호한 전송

- `watch/state.json`이 현재 건강 상태, `watch/owner.json`이 PID·시작·소스 SHA다. owner는 배타 생성하므로 중복 실행하지 않는다. PM 회수/위임 불일치나 `watch/stop.json` 종료 요청을 관측하면 멈춘다. 임의 PID 종료나 창/서버 재시작으로 해결하지 않는다.
- 전송 claim/결과는 실행 폴더와 분리된 `outbox/`에 배타 공개한다. claim만 남거나 UNKNOWN/기록 실패가 있으면 재시작해도 알림을 보류한다. accepted 시각을 복원해 cooldown도 유지한다. PM이 실제 전송 여부를 확인한 사건에만 key별 명시적 해결 기록을 남길 수 있으며 자동 해결·모호한 재송신은 없다.
- 재시작 전 PM은 기존 owner의 PID·명령줄·시작/종료 기록과 미해결 outbox를 확인한다. 종료를 확인한 실행 폴더를 보존한 뒤에만 `start-watch.mjs`를 기존 Node로 숨김 실행한다. outbox는 옮기거나 초기화하지 않는다. source/config/log/receipt의 기존 상위 junction/링크와 namespace 밖 경로를 거부한다.
- 이는 OS 서비스나 클라우드 예약이 아니다. PC/Herdr가 꺼졌을 때 자동 재기동하지 않으며, 다시 켠 뒤 PM이 미인수 보고와 감시 상태를 회수한다. 같은 terminal의 세션 교체, 검사 직후 UI/경로 변경, 전원/디스크 장애까지 완전히 보장하지 않는다. 고정 Herdr 설치 경로가 바뀌면 PM이 확인해야 한다.

## 검토와 실제 확인

- PM 자신의 구현을 worker-4가 독립 검토했다. 첫 검토는 PWR-1(재시작 후 미해결 전송), PWR-2(상위 경로 링크), PWR-3(ACK 모드 구분)를 지적했고 모두 보완했다. 재검토 보고 `83991adc…b2130cd`에서 세 항목 닫힘·새 발견 0을 확인해 ACK한 뒤 notify를 활성화했다.
- 최종 모의/합성 디스크 시험은 22/22, 실패·취소·skip·TODO 0이다. 두 새 Node 프로세스의 outbox 복원과 자기 임시 fixture의 기존 상위 junction 거부를 포함한다. 실제 daemon 전체 재시작/PM 알림 접수/장기 수명을 모두 검증한 수치는 아니다.
- 실제 관측에서는 코드 SHA가 재검토 후보와 일치하는 감시기가 worker READY/ACK와 PM_WORKING을 읽고 입력을 보류함을 확인했다. notify 활성화는 그 뒤 설정 한 항목으로 수행했다. 실제 알림 접수는 후속 idle 때의 outbox accepted 기록으로 따로 확인한다.
- 작업자 이름 3/4를 추가한 통신 변경은 전용 시험 164/164, 합친 타입 검사 exit 0, unit 4,673건(4,662 통과·10 skip·1 TODO), integration 686건(684 통과·1 skip·1 TODO), 실패·취소 0 뒤 채택했다. 라이브 전송과 교육 통과는 이 fake 시험 수치와 별도다.

현재 배정과 채택 판은 [PM 상태](../pm-status.md)의 최신 체크포인트를 따른다. 사용자가 승인을 남겨 둔 범위만 남으면 그 사유를 기록하고, 진행 중인 척하기 위해 불필요한 작업이나 반복 시험을 만들지 않는다.
