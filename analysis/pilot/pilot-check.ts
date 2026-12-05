// The pilot's checks on its exports: session length, how hard each understanding item is, whether the premise holds
// (the open-case item without a pause at the critical point), fatigue over the session, and how long people stay
// without input, to check the limits of "Are you still there?" (STUDY_AFK_WARN_MIN).
//
// Usage: npx tsx analysis/pilot/pilot-check.ts EXPORT_DIR
// Reads EXPORT_DIR/trials.csv and EXPORT_DIR/*.events.jsonl. The practice feature is not in trials.csv, so the item
// table has the six measured features; the inactivity table covers the whole session.
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("usage: pilot-check.ts EXPORT_DIR");
const REGIMES = ["BATCH", "MILESTONE", "NON_MILESTONE"];

type Event = { t: number; type: string; data: Record<string, unknown> };
const logs = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".events.jsonl"))
  .map((f) => ({ file: f, events: fs.readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Event) }));

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? NaN : s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
const min = (ms: number) => (ms / 60000).toFixed(1);

console.log("== Sessions (minutes from start to Finish)");
for (const { file, events } of logs) {
  const start = events.find((e) => e.type === "session_start");
  const end = events.find((e) => e.type === "finish") ?? events.find((e) => e.type === "session_abandoned");
  console.log(`  ${file.padEnd(28)} ${start && end ? min(end.t - start.t) : "?"}${end?.type === "session_abandoned" ? `  abandoned (${end.data.reason})` : ""}`);
}

const csv = path.join(dir, "trials.csv");
if (fs.existsSync(csv)) {
  const [head, ...lines] = fs.readFileSync(csv, "utf8").trim().split("\n");
  const cols = head!.split(",");
  const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])) as Record<string, string>);
  const nItems = cols.filter((c) => /^u\d+_correct$/.test(c)).length;
  type Item = { story: string; k: number; role: string; regime: string; position: number; correct: boolean; confidence: number; ms: number };
  // An answer its script could not grade is empty in the CSV: missing, not wrong.
  const items: Item[] = rows.flatMap((r) =>
    Array.from({ length: nItems }, (_, i) => ({
      story: r.story!, k: i + 1, role: r[`u${i + 1}_role`]!, regime: r.regime!, position: Number(r.position),
      graded: r[`u${i + 1}_correct`] !== "", correct: r[`u${i + 1}_correct`] === "true",
      confidence: Number(r[`u${i + 1}_confidence`]), ms: Number(r[`u${i + 1}_ms`]),
    })).filter((x) => x.graded),
  );
  const ungraded = rows.length * nItems - items.length;
  if (ungraded > 0) console.log(`\n${ungraded} answer(s) could not be graded on the code as played (left out below)`);
  const pct = (xs: Item[]) => `${Math.round((100 * xs.filter((x) => x.correct).length) / xs.length)} %`.padStart(5);
  console.log(`\n== Items (${new Set(rows.map((r) => r.participant_id)).size} people, ${rows.length} trials)`);
  console.log("  story item role        n  correct  confidence  median s");
  for (const story of [...new Set(items.map((x) => x.story))].sort())
    for (let k = 1; k <= nItems; k++) {
      const xs = items.filter((x) => x.story === story && x.k === k);
      const right = xs.filter((x) => x.correct).length;
      const flag = xs.length >= 3 && (right === 0 || right === xs.length) ? `  ← ${right === 0 ? "nobody" : "everyone"} right` : "";
      const conf = Math.round(xs.reduce((a, x) => a + x.confidence, 0) / xs.length);
      console.log(`  ${story}   ${k}    ${xs[0]!.role.padEnd(10)} ${String(xs.length).padStart(2)}  ${pct(xs)}    ${String(conf).padStart(3)} %     ${(median(xs.map((x) => x.ms)) / 1000).toFixed(0).padStart(4)}${flag}`);
    }
  console.log("\n  By role and regime (share correct):");
  console.log(`  ${"role".padEnd(10)} ${REGIMES.map((r) => r.padStart(14)).join("")}`);
  for (const role of [...new Set(items.map((x) => x.role))])
    console.log(`  ${role.padEnd(10)} ${REGIMES.map((g) => { const xs = items.filter((x) => x.role === role && x.regime === g); return (xs.length ? `${pct(xs)} (${xs.length})` : "–").padStart(14); }).join("")}`);

  // The premise, for a question about the critical point: without the key (BATCH and NON_MILESTONE), not almost
  // everyone answers it correctly. Go on below 90 % overall; 90 % or more means there is nothing for the key to add.
  const premise = (role: string, what: string, verdict: string) => {
    console.log(`\n== Premise: ${what} without the key (BATCH + NON_MILESTONE)`);
    const noKey = items.filter((x) => x.role === role && (x.regime === "BATCH" || x.regime === "NON_MILESTONE"));
    if (noKey.length === 0) {
      console.log(`  no graded ${role} answers in BATCH or NON_MILESTONE`);
      return;
    }
    const tooEasy: string[] = [];
    console.log("  story  n  correct");
    for (const story of [...new Set(noKey.map((x) => x.story))].sort()) {
      const xs = noKey.filter((x) => x.story === story);
      const right = xs.filter((x) => x.correct).length;
      if (right === xs.length) tooEasy.push(story);
      console.log(`  ${story}   ${String(xs.length).padStart(2)}  ${pct(xs)} (${right}/${xs.length})${right === xs.length ? "  ← everyone right: too easy" : ""}`);
    }
    const right = noKey.filter((x) => x.correct).length;
    console.log(`  overall ${right}/${noKey.length} = ${Math.round((100 * right) / noKey.length)} %`);
    if (right / noKey.length >= 0.9) console.log(`  Verdict: premise not met (overall >= 90 %): ${verdict}`);
    else console.log("  Verdict: go on (overall < 90 %).");
    if (tooEasy.length) console.log(`  Too easy (everyone right): ${tooEasy.join(", ")} - revise the item or the material it asks about.`);
  };
  premise("open-case", "the critical-point item", "the material is too easy, make the open case harder before the main study.");
  premise("dependency", "the builds-on item", "the code after the critical point is understood without the key; there is nothing for the key to add.");

  // A rough fatigue curve: understanding answers over the six measured positions.
  console.log("\n== Correct by position (rough fatigue curve, all graded items)");
  console.log("  position  n  correct");
  for (let position = 1; position <= 6; position++) {
    const xs = items.filter((x) => x.position === position);
    if (xs.length) console.log(`  ${String(position).padStart(8)}  ${String(xs.length).padStart(2)}  ${pct(xs)}`);
  }
}

// Length of a measured feature, from trial_start to trial_end (the practice feature is left out).
const featureMs: { regime: string; ms: number }[] = [];
for (const { events } of logs) {
  let start: { t: number; regime: string } | null = null;
  for (const e of events) {
    const practice = e.data.practice === true;
    if (e.type === "trial_start" && !practice) start = { t: e.t, regime: String(e.data.regime) };
    else if (e.type === "trial_end" && !practice && start) {
      featureMs.push({ regime: start.regime, ms: e.t - start.t });
      start = null;
    }
  }
}
console.log("\n== Length of a measured feature (minutes, trial_start to trial_end)");
if (featureMs.length === 0) console.log("  no trial_start/trial_end pairs in the events");
else {
  console.log(`  all: ${min(median(featureMs.map((x) => x.ms)))} min (${featureMs.length} features)`);
  for (const g of REGIMES) {
    const ms = featureMs.filter((x) => x.regime === g).map((x) => x.ms);
    if (ms.length) console.log(`  ${g.padEnd(14)} ${min(median(ms)).padStart(4)} min (${ms.length})`);
  }
}

// Stretches without input while the participant is to act. The client reports `idle` after 30 s without input and
// again at the next input, so a stretch runs from 30 s before the first report to the second. Like the watchdog, it
// counts from the start of the page it ends on (a *_shown event, the start, or the end of the final review), and not
// while the agent works.
const PAGE_START = (type: string) => type.endsWith("_shown") || type === "session_start" || type === "reviewed" || type === "stage1_submit";
type Stretch = { phase: string; ms: number };
const stretches: Stretch[] = [];
let prompts = 0;
for (const { events } of logs) {
  let pageStart = 0;
  let idleSince: number | null = null;
  for (const e of events) {
    if (PAGE_START(e.type)) pageStart = e.t;
    if (e.type === "afk_prompt") prompts++;
    if (e.type !== "ui_idle") continue;
    if (e.data.idle === true) idleSince = e.t - 30000;
    else if (idleSince !== null) {
      const phase = String(e.data.phase);
      if (phase !== "working") stretches.push({ phase, ms: e.t - Math.max(idleSince, pageStart) });
      idleSince = null;
    }
  }
}
console.log(`\n== Without input, while the participant is to act ("Are you still there?" shown ${prompts}×)`);
console.log("  phase          stretches ≥ 1 min  ≥ 5 min  ≥ 10 min  longest (min)");
for (const phase of [...new Set(stretches.map((s) => s.phase))].sort()) {
  const ms = stretches.filter((s) => s.phase === phase).map((s) => s.ms);
  const n = (limit: number) => String(ms.filter((m) => m >= limit * 60000).length).padStart(8);
  console.log(`  ${phase.padEnd(14)} ${n(1).padStart(18)} ${n(5)} ${n(10)}  ${min(Math.max(...ms)).padStart(12)}`);
}
