# 결정 문서 문구 후보 (1·2·3·5번)

- **후보일 뿐이다. 결정은 사용자가 하고, 고르기 전에는 구현하지 않는다.** 이 문서는 권고하지 않는다. 후보가 여럿이면 차이만 적었다.
- **기준:** main `9db9a9380c3efc6af0e92186d46e73b0f3573b4b`. 아래 `path:줄`은 이 판 기준이다.
- 선택지 이름(가·나·다)은 [사용자 결정 대기 항목](pending-user-decisions.md)의 1·2·3·5번과 같다. "가(유지)"는 지금 문구 그대로라 후보가 없다.
- 꼴은 둘로 나눴다. **같은 id 꼴**은 문구 id를 지키고 글만 바꾼다(출력 줄 수와 JSON은 그대로). **새 줄 꼴**은 새 hint 줄이나 새 문구 id를 더한다(JSON의 `hint`, 계약, 시험 목록이 늘어난다).
- 출력 예는 렌더러의 틀(`src/cli/human/output-errors.ts:116–130`, `src/cli/doctor.ts:125–166`)과 카탈로그 글을 맞춰 적은 것이다. 실행해 얻은 출력이 아니다. 오류 출력의 틀 글은 접두 `codaryn: `(`src/cli/human/output-layout.ts:14`), 영어 `error`·`To fix`·`Check: codaryn doctor`(`src/i18n/en.ts:12–14`), 한국어 `오류`·`고치는 법`·`점검: codaryn doctor`(`src/i18n/ko.ts:11–13`)다. `Check: codaryn doctor` 줄은 `invalid_config`·`invalid_task` 같은 일부 코드에만 붙는다(`src/contracts/human.ts:397–405`).
- 길이 비교의 기준(지금 카탈로그): 빌드한 카탈로그(`MESSAGE_TEXTS`)의 실제 글을 코드 포인트로 셌다. 묶음은 `error.<code>.fix` 27개, `error.<code>.what` 27개, `error.hint.*` 27개, `doctor.*` 130개이고, 중앙값은 정렬한 뒤 n/2번째(짝수면 위쪽) 값이다. `fix` 영어 중앙값 66·최대 166, 한국어 45·119. `what` 영어 53·175, 한국어 28·91. hint 영어 105·226, 한국어 62·151. doctor 영어 58·198, 한국어 35·132. 후보 글의 길이도 코드 포인트다.

<a id="item-1"></a>
## 1. IR21-1·IR21-2 — 입력 오류의 사람용 안내

**지금 문구**

| 문구 id | 영어 | 한국어 |
| --- | --- | --- |
| `error.invalid_config.fix` | `src/i18n/en.ts:561` "Fix the named field in the config file. Without a config file, codaryn init creates one." | `src/i18n/ko.ts:560` "설정 파일에서 알려 준 필드를 고치세요. 설정 파일이 없으면 codaryn init으로 만들 수 있습니다." |
| `error.hint.task_file_unreadable` | `src/i18n/en.ts:26` "The file given with --task cannot be read (it is missing, not a file, or not readable); check the path." | `src/i18n/ko.ts:25` "--task 옵션으로 준 파일을 읽을 수 없습니다(없음, 파일이 아님, 읽기 권한 없음). 경로를 확인하세요." |

`invalid_config`의 fix 줄은 변수 파일을 읽지 못함(`src/app/prepare.ts:458, 468`), 변수 파일 BOM(:462), 설정 파일을 읽지 못함(:498–499)과 JSON 문법·스키마·프로필 오류 모두에 같이 나온다. 설정 파일 앞의 BOM은 받아들여 지운다(:491).

**나 — 같은 id 꼴(글만 바꿈)**

IR21-1 `error.invalid_config.fix` 후보 둘:

| 후보 | 영어 | 한국어 |
| --- | --- | --- |
| 나-A 파일 확인을 앞에 | "Check that the config file and any --vars-file file exist and can be read (a --vars-file file without a BOM). If a field is named, fix that field. Without a config file, codaryn init creates one." | "설정 파일과 --vars-file로 준 파일이 있는지, 읽을 수 있는지 확인하세요(--vars-file 파일은 BOM 없이). 필드를 알려 주었으면 그 필드를 고치세요. 설정 파일이 없으면 codaryn init으로 만들 수 있습니다." |
| 나-B 필드를 앞에, 파일은 doctor로 | "If a field is named, fix that field; codaryn doctor checks whether each input file can be read. Without a config file, codaryn init creates one." | "필드를 알려 주었으면 그 필드를 고치세요. 입력 파일을 읽을 수 있는지는 codaryn doctor가 점검합니다. 설정 파일이 없으면 codaryn init으로 만들 수 있습니다." |

- 차이: 나-A는 읽기 상태와 BOM을 fix 줄에서 바로 말하고 `invalid_task.fix`(`src/i18n/en.ts:559`)의 "파일 확인 → 필드 → 다음 할 일" 순서를 따른다. 나-B는 짧고, 이미 붙는 `Check: codaryn doctor` 줄과 doctor의 설정·변수 파일 점검(`src/i18n/en.ts:430, 458–459`)에 기댄다.
- 출력 예(JSON 문법 오류, 나-B, 한국어):

```text
codaryn: 오류 — 설정 파일을 읽을 수 없거나 값이 올바르지 않습니다 (invalid_config)
  설정 파일 — JSON 문법 오류: 3줄 14열
  고치는 법: 필드를 알려 주었으면 그 필드를 고치세요. 입력 파일을 읽을 수 있는지는 codaryn doctor가 점검합니다. 설정 파일이 없으면 codaryn init으로 만들 수 있습니다.
  점검: codaryn doctor
```

  나-A는 셋째 줄만 다르다: `  고치는 법: 설정 파일과 --vars-file로 준 파일이 있는지, 읽을 수 있는지 확인하세요(--vars-file 파일은 BOM 없이). 필드를 알려 주었으면 그 필드를 고치세요. 설정 파일이 없으면 codaryn init으로 만들 수 있습니다.`

IR21-2 `error.hint.task_file_unreadable` 후보 하나:

| 후보 | 영어 | 한국어 |
| --- | --- | --- |
| 나 | "The file given with --task cannot be read (it is missing, not a file, or not readable); check the path and that the file can be read." | "--task 옵션으로 준 파일을 읽을 수 없습니다(없음, 파일이 아님, 읽기 권한 없음). 경로와 읽기 권한을 확인하세요." |

- 출력 예(영어, 넷째 줄이 바뀜):

```text
codaryn: error — the task file cannot be read or has an invalid value (invalid_task)
  To fix: Check that the file given with --task exists and is outside the workspace. If a field is named, fix that field. codaryn doctor --task <file> checks it.
  Check: codaryn doctor
  The file given with --task cannot be read (it is missing, not a file, or not readable); check the path and that the file can be read.
```

**다 — 새 줄 꼴(새 hint)**

fix 줄은 그대로 두고, 까닭이 확실한 경우에만 hint 줄을 더한다. `withHint`가 JSON에도 `hint`를 더한다(`src/app/prepare.ts:190–196`).

| 새 hint id (붙는 곳) | 영어 | 한국어 |
| --- | --- | --- |
| `config_file_unreadable` (:498–499) | "The config file cannot be read (it is not a file, or not readable); check its path and that it can be read." | "설정 파일을 읽을 수 없습니다(파일이 아님, 읽기 권한 없음). 경로와 읽기 권한을 확인하세요." |
| `vars_file_unreadable` (:458, 468) | "The file given with --vars-file cannot be read (it is missing, not a file, or not readable); check the path and that the file can be read." | "--vars-file 옵션으로 준 파일을 읽을 수 없습니다(없음, 파일이 아님, 읽기 권한 없음). 경로와 읽기 권한을 확인하세요." |
| `vars_file_bom` (:462) | "The file given with --vars-file starts with a byte order mark (BOM); save it as UTF-8 without a BOM." | "--vars-file 옵션으로 준 파일이 BOM으로 시작합니다. BOM 없는 UTF-8로 저장하세요." |

- 출력 예(변수 파일 BOM, 영어, 넷째 줄이 새 줄):

```text
codaryn: error — the config file cannot be read or has an invalid value (invalid_config)
  To fix: Fix the named field in the config file. Without a config file, codaryn init creates one.
  Check: codaryn doctor
  The file given with --vars-file starts with a byte order mark (BOM); save it as UTF-8 without a BOM.
```

  JSON 줄에는 `"hint":"vars_file_bom"`이 더해진다. message·code·종료 코드는 그대로다.

**바뀌는 고정 시험**

- 나(IR21-1): `tests/unit/cli/human/real-catalog.test.ts:151`. 지금 기대값 `"  고치는 법: 설정 파일에서 알려 준 필드를 고치세요. 설정 파일이 없으면 codaryn init으로 만들 수 있습니다."`. 영어 fix를 글자 그대로 고정한 시험은 없다.
- 나(IR21-2): 글자 그대로 고정한 시험은 없다. 후보는 hint 형식 시험(한 줄, 원인과 조치 두 부분, 마침표, 자리표시자 없음: `tests/unit/i18n/u37-error-hints.test.ts:31, 42, 43, 53`)을 지킨다.
- 다: `tests/unit/contracts/g-u37-error-hints.test.ts:75`(hint 목록 `PLAIN`, 지금 기대값은 같은 파일 :30부터의 목록으로 `CLI_ERROR_HINTS`와 같다)와 `tests/unit/cli/g-u166-axm-cli.test.ts:81`(모든 hint가 `docs/cli-contract.md:305`의 hint 표에 한 번씩 있는지 본다, 지금 기대값은 `ALL_CLI_ERROR_HINTS`와 같은 표). 그래서 계약 문서의 hint 표에도 새 hint 셋의 행이 늘어난다. 새 hint 셋도 위 형식 시험을 지킨다. `tests/unit/cli/config.test.ts:582–589`는 코드만 보므로 그대로다.
- 시험은 아니지만 사용 안내 예시(`docs/usage.md:595, 602, 772, 1603`)가 함께 바뀐다(나). 이 줄들은 integration n01(3절)·n10(18.9·18.10절)이 대조하는 절 밖이다.

**점검:** 나-A는 지금 어떤 fix 줄보다 길다(영어 195자, 한국어 131자). 나-B는 영어 144·한국어 100자로 최대 안이다. IR21-2 후보는 영어 133·한국어 68자, 새 hint 셋은 영어 100~138·한국어 53~73자로 지금 hint 범위 안이다. 어조(영어 문장형, 한국어 "-세요")와 용어(`--vars-file`, BOM, `codaryn init`, "옵션으로 준 파일")는 지금 카탈로그를 따랐다.

<a id="item-2"></a>
## 2. IR5-2 — 내부 오류 뒤 재실행 안내

**지금 문구**

| 문구 id | 영어 | 한국어 |
| --- | --- | --- |
| `error.internal_error.what` | `src/i18n/en.ts:610` "an unexpected internal error occurred" | `src/i18n/ko.ts:609` "예상하지 못한 내부 오류입니다" |
| `error.internal_error.fix` | `src/i18n/en.ts:611` "Run the command again, and report it if it happens again." | `src/i18n/ko.ts:610` "같은 명령을 다시 실행하고, 되풀이되면 알려 주세요." |

이 fix 줄은 아무것도 바꾸지 않은 경우까지 모든 명령의 `internal_error`에 같이 나온다(`src/cli/human/output-errors.ts:120`). 그래서 후보는 바뀐 것이 없을 때도 맞아야 한다. `internal_error`에는 `Check: codaryn doctor` 줄도 hint도 붙지 않는다.

**나 — 같은 id 꼴(`error.internal_error.fix`의 글만 바꿈)**

| 후보 | 영어 | 한국어 |
| --- | --- | --- |
| 나-A 확인 명령을 적음 | "Before running it again, check what it already changed: codaryn runs lists the runs and codaryn report shows one. Report the error if it happens again." | "다시 실행하기 전에 이미 바뀐 것이 있는지 확인하세요. codaryn runs가 실행 목록을, codaryn report가 그 실행을 보여 줍니다. 되풀이되면 알려 주세요." |
| 나-B 짧게 | "Check what the command already changed before running it again, and report the error if it happens again." | "다시 실행하기 전에 명령이 이미 바꾼 것이 있는지 확인하고, 되풀이되면 알려 주세요." |
| 나-C 되돌리기까지 | "Check what was already changed (codaryn runs, codaryn report) and undo it with codaryn revert if needed, then run it again; report the error if it happens again." | "이미 바뀐 것을 확인하고(codaryn runs, codaryn report) 필요하면 codaryn revert로 되돌린 뒤 다시 실행하세요. 되풀이되면 알려 주세요." |

- 차이: 나-A는 확인할 명령을 알려 주지만 실행 기록이 없는 명령(`init`, `models` 등)에는 맞지 않는다. 나-B는 어느 명령에나 맞지만 어떻게 확인하는지는 말하지 않는다. 나-C는 검토 보고의 방향(확인과 필요하면 복구)을 모두 담지만 가장 길고, `revert`는 실행과 적용에만 쓸 수 있다.
- 출력 예(나-B, 영어·한국어):

```text
codaryn: error — an unexpected internal error occurred (internal_error)
  To fix: Check what the command already changed before running it again, and report the error if it happens again.
```

```text
codaryn: 오류 — 예상하지 못한 내부 오류입니다 (internal_error)
  고치는 법: 다시 실행하기 전에 명령이 이미 바꾼 것이 있는지 확인하고, 되풀이되면 알려 주세요.
```

  나-A·나-C는 둘째 줄만 다르다. JSON(`code`, `retryable:false`, 종료 70)은 그대로다.

**바뀌는 고정 시험:** 없다. 이 문장을 글자 그대로 고정한 시험은 없고, 형식만 본다(`tests/unit/i18n/catalog.test.ts:54` 키가 있는지, `tests/unit/cli/human/real-catalog.test.ts:173–180` 둘째 줄부터 들여쓰기). 사용 안내에도 이 문장은 없다.

**점검:** 영어 105~161자(fix 최대 166 안), 한국어 47~96자(최대 119 안). 명령 이름을 글 안에 그대로 적는 방식은 지금 카탈로그(`src/i18n/en.ts:21, 24`, `src/i18n/ko.ts:20, 23`)와 같다.

<a id="item-3"></a>
## 3. IR19-4 — 설정 파일 쓰기 실패 안내

**지금 문구**

- JSON `message`(기계 출력, 영어만): `src/app/init-command.ts:171` "the config file could not be written at ${target.display}; nothing was changed", `src/app/models-command.ts:252` "the config file could not be written, or it changed while models ran; it was left as it was".

| 문구 id | 영어 | 한국어 |
| --- | --- | --- |
| `error.config_write_failed.what` | `src/i18n/en.ts:581` "the config file could not be written and was left as it was" | `src/i18n/ko.ts:580` "설정 파일을 쓰지 못했습니다. 파일은 그대로입니다" |
| `error.config_write_failed.fix` | `src/i18n/en.ts:582` "Check the config file's location and permissions." | `src/i18n/ko.ts:581` "설정 파일의 위치와 권한을 확인하세요." |
| GUI `error.config_write_failed` | `gui/src/renderer/i18n/en.ts:312` "The config file could not be written, or it changed meanwhile. It was left as it was. Press \"See the change\" again." | `gui/src/renderer/i18n/ko.ts:314` "설정 파일을 쓰지 못했거나 그사이 바뀌었습니다. 파일은 그대로입니다. 다시 변경 보기를 누르세요." |

사실: 있던 파일을 바꿀 때는 임시 파일을 지우고 원래 파일을 그대로 둔다(`src/app/config-write.ts:97–102`). 새 파일을 만들 때는 쓰기·닫기에 실패하면 그 파일을 지우지만, 지우기 실패는 삼켜서 파일이 남을 수 있다(:104–114). `config_write_failed`에는 `Check: codaryn doctor` 줄도 hint도 붙지 않는다.

**나-A — 같은 id 꼴(글만 바꿈, 늘 맞는 글)**

| 후보 | 영어 | 한국어 |
| --- | --- | --- |
| 나-A1 `what` | "the config file could not be written; an existing file was left as it was" | "설정 파일을 쓰지 못했습니다. 있던 파일은 그대로입니다" |
| 나-A1 `fix` | "Check the config file's location and permissions. If it was a new file, check that no partly written file was left." | "설정 파일의 위치와 권한을 확인하세요. 새 파일이었다면 일부만 쓰인 파일이 남지 않았는지 확인하세요." |
| 나-A2 `what`(fix는 지금 그대로) | "the config file could not be written" | "설정 파일을 쓰지 못했습니다" |

- 차이: 나-A1은 있던 파일은 그대로라는 사실을 남기고 새 파일의 남은 조각을 확인하라고 말한다. 나-A2는 "그대로" 주장만 뺀다(가장 짧고, 무엇을 확인할지는 지금 fix 그대로).
- 출력 예(나-A1, 한국어):

```text
codaryn: 오류 — 설정 파일을 쓰지 못했습니다. 있던 파일은 그대로입니다 (config_write_failed)
  고치는 법: 설정 파일의 위치와 권한을 확인하세요. 새 파일이었다면 일부만 쓰인 파일이 남지 않았는지 확인하세요.
```

- 함께 바꿀 수 있는 JSON `message` 후보(영어만): init "the config file could not be written at ${target.display}; an existing file was left as it was", models "the config file could not be written, or it changed while models ran; an existing file was left as it was".
- GUI 문구도 바꾼다면: 영어 "The config file could not be written, or it changed meanwhile. An existing file was left as it was. Press \"See the change\" again.", 한국어 "설정 파일을 쓰지 못했거나 그사이 바뀌었습니다. 있던 파일은 그대로입니다. 다시 변경 보기를 누르세요."

**나-B — 새 줄 꼴(정리가 실패한 경우에만 hint)**

새 파일의 정리 실패를 알 수 있게 쓰기 코드가 결과를 돌려줘야 한다(지금은 삼킨다, `src/app/config-write.ts:111`). 그 경우에만 hint 줄을 더한다.

| 새 hint id | 영어 | 한국어 |
| --- | --- | --- |
| `config_partial_left` | "Part of the new config file may be left, as removing it failed; check the file and remove it if it is not wanted." | "새 설정 파일을 지우지 못해 일부가 남았을 수 있습니다. 그 파일을 확인하고 필요 없으면 지우세요." |

- 출력 예(영어, 정리 실패 때만 셋째 줄):

```text
codaryn: error — the config file could not be written and was left as it was (config_write_failed)
  To fix: Check the config file's location and permissions.
  Part of the new config file may be left, as removing it failed; check the file and remove it if it is not wanted.
```

  첫 줄의 "was left as it was"가 남는 경우와 겹치므로, 나-B를 고르면 나-A의 `what`도 함께 고를지 정해야 한다. JSON에는 `"hint":"config_partial_left"`가 더해진다.

**바뀌는 고정 시험**

- JSON `message`를 바꾸면: `tests/unit/app/ir19-4-config-partial.test.ts:90`(지금 기대값 "the config file could not be written at --config; nothing was changed"), :126("the config file could not be written, or it changed while models ran; it was left as it was"), :153(:90과 같은 값).
- 카탈로그 `what`·`fix`와 GUI 문구를 글자 그대로 고정한 시험은 없다. 나-B는 hint 목록 `tests/unit/contracts/g-u37-error-hints.test.ts:75`와 계약 hint 표 대조 `tests/unit/cli/g-u166-axm-cli.test.ts:81`도 바뀌고, `docs/cli-contract.md:305`의 hint 표에 행이 하나 늘어난다.
- 시험은 아니지만 문서 `docs/cli-contract.md:288`, `docs/usage.md:396, 1465`가 같은 뜻을 적는다.

**점검:** 나-A1 `what`은 영어 73·한국어 30자, `fix`는 영어 115·한국어 56자, 나-A2 `what`은 영어 36·한국어 15자, 새 hint는 영어 113·한국어 55자로 모두 지금 범위 안이다. `what`의 소문자 시작(영어)과 마침표 없음, `fix`·hint의 문장형은 지금 카탈로그와 같다.

<a id="item-5"></a>
## 5. doctor를 준비 점검 공용 판정으로 옮기기

**지금 문구**

| 문구 id | 영어 | 한국어 |
| --- | --- | --- |
| `doctor.node_version.ok` | `src/i18n/en.ts:455` "Node.js {major} meets the requirement ({required} or later)" | `src/i18n/ko.ts:454` "Node.js {major}: 요구 조건({required} 이상)을 만족합니다" |
| `doctor.node_version.fail` | `src/i18n/en.ts:456` "Node.js {required} or later is required" | `src/i18n/ko.ts:455` "Node.js {required} 이상이 필요합니다" |

인자는 `major`·`required` 둘 다 수(`src/contracts/human-messages.ts:632–633`)이고, doctor 메시지는 파일이나 환경에서 읽은 값을 내지 않는다(`docs/cli-contract.md:796`). 그래서 아래 후보도 관측한 버전 글을 넣지 않는다. doctor 사람 출력은 `[상태]`를 10칸, 항목 이름을 가장 긴 이름만큼 채운 뒤 두 칸 띄고 글을 쓴다(`src/cli/doctor.ts:150`). 지금 판의 전체 항목이면 이름 칸은 영어 24칸, 한국어 14칸이다. 지금 안정판 출력의 고정값은 `tests/unit/cli/sp0-expected.ts:301–302`다(`[ok]      Node.js version           Node.js 26 meets the requirement (26 or later)`).

**지금 동작(연결 전)**

지금 doctor는 버전의 첫 마디 숫자만 본다(`src/app/doctor.ts:59–60`). 그래서 시험판 `26.0.0-nightly.1`·`26.0.0-rc.1`과 `26x.0.0`·`026.0.0`도 첫 마디 26으로 읽혀 지금은 `ok`다. 첫 마디가 숫자로 시작하지 않거나(`not-a-version`) 26보다 작을 때(`24.1.0`)만 `fail`이다. 예(`26.0.0-nightly.1`, 지금, 영어·한국어):

```text
[ok]      Node.js version           Node.js 26 meets the requirement (26 or later)
[정상]    Node.js 버전    Node.js 26: 요구 조건(26 이상)을 만족합니다
```

**나-A — 같은 id 꼴(새 문구 없음)**

연결하면 시험판과 확인할 수 없는 버전이 기존 `doctor.node_version.fail` 글로 `fail`이 된다. 그 항목만 나쁘면 doctor 전체도 `ok`·종료 0에서 `fail`·종료 1로 바뀐다(`docs/cli-contract.md:795`). 예(`26.0.0-nightly.1`, 연결 뒤, 영어·한국어):

```text
[failed]  Node.js version           Node.js 26 or later is required
[실패]    Node.js 버전    Node.js 26 이상이 필요합니다
```

까닭(시험판인지, 버전을 읽지 못했는지)은 사람 출력에 나오지 않는다.

**나-B — 새 줄 꼴(새 문구 id)**

| 새 문구 id (인자) | 후보 B1 영어 / 한국어 | 후보 B2 영어 / 한국어 |
| --- | --- | --- |
| `doctor.node_version.prerelease` (`required`) | "prerelease Node.js versions are unsupported; Node.js {required} or later is required" / "Node.js 시험판은 지원하지 않습니다. Node.js {required} 이상이 필요합니다" | "this Node.js is a prerelease; a released Node.js {required} or later is required" / "이 Node.js는 시험판입니다. 정식 Node.js {required} 이상이 필요합니다" |
| `doctor.node_version.unknown` (`required`) | "the Node.js version could not be confirmed; Node.js {required} or later is required" / "Node.js 버전을 확인할 수 없습니다. Node.js {required} 이상이 필요합니다" | "the Node.js version could not be read; Node.js {required} or later is required" / "Node.js 버전을 읽을 수 없습니다. Node.js {required} 이상이 필요합니다" |
| `doctor.node_version.requirement_unknown` (없음) | "the Node.js requirement could not be confirmed" / "Node.js 요구 버전을 확인할 수 없습니다" | "the Node.js requirement of this installation could not be read" / "이 설치의 Node.js 요구 버전을 읽을 수 없습니다" |

- 차이: B1은 준비 점검의 말(`scripts/readiness/output.mjs:9–10, 26–27`)과 같은 낱말("unsupported", "could not be confirmed", "확인할 수 없습니다")을 써서 두 도구가 같은 상태를 같게 부른다. B2는 doctor의 "ok" 문장처럼 이 Node.js를 주어로 쓰고 "정식"·"읽을 수 없습니다"를 쓴다.
- 출력 예(B1, `26.0.0-nightly.1`, 연결 뒤, 영어·한국어):

```text
[failed]  Node.js version           prerelease Node.js versions are unsupported; Node.js 26 or later is required
[실패]    Node.js 버전    Node.js 시험판은 지원하지 않습니다. Node.js 26 이상이 필요합니다
```

  JSON의 항목은 `{"id":"node_version","status":"fail","message":"prerelease Node.js versions are unsupported; Node.js 26 or later is required","text":{"id":"doctor.node_version.prerelease","params":{"required":26}}}` 꼴이 되고, 그 항목만 나쁘면 doctor 전체는 `fail`·종료 1이다(지금은 `ok`·종료 0, `docs/cli-contract.md:795`).

**바뀌는 고정 시험:** 지금 고정값 가운데 바뀌는 것은 없다. 안정판 입력의 고정값(`tests/unit/cli/sp0-expected.ts:301–302`, `tests/unit/cli/k-report-doctor.test.ts:413–414`의 낮은 판 `fail`, `tests/unit/scripts/readiness-v1.test.ts:121–139`의 경계 일치)은 그대로이고, 지금 doctor에 시험판·불명 버전을 넣는 시험은 없다. 대신 시험판·불명 사례를 두 언어로 새로 고정해야 한다. 나-B는 새 id의 인자 계약(`src/contracts/human-messages.ts:632–633` 옆)과 두 언어 글이 함께 들어가야 한다.

**점검:** 새 문구는 영어 46~84자, 한국어 25~52자로 지금 doctor 문구 범위 안이다. doctor 문구의 꼴(영어 소문자 시작·`; `로 두 부분·마침표 없음, 한국어 두 문장·마침표 없음, `doctor.vars_file.bom` 등)을 따랐다.
