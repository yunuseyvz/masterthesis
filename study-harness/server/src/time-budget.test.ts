import { describe, expect, it } from "vitest";
import { budgetFromEvents, type StudyEvent } from "../../../analysis/time-budget.js";

const e = (t: number, type: string, data: Record<string, unknown> = {}): StudyEvent => ({ t, type, data });
const session = (events: StudyEvent[]) => budgetFromEvents("TEST_1.events.jsonl", [e(0, "session_start", { participantId: "TEST", studySeed: "1", group: 0, version: "test" }), ...events]);

const sums = (f: ReturnType<typeof session>["features"][number]) =>
  f.planMs + f.workingBeforeMs + f.workingAfterMs + f.reviewMs + f.feedbackMs + f.finalMs + f.understandingMs + f.otherMs;
const reviewParts = (f: ReturnType<typeof session>["features"][number]) =>
  f.review.questionMs + f.review.changesViewMs + f.review.terminalMs + f.review.filesMs + f.review.idleMs + f.review.unfocusedMs + f.review.otherMs;
const waitParts = (p: { awayMs: number; readAheadMs: number; watchMs: number }) => p.awayMs + p.readAheadMs + p.watchMs;

describe("time budget", () => {
  it("splits a current-log feature into exclusive review parts that add up", () => {
    const s = session([
      e(100, "trial_start", { practice: true, position: 0 }),
      e(200, "trial_end", { practice: true, position: 0 }),
      e(900, "ui_focus", { focused: true }),
      e(900, "ui_idle", { idle: false }),
      e(900, "ui_review", { open: false }),
      e(900, "ui_diff_view", { views: [] }),
      e(1000, "trial_start", { practice: false, position: 1, story: "US1", regime: "MILESTONE", variant: "Flawed" }),
      e(1010, "plan_shown"),
      e(2010, "plan_approved"),
      e(2500, "ui_diff_view", { views: [{ file: "a.ts", from: 1, to: 5 }] }),
      e(3500, "ui_idle", { idle: true }),
      e(4000, "ui_idle", { idle: false }),
      e(4000, "ui_focus", { focused: false }),
      e(4500, "ui_focus", { focused: true }),
      e(4500, "ui_diff_view", { views: [] }),
      e(5010, "ui_diff_view", { views: [{ file: "a.ts", from: 1, to: 5 }] }),
      e(6010, "review_shown"),
      e(6010, "ui_review", { open: true }),
      e(10010, "ui_review", { open: false }),
      e(10010, "ui_terminal", { open: true }),
      e(11010, "ui_terminal", { open: false }),
      e(11010, "ui_diff_view", { views: [{ file: "a.ts", from: 1, to: 5 }] }),
      e(15010, "ui_diff_view", { views: [] }),
      e(15010, "ui_idle", { idle: true }),
      e(15510, "ui_idle", { idle: false }),
      e(15510, "ui_focus", { focused: false }),
      e(16010, "stage1_submit", { decision: "accept" }),
      e(16100, "ui_focus", { focused: true }),
      e(16100, "ui_diff_view", { views: [{ file: "a.ts", from: 1, to: 5 }] }),
      e(16600, "ui_idle", { idle: true }),
      e(17100, "ui_idle", { idle: false }),
      e(17100, "ui_diff_view", { views: [] }),
      e(17600, "ui_focus", { focused: false }),
      e(18000, "ui_focus", { focused: true }),
      e(19010, "final_review_shown"),
      e(19010, "ui_diff_view", { views: [{ file: "a.ts", from: 1, to: 5 }] }),
      e(20010, "ui_diff_view", { views: [] }),
      e(21010, "reviewed"),
      e(26010, "trial_end", { practice: false, position: 1 }),
    ]);
    expect(s.features).toHaveLength(1);
    const f = s.features[0]!;
    expect(f.totalMs).toBe(25010);
    expect(f.planMs).toBe(1000);
    expect(f.workingBeforeMs).toBe(4000);
    expect(f.waitingBefore).toEqual({ awayMs: 1000, readAheadMs: 2000, watchMs: 1000 });
    expect(f.workingAfterMs).toBe(3000);
    expect(f.waitingAfter).toEqual({ awayMs: 990, readAheadMs: 500, watchMs: 1510 });
    expect(f.reviewMs).toBe(10000);
    expect(f.review).toEqual({ codeMs: 8000, questionMs: 0, changesViewMs: 4000, terminalMs: 1000, filesMs: 4000, idleMs: 500, unfocusedMs: 500, otherMs: 0 });
    expect(f.finalMs).toBe(2000);
    expect(f.finalCodeMs).toBe(1000);
    expect(f.finalOtherMs).toBe(1000);
    expect(f.understandingMs).toBe(5000);
    expect(f.otherMs).toBe(10); // trial_start to plan_shown
    expect(reviewParts(f)).toBe(f.reviewMs);
    expect(waitParts(f.waitingBefore)).toBe(f.workingBeforeMs);
    expect(waitParts(f.waitingAfter)).toBe(f.workingAfterMs);
    expect(sums(f)).toBe(f.totalMs);
  });

  it("counts the old stage2 window as the pause question and keeps feedback apart", () => {
    const s = session([
      e(100000, "trial_start", { practice: false, position: 2, story: "US2", regime: "NON_MILESTONE", variant: "Flawed" }),
      e(100000, "plan_shown"),
      e(101000, "plan_approved"),
      e(105000, "review_shown"),
      e(105000, "ui_review", { open: true }),
      e(108000, "ui_review", { open: false }),
      e(108000, "stage1_submit", { decision: "reject" }),
      e(108100, "probe_shown"),
      e(111100, "stage2_submit", { finalDecision: "reject" }),
      e(112000, "feedback_shown"),
      e(117000, "feedback_submit"),
      e(120000, "final_review_shown"),
      e(120000, "ui_diff_view", { views: [{ file: "a.ts", from: 1, to: 5 }] }),
      e(121000, "ui_diff_view", { views: [] }),
      e(122000, "reviewed"),
      e(127000, "trial_end", { practice: false, position: 2 }),
    ]);
    expect(s.oldReview).toBe(true);
    const f = s.features[0]!;
    expect(f.reviewMs).toBe(6100);
    expect(f.review).toEqual({ codeMs: 3000, questionMs: 3000, changesViewMs: 3000, terminalMs: 0, filesMs: 0, idleMs: 0, unfocusedMs: 0, otherMs: 100 });
    expect(f.feedbackMs).toBe(5000);
    expect(f.workingAfterMs).toBe(3900); // wait for the agent's question + its fix
    expect(f.waitingBefore).toEqual({ awayMs: 0, readAheadMs: 0, watchMs: 4000 });
    expect(f.waitingAfter).toEqual({ awayMs: 0, readAheadMs: 0, watchMs: 3900 });
    expect(f.decision).toBe("reject");
    expect(reviewParts(f)).toBe(f.reviewMs);
    expect(waitParts(f.waitingBefore)).toBe(f.workingBeforeMs);
    expect(waitParts(f.waitingAfter)).toBe(f.workingAfterMs);
    expect(sums(f)).toBe(f.totalMs);
  });

  it("gives BATCH no pause split and leaves its close-out in other", () => {
    const s = session([
      e(200000, "trial_start", { practice: false, position: 3, story: "US4", regime: "BATCH", variant: "Correct" }),
      e(200000, "plan_shown"),
      e(201000, "plan_approved"),
      e(211000, "review_shown"),
      e(213000, "stage1_submit", { decision: "accept" }),
      e(216000, "final_review_shown"),
      e(218000, "reviewed"),
      e(223000, "trial_end", { practice: false, position: 3 }),
    ]);
    const f = s.features[0]!;
    expect(f.reviewAtEnd).toBe(true);
    expect(f.workingBeforeMs).toBe(10000);
    expect(f.waitingBefore).toEqual({ awayMs: 0, readAheadMs: 0, watchMs: 10000 });
    expect(f.workingAfterMs).toBe(0);
    expect(f.waitingAfter).toEqual({ awayMs: 0, readAheadMs: 0, watchMs: 0 });
    expect(f.reviewMs).toBe(2000);
    expect(f.review.codeMs).toBe(0);
    expect(f.finalMs).toBe(2000);
    expect(f.otherMs).toBe(3000); // close-out between the end review and the final look
    expect(sums(f)).toBe(f.totalMs);
  });

  it("counts the fix after a BATCH rejection as working after the end review", () => {
    const s = session([
      e(300000, "trial_start", { practice: false, position: 4, story: "US5", regime: "BATCH", variant: "Flawed" }),
      e(300000, "plan_shown"),
      e(301000, "plan_approved"),
      e(311000, "review_shown"),
      e(313000, "stage1_submit", { decision: "reject" }),
      e(314000, "feedback_shown"),
      e(319000, "feedback_submit"),
      e(322000, "final_review_shown"),
      e(324000, "reviewed"),
      e(329000, "trial_end", { practice: false, position: 4 }),
    ]);
    const f = s.features[0]!;
    expect(f.reviewAtEnd).toBe(true);
    expect(f.workingBeforeMs).toBe(10000);
    expect(f.feedbackMs).toBe(5000);
    expect(f.workingAfterMs).toBe(4000); // 1 s to the agent's question + 3 s to its fix
    expect(f.waitingAfter).toEqual({ awayMs: 0, readAheadMs: 0, watchMs: 4000 });
    expect(waitParts(f.waitingAfter)).toBe(f.workingAfterMs);
    expect(sums(f)).toBe(f.totalMs);
  });
});
