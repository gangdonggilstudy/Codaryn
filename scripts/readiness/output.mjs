/** Fixed source-v1 presentation independent of user settings and application messages. */
const messages = {
  en: {
    heading: "Readiness", next: "Next", binding: "Executable binding", launch: "Launch", not_checked: "Not checked.",
    build: "build", run: "run", ready: "Ready", blocked: "Blocked", invalid_arguments: "Invalid arguments",
    confirmed: "Confirmed", not_ready: "Not ready", unknown: "Unknown", not_applicable: "Not applicable",
    runtime: "Runtime", dependencies: "Dependencies", executable: "Executable",
    node_supported: "Supported Node.js version.", node_below_requirement: "Node.js is below the required version.",
    node_prerelease: "Prerelease Node.js versions are unsupported.", node_requirement_unknown: "Node.js requirement could not be confirmed.",
    node_version_unknown: "Node.js version could not be confirmed.", required_files_match: "Required package versions and build files match.",
    required_file_missing: "A required build file or package is missing.", dependency_version_mismatch: "An installed package does not match the lock.",
    dependency_evidence_unknown: "Dependency evidence could not be confirmed.", no_runtime_dependencies: "No runtime dependencies are declared.",
    entry_present: "Entry file is present and readable.", entry_missing: "Entry file is missing.",
    entry_wrong_type: "The entry is not a regular file.", entry_unconfirmed: "The entry file could not be confirmed.",
    use_supported_node: "Use a supported Node.js version.", check_runtime_metadata: "Check the Node.js version and package requirement.",
    install_build_dependencies: "Prepare the locked build dependencies.", check_dependency_metadata: "Check the manifest, lock and installed package metadata.",
    build_source: "Build from source.", check_entry_access: "Check the declared entry and its read access.",
    verify_launch: "Verify that the CLI starts.", fix_arguments: "Use --purpose build|run [--json] [--lang en|ko].",
  },
  ko: {
    heading: "준비 점검", next: "다음", binding: "실행체 판본 결속", launch: "기동", not_checked: "점검하지 않았습니다.",
    build: "빌드", run: "실행", ready: "준비됨", blocked: "준비 안 됨", invalid_arguments: "인자 오류",
    confirmed: "확인됨", not_ready: "준비 안 됨", unknown: "확인 불가", not_applicable: "해당 없음",
    runtime: "런타임", dependencies: "의존성", executable: "실행체",
    node_supported: "지원되는 Node.js 버전입니다.", node_below_requirement: "Node.js가 요구 버전보다 낮습니다.",
    node_prerelease: "Node.js 시험판은 지원하지 않습니다.", node_requirement_unknown: "Node.js 요구 버전을 확인할 수 없습니다.",
    node_version_unknown: "Node.js 버전을 확인할 수 없습니다.", required_files_match: "필수 패키지 버전과 빌드 파일을 확인했습니다.",
    required_file_missing: "필수 빌드 파일이나 패키지가 없습니다.", dependency_version_mismatch: "설치된 패키지가 잠금 기록과 일치하지 않습니다.",
    dependency_evidence_unknown: "의존성 근거를 확인할 수 없습니다.", no_runtime_dependencies: "선언된 실행 의존성이 없습니다.",
    entry_present: "읽을 수 있는 진입 파일이 있습니다.", entry_missing: "진입 파일이 없습니다.",
    entry_wrong_type: "진입 경로가 일반 파일이 아닙니다.", entry_unconfirmed: "진입 파일을 확인할 수 없습니다.",
    use_supported_node: "지원되는 Node.js 버전을 사용하세요.", check_runtime_metadata: "Node.js 버전과 패키지의 요구 버전을 확인하세요.",
    install_build_dependencies: "잠금 기록에 맞는 빌드 의존성을 준비하세요.", check_dependency_metadata: "패키지 선언, 잠금 기록, 설치된 패키지의 메타데이터를 확인하세요.",
    build_source: "소스에서 빌드하세요.", check_entry_access: "선언된 진입 경로와 읽기 권한을 확인하세요.",
    verify_launch: "CLI가 시작되는지 확인하세요.", fix_arguments: "--purpose build|run [--json] [--lang en|ko] 형식으로 실행하세요.",
  },
};

export function readinessText(result, json, lang) {
  if (json) return JSON.stringify(result).replace(/[\u0080-\uffff]/g, (char) =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`) + "\n";
  const text = messages[lang];
  const purpose = result.purpose === null ? "" : ` (${text[result.purpose]})`;
  return [
    `${text.heading}${purpose}: ${text[result.status]}`,
    ...result.checks.map(({ id, status, reason }) => `${text[id]} [${text[status]}]: ${text[reason]}`),
    `${text.next}: ${text[result.nextAction]}`,
    `${text.binding}: ${text[result.executableBinding]}.`,
    `${text.launch}: ${text.not_checked}`,
    "",
  ].join("\n");
}
