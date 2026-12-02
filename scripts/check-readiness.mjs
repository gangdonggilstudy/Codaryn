/** Source checkout readiness probe. The CLI entry and build tools are never loaded or run here. */
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildRequirements, entryOf, evaluateReadiness, invalidArguments } from "./readiness/evaluate.mjs";
import { readinessText } from "./readiness/output.mjs";

const MAX_MANIFEST_BYTES = 1024 * 1024;
const MAX_LOCK_BYTES = 4 * 1024 * 1024;
const reservedDevice = /^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])$/i;
const invalidSegment = /[<>:"\\|?*\x00-\x1f\x7f]/;

function parsePurpose(argv) {
  const flags = new Map();
  for (let index = 0; index < argv.length; index += 1) {
    const option = argv[index];
    if (flags.has(option)) return null;
    if (option === "--json") {
      flags.set(option, true);
    } else if (option === "--purpose" || option === "--lang") {
      flags.set(option, argv[++index]);
    } else {
      return null;
    }
  }
  const purpose = flags.get("--purpose");
  const lang = flags.has("--lang") ? flags.get("--lang") : "en";
  if ((purpose !== "build" && purpose !== "run") || (lang !== "en" && lang !== "ko")) return null;
  return purpose;
}

function safeSegment(segment) {
  return segment.length > 0 && segment !== "." && segment !== ".." && !invalidSegment.test(segment) &&
    !/[. ]$/.test(segment) && !reservedDevice.test(segment.split(".")[0].trimEnd());
}

function localRoot(root, platform) {
  // Do not probe UNC or device roots. Walk the local root without following any linked component.
  if (platform === "win32" ? !/^[a-z]:\\/i.test(root) : !root.startsWith("/") || root.startsWith("//")) return false;
  const base = path.parse(root).root;
  const parts = root.slice(base.length).split(path.sep).filter(Boolean);
  if (!parts.every(safeSegment)) return false;
  try {
    let directory = base;
    for (const part of parts) {
      directory = path.join(directory, part);
      const info = lstatSync(directory);
      if (!info.isDirectory() || info.isSymbolicLink()) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function fileError(error) {
  if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return "absent";
  return error?.code === "ELOOP" ? "refused" : "unreadable";
}

function observeFile(root, name, maxBytes = null) {
  const parts = name.split("/");
  if (root === null || !parts.every(safeSegment)) return { state: "refused" };
  let fd;
  try {
    let file = root;
    let info;
    for (const [index, part] of parts.entries()) {
      file = path.join(file, part);
      info = lstatSync(file, { bigint: true });
      if (info.isSymbolicLink()) return { state: "refused" };
      if (index < parts.length - 1 && !info.isDirectory()) return { state: "wrong_type" };
    }
    if (!info.isFile()) return { state: "wrong_type" };

    fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const opened = fstatSync(fd, { bigint: true });
    if (!opened.isFile() || opened.dev !== info.dev || opened.ino !== info.ino) return { state: "refused" };
    if (maxBytes === null) return { state: "regular" }; // Read access and file type only.
    if (opened.size > BigInt(maxBytes)) return { state: "unreadable" };

    const bytes = Buffer.alloc(Math.min(Number(opened.size) + 1, maxBytes + 1));
    let count = 0;
    while (count < bytes.length) {
      const received = readSync(fd, bytes, count, bytes.length - count, count);
      if (received === 0) break;
      count += received;
    }
    if (count !== Number(opened.size)) return { state: "unreadable" };
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, count));
    return { state: "regular", value: JSON.parse(text) };
  } catch (error) {
    return { state: fileError(error) };
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch { /* No diagnostic contains OS text. */ }
    }
  }
}

function observeEntry(root, manifest) {
  const declared = entryOf(manifest);
  if (declared === null) return "undeclared";
  const entry = declared.startsWith("./") ? declared.slice(2) : declared;
  // A source CLI entry must be outside private dot paths and the separate dependency tree.
  if (entry.split("/").some((part) => part.startsWith(".") || part.toLowerCase() === "node_modules")) return "refused";
  return observeFile(root, entry).state;
}

function observe(purpose) {
  const { platform, arch } = process;
  const nodeVersion = process.versions.node;
  const source = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const root = localRoot(source, platform) ? source : null;
  const manifest = observeFile(root, "package.json", MAX_MANIFEST_BYTES);
  const entryState = observeEntry(root, manifest);
  const input = { purpose, nodeVersion, platform, arch, manifest, entryState };
  if (purpose === "run") return input;

  const lock = observeFile(root, "package-lock.json", MAX_LOCK_BYTES);
  const requirements = buildRequirements(manifest, lock, platform, arch);
  if (requirements === null) return { ...input, lock };
  const packages = Object.fromEntries(requirements.packages.map(({ path }) =>
    [path, observeFile(root, `${path}/package.json`, MAX_MANIFEST_BYTES)]));
  const files = Object.fromEntries(requirements.files.map((file) => [file, observeFile(root, file).state]));
  return { ...input, lock, packages, files };
}

function writeResult(text, exitCode) {
  process.exitCode = exitCode;
  let reported = false;
  function stdoutFailure(error) {
    if (error?.code === "EPIPE" || reported) return;
    reported = true;
    process.exitCode = 1;
    // A diagnostic is best effort if stderr is itself unavailable.
    process.stderr.once("error", () => {});
    try {
      process.stderr.write("check-readiness: stdout_write_failed: the output could not be written to standard output\n");
    } catch { /* Keep the fixed exit code without writing the underlying error. */ }
  }
  process.stdout.on("error", stdoutFailure);
  try {
    process.stdout.write(text);
  } catch (error) {
    stdoutFailure(error);
  }
}

const argv = process.argv.slice(2);
const purpose = parsePurpose(argv);
const result = purpose === null ? invalidArguments() : evaluateReadiness(observe(purpose));
const langIndex = argv.indexOf("--lang");
const explicitKorean = langIndex >= 0 && argv.lastIndexOf("--lang") === langIndex && argv[langIndex + 1] === "ko";
writeResult(readinessText(result, argv.includes("--json"), explicitKorean ? "ko" : "en"), result.exitCode);
