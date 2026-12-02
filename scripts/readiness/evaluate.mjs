/** Pure source-v1 readiness decisions. All filesystem evidence is supplied by the caller. */

const numericPart = "(0|[1-9][0-9]*)";
const stableVersion = new RegExp(`^${numericPart}\\.${numericPart}\\.${numericPart}$`);
const prereleaseVersion = /^([0-9.]+)-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)$/;
const minimumVersion = new RegExp(`^>=${numericPart}\\.0\\.0$`);
const runtimeGroups = ["dependencies", "optionalDependencies", "peerDependencies"];

function exactMatch(pattern, value) {
  if (typeof value !== "string") return null;
  const match = pattern.exec(value);
  return match?.[0] === value ? match : null;
}

function versionParts(value) {
  const match = exactMatch(stableVersion, value);
  if (match === null) return null;
  const parts = match.slice(1).map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}

function isPrerelease(value) {
  const match = exactMatch(prereleaseVersion, value);
  return match !== null && versionParts(match[1]) !== null &&
    match[2].split(".").every((part) => !/^0[0-9]+$/.test(part));
}

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function objectOf(observation) {
  return observation?.state === "regular" ? record(observation.value) : null;
}

function runtimeCheck(manifest, nodeVersion) {
  const required = record(manifest?.engines)?.node;
  const match = exactMatch(minimumVersion, required);
  const major = match === null ? NaN : Number(match[1]);
  const version = versionParts(nodeVersion);
  const evidence = {
    ...(version === null ? {} : { observed: nodeVersion }),
    ...(Number.isSafeInteger(major) ? { required } : {}),
  };
  const check = (status, reason) => ({ id: "runtime", status, reason, ...evidence });
  if (!Number.isSafeInteger(major)) return check("unknown", "node_requirement_unknown");
  if (version === null) {
    return isPrerelease(nodeVersion) ? check("not_ready", "node_prerelease") : check("unknown", "node_version_unknown");
  }
  return version[0] < major ? check("not_ready", "node_below_requirement") : check("confirmed", "node_supported");
}

function declarations(value) {
  if (value === undefined) return {};
  const fields = record(value);
  return fields !== null && Object.values(fields).every((item) => typeof item === "string" && item.length > 0) ? fields : null;
}

function sameDeclarations(left, right) {
  const a = declarations(left);
  const b = declarations(right);
  return a !== null && b !== null && Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([name, value]) => Object.hasOwn(b, name) && b[name] === value);
}

function noRuntimeDependencies(manifest) {
  return typeof manifest?.name === "string" && manifest.name.length > 0 &&
    (versionParts(manifest.version) !== null || isPrerelease(manifest.version)) &&
    runtimeGroups.every((group) => sameDeclarations(manifest[group], undefined)) &&
    [manifest.bundleDependencies, manifest.bundledDependencies].every((value) =>
      value === undefined || value === false || (Array.isArray(value) && value.length === 0));
}

function matchesSpec(spec, version) {
  const actual = versionParts(version);
  if (actual === null || typeof spec !== "string") return false;
  if (!spec.startsWith("~")) return spec === version;
  const floor = versionParts(spec.slice(1));
  return floor !== null && actual[0] === floor[0] && actual[1] === floor[1] && actual[2] >= floor[2];
}

function platformMatches(metadata, platform, arch) {
  return Array.isArray(metadata.os) && metadata.os.length === 1 && metadata.os[0] === platform &&
    Array.isArray(metadata.cpu) && metadata.cpu.length === 1 && metadata.cpu[0] === arch;
}

function lockedVersion(entry, spec) {
  return entry !== null && entry.link !== true && matchesSpec(spec, entry.version) ? entry.version : null;
}

function dependencyDeclarationsMatch(pkg, dependencies = {}, optional = {}) {
  return sameDeclarations(pkg.dependencies, dependencies) && sameDeclarations(pkg.optionalDependencies, optional) &&
    sameDeclarations(pkg.peerDependencies, undefined);
}

/** Current npm v3 source layout. Return null when the required package set cannot be established. */
export function buildRequirements(manifestObservation, lockObservation, platform, arch) {
  const manifest = objectOf(manifestObservation);
  const lock = objectOf(lockObservation);
  const packages = record(lock?.packages);
  const root = record(packages?.[""]);
  if (!noRuntimeDependencies(manifest) || !noRuntimeDependencies(root) || lock.lockfileVersion !== 3 ||
      ![root, lock].every((item) => item.name === manifest.name && item.version === manifest.version) ||
      !["engines", "bin", "devDependencies"].every((field) => sameDeclarations(manifest[field], root[field]))) return null;

  const specs = declarations(manifest.devDependencies);
  if (specs === null || Object.keys(specs).length !== 2 || !Object.hasOwn(specs, "typescript") || !Object.hasOwn(specs, "@types/node")) return null;
  if (!/^[a-z0-9]{1,32}$/.test(platform) || !/^[a-z0-9]{1,32}$/.test(arch)) return null;

  const native = `@typescript/typescript-${platform}-${arch}`;
  const types = record(packages["node_modules/@types/node"]);
  const typescript = record(packages["node_modules/typescript"]);
  const version = lockedVersion(typescript, specs.typescript);
  const nativeEntry = record(packages[`node_modules/${native}`]);
  const undici = record(packages["node_modules/undici-types"]);
  const transitive = declarations(types?.dependencies);
  const options = declarations(typescript?.optionalDependencies);
  // TypeScript 7 uses a launcher and a native package; other layouts need separate evidence.
  if (!version?.startsWith("7.") || !sameDeclarations(typescript.bin, { tsc: "bin/tsc" }) ||
      options?.[native] !== version || Object.keys(options).some((name) => !exactMatch(/^@typescript\/typescript-[a-z0-9]+-[a-z0-9]+$/, name)) ||
      nativeEntry?.optional !== true || !platformMatches(nativeEntry, platform, arch) ||
      transitive === null || Object.keys(transitive).length !== 1 || undici === null ||
      !dependencyDeclarationsMatch(typescript, {}, options) || !dependencyDeclarationsMatch(types, transitive) ||
      !dependencyDeclarationsMatch(undici) || !dependencyDeclarationsMatch(nativeEntry)) return null;

  const required = [
    ["@types/node", lockedVersion(types, specs["@types/node"])],
    ["undici-types", lockedVersion(undici, transitive["undici-types"])],
    ["typescript", version],
    [native, lockedVersion(nativeEntry, version)],
  ];
  if (required.some(([, version]) => version === null)) return null;
  return {
    packages: required.map(([name, version]) => ({ path: `node_modules/${name}`, name, version, native: name === native,
      dependencies: name === "@types/node" ? transitive : undefined, optional: name === "typescript" ? options : undefined })),
    files: ["node_modules/typescript/bin/tsc", "node_modules/typescript/lib/tsc.js", "node_modules/typescript/lib/getExePath.js",
      `node_modules/${native}/lib/tsc${platform === "win32" ? ".exe" : ""}`],
  };
}

function packageIssue(requirement, observation, platform, arch) {
  if (observation?.state === "absent" || observation?.state === "wrong_type") return "required_file_missing";
  const pkg = objectOf(observation);
  if (pkg === null || versionParts(pkg.version) === null) return "dependency_evidence_unknown";
  if (pkg.name !== requirement.name || pkg.version !== requirement.version) return "dependency_version_mismatch";
  if (requirement.native && !platformMatches(pkg, platform, arch)) return "dependency_evidence_unknown";
  if (!dependencyDeclarationsMatch(pkg, requirement.dependencies, requirement.optional)) return "dependency_evidence_unknown";
  if (requirement.name === "typescript" && (!sameDeclarations(pkg.bin, { tsc: "bin/tsc" }) && !sameDeclarations(pkg.bin, { tsc: "./bin/tsc" }) ||
    record(pkg.imports)?.["#getExePath"] !== "./lib/getExePath.js")) return "dependency_evidence_unknown";
  return null;
}

function dependencyCheck(input) {
  const check = (status, reason) => ({ id: "dependencies", status, reason });
  const unknown = () => check("unknown", "dependency_evidence_unknown");
  if (input.purpose === "run") {
    return noRuntimeDependencies(objectOf(input.manifest)) ? check("not_applicable", "no_runtime_dependencies") : unknown();
  }
  const required = buildRequirements(input.manifest, input.lock, input.platform, input.arch);
  if (required === null) return unknown();
  const issues = required.packages.map((pkg) => packageIssue(pkg, input.packages?.[pkg.path], input.platform, input.arch));
  // Confirmed absence or mismatch takes priority over any unconfirmed observation.
  for (const file of required.files) {
    const state = input.files?.[file];
    if (state === "absent" || state === "wrong_type") issues.push("required_file_missing");
    else if (state !== "regular") issues.push("dependency_evidence_unknown");
  }
  const blocked = issues.find((reason) => reason === "required_file_missing" || reason === "dependency_version_mismatch");
  if (blocked !== undefined) return check("not_ready", blocked);
  return issues.includes("dependency_evidence_unknown") ? unknown() : check("confirmed", "required_files_match");
}

export function entryOf(manifestObservation) {
  const path = record(objectOf(manifestObservation)?.bin)?.codaryn;
  return typeof path === "string" && path.length > 0 ? path : null;
}

function executableCheck(state) {
  const check = (status, reason) => ({ id: "executable", status, reason });
  switch (state) {
    case "regular": return check("confirmed", "entry_present");
    case "absent": return check("not_ready", "entry_missing");
    case "wrong_type": return check("not_ready", "entry_wrong_type");
    default: return check("unknown", "entry_unconfirmed");
  }
}

const exitCodes = { ready: 0, blocked: 1, invalid_arguments: 2, unknown: 3 };
const actions = {
  runtime: { not_ready: "use_supported_node", unknown: "check_runtime_metadata" },
  dependencies: { not_ready: "install_build_dependencies", unknown: "check_dependency_metadata" },
  executable: { not_ready: "build_source", unknown: "check_entry_access" },
};

function output(purpose, status, checks, executableBinding, nextAction) {
  return { schemaVersion: 1, kind: "readiness", distribution: "source", purpose, status, exitCode: exitCodes[status],
    checks, executableBinding, launch: "not_checked", nextAction };
}

export function invalidArguments() {
  return output(null, "invalid_arguments", [], "not_applicable", "fix_arguments");
}

export function evaluateReadiness(input) {
  const { purpose, entryState } = input;
  const checks = [runtimeCheck(objectOf(input.manifest), input.nodeVersion), dependencyCheck(input), executableCheck(entryState)];
  const needed = purpose === "build" ? checks.slice(0, 2) : checks;
  const issues = needed.filter(({ status }) => status === "not_ready" || status === "unknown");
  const status = issues.some((check) => check.status === "not_ready") ? "blocked" : issues.length > 0 ? "unknown" : "ready";
  const first = issues[0];
  const nextAction = first === undefined ? (purpose === "build" ? "build_source" : "verify_launch") : actions[first.id][first.status];
  const binding = ["absent", "wrong_type", "undeclared"].includes(entryState) ? "not_applicable" : "unknown";
  return output(purpose, status, checks, binding, nextAction);
}
