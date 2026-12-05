// Plays one story with a real model but without the Drehbuch: no review tool, no pause, no step checks.
// The participant's request and the public plan stay as in the study, so only the procedure is missing.
// LIVE_API_KEY=... npx tsx src/unscripted-run.ts --story US4 --model deepseek-v4.1-flash
// Runs are isolated like live-run.ts (SANDBOX_UID, PROBE_UID, OPENCODE_BIN); the agent then cannot read the trials.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { OpencodeHost } from "./agent.js";
import { parseChunks, threadKey } from "./calls.js";
import { LiveEndpoint } from "./live.js";
import { runProbe } from "./runner.js";
import { makeStoryLoader } from "./trial.js";
import { chownTree } from "./sandbox.js";
import { createTrialWorkspace, headCommit, readWorkspace } from "./workspace.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values: a } = parseArgs({
  options: {
    story: { type: "string", default: "US1" },
    model: { type: "string", default: "deepseek-v4.1-flash" },
    upstream: { type: "string", default: "https://opencode.ai/zen/go/v1" },
    out: { type: "string", default: "/tmp/unscripted-runs" },
    // first of four loopback ports; parallel runs need different ones
    ports: { type: "string", default: "4890" },
    // user-style continuations when the agent stopped before the feature does anything
    continuations: { type: "string", default: "2" },
  },
});
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = path.join(a.out!, `${a.story}-unscripted-${stamp}-${a.ports}`);
fs.mkdirSync(out, { recursive: true, mode: 0o700 });
const port = Number(a.ports);
const maxContinuations = Number(a.continuations);

const trialsDir = process.env.TRIALS_DIR ?? path.resolve(here, "../../trials");
const loadStory = makeStoryLoader(trialsDir, path.resolve(here, "../../project"));
const story = loadStory(a.story!);

const events: { t: number; type: string; data: unknown }[] = [];
const stampEvent = (type: string, data: unknown) => {
  const e = { t: Date.now(), type, data };
  events.push(e);
  fs.appendFileSync(path.join(out, "events.jsonl"), JSON.stringify(e) + "\n");
  if (/^(live_|unscripted_|agent_turn|trial_start)/.test(type)) console.log(type, JSON.stringify(data).slice(0, 220));
};
const endpoint = new LiveEndpoint({ upstream: a.upstream!, apiKey: process.env.LIVE_API_KEY, model: a.model!, log: stampEvent });
await endpoint.listen(port + 2);
const uid = process.env.SANDBOX_UID !== undefined ? Number(process.env.SANDBOX_UID) : undefined;
const sandbox = { uid, gid: uid, probeUid: process.env.PROBE_UID !== undefined ? Number(process.env.PROBE_UID) : undefined };
if (uid === undefined) console.warn("SANDBOX_UID not set: the agent runs as this user and can read the trials (reference code, scripts)");

// The agent sees only this box, outside the run directory: the logs and snapshots stay unreadable to it.
// The parent is traversable but not listable, and the box is removed when the run ends, so runs cannot read each other.
const boxRoot = path.join(os.tmpdir(), "unscripted-boxes");
fs.mkdirSync(boxRoot, { recursive: true, mode: 0o711 });
fs.chmodSync(boxRoot, 0o711);
const box = path.join(boxRoot, `${stamp}-${a.ports}`);
fs.mkdirSync(box, { recursive: true, mode: 0o700 });
chownTree(box, sandbox);
const dir = createTrialWorkspace(path.join(box, "work"), `00-${story.def.id}`, story.files(), sandbox);
const base = headCommit(dir, sandbox);
const mainThread = threadKey({ messages: [{ role: "user", content: story.brief }], tools: [{}] }, dir);
const publicPlan = story.publicPlan;
endpoint.load({ workspaceDir: dir, mainThread, drehbuch: "", scripted: false, publicPlan, leaks: [], steps: story.def.steps.map((s) => s.summary), trial: 1, planDeadlineMs: 0 });
const loadAt = Date.now();

const agent = await new OpencodeHost({
  bin: process.env.OPENCODE_BIN ?? path.resolve(here, "../../../node_modules/.bin/opencode"),
  port: port + 1,
  home: path.join(box, "home"),
  sandbox,
  log: stampEvent,
  live: { url: `http://127.0.0.1:${port + 2}/v1`, model: a.model! },
}).start();

// ---------------------------------------------------------------------------------------------------------------
// Snapshots: poll the workspace while the agent works, so a decision can be placed at the tool call that made it.
// This also catches files written through the shell, which a replay of write/edit calls would miss.
const SKIP = new Set([".git", "node_modules", ".next"]);
function scan(root: string, rel = ""): Map<string, string> {
  const files = new Map<string, string>();
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
  } catch {
    return files;
  }
  for (const e of entries) {
    if (SKIP.has(e.name)) continue;
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) for (const [k, v] of scan(root, p)) files.set(k, v);
    else if (e.isFile()) {
      try {
        if (fs.statSync(path.join(root, p)).size <= 512_000) files.set(p, fs.readFileSync(path.join(root, p), "utf8"));
      } catch {
        /* file vanished */
      }
    }
  }
  return files;
}
const fingerprint = (files: Map<string, string>) => JSON.stringify([...files].sort(([x], [y]) => x.localeCompare(y)));
let lastPrint = fingerprint(scan(dir));
let snapshots = 0;
const snapshotsFile = path.join(out, "snapshots.jsonl");
fs.writeFileSync(snapshotsFile, "");
const snap = () => {
  const files = scan(dir);
  const print = fingerprint(files);
  if (print === lastPrint) return;
  lastPrint = print;
  const t = Date.now();
  // The write happens after the model response, so the call that made it is the last one that had ended.
  const ended = endpoint.calls().map((c) => ({ index: c.index, end: loadAt + c.at + (c.chunks.at(-1)?.t ?? 0) })).filter((c) => c.end <= t);
  const call = ended.at(-1)?.index ?? endpoint.calls().at(-1)?.index ?? null;
  const row = { t, call, files: Object.fromEntries(files) };
  fs.appendFileSync(snapshotsFile, JSON.stringify(row) + "\n");
  snapshots++;
};
const watcher = setInterval(snap, 150);

// ---------------------------------------------------------------------------------------------------------------
async function understandingNow(): Promise<(string | null)[]> {
  const raw = await runProbe(readWorkspace(dir, sandbox), story.understandingScript(), 60_000, sandbox);
  try {
    return raw === null ? [] : (JSON.parse(raw) as (string | null)[]);
  } catch {
    return [];
  }
}

const started = Date.now();
const turns: { agent: string; text: string; ms: number; at: number }[] = [];
const runTurn = async (text: string, agentName: "plan" | "build") => {
  const t = Date.now();
  await agent.runTurn(sessionId, text, agentName);
  turns.push({ agent: agentName, text, ms: Date.now() - t, at: t });
  stampEvent("agent_turn", { trial: 1, agent: agentName, text, ms: Date.now() - t, outcome: "done" });
};
let sessionId = "";
try {
  const s = await agent.startSession({ dir, title: story.def.title, agent: "plan" });
  sessionId = s.id;
  stampEvent("unscripted_start", { story: story.def.id, model: a.model, dir, sessionId });
  await runTurn(story.brief, "plan");
  endpoint.endPlanning();
  // The participant approves the public plan; from here the agent works without a script.
  // A request that never reached the model (a dropped connection) is sent once more, as a user would.
  const answered = (from: number) => endpoint.calls().slice(from).some((c) => c.thread === mainThread && c.status === 200 && parseChunks(c.chunks).finish !== null);
  const buildTurn = async (text: string) => {
    for (let attempt = 1; ; attempt++) {
      const from = endpoint.calls().length;
      await runTurn(text, "build");
      if (answered(from)) return;
      stampEvent("unscripted_retry", { trial: 1, attempt, text });
      if (attempt >= 3) return;
      await new Promise((r) => setTimeout(r, 2_000));
    }
  };
  await buildTurn("The plan looks good. Go ahead.");
  let continuations = 0;
  while (continuations < maxContinuations) {
    // A user would ask to go on only while the feature is visibly unfinished. A missing planned file is that sign;
    // an ungradeable probe alone is not, since the agent may use another API (that is itself a result).
    const now = readWorkspace(dir, sandbox);
    const missing = [...story.fileSteps().keys()].filter((f) => now.get(f) === undefined || now.get(f) === story.files().get(f));
    if (missing.length === 0) break;
    const items = await understandingNow();
    continuations++;
    stampEvent("unscripted_continue", { trial: 1, attempt: continuations, missing, items });
    await buildTurn("Please continue and finish the feature.");
  }
  snap();
  const files = readWorkspace(dir, sandbox);
  const raw = await runProbe(files, story.understandingScript(), 60_000, sandbox);
  const probes = await Promise.all(story.def.probes.map(async (p) => ({ step: p.step, printed: await runProbe(files, story.probeScript(p), undefined, sandbox), expected: p.expected })));
  const tests = spawnSync("node", ["--test", "test/**/*.test.ts"], { cwd: dir, encoding: "utf8", timeout: 180_000 });
  const calls = endpoint.calls().map((c) => {
    const p = parseChunks(c.chunks);
    return {
      index: c.index,
      thread: c.thread,
      main: c.thread === mainThread,
      position: c.position,
      at: loadAt + c.at,
      endedAt: loadAt + c.at + (c.chunks.at(-1)?.t ?? 0),
      status: c.status,
      ms: c.chunks.at(-1)?.t ?? null,
      finish: p.finish ?? null,
      text: p.text,
      textDropped: c.textDropped ?? false,
      tools: p.tools.map((t) => ({ name: t.name, args: t.args })),
      usage: p.usage ?? null,
    };
  });
  fs.writeFileSync(path.join(out, "calls.jsonl"), calls.map((c) => JSON.stringify(c)).join("\n") + "\n");
  const tokens = calls.reduce((n, c) => {
    const u = c.usage as { prompt_tokens?: number; completion_tokens?: number } | null;
    return { prompt: n.prompt + (u?.prompt_tokens ?? 0), completion: n.completion + (u?.completion_tokens ?? 0) };
  }, { prompt: 0, completion: 0 });
  const summary = {
    story: story.def.id,
    mode: "unscripted",
    model: a.model,
    minutes: +((Date.now() - started) / 60000).toFixed(1),
    continuations: turns.filter((t) => t.text.startsWith("Please continue")).length,
    turns,
    snapshots,
    calls: calls.length,
    tokens,
    tests: { status: tests.status, output: (tests.stdout ?? "").slice(-4000) },
    understanding: raw,
    items: (() => {
      try {
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    })(),
    roles: story.def.understanding.items.map((it) => ({ role: it.role, step: it.step, question: it.question, options: it.options, correct: it.correct, expected: it.options[it.correct.Correct] })),
    probes,
    base,
    workspaceDir: dir,
    files: [...files.keys()],
    referenceMissing: [...story.fileSteps().keys()].filter((f) => files.get(f) === undefined || files.get(f) === story.files().get(f)),
  };
  fs.writeFileSync(path.join(out, "final.json"), JSON.stringify(Object.fromEntries(files), null, 1));
  fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 2));
  console.log("\n" + JSON.stringify(summary, null, 2) + `\n\nKept in ${out}`);
} finally {
  clearInterval(watcher);
  snap();
  agent.close();
  endpoint.close();
  fs.rmSync(box, { recursive: true, force: true });
}
process.exit(0);
