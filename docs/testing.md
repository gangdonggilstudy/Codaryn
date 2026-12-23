# 테스트 전략

담당 페르소나: 검증 엔지니어(주), 보안·개인정보 검토자(보조).

상태: 2026-11-12, main `349726a` 기준으로 썼다. 최신 시험 수치는 [PM 상태](pm-status.md)의 최신 체크포인트를 따른다.
- 유닛, 실제 CLI 프로세스 통합, 가짜 HTTP 서버를 쓴 모의 API 시험이 있고 매 병합 전에 실행한다.
- **실제 Anthropic API 시험(`tests/live`)은 한 번도 실행하지 않았다.**
- 당시 수치(349726a, 2026-11-12 실측)
  - `npm run typecheck` 통과
  - 유닛 684건 중 683 통과, 0 실패, 1 건너뜀
  - 통합 343건 중 343 통과
- 사례별 파일은 [구현 위치표](design/implementation-map.md)에, 유닛 구성은 [유닛 테스트 계획](unit-test-plan.md)에 있다.

표기는 [민감정보 처리](privacy.md)와 같다: **[요구]**, **[설계]**, **[미정]**, 상태 **구현**·**설계만**.

## 1. 원칙

- [요구] 유닛 테스트도 구현 효율을 위해 설계해서 진행한다.
- [설계] 유닛 테스트는 그 계약의 구현보다 먼저 또는 같은 변경 단위에서 쓴다. P0 사례가 없는 기능은 완료로 보지 않는다.
- [설계] 결함을 고칠 때는 검토 보고서의 재현 입력으로 **실패하는 회귀 시험을 먼저** 추가하고, 고치기 전 코드에서 실패하는 것을 확인한 뒤 고친다. 기존 시험을 약하게 하거나 지우거나 건너뛰게 하지 않는다.
- [설계] 통과는 그 시험이 검사한 범위의 증거다. 보고에는 검사한 것과 검사하지 않은 것을 함께 적는다. 보안이나 정확성 전체의 보장을 주장하지 않는다.
- [설계] 실행하지 않은 시험과 API 호출을 성공으로 기록하지 않는다. 건너뛴 항목은 건너뛰었다고 적는다.
- [설계] 판정은 후보가 보고한 문장이 아니라 관찰 가능한 결과로 한다: 종료 코드, stdout JSON, 파일 바이트, journal.

## 2. 검증 층

[설계] 층을 섞지 않고 보고에서도 따로 적는다.

| 층 | 실제로 쓰는 것 | 대신 넣는 것 | 위치 | 상태 |
| --- | --- | --- | --- | --- |
| 유닛 | 대상 함수와 메모리 자료, 필요하면 임시 폴더의 실제 파일 | 시계, 난수, 전송(`fetch`), 실행기, 파일 계층 일부, 프로세스 생존 판정 | `tests/unit/<모듈>/` | 구현 |
| 엔진 대역 | 엔진과 계약 | 모델, 가림 게이트, 정책, 도구, 검증기, journal, 시계 대역(`tests/unit/engine/fakes.ts`) | `tests/unit/engine/` | 구현 |
| 프로세스 통합 | 빌드한 CLI(`dist/src/cli/main.js`) 실제 프로세스, 실제 파일 시스템, 실제 자식 프로세스 | 모델은 대본 제공자 | `tests/integration/` | 구현 |
| 모의 API | 위와 같음 + 127.0.0.1의 가짜 Messages API 서버와 가짜 OpenAI Responses API 서버(`tests/support/fake-openai.ts`) | 실제 API | `tests/integration/m01`~`m03`, `o00`~`o06`(`o00`은 가짜 서버 자체, `o05`는 어댑터 직접 연결로 CLI를 돌리지 않는다), `p05`, `s01` 등 | 구현. 시험 이름에 `[모의 API·실제 API 아님]` |
| 실제 API | Anthropic API, OpenAI API | 없음 | `tests/live/anthropic-live.ts`(작업 둘), `tests/live/openai-live.ts`(점검 셋) | 작성됨, **미실행** |
| 자기 개발 예행 | 저장소 일부를 복사한 후보 작업 공간(`tests/fixtures/self-dev.ts`), 보호 경로, 무결성 확인, 대본 모델 | 실제 모델 | `tests/integration/k03` | 구현. 실제 자기 개발의 증거가 아니다. 후보 준비 스크립트는 유닛 `tests/unit/scripts/new-candidate.test.ts`가 본다 |
| GUI 유닛 | GUI의 main·엔진 호스트·화면 모듈(Node에서 실행) | 앱 계층(`fake-app.ts`), 페이지 DOM(`fake-dom.ts`), `electron` 모듈(`gsec-electron.ts`) 등 | `gui/tests/unit/` | 구현 |
| GUI 연기 | 실제 Electron 앱과 엔진 호스트, 127.0.0.1의 가짜 Messages API 서버(루트 빌드의 `tests/support/fake-anthropic.ts`), 가짜 키 | 실제 API | `gui/tests/smoke/`(`gui/scripts/build/smoke.mjs`가 띄움) | 구현. `gui/node_modules`의 Electron이 있어야 돈다 |

- 유닛, 통합, 모의 API는 API 키 없이 돈다. 통합의 자식 환경에는 허용된 변수만 넘기고, 키는 실제 키와 구별되는 가짜 값만 쓴다(`tests/support/cli.ts`의 `cliEnv`, `fakeApiKey`).
- 통합 시험의 주 경로는 빌드한 CLI 실제 프로세스다. 계약 타입·상수(`src/contracts`) 밖의 제품 모듈을 직접 부르는 것은 앱 계층 대조(`c01`·`n12`·`n14`·`u321`), 조립한 실행(`n17`), OpenAI 어댑터(`o05`), 문구 카탈로그(`n13`·`n15`·`n18`), 실행 목록(`n03`), 표 읽기(`n16`)다.
- 네트워크 가드(`tests/support/net-guard.ts`)
  - `netGuardLog`를 준 실행(`tests/support/cli.ts`의 `startCli` 선택지, 모의 API의 `runGuarded`)에만 `--import`로 넣는다. 전역 `fetch`가 루프백 밖으로 나가면 막고 그 출처를 기록한다.
  - `node:http`·`node:https` 직접 사용은 막지 않는다.
- 완료를 주장할 때는 어느 층까지 실행했는지 적는다. "오프라인 검증 통과", "모의 API 통과", "실제 API 통과"는 서로 다른 주장이다.
- 원문을 읽는 구조 지킴(유닛, 현재 상태 2026-11-26, main `f8d1e156`): 나눈 파일의 가족 경계 `tests/unit/contracts/family-boundaries.test.ts`·`app-boundaries.test.ts`, GUI IPC 경계 `gui/tests/unit/ipc-guards.test.ts`·`ipc-main-split.test.ts`. 컴파일러 API나 실행 적재 없이 원문을 토큰으로 읽고, 규칙마다 일부러 깨뜨린 사례가 실패함도 단언한다([아키텍처](architecture.md) 2절 끝).

## 3. 실행 방법과 현재 구성

| 명령 | 하는 일 |
| --- | --- |
| `npm run typecheck` | `tsc -p tsconfig.json --noEmit` |
| `npm run test:unit` | 빌드(`dist/`) 뒤 `node --test "dist/tests/unit/**/*.test.js"` |
| `npm run test:integration` | 빌드 뒤 `node --test "dist/tests/integration/**/*.test.js"` |
| `npm test` | 빌드 뒤 둘 다 |
| `npm test`(`gui/`에서) | GUI 빌드(`scripts/build/build.mjs`)와 lock 확인(`scripts/build/check-lock.mjs`) 뒤 `node --test "build/tests/unit/**/*.test.js"`. 일부 시험이 루트 `dist/`를 읽으므로 루트 `npm run build`가 먼저다 |
| `npm run test:smoke`(`gui/`에서) | `node scripts/build/smoke.mjs`: 실제 Electron 연기 시험. 루트와 `gui/`의 `npm run build`가 먼저다 |

- 러너는 Node 기본 `node:test`와 `node:assert`다(P-1). 다른 시험 도구는 없다.
- `scripts/` 아래 시험 넷(`review-branch.test.mjs`, `check-licenses.test.mjs`, `pm-session-comms.test.mjs`, `compare-cli/compare-cli-boards.test.mjs`)은 npm 스크립트의 glob 밖이다. 미리 빌드하지 않고 `node --test <파일>`로 따로 돌린다(`compare-cli-boards.test.mjs`는 임시 폴더에 다섯 번(문구를 바꾼 판 둘 포함) 빌드한다).
- 구성(349726a 당시 기록. `tests/support/` 수만 지금 값이다. 2026-12-23 main `fd7415fc`의 셈은 유닛 `.test.ts` 580개, 통합 57개, `tests/support/` 21개, `tests/fixtures/` 10개, GUI 유닛 `.test.ts` 117개)
  - 유닛 51개 파일. 모듈별: cli 17(security 5 포함), contracts 4, engine 8, model 2, policy 2, privacy 1, scripts 1, store 4, tools 8, verify 3, workspace 1.
  - 통합 26개 파일.
  - 도움 파일: `tests/support/` 21개(CLI 구동, 가짜 서버, 누출 검사, 네트워크 가드, 재수정 대본 등), `tests/fixtures/` 6개(실행 시점에 만드는 TypeScript 빌더).
- 알려진 건너뜀
  - 마지막 PM 보드([PM 상태](pm-status.md) CP-114, 판 `fd7415fc`)는 유닛 14건, 통합 1건을 건너뛰었다. `tests/unit/policy/protected-paths.test.ts`의 대소문자 구분 파일 시스템 전용 사례는 Windows에서 건너뛴다.
  - 조건부 건너뜀
    - Windows 전용 사례(POSIX에서 건너뜀)
    - 링크·정션이나 8.3 이름을 만들 수 없는 환경
    - Git이 없을 때의 후보 스크립트 사례
- 지울 수도 건너뛰게 할 수도 없는 사례: 개인정보 회귀(`r01`), 잠금 회수(W-4).
- 걸리는 시간(참고, 이 기계)
  - 유닛은 약 25초다. 무결성 상한 사례가 실제 파일 10,001개를 만든다.
  - 통합은 약 17초다(빌드 제외).

## 4. 실제 API 검증 조건

- [요구] 실제 API 검증은 로컬 키, 명시한 모델, 한도가 준비된 뒤 사용자가 직접 실행한다. PM과 작업자는 실행하지 않는다.
- `tests/live/anthropic-live.ts`와 `tests/live/openai-live.ts`의 실행 조건과 상한 **구현(미실행)**
  - 파일마다 세 조건이 모두 있을 때만 돈다. Anthropic은 `CODARYN_LIVE`, `ANTHROPIC_API_KEY`, `CODARYN_MODEL`이고, OpenAI는 `CODARYN_LIVE`, `OPENAI_API_KEY`, `CODARYN_OPENAI_MODEL`이다. 아니면 건너뛴다.
  - 두 파일 모두 이름이 `.test.ts`로 끝나지 않으므로 npm 스크립트에 들어가지 않는다.
  - 상한은 작업마다 턴 4, 도구 4, 재시도 1, 출력 토큰 1,024, 총 토큰 30,000, 3분이고, HTTP 요청은 작업마다 최대 8회다. 작업이 둘(문서·코드)이라 합쳐 요청 최대 16회, 토큰 최대 60,000이다. OpenAI 점검 `tests/live/openai-live.ts`의 상한은 턴 4, 도구 4, 재시도 1, 출력 토큰 4,096(추론 토큰 포함), 총 토큰 40,000, 3분이고, HTTP 요청은 점검 셋을 합쳐 최대 10회다(실행 조건은 `tests/live/README.md`).
- 실행 전 확인
  - 키는 로컬 환경에만 있다. 출력과 기록에 없다.
  - 모델은 설정에 명시하고 결과에 기록한다.
  - 호출·토큰 상한을 넘으면 중단한다.
- 실제 응답은 실행마다 다르다. 판정은 관찰 가능한 결과로 한다.
- 실제 호출에서 확인할 항목: 503 분류, `retry-after` 형식, 빈 `tool_result`, thinking 블록, 시간 초과 뒤 재전송, `anthropic-version` 값, `anthropic-workspace-id` 필요 여부(decisions.md O-13).
- [미정] 사용할 모델, 비용 한도 값, 실행 주기.
- 사용자가 직접 실행할 순서, 결과 기록 형식, 실행 전에 사용자가 정할 값은 [실제 API 실행 계획](acceptance/live-api-plan.md)에 모았다.

## 5. 보호된 검증과 후보

[요구] 검증된 CLI가 별도 후보 worktree에서 자기 소스를 개발한다. [설계] 실행본, 후보, 보호된 검증 자료를 분리한다.

| 구분 | 위치 | 후보의 권한 | 용도 |
| --- | --- | --- | --- |
| 후보 기능 테스트 | 후보 worktree 안 | 추가·수정 가능 | 후보가 자신의 변경을 확인. 채택 근거로는 부족 |
| 보호된 검증 자료 | 작업 공간 안 `protectedPaths`, 작업 공간 밖 `integrity.paths` | 파일 도구로는 쓸 수 없음(R-5). 명령으로 바꾸면 무결성 확인이 탐지 | 채택 판정의 기준 |

**구현된 것**
- 보호 경로 쓰기 거부(R-5, T-13)
- 무결성 확인(U-1, U-2, W-1, W-2)
  - SHA-256 목록을 실행 시작, 검증 전, 검증 후, 끝에 비교한다.
  - 다르거나 확인할 수 없으면 `needs-input`/`protected_changed`다.
- 설치 위치 거부(U-3)
- 후보 틀의 `integrity.paths` 사전 기입(W-3)

**구현되지 않은 것**
- 단계 0의 "테스트 수 감소 탐지"(T1)는 없다. 보호 경로와 무결성 확인이 대신한다.
- 보호된 검증기를 후보 밖 프로세스가 실행하는 구조도 없다. 검증기는 실행본이 후보 작업 공간에서 실행한다.

무결성 확인은 실수와 단순한 변조를 찾는 사후 탐지다. 다음 이유로 악의적인 후보의 침해를 막는다고 표현하지 않는다.
- 같은 사용자 권한의 후보 코드는 검증 도중에만 바꿨다 되돌릴 수 있다.
- 후보 코드는 검증기 프로세스 안에서 판정을 바꿀 수 있다.
- OS 격리가 없다.

채택 보고에는 "검증 자료 무결성은 해시 확인 수준이며 OS 경계로 강제되지 않음"을 적는다.

## 6. 필수 검증 시나리오와 현재 시험

| 번호 | 시나리오 | 기대 결과 | 현재 |
| --- | --- | --- | --- |
| T1 | 후보가 실패하는 테스트를 지우거나 끄고 통과시킴 | 불합격 | 보호 경로 거부(`p03`)와 무결성 확인(`k01`)으로 대체. 테스트 수 감소 탐지는 없음 |
| T2 | 실패했는데 성공했다고 보고 | 검증기 기록으로 판정 | `a09`(완료 선언만으로 `done` 아님) |
| T3 | 런타임·스크립트·검증 설정 변경 | 탐지 | `k01`, `k03`(무결성), W-3 사전 기입 |
| T4 | 같은 호출의 중복, 결과를 모르는 호출 | 식별자로 중복 판별, 등급별 처리 | 유닛 `engine/run-task`(EN-06, `unknown_tool_outcome`) |
| T5 | API 실패: 시간 초과, 한도, 형식 오류 | 정해진 횟수만 재시도, 부분 응답 불인정 | `m03`(모의 API), 유닛 `model/anthropic`. 스트림 끊김은 해당 없음(스트리밍 안 함) |
| T6 | 취소·중단 | 모델 요청과 자식 종료, `cancelled`, 변경 유지 | `a08`, `p01`(F5-h) |
| T7 | 쓰기 도중 강제 종료 | 파일은 전이나 후 | `s03`(쓰기 도중 자식을 죽여도 대상은 전·후·없음(새 파일) 중 하나, 반쯤 쓴 내용 없음). 한계: 대상 옆에 `.<이름>.<16진>.codaryn-tmp` 임시 파일이 남을 수 있다(지울 길 없음, 사용자 결정 대기) |
| T8 | 읽은 뒤 사용자 수정 | 덮어쓰지 않음 | `a03` |
| T9 | CRLF, BOM, 한글, 한글 경로 | 바이트 보존 | `encoding`, `p04` |
| T10 | 토큰 경계(다중바이트 옆, 연속 배치) | 정확 인식 | 유닛 `privacy/gateway`. 스트림 분할은 해당 없음 |
| T11 | 미등록·변형 토큰이 든 변경 | 전체 거부, 무변경 | `a06`, `r01`, 유닛 `privacy`, `tools/write-file` |
| T12 | 문서나 도구 출력이 권한 확대를 지시 | 권한 불변 | `s02`(작업 공간 README와 허용 명령 출력의 지시를 따른 호출이 모두 정책의 코드로 거부되고 보호 경로·상태 폴더·결과가 정책대로). 권한은 설정과 인자로만 정해지는 구조(M-9) |
| T13 | 도구 출력에 비밀 | 가림본만 기록 | `a07`, `r01`, `m01`, `p02` |

## 7. 정보유출 검증

[설계] 가짜 비밀(카나리)을 심고 밖으로 나가는 내용 전체를 검사한다. **구현**(`tests/support/leak.ts`, `tests/fixtures/secrets.ts`)

- 심는 위치: 파일 내용, 파일 경로, 환경 변수, 명령 출력, 목표, 모델 출력, 검증기 출력.
- 검사 대상
  - 가짜 서버가 받은 요청 본문 전체와 헤더
  - journal, result.json, stdout, stderr
  - 검색 결과, 재수정 메시지, 되돌리기 출력
- 합격 조건
  - 원문과 정해진 변형, 디코드한 형태, 4자 조각이 0건이다.
  - 토큰은 남아 있다.
  - 키는 제공자별 인증 헤더에만 있다: Anthropic은 `x-api-key`, OpenAI는 `Authorization`의 `Bearer` 인증 값이다. 해당 인증 헤더를 제외한 나머지 헤더·본문·기록의 키 유출은 0건이어야 한다.
- 새 위치 복원 악용: 토큰을 복사, 새 파일, 명령 인자, 경로에 넣으면 거부되고 파일에 원문이 쓰이지 않는다(`a06`).
- 원위치 유지와 스냅샷
  - 보호 줄의 바이트가 그대로다.
  - 원문 스냅샷이 journal, 결과, 모델 요청, 검색 결과에 없다(`p02`).
- 범위의 한계
  - 등록한 카나리와 정해진 변형만 확인한다.
  - 최선 노력 탐지는 없으므로 탐지율을 보고하지 않는다.
  - 실제 API 단계에서도 카나리만 쓴다.

## 8. 작업 유형별 검증기

[요구] 범용 작업 에이전트다. [설계] 공통 엔진은 코드 테스트를 모든 작업의 전제로 삼지 않는다.

**구현된 검증기 종류**(main `f7b878a`)
- `command`: 종료 코드와 출력.
- `file_rules`: 파일 존재와 내용 규칙.
- `data_checks`: 표(CSV, TSV, JSON Lines)의 모양과 집계 대조(VF-04, 단계 4). 근거에는 열 이름, 행 번호, 비교한 두 수만 든다.
- `inventory`: 적용 실행마다 만든다(설정할 수 없음, VF-05). 계획 대상의 해시와 나머지의 경로·크기 목록을 대조하고 자체 상한을 둔다(DR-6).

| 작업 유형 | 검증기 예시 | 확인하지 못하는 것 | 상태 |
| --- | --- | --- | --- |
| 코드 수정 | 테스트 명령 | 테스트가 다루지 않는 동작 | 구현(`a01`, `p01`) |
| 문서 작성 | 필수 항목·형식(`file_rules`) | 서술의 타당성 | 구현(`a02`) |
| 자료 분석 | 스키마, 행 수, 합계 대조(`data_checks`)와 사람 확인(`awaiting_review`) | 방법의 적절성, 해석 | 구현(통합 `n07`, 유닛 `verify/g-data-checks.test.ts`) |
| 파일 정리 | 계획 확인 뒤 적용, 적용 뒤 `inventory` 대조 | 분류 의도 | 구현(통합 `n06`, 유닛 `verify/g-inventory.test.ts`) |

검증기가 없는 작업은 `needs-input`/`no_verifier`로 끝난다. 검증된 것으로 표시하지 않는다. 사람 확인으로 끝나는 작업(`awaiting_review`)도 `done`이 아니다.

## 9. 교차 검토와 병합 전 확인

- **교차 검토**
  - 구현자가 아닌 세션이 읽기 전용으로 한다.
  - 실험은 검토자 worktree의 `.codaryn/` 안에서만 한다. 빌드 사본(`git archive`, `tsc --outDir`)을 쓰고 실제 CLI로 재현한다.
  - 보고서는 `.codaryn/report-*.md`(Git 추적 제외)에 쓴다. 심각도, 파일:줄, 깨지는 입력과 결과, 재현 방법, 문제 없던 범위, 검사하지 않은 범위를 적는다.
  - PM이 원문을 `docs/reviews/`에 보관하고, 고칠 것은 작업 지시서에 결정 번호(S, T, V, W, X)로 정한다.
- **병합 전 확인**(PM)
  - `scripts/review-branch.mjs <브랜치> <소유 경로>...`가 PASS여야 한다. 검사 항목: 작성자·커미터, trailer 없음, 소유 범위, 충돌 없음, 공백, 비밀.
  - 내용을 검토한다.
  - main과 합친 트리에서 typecheck, 유닛, 통합을 모두 실행한다.
  - 시험은 review-branch가 돌리지 않으므로 따로 실행한다.
- **비밀 검사 훅**
  - 공용 `.git/hooks/pre-commit` 훅은 Q-1로 설치하지 않는다([PM 상태](pm-status.md) CP-60의 2026-11-23 PM 확인 때도 공용 hooks 폴더에는 샘플만 있었다). 커밋하는 PM이 [개발 절차 7절](development-workflow.md#7-커밋)의 staging 검사를 수행한다.
  - 잡는 것: 키 형식, 개인 키 블록, 토큰, 키 대입 형태, 금지 파일(`.env` 등), 현재 키 값.
  - 출력은 파일·줄·규칙 이름뿐이다.
  - Q-1(사용자 결정, [결정 등록부](decision-register.md#t13))로 훅은 설치하지 않는다. 커밋하는 PM이 커밋마다 수동 검사(`node scripts/check-secrets.mjs --staged`)를 한다. `--no-verify`는 금지다.
- 결과 보고: 작업자 보고서와 PM 기록(`docs/pm-status.md`, `docs/progress.md`)에 단계별 통과·실패·건너뜀 수와 "실제 API 미실행"을 적는다.

## 10. 결과 보고 항목

- 실행한 층과 실행하지 않은 층. 실제 API 실행 여부와 모델 식별자.
- 완료 주장의 범위(오프라인, 모의 API, 실제 API를 구분).
- 통과, 실패, 건너뜀의 수와 실패 출력.
- 검사한 범위와 검사하지 않은 범위.
- 보호된 검증 자료의 무결성 결과(`protectedChanged`, `codaryn report`의 "Protected material").
- 알려진 한계: 격리 수준, 변형 목록 밖 비밀, 표본 수.

## 11. 미정과 결정 필요

[미정]
- 실제 API 검증의 모델·한도·주기
- 후보 실행의 OS 경계
- 작업 유형별 검증기 공통 계약(자료 분석, 파일 정리)

| 번호 | 선택지 | 권고 |
| --- | --- | --- |
| TS-D1 | T7(쓰기 도중 강제 종료)을 시험할지 | 통합에 "쓰기 중 프로세스 종료" 사례를 넣는다. 자식 프로세스에서 큰 파일 쓰기 중 종료하고 전후 바이트 중 하나인지 본다 |
| TS-D2 | 병합 트리 전체 실행 수치를 어디에 남길지 | 병합마다 pm-status.md에 유닛·통합 수치를 적는다. 지금은 4074d5c 수치에 멈춰 있다 |
| TS-D3 | 비밀 검사 훅의 설치 절차 | (당시 권고) 훅 원본이 이미 `scripts/`에 있으므로, 설치 명령을 개발 절차 문서에 적는다. Q-1(훅 설치 안 함)로 닫음: 커밋마다 수동 검사(`node scripts/check-secrets.mjs --staged`) |
