// The time budget of a feature: how its wall-clock time from trial_start to trial_end splits into reading and
// approving the plan, waiting for the agent, reviewing at the pause (and what the review was spent on), writing the
// message after a rejection, the final look at the code, and the three end questions. Descriptive, computed after the
// fact from the session event logs; the harness and trials.csv are not changed.
//
// Usage: npx tsx analysis/time-budget.ts EXPORT_DIR|FILE... > time-budget.csv
// CSV on stdout, the human-readable summary on stderr. Inputs are .events.jsonl logs or .json session bundles.
//
// The review at the pause has two forms. Current logs have one window, phase stage1, with the pause question inside
// it; the question's time is not logged separately, so it stays in the changes view/files/other share. Logs of the
// older harness (e.g. version 510ad84) have the decision in stage1 and the pause question in a second window, phase
// stage2; here both windows count as the review at the pause, and the stage2 window is the pause question.
//
// The parts of the review are exclusive. A millisecond is credited in this order: unfocused, idle, the pause question
// (old logs only), the changes view, the terminal, a file view, other. So the parts add up to the review time. The
// existing columns use the same signals (changes view open, idle, unfocused) but let them overlap; the budget has to
// choose one part per millisecond. Review code is the sum of the changes view and file-view parts; the final look is
// split into code on screen (changes view or file view, focused and not idle) and other.
//
// The practice feature is left out. BATCH has no pause partway: its review comes at the end, after all the building
// time, so the whole wait for the agent is working_before_ms. After an accept the short close-out between the review and
// the final look (grading, mostly) is in other_ms. For MILESTONE and NON_MILESTONE, working_after_ms is the wait for
// the agent after the decision (the agent's question after a rejection and its fix), and writing is the message in
// between; a rejected BATCH feature has the same wait after its end review.
//
// Each wait for the agent is also split into exclusive parts from the UI events of phase working: away (unfocused or
// idle; idle means no input for 30 s), read ahead (focused, not idle, and code on screen in the changes view or a file
// view), and watch (the rest: focused, not idle, no code on screen, i.e. following the agent in the chat). Code on
// screen is the ui_diff_view signal, the same one the review and final-look code time use; the per-hunk review_window
// data is only kept while a review window is open, so it cannot be used during working.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Regime, Variant } from "@beacon/shared";

type Data = Record<string, unknown>;
export type StudyEvent = { t: number; type: string; data: Data };

type BundlePlan = { participantId?: unknown; studySeed?: unknown; group?: unknown };

export interface ReviewParts {
  // code on screen in the changes view or a file view (focused, not idle), like finalCodeMs
  codeMs: number;
  questionMs: number;
  changesViewMs: number;
  terminalMs: number;
  filesMs: number;
  idleMs: number;
  unfocusedMs: number;
  otherMs: number;
}

export interface WaitingParts {
  awayMs: number;
  readAheadMs: number;
  watchMs: number;
}

export interface FeatureBudget {
  participantId: string;
  studySeed: string;
  harnessVersion: string | null;
  group: number | null;
  position: number;
  story: string;
  regime: Regime;
  variant: Variant;
  reviewAtEnd: boolean;
  decision: string | null;
  totalMs: number;
  planMs: number;
  workingBeforeMs: number;
  waitingBefore: WaitingParts;
  workingAfterMs: number;
  waitingAfter: WaitingParts;
  reviewMs: number;
  review: ReviewParts;
  feedbackMs: number;
  finalMs: number;
  finalCodeMs: number;
  finalOtherMs: number;
  understandingMs: number;
  otherMs: number;
  // why the feature is worth a look in the summary
  notable: string[];
}

export interface SessionBudget {
  file: string;
  participantId: string;
  studySeed: string;
  harnessVersion: string | null;
  group: number | null;
  finished: boolean;
  sessionMs: number;
  oldReview: boolean;
  features: FeatureBudget[];
  warnings: string[];
}

const HARNESS_VERSION = (data: Data): string | null => (typeof data.version === "string" ? data.version : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const dataOf = (e: StudyEvent | null | undefined): Data => (e && typeof e.data === "object" && e.data ? e.data : {});

const isPractice = (d: Data) => d.practice === true || (d.practice === undefined && d.position === 0);

const clock = (ms: number) => {
  const sec = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};
const pct = (fraction: number) => `${(100 * fraction).toFixed(1)} %`;
const median = (xs: number[]) => {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};

// State changes that the harness's review window tracks. The same signals as Window in machine.ts.
const STATE_EVENT = new Set(["ui_focus", "ui_idle", "ui_review", "ui_terminal", "ui_diff_view"]);

interface State {
  focused: boolean;
  idle: boolean;
  review: boolean;
  terminal: boolean;
  code: boolean;
}

function applyState(state: State, e: StudyEvent) {
  const d = dataOf(e);
  switch (e.type) {
    case "ui_focus":
      state.focused = d.focused === true;
      break;
    case "ui_idle":
      state.idle = d.idle === true;
      break;
    case "ui_review":
      state.review = d.open === true;
      break;
    case "ui_terminal":
      state.terminal = d.open === true;
      break;
    case "ui_diff_view":
      // What the changes view or a file view shows as code on screen.
      state.code = Array.isArray(d.views) && d.views.length > 0;
      break;
  }
}

// Integrates the state flags over [from, to] and returns exclusive parts. `question` is the stage2 window of an old
// log (only that window counts as the pause question; current logs do not separate it).
function integrate(events: StudyEvent[], from: number, to: number, question: [number, number] | null) {
  const state: State = { focused: true, idle: false, review: false, terminal: false, code: false };
  const changes = events.filter((e) => STATE_EVENT.has(e.type) && e.t <= to);
  let k = 0;
  while (k < changes.length && changes[k]!.t <= from) applyState(state, changes[k++]!);

  const cuts = [from, to];
  if (question) cuts.push(...question);
  for (const e of changes) if (e.t > from && e.t < to) cuts.push(e.t);
  const points = [...new Set(cuts)].sort((a, b) => a - b);

  const parts = { question: 0, changes: 0, terminal: 0, files: 0, idle: 0, unfocused: 0, other: 0, code: 0 };
  for (let i = 0; i + 1 < points.length; i++) {
    const x = points[i]!;
    const y = points[i + 1]!;
    while (k < changes.length && changes[k]!.t <= x) applyState(state, changes[k++]!);
    const dt = y - x;
    const onQuestion = !!question && x >= question[0] && y <= question[1];
    if (!state.focused) parts.unfocused += dt;
    else if (state.idle) parts.idle += dt;
    else if (onQuestion) parts.question += dt;
    else if (state.review) parts.changes += dt;
    else if (state.terminal) parts.terminal += dt;
    else if (state.code) parts.files += dt;
    else parts.other += dt;
    if (state.focused && !state.idle && state.code) parts.code += dt;
  }
  return parts;
}

// Splits one or more waiting intervals into exclusive away / read ahead / watch parts. The intervals are disjoint;
// integrate replays the state before each one, so a view or focus change from an earlier phase carries over.
function waitingParts(events: StudyEvent[], intervals: Array<[number, number]>): WaitingParts {
  const out: WaitingParts = { awayMs: 0, readAheadMs: 0, watchMs: 0 };
  for (const [from, to] of intervals) {
    if (to <= from) continue;
    const parts = integrate(events, from, to, null);
    const away = parts.unfocused + parts.idle;
    out.awayMs += away;
    out.readAheadMs += parts.code;
    out.watchMs += to - from - away - parts.code;
  }
  return out;
}

function readEvents(file: string): { events: StudyEvent[]; bundlePlan: BundlePlan | null } {
  const text = fs.readFileSync(file, "utf8");
  if (file.endsWith(".jsonl")) {
    const events = text
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const e = JSON.parse(line) as { t?: unknown; type?: unknown; data?: unknown };
        return { t: num(e.t) ?? 0, type: str(e.type) ?? "", data: (e.data && typeof e.data === "object" ? e.data : {}) as Data };
      });
    return { events, bundlePlan: null };
  }
  const bundle = JSON.parse(text) as { events?: unknown; plan?: BundlePlan };
  const events = Array.isArray(bundle.events)
    ? bundle.events.map((raw) => {
        const e = raw as { t?: unknown; type?: unknown; data?: unknown };
        return { t: num(e.t) ?? 0, type: str(e.type) ?? "", data: (e.data && typeof e.data === "object" ? e.data : {}) as Data };
      })
    : [];
  return { events, bundlePlan: bundle.plan ?? null };
}

function collectFiles(arg: string, out: string[]) {
  const st = fs.statSync(arg);
  if (!st.isDirectory()) {
    out.push(arg);
    return;
  }
  const entries = fs.readdirSync(arg, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) if (e.isDirectory()) collectFiles(path.join(arg, e.name), out);
  const logs = entries.filter((e) => e.isFile() && e.name.endsWith(".events.jsonl")).map((e) => e.name);
  const bases = new Set(logs.map((n) => n.slice(0, -".events.jsonl".length)));
  out.push(...logs.map((n) => path.join(arg, n)));
  // A bundle carries the same events; use it only when its event log is missing.
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith(".json")) continue;
    if (!bases.has(e.name.slice(0, -".json".length))) out.push(path.join(arg, e.name));
  }
}

function inputFiles(args: string[]): string[] {
  const out: string[] = [];
  for (const arg of args) collectFiles(arg, out);
  return out;
}

function fallbackId(file: string) {
  const base = path.basename(file).replace(/\.events\.jsonl$|\.json$/, "");
  const m = /^(.*)_(\d+)$/.exec(base);
  return m ? { participantId: m[1]!, studySeed: m[2]! } : { participantId: base, studySeed: "" };
}

export function budgetFromEvents(file: string, rawEvents: StudyEvent[], bundlePlan: BundlePlan | null = null): SessionBudget {
  // Stable chronological order; a restart appends to the same log.
  const events = rawEvents
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.t - b.e.t || a.i - b.i)
    .map((x) => x.e);
  const start = events.find((e) => e.type === "session_start");
  const fallback = fallbackId(file);
  const plan = bundlePlan ?? {};
  const participantId = str(start && dataOf(start).participantId) ?? str(plan.participantId) ?? fallback.participantId;
  const studySeed = str(start && dataOf(start).studySeed) ?? str(plan.studySeed) ?? fallback.studySeed;
  const group = num(start && dataOf(start).group) ?? num(plan.group) ?? null;
  const harnessVersion = start ? HARNESS_VERSION(dataOf(start)) : null;
  const finished = events.some((e) => e.type === "finish");
  const finish = [...events].reverse().find((e) => e.type === "finish");
  const end = finish ?? events.at(-1);
  const sessionMs = end && start ? Math.max(0, end.t - start.t) : 0;

  const features: FeatureBudget[] = [];
  const warnings: string[] = [];
  let oldReview = false;

  for (let si = 0; si < events.length; si++) {
    const trialStart = events[si]!;
    if (trialStart.type !== "trial_start" || isPractice(dataOf(trialStart))) continue;

    // The next trial_end before the next trial_start; a feature that never ended is left out.
    let ei = -1;
    for (let j = si + 1; j < events.length; j++) {
      if (events[j]!.type === "trial_start") break;
      if (events[j]!.type === "trial_end" && !isPractice(dataOf(events[j]!))) {
        ei = j;
        break;
      }
    }
    if (ei < 0) {
      warnings.push(`${String(dataOf(trialStart).story ?? "?")} (position ${String(dataOf(trialStart).position ?? "?")}): no trial_end, left out`);
      continue;
    }

    const trialEnd = events[ei]!;
    const between = (type: string) => {
      for (let j = si; j <= ei; j++) if (events[j]!.type === type) return events[j]!;
      return null;
    };
    const planShown = between("plan_shown");
    const planApproved = between("plan_approved");
    const reviewShown = between("review_shown");
    const stage1Submit = between("stage1_submit");
    const stage2Submit = between("stage2_submit");
    const probeShown = between("probe_shown");
    const feedbackShown = between("feedback_shown");
    const feedbackSubmit = between("feedback_submit");
    const finalShown = between("final_review_shown");
    const reviewed = between("reviewed");

    const story = str(dataOf(trialStart).story) ?? "?";
    const position = num(dataOf(trialStart).position) ?? 0;
    const missing = [
      !planApproved && "plan_approved",
      !reviewShown && "review_shown",
      !stage1Submit && "stage1_submit",
      !finalShown && "final_review_shown",
      !reviewed && "reviewed",
    ].filter(Boolean);
    if (missing.length) {
      warnings.push(`${story} (position ${position}): missing ${missing.join(", ")}, left out`);
      continue;
    }

    const planFrom = planShown?.t ?? trialStart.t;
    const reviewFrom = reviewShown!.t;
    const reviewTo = (stage2Submit ?? stage1Submit)!.t;
    const old = stage2Submit !== null;
    if (old) oldReview = true;
    const question: [number, number] | null = old ? [probeShown?.t ?? stage1Submit!.t, reviewTo] : null;

    const planMs = planApproved!.t - planFrom;
    const workingBeforeMs = reviewFrom - planApproved!.t;
    const reviewMs = reviewTo - reviewFrom;
    const feedbackMs = feedbackShown && feedbackSubmit ? feedbackSubmit.t - feedbackShown.t : 0;
    const regime = (str(dataOf(trialStart).regime) ?? "MILESTONE") as Regime;
    const variant = (str(dataOf(trialStart).variant) ?? "Correct") as Variant;
    const reviewAtEnd = regime === "BATCH";

    const finishTo = finalShown!.t;
    let workingAfterMs = 0;
    // After the end review of BATCH the agent is done; only a rejection makes it work again. The short close-out
    // (grading the code, writing the key) is not agent work and stays in otherMs.
    if (feedbackShown && feedbackSubmit) workingAfterMs = feedbackShown.t - reviewTo + (finishTo - feedbackSubmit.t);
    else if (!reviewAtEnd) workingAfterMs = finishTo - reviewTo;

    // The same intervals the budget calls waiting, split by what the participant did. Rejected features write a
    // message between the agent's question and its fix, so the wait after the review has two intervals.
    const afterIntervals: Array<[number, number]> = [];
    if (feedbackShown && feedbackSubmit) afterIntervals.push([reviewTo, feedbackShown.t], [feedbackSubmit.t, finishTo]);
    else if (!reviewAtEnd) afterIntervals.push([reviewTo, finishTo]);
    const waitingBefore = waitingParts(events, [[planApproved!.t, reviewFrom]]);
    const waitingAfter = waitingParts(events, afterIntervals);

    const totalMs = trialEnd.t - trialStart.t;
    const finalMs = reviewed!.t - finalShown!.t;
    const understandingMs = trialEnd.t - reviewed!.t;
    const otherMs = totalMs - (planMs + workingBeforeMs + workingAfterMs + reviewMs + feedbackMs + finalMs + understandingMs);

    const parts = integrate(events, reviewFrom, reviewTo, question);
    const final = integrate(events, finalShown!.t, reviewed!.t, null);
    const finalCodeMs = final.code;
    const finalOtherMs = finalMs - finalCodeMs;

    const decision =
      str(dataOf(stage2Submit ?? stage1Submit).finalDecision) ?? str(dataOf(stage1Submit).decision);
    const notable: string[] = [];
    const busyReview = parts.idle + parts.unfocused;
    if (reviewMs > 0 && busyReview / reviewMs >= 0.4) notable.push(`review ${Math.round((100 * busyReview) / reviewMs)} % idle/unfocused`);
    if (workingBeforeMs >= 10 * 60_000) notable.push(`long wait before review (${clock(workingBeforeMs)})`);
    if (planMs >= 5 * 60_000) notable.push(`long plan (${clock(planMs)})`);
    if (feedbackMs >= 5 * 60_000) notable.push(`long message (${clock(feedbackMs)})`);
    if (reviewMs < 10_000) notable.push(`very short review (${clock(reviewMs)})`);
    if (finalMs < 3_000 && totalMs > 60_000) notable.push(`final look ${clock(finalMs)}`);
    if (otherMs > Math.max(30_000, 0.02 * totalMs)) notable.push(`other ${clock(otherMs)}`);

    features.push({
      participantId,
      studySeed,
      harnessVersion,
      group,
      position,
      story,
      regime,
      variant,
      reviewAtEnd,
      decision,
      totalMs,
      planMs,
      workingBeforeMs,
      waitingBefore,
      workingAfterMs,
      waitingAfter,
      reviewMs,
      review: {
        codeMs: parts.changes + parts.files,
        questionMs: parts.question,
        changesViewMs: parts.changes,
        terminalMs: parts.terminal,
        filesMs: parts.files,
        idleMs: parts.idle,
        unfocusedMs: parts.unfocused,
        otherMs: parts.other,
      },
      feedbackMs,
      finalMs,
      finalCodeMs,
      finalOtherMs,
      understandingMs,
      otherMs,
      notable,
    });
  }

  return {
    file,
    participantId,
    studySeed,
    harnessVersion,
    group,
    finished,
    sessionMs,
    oldReview,
    features,
    warnings,
  };
}

function csvCell(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const COLUMNS = [
  "participant_id", "study_seed", "harness_version", "group", "position", "story", "regime", "variant",
  "review_at_end", "decision", "total_ms", "plan_ms", "working_before_ms",
  "wait_before_away_ms", "wait_before_read_ahead_ms", "wait_before_watch_ms",
  "working_after_ms", "wait_after_away_ms", "wait_after_read_ahead_ms", "wait_after_watch_ms", "review_ms",
  "review_code_ms", "review_question_ms", "review_changes_view_ms", "review_terminal_ms", "review_files_ms",
  "review_idle_ms", "review_unfocused_ms", "review_other_ms", "feedback_ms", "final_ms", "final_code_ms",
  "final_other_ms", "understanding_ms", "other_ms",
] as const;

function featureRow(f: FeatureBudget): unknown[] {
  return [
    f.participantId, f.studySeed, f.harnessVersion ?? "", f.group ?? "", f.position, f.story, f.regime, f.variant,
    f.reviewAtEnd ? "yes" : "no", f.decision ?? "", f.totalMs, f.planMs, f.workingBeforeMs,
    f.waitingBefore.awayMs, f.waitingBefore.readAheadMs, f.waitingBefore.watchMs,
    f.workingAfterMs, f.waitingAfter.awayMs, f.waitingAfter.readAheadMs, f.waitingAfter.watchMs, f.reviewMs,
    f.review.codeMs, f.review.questionMs, f.review.changesViewMs, f.review.terminalMs, f.review.filesMs,
    f.review.idleMs, f.review.unfocusedMs, f.review.otherMs, f.feedbackMs, f.finalMs, f.finalCodeMs, f.finalOtherMs,
    f.understandingMs, f.otherMs,
  ];
}

function printFeature(f: FeatureBudget) {
  const review = f.review;
  const line = [
    `  ${f.story.padEnd(4)} ${f.regime.padEnd(14)} pos ${String(f.position)}  ${f.variant.padEnd(7)}`,
    `total ${clock(f.totalMs)}`,
    `plan ${clock(f.planMs)}`,
    `work-before ${clock(f.workingBeforeMs)}`,
    `review ${clock(f.reviewMs)}`,
    `work-after ${clock(f.workingAfterMs)}`,
    `write ${clock(f.feedbackMs)}`,
    `final ${clock(f.finalMs)}`,
    `end ${clock(f.understandingMs)}`,
    `other ${clock(f.otherMs)}`,
  ].join(" | ");
  console.error(line);
  const waiting = (parts: WaitingParts) =>
    `away ${clock(parts.awayMs)}, read ahead ${clock(parts.readAheadMs)}, watch ${clock(parts.watchMs)}`;
  console.error(
    `       waiting: before ${clock(f.workingBeforeMs)} (${waiting(f.waitingBefore)})` +
      (f.workingAfterMs > 0 ? ` | after ${clock(f.workingAfterMs)} (${waiting(f.waitingAfter)})` : "") +
      `\n       review: code ${clock(review.codeMs)} (changes view ${clock(review.changesViewMs)}, files ${clock(review.filesMs)}), question ${clock(review.questionMs)}, terminal ${clock(review.terminalMs)}, idle ${clock(review.idleMs)}, unfocused ${clock(review.unfocusedMs)}, other ${clock(review.otherMs)}` +
      ` | final: code ${clock(f.finalCodeMs)}, other ${clock(f.finalOtherMs)}` +
      (f.notable.length ? ` | ! ${f.notable.join("; ")}` : ""),
  );
}

const SEGMENTS = [
  ["plan", (f: FeatureBudget) => f.planMs],
  ["working before review", (f: FeatureBudget) => f.workingBeforeMs],
  ["review at pause", (f: FeatureBudget) => f.reviewMs],
  ["  code (changes + file view)", (f: FeatureBudget) => f.review.codeMs],
  ["    changes view", (f: FeatureBudget) => f.review.changesViewMs],
  ["    files", (f: FeatureBudget) => f.review.filesMs],
  ["  pause question", (f: FeatureBudget) => f.review.questionMs],
  ["  terminal", (f: FeatureBudget) => f.review.terminalMs],
  ["  idle", (f: FeatureBudget) => f.review.idleMs],
  ["  unfocused", (f: FeatureBudget) => f.review.unfocusedMs],
  ["  review other", (f: FeatureBudget) => f.review.otherMs],
  ["working after review", (f: FeatureBudget) => f.workingAfterMs],
  ["writing (after reject)", (f: FeatureBudget) => f.feedbackMs],
  ["final look", (f: FeatureBudget) => f.finalMs],
  ["  code (changes or file view)", (f: FeatureBudget) => f.finalCodeMs],
  ["  other", (f: FeatureBudget) => f.finalOtherMs],
  ["end questions", (f: FeatureBudget) => f.understandingMs],
  ["other", (f: FeatureBudget) => f.otherMs],
] as const;

function printCondition(regime: Regime, features: FeatureBudget[]) {
  const xs = features.filter((f) => f.regime === regime);
  if (xs.length === 0) return;
  const note = regime === "BATCH" ? "review at the end, after all working time" : "review at the pause";
  console.error(`\n== ${regime} (${xs.length} feature${xs.length === 1 ? "" : "s"}; ${note})`);
  console.error("  segment                          median   share of total");
  for (const [label, value] of SEGMENTS) {
    const ms = xs.map(value);
    const share = ms.reduce((a, b) => a + b, 0) / xs.reduce((a, f) => a + f.totalMs, 0);
    const shown = label === "review at pause" && regime === "BATCH" ? "review at end" : label;
    console.error(`  ${shown.padEnd(32)} ${clock(median(ms)).padStart(6)}   ${pct(share).padStart(6)}`);
  }
  const ratios = xs
    .map((f) => {
      const waiting = f.workingBeforeMs + f.workingAfterMs;
      return waiting > 0 ? f.reviewMs / waiting : null;
    })
    .filter((x): x is number => x !== null);
  console.error(`  review : waiting           ${ratios.length ? median(ratios).toFixed(2) + " : 1" : "–"}`);
  const waits = [
    ["before", (f: FeatureBudget) => f.waitingBefore, (f: FeatureBudget) => f.workingBeforeMs],
    ["after", (f: FeatureBudget) => f.waitingAfter, (f: FeatureBudget) => f.workingAfterMs],
  ] as const;
  console.error("  use of waiting time        median   away   read ahead   watch");
  for (const [label, partsOf, totalOf] of waits) {
    const total = xs.reduce((sum, f) => sum + totalOf(f), 0);
    if (total === 0) continue;
    const away = xs.reduce((sum, f) => sum + partsOf(f).awayMs, 0);
    const readAhead = xs.reduce((sum, f) => sum + partsOf(f).readAheadMs, 0);
    const watch = xs.reduce((sum, f) => sum + partsOf(f).watchMs, 0);
    console.error(
      `  waiting ${label.padEnd(8)} ${clock(median(xs.map(totalOf))).padStart(6)}   ${pct(away / total).padStart(6)}   ${pct(readAhead / total).padStart(10)}   ${pct(watch / total).padStart(6)}`,
    );
  }
}

export function writeSummary(sessions: SessionBudget[]) {
  for (const s of sessions) {
    const version = s.harnessVersion ?? "unknown";
    const style = s.oldReview ? "old log: stage2 counted in review" : "current log";
    console.error(
      `\n=== ${s.participantId}_${s.studySeed}  harness ${version}  group ${s.group ?? "?"}  ` +
        `${s.features.length} features  ${clock(s.sessionMs)}  ${s.finished ? "finished" : "not finished"}  (${style})`,
    );
    for (const w of s.warnings) console.error(`  ! ${w}`);
    for (const f of s.features) printFeature(f);
  }
  const all = sessions.flatMap((s) => s.features);
  console.error(`\n=== Summary (${all.length} measured features from ${sessions.length} session${sessions.length === 1 ? "" : "s"})`);
  for (const regime of ["BATCH", "MILESTONE", "NON_MILESTONE"] as const) printCondition(regime, all);
  console.error(
    "\nShares are of the feature's total time (trial_start to trial_end). The review parts are exclusive " +
      "(unfocused, idle, pause question, changes view, terminal, files, other, in that order), so they add up to the " +
      "review; code is the sum of changes view and files, and final-look code is code on screen in either view. " +
      "The waiting parts are exclusive too and add up to each wait: away is unfocused or idle (idle after 30 s), " +
      "read ahead is focused, not idle and code on screen in the changes view or a file view (ui_diff_view; the " +
      "per-hunk review_window data is not kept during working), and watch is the rest, focused and not idle with no " +
      "code on screen. " +
      "other_ms is the leftover: trial_start to plan_shown, the BATCH close-out after an accept, and any gap " +
      "between logged boundaries. BATCH has no pause partway: its whole building time is before the review at the " +
      "end; after an accept working_after_ms is 0. In current logs the pause question has no separate window, so it " +
      "is not separated from changes view/files/other.",
  );
}

function main(args: string[]) {
  if (args.length === 0) {
    console.error("usage: npx tsx analysis/time-budget.ts EXPORT_DIR|FILE... > time-budget.csv");
    process.exit(1);
  }
  const sessions = inputFiles(args).map((file) => {
    const { events, bundlePlan } = readEvents(file);
    return budgetFromEvents(file, events, bundlePlan);
  });
  const features = sessions.flatMap((s) => s.features);
  if (features.length === 0) {
    console.error("no feature with a complete trial_start ... trial_end was found");
    process.exit(1);
  }
  console.log([COLUMNS.join(","), ...features.map((f) => featureRow(f).map(csvCell).join(","))].join("\n"));
  writeSummary(sessions);
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(path.resolve(entry)).href) main(process.argv.slice(2));
