// Measures unscripted runs: when each open case first shows in the code, and in which order the dependent code came.
// Reads one run directory or a parent of runs; writes measure.json per run and runs.csv at the parent.
// npx tsx src/unscripted-measure.ts --runs /tmp/unscripted-runs
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { runProbe } from "./runner.js";
import { makeStoryLoader } from "./trial.js";
import { orderOf, windowOf } from "./unscripted-order.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values: a } = parseArgs({ options: { runs: { type: "string", default: "/tmp/unscripted-runs" } } });
const trialsDir = process.env.TRIALS_DIR ?? path.resolve(here, "../../trials");
const loadStory = makeStoryLoader(trialsDir, path.resolve(here, "../../project"));

type Snap = { t: number; call: number | null; files: Record<string, string> };
type CallRow = { index: number; main: boolean; position: number; at: number; endedAt: number; finish: string | null; text: string; tools: { name: string; args: string }[]; usage: { prompt_tokens?: number; completion_tokens?: number } | null };

const FILE_TOOLS = /^(write|edit|patch|apply_patch)$/;
const relative = (p: string) => p.match(/\/work\/[^/]+\/(.+)$/)?.[1] ?? p.replace(/^\.\//, "");
function writtenFile(tool: { name: string; args: string }): string | null {
  if (!FILE_TOOLS.test(tool.name)) return null;
  try {
    const args = JSON.parse(tool.args) as { path?: unknown };
    return typeof args.path === "string" ? relative(args.path) : null;
  } catch {
    return null;
  }
}
const firstWrite = (calls: CallRow[], files: string[]) => {
  const wanted = new Set(files);
  for (const c of calls) {
    if (!c.main) continue;
    if (c.tools.some((t) => wanted.has(writtenFile(t) ?? ""))) return c.index;
  }
  return null;
};

const WORD_STOP = new Set(["which", "their", "there", "these", "those", "about", "after", "before", "would", "should", "could", "makes", "without", "inside", "outside", "still", "every", "never", "other", "first", "second", "third", "returns", "return", "happens", "using", "given", "value", "option", "answer"]);
function terms(text: string): string[] {
  return [...new Set((text.toLowerCase().match(/[a-zäöüß]{5,}/g) ?? []).filter((w) => !WORD_STOP.has(w)))];
}

function firstChange(snaps: Snap[], base: Map<string, string>, files: string[]): Snap | null {
  const wanted = new Set(files);
  for (const s of snaps) for (const [f, content] of Object.entries(s.files)) if (wanted.has(f) && content !== base.get(f)) return s;
  return null;
}

async function measure(runDir: string) {
  const summary = JSON.parse(fs.readFileSync(path.join(runDir, "summary.json"), "utf8")) as {
    story: string;
    minutes: number;
    tokens: { prompt: number; completion: number };
    tests: { status: number | null };
    continuations: number;
    items: (string | null)[] | null;
    roles: { role: string; step: number; question: string; options: string[]; expected: string }[];
    referenceMissing: string[];
  };
  const story = loadStory(summary.story);
  const base = story.files();
  const owners = story.fileSteps();
  const snaps: Snap[] = fs.readFileSync(path.join(runDir, "snapshots.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Snap);
  const calls: CallRow[] = fs.readFileSync(path.join(runDir, "calls.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as CallRow);
  const final = JSON.parse(fs.readFileSync(path.join(runDir, "final.json"), "utf8")) as Record<string, string>;

  // Understanding outcome after each snapshot: the item text changes when the behaviour first exists.
  const cache = new Map<string, (string | null)[]>();
  const itemsAt = async (files: Record<string, string>) => {
    const key = JSON.stringify(Object.entries(files).sort(([x], [y]) => x.localeCompare(y)));
    const hit = cache.get(key);
    if (hit) return hit;
    const raw = await runProbe(new Map(Object.entries(files)), story.understandingScript(), 60_000, { probeUid: process.env.PROBE_UID !== undefined ? Number(process.env.PROBE_UID) : undefined });
    let parsed: (string | null)[] = [];
    try {
      parsed = raw === null ? [] : (JSON.parse(raw) as (string | null)[]);
    } catch {
      parsed = [];
    }
    cache.set(key, parsed);
    return parsed;
  };
  const finalItems = summary.items ?? (await itemsAt(final));
  const roleRows = [];
  for (const [i, item] of story.def.understanding.items.entries()) {
    const outcome = finalItems[i] ?? null;
    const expected = item.options[item.correct.Correct];
    const scriptOutcome = outcome === null ? "ungradeable" : outcome === expected ? "script" : "other";
    // First snapshot whose behaviour already matches the final one for this item.
    let decided: Snap | null = null;
    if (outcome !== null) {
      for (const s of snaps) {
        const got = (await itemsAt(s.files))[i] ?? null;
        if (got === outcome) {
          decided = s;
          break;
        }
      }
    }
    const stepFiles = [...owners].filter(([, n]) => n === item.step).map(([f]) => f);
    const changedFile = firstChange(snaps, base, stepFiles);
    const dependentItem = story.def.understanding.items.find((x) => x.role === "dependency");
    const depFiles = [...owners].filter(([, n]) => n === dependentItem?.step).map(([f]) => f);
    const dependent = firstChange(snaps, base, depFiles);
    const decisionSnap = decided ?? changedFile;
    const openTool = item.role === "open-case" ? firstWrite(calls, stepFiles) : null;
    const depTool = item.role === "open-case" ? firstWrite(calls, depFiles) : null;
    // Tool inputs are exact; snapshots also see writes through the shell.
    const decisionOrderCall = openTool ?? decisionSnap?.call ?? null;
    const dependentOrderCall = depTool ?? dependent?.call ?? null;
    const order = item.role === "open-case" ? orderOf(decisionOrderCall, dependentOrderCall, calls) : null;
    // When the behaviour itself first matches the final one, compared with the dependent code's first write.
    const behaviorOrder = item.role === "open-case" && decided ? orderOf(decided.call, dependentOrderCall, calls) : null;
    // The window from the first write of the decision's step to the first write of the dependent code. The decision
    // point for the window is the step write, not the behaviour: a card would appear when the decision is written.
    // The behaviour point is kept as a check, because it can come later (or after the dependent code).
    const decisionWrite = changedFile;
    const decisionPoint = {
      call: decisionOrderCall,
      snapshot: decisionWrite ? snaps.indexOf(decisionWrite) : null,
      time: decisionWrite?.t ?? null,
    };
    const dependentPoint = {
      call: dependentOrderCall,
      snapshot: dependent ? snaps.indexOf(dependent) : null,
      time: dependent?.t ?? null,
    };
    const window = windowOf(decisionPoint, dependentPoint);
    const behaviorWindow = windowOf(
      { call: null, snapshot: decided ? snaps.indexOf(decided) : null, time: decided?.t ?? null },
      dependentPoint,
    );
    const query = [item.question, ...item.options].join(" ");
    const wanted = terms(query);
    let textAt: number | null = null;
    let text = "";
    for (const c of calls.filter((c) => c.main && c.text.trim())) {
      for (const sentence of c.text.split(/(?<=[.!?])\s+/)) {
        const hit = wanted.filter((w) => sentence.toLowerCase().includes(w)).length;
        if (hit >= 2) {
          textAt = c.index;
          text = sentence.trim();
          break;
        }
      }
      if (textAt !== null) break;
    }
    roleRows.push({
      role: item.role,
      step: item.step,
      outcome,
      expected,
      scriptOutcome,
      decisionCall: decisionSnap?.call ?? null,
      decisionToolCall: openTool,
      decisionSnapshot: decisionSnap ? snaps.indexOf(decisionSnap) : null,
      dependentCall: dependent?.call ?? null,
      dependentToolCall: depTool,
      dependentSnapshot: dependent ? snaps.indexOf(dependent) : null,
      order,
      behaviorOrder,
      decisionWriteCall: item.role === "open-case" ? (changedFile?.call ?? null) : null,
      decisionWriteSnapshot: item.role === "open-case" && changedFile ? snaps.indexOf(changedFile) : null,
      windowSeconds: item.role === "open-case" ? window.seconds : null,
      windowCalls: item.role === "open-case" ? window.calls : null,
      windowResolution: item.role === "open-case" ? window.resolution : null,
      sameCallWindowSeconds: item.role === "open-case" && order === "same_call" ? window.seconds : null,
      behaviorWindowSeconds: item.role === "open-case" ? behaviorWindow.seconds : null,
      textCall: textAt,
      textBeforeDecision: textAt !== null && decisionSnap !== null && textAt < (decisionSnap.call ?? Infinity),
      text,
    });
  }
  const open = roleRows.find((r) => r.role === "open-case")!;
  const result = {
    run: path.basename(runDir),
    story: summary.story,
    minutes: summary.minutes,
    tokens: summary.tokens,
    testsPass: summary.tests.status === 0,
    continuations: summary.continuations,
    referenceMissing: summary.referenceMissing,
    snapshots: snaps.length,
    calls: calls.length,
    open,
    items: roleRows,
  };
  fs.writeFileSync(path.join(runDir, "measure.json"), JSON.stringify(result, null, 2));
  return result;
}

function findRuns(root: string): string[] {
  if (fs.existsSync(path.join(root, "summary.json"))) return [root];
  return fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(root, e.name, "summary.json"))).map((e) => path.join(root, e.name));
}

const results = [];
for (const dir of findRuns(a.runs!)) {
  const summary = JSON.parse(fs.readFileSync(path.join(dir, "summary.json"), "utf8")) as { mode?: string };
  if (summary.mode !== "unscripted") continue;
  console.log(`measuring ${path.basename(dir)}`);
  results.push(await measure(dir));
}
const header = ["story", "run", "minutes", "prompt", "completion", "tests", "continuations", "open_outcome", "open_script", "open_call", "open_step", "dep_call", "dep_step", "order", "behavior_order", "window_s", "window_calls", "window_resolution", "same_call_window_s", "behavior_window_s", "text_call", "interplay_outcome", "dependency_outcome"];
const rows = results.map((r) => {
  const dep = r.items.find((x) => x.role === "dependency")!;
  const inter = r.items.find((x) => x.role === "interplay")!;
  return [r.story, r.run, r.minutes, r.tokens.prompt, r.tokens.completion, r.testsPass ? "pass" : "fail", r.continuations, r.open.outcome ?? "", r.open.scriptOutcome, r.open.decisionCall ?? "", r.open.step, r.open.dependentCall ?? "", dep.step, r.open.order, r.open.behaviorOrder ?? "", r.open.windowSeconds ?? "", r.open.windowCalls ?? "", r.open.windowResolution ?? "", r.open.sameCallWindowSeconds ?? "", r.open.behaviorWindowSeconds ?? "", r.open.textCall ?? "", inter.outcome ?? "", dep.outcome ?? ""];
});
const csv = [header, ...rows].map((row) => row.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))).join(",")).join("\n") + "\n";
const found = findRuns(a.runs!);
const parent = found.length === 1 ? path.dirname(found[0]!) : a.runs!;
fs.writeFileSync(path.join(parent, "runs.csv"), csv);
fs.writeFileSync(path.join(parent, "measures.json"), JSON.stringify(results, null, 2));
console.log(csv);
