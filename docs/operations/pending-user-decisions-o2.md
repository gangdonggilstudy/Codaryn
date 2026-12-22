# O-2 후보 표 — 지원 OS·파일시스템 범위

> **후보 표일 뿐이다. 결정은 사용자가 한다.** [사용자 결정 대기 항목](pending-user-decisions.md) 4번(내구성 단위 2·3, O-2)을 고를 때 볼 자료를 범위별로 모았다. 이 문서는 새 권고를 하지 않는다.

- **기준:** main `6683cd78fe88a9108e94765ead647cca6d056f36`. 아래 `path:줄`은 이 판 기준이다. 결정 문서 4번이 인용한 `docs/pm-status.md:89–95`(옛 판 `1cf85e58`)의 CP-101 내용은 이 판에서 `docs/pm-status.md:107–113`에 있다.
- **표시**
  - [기록]: 저장소 문서. [코드]: 소스. [결정]·[권고]·[미정]: 원문의 표시를 그대로 옮겼다.
  - [확인]: 2026-12-23 이 PC에서 한 번 실행한 가벼운 확인(1.2절).
  - [외부 사실]: 이 저장소에서 확인되지 않은 바깥 사실.
  - [기록 없음]: 저장소에서 근거를 찾지 못한 칸.
- **Git 밖 기록**(관리용 PC에만 있어 원문 대조가 어렵다. 경로와 요약만 적는다)
  - 설계 보고와 그 질문: `.worktrees/claude-general/.codaryn/session-comms/durability-design-codex1-01/`. 보고 `dd1135d4…8d82f8ea`, 요약은 `docs/pm-status.md:109`.
  - 기록별 sync 표: `.worktrees/claude-store/.codaryn/session-comms/ir18-durability-review-codex4-01/report.md`.
  - 단위 1 보고: `.worktrees/claude-store/.codaryn/session-comms/dur-1-snapshot-sync-codex4-01/report.md`. POSIX 폴더 핸들은 fs 경계 모의였고 실제 POSIX에서 실험하지 않았다고 적었다.

## 1. 범위와 상관없는 공통 사실

### 1.1 지금 코드가 sync하는 곳 [코드]

| 기록 | 파일 데이터 sync | 상위 폴더 sync | 근거 |
| --- | --- | --- | --- |
| 원문 `<n>.orig`·색인 `index.json`(단위 1) | 한다 | POSIX만 한다. Windows는 하지 않는다 | `src/store/changes.ts:206`·`:208`·`:215`·`:219`, `src/store/common.ts:35–46`·`:196`·`:248` |
| 실행 폴더·`snapshots` 폴더를 새로 만들 때의 부모 연결 | — | POSIX만 한다 | `src/store/common.ts:119`·`:294`, `src/store/changes.ts:208` |
| 작업 공간 파일 쓰기 | 한다 | 하지 않는다 | `src/workspace/file-layer.ts:115` |
| 저널, 실행 결과, 계획, 적용·되돌리기 기록, 잠금, `shown`, 검토 기록 | 하지 않는다 | 하지 않는다 | sync는 켤 때만 하는 선택이다(`src/store/common.ts:26–30`). 단위 1은 원문·색인만 켰다(`docs/pm-status.md:111`) |

- 폴더 sync에서 "기능 없음"으로 넘기는 오류는 `EISDIR`·`EPERM`·`EINVAL`·`ENOTSUP`·`EOPNOTSUPP`·`ENOSYS`다(`src/store/common.ts:32`). 검토가 남긴 한계: `EPERM`은 권한 거부일 수도 있어 폴더 영속 성공의 근거가 아니다(`docs/pm-status.md:111`).
- 하드 링크를 만들 수 없다는 뜻으로 보는 오류 목록(`src/store/common.ts:174–180`)이 있다. FAT32·exFAT가 `EISDIR`를 낸다는 것은 소스 주석에 "[assumed; this host has NTFS only]"로 적혀 있다.
- 그 밖의 OS별 분기
  - 잠금 주인 프로세스의 시작 시각: Windows는 PowerShell(`src/store/lock.ts:228–234`), 그 밖은 `/bin/ps`·`/usr/bin/ps`(`:235–241`), Linux는 `/proc`(`:265–272`)로 읽는다.
  - 경로 검사 S-5: Windows는 UNC·장치 이름공간·DOS 장치 이름을, POSIX는 `/dev/` 아래를 파일 접근 전에 거부한다(`src/app/input/security/paths.ts:17–21`).

### 1.2 Node 표준 API로 약속할 수 있는 것과 없는 것

| 항목 | Windows | POSIX(macOS·Linux) |
| --- | --- | --- |
| 파일 데이터 flush(`handle.sync()`) | 설계 보고: 된다(`docs/pm-status.md:109`). [확인] 이 PC에서 파일 `fsync`는 성공했다 | 같은 호출을 쓴다. 실행한 적은 없다(`docs/decisions.md:392`) |
| 폴더 이름 연결(만든 파일·바꾼 이름)의 영속 | 설계 보고: "폴더 이름 연결의 영속을 약속할 근거가 확인되지 않았다"(`docs/pm-status.md:109`). [확인] 폴더는 `r`로 열리지만 `fsyncSync`·`fdatasyncSync`·`handle.sync()`가 모두 `EPERM`이었다. 코드는 win32에서 시도하지 않는다(`src/store/common.ts:36`) | 폴더를 열고 fsync하면 이름 연결이 영속한다는 것은 [외부 사실]이다. 기록별 sync 표도 "[추정/실기 미확인]"으로 적었다. 단위 1 시험은 fs 경계 모의다 |
| flush가 장치의 쓰기 캐시를 넘어 매체에 닿는지 | [외부 사실] | [외부 사실] |
| 하드 링크, 이름 바꾸기로 덮어쓰기 | [확인] 이 PC의 작업 볼륨에서 둘 다 성공했다 | 실행한 적이 없다 |

[확인] 조건
- Windows x64, Node v26.13.1, worktree가 있는 D: 드라이브에서 한 번 실행했다.
- 스크립트는 Git 밖의 `.worktrees/claude-store/.codaryn/o2-probe/probe.mjs`이고, 결과는 같은 폴더의 `probe-result.json`이다. 임시 폴더는 지워졌다.
- 볼륨 종류는 이번에 따로 재지 않았다. 기록상 이 PC의 D:는 NTFS다(`docs/reviews/2026-11-12-f6-review-policy-security.md:14`).
- 다른 Windows 판·볼륨에서도 같다는 근거는 없다.

### 1.3 지금 문서의 보장 문구 [기록]

- 사용 안내 16절(`docs/usage.md:1339`): "기록 저장이 성공해도 전원 유실이나 OS 중단 뒤의 보존은 보장하지 않는다."
- 민감정보 처리 8절(`docs/privacy.md:252`): "파일을 명시적으로 동기화하는 곳은 작업 공간 파일 쓰기뿐이다. 상위 폴더 동기화는 하지 않는다."로 시작한다. 단위 1 뒤로 앞 문장은 맞지 않는다(`docs/operations/pending-user-decisions.md:154`). 이 문장은 그 뒤 `21588848`에서 원문·색인 sync를 적도록 고쳐졌다(main `98ec25a9`). 보장 문구("…보장은 없다. 장애 뒤 보존은 검증하지 않았다")는 그대로다.
- PM 결정 DUR-D1은 이 문구를 그대로 두었다(`docs/pm-status.md:110`).

## 2. OS 후보 범위

| 항목 | (a) Windows 11 x64만 | (b) (a) + macOS arm64 + Linux x64 | (c) 기록에 나오는 그 밖: Windows arm64 |
| --- | --- | --- | --- |
| 기록 | [결정] DR-20 "Windows 11 64비트(x64) 먼저"(`docs/design/standalone-gui.md:1011`, `docs/decisions.md:392`) | [권고] "2차는 macOS(arm64)와 Linux(x64)이고, CLI 통합 시험을 그 OS에서 통과한 뒤에 한다"(`docs/design/standalone-gui.md:1012`, `docs/manual-checks.md:1755`) | [미정] (`docs/design/standalone-gui.md:1012`, `docs/manual-checks.md:2837`). Windows 10 등 다른 OS는 [기록 없음] |
| 약속하게 되는 것 | 이 OS에서의 동작과, 넣기로 한 파일시스템에서의 조건부 내구성. 폴더 이름 연결의 영속은 1.2대로 약속할 근거가 없다 | (a)에 더해 두 OS에서 같은 공개 동작. OS마다 확인할 차이(경로·대소문자, 설정 위치, 프로세스 트리 종료, 접근성, 환경 변수, 단일 인스턴스, 하드 링크 없는 볼륨)를 다룬다(`docs/design/standalone-gui.md:1013`). POSIX 폴더 sync를 보장 조건에 넣을지도 정해야 한다 | (a)와 같은 win32 코드 경로를 arm64에서 약속한다. 아키텍처 차이가 동작에 주는 영향은 [기록 없음] |
| 지금 코드 | win32 분기: 원문·색인은 파일 sync만 한다(1.1) | POSIX 분기: 파일 sync와 폴더 sync(허용 오류는 넘김), `ps`·`/proc` 분기(1.1) | (a)와 같다 |
| 지금 검증된 것 | 이 PC(Windows 11, `docs/reviews/2026-11-12-f6-review-policy-security.md:14`; x64는 1.2의 [확인] 조건)에서 CP-101 보드 unit 4,958건·integration 692건·GUI 781건·Electron 연기 227건(`docs/pm-status.md:112`), 단위 1 합성 I/O 46/46(`:111`). 전원 유실·강제 종료 뒤 보존은 검증하지 않았다(`docs/usage.md:1339`, `docs/privacy.md:252`) | macOS·Linux는 한 번도 실행하지 않았다(`docs/decisions.md:392`, `docs/decision-register.md:385`) | 실행 기록이 없다 |
| 결정 뒤 필요한 검증 | 자동: 합성 I/O로 순서와 단계별 실패. 별도 허가 뒤 전용 볼륨: 프로세스 강제 종료 뒤 다시 열기, 실제 장치(`docs/operations/pending-user-decisions.md:152`) | (a)에 더해 각 OS에서 CLI 통합 시험 통과(`docs/design/standalone-gui.md:1012`)와 그 OS의 실기 시험(`docs/operations/pending-user-decisions.md:152`). 수동 점검: APFS 대소문자(`docs/manual-checks.md:1993`), ext4 대소문자(`:2022`). GUI를 넣으면 그 OS의 GUI 시험·연기 시험 | arm64 Windows 장치에서 (a)의 검증. 계획은 [기록 없음] |
| 일의 크기 | 설계 보고 어림: 단위 2는 400~700줄, 단위 3은 200~350줄(`docs/operations/pending-user-decisions.md:152`). 범위별로 나눈 어림은 [기록 없음] | 같은 어림. POSIX 실기 환경 마련과 그 시험의 크기는 [기록 없음] | [기록 없음] |

### 2.1 보장 문구의 모양 (결정 아님, 단위 3 범위)

지금 문구(`docs/usage.md:1339`)는 OS·파일시스템과 상관없이 "보장하지 않는다" 한 문장이다. 단위 2·3을 승인하면 문구에 다음 요소가 들어가게 된다. 이 문서는 문구를 정하지 않는다.

1. 어느 OS와 파일시스템 조합에 하는 약속인지(2절·3절에서 고른 범위)
2. 어떤 기록을 언제 sync하는지(설계 방향 나: 복구에 필요한 기록을 작업 공간 변경 전에, `docs/operations/pending-user-decisions.md:140`)
3. 무엇은 보장하지 않는지(예: Windows의 폴더 이름 연결, sync하지 않는 기록, 장치 캐시 [외부 사실])
4. 지원하지 않는 조합에서 어떻게 되는지. 설계 질문은 엄격한 보장이 필요한데 지원하지 않는 조합이면 변경 전에 거부하라고 권고했다(`docs/operations/pending-user-decisions.md:150`).
5. 민감정보 처리 문서의 같은 대목(`docs/privacy.md:252`, `21588848` 뒤로는 원문·색인 sync까지 적는다)의 보장 문구도 함께 바뀐다.

## 3. 파일시스템·마운트 후보

| 대상 | 기록 | 지금 코드·동작 | 지금 검증 | 범위에 넣으면 필요한 것 |
| --- | --- | --- | --- | --- |
| NTFS | 이 PC의 볼륨(`docs/reviews/2026-11-12-f6-review-policy-security.md:14`, 소스 주석 `src/store/common.ts:177`). 대소문자 구분 폴더에서는 대소문자만 다른 이름도 함께 제외될 수 있다(`docs/privacy.md:441`) | 하드 링크 있음. 파일 sync, 폴더 sync 안 함(1.1) | 모든 시험이 이 PC에서 돌았다(2절 (a)). [확인] 폴더 fsync는 `EPERM` | 강제 종료·실제 장치 검증(별도 허가) |
| ReFS | [기록 없음] | [기록 없음] | 없음 | 전부 새로 확인 |
| FAT32·exFAT | 하드 링크가 없다. 이동과 그 되돌리기는 사람의 동의가 있어야 한다(DR-21, `docs/decision-register.md:111`, `docs/usage.md:1341`·18.5절 `:1895`). 잠금은 하드 링크 없이 배타 생성한다(DR-27 (b), `docs/decision-register.md:126`). 실제 볼륨은 확인하지 않았다(`docs/decision-register.md:385`) | 링크 실패 오류 목록에 `EISDIR`가 [assumed]로 들어 있다(`src/store/common.ts:174–180`). 내구성 동작은 [기록 없음] | 하드 링크 실패를 같은 프로세스 안에서 흉내 내기만 했다(`docs/reviews/2026-11-12-r9b-rereview-plan-store-and-revert.md:20`·`:113`) | 실제 볼륨에서 링크 오류 코드·동의 흐름·파일 sync 동작 확인 |
| 드라이브 문자로 매핑한 네트워크 드라이브 | 수동 점검 M-4.5의 참고 항목이며 "설계에 정한 동작이 없다"(`docs/manual-checks.md:1670–1676`) | UNC가 아니어서 S-5 거부 목록에 없다(`src/app/input/security/paths.ts:17–21`, 코드 읽기). 실경로 풀이 뒤의 꼴은 [기록 없음]. 내구성 동작은 [기록 없음] | 없음(환경 없음, `docs/manual-checks.md:1676`) | 동작 설계부터 [기록 없음] |
| OneDrive 자리표시 파일이 있는 폴더 | M-4.5 참고 항목(`docs/manual-checks.md:1670–1673`) | 정한 동작 없음. 내구성은 [기록 없음] | 없음 | 동작 설계부터 [기록 없음] |
| UNC·장치 경로 | 작업 공간으로 쓸 수 없다(S-5, `docs/decisions.md:143`, `docs/usage.md:488`, `docs/design/standalone-gui.md:136`) | 파일 접근 전에 거부한다 | 기존 시험 | 이미 정해져 범위 밖이다 |
| `subst` 드라이브 | 검토의 "확인하지 않은 경로 계열"에만 나온다(`docs/reviews/2026-11-12-m-review-integrity-candidate.md:208`) | [기록 없음] | 없음 | [기록 없음] |
| APFS(macOS) | 기본은 대소문자를 가리지 않는다(`docs/manual-checks.md:1993`, `src/store/common.ts:257`) | POSIX 분기. 내구성 동작은 [기록 없음] | 실행한 적 없음 | (b)의 검증 |
| ext4(Linux) | 대소문자를 가린다(`docs/manual-checks.md:2022`) | POSIX 분기. 내구성 동작은 [기록 없음] | 실행한 적 없음 | (b)의 검증 |
| 그 밖(Btrfs, XFS, HFS+ 등) | [기록 없음] | [기록 없음] | 없음 | [기록 없음] |

## 4. 근거를 찾지 못한 칸

- 파일시스템별 내구성(sync) 동작: NTFS 밖은 모두 [기록 없음]이다. NTFS도 폴더 fsync가 `EPERM`이라는 이번 [확인] 한 번뿐이다.
- 범위별로 나눈 일의 크기, POSIX 실기 환경의 크기, Windows arm64의 계획: [기록 없음]이다.
- ReFS, `subst`, Btrfs·XFS·HFS+, Windows 10: [기록 없음]이다.
- flush가 매체에 닿는지, POSIX 폴더 fsync의 영속 효과: [외부 사실]이다.

## 5. 이 문서가 하지 않는 것

- 결정 문서(`pending-user-decisions.md`) 4번을 고치지 않는다. 링크는 PM이 병합 때 단다.
- 범위·문구·방향을 권고하지 않는다. 기록에 있는 권고는 원문 표시([결정]·[권고]·[미정])대로 옮겼다.
- 코드와 시험을 바꾸지 않는다.
