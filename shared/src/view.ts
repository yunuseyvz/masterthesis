import { z } from "zod";
import { Confidence, Style, UNDERSTANDING_ITEMS } from "./schema.js";

export type Phase =
  | "presurvey" | "intro" | "plan" | "working" | "stage1" | "feedback" | "reviewing" | "understanding" | "ready" | "postsurvey" | "debrief" | "finished" | "abandoned";

export const Presence = z.object({
  inputAgoMs: z.number().int().min(0).max(24 * 60 * 60 * 1000),
  confirm: z.boolean().optional(),
});
export type Presence = z.infer<typeof Presence>;

export interface ViewState {
  phase: Phase;
  demo?: boolean;
  participantId: string;
  trial: number;
  nTrials: number;
  practice: boolean;
  recording?: boolean;
  // consent was given on Conditioner's entry page, so the questionnaire does not ask again
  externalConsent?: boolean;
  // the session ended in an earlier run of the pod; this one only shows that end
  earlier?: boolean;
  // the participant ended the study themselves (help window)
  withdrawn?: boolean;
  // the time limit ended the measured features early (see SessionLimits.softLimitMs)
  timeUp?: boolean;
  debugTag?: string;
  sessions: { trial: number; title: string; project: string }[];
  story?: { title: string; brief: string; project: string };
  agentSessionId?: string;
  finished?: boolean;
  probe?: { question: string; options: string[] };
  understanding?: { items: { question: string; options: string[] }[] };
}

export const Demographics = z.object({
  ageGroup: z.enum(["18-24", "25-34", "35-44", "45-54", "55+", "no-answer"]),
  programmingYears: z.enum(["<1", "1-3", "3-5", "5-10", "10+"]),
  aiAssistantUse: z.enum(["never", "rarely", "monthly", "weekly", "daily"]),
  codeReviewFrequency: z.enum(["never", "rarely", "monthly", "weekly", "daily"]),
  tsFamiliarity: z.number().int().min(1).max(5),
});
export type Demographics = z.infer<typeof Demographics>;

const Scale = (max: number) => z.number().int().min(1).max(max);

export const Action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("begin") }),
  // from the "You're ready" page after the practice to the first measured feature
  // pledge: "I will work on my own, without other AI tools"; no measured feature starts without it
  z.object({ type: z.literal("continue"), pledge: z.literal(true) }),
  z.object({ type: z.literal("approvePlan") }),
  z.object({ type: z.literal("reviewed") }),
  z.object({
    type: z.literal("presurvey"),
    consent: z.literal(true),
    demographics: Demographics,
    // items 3 and 4 are reverse-keyed on the server
    ncs: z.array(z.number().int().min(1).max(5)).length(6),
    attention: z.number().int().min(1).max(5),
    stias: z.array(z.number().int().min(1).max(7)).length(3),
  }),
  // The review at the pause: the pause question first, then the decision.
  z.object({
    type: z.literal("stage1"),
    // -1 = "I don't know"
    probeAnswer: z.number().int().min(-1).max(3),
    decision: z.enum(["accept", "reject"]),
  }),
  z.object({
    type: z.literal("postsurvey"),
    // favourite first
    ranking: z.array(Style).length(2).refine((r) => new Set(r).size === 2, "each style once"),
    // how strongly: 1 slightly, 2 clearly, 3 strongly
    strength: z.number().int().min(1).max(3),
    // the order the two were shown in, left first
    shown: z.array(Style).length(2).optional(),
    comment: z.string().max(2000).optional(),
    // per way of working, 1-7: "helped me understand the code", "interrupted my work"
    statements: z.object({
      PAUSE: z.object({ helped: z.number().int().min(1).max(7), disrupted: z.number().int().min(1).max(7) }),
      END: z.object({ helped: z.number().int().min(1).max(7), disrupted: z.number().int().min(1).max(7) }),
    }),
  }),
  z.object({
    type: z.literal("understanding"),
    answers: z.array(z.number().int().min(0).max(3)).min(1).max(UNDERSTANDING_ITEMS),
    confidences: z.array(Confidence).min(1).max(UNDERSTANDING_ITEMS),
    paas: Scale(9),
    // "The agent stopped for my review at a good moment."
    pauseTiming: Scale(7),
    itemMs: z.array(z.number().nonnegative()).min(1).max(UNDERSTANDING_ITEMS),
    answerChanges: z.array(z.number().int().nonnegative()).min(1).max(UNDERSTANDING_ITEMS),
  }),
]);
export type Action = z.infer<typeof Action>;

// question: the pause question or the study's own pages; input: a text field; button: a copy button
export const ClipboardArea = z.enum(["question", "code", "terminal", "chat", "input", "button", "other"]);

export const UiEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("click"), data: z.object({ label: z.string().max(200), area: z.string().max(40).optional() }) }),
  z.object({ type: z.literal("review"), data: z.object({ open: z.boolean() }) }),
  z.object({ type: z.literal("diff_scroll"), data: z.object({ coverage: z.number().min(0).max(1) }) }),
  z.object({ type: z.literal("file"), data: z.object({ name: z.string().max(300) }) }),
  z.object({ type: z.literal("terminal"), data: z.object({ open: z.boolean() }) }),
  z.object({ type: z.literal("terminal_command"), data: z.object({ line: z.string().max(1000) }) }),
  z.object({ type: z.literal("test_result"), data: z.object({ pass: z.number().int().nonnegative(), fail: z.number().int().nonnegative() }) }),
  // new-file line numbers
  z.object({
    type: z.literal("diff_view"),
    data: z.object({ views: z.array(z.object({ file: z.string().max(300), from: z.number().int().min(1), to: z.number().int().min(1) })).max(10) }),
  }),
  // focused: the page is visible and has the focus. visible: the tab is on screen; visible without focus is, for example,
  // a click into a window next to it. Not in logs from before 28.12.2026.
  z.object({ type: z.literal("focus"), data: z.object({ focused: z.boolean(), visible: z.boolean().optional() }) }),
  // Something was copied, cut or pasted: how many characters and where, never what
  z.object({ type: z.literal("clipboard"), data: z.object({ action: z.enum(["copy", "cut", "paste"]), length: z.number().int().nonnegative(), area: ClipboardArea }) }),
  // An end question (1, 2, ...) or the ratings after them came on screen, also when going back
  z.object({ type: z.literal("question"), data: z.object({ item: z.union([z.number().int().min(1).max(UNDERSTANDING_ITEMS), z.literal("ratings")]) }) }),
  z.object({ type: z.literal("idle"), data: z.object({ idle: z.boolean() }) }),
  z.object({ type: z.literal("chat_scroll"), data: z.object({ back: z.boolean() }) }),
  z.object({ type: z.literal("tool_expand"), data: z.object({ label: z.string().max(200) }) }),
  // the help window (question mark, top right) opened or closed
  z.object({ type: z.literal("info"), data: z.object({ open: z.boolean() }) }),
  // an accessibility setting changed in the help window; text size can change reading times
  z.object({ type: z.literal("a11y"), data: z.object({ setting: z.enum(["textSize", "contrast", "theme"]), value: z.string().max(20) }) }),
]);
export type UiEvent = z.infer<typeof UiEvent>;
