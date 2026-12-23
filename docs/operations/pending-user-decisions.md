# 사용자 결정 대기 항목

- **기준 시점:** main `1cf85e589765422f0160fe0d7715054ad266343d`(2026-12-22, [PM 상태](../pm-status.md) CP-107). 아래 `path:줄`은 이 판 기준이다. 다만 `AGENTS.md`, `docs/development-workflow.md`, `docs/personas.md`는 그 뒤 main에서 바뀌었으므로(병합 `d7407621`·`75f6b8c2`·`03be3d2c`) 이 세 파일의 줄은 main `c5a46ae6882e47c5f4e462b4d890e8d151f3d266` 기준이다(4·13번 항목). 뒤에 더한 15·16번의 줄은 main `8c1b26c5a1bd61d85d028be50e94d078213cd21e` 기준이다. 17~19번과 항목마다 더한 "이 결정에 따라 함께 바뀌는 문서 줄"은 main `98ec25a9465282668561159159045af947be00c4` 기준이다. 20~22번의 줄은 main `fd7415fca913407617589e56d5ee8c852f0e2634` 기준이다. 23번의 줄은 main `213bae413d6a8d4b70d52c5bb732b2d7b4616692` 기준이다. 24번의 상태와 25~34번의 줄은 main `59b780ea818e99101353658d75d3937408cbc631` 기준이다. 35번의 줄도 같은 판 기준이고, 그 판 뒤에 들어온 T7 시험과 `docs/testing.md`의 T7 행만 main `713aa33a7708` 기준이다.
- **결정은 사용자가 한다. 이 문서는 흩어진 기록을 한곳에 정리했을 뿐 결정을 대신하지 않는다.**
- 항목마다 선택지(가·나…) 가운데 하나를 고르거나 "보류"(지금 상태로 두고 나중에 다시 본다)를 고르면 된다.
- 권고는 기록(PM 결정, 검토 보고, 설계 문서)에 있는 것만 옮겼다. 기록에 없으면 "권고 없음"이라 적었고, 이 문서가 새로 권고하지 않는다.
- 일의 크기는 모두 어림이다([추정]). 저장소의 소스·시험·문서에서 인용한 문장은 그대로 옮겼다.
- 항목 출처: pm-status CP-106 "배정할 수 없는 것", CP-107 "남은 위험", 작업 지시 `user-decision-packet-codex1-01`의 질문 1. 15·16번은 그 뒤 검토가 찾은 고정 사람 출력의 어긋남이다(작업 지시 `wording-fix-items-codex1-01`). 17~19번은 사용자 문서 정확성 점검(작업 지시 `docs-accuracy-audit-codex1-01`)이 결정 필요로 넘긴 새 항목 N3~N5다. 같은 점검의 N1·N2는 사용자 결정 기록과 어긋나지 않는 문서·코드 정리로 풀려 이 문서에 넣지 않았다(아래 "이 문서에 없는 것"). 20·21번은 CP-108 낮음 항목을 다시 분류한 보고(작업 지시 `cp108-lows-sort-codex2-01`) 가운데 PM이 사용자 결정으로 받아들인 둘이다(CP-113, `docs/pm-status.md:49`). 22번은 설계 문서 점검(작업 지시 `docs-audit2-codex1-01`)이 찾은 DR-20과 단계 5 완료 기준의 어긋남이다. 23번은 검증기 가림 고침 단위(작업 지시 `verifier-mask-fix-codex1-01`)가 고치지 않고 넘긴 task id의 등록 값이다. 25~34번은 앞선 체크포인트(CP-20~CP-27, CP-109)가 "사용자에게 물을 것"으로 모았지만 이 문서에 모이지 않은 것이다. 조사 `roadmap-gaps-codex1-01`(후보 2)이 찾았고, 작업 지시 `decisions-status-codex2-01`에서 근거 줄을 열어 아직 정해지지 않았음을 확인했다. 그 가운데 28번은 검토(`decisions-review-codex4-01`) 뒤 PM 판단으로 뺐다(번호는 그대로). 35번은 T7 시험 단위(작업 지시 `security-gaps-codex4-01`, `t7-atomic-codex4-01`)가 처리 방법을 사용자 결정 대기로 넘긴 임시 파일 잔여다.
- 작업자 보고서처럼 Git 밖에 있는 운영 기록(작업자 worktree의 `.codaryn/` 보고, 관리용 `.codaryn/`의 패킷 등)은 경로와 한두 줄 요약만 적었다. 이 기록은 관리용 PC에만 있고 원격에 백업되지 않아(14번 항목) 독자가 원문과 대조할 수 없다.

## 요약 표

| 번호 | ID | 한 줄 | 선택지 | 기록의 권고 | 결정 뒤 크기 [추정] |
| --- | --- | --- | --- | --- | --- |
| 1 | IR21-1·2 | 입력 오류의 사람용 "고치는 법"이 실제 할 일과 다름 | 3 (유지·문구만·새 hint 줄) | 검토 권고 있음, PM 권고 없음 | 문구만: 4~5파일 10~50줄. 새 hint: 6~9파일 40~120줄 |
| 2 | IR5-2 | 변경 뒤 내부 오류에도 "같은 명령을 다시 실행" 안내 | 2 (유지·바꿈) | 검토 권고 있음(문안 없음) | 2~3파일 10~30줄 |
| 3 | IR19-4 문구 | 설정 파일 쓰기 실패 안내 "그대로"가 드문 경우에 어긋남 | 2 (유지·바꿈) | 검토 권고 유지, PM 권고 없음 | 5~8파일 10~25줄 |
| 4 | 내구성 단위 2·3 (O-2) | 지원 OS·파일시스템과 기록 형식·공개 동작 변경 승인 | 2 + O-2 범위 | 방향 "나"는 PM이 정함, O-2 목록 권고 없음 | 단위 2: 400~700줄, 단위 3: 200~350줄 |
| 5 | doctor 공용 판정 | doctor의 Node 판정을 준비 점검과 같게 할지 | 2 (지금대로·연결) | 설계 초기 권고(연결), PM은 미룸 | 300~600줄 |
| 6 | 실제 API 3.1 | 실제 Anthropic 점검을 사용자가 실행할지·언제 | 2 (실행·보류) | 실행 직전 질문의 권고(초안)만 | 사용자 30분 안쪽, PM 작은 기록 |
| 7 | 키 없는 수동 12항목 | 실제 터미널·대화상자·IME·낭독기 관찰 | 2 (실행·보류) | 시점 권고 없음 | 사용자 몇 시간 |
| 8 | M-3.19 | 꾸러미 앱 화면을 사람이 확인 | 2 (실행·보류) | 시점 권고 없음 | 사용자 15~30분 |
| 9 | GUI-D9 | 서명·설치 파일·외부 게시 승인 | 2 (미룸·제안서 배정) | "그대로 미룬다"(D-10) | 큼(제안서→검토→승인→실행) |
| 10 | E-5·E-6 | GUI 프로필 내용 편집, 들여쓰기 키(보류 중) | 2 (보류 유지·재개) | 재개 권고 없음 | E-5: 600~1200줄, E-6: 100~300줄 |
| 11 | IR-11~15 | 원 검토 원문이 없어 보류 중인 안내 개선 다섯 | 3 (원문 제공·새 검토·보류) | 권고 없음 | 정적 검토 한 단위부터 |
| 12 | IR4-1 구현 | Windows 잠금 시작 시각의 원천을 맞추는 구현(방향은 PM이 정함) | 3 (보류·구현·구현과 실기) | 방향 "가"는 설계·PM, 보류 해제 권고 없음 | 3~5단위 |
| 13 | 회수 뒤 기본 관리자 | "회수하면 Codex 권한" 규칙을 D06 뒤에 둘지 | 2 (유지·바꿈) | 권고 없음 | 문서 10~15줄 |
| 14 | `.codaryn/` 백업 | Git 밖 운영 기록을 원격에 올릴지·어디로 | 2 (두기·올리기) | 권고 없음 | 올리면 대상 추리기·비밀 검사·공개 범위 확인 |
| 15 | 검증 전에 끝난 실행의 검증 줄 | 검증을 둔 task도 검증 전에 끝나면 "Checks: none configured"라고 함 | 3 (유지·줄 뺌·새 문구) | 권고 없음 | 줄 뺌: 2~3파일 10~40줄. 새 문구: 6~9파일 50~120줄 |
| 16 | doctor의 "display language" | doctor 언어 출처 글이 실제 판단(로캘)과 다름 | 2 (유지·바꿈) | 권고 없음 | 2~3파일 10~20줄 |
| 17 | 간편 형식 hint | `apply --workspace`의 hint가 plan·review도 한도를 읽는다고 하고, 설정 파일이 없을 때 `config_missing` 안내를 가림 | 3 (유지·글만·글과 코드) | 권고 없음 | 글만: 4~6파일 10~25줄. 글과 코드: 6~8파일 30~80줄 |
| 18 | 계획 없이 끝난 실행의 안내 | 정책 거부로 계획 없이 끝나도 "모델 요청 실패, doctor·models로 확인" | 3 (유지·조언 글·따로 알림) | 권고 없음 | 조언 글: 5~6파일 10~25줄. 따로 알림: 8~15파일 80~200줄 |
| 19 | 작업 종류 오류의 고치는 법 | 작업 종류·읽기 제외 경로가 원인이어도 "task 파일이 있는지 확인" | 3 (유지·글·hint가 대신) | 권고 없음 | 글: 3~4파일 10~30줄. hint가 대신: 3~5파일 20~60줄 |
| 20 | R-33 L1 | 실행이 끝난 뒤 기록을 고치면 표시가 붙지 않음(한계로 문서화됨) | 3 (유지·자손 끝냄·끝 봉인) | 검토 권고 있음(자손 끝냄, 어려우면 한계 문서화), PM 권고 없음 | 유지: 문서 5~15줄. 자손 끝냄: 200줄 이상. 끝 봉인: 150~300줄 |
| 21 | R-12 L-1 | 계획 보기의 토큰이 익명이라 가릴 값이 둘 이상이면 어느 폴더로 가는지 구별할 수 없음 | 3 (유지·이름 표시·범례 줄) | 검토 권고 있음(이름 표시, 대안 한계 문서화), PM 권고 없음 | 유지: 기록 한 줄. 이름 표시: 8~14파일 150~400줄. 범례 줄: 4~7파일 60~150줄 |
| 22 | DR-20·단계 5 기준 | 단계 5 완료 기준이 아직 VS Code를 포함한 "두 어댑터"임 | 2 (그대로 둠·다시 적음) | 권고 없음 | 다시 적음: 문서 2~3파일 5~15줄 |
| 23 | task id의 등록 값 | task id에 쓴 가릴 값이 기록·`--json`·보고서 머리에 원문으로 남음 | 3 (유지·준비 단계 거부·표시만 가림) | 권고 없음 | 유지: 문서 5~10줄. 거부: 5~12파일 20~70줄. 표시만 가림: 20~25파일 200~400줄 |
| 24 | 지금 키 조각 | 엔진이 모르는 지금 키의 잘린 조각이 기록에 남음(출력의 숨김 (나)는 병합됨) | 3 (유지·기록 때 숨김·DR-34 (b) 변경) | 설계 조사는 (나)만 권함, PM 권고는 (나) 결과 뒤 | 가: 문서 1줄 이하. 나: 계약 둘과 10여 파일. 다: 설정 계약·시험 |
| 25 | GUI 의존성 설치 | 관리용 main에 `gui/node_modules`가 없어 GUI 시험·연기 시험을 못 돌림 | 2 (승인·보류) | 권고 없음 | 설치 1회, 그 뒤 GUI 보드와 발견 단위 |
| 26 | DR-57 | 내장 `analyze`의 두 확인 항목이 어느 언어에서나 영어 | 3 (유지·사람 출력만 번역·정의를 언어별로) | 권고 없음 | 사람 출력만: 3~6파일 20~60줄 |
| 27 | DR-64 | 문구 시험 새 파일, 작은 단위의 PM 검토가 사용자 확인 전 관행 | 2 (확인·반대) | 권고 없음 | 확인: 문서 2~5줄 |
| 28 | (빠짐) | OpenAI 앞 응답 항목의 가림: PM 판단으로 뺐다(28번, "이 문서에 없는 것") | — | — | — |
| 29 | AXM-19 | `--version --json`이 오류이고, 간편 형식에서는 목표만 담은 파일·표준 입력을 받지 않음(작업 파일 `--task`의 `goal`은 있음) | 3 (유지·버전 JSON·목표 파일) | AX 점검 개선안(둘 다, 표준 입력보다 파일), PM 권고 없음 | 300~450줄(AX 점검 어림) |
| 30 | 진행 줄·끝 요약 여섯 | 실패 내역, 진행 줄의 대상, 100칸, 다음 명령의 다이제스트, 보고서 시각, 시작 줄의 실행 id | 3 (유지·메모 권장대로·행마다) | 작업자 메모 권장(다섯은 한다, 100칸은 미룸), PM 권고 없음 | 다섯: 약 350~500줄(메모 어림) |
| 31 | AXM-10·C-11 | 맡기기 전 권한 요약, doctor의 가릴 값 점검 항목(이름 표시의 N-14 예외는 PM 몫) | 3 (유지·메모 권장대로·고른 것만) | 작업자 메모 권장, PM 권고 없음 | 권한 요약 M~L, 가릴 값 점검 S(조사 어림) |
| 32 | AXM-16 | 정리 작업의 지시문에 계획 요약에 이유를 적으라는 말이 없음 | 2 (유지·한 문장 더함) | 작업자 메모 권장(더함), PM 권고 없음 | 작음 |
| 33 | UXM-11 | `models --use`로 다른 제공자의 모델을 골라도 `provider` 안내가 없음 | 3 (유지·안내 줄·묻기) | 작업자 메모 권장(안내만), PM 권고 없음 | S(조사 어림) |
| 34 | C-14 | Git 아닌 작업 공간·넓은 폴더 경고가 없음(메모는 기준을 PM 몫으로 봄) | 3 (유지·넓은 폴더·둘 다) | 작업자 메모 권장(경로 기준, Git 절반은 정리 작업만), PM 권고 없음 | 약 250줄(메모 어림) |
| 35 | T7 임시 파일 | 쓰기 도중 강제 종료 뒤 대상 옆 `.codaryn-tmp` 임시 파일이 남고 지울 길이 없음 | 4 (한계·시작 때 치우기·도구가 무시·`.codaryn/` 아래로) | 권고 없음 | 가: 문서 몇 줄. 나~라: 쓰기 길·도구 코드와 시험 |

## 1. IR21-1·IR21-2 — 입력 오류의 사람용 안내

- **요약:** IR21-1(낮음): 설정·변수 파일을 읽지 못했을 때와 변수 파일에 BOM이 있을 때도 사람용 "고치는 법"이 "알려 준 필드를 고치세요"라 실제 할 일과 다르다. IR21-2(정보): task 파일을 읽지 못했을 때 안내가 경로 확인만 말한다.
- **정할 것:** 고정된 사람용 문구를 바꿀지, 바꾼다면 카탈로그 문구만 바꿀지 새 hint 줄을 더할지.
- **왜 사용자 결정인가:** 시험이 고정한 사람용 출력이 바뀐다. PM 결정 IR21-D1로 사용자 결정 대기다(`docs/pm-status.md:164`, CP-93).
- **근거:** 검토 보고 `00a0181a…681d1ce`(Git 밖, `.worktrees/codex-verify/.codaryn/session-comms/ir21-error-hints-review-codex2-01/report.md`). 사람용 오류 출력은 카탈로그의 `what`·`fix`와 hint 줄로 이루어지고 JSON `message`는 보이지 않는다(`src/cli/human/output-errors.ts:116–130`).
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/usage.md:595`·`:602`(영어 `To fix` 예), `:772`(한국어 `고치는 법` 예), `:1602`(apply 간편 형식 오류의 `To fix` 예). 모두 지금 `error.invalid_config.fix` 글을 인용한다.
- **문구 후보:** 나·다의 영·한 후보와 출력 예는 [문구 후보 1번](pending-user-decisions-wording.md#item-1)에 있다(후보일 뿐이다).

**지금 문장**

| 문구 id | 영어 (`src/i18n/en.ts`) | 한국어 (`src/i18n/ko.ts`) |
| --- | --- | --- |
| `error.invalid_config.fix` | :561 "Fix the named field in the config file. Without a config file, codaryn init creates one." | :560 "설정 파일에서 알려 준 필드를 고치세요. 설정 파일이 없으면 codaryn init으로 만들 수 있습니다." |
| `error.hint.task_file_unreadable` | :26 "The file given with --task cannot be read (it is missing, not a file, or not readable); check the path." | :25 "--task 옵션으로 준 파일을 읽을 수 없습니다(없음, 파일이 아님, 읽기 권한 없음). 경로를 확인하세요." |

고정한 시험 `tests/unit/cli/human/real-catalog.test.ts:149–152`(JSON 문법 오류의 한국어 출력):

```text
codaryn: 오류 — 설정 파일을 읽을 수 없거나 값이 올바르지 않습니다 (invalid_config)
  설정 파일 — JSON 문법 오류: 3줄 14열
  고치는 법: 설정 파일에서 알려 준 필드를 고치세요. 설정 파일이 없으면 codaryn init으로 만들 수 있습니다.
  점검: codaryn doctor
```

영어 fix 문장과 IR21-2 문장을 글자 그대로 고정한 시험은 없다. IR21-2는 형식 규칙(한 줄·원인과 조치·자리표시자 없음, `tests/unit/i18n/u37-error-hints.test.ts:31, 42, 53`)만 걸린다. 문서 예시는 `docs/usage.md:595, 602, 772, 1603`이다.

**바뀔 문장(검토 보고의 제안, 요약)**

- IR21-1: 기본 fix를 조건형으로 보완하는 한국어 예시 문장이 있다. 입력에 준 설정·변수 파일의 경로와 읽기 상태를 확인하고, `--vars-file`이면 BOM 없는 UTF-8인지 확인하고, 필드를 알려 주었으면 그 필드를 고치고, 설정 파일이 없으면 `codaryn init`을 쓰라는 내용이다.
- IR21-2: 끝의 조치를 경로 확인에서 경로와 읽기 권한 확인으로 넓히는 한국어 제안이다.
- 영어 제안 문구는 없다. 고르면 영어 문안을 따로 써야 한다.

**선택지**

- 가. 유지. 바뀌는 것 없음.
- 나. 카탈로그 문구만 바꾼다. 코드·종료 코드·JSON(message·hint)은 그대로이고 stderr 사람 줄이 바뀐다. IR21-1의 fix는 모든 `invalid_config`(JSON 문법·스키마·프로필 오류 포함)에 같이 나오므로 그 줄이 모두 바뀐다. IR21-2만 따로 고를 수 있다.
- 다. 새 hint 줄이나 사람 전용 문맥을 더한다. `withHint`는 JSON에도 `hint`를 더하므로(`src/app/prepare.ts:190–196`) 공개 JSON 계약이 바뀌고, `tests/unit/contracts/g-u37-error-hints.test.ts:75–77`의 목록 고정과 계약 검토가 필요하다.

**기록의 권고:** PM 권고 없음(IR21-D1은 대기로만 넘겼다). 검토자는 IR21-1에 기본 fix를 조건형으로 먼저 보완하는 쪽(나)을, IR21-2에 낮은 우선순위의 문구 보완을 제안했고, 고정 stderr 변경 범위는 PM이 정할 일로 넘겼다(검토 보고). 2026-11-13 조사는 "이유 줄이 생기면 고정 글은 그대로 두어도 된다"(`docs/reviews/2026-11-13-u19-korean-gaps-survey.md:184`)고 적었다.

**결정 뒤 크기와 검증:** 나는 en·ko 각 1~2줄, `real-catalog.test.ts:151`, 사용 안내 예시 4줄, 새 고정 시험 하나로 4~5파일 10~50줄이다. 다는 계약(`src/contracts/engine-errors.ts`의 `CLI_ERROR_HINTS`)·`src/app/prepare.ts`·두 언어 카탈로그·시험·계약 문서의 hint 표까지 6~9파일 40~120줄이고 계약 담당 검토가 먼저다. 검증은 타입 검사, `npm run test:unit`, 병합 보드의 integration이다. 사람은 두 언어 문장과 줄 너비("줄 너비는 100자 안팎", `docs/design/ux-design.md:296`)를 본다. 실제 API는 필요 없다.

## 2. IR5-2 — 내부 오류 뒤 재실행 안내

- **요약:** 파일이나 기록을 이미 바꾼 뒤에도 `internal_error`(종료 70)가 날 수 있는데, 사람용 안내는 같은 명령을 다시 실행하라고 권한다. 계약의 `retryable:false`와 취지가 맞지 않는다.
- **정할 것:** `error.internal_error.fix`를 바꿀지.
- **왜 사용자 결정인가:** 고정된 사람용 출력이 바뀐다. PM 결정 IR5-D1로 사용자 결정 대기다(`docs/pm-status.md:154`, CP-94).
- **근거:** 검토 보고 `4bb35a72…5bf5016`(Git 밖, `.worktrees/claude-adapter/.codaryn/session-comms/ir5-cancel-partial-review-codex3-01/report.md`). 계약 `docs/cli-contract.md:252` "`internal_error`는 무턱대고 되풀이하지 않게 false다."
- **문구 후보:** 나의 영·한 후보와 출력 예는 [문구 후보 2번](pending-user-decisions-wording.md#item-2)에 있다(후보일 뿐이다).

**지금 문장**

| 문구 id | 영어 (`src/i18n/en.ts`) | 한국어 (`src/i18n/ko.ts`) |
| --- | --- | --- |
| `error.internal_error.what` | :610 "an unexpected internal error occurred" | :609 "예상하지 못한 내부 오류입니다" |
| `error.internal_error.fix` | :611 "Run the command again, and report it if it happens again." | :610 "같은 명령을 다시 실행하고, 되풀이되면 알려 주세요." |

이 fix 줄은 아무것도 바꾸지 않은 경우까지 CLI의 모든 `internal_error`에 같이 나온다(`src/cli/human/output-errors.ts:120`). 글자 그대로 고정한 시험은 없다(형식만: `tests/unit/i18n/catalog.test.ts:54`, `tests/unit/cli/human/real-catalog.test.ts:173–180`). GUI에는 비슷한 문장이 따로 있으나 이 검토 범위 밖이다(`gui/src/renderer/i18n/en.ts:625`, `ko.ts:627`).

**바뀔 문장:** 제안 문구 없음. 검토 보고는 방향만 적었다: 사람용 안내를 실행·변경·남은 기록 확인과 필요하면 복구로 바꾸는 후보이고, JSON·코드·종료 70은 유지할 수 있으며, 자동 재시도는 넣지 않는다.

**선택지**

- 가. 유지.
- 나. 두 언어 fix를 "실행·변경·남은 기록 확인, 필요하면 복구" 쪽으로 바꾼다. JSON과 종료 코드 70은 그대로이고, 모든 `internal_error`의 사람 줄이 바뀐다. 문안은 새로 써야 한다.

**기록의 권고:** PM 권고 없음. 검토자는 바꾸는 후보를 내며 기존 JSON과 종료 코드는 유지하라고 권고했다(검토 보고).

**결정 뒤 크기와 검증:** 나는 en·ko 각 1줄과 새 고정 시험 하나로 2~3파일 10~30줄이다. 검증은 타입 검사와 `npm run test:unit`, 사람이 두 언어 문장을 본다. 실제 API는 필요 없다.

## 3. IR19-4 안내 문구 대안

- **요약:** IR19-4 내부 수정(`bd94bbcf`)으로 일반적인 쓰기 실패에서는 새로 만들던 부분 설정 파일이 지워져 지금 안내("nothing was changed", "left as it was")가 사실이 되었다. 정리 자체가 실패하면 파일이 남는데 같은 안내가 나온다(`src/app/config-write.ts:110–112`, 시험 `tests/unit/app/ir19-4-config-partial.test.ts:133–139`).
- **정할 것:** 그 드문 경우까지 맞도록 안내 문구를 바꿀지.
- **왜 사용자 결정인가:** "IR19-4의 안내 문구를 바꾸는 대안은 고정 사람 출력이라 사용자 결정 목록에 둔다"(`docs/pm-status.md:101`, CP-100).
- **근거:** `docs/pm-status.md:99, 101`. 원 검토(Git 밖, `.worktrees/claude-adapter/.codaryn/session-comms/ir19-residue-review-codex3-01/report.md`).
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/usage.md:396`("`config_write_failed`(종료 2, 파일은 그대로)"), `:1464`(오류 코드 표의 "파일은 그대로다").
- **문구 후보:** 나의 영·한 후보와 출력 예는 [문구 후보 3번](pending-user-decisions-wording.md#item-3)에 있다(후보일 뿐이다).

**지금 문장**

- JSON `message`: `src/app/init-command.ts:171` "the config file could not be written at ${target.display}; nothing was changed", `src/app/models-command.ts:252` "the config file could not be written, or it changed while models ran; it was left as it was". 고정 시험 `tests/unit/app/ir19-4-config-partial.test.ts:90, 126, 153`.

| 문구 id | 영어 (`src/i18n/en.ts`) | 한국어 (`src/i18n/ko.ts`) |
| --- | --- | --- |
| `error.config_write_failed.what` | :581 "the config file could not be written and was left as it was" | :580 "설정 파일을 쓰지 못했습니다. 파일은 그대로입니다" |
| `error.config_write_failed.fix` | :582 "Check the config file's location and permissions." | :581 "설정 파일의 위치와 권한을 확인하세요." |

문서에는 `docs/cli-contract.md:288`, `docs/usage.md:396, 1465`에 같은 뜻이 있다.

**바뀔 문장:** 제안 문구 없음(원 검토, 교차 검토, 구현 보고, PM 지시서를 찾아봄).

**선택지**

- 가. 유지(PM 결정 IR19-D4의 현재 상태).
- 나. 남는 경우까지 사실에 맞게 바꾼다. JSON `message`를 바꾸면 기계 출력과 시험 세 곳이, 카탈로그를 바꾸면 사람 줄과 문서가 바뀐다. GUI 설정 만들기 문구도 함께 바꿀지 정해야 한다. 남는 경우만 다르게 알리려면 정리 결과에 따라 갈리는 코드가 더 든다.

**기록의 권고:** 검토 권고 유지, PM 권고 없음. 원 검토는 코드·JSON·고정 문구 보존을 우선하고, 안내를 사실대로 바꾸는 대안은 사용자 결정 대상으로 두었다(검토 보고). PM 결정 IR19-D4는 내부 수정을 채택하면서 문구는 그대로 두고 이 대안을 사용자 결정 목록에 넣었다(`docs/pm-status.md:99, 101`).

**결정 뒤 크기와 검증:** 나는 5~8파일 10~25줄이다. 검증은 `ir19-4`·`u333`·`u334`·models·설정 관련 unit, GUI 문구를 바꾸면 GUI 시험과 연기 시험이다. 실제 API는 필요 없다.

## 4. 내구성 단위 2·3 — O-2 지원 OS·파일시스템과 계약 변경

- **요약:** PM은 방향 "나"(복구에 필요한 기록을 변경 전에 sync)와 단위 1(원문·색인 sync, `bb10c8e3`)만 승인했다. 단위 2(변경 전 선행 기록과 판본 경계, 변경 뒤 sync 실패의 새 동작)와 단위 3(재시작 확인·플랫폼 표·문서)은 기록 형식·공개 동작 변경이라 사용자 결정 뒤로 두었다(`docs/pm-status.md:92`, CP-101).
- **정할 것:**
  1. O-2 지원 OS와 조건부 내구성 보장에 넣을 로컬 파일시스템·마운트 범위, Windows 처리. O-2는 지금 "미정"이다(`docs/decisions.md:392` "미정. Windows에서만 실행·검증했다. POSIX 분기 코드는 있으나 실행하지 않음.").
  2. 단위 2의 계약 변경을 승인할지: 새 선행 기록(기록 형식), 옛 판과 새 판 사이의 판본 경계, 변경 뒤 sync 실패의 코드와 안내(공개 동작).
  3. 단위 3(문서·플랫폼 표)에서 사용 안내·민감정보 처리 문서의 보장 문구를 고칠지.
- **왜 사용자 결정인가:** 지원 OS는 제품 범위다("사용자가 제품 방향과 범위를 정한다", `AGENTS.md:11`). 단위 2는 기록 형식과 공개 동작을 바꾼다.
- **근거:** `docs/pm-status.md:89–95`. 설계 보고와 그 질문(Git 밖, `.worktrees/claude-general/.codaryn/session-comms/durability-design-codex1-01/`), 기록별 sync 표(Git 밖, `.worktrees/claude-store/.codaryn/session-comms/ir18-durability-review-codex4-01/report.md`).
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/usage.md:13`("검증은 Windows에서 했고 다른 OS는 확인하지 않았다"), `docs/privacy.md:252`의 보장 문구("저장 성공을 보고한 뒤에도 … 보장은 없다. 장애 뒤 보존은 검증하지 않았다").
- **후보 표:** 지원 OS·파일시스템 범위별로 지금 코드·기록·검증과 결정 뒤 일을 정리한 [O-2 후보 표](pending-user-decisions-o2.md)가 있다(결정이 아니며 새 권고를 하지 않는다).

**설계의 방향 선택지(`docs/pm-status.md:91`, PM이 "나"를 골랐다)**

- 가. 현행과 문서: 기록 형식·출력 변화 없음, 전원 유실 뒤 잔존 순서는 보장하지 않는다.
- 나. 복구에 필요한 기록을 변경 전에 sync: 설계 보고에 따르면 일반 쓰기의 원문·색인·의도를 변경 전에 sync하고, 실패하면 그 파일을 쓰기 전에 멈추며, 변경 뒤 sync 실패는 불명으로 중단하고 복구 근거를 보존한다.
- 다. 모든 상태 기록 sync: 지연이 가장 크다 [추정].
- 라. 설정으로 선택: 설정·프로필·CLI/GUI·지원표의 계약과 검증이 늘어난다 [추정].

**사용자가 고를 것**

- O-2 범위: 기록에 있는 것은 "DR-20: Windows 11 64비트(x64) 먼저"(결정)와 "2차는 macOS(arm64)와 Linux(x64)이고, CLI 통합 시험을 그 OS에서 통과한 뒤에 한다. Windows arm64는 [미정]이다"([권고], `docs/design/standalone-gui.md:1011–1012`)뿐이다. 파일시스템 목록은 기록에 없다.
- 가. 단위 2·3을 승인한다(위 O-2 범위와 함께). 새 선행 기록이 들어가고, 옛 판이 새 기록을 무시해 정상 성공으로 보지 않도록 판본 경계를 먼저 고정하고, 기존 실행은 소급해 영속 판정하지 않는다(설계 보고).
- 나. 단위 1까지로 멈춘다. 지금 한계 문구를 유지한다: "기록 저장이 성공해도 전원 유실이나 OS 중단 뒤의 보존은 보장하지 않는다."(`docs/usage.md:1339`)

**기록의 권고:** 설계 보고는 나를 권고했고(`docs/pm-status.md:91`) PM이 방향 나로 정했다(DUR-D1, :92). 지원 OS·파일시스템의 구체 목록을 권고한 기록은 없다. 설계 질문은 엄격한 보장이 필요한데 지원하지 않는 조합이면 변경 전에 거부하라고 권고했다(설계 보고의 질문).

**결정 뒤 크기와 검증:** 설계 보고의 어림으로 단위 2는 400~700줄, 단위 3은 200~350줄이다. 자동 시험은 합성 I/O로 순서와 단계별 실패를 확인한다. 프로세스 강제 종료 뒤 다시 열기와 실제 장치 검증은 별도 허가 뒤 전용 볼륨에서 한다. POSIX는 한 번도 실행하지 않았으므로 지원 목록에 넣으면 그 OS의 실기 시험이 필요하다.

참고 사실: 기준판 `1cf85e58`의 `docs/privacy.md:252` "파일을 명시적으로 동기화하는 곳은 작업 공간 파일 쓰기뿐이다"는 단위 1이 원문·색인을 sync하게 된 뒤로 맞지 않았다. 이 문장은 `21588848`에서 원문·색인 sync를 적도록 고쳐졌다(main `98ec25a9`, 위 "이 결정에 따라 함께 바뀌는 문서 줄"). 같은 줄의 보장 문구 갱신은 단위 3의 문서 범위다.

## 5. doctor를 준비 점검 공용 판정으로 옮기기

- **요약:** 준비 점검 v1(`613c9c2d`)은 `package.json`의 `engines.node`를 엄격히 해석해 Node 버전을 판정하고, `doctor`는 아직 상수 26과 첫 숫자만 비교한다. 연결하면 시험판·해석할 수 없는 버전에서 doctor 결과와 문구가 바뀐다.
- **정할 것:** doctor를 공용 판정으로 연결할지. 연결한다면 시험판·불명 버전의 새 결과와 새 문구 id를 승인할지, 옛 상수 `REQUIRED_NODE_MAJOR`를 유지할지, GUI 꾸러미의 루트 manifest에 `engines.node`를 넣을지.
- **왜 사용자 결정인가:** "`doctor`를 공용 판정으로 옮기는 일(시험판·불명의 고정 출력 변화)은 뒤 결정이다"(`docs/pm-status.md:113`). 공개 `DoctorOutput`과 GUI 꾸러미 형식에 닿는다.
- **근거:** PM 결정 RC-D2 `docs/design/readiness-check.md:108` "`doctor` 공용 판정 연결은 후속 결정이다.", 영향 `:74`, 후속 범위 `:114`.
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/usage.md:641`(doctor 출력 예의 Node.js 판정 줄, 지금 안정판 `ok`. 안정판이라 어느 선택지에서도 그대로).
- **문구 후보:** 나의 영·한 후보와 출력 예는 [문구 후보 5번](pending-user-decisions-wording.md#item-5)에 있다(후보일 뿐이다).

**지금 doctor 문장**

| 문구 id | 영어 (`src/i18n/en.ts`) | 한국어 (`src/i18n/ko.ts`) |
| --- | --- | --- |
| `doctor.node_version.ok` | :455 "Node.js {major} meets the requirement ({required} or later)" | :454 "Node.js {major}: 요구 조건({required} 이상)을 만족합니다" |
| `doctor.node_version.fail` | :456 "Node.js {required} or later is required" | :455 "Node.js {required} 이상이 필요합니다" |

판정은 `src/app/doctor.ts:59` `Number.parseInt(io.nodeVersion.split(".")[0] ?? "", 10)`이다. 고정 시험 `tests/unit/cli/sp0-expected.ts:301`(doctor `--json`의 "Node.js 26 meets the requirement (26 or later)"), 문서 예시 `docs/usage.md:641`.

**선택지**

- 가. 지금대로 둔다(RC-D2 현행). 두 판정은 안정판 경계(N−1.9.0·N.0.0·N.1.0)에서만 같다고 시험으로 묶여 있다(`tests/unit/scripts/readiness-v1.test.ts:121–139`).
- 나. 공용 판정으로 연결한다. "지원되는 안정판과 낮은 안정판의 기존 메시지·텍스트 ID·인자를 보존할 수 있다. 시험판·비정상 버전·요구 자료 누락은 기존 숫자 접두 비교와 결과가 달라질 수 있다. 불명은 기존 `fail` 상태에 대응하고 전용 문구 ID를 제안한다."(`readiness-check.md:74`) 예: `26.0.0-nightly.1`, `26x.0.0`, `026.0.0`을 지금 doctor는 첫 숫자 26으로 읽어 `ok`로 보지만, 준비 점검은 시험판이나 불명으로 본다(`readiness-v1.test.ts:141–147`). 연결하면 이 경우가 `fail`이 된다(문구는 기존 fail 글이거나 새 문구 id, [문구 후보 5번](pending-user-decisions-wording.md#item-5)). 설계·PM 기록에는 새 doctor 문장의 초안이 없다. 같은 상태를 준비 점검은 "Prerelease Node.js versions are unsupported." / "Node.js 시험판은 지원하지 않습니다.", "Node.js version could not be confirmed." / "Node.js 버전을 확인할 수 없습니다."로 쓴다(`scripts/readiness/output.mjs:9–10, 26–27`, 별도 계약). GUI 꾸러미에 `engines.node`를 넣으면 `gui/tests/unit/gu9-package-script.test.ts:199`의 단언도 바뀐다.

**기록의 권고:** 설계 초기 권고는 연결이었다(`readiness-check.md:5` "순수 판정을 `doctor`와 공유하는 설계를 제안했다"). PM은 RC-D2로 연결을 미뤘다. 연결 여부와 새 문장을 정한 PM 권고는 없다.

**결정 뒤 크기와 검증:** 나는 공용 모듈, doctor 조립, 두 언어 카탈로그의 새 문구 id, 꾸러미 plan, 시험, 문서까지 300~600줄 [추정]이다. 안정판 출력은 `sp0` 바이트가 그대로여야 하고, 시험판·불명 사례를 두 언어로 새로 고정한다. 루트 빌드 뒤 GUI 시험과 Electron 연기 시험이 필요하다. 실제 API는 필요 없다. 참고로 GUI에는 Node 요구를 따로 두는 셋째 원천(`gui/src/shared/protocol.ts:14` `MIN_NODE_MAJOR = 26`)이 있으나 설계와 RC 결정은 다루지 않았다.

## 6. 실제 API 3.1 — Anthropic 점검

- **요약:** 실제 Anthropic API로 문서 작업 하나와 코드 작업 하나를 돌려 단계 1b 기록을 만드는 점검이다. 한 번도 실행하지 않았다(`tests/live/README.md:3`, `docs/manual-checks.md:506`).
- **이미 정한 것(2026-11-23, `docs/pm-status.md:497`):** D-1 3.1만 먼저, D-4 OpenAI는 이번에 뺌, D-5 상한은 코드에 고정된 점검 상한 그대로(금액 한도 없음).
- **정할 것:** 실행할지와 언제. 실행 직전에 D-2(실행 판과 체크아웃 위치)·D-3(모델)을, 결과 뒤에 D-6~D-10(3.2·3.3)을 묻는다. D-11은 실행 주기다.
- **왜 사용자 결정인가:** 실제 API 비용과 사용자 키가 걸린다. "실행 주체: **사용자만**. PM과 작업자는 실제 API를 호출하지 않는다"(`docs/acceptance/live-api-plan.md:7`).
- **근거:** [실제 API 실행 계획](../acceptance/live-api-plan.md) 3.1절(:75–98), 결정 표(:202–217), 결과 표(:180–192). 고정 상한 `tests/live/anthropic-live.ts:36–38`(턴 4, 도구 호출 4, 총 30,000토큰, 180,000ms, 출력 1024, 재시도 1).

**선택지**

- 가. 사용자가 실행한다(아래 절차). 합격하면 1b 기록이 되고, 그 뒤 3.2·3.3을 다시 묻는다.
- 나. 보류. 1b는 "미수행"으로 남고 단계 1 전체를 완료로 표시하지 않는다(`docs/roadmap.md:71`).

**기록의 권고:** 실행 시점에 대한 PM 권고 없음. 실행 직전 질문의 권고(초안)만 있다(`live-api-plan.md:207–208, 217`): D-2 "PM이 지정한 채택 커밋. 관리용 main 작업 트리에 빌드 산출물을 만들지 여부 포함", D-3 "문서는 정하지 않는다. `models`로 고르고 결과에 id를 적는다", D-11 "1회. 판이 바뀌면 PM이 다시 묻는다".

**사람만 할 수 있는 확인(순서, `live-api-plan.md:85–94`, `docs/manual-checks.md:520–538`):**

1. 키를 사용자 환경 변수 `ANTHROPIC_API_KEY`에 두고 새 터미널을 연다. 모델 id를 고른다(`codaryn models`도 실제 API 요청이다).
2. PM이 지정한 판에서 `npm run build`를 한다.
3. `CODARYN_LIVE=1`과 `CODARYN_MODEL=<모델 id>`를 두고 `node --test dist/tests/live/anthropic-live.js`를 실행한 뒤 두 변수를 지운다.
4. 판, Node 판, 모델 id, 끝 집계, 진단 줄, 키 누출 줄 유무를 계획 5절 형식(:169–192)으로 PM에게 돌려준다. 항목마다 PASS / FAIL / NOT_RUN이고 `skipped`는 NOT_RUN이다(:192).

**결정 뒤 크기와 검증:** 사용자 실행은 키·모델 준비를 더해 30분 안쪽 [추정]이다. PM은 결과를 대조해 기록하고, FAIL이 재현되면 회귀 시험부터 쓰는 새 단위와 독립 검토로 간다(`live-api-plan.md:197–200`).

## 7. 키 없는 Windows 수동 12항목

- **요약:** 실제 TTY, OS 대화상자, 한글 입력기, 화면 낭독기, 고대비, 배율을 사람이 직접 보는 12항목이다. 패킷 v2가 준비돼 있고 12항목 모두 NOT_RUN이다.
- **정할 것:** 언제, 어떤 장비로 할지. 패킷 v2(Git 밖, `.codaryn/manual-packet-v2/`)는 2026-11-15 빌드에 고정돼 있고(`docs/pm-status.md:514`, CP-58), 지금 판으로 다시 만들지에 대한 기록은 없다.
- **왜 사용자 결정인가:** 사람만 할 수 있는 관찰이다. "모델이 흉내 낸 터미널이나 대화상자로 수동 항목을 통과 처리하지 않는다"(`docs/acceptance/windows-keyless-cp54.md:23`).
- **근거:** [키 없는 Windows 점검](../acceptance/windows-keyless-cp54.md) :36–61, [수동 점검표](../manual-checks.md) 0절(:32–71), `docs/pm-status.md:514, 546`.

**12항목(제목은 `docs/manual-checks.md`의 절):** M-1.1 `apply` 질문(:143), M-1.2 `init` 질문(:211), M-1.3 JSON 줄 숨김과 stderr만 돌렸을 때(:262), M-1.4 Git Bash(mintty)(:318), M-3.2 OS 대화상자의 기본 단추·포커스·Esc(:699), M-3.3 키보드만 쓰기(:746), M-3.4 화면 낭독기(:781), M-3.5 고대비(:816), M-3.6 200% 배율·글자 크기·창 위치(:842), M-3.13 파일 보기의 첫 저장 확인(:1160), M-3.15 실제 한글 입력기와 Ctrl+S(:1228), M-3.17 파일 보기의 화면 낭독기와 키보드만 쓰기(:1287).

**선택지**

- 가. 사람이 패킷 v2로 실행한다(결과는 그 빌드에 대한 관찰이다).
- 나. 보류.

**기록의 권고:** 2026-11-15 PM 서술 "다음 유한한 행동은 기존 수동 점검표의 keyless Windows 항목이다"(`docs/pm-status.md:546`) 뒤로 시점 권고는 없다. 규칙: "준비되지 않은 장비·항목은 NOT_RUN으로 둔다. 실패가 나오면 기대와 실제를 기록하고 반복 클릭이나 자동 대역으로 통과시키지 않는다."(`windows-keyless-cp54.md:52`)

**사람만 할 수 있는 확인:** 패킷 v2의 안내(Git 밖, `.codaryn/manual-packet-v2/packet.md`)를 따라 위 12항목을 실제 화면에서 보고, 항목마다 PASS / FAIL / NOT_RUN을 적어 PM에게 넘긴다. 조작과 기대는 [수동 점검표](../manual-checks.md)의 같은 제목 절에 있다. 고대비와 배율은 끝나면 원래대로 돌린다(`windows-keyless-cp54.md:49`).

**결정 뒤 크기와 검증:** 사용자 몇 시간 [추정]. PM은 결과를 기록하고 FAIL은 재현해 단위로 고친다.

## 8. M-3.19 — 꾸러미 앱 화면 사용자 확인

- **요약:** 로컬 zip 꾸러미를 사람이 직접 본다: 키 없이 시작했을 때의 점검 표시와 엔진 연결, 엔진 파일을 바꾼 사본의 "다시 설치" 안내, 창을 닫을 때 엔진이 함께 끝나는지.
- **정할 것:** 언제 할지. 기준은 사용자가 D-9 "PM 자동 점검 + 사용자 화면 확인"으로 이미 정했다(`docs/design/gu9-packaging-proposal.md:354`). 2026-11-24 꾸러미를 그대로 쓸지 다시 만들지에 대한 기록은 없다(D-8b 승인은 "이 PC에서만 꾸러미 만들기 … 한 번 실행", gu9:353).
- **왜 사용자 결정인가:** "창의 점검 표시와 오류 문구는 사람이 봐야 한다"(`docs/manual-checks.md:1420`).
- **근거:** `docs/manual-checks.md:1413–1453`, `docs/pm-status.md:464–466`(CP-64), `docs/decision-register.md:597`. 결과 줄은 "NOT_RUN(2026-11-24 기준, 사람이 아직 보지 않았다)"(`manual-checks.md:1446`).

**선택지:** 가. 사람이 확인한다. 나. 보류.

**기록의 권고:** D-9의 PM 권고(초안)만 있다(gu9:330). 시점 권고 없음.

**사람만 할 수 있는 확인(`docs/manual-checks.md:1422–1444`):** 꾸러미 폴더 두 벌(`pkg`, 엔진 파일 하나에 빈 줄을 더한 `pkg-changed`)을 준비하고 그 터미널에서 키 변수를 지운다. `pkg`를 띄워 창과 점검 표시를 보고, 작업 관리자에서 `node.exe`가 꾸러미 안에서 떴는지, 창을 닫으면 없어지는지 본다. `pkg-changed`를 띄우면 엔진이 뜨지 않고 카드에 "앱과 함께 설치된 엔진 파일이 바뀌었거나 빠져 있어 엔진을 시작하지 않았습니다. 앱을 다시 설치하세요."(영어 "The engine files that came with the app have changed or are missing, so the engine was not started. Install the app again.")가 나와야 한다(`manual-checks.md:1444`, 현재 소스 `gui/src/renderer/i18n/ko.ts:152`, `en.ts:150`).

**결정 뒤 크기와 검증:** 사용자 15~30분, PM은 결과 줄과 pm-status를 고치는 작은 문서 단위다 [추정].

## 9. GUI-D9 — 서명·설치 파일·외부 게시

- **요약:** 코드 서명, 설치 파일(NSIS·MSI 등), SmartScreen, 외부 게시를 승인할지다. 첫 배포는 zip이고 자동 업데이트·충돌 보고는 없다.
- **정할 것:** 승인할지, 범위(서명·설치 파일 형식·게시), 언제.
- **왜 사용자 결정인가:** "과금과 외부 접속은 PM이 대신 정하지 않는다"(`docs/design/standalone-gui.md:1223`). 인증서와 과금, 외부 공개가 걸린다.
- **근거:** `docs/decision-register.md:71, 597`, `docs/design/standalone-gui.md:902, 1075, 1223`, [꾸러미 제안서](../design/gu9-packaging-proposal.md) :36, 273, 293, 331, 355.

**선택지**

- 가. 지금처럼 미룬다(D-10 결과 "그대로 미룸", gu9:355).
- 나. 구체 제안서 작성을 배정한다. 기록된 절차는 "승인 질문 전 버전·체크섬·URL·명령·산출·비용 등이 있는 구체적 제안이 먼저 필요하다"(`docs/acceptance/windows-keyless-cp54.md:59`)이다. 서명·설치 파일의 구체 제안서와 비용 조사는 아직 없다(gu9:36, 293).

**기록의 권고:** D-10 PM 권고(초안) "그대로 미룬다: 설치 파일, 코드 서명, SmartScreen, 외부 게시, 자동 업데이트, 충돌 보고"(gu9:331).

**결정 뒤 크기와 검증:** 크다 [추정]. GU-9처럼 제안서 → 독립 검토 → 항목별 승인 → 실행(CP-61~CP-64에 걸쳤다)이 필요하다. 사람은 메타데이터 웹 조회 승인, 인증서 구입·보관, 다른 계정·PC에서 서명 없는 실행의 OS 표시 관찰(gu9:273)을 한다.

## 10. E-5·E-6 — 보류 중인 GUI 기능

- **이름 주의:** pm-status의 "E-5·E-6 보류"는 고도화 검토 후보(E-5 GUI 프로필 내용 편집, E-6 텍스트 편집 들여쓰기 키, `docs/pm-status.md:529`)다. 독립 GUI 설계 13.2의 외부 사실 E-5(낭독·고대비 등, `docs/design/standalone-gui.md:1074`)와 E-6(설치 크기·서명·설치 파일, :1075)은 다른 것이고 각각 7번과 9번 항목에서 다룬다.
- **요약:** E-5는 GUI 설정 화면에서 프로필 내용(한도·허용 명령 등)을 고치는 기능이다(지금은 보기와 고르기만). E-6은 파일 보기 입력란의 들여쓰기 키다(지금 Tab은 초점 이동, "들여쓰기 키는 UX 확정 뒤 정한다", standalone-gui.md:564).
- **정할 것:** 보류를 유지할지, 범위를 정해 재개할지.
- **왜 사용자 결정인가:** 사용자가 보류했다("E-5(GUI 프로필 편집)·E-6(들여쓰기 키)은 사용자 결정으로 보류", `docs/pm-status.md:524`, CP-57).
- **근거:** 고도화 검토(Git 밖, `.worktrees/claude-store/.codaryn/session-comms/enhancement-review-check-01/report.md`), `docs/design/standalone-gui.md:564, 1138`.

**선택지:** 가. 보류 유지. 나. 재개한다(E-5는 "앱 계층의 넓히기 판정이 프로필 안의 한도·명령도 잡는지 먼저 확인한다", standalone-gui.md:1138. E-6은 UX 선택이 먼저다).

**기록의 권고:** 검토 분류는 둘 다 "U"다(`docs/pm-status.md:529`). 검토 보고에서 U는 결정 전에 구현하지 않는 후보이고, 둘 다 낮은 우선순위로 두었다. 재개를 권하는 PM 권고는 없다.

**결정 뒤 크기와 검증(검토 보고의 어림):** E-5는 5~8파일 600~1200줄이고 독립 보안 검토가 필요하다. E-6은 2~4파일 100~300줄이고 실제 키보드·한글 입력기·낭독기 수동 확인이 필요하다.

## 11. IR-11~15 — 원 검토 원문 없음(보류)

- **요약:** 외부 검토의 IR-11~15는 원문이 저장소에 없어 보류 중이다(`docs/pm-status.md:114` "IR-11~15는 원 검토 원문이 저장소에 없어 보류한다."). 기록에 남은 것은 처리 방침 한 줄이다(`docs/design/first-run-contract-review.md:72`): "접두·자리표시자·작업 종류와 표시명·명시 대상의 이유는 안내 개선 대상으로 둔다. 기존 옵션 별칭은 자동으로 추가하지 않고 실제 혼동과 호환성 영향이 확인될 때 검토한다." 번호마다 어느 주제인지 적은 기록은 없다.
- **정할 것:** 다섯 항목을 어떻게 다룰지.
- **왜 사용자 결정인가:** 원문은 사용자가 준 외부 검토다("근거는 사용자가 제공한 익명 요청과 기준 main의 코드·문서다.", `first-run-contract-review.md:7`). 안내 문구나 옵션 별칭을 바꾸면 고정 출력이나 CLI 계약이 바뀐다("고정 출력이 바뀌는 일은 사용자에게 묻는다.", `docs/pm-handoff.md:119`).
- **근거:** 원문은 `docs/`, 관리용 `.codaryn/`, Git 이력 어디에서도 찾지 못했다.

**선택지**

- 가. 사용자가 원문을 주고, 그것으로 다시 본다.
- 나. 같은 형식의 새 검토를 배정한다. 비슷한 선례로, 외부 검토의 끝부분만 받았을 때 사용자가 "받은 끝부분만으로 판단하지 않고 **Codex가 같은 형식으로 새로 검토**"하게 했다(`docs/pm-status.md:435`, CP-66).
- 다. 보류 유지.

**기록의 권고:** 권고 없음.

**결정 뒤 크기와 검증:** 가·나 모두 정적 검토 한 단위로 시작한다 [추정]. 그 결과 문구나 별칭을 바꾸게 되면 고정 출력 변경이라 다시 사용자 결정을 받고, 작성자가 아닌 세션이 검토한다.

## 12. IR4-1 구현 — PM 결정 IR4-D2

- **요약:** Windows 잠금은 자기 시작 시각을 Node `timeOrigin`으로 기록하고(`src/store/lock.ts:226, 552`) 다른 PID는 OS 생성 시각을 조회해 비교하므로, 차이가 5초를 넘으면 살아 있는 잠금을 회수할 수 있다(`docs/pm-status.md:153`, CP-94).
- **PM 결정 IR4-D2(`docs/pm-status.md:142`, CP-95):** 방향은 설계의 선택지 가(자기 프로세스의 OS 생성 시각을 다른 PID와 같은 방법으로 조회해 별도 필드에 기록, 옛 형식 잠금은 PID 생존만으로 판단)이고 구현은 보류한다. 까닭: "실제 거짓 회수가 관측되지 않았고(11-12 측정 차이 −14.6ms), 잠금 형식과 관측 값이 바뀌며, Codex 사용량이 낮기 때문이다." 셋째 까닭에 관해서는, 그 뒤 사용자 지시 D07이 "한도 여유 충분하니 작업자 다 돌려"라고 했다(`docs/pm-status.md:51`, CP-106). 이 변화가 IR4-D2에 주는 영향을 PM이 다시 판단한 기록은 없다.
- **정할 것:** 보류를 풀고 구현할지(잠금 기록 형식과 관측 값 변경을 받아들일지), 실제 Windows 측정을 승인할지. 기록은 이 항목을 "보류"로 분류했고(`docs/pm-status.md:54`), 사용자 승인을 명시한 것은 실기 측정이다(설계 보고는 실기 측정을 별도 사용자 승인 뒤에만 한다고 적었다).
- **근거:** 설계 보고 `39d4cc0a…54bca1`와 그 질문(Git 밖, `.worktrees/claude-adapter/.codaryn/session-comms/ir4-1-start-time-design-codex3-01/`), 검토(Git 밖, `.worktrees/claude-store/.codaryn/session-comms/ir4-lock-time-review-codex4-01/report.md`).
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/cli-contract.md:1135–1136`(잠금 판정 순서). Windows의 시작 시각 원천(PowerShell 조회, `src/store/lock.ts:228–233`)과, 조회에 실패하면 아직 쥔 것으로 보는 처리(`:461`)를 적지 않는다. 나·다에서는 Windows의 새 필드와 옛 형식 잠금의 PID 판정(아래 "바뀌는 기록 형식과 공개 동작")에 따라 `docs/usage.md:1444`(잠금 판정), `:1504`(잠금 파일의 시작 시각 필드), `:1511`(시작 시각이 있는 잠금을 회수하는 행)도 바뀐다[설계 요약으로 추론].

**바뀌는 기록 형식과 공개 동작(방향 가, 설계 보고의 요약)**

- 새 선택 필드(설계 보고의 가칭 `windowsProcessCreatedAt`)를 잠금 기록에 더하고, 새 Windows writer는 기존 `processStartedAt` 대신 이것만 쓴다.
- 옛 형식 잠금은 PID 생존만으로 판단하므로, 재사용된 살아 있는 PID의 옛 잠금이 더 오래 남을 수 있다(의도된 호환 비용).
- 새 판과 옛 판이 섞이면 새 writer와 옛 reader는 보존 쪽으로 저하되고, 옛 판끼리는 문제가 그대로라 참여 프로세스를 모두 올려야 한다.
- 새 JSON 키나 종료 코드는 없지만, 옛 시각 불일치가 회수에서 보존으로 바뀌면 doctor가 `ok`/0에서 `warn`/3으로, 잠금 취득이 회수에서 `workspace_locked`/6으로 바뀔 수 있다.

**선택지**

- 가. 보류 유지.
- 나. 방향 가로 구현한다(고정 응답 시험까지, 실기 측정 없이).
- 다. 구현과 실제 Windows 측정을 모두 승인한다.

**기록의 권고:** 설계 보고는 가를 권고했다. PM은 방향 가로 정하고 구현을 보류했다(`docs/pm-status.md:142`). 보류를 풀지에 대한 권고는 없다.

**결정 뒤 크기와 검증:** 설계 보고의 순서는 PM 승인 → 고정 응답 시험 → `src/store/lock.ts` 구현 → 다른 세션의 보안 검토 → 문서이며 3~5단위 [추정]이다. 시험은 5초 허용 오차의 경계, 새·옛 형식이 섞인 네 조합, 조회 실패와 지연을 다룬다. 실제 측정은 사용자 승인 뒤에만 한다.

## 13. 회수 뒤 기본 관리자(규칙의 뜻)

- **요약:** 작업 규칙에는 "기본 관리자는 Codex", "회수 뒤에도 Codex 관리 권한"이 남아 있다. 그런데 D06(2026-12-22) 뒤 Codex 세션은 없다(관리용 main `docs/pm-control.json`의 `implementation_workers` "claude (D06 2026-12-22): …").
- **지금 문장(main `c5a46ae6`):**
  - `AGENTS.md:9` "Codex는 회수 권한을 유지한다."
  - `AGENTS.md:11` "사용자가 제품 방향과 범위를 정한다. 기본 개발 관리자는 Codex이며, 위임이 active인 동안은 그 위임의 PM이 개발 관리자로서 기술 판단, 작업 배분, 검증, 통합을 책임진다."
  - `docs/development-workflow.md:16` "[관리] 기본 관리자는 Codex다."
  - `docs/development-workflow.md:17` "`revoked`는 이 Claude 위임의 종료를 뜻하며 Codex 관리 권한을 중단시키지 않는다."
  - `docs/pm-handoff.md:36` "사용자가 PM 회수를 요청하면 Codex가 기준 파일을 revoked로 변경하고 Claude PM과 진행 중 작업을 중단시킨 뒤 체크포인트를 인수한다."
  - 관련 [미정]: `docs/development-workflow.md:264`(PM 기록을 Codex 문서 체계로 옮기는 방법), `docs/personas.md:160`(임시 PM 페르소나를 Codex 관리자 페르소나에 합칠지).
- **회수 때 지금 규칙:** `pm-control.json`의 `on_revoke` "Stop new assignments and mutations, preserve worktrees, report checkpoint."와 `CLAUDE.md:5`("위임이 revoked이거나 … 새 변경과 지시를 멈추고 보고한다")는 멈춤·보존·보고만 정하고 다음 관리자가 누구인지는 정하지 않는다.
- **정할 것:** 위 문장을 그대로 둘지 바꿀지.
- **왜 사용자 결정인가:** 권한 규칙의 뜻이 바뀐다(PM 답, 작업 지시 `user-decision-packet-codex1-01`, CP-108).
- **근거:** 위 문장들과 `pm-control.json`의 `on_revoke`·`implementation_workers`. 관련 지적으로, 독립 검토(Git 밖, `.worktrees/claude-adapter/.codaryn/session-comms/d06-docs-drift-review-codex3-01/report.md`)는 위 Codex 규칙이 아니라 관리자를 "(현재 active 위임의 PM)"으로 적은 표현(지금 `AGENTS.md:45, 55, 69`, `docs/personas.md:134`)을 가리켜, 위임이 회수되면 그 표현이 가리키는 주체가 비어 읽힌다고 했고 이 결정과 함께 정리할 일로 적었다.
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/README.md:3`("Codex가 최종 기술 판단과 개발 관리를 맡는다(위임 기간에는 임시 PM)"), `:72`("관리자(기본은 Codex, 위임이 active인 동안은 그 위임의 PM)").

**선택지**

- 가. 유지.
  - 무엇이 되는가: 위 문장을 그대로 둔다. 회수 때는 `on_revoke`대로 새 배정과 변경을 멈추고 작업 공간을 보존하고 보고한다. 규칙상 권한은 Codex에 남지만 D06 뒤 지금 Codex 세션은 없다.
  - 장점: 문서를 바꾸지 않고, 지금까지의 권한 규칙과 기록이 그대로 이어진다.
  - 단점: 회수 뒤 관리 권한을 실제로 누가 받는지는 문서만으로 정해지지 않는다.
  - 크기: 없음.
- 나. 바꾼다.
  - 무엇이 되는가: 회수 뒤 권한이 Codex로 돌아간다는 문장 대신, 회수되면 멈추고 보고하며 다음 관리자는 사용자가 정한다고 적는다(작성자 질문의 예시, Git 밖 `.worktrees/claude-general/.codaryn/session-comms/d06-docs-drift-codex1-01/question.md`). 멈춤·보존·보고는 이미 `on_revoke`에 있으므로 새로 생기는 것은 다음 관리자를 사용자가 정한다는 부분이다.
  - 장점: 회수 뒤 관리 권한을 누가 정하는지 문서에 적힌다.
  - 단점: 권한 규칙의 뜻이 바뀌어, 위 문장들과 [미정] 두 항목, `docs/pm-handoff.md`의 회수 절차를 함께 고쳐야 한다.
  - 크기: `AGENTS.md`, `docs/development-workflow.md`, `docs/personas.md`, `docs/pm-handoff.md`의 10~15줄을 고치는 문서 한 단위 [추정].

**기록의 권고:** 권고 없음(PM은 결정 항목으로 넘겼다).

**결정 뒤 검증:** 나를 고르면 링크 검사와 작성자가 아닌 세션의 검토를 한다. 이 문서들을 글자 그대로 고정한 시험은 없다.

## 14. `.codaryn/` 운영 기록 백업

- **요약:** "`.codaryn/`(PM 감시기·전송 도구, 지시서, 작업자 보고·수신, 검토 패킷)은 Git 추적 밖이라 원격에 백업되지 않는다. 재부팅·PC 상실 때 운영 근거가 사라질 수 있다. 올릴지와 올릴 곳은 공개 범위가 걸린 결정이라 지휘관·사용자 확인 전에는 바꾸지 않는다."(`docs/pm-status.md:47`, CP-107)
- **정할 것:** 올릴지, 어디로, 무엇을.
- **왜 사용자 결정인가:** 공개 범위가 걸린다(위 인용).
- **사실:** `.gitignore:11` `.codaryn/`로 제외된다. 관리용 main의 `.codaryn/`에는 감시기·전송 도구와 지시서(`pm-tools`), 통신 기록(`pm-comms`), 수동 점검 패킷(`manual-packet-v2`), 꾸러미 입력(`gu9-inputs`)이 있다. 작업자 worktree의 `.codaryn/`에는 보고서와 후보·기준 사본이 있다. 이 기록에는 시험용 가짜 가릴 값 같은 자료도 있다(`docs/pm-status.md:514`). 원격은 `gangdonggilstudy/Codaryn`(origin)과 private 보관 저장소 `gangdonggilstudy/Codaryn-archive`가 기록에 있다(`docs/pm-status.md:518`). 올릴 곳의 후보는 기록에 없다.

**선택지**

- 가. 지금처럼 Git 밖에 둔다. 위험은 그대로다.
- 나. 올린다. 올릴 곳과 대상(사본·의존성 폴더·큰 바이너리 제외 여부)을 함께 정한다.

**기록의 권고:** 권고 없음.

**결정 뒤 크기와 검증:** 나는 대상 추리기, 범위 비밀 검사(D08의 `check-secrets --range` 절차, `docs/pm-status.md:46`), 공개 범위 확인, 올린 목록과 해시 대조가 필요하다 [추정].

## 15. 검증 전에 끝난 실행의 "Checks: none configured"

- **요약:** task에 검증이 있어도, 검증 전에 끝난 실행(예: 모델 턴 한도의 `budget-exhausted`, 모델 요청 실패의 `failed`)의 사람용 끝 요약은 "Checks: none configured"(한국어 "검증: 지정한 검증 없음")라고 한다. 렌더러는 결과에 검증 결과가 없으면 이 줄을 쓰고(`src/cli/human/output-summary.ts:126, 133–138`), 요약 문맥 `RunSummaryContext`(`src/contracts/human.ts:672`)에는 task의 검증 수가 없어 "검증이 없음"과 "검증 전에 끝남"을 가르지 못한다. JSON 결과와 종료 코드는 맞다.
- **정할 것:** 이 줄을 그대로 둘지, 검증 전에 끝난 실행에서 뺄지, 검증 수를 넘겨 다른 문구를 쓸지.
- **왜 사용자 결정인가:** 고정된 사람용 출력이 바뀐다. PM 판단(CP-110): 같은 줄의 선례 T-2는 기존 TODO 시험이 이미 그 동작을 고정해 두어(앞선 결정) PM이 정했다. 15번은 그런 기록이 없고 고정 사람 출력을 더 넓게 바꾸므로 1번(IR21) 선례대로 사용자 결정이다.
- **근거:** 문구 `src/i18n/en.ts:66` "Checks: none configured", `src/i18n/ko.ts:65` "검증: 지정한 검증 없음". 독립 검토(Git 밖, `.worktrees/claude-adapter/.codaryn/session-comms/followups-tests-review-codex3-01/report.md`)가 실제 CLI로 재현했다: 검증 하나와 모델 턴 한도 2를 둔 task가 `budget-exhausted/max_model_turns`·종료 4·검증 결과 0으로 끝나며 이 줄을 냈다. 선례로 취소된 실행은 T-2(U-295)로 이 줄을 뺐다(계약 변경 없음, JSON 그대로, `docs/pm-status.md:45`, CP-109). 첫 턴 전에 끝난 실행의 같은 줄은 U-295 때부터 기록에 있었다(`docs/pm-status.md:852`).
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/usage.md:2461`(`failed/plan_stale` 예)·`:2490`(`failed/model_error` 예)의 `Checks: none configured` 줄.

**선택지**

- 가. 유지. 검증 결과가 없으면 지금처럼 이 줄을 쓴다(취소된 실행과 계획 실행은 빼는 지금 규칙 그대로). 남는 문제: 검증을 둔 task가 검증 전에 끝나면 계속 "지정한 검증 없음"이라고 한다(JSON과 종료 코드는 맞다).
- 나. 검증 전에 끝난 실행에서도 이 줄을 뺀다(T-2와 같은 꼴, 계약·JSON 그대로). 렌더러는 검증 수를 모르므로, 검증 결과가 없을 때 결과의 상태·사유로 가른다(검증 결과가 있으면 지금처럼 통과 수 줄을 쓴다).
  - 검증 결과 없이 검증 전에 끝날 수 있는 길: `budget-exhausted`(한도), `failed/model_error`(모델 요청 실패와 검증 차례 안의 가림 실패, `src/engine/run-verify.ts:97–98`), `failed/plan_stale`(`src/contracts/engine.ts:77–79`), 검증 직전 확인 등의 `needs-input/protected_changed`·`failed/state_changed`(`run-verify.ts:68–71`, `src/engine/pure.ts:47, 49`), `needs-input/unknown_tool_outcome`(`pure.ts:46`).
  - 어느 상태·사유에서 뺄지도 이 선택지에서 정한다. 검증이 없어 끝난 `needs-input/no_verifier`와, 검증 없는 `human_review` task의 `needs-input/awaiting_review`(`run-verify.ts:63`, `pure.ts:54`)는 줄을 남긴다.
  - 남는 문제: 검증이 정말 없는 task가 뺀 상태·사유로 끝날 때도 "검증 없음"을 말하는 줄이 사라진다.
- 다. task의 검증 수를 요약 문맥에 넘겨(`RunSummaryContext` 계약 변경) 검증이 있었는데 돌지 않았으면 새 문구를 쓴다. 비용: 계약 변경과 카탈로그 새 id·두 언어 문안이 필요하고, 문안 후보는 기록에 없다.

**기록의 권고:** 권고 없음. 검토 보고는 고정 사람 출력 변경이라 취소 실행 때처럼 결정이 먼저라고만 적었다. 선례: 취소된 실행은 PM이 방식 A(취소 실행 요약에서 검증 줄 생략, 계약 변경 없음)로 정했다(`docs/pm-status.md:58`, CP-108). 그 범위는 취소 실행뿐이고 다른 실행은 줄을 남겼다(`tests/unit/cli/human/u295-cancelled-checks-line.test.ts:7` "Every other run keeps its line.").

**결정 뒤 크기와 검증:** 나는 렌더러 조건과 U-295 시험(`tests/unit/cli/human/u295-cancelled-checks-line.test.ts`)의 사례를 더하는 2~3파일 10~40줄 [추정]이다. 지금 고정 시험 가운데 기대값이 바뀌는 것은 없다. 이 줄을 고정한 사례는 `needs-input/no_verifier`(`tests/integration/n20-c6a-run-pins.test.ts:85, 105`, `tests/unit/cli/human/g-output.test.ts:131`, u295 시험 :68·:80–81), `done`(`tests/unit/cli/human/output.test.ts:212`), 잘못된 결과(`tests/unit/cli/output-family.test.ts:112`)뿐이다. 다만 사용 안내 예시 `docs/usage.md:2461`(`failed/plan_stale`)·`:2490`(`failed/model_error`)은 바뀐다. 다는 계약·실행 쪽 연결·렌더러·두 언어 카탈로그·문구 인자 계약·시험까지 6~9파일 50~120줄 [추정]이다. 검증은 타입 검사, 관련 unit, integration n20, 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 16. doctor 문구의 "display language"

- **요약:** doctor가 메시지 언어를 OS에서 골랐을 때의 사람용 글과 언어 출처 글이 "display language"(표시 언어)라고 한다. 실제 판단은 CLI가 Node `Intl` 기본 로캘, GUI가 Electron `app.getLocale()`이고, Windows에서 `Intl` 로캘은 표시 언어가 아니라 지역 형식을 따를 수 있다(`docs/usage.md:1443`, `docs/decision-register.md` 14.1 "언어"). 일부 문서·주석은 실제 판단으로 고쳤다(`docs/usage.md:767`, `src/contracts/human.ts:64–68`, `src/cli/main.ts:135–136`). 같은 말이 남은 주석은 아래 "지금 문장" 표 뒤에 적었다.
- **정할 것:** 아래 두 문구 id의 글을 바꿀지.
- **왜 사용자 결정인가:** 고정 사람 출력(doctor 출력)이 바뀐다. PM 판단(CP-110): 15번처럼 앞서 그 동작을 고정한 기록이 없고 고정 사람 출력을 더 넓게 바꾸므로 1번(IR21) 선례대로 사용자 결정이다.
- **근거:** doctor는 `doctor.language.from_${source}`를 고른다(`src/app/doctor.ts:561`). JSON `message`는 "messages use … (from os)"라 "display language"가 없다(:560).
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/cli-contract.md:1114`(언어 출처 문구를 `language.source.<출처>`로 적음. id만 적어 그대로). 문제 해결 표의 언어 행 `docs/usage.md:1498`은 이 결정과 상관없이 그대로이고, 그 줄의 어긋남(설정 `language`를 `run`만 읽음)은 아래 "이 문서에 없는 것"의 N1에 적었다.

**지금 문장**

| 문구 id | 영어 (`src/i18n/en.ts`) | 한국어 (`src/i18n/ko.ts`) |
| --- | --- | --- |
| `doctor.language.from_os` | :541 "message language {language} (from the operating system's display language)" | :540 "메시지 언어 {language}(OS 표시 언어)" |
| `language.source.os` | :768 "the operating system's display language" | :767 "OS 표시 언어" |

`language.source.os`를 직접 그리는 곳은 없다(`src`·`gui/src`, 문자열 틀로 만든 id까지 찾았다). id 목록·타입(`src/contracts/human.ts:508, 572`), 주석(`human.ts:97, 475`, `src/contracts/human-messages.ts:565`), 계약 문서(`docs/cli-contract.md:1114`), id 존재 시험(`tests/unit/contracts/n20-contract.test.ts:35`)에만 나온다. `human.ts:97`의 주석은 doctor가 이 id를 쓴다고 적지만 doctor는 `doctor.language.from_${source}`를 쓴다(`src/app/doctor.ts:561`). "display language"가 남은 주석은 `src/contracts/config.ts:52`, `src/i18n/language.ts:5`, `gui/src/engine-host/main.ts:196`, `gui/src/engine-host/settings.ts:176`, `tests/support/cli.ts:84`이고, 출력이 아니다.

**바뀔 문장:** 제안 문구 없음. 사용 안내는 같은 자리를 "OS 로캘(Node `Intl` 기본 로캘, …)"로 적는다(`docs/usage.md:767`).

**선택지**

- 가. 유지. 남는 문제: OS 자리의 실제 판단은 로캘이라, 로캘과 표시 언어가 다른 Windows에서는 글이 실제 판단과 다르다(`docs/usage.md:1443`).
- 나. 두 문구 id의 영·한 글을 실제 판단에 맞게 바꾼다. JSON·종료 코드는 그대로다. 비용: 두 언어 문안을 새로 만들어야 하고(기록에 없음), 바뀐 글을 고정하는 시험이 는다.

**기록의 권고:** 권고 없음.

**결정 뒤 크기와 검증:** 나는 영·한 각 두 줄과 새 고정 시험 하나로 2~3파일 10~20줄 [추정]이다. 글자 그대로 고정한 시험은 없다(git grep: `gui/tests/unit/u78-window-language.test.ts:54`는 시험 이름, `tests/support/cli.ts:84`는 주석이다). 사용 안내의 doctor 예(`docs/usage.md:654`)는 출처가 CODARYN_LANG이라 바뀌지 않는다. 검증은 카탈로그 형식 unit과 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 17. 간편 형식 hint의 "plan과 review도 한도를 읽는다"

- **요약:** 간편 형식(`--workspace`)이 설정 파일에 필수 한도가 없어 실패하면 hint 줄 `error.hint.quick_form_needs_task`가 붙는다(`src/app/plan-view.ts:183–186`, 사람용 줄 `src/cli/human/output-errors.ts:126–127`). 그 글은 "plan, apply, review의 간편 형식은 한도를 포함한 실행 설정을 설정 파일에서 읽는다"고 하지만, U-17 뒤로 plan·review는 빠진 한도를 읽기 전용 한도로 바꿔 실패하지 않는다(`src/app/input/task.ts:348`). 그래서 이 hint는 실제로 `apply --workspace`에서만 나오고, 나올 때마다 plan·review에 대해 틀린 말을 한다. JSON `message`에도 같은 뜻의 문장이 더해진다(`plan-view.ts:184`). 설정 파일이 아예 없을 때는 먼저 붙은 hint `config_missing`(`src/app/prepare.ts:608`)을 이 hint가 덮어쓴다. 그러면 "There is no config file yet …" hint 줄(`src/i18n/en.ts:32`)이 사라지고, 필드 줄을 "값이 없음"으로 바꾸는 U-190 보정(`src/cli/error-text.ts:17–20`)도 빠져 그 줄이 "has an invalid value"라고 한다[코드로 판단, 이 경우를 고정한 시험 없음]. 고치는 법 줄의 "codaryn init" 안내(`en.ts:561`)는 남는다.
- **정할 것:** 이 hint의 글(과 JSON `message`)을 지금 동작에 맞게 바꿀지, 설정 파일이 없을 때 `config_missing` 안내를 지킬지.
- **왜 사용자 결정인가:** 고정 사람 출력(hint 줄)이 바뀐다. 사용 안내는 이미 지금 출력을 그대로 인용하고 어긋남도 적었으므로(`docs/usage.md:1608`) 문서만 고쳐서는 풀리지 않는다. 같은 종류의 1번(IR21)도 사용자 결정 대기다.
- **근거:** 문구 `src/i18n/en.ts:17–18`, `src/i18n/ko.ts:16–17`. 계약 hint 표 `docs/cli-contract.md:307`도 같은 말을 한다. 문서 정확성 점검(보고 `41b5f978…`, Git 밖, `.worktrees/claude-general/.codaryn/session-comms/docs-accuracy-audit-codex1-01/report.md`)이 N3으로 찾았다.
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/usage.md:1604`(영어 hint 예)·`:1608`(어긋남 설명)·`:1609`(한국어), `docs/cli-contract.md:307`(hint 표).

**지금 문장**

| 문구 id | 영어 (`src/i18n/en.ts:18`) | 한국어 (`src/i18n/ko.ts:17`) |
| --- | --- | --- |
| `error.hint.quick_form_needs_task` | "The quick form (--workspace) of plan, apply and review reads the run settings, limits included, from the config file. Give the plan run's task with --task instead: it brings its own settings and secrets." | "plan, apply, review의 간편 형식(--workspace)은 한도를 포함한 실행 설정을 설정 파일에서 읽습니다. 대신 계획 실행의 task를 --task로 주세요. …" |

**선택지**

- 가. 유지. 남는 문제: 이 hint가 나올 때마다 plan·review도 한도를 읽는다고 말하고, 설정 파일이 없을 때는 `config_missing` hint 줄과 필드 줄 보정이 가려진다.
- 나. hint 글만 지금 동작(apply만)에 맞게 바꾼다(같은 id). 비용: 영·한 각 한 줄과 위 문서 줄, 같은 뜻을 적은 코드 주석(`src/app/plan-view.ts:176–178`, `src/contracts/engine-errors.ts:246–248`). JSON `message`의 같은 뜻 문장(`plan-view.ts:184`)은 코드를 함께 고치지 않으면 남는다.
- 다. 나에 더해 코드도 고친다: JSON `message`를 맞추고, 설정 파일이 없을 때는 `config_missing` hint를 지킨다. 비용: 그 경우의 JSON `hint` 값이 바뀌고(`quick_form_needs_task` → `config_missing`), `hint`는 값이 하나라 그 경우에는 `--task` 안내가 빠지며, 새 시험이 필요하다.

**기록의 권고:** 권고 없음. 사용 안내가 어긋남을 적었을 뿐이다(`docs/usage.md:1608`).

**결정 뒤 크기와 검증:** 나는 카탈로그 두 줄과 문서·주석으로 4~6파일 10~25줄 [추정]이다. 다는 `src/app/plan-view.ts`와 시험을 더해 6~8파일 30~80줄 [추정]이다. 지금 글을 글자 그대로 고정한 시험은 없다(`tests/unit/i18n/catalog.test.ts:370–374`는 `--workspace`·`--task`만, `tests/unit/cli/g-r12.test.ts:53–60`과 `tests/unit/cli/g-r11.test.ts:207–219`는 "quick form"·"--task"와 hint 값만 본다). 검증은 카탈로그 형식 unit, 관련 unit, 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 18. 계획 없이 끝난 계획 실행의 `model_error` 안내

- **요약:** 계획을 만드는 실행이 계획 없이 끝나면 엔진은 `failed/model_error`(진행 줄의 종류는 `malformed_response`)로 끝낸다(`src/engine/index.ts:185–192`, `src/engine/pure.ts:55`). 정책이 계획 파일 쓰기를 거부해 끝난 경우(예: 계획 파일이 `writablePaths` 밖)도 같다. 그러면 머리 줄은 "the model request failed", 끝 줄 조언은 `advice.model_error` "Check with codaryn doctor and codaryn models, then try again later."(`src/cli/human/output-summary.ts:235`)라 진짜 원인(정책 거부)과 맞지 않는다. 다만 같은 실행의 진행 줄은 `writablePaths` 거부와 허용하는 법을, 끝 요약은 거부 수를 보인다(`docs/usage.md:2488`, `:2492–2493`). 사용 안내와 계약은 이를 알려진 한계로 적었다(`docs/usage.md:2502, 2527`, `docs/cli-contract.md:1403`).
- **정할 것:** 그대로 둘지, 조언 글을 모든 `model_error`에 맞게 바꿀지, "계획 없음"을 따로 알리는 끝을 둘지.
- **왜 사용자 결정인가:** 고정 사람 출력이 바뀌고, 따로 알리려면 JSON 계약(실행 사유 등)까지 바뀔 수 있다. 문서는 이미 코드와 맞고 한계로 적었으므로 문서만으로는 풀리지 않는다.
- **근거:** 조언 `src/i18n/en.ts:642`·`src/i18n/ko.ts:641`, 머리 줄 `reason.model_error`(`en.ts:621`·`ko.ts:620`), 진행 줄 `progress.model_error`(`en.ts:158`·`ko.ts:157`). 문서 정확성 점검(위 17번과 같은 보고)이 N4로 찾았다.
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/usage.md:2497`(조언 줄 예)·`:2502`(어긋남 설명)·`:2527`·`:1367`(한계), `docs/cli-contract.md:1403`(아직 없는 것). 조언 글을 바꾸면 `docs/usage.md:802`(같은 조언을 인용)와 `docs/design/ux-design.md:253`(조언 표)도 바뀐다.

**지금 문장**

| 문구 id | 영어 (`src/i18n/en.ts:642`) | 한국어 (`src/i18n/ko.ts:641`) |
| --- | --- | --- |
| `advice.model_error` | "Check with codaryn doctor and codaryn models, then try again later." | "codaryn doctor와 codaryn models로 확인하고 잠시 뒤 다시 실행하세요." |

**선택지**

- 가. 유지(알려진 한계로 둔다). 남는 문제: 정책이 계획을 거부해 끝난 실행에도 "doctor와 models로 확인하고 잠시 뒤 다시"라고 하고, 머리 줄·진행 줄도 모델 요청 실패라고 한다(`writablePaths` 거부 줄은 진짜 원인을 보인다).
- 나. `advice.model_error` 글을 모든 `model_error`에 맞게 바꾼다(같은 id). 비용: 실제 API 실패에도 나오는 글이라 그 경우의 안내가 덜 구체적일 수 있다. 머리 줄·진행 줄은 그대로 맞지 않는다.
- 다. "계획 없음"을 따로 알린다. 비용: 새 실행 사유나 모델 오류 종류를 두면 JSON 계약·GUI·엔진 시험이 바뀌고, 렌더러에서만 가르려면 요약 문맥의 새 칸과 두 언어 새 문구 id가 필요하다.

**기록의 권고:** 권고 없음. 한계로 적었을 뿐이다(`docs/usage.md:2527`).

**결정 뒤 크기와 검증:** 나는 카탈로그 두 줄과 문서 예닐곱 줄, 5~6파일 10~25줄 [추정]이다. 다는 계약·엔진·렌더러·카탈로그·GUI·시험까지 8~15파일 80~200줄 [추정]이다. 지금 `advice.model_error` 글이나 이 끝 요약을 고정한 시험은 없다. 계획 없이 끝난 실행의 `failed`/`model_error`는 `tests/unit/engine/u180-propose-changes-engine.test.ts:107`, `tests/unit/engine/g-workflow-engine.test.ts:374–378`, `tests/unit/engine/u170-plan-run-mode.test.ts:82`, `tests/unit/engine/u59-plan-summary.test.ts:75`(u59는 사유만), `tests/unit/engine/g-real-combination.test.ts:290`이 고정한다(다에서 바뀔 수 있음). 진행 줄 `progress.model_error`의 글은 `tests/integration/n20-c6a-run-pins.test.ts:238, 245`(영·한 진행 줄)와 `tests/unit/i18n/catalog.test.ts:168`(한국어)이 고정하므로, 다에서 이 id의 글을 바꾸면 이 시험들도 바뀐다. 검증은 관련 unit, 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 19. 작업 종류 해석 오류의 `invalid_task` 고치는 법

- **요약:** task 파일을 준 실행에서 작업 종류 해석이 실패하면, 문제 필드가 `profiles`·`workflows` 아래가 아닌 한 `invalid_task`가 되고(`src/app/prepare.ts:643–649`), 고치는 법 줄은 `error.invalid_task.fix`다(`src/cli/human/output-errors.ts:120`). 아래 두 원인도 `invalid_task`다. 그런데 원인이 설정 파일에만 정의된 작업 종류를 `--config` 없이 쓴 경우(필드 줄 없음, `docs/usage.md:2260–2263`)나 `analyze-private`의 빈 `policy.unreadablePaths`(설정 파일·프로필에서도 고칠 수 있음, `src/app/prepare.ts:626–627`, `docs/usage.md:2685–2688`)일 때도 "파일이 있는지·작업 공간 밖인지 확인하라"고 한다. 머리 줄도 "the task file cannot be read or has an invalid value"(`src/i18n/en.ts:558`)다. 원인은 뒤따르는 hint 줄(`error.hint.task_type_not_found` `en.ts:31`, `error.hint.unreadable_paths_required` `en.ts:37–38`)이 바로 말한다.
- **정할 것:** 그대로 둘지, 고치는 법 글을 원인과 상관없이 맞게 바꿀지, 이 두 원인에서는 hint가 고치는 법 줄을 대신하게 할지.
- **왜 사용자 결정인가:** 고정 사람 출력이 바뀐다. 18.10 예(`docs/usage.md:2260–2263`)는 integration n10이 실제 CLI 출력과 줄마다 대조하므로(`tests/integration/n10-example-walkthroughs.test.ts:36, 358–363`) 출력과 문서를 함께 바꿔야 하고, 문서만 고칠 수는 없다. 1번(IR21, `invalid_config`의 고치는 법)과 같은 종류다.
- **근거:** 문구 `src/i18n/en.ts:559`, `src/i18n/ko.ts:558`. 형식 고정 `tests/unit/i18n/catalog.test.ts:481–495`(U-19, 영·한 글의 짜임을 정규식으로 본다). 문서 정확성 점검(위 17번과 같은 보고)이 N5로 찾았다.
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `98ec25a9`): `docs/usage.md:2261`(18.10, n10 고정), `:2686`(18.12). 다에서는 `:2263`·`:2688`(hint 줄)도.

**지금 문장**

| 문구 id | 영어 (`src/i18n/en.ts:559`) | 한국어 (`src/i18n/ko.ts:558`) |
| --- | --- | --- |
| `error.invalid_task.fix` | "Check that the file given with --task exists and is outside the workspace. If a field is named, fix that field. codaryn doctor --task <file> checks it." | "--task에 준 파일이 있는지, 작업 공간 밖에 있는지 확인하세요. 필드를 알려 주었으면 그 필드를 고치세요. …" |

**선택지**

- 가. 유지. 남는 문제: 18.10 경우는 고치는 법 줄이 원인과 맞지 않고, 18.12 경우는 필드 줄은 맞게 나오지만(`docs/usage.md:2685`) 고칠 곳이 설정 파일·프로필일 수도 있다(뒤의 hint 줄이 원인을 바로 말한다).
- 나. 고치는 법 글을 원인과 상관없이 맞게 바꾼다(같은 id). 비용: 모든 `invalid_task`의 글이 바뀌고, U-19 형식 시험(`catalog.test.ts:488–493`, 부분 일치 정규식)을 글에 따라 다시 써야 할 수 있으며, `docs/usage.md:2261`을 같은 변경에서 바꾸지 않으면 n10이 실패한다.
- 다. 두 원인(위 두 hint)일 때는 hint가 고치는 법 줄을 대신하게 한다(`run_not_plan`의 `plan_kind_differs`와 같은 꼴, `src/cli/human/output-errors.ts:113–120`). JSON은 그대로다. 비용: 그 경우 고치는 법 줄이 hint 글로 바뀌고 따로 있던 hint 줄(`docs/usage.md:2263, 2688`)이 없어져, 18.10 예(n10 고정)와 18.12 예를 함께 바꾸고 새 시험이 필요하다.

1번과 함께 고를 수도 있다. 1번의 문구 후보 나-A는 이 글(`invalid_task.fix`)의 짜임을 따른다([문구 후보 1번](pending-user-decisions-wording.md#item-1)).

**기록의 권고:** 권고 없음.

**결정 뒤 크기와 검증:** 나는 카탈로그·형식 시험·문서로 3~4파일 10~30줄 [추정]이다. 다는 렌더러·시험·문서로 3~5파일 20~60줄 [추정]이다. 검증은 카탈로그 형식 unit, 관련 unit, integration n10, 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 20. R-33 L1 — 실행이 끝난 뒤의 기록 변조

- **요약:** 상태 디렉터리의 변경 감지(DR-38)는 실행의 시작과 끝, 명령을 돌린 뒤마다 살피고 실행 끝(`run_end`)에서 멈춘다(`src/engine/run-checks.ts:164`, `src/engine/apply.ts:546`, `docs/privacy.md:239`). 허용한 명령이 남긴 분리된 자식이나 같은 사용자의 다른 프로그램이 실행 뒤에 기록을 고치면 표시가 붙지 않는다. 검토 R-33은 명령이 띄운 자식이 실행 뒤에 `shown-0.json`을 고치게 해, 실행은 `done`/`verified`로 표시 없이 끝나고 비밀을 등록하지 않은 `changes`의 JSON 출력에 비밀 원문이 나오는 것을 재현했다(`docs/reviews/2026-11-12-r33-review-record-tamper-detection.md:88–96`). 지금은 사용 안내와 민감정보 문서에 한계로 적혀 있다(`docs/usage.md:1428`, `docs/privacy.md:353`).
- **정할 것:** 한계로 둘지, 명령이 끝날 때 그 명령의 자손을 끝낼지, 실행 끝에 봉인을 남겨 볼 때마다 대조할지.
- **왜 사용자 결정인가:** 한계 쪽의 결정(변경 기록 바꿔 넣기 DR-37 (b), 분리된 자손 DR-11, 점검 창 DR-38)은 PM 판단이고(결정 행 `docs/work-orders/phase-4-5-design.md:89, 132, 134`. PM이 정했다는 것은 그 표의 머리말 `:74`), R-33 자체는 CP-19에서 "남은 낮음(다음 단위)"으로 넘겨졌을 뿐 동작을 고른 기록이 없다(`docs/pm-status.md:1018`). 고치는 안은 계약 문장(`docs/cli-contract.md:374`)이나 보장 문장(`docs/privacy.md:353`)과 기록 형식을 바꾸므로 1번(IR21)·15·16번 선례를 따르고, 기록 형식이 바뀌는 점은 4번과 같은 종류다. 유지(가)만이라면 PM이 정해 기록할 수 있는 종류다(R-13 L-2를 PM이 유지로 정한 `a0bf411a` 선례).
- **근거:** 실행기 주석 `src/tools/command-runner.ts:27–28`("They can outlive the run and the CLI")·`:35–39`, 상태 계약 주석 `src/contracts/state.ts:5–9`. 원 검토는 DR-38이 약속한 창은 지켜져 "결정 위반은 아니다"라고 했다(`docs/reviews/2026-11-12-r33-review-record-tamper-detection.md:100`). 같은 한계가 결정 등록부 14.1의 변경 보기 행(`docs/decision-register.md:352`)에도 있다. 분류는 Git 밖 보고 `.worktrees/codex-verify/.codaryn/session-comms/cp108-lows-sort-codex2-01/`(evidence/r33-l1.md)에 있다.
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `fd7415fc`): `docs/cli-contract.md:374`(나), `docs/usage.md:994`·`:1428–1429`, `docs/privacy.md:239`·`:353`, `docs/architecture.md:469`·`:500`, `docs/decision-register.md:85`·`:143`·`:352`·`:354`·`:369`. 가에서는 `docs/decision-register.md:369`(14.2 행을 14.1로 옮김)와 CP-19의 "남은 낮음"만.

**선택지**

- 가. 유지(한계). 사용 안내와 민감정보 문서는 이미 맞다. 결정 등록부 14.2의 R-33 행(`:369`)을 14.1 한계 행으로 옮기고 CP-19의 "남은 낮음"을 닫는다. `src/contracts/state.ts:5`의 "a child they leave running"에 실행 뒤의 쓰기는 잡지 못한다는 구절을 더하는 것은 선택이다. 남는 문제: 끝난 실행의 기록을 실행 뒤에 고쳐도 표시가 없다.
- 나. 명령이 끝나면 그 명령의 프로세스 묶음을 끝낸다(Windows Job 개체, POSIX 프로세스 그룹·세션). 비용: 일부러 남긴 배경 서버도 함께 끝나 DR-11과 계약 `:374`가 바뀌고, 스스로 새 세션을 연 POSIX 자손은 여전히 잡지 못한다(`src/tools/command-runner.ts:37–39`). Node에는 Job 개체 API가 없어 네이티브 수단이나 새 의존성이 필요할 수 있고, 그러면 그 의존성의 승인도 따로 필요하다(DR-67 선례) [추정]. 같은 사용자의 다른 프로그램은 여전히 막지 못한다.
- 다. 실행 끝에 봉인을 남기고 `report`·`changes`·`revert`·`runs`가 볼 때마다 대조한다. 비용: 새 기록 파일과 보기마다 새 표시 경우(사람 출력과 JSON `recordsChanged`)가 생긴다. 봉인도 같은 상태 디렉터리에 있으면 같은 사용자의 프로그램이 다시 쓸 수 있어 완전한 대책은 아니다(DR-37 (b)의 전제) [추정].

**기록의 권고:** 검토 R-33은 나를 권하고, 어려우면 한계를 문서에 적으라고 했다(`docs/reviews/2026-11-12-r33-review-record-tamper-detection.md:105–107`, "PM·store/엔진 담당 판단"). 한계 문서화는 이미 됐다(`docs/usage.md:1428`, `docs/privacy.md:353`). PM 권고는 없다. 선례: 같은 한계의 다른 두 부분(변경 기록 바꿔 넣기 DR-37 (b), 분리된 자손 DR-11)은 PM이 한계로 정했다.

**결정 뒤 크기와 검증:** 가는 문서 5~15줄 [추정]이고 검증은 링크 확인이다. 나는 실행기와 플랫폼별 코드로 200줄 이상 [추정]이고, 실행기 시험(`tests/unit/tools/exit-settle.test.ts`, `tests/unit/tools/windows-cmd-real.test.ts`, `tests/integration/g01-windows-cmd.test.ts`)의 기대가 바뀔 수 있으며 Windows·POSIX 실측이 필요하다. 다는 store·엔진·보기 코드로 150~300줄 [추정]이고 store·엔진·보기 unit과 integration(n01 포함), 보장 문장 변경이 따른다. 실제 API는 필요 없다.

## 21. R-12 L-1 — 계획 보기의 익명 토큰

- **요약:** 계획 보기(`plan`)는 `plan.json`을 지금 명령의 가릴 값으로 다시 가려 보여 준다(`docs/usage.md:1810`, `src/contracts/plan.ts:200–204`). 가릴 값이 든 경로는 실행마다 무작위인 토큰으로 보인다(`src/contracts/text.ts:38–39`, `docs/privacy.md:86–88`). 그래서 가릴 값이 둘 이상 등록되어 있으면 어느 값을 이름으로 한 폴더로 가는지 보기만으로 구별할 수 없다. 검토 R-12의 재현에서 비밀 A·B가 모두 등록된 상태에서 이동 대상이 `A/a.jpg`이든 `B/a.jpg`이든 같은 꼴로 보였다(`9e28e301:docs/reviews/2026-11-12-r12-review-masked-plan-chain.md:109–113`). 지금은 사용 안내에 한계로 적혀 있고, 계획 실행의 끝 요약에 나온 다이제스트로 승인하라고 안내한다(`docs/usage.md:1356`).
- **정할 것:** 한계로 둘지, 계획 보기에서 토큰마다 가릴 값의 등록 이름을 보일지.
- **왜 사용자 결정인가:** 이름을 보이면 계획 보기의 사람용 글, `--json` 경로 값(`docs/cli-contract.md:1251`), 토큰 서술이 바뀐다. 등록 이름을 출력에 싣는 것은 가림 범위의 판단이다. 검토가 넘긴 PM 판단 P-1(`9e28e301:docs/reviews/2026-11-12-r12-review-masked-plan-chain.md:161`)은 그 뒤 정한 기록이 없다(R-17 기록 `df8fa75b`도 "PM 판단(P-1)을 기다려"라고 적었다). 앞선 기록 없이 고정 출력과 계약이 바뀌므로 1번(IR21)·15·16번 선례를 따른다. 유지(가)만이라면 PM이 정해 기록할 수 있는 종류다(R-13 L-2를 PM이 유지로 정한 `a0bf411a` 선례).
- **근거:** 가림 게이트는 값만 받는다(`src/contracts/privacy.ts:91–93`). `plan.json`은 비밀의 이름·값·해시를 담지 않는다(`docs/privacy.md:485`, DR-28). 같은 실행 안에서 같은 값은 같은 토큰을 받는다(`docs/privacy.md:88`). 그래서 한 보기 안에서 A와 B는 다른 토큰이 되지만 어느 것이 A인지는 알 수 없다. 조각 비교는 토큰 id를 보지 않는다(`tests/unit/contracts/g-plan-contracts.test.ts:435`, "token ids do not matter"). 분류는 Git 밖 보고 `.worktrees/codex-verify/.codaryn/session-comms/cp108-lows-sort-codex2-01/`(evidence/r12-l1.md)에 있다.
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `fd7415fc`): `docs/usage.md:1356`·`:1810`, `docs/cli-contract.md:1251`, `docs/privacy.md:86–88`(나에서 토큰 형식을 바꿀 때만), `docs/decision-register.md:388–389`.

**선택지**

- 가. 유지(한계). 사용 안내의 한계 줄은 이미 있다. 남는 문제: 모델이 처음부터 다른 비밀 폴더를 고른 계획, 그리고 상태 디렉터리 변조 뒤 보기만 보고 승인하는 경우를 사람이 구별하지 못한다(`9e28e301:docs/reviews/2026-11-12-r12-review-masked-plan-chain.md:116`).
- 나. 계획 보기에서만 토큰 자리를 등록 이름으로 보인다(검토의 예 `[[R12_B]]/a.jpg`). 모델과 기록의 토큰은 그대로 둔다. 비용: 이름을 등록에서 보기까지 넘기는 계약 변경(`PrivacyGatewayOptions`)이 든다. 새 표기가 토큰 정규식, DR-28 조각 비교, `changes` 경로의 기록 토큰 처리(R-12 L-3)와 섞이지 않아야 한다. GUI 계획 화면도 바뀐다 [추정]. 남는 문제: 변수 이름 자체가 정보일 수 있고, 키와 변수 파일 값에 붙일 이름을 정해야 한다.
- 다. 경로와 JSON은 그대로 두고 사람용 글에만 "토큰 → 등록 이름" 범례 줄을 더한다. 비용: 카탈로그 새 id와 두 언어 문안이 필요하고, 문안 후보는 기록에 없다. 남는 문제는 나와 같다.

**기록의 권고:** 검토 R-12는 나(이름 표시)를 먼저 권하고 "사용 안내에 이 한계를 적는다"를 대안으로 두었다(`9e28e301:docs/reviews/2026-11-12-r12-review-masked-plan-chain.md:117`). 대안은 이미 했다(`docs/usage.md:1356`, `106f7f0b`). PM 권고는 없다.

**결정 뒤 크기와 검증:** 가는 기록 한 줄이다. 나는 8~14파일 150~400줄, 다는 4~7파일 60~150줄 [추정]이다. 검증은 타입 검사, 관련 unit, integration(계획 보기), GUI가 바뀌면 GUI test와 smoke, 작성자가 아닌 세션의 가림 보안 검토, 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 22. 단계 5 완료 기준의 "두 어댑터"와 DR-20

- **요약:** 사용자 확정 DR-20은 "VS Code 확장은 만들지 않는다. 독립 GUI 하나만 만들고 플러그인과 같은 편의성을 그 GUI가 갖는다"이다(`docs/decision-register.md:71`). 연결되지 않은 VS Code 확장용 코드와 줄 프로토콜 코드도 지웠다(DR-66, `docs/decision-register.md:600`). 그런데 단계 5의 산출물은 지금도 "GUI 어댑터, VS Code 연동 어댑터"이고 완료 기준은 "두 어댑터가 CLI와 같은 엔진·정책·기록을 쓴다"이다(`docs/roadmap.md:142–143`). 어댑터 계약은 이 기준을 [확정]으로 옮겨 적었고(`docs/design/adapter-contract.md:31–32`), 관리자 설계 M-2는 "엔진은 하나, CLI·GUI·IDE는 어댑터"다(`docs/decisions.md:54`, 상태 칸에 "VS Code 확장(VX-D1)은 DR-20으로 중단"). 로드맵의 완료 기준 대조는 "산출물 VS Code 어댑터: 만들지 않는다(DR-20). 이 기준은 낡았다"고 적었지만(`docs/roadmap.md:147`) 기준 문장 자체는 그대로다.
- **정할 것:** 단계 5의 산출물과 완료 기준을 DR-20에 맞춰 "CLI와 GUI"로 다시 적을지, 그대로 둘지.
- **왜 사용자 결정인가:** 단계의 완료 기준은 기준 문서인 단계별 계획(`docs/README.md:30`, "단계별 범위와 완료 기준")이 정한 범위다. 그 뿌리인 사용자 확정 U-2는 "CLI를 먼저 개발한다. GUI와 VS Code 개발 기능 연동은 후속이다"이다(`docs/decisions.md:19`). 기준을 다시 적으면 단계 5가 무엇으로 끝나는지와 IDE 연동을 후속 목표로 남길지가 함께 정해진다. 어댑터 계약만 고치면 로드맵·M-2의 인용과 달라진다. 문서를 정한 결정에 맞추는 정리(N1)로 PM이 고치지 않는 까닭은, DR-20이 VS Code 확장을 만들지 않는다는 것만 정했고 단계 5의 완료 기준과 U-2의 "VS Code 개발 기능 연동은 후속"을 어떻게 둘지는 정하지 않았기 때문이다.
- **근거:** 설계 문서 점검(Git 밖 `.worktrees/claude-general/.codaryn/session-comms/docs-audit2-codex1-01/evidence/adapter-contract.md`의 "결정 필요")이 찾았다. 코드에는 VS Code 확장(`vscode/`)과 줄 프로토콜(`src/cli/protocol`)이 없고, 어댑터 계약이 적은 프로세스 밖 어댑터의 오류 코드(`adapter_spawn_failed`, `adapter_protocol_error`)도 `src`·`gui/src`에 없다(main `fd7415fc`의 `git grep`).
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `fd7415fc`): `docs/roadmap.md:142–143`(산출물·완료 기준)·`:147`(대조의 VS Code 줄), `docs/design/adapter-contract.md:31–32`. M-2의 "CLI·GUI·IDE" 문구(`docs/decisions.md:54`)와 U-2(`:19`)는 나를 고를 때 함께 둘지 정한다.

**선택지**

- 가. 그대로 둔다. 로드맵 대조(`docs/roadmap.md:147`)가 VS Code 기준이 낡았다고 알린다. 남는 문제: 적힌 완료 기준으로는 단계 5가 끝날 수 없고(VS Code 산출물이 없다), 어댑터 계약의 [확정] 문장이 DR-20과 어긋나 보인다.
- 나. 단계 5의 산출물을 "GUI 어댑터"로, 완료 기준을 "GUI가 CLI와 같은 엔진·정책·기록을 쓴다"로 다시 적고, 어댑터 계약 `:31–32`도 같게 고친다. IDE 연동은 단계 5 밖의 후속(U-2)이라고 한 줄 적는다. 비용: 문서 2~3파일 5~15줄 [추정]. 남는 문제: M-2·U-2 문구를 함께 손볼지는 따로 정한다.

**기록의 권고:** 권고 없음. 로드맵의 완료 기준 대조가 "이 기준은 낡았다"고 적었고(`docs/roadmap.md:147`), 설계 문서 점검은 PM이나 사용자가 정할 일로 넘겼다. 참고 선례: 이미 정한 결정에 맞춰 문서를 좁히는 정리는 PM 범위로 처리했다(N1, CP-112).

**결정 뒤 크기와 검증:** 나는 문서 2~3파일 5~15줄 [추정]이다. 이 문장들을 고정한 시험은 없다(`tests`·`gui/tests`·`scripts`의 `git grep`). 검증은 링크 확인이다. 실제 API는 필요 없다.

## 23. task id에 쓴 가릴 값

- **요약:** task의 `id`(패턴 `^[A-Za-z0-9._-]{1,64}$`, `src/contracts/task.ts:19`)가 등록한 가릴 값이거나 그 값을 담으면, id는 원문 그대로 남는다. 실행 기록의 `run_started.taskId`(`src/engine/run-converse.ts:117`), 실행 결과의 `taskId`(`src/engine/index.ts:222`), 적용 기록 `apply_started`와 `ApplyResult`(`src/engine/apply.ts:359, 576`), `report`의 Markdown 머리(`src/presentation/report-core.ts:135, 260`)와 `--json`이다. GUI의 기록·보고서는 제어 문자와 키(키 모양·지금 설정된 API 키 값)만 거르고 등록 값은 거르지 않는다(`gui/src/engine-host/history.ts:75`, `gui/src/engine-host/report.ts:87`). 실행 목록이 키 모양 id를 가리는 규칙(N-24 (b), `docs/cli-contract.md:1127`)은 등록 값을 다루지 않는다. 민감정보 문서의 "journal, result.json | 가림본 필드만 받는다"(`docs/privacy.md:122`)의 예외인데, main `d62cb053`에서 13절(`docs/privacy.md:329`)에 한계로 적혔다.
- **정할 것:** 한계로 둘지, 준비 단계에서 그런 id를 거부할지, 보이는 곳만 가리고 실행 사이 비교는 다른 값으로 할지.
- **왜 사용자 결정인가:** 기록에서 그 실행의 가림 게이트로 가리면 토큰이 실행마다 달라진다(`src/contracts/text.ts:38–39`). 그러면 계획 실행과 적용 실행의 task id 비교가 늘 "다른 task"가 된다. 적용은 거부되지 않지만 알림 `plan_task_differs`와 적용 질문의 다른 task 줄이 거짓으로 나온다(`src/app/apply-life.ts:315–317`, `src/engine/apply.ts:382–386` "told, not refused"). 실행 목록은 기록의 `taskId`를 패턴으로 검사하므로(`src/store/runs.ts:220`) 토큰이 든 실행을 손상으로 본다. 한 실행 안의 대조(`src/app/report-read.ts:361, 609`, `src/store/apply-revert.ts:564`)는 같은 게이트의 같은 토큰이라 맞는다[추정]. 그래서 가리기만으로는 안 되고, 막는 안은 입력 규칙(새 거부)이나 기록 형식·고정 출력을 바꾼다. 앞선 기록 없이 이것들이 바뀌므로 1번(IR21)·15·16번 선례를 따른다. 검증기 id는 이런 실행 사이 비교가 없어 PM이 가리기로 했다(검증기 id는 main `d62cb053`에서 가린다: `src/engine/run-verify.ts:97`, `src/engine/apply.ts:262`).
- **근거:** 검증기 가림 고침 단위가 재현하고 정리했다(Git 밖 보고 `.worktrees/claude-general/.codaryn/session-comms/verifier-mask-fix-codex1-01/report.md` 3절). 거부 쪽 선례로 키 값의 거부가 있다. 목표의 `key_in_goal`(`src/app/prepare.ts:478–479`)과 task·설정 파일의 `key_in_task`·`key_in_config`(`:523, 545`)인데, 대상은 API 키 값뿐이다. 등록 값 자체를 거부하는 것은 GUI 저장의 `text_refused`(`src/app/workspace-text.ts:476`, PM 결정 `docs/design/standalone-gui.md:492`)다. 기록에서 빼는 선례는 가림이 바꾸는 프로필 이름이다(DR-37 (d), `src/engine/run-converse.ts:108–111`).
- **이 결정에 따라 함께 바뀌는 문서 줄**(main `213bae41`):
  - 가: `docs/privacy.md:122`(예외)와 13절(`:324` 아래 새 항목).
  - 나: `docs/cli-contract.md`의 오류 표(`:276` `invalid_task` 근처)와 사용 안내의 오류 안내.
  - 다: `docs/cli-contract.md:172`(실행 결과), `:1065`·`:1068`(실행 목록), `:1624`(다른 task의 계획 적용), `docs/privacy.md`, `docs/usage.md`.

**선택지**

- 가. 유지(한계). 민감정보 문서 13절에 "task id에 가릴 값을 쓰지 않는다"는 한계를 적고 `:122`에 예외를 단다. 13절에는 이미 그 한 줄이 있다(`docs/privacy.md:329`). 코드·기록·출력·시험은 그대로다. 남는 문제: 그런 id는 기록·`--json`·보고서 머리·GUI에 원문으로 남는다.
- 나. 준비 단계(`src/app/prepare.ts`의 가릴 값을 모은 뒤)에서 등록 값이거나 등록 값을 담은 task id를 거부한다. 새 오류 코드(종료 코드·범주·두 언어 글·GUI 글·계약 표)를 만들거나 `invalid_task`에 새 hint만 단다.
  - 걸리는 명령: `run`, `apply`, `plan`, 메모가 있는 `review`, 앱의 읽기 명령과 적용 전 점검. `report`·`runs`·`revert`·`cleanup`은 준비 단계를 지나지 않아 걸리지 않는다[추정].
  - 남는 문제: 이미 기록된 실행은 그대로다. 가릴 값이 `quick`이면 간편 형식(고정 id `quick`, `src/contracts/config.ts:278`)이 모두 거부된다.
- 다. 기록·출력의 표시만 그 실행의 토큰으로 가리고, 실행 사이 비교는 원래 id에서 만든 값으로 한다.
  - 기록에 새 필드가 생긴다(`taskId`를 토큰으로 바꾸면 실행 목록이 손상으로 봄). 보고서 머리·`--json`·GUI 기록이 바뀌고, 필드 없는 옛 기록도 읽어야 한다.
  - 짧은 id의 그냥 SHA-256은 추측한 값을 확인해 줄 수 있다(P-7과 같은 성질, `docs/privacy.md:330`). 그래서 열쇠 있는 해시와 그 열쇠의 보관처를 정해야 한다[추정].

**기록의 권고:** 권고 없음. 검증기 가림 고침 단위의 보고는 "사용자 결정에 가깝다"고만 적었다. PM 권고도 없다.

**결정 뒤 크기와 검증:**
- 가: 문서 2~3파일 5~10줄 [추정]. 검증은 링크 확인이다.
- 나: 새 코드면 8~12파일 40~70줄, hint만이면 5~7파일 20~40줄, 그리고 시험 [추정]. 오류 코드 목록과 계약 표의 1:1 대조(`tests/unit/cli/g-u166-axm-cli.test.ts:62`)를 지나야 하고 새 시험이 필요하다. 사람이 두 언어 문장을 본다.
- 다: 원천 20~25파일 200~400줄과 시험, 계약 변경 절차 [추정]. `plan_task_differs` 시험(`tests/unit/engine/g-apply.test.ts:902`, `tests/unit/app/u313-apply-life.test.ts:215` 등), 실행 목록·보고서 시험, 옛 기록 읽기 시험, integration(n10 포함)과 작성자가 아닌 세션의 가림 보안 검토가 따른다.
- 실제 API는 필요 없다.

## 24. 엔진이 모르는 지금 키와 기록의 자르기

- **요약:** 출력은 설정된 키 변수 모두를 16자부터 숨기지만(`src/app/input/settings.ts:61`, `docs/privacy.md:334`), 엔진의 가림은 실행 제공자의 키와 20자 이상의 다른 제공자 키만 안다(`runKeySecrets`, `src/app/input/settings.ts:72`, DR-34 (b) `src/contracts/config.ts:364`). 그래서 16~19자의 다른 제공자 키와 실행 뒤에 설정한 키는 엔진이 모른다. 엔진이 마지막 답(2,000자, `src/engine/final-message.ts:23–33`)·검증 근거(8,192바이트, `src/engine/feedback.ts:149–153`)를 자르거나 키 모양을 `[key]`로 바꾸면, 그 키의 조각이나 키 모양 뒤 꼬리가 기록에 남고 출력의 숨김이 알아보지 못한다(조사 `mask-order-sweep-codex2-01` D6, 함수 단위 재현 10·8·4자).
- **PM이 정한 것(결함 고침):** 출력의 숨김(`src/app/input/text-safety.ts`의 `hideKeys`)이 자른 자리 옆의 키 조각과 키 모양 꼬리도 가리게 한다(설계 조사 `engine-key-cut-design-codex1-01`의 안 (나)). 기록·엔진 계약은 그대로이고, 이미 약속한 `docs/privacy.md:125`·`:334`를 지키는 고침이라 PM 범위다. 단위 `output-key-pieces-codex1-01`에서 오탐을 재며 진행했다.
- **(나)의 상태(main `59b780ea`): 병합됨.** `5a2ebfac`(자르기·키 모양 단계가 남긴 지금 키 조각을 출력에서 숨김), `55f7e566`(CLI 끝 요약과 `run --json`의 마지막 답에 잘림 표시를 넘김), `83733054`(보고서 Markdown의 잘린 마지막 답 끝, `models` 값), `a0a9b926`(GUI 파일 보기에는 조각 규칙을 걸지 않고 공유 가림의 비용을 묶음). 남는 것은 민감정보 문서 13절에 적혀 있다(`docs/privacy.md:338–344`): 3자 미만 등 짧은 조각, 잘림 표시를 받지 못하는 끝(GUI의 마지막 답, 계획 요약), 기록(`result.json`·journal)의 조각.
- **정할 것:** (나) 뒤에도 남는 틈(문턱보다 짧은 조각)을 위해 더 나아갈지.

**선택지**

- 가. (나)로 충분(유지). 남는 짧은 조각은 13절에 한 줄로 적는다. 코드·기록은 (나) 그대로다. 13절에는 이미 남는 조각이 적혀 있다(`docs/privacy.md:338–344`).
- 나. 기록 때 지금 키도 숨긴다. 엔진·적용의 계약(EngineDeps·ApplyDeps)에 출력 키 목록을 더하고 result.json에 그 키가 숨겨져 기록된다. "기록은 기록된 그대로, 출력에서 다시 가림" 설계가 바뀐다.
- 다. 다른 제공자 키를 16자부터 실행 가림에 등록한다(DR-34 (b) 변경). 흔한 자리표시(`your-api-key-here`, 17자)도 등록돼 그 글을 담은 줄을 고칠 수 없게 된다(13절 관련).

**기록의 권고:** 설계 조사는 (나)만 하고 나머지는 하지 않기를 권했다. PM 권고는 (나)의 결과를 본 뒤 정한다.

**결정 뒤 크기와 검증:** 가: 문서 1줄. 나: 계약 둘과 엔진·앱 10여 파일, 기록 형식 시험, 작성자가 아닌 세션의 보안 검토 [추정]. 다: 설정 계약·DR-34 문장과 시험, 자리표시 회귀 확인 [추정]. 실제 API는 필요 없다.

## 25. GUI 의존성 설치

- **요약:** 관리용 main에 `gui/node_modules`가 없다(Electron 모듈·실행 파일 없음). 그래서 PM 병합 보드가 GUI 시험과 연기 시험을 돌리지 못하고, 설치는 외부 네트워크와 사용자 승인이 필요해 하지 않았다(`docs/pm-status.md:131`, CP-109). GUI 마지막 답의 잘림 표시와 GUI engine-host 가림 같은 후속도 이 승인 뒤로 미뤘다(`docs/pm-status.md:54`). GUI 시험의 발견(단언을 삼키는 `u123-review-lows` 등)도 그 뒤 단위다(`docs/pm-status.md:74`).
- **정할 것:** `gui/`에 의존성을 설치하고 Electron을 내려받는 것을 승인할지. 승인한다면 어느 작업 공간에, 어떤 방법으로.
- **왜 사용자 결정인가:** PM 상태가 사용자 결정으로 올렸다(`docs/pm-status.md:135` "GUI 의존성 설치(`gui/`에서 `npm ci`, Electron 내려받기) 승인 여부", CP-118 `:55`). 구조 문서도 "그 밖의 GUI 의존성 설치와 Electron 내려받기는 따로 승인을 받아야 한다"고 적는다(`docs/architecture.md:564`). 앞선 승인은 그때의 작업 공간 한 곳에 한정됐다(D-3b "이 작업 공간에만 설치", `docs/design/gu9-packaging-proposal.md:344`).
- **근거:** 앞선 설치(D-3b, 2026-11-23)는 `npm install --ignore-scripts`로 한 번 했고, `npm ci`는 node_modules를 지워 Electron 실행 파일을 없애므로 쓰지 않았다(`docs/pm-status.md:583`). 관리용 main에 의존성이 없는 까닭은 기록에 없다.

**선택지**

- 가. 승인한다. 설치할 곳과 방법(`npm ci`, 또는 D-3b처럼 `npm install --ignore-scripts`와 `npm audit signatures` 1회)을 함께 정한다. 두 방법 모두 Electron 실행 파일은 받지 않는다: `electron` 45.3.1에는 설치 스크립트가 없고, 실행 파일은 `node node_modules/electron/install.js`가 따로 내려받는다(`docs/design/standalone-gui.md:892`, 연기 시험은 그 파일이 없으면 멈춘다 `gui/scripts/build/smoke.mjs:19–21`). D-3b 때는 `electron/dist`가 이미 있었다(`docs/pm-status.md:583`). 그 내려받기까지 한 뒤 PM 보드가 GUI 시험·연기 시험을 돌린다. 남는 문제: 외부 네트워크를 쓴다.
- 나. 보류. CLI·코어만 보드로 잰다. 남는 문제: `gui/`를 건드리는 단위와 GUI 쪽 가림 후속을 시험으로 확인할 수 없다.

**기록의 권고:** 권고 없음.

**결정 뒤 크기와 검증:** 가: 설치 1회와 GUI 시험·연기 시험 한 번, 그 발견을 고치는 단위 [추정]. 실제 API는 필요 없다.

## 26. 분석 작업의 확인 항목 글의 언어 (DR-57)

- **요약:** 내장 `analyze` 작업 종류의 확인 항목 둘(`The report's interpretation matches the result table.`, `No input data the goal names is missing from the analysis.`)은 작업 종류 정의의 고정 값이다(`src/workflows/index.ts:69`). 그래서 결과 JSON·끝 요약·`review`·보고서에서 어느 언어든 영어다(`docs/reviews/2026-11-13-u19-korean-gaps-survey.md:191`; 끝 요약 `src/cli/human/output-summary.ts:260`, 보고서 `src/presentation/report-core.ts:170`, `review` `docs/cli-contract.md:668`·`docs/usage.md:1433`). `analyze-private`가 더하는 내장 항목(`PRIVATE_REVIEW_ITEM`)은 다르다: CLI 끝 요약과 `review`는 그 항목을 번역하지만(`src/cli/human/output-layout.ts:86–87`, `output-summary.ts:260`), report Markdown과 GUI 실행·보고서 화면은 기록 그대로 영어로 보인다(`src/presentation/report-core.ts:170`, `gui/src/renderer/run/run-screen.ts:237`, `gui/src/renderer/report/report-screen.ts:261`). `output-layout.ts:84` 주석("the GUI as well")과 다르다(검토 `decisions-review-codex4-01` L4가 한국어 보고서로 재현했다).
- **정할 것:** 두 항목의 글을 고른 언어로 보일지.
- **왜 사용자 결정인가:** PM 결정 DR-57이 "분석 작업의 확인 항목 글의 언어는 고정 값이 바뀌므로 사용자에게 묻는다"고 했고, 상태는 "상태 미확인"이다(`docs/decision-register.md:591`). 사용 안내도 "사용자에게 묻기로 했다(DR-57)"고 적는다(`docs/usage.md:1433`). CP-21·CP-22의 질문 목록에 있었고(`docs/pm-status.md:1042`, `:1026`) 그 뒤 정한 기록이 없다.
- **근거:** 원 조사는 "언어별로 둘지는 PM이 정할 일"이라 적었고(`docs/reviews/2026-11-13-u19-korean-gaps-survey.md:189`, `:193`), 그 뒤 DR-57이 사용자에게 묻기로 했다. 선례: `PRIVATE_REVIEW_ITEM`은 기록을 영어로 두고 사람 출력만 카탈로그 글(`review.item.no_identifying_values`)로 바꾼다.

**선택지**

- 가. 유지(영어). 문서는 이미 그렇게 적는다. 남는 문제: 한국어 출력에 영어 두 줄이 남는다.
- 나. 기록과 JSON은 영어로 두고 사람 출력에서만 번역한다(`PRIVATE_REVIEW_ITEM`과 같은 방식). 카탈로그 새 id 둘과 두 언어 문안이 필요하고, 문안 후보는 기록에 없다. 보고서 Markdown과 GUI에도 걸지(지금은 `PRIVATE_REVIEW_ITEM`도 걸리지 않는다) 함께 정한다.
- 다. 작업 종류 정의 자체를 언어별로 둔다(원 조사의 "언어별로 둘지"). 기록 값이 언어에 따라 달라진다.

**기록의 권고:** 권고 없음.

**결정 뒤 크기와 검증:** 가는 없다. 나는 카탈로그·렌더러·시험으로 3~6파일 20~60줄이고, 보고서·GUI까지면 더 는다 [추정]. 다는 정의·계약·기록 시험이 따른다 [추정]. 검증은 카탈로그 unit, 사람 출력 시험, 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 27. 임시 관행 DR-64의 확인

- **요약:** DR-64는 2026-11-13의 임시 관행 둘이다. 문구 시험은 단위마다 새 파일(`tests/unit/i18n/u<번호>-….test.ts`)에 둔다. 작은 단위(약 250줄 이하, 한 담당)는 별도 검토자 없이 PM이 변경분을 읽고 병합한다. 둘 다 "사용자 확인 전"이고 "사용자가 반대하면 되돌린다"(`docs/decision-register.md:598`). 첫째는 지금도 따른다(main `59b780ea`에 그런 파일 29개). 둘째도 쓰였다(`docs/pm-status.md:633` "DR-64 관행대로 PM이 diff를 검토했다").
- **정할 것:** 두 관행을 확인할지, 반대할지.
- **왜 사용자 결정인가:** 기록 자체가 사용자 확인을 기다린다(`:598`). CP-22~CP-27의 질문 목록에 "임시 관행"으로 있었고(`docs/pm-status.md:1026`, `:995`, `:942` "아직 묻지 않음") 그 뒤 기록이 없다. CP-22가 함께 적은 다른 임시 관행 둘(`docs/pm-status.md:1022`)도 사용자 확인 전이다.
- **근거:** 그 뒤 적힌 규칙: 새 모듈과 보안·파일 변경은 구현자가 아닌 세션의 교차 검토 뒤 병합하고 문서나 시험만 바꾸는 변경은 병합 뒤 검토해도 된다(`docs/development-workflow.md:162`, G-3). 구현자와 검토자는 서로 다른 세션으로 한다(`AGENTS.md:16`). 시험·주석·문서만 바꾼 단위는 PM이 검토한다(`docs/operations/pm-handoff-2026-11-27.md:71–72`). 첫째 관행(새 파일)을 적은 규칙은 없다.

**선택지**

- 가. 확인한다. 등록부 칸을 "사용자 확인"으로 바꾸고, 첫째를 개발 절차에 적고, 둘째가 위 규칙들과 어떻게 함께 쓰이는지 한 줄로 적는다.
- 나. 하나 또는 둘 다 반대한다. 기록은 "되돌린다"고만 적었으므로, 되돌린 뒤의 방식(문구 시험을 둘 곳, 작은 단위의 검토자)을 함께 정한다.

**기록의 권고:** 권고 없음.

**결정 뒤 크기와 검증:** 가는 문서 2~5줄 [추정]이고 검증은 링크 확인이다. 나는 고른 방식에 따른다. 실제 API는 필요 없다.

## 28. 빠짐 (PM 판단)

- 28번: 빠짐(PM 판단, 2026-12-23). OpenAI가 되돌려 보내는 앞 응답 항목의 가림은 검토 R-22가 "사용자에게 물을 질문은 없다"고 했고 남은 선택지(한계)가 바꾸는 것이 없어 사용자 결정 목록에서 뺐다. 까닭과 근거는 아래 "이 문서에 없는 것"에 옮겼다. 번호는 비워 두지 않고 그대로 둔다.

## 29. `--version --json`과 `--goal-file` (AXM-19)

- **요약:** `codaryn --version --json`은 `invalid_arguments`(`version_no_json`)로 거부된다(`src/app/input/args.ts:548`, `docs/cli-contract.md:314`). 간편 형식(위치 인자, `--workspace`와 `--goal`)에서는 목표만 담은 파일이나 표준 입력으로 목표를 줄 수 없다(`src`·`gui/src`에 `goal-file` 0건). 작업 파일(`run --task <task.json>`)의 `goal`로는 줄 수 있다(`docs/cli-contract.md:36`·`:66`, `src/app/input/args.ts:54`). AX 점검 AXM-19는 다른 에이전트가 판과 기능을 미리 물을 수 없고, 긴 목표나 따옴표가 든 목표를 셸 인자로 주기 어렵다(Windows에서 특히)고 적었다(`docs/design/ax-midpoint-review.md:459–465`).
- **정할 것:** `--version --json`을 둘지, `--goal-file`을 둘지.
- **왜 사용자 결정인가:** CP-22·CP-24가 "기존 JSON 필드를 바꾸는 종류의 AX 지적(AXM-12, AXM-19)"을 사용자 질문으로 모았다(`docs/pm-status.md:1026`, `:995`). AX 점검은 "기존 출력 변화 없음"이라 했지만(`docs/design/ax-midpoint-review.md:470`), 지금 그 조합은 계약의 오류 표에 있는 거부다(`docs/cli-contract.md:314`). 기존 JSON 계약을 깨는 변경은 사용자 결정 DR-48이 두 곳으로 한정했다(`docs/decision-register.md:582`).
- **근거:** 개선안(`docs/design/ax-midpoint-review.md:467–468`): 버전 JSON의 꼴, 그리고 "`--goal-file <작업 공간 밖 파일>`. 표준 입력보다 기존 규칙(파일 위치 검사, 키 검사)에 맞는다".

**선택지**

- 가. 유지. 긴 목표는 지금처럼 작업 파일의 `goal`로 준다.
- 나. `--version --json`을 더한다(개선안의 꼴). `version_no_json` 거부는 없어진다.
- 다. `--goal-file`을 더한다. 나와 다는 함께 고를 수 있다.

**기록의 권고:** AX 점검의 개선안이 둘 다 하고 표준 입력보다 파일을 권한다(`docs/design/ax-midpoint-review.md:466–468`, 단위 AX-U11 `:632`). PM 권고는 없다.

**결정 뒤 크기와 검증:** 300~450줄(AX 점검 어림 `:469`). 계약의 오류 표·사용 안내와 새 시험이 따른다. 실제 API는 필요 없다.

## 30. 진행 줄과 끝 요약의 고정 출력 여섯

- **요약:** 2026-11-14 작업자 메모(U-275, Git 밖 `.worktrees/claude-general/.codaryn/report-pin-change-questions.md`, 기준 main `6ef6e3ae`)가 고정 출력이 바뀌어 승인이 필요한 것을 열 행으로 정리했다. 진행 줄·끝 요약에 닿는 여섯은 main `59b780ea`에서 모두 그대로다(괄호 안은 메모의 행 번호).
  - (1) AXM-4 실패 내역: 끝 요약의 `Failed calls: N`을 코드별로 나눈다. 지금 `src/i18n/en.ts:70`, `src/cli/human/output-summary.ts:179–180`.
  - (2) AXM-20 진행 줄의 대상: 읽기·검색 줄에 가린 경로를, 거부된 명령 줄에 실행 파일 이름을 붙인다. 지금 `src/i18n/en.ts:159–160`, `src/cli/human/output.ts:174–176`. 같은 지적의 되풀이 줄 접기는 이미 됐다(U-104, `output.ts:219–222`).
  - (3) UXM-18 100칸: 긴 진행 줄을 나눈다. 정책 축소 알림이 붙은 시작 줄은 100자를 넘는다(`docs/usage.md:1577`).
  - (6) UXM-8 다음 명령: `--digest <digest>` 자리표시(`src/i18n/en.ts:111`)를 실제 다이제스트 앞 12자로 바꾸고, 파일을 바꾼 실행에 `Changes:` 줄을 더한다. 지금은 다이제스트 전체가 다음 줄에 따로 나온다(`output-summary.ts:252–254`). `codaryn plan` 보기는 이미 앞 12자를 쓴다(`src/cli/plan-commands.ts:219`).
  - (8) UXM-23 보고서 시각: `report`의 사람용 시각을 지역 시각으로 바꾸고 "실행 id의 시각은 UTC" 줄을 더한다. 지금 보고서는 기록의 UTC 그대로다(`src/presentation/report-core.ts:175`). `runs`는 이미 지역 시각이다(`src/i18n/en.ts:249`, `:252`).
  - (9) AXM-13 최소안: 시작 줄에 실행 id를 싣는다. 지금 `src/i18n/en.ts:155` "run started — provider {provider}".
- **정할 것:** 여섯을 할지(행마다 고를 수 있다).
- **왜 사용자 결정인가:** 모두 고정 사람 출력(판 비교, 사용 안내의 예시와 그것과 견주는 통합 n01·n10)을 바꾼다(메모의 "닿는 고정 값"). 인계 문서는 이행 뒤 "고정 출력이 바뀌는 항목들은 사용자 승인 뒤에"라며 이 메모를 가리킨다(`docs/pm-handoff.md:103`, `:119`). CP-26·CP-27이 사용자 질문으로 모았고(`docs/pm-status.md:962`, `:942` "진행 줄을 100칸에서 접을지", "아직 묻지 않음"), 메모가 조건으로 둔 CLI 구조 이행은 끝났다(CP-51, `docs/pm-status.md:676`). 그 뒤 물은 기록이 없다.
- **근거:** PM 결정 DR-58은 실패 수만 세기로 하며 "`progress.tool_allowed`의 글은 바꾸지 않는다(고정 시험과 사용 문서의 인용을 지킨다)"고 했다(`docs/decision-register.md:592`). (2)는 그 줄에 대상을 붙인다. PM 판단 DR-46은 `--events jsonl`을 연결하지 않기로 했고(`docs/decision-register.md:580`), (9)는 AX 점검이 적은 그 최소안이다(`docs/design/ax-midpoint-review.md:647–648`). 100칸 나눔은 CP-25에서 "고정 출력이 바뀌어 하지 않음"(U-233, `docs/pm-status.md:970`)이었다가 CP-26이 이행 뒤 사용자에게 묻기로 했다(`:951`).

**선택지**

- 가. 모두 그대로 둔다.
- 나. 메모의 권장대로 한다: (1)(2)(6)(8)(9)는 하고 (3)은 미룬다.
- 다. 행마다 고른다.

**기록의 권고:** 작업자 메모가 (1)(2)(6)(8)(9)는 "한다", (3)은 "미룬다"(①·② 뒤에 실제로 긴 줄이 남는지 보고 정한다)고 하고, 다섯을 한 단위로 묶기를 권했다. AX 점검도 (9)를 권했다(`docs/design/ax-midpoint-review.md:648`). PM 권고는 없다.

**결정 뒤 크기와 검증:** 다섯을 한 단위로 하면 약 350~500줄(메모 어림)이다. 판·사용 안내 예시·n01·n10의 기대를 다시 맞춘다. 검증은 사람 출력 시험, 통합 n01·n10, 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 31. 맡기기 전 권한 요약과 doctor의 가릴 값 점검 (AXM-10, C-11)

- **요약:** 30번과 같은 메모의 두 행이다.
  - (4) AXM-10: 시작 줄 아래에 권한 요약 한 줄(도구·보호 경로·명령 규칙·가릴 값·검증·한도의 개수)을 더하고, doctor에 `permissions` 항목(늘 ok, 개수만)을 더한다. 지금은 둘 다 없다: doctor 항목은 14개이고(`src/contracts/commands.ts:170–185`) 시작 줄은 제공자만 말한다(`src/i18n/en.ts:155`).
  - (10) C-11: doctor에 등록할 변수(`privacy.secretEnv`)가 다 있는지 보는 항목을 더하고 값은 싣지 않는다. 지금 doctor는 그 변수를 보지 않고(`src/app/doctor.ts`에 `secretEnv` 0건) `run`만 `secret_env_missing`으로 멈춘다(`src/app/prepare.ts:752`).
- **정할 것:** 권한 요약(진행 줄과 doctor를 따로)을 할지, doctor에 가릴 값 점검 항목을 더할지(고정 `DOCTOR_CHECK_IDS`를 바꿈, `docs/cli-contract.md:794`).
- **왜 사용자 결정인가:** doctor 항목이 늘면 고정 시험 sp0와 `DOCTOR_CHECK_IDS`가 바뀐다(메모의 묶음 2). CP-26이 "권한 요약과 doctor 항목", "doctor의 가릴 값 점검"을 사용자 질문으로 모았다(`docs/pm-status.md:962`). 점검이 변수 이름을 보여도 되는지(N-14 예외)는 여기서 묻지 않는다. N-14는 문구 매개변수를 숫자·고정 코드·스키마 필드 위치·고정 표시 문자열로 한정하고(`docs/decision-register.md:255`), 그 예외는 설계 대조 조사가 PM 몫으로 적었다(`docs/reviews/2026-11-13-design-gap-survey.md:277`). 메모는 사용자에게 함께 묻자고 했지만, PM 판단(2026-12-23)으로 이 항목은 점검 항목을 더하는 것만 묻는다.
- **근거:** UX 설계의 제안 "가릴 값 N개: 이름 A, B — 모두 설정됨"(`docs/design/ux-design.md:93`). 조사의 "CLI doctor에 secretEnv 점검이 없다"(`docs/reviews/2026-11-13-design-gap-survey.md:117`).

**선택지**

- 가. 그대로 둔다.
- 나. 메모의 권장대로 한다: (4)는 진행 줄 요약과 doctor 항목을 나눠 정하고, (10)은 doctor 항목을 더한다. 이름을 싣는 꼴은 PM이 정한다(메모의 권장은 "환경 변수 이름 꼴을 통과한 이름만", 견준 다른 안은 이름 없이 개수만).
- 다. 고른 것만 한다.

**기록의 권고:** 작업자 메모: (4) "한다. 단, 진행 줄과 doctor를 나눠 묻는다", (10) "한다. 변수 이름을 싣는 N-14 예외를 함께 묻는다. 권장은 '환경 변수 이름 꼴을 통과한 이름만 싣는다'". AX 점검은 권한 요약 단위(AX-U8)를 "고정 값이 가장 넓게 바뀜"으로 적었다(`docs/design/ax-midpoint-review.md:629`). PM 권고는 없다.

**결정 뒤 크기와 검증:** 설계 대조 조사의 어림으로 권한 요약 M~L(C-24), 가릴 값 점검 S(C-11)다(`docs/reviews/2026-11-13-design-gap-survey.md:310`, `:297`). sp0 고정 값을 다시 뜨고 GUI 점검 화면을 확인한다(GUI 시험은 25번에 걸린다). 실제 API는 필요 없다.

## 32. 정리 작업 지시문의 "이유" (AXM-16)

- **요약:** 정리(organize) 작업 종류의 모델 지시문은 "Decide how the files should be arranged as the goal says. Propose exactly one plan with propose_plan. You cannot change files yourself."뿐이다(`src/workflows/index.ts:75–76`). 30번과 같은 메모의 (5)는 "계획의 summary에 각 동작의 이유를 적으라"는 한 문장을 더해, 사람이 승인 화면에서 왜 옮기는지 읽게 하자고 했다. 설계 대조 조사도 이 지시가 없다고 적었다(`docs/reviews/2026-11-13-design-gap-survey.md:254`).
- **정할 것:** 그 한 문장을 더할지.
- **왜 사용자 결정인가:** 모델에게 가는 고정 글이 바뀐다(메모의 묶음 3: 판의 organize 사례 요청 본문과 기록, 계약의 고정 글). DR-46은 "모델에게 주는 지시문과 오류 문구는 실제 호출 점검 전에 고친다(고정 값이 바뀌는 곳은 바꾸기 전에 승인)"라고 했다(`docs/decision-register.md:580`). CP-26이 "organize 지시문"을 사용자 질문으로 모았다(`docs/pm-status.md:962`).

**선택지**

- 가. 그대로 둔다.
- 나. 한 문장을 더한다. 메모는 요지만 적었고 영어 원문 후보는 기록에 없다.

**기록의 권고:** 작업자 메모: "한다". PM 권고는 없다.

**결정 뒤 크기와 검증:** 작업 종류 정의 한 줄과 판의 organize 사례 기대로 작다 [추정]. 검증은 관련 unit과 판 비교다. 실제 모델이 이유를 쓰는지는 실제 API로만 볼 수 있다.

## 33. `models --use`와 제공자 (UXM-11)

- **요약:** `models --use`는 고른 모델을 설정의 `model` 또는 `providers.<이름>.model`에 쓴다(`src/app/models-command.ts:221–222`). 다른 제공자의 모델을 골라도 설정의 `provider`를 바꿔야 한다는 안내는 없다. 30번과 같은 메모의 (7)이다.
- **정할 것:** 안내를 더할지, 더한다면 어떤 꼴로.
- **왜 사용자 결정인가:** `models` 사례의 고정 출력(판)이 바뀐다(메모의 "닿는 고정 값"). CP-26의 질문 목록(열 가지)에 들었다(`docs/pm-status.md:962`).
- **근거:** UX 점검의 개선안 "`models --provider openai --use N`이 `provider`도 함께 바꿀지 묻거나 안내한다"(`docs/design/ux-midpoint-review.md:330`). 같은 지적의 `init` 몫은 DR-46으로 구현됐다(U-26).

**선택지**

- 가. 그대로 둔다.
- 나. 안내 한 줄을 낸다(자동으로 바꾸지 않음).
- 다. `provider`도 함께 바꿀지 묻는다(UX 점검 개선안의 다른 꼴).

**기록의 권고:** 작업자 메모: "안내만 한다"(제공자를 조용히 바꾸면 키·주소가 달라지므로 사람이 고치게 한다). PM 권고는 없다.

**결정 뒤 크기와 검증:** S(설계 대조 조사 C-30 어림, `docs/reviews/2026-11-13-design-gap-survey.md:316`). 검증은 관련 unit과 판의 `models` 사례, 사람이 두 언어 문장을 보는 것이다. 실제 API는 필요 없다.

## 34. Git 아닌 작업 공간과 넓은 폴더의 경고 (C-14)

- **요약:** doctor의 `workspace` 항목은 폴더가 있는지만 본다(`src/app/doctor.ts:376–382`). GUI 설계의 경고 둘(막지 않음)인 "Git 저장소가 아님(파일 정리 작업에서는 반드시 보인다)"과 "넓은 폴더(드라이브 루트, 사용자 홈, "문서" 전체 등)"는 없다(`docs/design/standalone-gui.md:143`, `docs/reviews/2026-11-13-design-gap-survey.md:118` "없음"). UX 설계에서도 Git 아닌 작업 공간 경고는 "[제안]이며 결정 전"이다(`docs/design/ux-design.md:283`).
- **정할 것:** 넓은 폴더 경고를 둘지와 그 기준, Git 아닌 작업 공간 경고를 둘지.
- **왜 사용자 결정인가:** CP-26이 "넓은 폴더 경고의 기준"을 사용자 질문으로 모았다(`docs/pm-status.md:962`). 그러나 그 기준을 낸 작업자 메모(U-275, Git 밖 `.worktrees/claude-general/.codaryn/report-c14-wide-folder.md`)는 "사용자 결정은 필요 없다. 기준(1절 표)은 PM이 정하면 된다"고 적었다(`:76`). 메모에 따르면 넓은 폴더 절반은 고정 출력에 닿지 않는다: sp0의 `workspace`는 `ok` 그대로이고 점검 id도 14개 그대로이며, 카탈로그 id 넷이 는다(메모 `:57–61`). 다만 넓은 폴더에서 doctor는 `warn`이라 종료 코드 3을 내므로 doctor를 부르는 스크립트에는 결과가 달라진다(메모 `:44`, `DOCTOR_EXIT_CODES` `src/contracts/commands.ts:216`). 이 둘을 보고 사용자 질문으로 둘지는 PM이 나중에 판단한다. Git 아닌 작업 공간 경고를 모든 폴더에 띄우면 고정 시험 sp0의 `workspace`가 `warn`이 된다(메모 `:64`).

**선택지**

- 가. 그대로 둔다(경고 없음).
- 나. 넓은 폴더 경고만 더한다(메모 1절: 경로만으로 정하고 파일을 세지 않는다).
- 다. 나에 더해 "Git 저장소가 아님" 경고를 정리 작업 종류일 때만 보인다(메모 `:64–67`, 설계 문장과 같다).

**기록의 권고:** 작업자 메모: 경로만으로 정하고(`:11`) 파일 수 기준은 넣지 않으며(`:24`), 이행 뒤에 하고(`:38`, 이행은 끝났다), Git 절반은 정리 작업일 때만 따로 정한다(`:64–67`). PM 권고는 없다.

**결정 뒤 크기와 검증:** 메모 어림으로 합계 약 250줄이다(`:76`). 검증은 doctor unit과 sp0이고, GUI 작업 공간 화면에도 보이면 GUI 시험(25번)이 따른다 [추정]. 실제 API는 필요 없다.

## 35. 쓰기 도중 강제 종료 뒤 남는 임시 파일

- **요약:** 작업 공간 쓰기는 대상 옆에 임시 파일 `.<이름>.<16진>.codaryn-tmp`를 만들어 다 쓴 뒤 바꿔 넣는다(`src/workspace/workspace.ts:296–312`). 그래서 쓰기 도중 프로세스가 강제로 끝나도 대상은 전·후·없음(새 파일) 가운데 하나이고 반쯤 쓴 내용은 없다(시험 `tests/integration/s03-t7-kill-during-write.test.ts`, main 병합 `d83ffee8`). 그러나 그 임시 파일은 대상 옆에 남고 지우는 코드가 없다(`codaryn-tmp`는 `src/workspace/workspace.ts:298`과 `src/app/workspace-text.ts:505`에만 있다). 남은 파일은 새 내용 일부를 담은 작업 공간 파일이라 다음 실행이나 도구(목록·읽기·검색)에 보일 수 있다.
- **정할 것:** 남는 임시 파일을 한계로 둘지, 치우거나 감출지, 만드는 자리를 바꿀지.
- **왜 사용자 결정인가:** 고치는 안은 보안에 민감한 쓰기 길(파일을 지우는 새 쓰기 동작, 임시 파일의 자리)이나 도구 출력을 앞선 기록 없이 바꾼다. 그래서 1번(IR21) 선례를 따른다. 시험 단위도 처리 방법을 "사용자 결정 대기"로 넘겼다(`s03` 머리 주석, main `713aa33a`의 `docs/testing.md:130` T7 행).
- **근거:** codex-worker-4의 탐침(Git 밖 `.worktrees/claude-store/.codaryn/session-comms/security-gaps-codex4-01/report.md`): main에서 64 MiB 쓰기를 8회 강제 종료했더니 대상은 전 6·없음 1·후 1이고 반쯤 쓴 내용은 0이었지만, 8회 중 6회 임시 파일이 남았다. T7 시험(`t7-atomic-codex4-01`)은 잔여를 단언하지 않고 시도 폴더째 지운다.

**선택지**

- 가. 한계로 둔다. 문서에만 적는다. 남는 문제: 임시 파일이 작업 공간에 남아 다음 실행·도구에 보인다.
- 나. 실행 시작 때 오래된 `.codaryn-tmp`를 치운다. 파일을 지우는 새 쓰기 동작이 생긴다.
- 다. 도구(목록·읽기·검색)가 그 임시 파일을 무시한다. 도구 출력이 바뀐다.
- 라. 임시 파일을 같은 볼륨의 `.codaryn/` 아래에 만든다. 쓰기 길이 바뀌고 상태 폴더 검사와 맞물린다.

**기록의 권고:** 권고 없음.

**결정 뒤 크기와 검증:** 가는 문서 몇 줄이다. 나·다·라는 쓰기 길이나 도구 코드와 시험이 따르고, 크기 어림은 기록에 없다. 고치면 `s03`이 잔여도 단언하게 할 수 있다 [추정]. 실제 API는 필요 없다.

## 이 문서에 없는 것

- 검증기 id에 등록한 가릴 값을 쓰는 경우는 실행 사이 비교가 없어 PM이 가리기로 정했다. 단위 `verifier-mask-fix-codex1-01`에서 main `d62cb053`(병합)에서 가린다. 그래서 넣지 않았다(23번의 task id와 다른 점).

- 기준 뒤 main `56f0fdf3`의 CP-108 낮음 항목 점검이 "결정 필요로 넘길 것"으로 적은 R-33 L1, R-36 L-2, R-12 L-1, 14.1절 10행, R-13 L-2 동작안과 T-3 계약 문장(`docs/cli-contract.md:1344`)은 분류함(20·21번, R-36 L-2는 PM 단위로 닫힘(merge `f2e6d677`), 나머지 할 것 없음; CP-113, `docs/pm-status.md:49`).
- 문서 정확성 점검의 N1·N2는 사용자 결정 기록과 어긋나지 않는 정리로 풀려 넣지 않았다(main `98ec25a9`에서 다시 확인).
  - N1: 설정 `language`는 `run`(과 그 오류 설명, 계획을 수행하는 실행)의 글에만 쓰이고, 다른 명령의 글은 `CODARYN_LANG` → OS 로캘 → en이다(`src/cli/main.ts:192, 207, 243, 398, 435`). 다만 `doctor`의 언어 점검은 설정 `language`를 읽어(`src/app/doctor.ts:553`) `run`이 쓸 언어와 그 출처를 알리고, `doctor` 자신의 글은 language(null)이다(`src/cli/main.ts:207`). 그래서 설정 `language`가 ko이고 OS가 영어이면 doctor는 영어로 쓰면서 "message language ko (from the config file's language)"(`src/i18n/en.ts:540`)를 낸다[코드로 판단, 실행하지 않음]. 사용 안내 `docs/usage.md:767, 1443`은 모든 사람용 글이라 적고, `:1498`(문제 해결 표의 언어 행)은 설정 파일의 `language`로 사람용 글의 언어를 바꾸라고 적는다. 사용자 결정 DR-77은 이미 "다른 CLI 출력의 language(null)"라 적고(`docs/decision-register.md:621`), 모든 사람용 글을 적은 N-4는 PM 결정이다(`docs/work-orders/phase-4-usability.md:7, 14`). PM 판단(CP-112): 문서를 `run`의 언어로 좁히고 N-4 행(`docs/decision-register.md:254`, `docs/work-orders/phase-4-usability.md:14`)에 PM 주석을 다는 것과, doctor 언어 점검이 "run이 쓸 언어를 알린다"(`src/app/doctor.ts:553`)고 문서에 설명하는 것은 PM 범위다. doctor 자신의 글을 바꾸는 것은 고정 사람 출력이라 16번과 같은 종류의 사용자 결정이다. 다른 명령도 설정을 읽게 바꾸려면 DR-77 문장과 어긋나므로 그때 결정 항목이 된다.
  - N2: 계약은 `--env-file`·`--env-file-if-exists`를 "어느 명령에서든" 같은 안내로 거부한다고 적는다(`docs/cli-contract.md:57`, 코드 주석 `src/app/input/args.ts:85`도 같음). 그런데 `runs`·`cleanup`만 그 검사가 없어 알 수 없는 옵션으로 거부했다(main `98ec25a9`의 `src/cli/runs.ts:68–69`, `src/cli/cleanup.ts:157`). PM 판단(CP-112): `runs`·`cleanup`에도 env-file 검사를 더해 계약 `:57`("모든 명령")을 지킨다(계약을 좁히지 않는다). 까닭: 두 명령의 hint가 `unknown_option`에서 env-file 안내로 바뀌지만, 그 출력을 고정한 시험이 없다. 코드 단위는 검토를 거쳐 병합했다(merge `400dfc9a`, 시험 `tests/unit/cli/n2-env-file-runs-cleanup.test.ts`).
- 25~34번을 모을 때 앞선 질문 목록(CP-20~CP-27)에서 넣지 않은 것(main `59b780ea`):
  - DR-74 (6)의 표 상한(16 MiB를 64 MiB로)과 `data_checks`의 묶음 수 상한: 사용자 결정 DR-76이 "16 MiB 표 크기 상한은 유지"와 묶음 키 10,000개 상한을 정했다(`docs/decision-register.md:620`, `docs/pm-status.md:623`). DR-74 칸의 "사용자 질문으로 남아 있다"는 낡은 상태 칸이다.
  - 보고서 언어(Q-1~5, Q-7): 사용자 결정 DR-77(`docs/decision-register.md:621`).
  - macOS·Linux 지원 범위는 4번, 수동 점검의 시점은 7번, GUI 패키징은 9번에 있다.
  - AXM-13의 기계용 진행 이벤트(`--events jsonl`) 연결: PM 판단 DR-46이 DR-20에 따라 하지 않기로 했다(`docs/decision-register.md:580`). 최소안(시작 줄의 실행 id)은 30번의 (9)다.
- 28번(OpenAI가 되돌려 보내는 앞 응답 항목의 가림): PM 판단으로 뺐다(2026-12-23, 작업 지시 `decisions-fix-codex2-01`).
  - 사실: OpenAI 경로는 앞 응답의 항목(모델 문장, 도구 호출 인자 포함)을 제공자가 보낸 그대로 다시 보내 가림 게이트를 지나지 않는다(`src/model/openai/index.ts:364`). 모델이 등록 값을 스스로 쓰면 그 값이 같은 제공자에게 다시 간다. 민감정보 문서 10절과 13절에 한계로 적혀 있다(`docs/privacy.md:288`, `:364`).
  - 까닭: 검토 R-22는 이를 설계의 결과로 보고 문서에 적으라 했고(`docs/reviews/2026-11-12-r22-review-openai-adapter.md:94`·`:99`, 적혀 있다) "사용자에게 물을 질문은 없다"고 했다(`:118`). 설계 대조 조사는 사용자 결정으로 넘겼지만(`docs/reviews/2026-11-13-design-gap-survey.md:271`), 남은 선택지인 한계는 바꾸는 것이 없다. 가리는 안은 실제 OpenAI API가 그 항목을 받는지 먼저 확인해야 한다(같은 줄).
