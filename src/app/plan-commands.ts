/** Plan viewing and review commands; the environment and reading context are used per call. */
import type { AnyPlanOutput, DefaultConfigLocation, MaskedText, ReviewOutput } from "../contracts/index.js";
import { shownRecordText } from "../presentation/report-core.js";
import { knownKeyValues } from "./input/settings.js";
import { listRuns as storeListRuns } from "../store/index.js";
import type { CommandOutcome } from "./command-outcome.js";
import { copyEnvironment, loadVarsInto } from "./environment.js";
import { INTERNAL_ERROR, fromCliError } from "./errors.js";
import { parsePlanArgs, parseReviewArgs } from "./input/args.js";
import { recordReview, showPlan } from "./plan-view.js";
import type { PlanViewEnvironment } from "./plan-view.js";
import { planArguments, reviewArguments } from "./plans.js";
import { argumentsError } from "./prepare.js";
import type { PrepareEnvironment } from "./prepare.js";
import type { AppCallOutcome, AppEnvironment, AppError, PlanRequest, ReviewRequest } from "./types.js";

export function createPlanCommands(
  environment: AppEnvironment,
  platform: NodeJS.Platform,
  locate: PrepareEnvironment["locateInWorkspace"],
  relate: NonNullable<PrepareEnvironment["relatePaths"]>,
  defaultConfigOf: () => DefaultConfigLocation | null,
  commandError: (outcome: CommandOutcome) => AppError,
) {
  /**
   * The task form's environment for `plan`, `apply` and `review` (G-F), as main.ts builds it, with
   * this call's own environment copy: the variables file is loaded into it, never into the
   * caller's object or `process.env`.
   */
  function planCommandEnvironment(argv: readonly string[]): PlanViewEnvironment & { readonly argv: readonly string[]; readonly env: Record<string, string | undefined> } {
    const env = copyEnvironment(environment.env, platform);
    return {
      argv,
      env,
      cwd: environment.cwd,
      readFile: environment.readFile,
      isDirectory: environment.isDirectory,
      loadEnvFile: (file) => loadVarsInto(env, file, environment.readVarsFile),
      locateInWorkspace: locate,
      relatePaths: relate,
      installDir: environment.installDir,
      defaultConfig: defaultConfigOf(),
      clock: environment.clock,
      randomBytes: environment.randomBytes,
      listRuns: storeListRuns,
    };
  }

  /**
   * DR-5, DR-17: `codaryn plan --json`: the stored plan masked again with this task form's secrets. Reads only.
   * PM (a), AC-D16 (app-plan-showplan): a plan of either kind is shown by the shared showPlan
   * (plan-view.ts), as the CLI's `plan` shows it; the app's own run plan view went (U-196's), and
   * changesPlanViewIn stays for checkApply's check of a run plan only.
   */
  async function plan(request: PlanRequest): Promise<AppCallOutcome<AnyPlanOutput>> {
    try {
      // U-308 (C-7a's app side): the plan view's rules are the app layer's (showPlan, plan-view.ts), no
      // longer the CLI's runPlan around them; the request is still judged by the CLI's parser, as before.
      const argv = planArguments(request);
      const parsed = parsePlanArgs(argv);
      if (!parsed.ok) return { ok: false, error: fromCliError(argumentsError(parsed).output) };
      const shown = await showPlan(planCommandEnvironment(argv), parsed.args.form, parsed.args.runId);
      if (!shown.ok) return { ok: false, error: commandError(shown.outcome) };
      // A run plan's view (changesView, R-103 M-1: the current key hidden) or a plan of mode apply's.
      return { ok: true, output: shown.output };
    } catch {
      return { ok: false, error: INTERNAL_ERROR };
    }
  }

  /** GT-D6, R-4 L-4: `codaryn review --json`: the person's verdict, the note masked before it is stored. */
  async function review(request: ReviewRequest): Promise<AppCallOutcome<ReviewOutput>> {
    const args = reviewArguments(request);
    if (!args.ok) return args;
    try {
      // U-308 (C-7a's app side): the review's rules are the app layer's (recordReview, plan-view.ts), no
      // longer the CLI's runReview around them; the request is still judged by the CLI's parser, as before.
      const parsed = parseReviewArgs(args.argv);
      if (!parsed.ok) return { ok: false, error: fromCliError(argumentsError(parsed).output) };
      const review = parsed.args;
      const io = planCommandEnvironment(args.argv);
      const recorded = await recordReview(io, { form: review.form, run: review.runId, verdict: review.verdict, note: review.note, revertLine: !review.json });
      if (!recorded.ok) return { ok: false, error: commandError(recorded.outcome) };
      // fix-cli-held-key (cross-model review XO-2): the recorded checklist may hold a value a key variable has
      // only now; it is given with the key values set now hidden (a key the record's token runs through too),
      // as `review --json` gives it (cli/plan-commands.ts runReview), with this call's environment.
      const currentKey = knownKeyValues(io.env);
      return { ok: true, output: { ...recorded.output, checklist: recorded.output.checklist.map((item) => shownRecordText(item, currentKey) as MaskedText) } };
    } catch {
      return { ok: false, error: INTERNAL_ERROR };
    }
  }

  return { plan, review, planCommandEnvironment };
}
