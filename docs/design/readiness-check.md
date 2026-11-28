# CLI 실행체 이전 준비 점검

2026-11-29 · 설계 제안 · 기준 `3a000262` · 수석 아키텍트, CLI 개발자

**권고.** 빌드 전에는 소스에 포함된 `node scripts/check-readiness.mjs --purpose build|run`으로 한 가지 행동의 전제 조건을 확인한다. `package.json`의 런타임 요구를 읽는 순수 판정을 기존 `doctor`와 공유한다. 준비 점검의 결과는 세 항목에서 실제 확인한 범위와 다음 행동을 보여 준다. 이번 문서는 계약과 수락 기준을 제안한다.

- **[확정 요구]** 읽기 전용으로 런타임, 의존성, 실행체를 따로 확인한다. 설치·빌드·실행체 기동·외부 요청·사용자 홈과 전역 PATH 변경을 수행하지 않는다. 제품 실행 뒤의 설정·작업 공간·실행 정책은 기존 `doctor`가 점검한다. [선행 설계 검토](first-run-contract-review.md)
- **[관리 제안]** 아래 진입점, 상태 집계, 메타데이터의 증거 수준은 구현 후보의 기준이다. 출력과 범위의 확정이 필요한 항목은 7절에 적었다.

## 1. 현재 구현과 점검 경계

| 현재 근거 | 설계에 반영할 경계 |
| --- | --- |
| `package.json:8–13,20–32`에 Node `>=26.0.0`, `bin.codaryn`, TypeScript 빌드 명령과 개발 의존성이 있다. CLI 런타임 외부 의존성은 선언돼 있지 않다. | 소스 점검은 런타임을 별도로 확인하고 빌드 목적과 실행 목적에서 필요한 의존성을 구분한다. |
| `README.md:15–29`, `docs/usage.md:18–39`는 버전 확인, 설치, 빌드, 진입 파일과 `--version` 확인을 수동 절차로 분리한다. | Node를 호출해 진입점의 스크립트가 시작돼야 구조화 결과를 얻는다. Node가 없거나 스크립트 자체를 읽을 수 없는 런타임에서는 기존 수동 확인이 출발점이다. 이 경우는 점검 **미실시**다. |
| `src/app/doctor.ts:58–66`은 `nodeVersion`의 첫 조각을 정수로 바꿔 `src/app/doctor-checks.ts:23`의 상수 26과 비교한다. `src/app/doctor.ts:504–516`의 설치 위치 점검은 실행 공간과의 겹침을 확인한다. | 현재 `doctor`가 빌드 전 확인과 의존성 존재 검사를 해 준다고 안내하지 않는다. 준비 점검의 상태는 기존 설치 위치 보호와 독립적이다. |
| `gui/scripts/package/plan.mjs:219–239`의 배포용 루트 `package.json`은 `name`, `version`, `type`만 담는다. 동봉 Node와 엔진의 배치는 소스 CLI의 `bin`과 다르다. | 소스 메타데이터를 사용하는 공용 판정의 GUI 연결에는 배포 메타데이터 변경 또는 명시적으로 주입하는 판본 결속 자료가 먼저 필요하다. |

## 2. 진입점과 관측 범위 [관리 제안]

- **소스 1차.** `node scripts/check-readiness.mjs --purpose build`와 `--purpose run`을 제공한다. 선택지는 `--json`, 사람용 `--lang ko|en`이다. `--purpose`는 필수다. 스크립트 경로에서 Codaryn 루트를 한 번 정한다. 실행 cwd·부모 프로젝트·전역 모듈 경로를 검색하지 않는다. `[미정]` 사전 점검기 자체의 실행 하한은 Node 18 계열 안정판을 후보로 삼고 실제 지원판은 별도 오프라인 검증으로 확정한다. 이 하한은 제품의 `engines.node` 요구와 별개다.
- **외부 경계.** 로컬 배포 루트의 허용된 상대 경로에 한해 크기가 제한된 메타데이터와 파일 종류·존재를 확인한다. 홈·설정·키·프로세스 환경의 값, npm 캐시와 저장소는 조회하지 않는다. Node 버전은 현재 점검 프로세스의 `process.versions.node`에서 얻는다. 절대·바깥 경로, UNC·장치, 배포 내부 링크나 정션은 대상 파일을 읽기 전에 거부한다. 관측할 수 없는 경로나 파일시스템 동작은 `unknown`으로 남긴다. 파일 존재 검사에 대한 경계이며, 동시 변경이나 플랫폼 격리에 대한 보장은 제공하지 않는다.
- **계층.** CLI 인자 해석 → 배포 메타데이터·파일 관측 어댑터 → 순수 판정 → 출력의 순서다. 순수 판정은 버전 문자열, 플랫폼·아키텍처, 필수 메타데이터, 각 파일의 `regular`·`absent`·`unreadable`·`refused` 관측을 받는다. 외부 경계에서만 파일을 읽고 패키지의 코드나 진입 파일을 import·실행하지 않는다.
- **링크·동봉 배포.** 향후 링크 설치에는 실제 연결된 패키지 루트의 점검 진입점을 제공한다. 링크를 따라 임의 경로를 찾는 동작은 추가하지 않는다. 동봉판은 신뢰 기준이 고정된 배치 정보에서 대상 OS·아키텍처·Node 버전과 digest·실행 진입점·의존성 정책을 얻는다. 점검을 띄운 호스트 Node와 동봉 Node를 별개로 취급하며, 동봉 버전은 로컬 파일의 digest가 배치의 고정값과 결속된 경우에만 그 버전으로 판정한다. 신뢰 기준 또는 읽기 근거가 없으면 `unknown`이다. 동봉판 점검 진입점과 배치는 후속 승인 단위다.

## 3. 상태와 런타임 단일 판정 [관리 제안]

| 항목 | `confirmed` 확인됨 | `not_ready` 부적합/부재 | `unknown` 확인 불가 | `not_applicable` 해당 없음 |
| --- | --- | --- | --- | --- |
| `runtime` | 선택한 런타임의 해석 가능한 안정판이 배포 요구를 충족 | 확인된 버전이 요구보다 낮거나 정책상 제외하는 시험판. 동봉판은 필수 Node의 부재·digest 불일치도 포함 | 버전·요구 해석 실패, 메타데이터 부재·권한 문제·동봉 버전 결속 자료 없음 | 지원하는 첫 배포에서는 사용하지 않음 |
| `dependencies` | 현재 목적의 지원되는 필수 패키지 집합에 대해 이름·잠긴 버전과 표기된 빌드 도구 진입 파일을 대조 | 대조할 필수 패키지·빌드 도구 파일 부재 또는 잠긴 버전 불일치 | lock 부재·파싱 실패·root 선언 불일치, 권한 문제, 필수 집합을 확정할 수 없는 배치 | 실행에 외부 패키지가 필요 없다는 메타데이터가 유효함 |
| `executable` | 선언한 진입 파일을 배포 루트 안의 읽을 수 있는 일반 파일로 확인. 결속 자료가 있으면 일치 | 선언한 파일 부재, 일반 파일 아님, 신뢰할 결속 자료와 파일이 불일치 | 선언 누락·해석 불가·읽기 거부·안전한 관측 불가 | 배포 계약이 해당 종류의 진입점을 제공하지 않는다고 명시한 경우 |

### 의존성과 실행체의 증거

- `build`는 빌드용 개발 의존성까지 확인한다. v1은 manifest와 root가 일치하는 `package-lock.json` v3의 로컬 npm 배치에서 필수 패키지 명세와 정확한 lock 버전을 대조한다. `node_modules` 존재, 이전 `npm ci` 종료 코드, lock의 `integrity`만으로 설치 파일을 확인했다고 표시하지 않는다. 파일 이름은 확인된 lock 키에서만 만들고 lock의 URL에 접속하지 않는다. 확인됨의 범위는 선언된 필수 파일과 설치 메타데이터로 한정한다.
- 현재 lock은 `@types/node`의 `undici-types`도 요구하고, TypeScript 7은 플랫폼별 선택 의존성을 가진다(`package-lock.json:4–31,338–411`). `[추정]` Windows x64 빌드에 대응 네이티브 패키지가 필요할 것으로 보고, 채택 전 검증자가 실행기 배치 계약을 별도로 확인한다. 확인된 플랫폼 패키지의 `os`·`cpu`, 버전과 도구의 진입 파일을 대조하며 해당 플랫폼용 패키지가 필요한 경우 본체만 발견하면 `not_ready`다. 다른 플랫폼용 선택 패키지는 요구하지 않는다. 빌드 도구가 새 배치나 의존성 구조를 쓰고 필수 선택을 확정할 수 없으면 `unknown`을 반환한다. 설치 메타데이터와 정해진 파일 검사는 npm의 실행 가능성, 패키지 전체 무결성, 빌드 성공을 측정하지 않는다.
- `run`은 개발 의존성을 요구하지 않는다. 현재 소스 CLI의 유효한 `package.json`에 런타임 의존성이 없으면 `dependencies=not_applicable`이며 이 목적으로 `node_modules`를 읽지 않는다. 나중에 런타임 의존성이 추가되면 해당 배포가 제공하는 필수 범위만 대조하고 범위를 확인할 수 없으면 `unknown`이다.
- 진입 파일의 확인은 파일 상태다. 결속 자료가 없으면 JSON의 `executableBinding=unknown`, `launch=not_checked`를 따로 표시한다. 판본 결속 자료가 배포 메타데이터와 파일의 digest를 함께 고정하면 그 범위만 `match`로 표시한다. `mismatch`면 파일이 있어도 `not_ready`다. 기존 산출물은 결속 근거가 없을 수 있으므로 확인이 필요하면 먼저 같은 소스에서 다시 빌드하고 사용자가 `--version`으로 기동을 확인한다. 이 점검이 그 명령을 호출하지 않는다.

### `engines.node`의 단일 원천

- 원천은 선택된 배포의 `package.json` `engines.node`다. 소스에서 사전 점검기와 빌드된 `doctor`가 같은 배포의 엔진 요구를 넘겨 순수 비교 함수를 호출한다. v1 권고는 현재 manifest에 맞춘 `>=N.0.0` 안정판 요구다. `process.versions.node` 형태의 `major.minor.patch` 전체를 해석해 안전한 정수 범위로 확인한다. `26.0.0-nightly.1`처럼 형식을 해석할 수 있는 시험판은 정책상 부적합, `26x.0.0`처럼 해석할 수 없는 문자열이나 v1이 지원하지 않는 엔진 범위는 확인 불가로 판정한다. 다른 범위가 필요하면 요구 문법과 표시 계약을 함께 확장한다.
- `src/support/node-requirement.js` 같은 한 개의 표준 JS 모듈을 소스 스크립트에서 직접 사용한다. 타입 설명은 JSDoc으로 붙이고, 빌드에는 이 파일만 정확히 포함해 같은 모듈을 `dist/src/`의 대응 경로에 방출한다. `tsconfig.json:5–10,21`은 현재 TS만 포함하므로 허용 파일과 방출 결과를 구현 단위에서 검증한다. 전처리로 숫자를 복사하는 생성물은 공용 모듈 방출이 불가능할 때만 검토한다. 그 경우 입력 SHA와 두 소비자의 버전 행렬·바이트 대조를 게이트로 삼는다.
- 설치 위치와 버전 탐색은 `src/app/input/install.ts:11–44`의 코드를 재사용하되 기존 `findInstall` 반환 계약을 보존한다. 같은 설치 manifest 읽기에서 런타임 요구를 별도 값으로 넘긴다. CLI 조립(`src/cli/main.ts:171,343–353`)과 앱 조립(`src/app/environment.ts:128–141`, `src/app/settings-commands.ts:79–87`)이 같은 입력과 판정을 사용한다. 기존 `isFile` 불리언만으로는 부재와 I/O 실패를 가를 수 없으므로 사전 점검의 관측 포트는 파일 상태를 명시적으로 보존한다. `REQUIRED_NODE_MAJOR` 호환 export는 7절의 결정 대상이다.
- GUI 꾸러미는 이 전환의 선행 조건이다. `gui/scripts/package/plan.mjs:184–205`의 `.js` 엔진 수집이 공용 모듈을 포함하고 필수 목록·누락 검사가 이를 지키도록 한다. `rootPackageJson`에 같은 source manifest의 `engines.node`를 넣고 기존 payload 무결성 검증에 포함한다. 구 꾸러미에 메타데이터가 없으면 새 판정의 확인 불가로 처리한다. 출력 활성화는 이 GUI 영향 검토와 소스·꾸러미 대조를 마친 합친 판에서 한다. GUI 꾸러미의 빌드·서명·배포 승인은 이 설계와 별개다.

## 4. 사람용 출력과 자동화 계약 [관리 제안]

- `build`에서 필요한 항목은 런타임과 빌드 의존성이다. 실행체 상태도 보고하되 기존 실행체의 유무는 빌드 가능을 좌우하지 않는다. `run`은 런타임·실행 의존성·진입 파일 상태를 사용한다. `not_applicable`은 유효한 메타데이터가 대상을 제외할 때만 집계에서 통과로 본다. 실행 목적 자체를 제공하지 않는 배포를 선택하면 `unsupported_purpose`로 차단한다.
- 전체 상태는 필요한 항목에 `not_ready`가 있으면 `blocked`, 그 밖에 `unknown`이 있으면 `unknown`, 모두 관측 범위 안에서 충족하면 `ready`다. `nextAction`은 런타임 → 의존성 → 실행체 순서에서 가장 먼저 확인·보완할 조치다. 따라서 런타임이 불명인 상태에서 의존성 부재가 함께 나와도 런타임을 먼저 확인한다. `ready` 후 `build`는 `build_source`, `run`은 `verify_launch`를 안내한다. `ready`의 범위는 해당 목적에서 점검한 전제 조건이다.
- 기본 stdout은 목적, 항목별 상태·근거, 다음 행동, 기동 미실시와 판본 확인 범위를 정해진 순서로 보여 준다. `--lang`의 명시 선택만 읽고 기본은 `en`이다. 빌드 전에는 `src/i18n/language.ts:3–6`의 환경·설정·OS 우선순위나 컴파일된 메시지 카탈로그를 호출하지 않는다. bootstrap의 작은 고정 한·영 문구를 코드 ID로 대응하고 `doctor` 쪽은 기존 카탈로그를 쓴다.
- `--json`은 터미널·파이프 모두 stdout에 UTF-8 ASCII 호환 JSON 한 줄을 출력한다. `schemaVersion=1`, `kind=readiness`, `distribution=source`(후속 `bundled`), `purpose=build|run|null`, `status`, `exitCode`, `checks`, `executableBinding`, `launch`, `nextAction`을 고정한다. `checks`의 원소는 `id`, `status`, `reason`을 가진다. 평가는 `runtime`, `dependencies`, `executable` 순서로 각 한 번 표시한다. `executableBinding`은 `match|mismatch|unknown|not_applicable`, `launch`는 `not_checked`다. 실제 경로, 읽은 문자열 원문, 스택을 싣지 않는다. 런타임 버전과 요구를 싣는다면 형식 검증을 거친 값만 별도 필드로 추가하는 안을 확정한다.

| 구분 | `reason`과 `nextAction`의 고정 코드 후보 |
| --- | --- |
| 런타임 | `node_supported`, `node_below_requirement`, `node_prerelease`, `node_requirement_unknown`, `node_version_unknown`. 부적합에는 `use_supported_node`, 불명에는 `check_runtime_metadata`를 안내한다. |
| 의존성 | `required_files_match`, `required_file_missing`, `dependency_version_mismatch`, `dependency_evidence_unknown`, `no_runtime_dependencies`. 부재·불일치는 `install_build_dependencies` 또는 `check_run_dependencies`, 불명은 `check_dependency_metadata`를 안내한다. |
| 실행체 | `entry_present`, `entry_missing`, `entry_wrong_type`, `entry_unconfirmed`, `entry_binding_mismatch`, `entry_not_offered`. 소스의 부재·불일치는 `build_source`, 읽기 불명은 `check_entry_access`, 실행을 제공하지 않는 경우 `choose_supported_purpose`를 안내한다. 배포에서 바꿀 수 없는 파일은 해당 배포 판본을 다시 확인하는 조치로 연결한다. |

| 프로세스 종료 | JSON `status` | 읽는 방법 |
| --- | --- | --- |
| 0 | `ready` | 요청 목적의 관측된 전제 조건을 충족 |
| 1 | `blocked` | 확인된 부적합·부재 또는 지원하지 않는 목적 |
| 2 | `invalid_arguments` | 인자 누락·중복·알 수 없는 옵션. `checks=[]`, `purpose=null`, 결속·기동은 `not_applicable`과 `not_checked`, 다음 행동은 `fix_arguments` |
| 3 | `unknown` | 필요한 항목에 불명이 있어 결과 확정 불가 |

`--json` 출력 예시를 위한 합성 입력은 지원 런타임, 확인된 빌드 의존성, 부재한 실행체다.

```json
{"schemaVersion":1,"kind":"readiness","distribution":"source","purpose":"build","status":"ready","exitCode":0,"checks":[{"id":"runtime","status":"confirmed","reason":"node_supported"},{"id":"dependencies","status":"confirmed","reason":"required_files_match"},{"id":"executable","status":"not_ready","reason":"entry_missing"}],"executableBinding":"not_applicable","launch":"not_checked","nextAction":"build_source"}
```

- **기존 고정 출력 영향.** 새 진입점은 `CommandOutput`이나 `codaryn`의 기존 `--json`·TTY 분기와 별도다. `DoctorOutput`, 항목 순서, 0·3·1 종료값과 그 밖의 CLI 종료 계약은 유지한다(`docs/cli-contract.md:159–165,781–789`, `src/contracts/commands.ts:170–226`). `doctor`가 공용 판정을 사용하면 지원되는 안정판과 낮은 안정판의 기존 메시지·텍스트 ID·인자를 보존할 수 있다. 시험판·비정상 버전·요구 자료 누락은 기존 숫자 접두 비교와 결과가 달라질 수 있다. 불명은 기존 `fail` 상태에 대응하고 전용 문구 ID를 제안한다. 메시지 ID·JSON `text`·전체 결과의 변화는 계약 담당이 승인할 때 고정 출력에 별도 기록한다(`src/contracts/human-messages.ts:632–633`, `tests/unit/cli/sp0-expected.ts:301`).

## 5. 위치·배포·라이선스 [관리 제안]

| 선택지 | 판단 |
| --- | --- |
| 소스의 `scripts/check-readiness.mjs`에서 표준 JS 공용 판정을 가져옴 | **1차 권고.** 현재 Windows PowerShell 안내에서 명시 실행할 수 있고, `dist`나 npm 의존성을 불러오기 전에도 동작한다. `package.json:14–19`의 배포 목록에는 `scripts/`가 없으므로 소스용으로 문서화한다. |
| npm 배포에 별도 보조 진입점 포함 | 링크·설치된 패키지에서 쓸 때 진입점과 공용 모듈의 실제 상대 배치를 검증한 뒤 추가한다. 기존 `bin.codaryn`의 의미는 유지한다. |
| GUI나 동봉 배포 진입점 | 배치 메타데이터와 플랫폼에 맞는 증거가 생긴 뒤 같은 비교기를 연결한다. 실행체가 뜨기 전의 검사와 기존 패키지 무결성 검사를 중복해 약화하지 않는다. |
| PowerShell·POSIX 셸에 버전 규칙을 별도 작성 | Node 없음 안내에는 가능한 수동 대안이다. 자동 점검의 버전 규칙은 같은 JS에서 사용해 두 규칙이 갈라지는 일을 피한다. |

Node 표준 모듈을 사용하고 외부 코드·의존성·실행체를 추가하지 않는 제안이다. 새 라이선스 항목은 없다. 향후 동봉 런타임이나 helper를 배포하면 기존 Node LICENSE·NOTICE·무결성과 새 반입 지침을 그 단위에서 확인한다. [DR-75 지침](../development-workflow.md#라이선스와-외부-자료-dr-75)

## 6. 합성 수락 조건 [관리 제안]

의존성·실행체 파일 상태와 버전은 순수 함수에 주입한다. 한 종류의 테스트로 로컬 파일 경계와 출력까지 추정하지 않는다. 모든 아래 사례는 설계한 oracle이며 이번 작업에서는 **NOT RUN**이다.

| 고정 입력 | 항목 oracle `runtime / dependencies / executable` | 전체 oracle과 행동 |
| --- | --- | --- |
| 지원 런타임 `26.0.0`, 필수 빌드 파일 있음, 실행체 없음 | `confirmed / confirmed / not_ready` (`build`), `confirmed / not_applicable / not_ready` (`run`) | `build` `ready` 0 → `build_source`. `run` `blocked` 1 → `build_source`. 두 경우 모두 기동 미실시 |
| 비지원 안정판 `25.9.0`, 진입 파일 있음 (`run`) | `not_ready / not_applicable / confirmed` | `blocked` 1 → `use_supported_node`. 실행체 관측은 독립적으로 보존 |
| 지원 런타임, TypeScript 본체 또는 필수 네이티브 패키지 부재, 진입 파일 있음 | `confirmed / not_ready / confirmed` (`build`), `confirmed / not_applicable / confirmed` (`run`) | `build` `blocked` 1 → `install_build_dependencies`. `run` `ready` 0 → `verify_launch`와 판본 결속 불명 표시 |
| 지원 런타임에서 진입 파일 확인의 `EACCES`·`EPERM` (`run`) | `confirmed / not_applicable / unknown` | `unknown` 3 → `check_entry_access`. 파일 부재로 안내하지 않음 |
| 동봉판 대상 OS·아키텍처가 맞고 버전·Node digest·진입 파일이 결속된 합성 배치 (`run`) | `confirmed / not_applicable / confirmed` | `ready` 0 → `verify_launch`. 실행체와 런타임 결속의 근거를 보존하고 호스트 Node 버전은 판정에 쓰지 않음 |

- **정상·경계.** `>=26.0.0` 바로 아래·동일·위, `>=27.0.0`으로 바꾼 합성 manifest의 두 소비자 동치, lock 패키지와 버전 일치, 실행체 존재·결속 `unknown` 출력, UTF-8 ASCII JSON 한 줄과 전체 종료 코드 일치, 한·영 사람이 읽는 고정 출력을 대조한다. `doctor` 안정판 고정 JSON·번역·GUI 전달의 회귀도 비교한다.
- **음성.** 버전 해석 불가, prerelease, 지원하지 않는 요구 문법, manifest/lock 손상, 설치 버전과 lock 불일치, OS가 다른 선택 패키지만 존재, 디렉터리인 진입점, 신뢰된 digest 불일치, 링크·바깥 경로 거부, 두 가지 이상 불량이 있을 때 런타임 우선 안내, 누락·중복·알 수 없는 인자를 확인한다. 각 파일 경계에서 실패를 주입하고 키·경로 원문과 임의 OS 오류 문구가 출력에 섞이지 않는지 확인한다.
- **미실시·독립 산출.** Node 없음과 점검기를 띄울 수 없는 Node는 바깥 합성 하네스에서 점검 미실시로 기록한다. 빌드·실행체 기동·실제 설치·외부 접속은 준비 점검의 성공 지표에서 제외한다. 정적 합성과 실제 파일 사본·프로세스 합성 시험을 나누고, 제품 코드에는 시험 전용 환경 변수·플래그를 넣지 않는다(`docs/development-workflow.md:116`). 검증자는 명령·고정 입력·예상/관측 바이트·종료·미실시를 남긴다.

## 7. PM 결정과 구현 순서 [미정]

| 결정 대상 | 선택지와 권고 | 완료 근거 |
| --- | --- | --- |
| 진입점 및 bootstrap 지원판 | 소스 `scripts/`부터 제공한다. bootstrap 최소 실행판과 Windows 우선 범위는 검증 후 표기한다. | 미빌드·`node_modules` 없음에서 스크립트가 결과를 냄. 해당 런타임이 없으면 수동 안내로 이어짐 |
| 런타임과 `doctor` 고정 출력 | 같은 소스 JS 모듈을 권고한다. 레거시 `REQUIRED_NODE_MAJOR`가 필요하면 원천 manifest에서 빌드 때 파생한 호환 export로 유지한다. 제거는 공개 경계 영향을 검토해 결정한다. `unknown`·시험판 전용 고정 문구를 승인할지 별도로 정한다. | `tests/unit/app/u324-doctor-helpers.test.ts:26–27`의 기존 export 근거를 대조하고 source·CLI·앱·패키지 판정과 기존 고정 출력을 보드로 확인 |
| 빌드 의존성 근거 | 표준 v3 배치와 현재 빌드 도구의 필수 플랫폼 패키지까지만 판정한다. 준비 범위가 늘 때마다 작동 근거를 확정한다. | 본체만 있는 양성처럼 보이는 입력의 거부와, 타 플랫폼 선택 항목 부재의 정상 통과 |
| 실행체 판본 및 동봉판 | 소스 v1은 결속 자료 부재를 표시한다. 꾸러미 규격과 배포 승인은 별도 단위로 결정한다. | 부재와 불일치, 호스트/동봉 런타임 구분의 고정 oracle |
| 공개 출력 | `kind:readiness` v1·0/1/2/3·사람용 기본 en/명시 ko를 권고한다. 런타임의 정규화된 관측값 공개 여부와 문구는 계약 담당이 확정한다. | 기계 출력과 사람용 출력을 따로 고정하고 기존 CLI 독자와 GUI에 영향이 없는지 검토 |

1. **수석 아키텍트와 CLI 계약 담당**이 상태·이유·다음 행동 코드와 호환 범위를 먼저 정한다. 기존 CLI 계약·README·사용 안내에 연결할 위치도 지정한다.
2. **CLI 개발자**가 공유 모듈과 소스 진입점, 읽기 포트를 만든다. **독립 검증 엔지니어**가 외부 의존성 없이 위 행렬의 합성 정답과 범위를 확인한다.
3. **CLI·GUI 배포 담당**이 `doctor` 조립과 공용 모듈·메타데이터의 꾸러미 포함을 한 검증 단위로 확인한다. **문서 담당**은 채택판 기준으로 [README](../../README.md)와 [사용 안내](../usage.md)에 연결한다. 이 설계 작업의 소유 파일은 이 문서 하나다.
