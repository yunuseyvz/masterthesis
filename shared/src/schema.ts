import { z } from "zod";

// dependency is not a milestone item: the code that decides it is usually written in a later step.
export const ItemRole = z.enum(["open-case", "dependency", "flaw", "behaviour", "interplay", "emergent"]);
export type ItemRole = z.infer<typeof ItemRole>;
export const MILESTONE_ROLES: readonly ItemRole[] = ["open-case"];

// A measured feature defines five items (trial.json) but asks only these three: the critical point (open case), what
// later code relies on in it (dependency) and how two steps work together (interplay). The others are not shown; their
// scripts still run on the finished code (the flaw item's gives flawAtEnd).
export const ASKED_ROLES: readonly ItemRole[] = ["open-case", "dependency", "interplay"];
export const DEFINED_ITEMS = 5;
// Asked per measured feature; the practice asks fewer (its answers are not analysed).
export const UNDERSTANDING_ITEMS = ASKED_ROLES.length;

export const Regime = z.enum(["BATCH", "MILESTONE", "NON_MILESTONE"]);
export type Regime = z.infer<typeof Regime>;

export const Variant = z.enum(["Correct", "Flawed"]);
export type Variant = z.infer<typeof Variant>;

export const StoryId = z.enum(["US0", "US1", "US2", "US3", "US4", "US5", "US6"]);
export type StoryId = z.infer<typeof StoryId>;

export const Decision = z.enum(["accept", "reject"]);
export type Decision = z.infer<typeof Decision>;

// Starts at 25 (chance): a scale starting above would count guessing as overconfidence.
export const CONFIDENCE_LEVELS: readonly number[] = [25, 40, 55, 70, 85, 100];
export const Confidence = z.number().int().refine((n) => CONFIDENCE_LEVELS.includes(n), "a level of the confidence scale");

// Whether code has the flaw, by the flaw step's behaviour question (Correct and Flawed answer it differently).
export const FlawState = z.enum(["present", "absent", "unwritten", "unknown"]);
export type FlawState = z.infer<typeof FlawState>;

export const Style = z.enum(["END", "PAUSE"]);
export type Style = z.infer<typeof Style>;

export const TrialPlan = z.object({
  // 0 = practice trial
  position: z.number().int().min(0).max(6),
  story: StoryId,
  regime: Regime,
  variant: Variant,
  probeOptionOrder: z.array(z.number().int().min(0).max(3)).length(4),
  understandingOptionOrders: z.array(z.array(z.number().int().min(0).max(3)).length(4)).length(UNDERSTANDING_ITEMS),
  // NON_MILESTONE only; ignored when the story has one candidate step
  pauseDraw: z.number().int().min(0).max(1),
});
export type TrialPlan = z.infer<typeof TrialPlan>;

export const SessionPlan = z.object({
  participantId: z.string().min(1),
  studySeed: z.string().regex(/^\d+$/),
  group: z.number().int().min(0).max(5),
  round: z.number().int().min(0).optional(),
  practice: TrialPlan,
  trials: z.array(TrialPlan).length(6),
});
export type SessionPlan = z.infer<typeof SessionPlan>;

export const TrialResult = z.object({
  position: z.number().int(),
  story: StoryId,
  regime: Regime,
  variant: Variant,
  milestoneStep: z.number().int().min(1).max(4),
  flawStep: z.number().int().min(1).max(4).nullable(),
  pauseStep: z.number().int().min(1).max(4),
  // Also set for Correct trials, to compare like with like.
  flawStepReviewed: z.boolean(),
  probeStep: z.number().int().min(1).max(3),
  initialDecision: Decision,
  finalDecision: Decision,
  decisionReversed: z.boolean(),
  reviewedLines: z.number().int().nonnegative(),
  planMs: z.number().nonnegative(),
  stage1DwellMs: z.number().nonnegative(),
  changesViewMsStage1: z.number().nonnegative(),
  diffCoverageStage1: z.number().min(0).max(1),
  filesOpenedStage1: z.number().int().nonnegative(),
  terminalCommandsStage1: z.number().int().nonnegative(),
  testRunsStage1: z.number().int().nonnegative(),
  testFailRunsStage1: z.number().int().nonnegative(),
  hunksStage1: z.number().int().nonnegative(),
  hunksViewedStage1: z.number().int().nonnegative(),
  unfocusedMsStage1: z.number().nonnegative(),
  idleMsStage1: z.number().nonnegative(),
  chatScrollBacksStage1: z.number().int().nonnegative(),
  toolExpandsStage1: z.number().int().nonnegative(),
  terminalCommandsProbe: z.number().int().nonnegative(),
  stage2ProbeLatencyMs: z.number().nonnegative(),
  probeAnswer: z.number().int().min(-1).max(3), // -1 = "I don't know"
  // null: the script printed no answer on the code under review, so the answer cannot be graded
  probeCorrect: z.boolean().nullable(),
  feedback: z.string().optional(),
  feedbackMs: z.number().nonnegative().optional(),
  // False: the understanding items asked about an unfinished feature, so the trial is excluded.
  featureComplete: z.boolean(),
  pauseMissed: z.boolean(),
  // The flaw as played. At the first decision, in the code under review: "unwritten" when its step comes after the
  // pause; "present" in a Correct trial means the model made the wrong decision on its own. null: no flaw step.
  flawAtDecision: FlawState.nullable(),
  // In the graded code, from the flaw item's answer: a fix after a rejection may have removed it.
  flawAtEnd: FlawState.nullable(),
  // The open case came out as the outline settles it; null when its item cannot be graded.
  openCaseAsScripted: z.boolean().nullable(),
  // A step under review was accepted after failing its check twice (the paused step; BATCH: any of steps 1-3).
  pauseStepForced: z.boolean(),
  understandingRoles: z.array(ItemRole).min(1).max(UNDERSTANDING_ITEMS),
  understandingSteps: z.array(z.number().int().min(1).max(4)).min(1).max(UNDERSTANDING_ITEMS),
  understandingAnswers: z.array(z.number().int().min(0).max(3)).min(1).max(UNDERSTANDING_ITEMS),
  // null as for probeCorrect, on the finished code
  understandingCorrects: z.array(z.boolean().nullable()).min(1).max(UNDERSTANDING_ITEMS),
  understandingConfidences: z.array(Confidence).min(1).max(UNDERSTANDING_ITEMS),
  // the item's script printed an answer on the finished code
  understandingGradeable: z.array(z.boolean()).min(1).max(UNDERSTANDING_ITEMS),
  // the code's outcome was none of the options, so it replaced a wrong one
  understandingAdapted: z.array(z.boolean()).min(1).max(UNDERSTANDING_ITEMS),
  understandingScore: z.number().int().min(0).max(UNDERSTANDING_ITEMS),
  finalReviewMs: z.number().nonnegative(),
  changesViewMsFinal: z.number().nonnegative(),
  hunksFinal: z.number().int().nonnegative(),
  hunksViewedFinal: z.number().int().nonnegative(),
  unfocusedMsFinal: z.number().nonnegative(),
  idleMsFinal: z.number().nonnegative(),
  understandingItemMs: z.array(z.number().nonnegative()).min(1).max(UNDERSTANDING_ITEMS),
  understandingAnswerChanges: z.array(z.number().int().nonnegative()).min(1).max(UNDERSTANDING_ITEMS),
  paas: z.number().int().min(1).max(9),
  // "The agent stopped for my review at a good moment." (1-7); "helped" and "interrupted" are asked once, in the
  // postsurvey, per way of working.
  pauseTiming: z.number().int().min(1).max(7),
});
export type TrialResult = z.infer<typeof TrialResult>;

export const SessionBundle = z.object({
  plan: SessionPlan,
  trials: z.array(TrialResult).length(6),
  practice: TrialResult.optional(),
  events: z.array(z.object({ t: z.number(), type: z.string(), data: z.unknown() })),
  survey: z.record(z.unknown()),
});
export type SessionBundle = z.infer<typeof SessionBundle>;
