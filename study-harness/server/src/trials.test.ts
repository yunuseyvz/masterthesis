import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { changedLines } from "./lines.js";
import { loadReference } from "./reference.js";
import { runProbe, runTests } from "./runner.js";
import { projectDir, trialsDir } from "./test-paths.js";
import { loadStory } from "./trial.js";

const load = (id: string) => loadStory(trialsDir, projectDir, id);
const ALL = ["US0", "US1", "US2", "US3", "US4", "US5", "US6"];

describe.each(ALL)("trial %s", (id) => {
  const story = load(id);
  const ref = loadReference(story);
  const flawedDiffers = id !== "US0";

  it("the reference has the flaw exactly from the flaw step on (a Flawed folder of its own there)", () => {
    const own = [1, 2, 3, 4].filter((n) => fs.existsSync(path.join(story.dir, "reference", "Flawed", `step${n}`)));
    if (story.flawStep === null) expect(own).toEqual([]);
    else {
      expect(own[0]).toBe(story.flawStep);
      expect(ref.step("Flawed", story.flawStep)).not.toEqual(ref.step("Correct", story.flawStep));
    }
  });

  // The agent writes its tests after the flaw and may catch it (then it fixes the code), so only the Correct
  // variant must pass them.
  it("the visible tests pass in the Correct variant", async () => {
    const r = await runTests(ref.workspaceAt("Correct", 4), story.def.testFile);
    expect(r.passed).toBe(r.tests.length);
    expect(r.passed).toBeGreaterThan(0);
    expect(r.failed).toBe(0);
  });

  // The behaviour question is graded when it is asked: after a pause, only the steps up to the paused one exist.
  it("each probe prints its expected answer on the code after its own step and on the finished code, in both variants", async () => {
    for (const probe of story.def.probes) {
      for (const v of ["Correct", "Flawed"] as const) {
        expect(await runProbe(ref.workspaceAt(v, probe.step), story.probeScript(probe)), `probe ${probe.step} ${v}`).toBe(probe.expected[v]);
        expect(await runProbe(ref.workspaceAt(v, 4), story.probeScript(probe)), `probe ${probe.step} ${v}, finished`).toBe(probe.expected[v]);
      }
      expect(probe.expected.Correct !== probe.expected.Flawed).toBe(probe.step === story.flawStep);
    }
  });

  it("probe options contain both expected answers and understanding answers are well-formed", () => {
    for (const { options, expected } of story.def.probes) {
      expect(options).toContain(expected.Correct);
      expect(options).toContain(expected.Flawed);
      expect(new Set(options).size).toBe(4);
    }
    const items = story.def.understanding.items;
    const probeQuestions = story.def.probes.map((p) => p.question);
    for (const it of items) {
      expect(new Set(it.options).size).toBe(4);
      expect(probeQuestions).not.toContain(it.question); // the understanding items must not repeat a pause question
    }
    // no understanding item depends on the defect: that is the flaw check's job
    for (const it of items) expect(it.correct.Correct, `${it.role} item`).toBe(it.correct.Flawed);
  });

  it("the flaw check prints each variant's expected outcome on the finished code, and they differ", async () => {
    const check = story.def.flawCheck;
    if (!flawedDiffers) return expect(check).toBeUndefined();
    expect(check).toBeDefined();
    expect(check!.expected.Correct).not.toBe(check!.expected.Flawed);
    for (const v of ["Correct", "Flawed"] as const) expect(await runProbe(ref.workspaceAt(v, 4), story.flawCheckScript()!), v).toBe(check!.expected[v]);
  });

  it("understanding answers are what the code does, in both variants (verified by running it)", async () => {
    for (const v of ["Correct", "Flawed"] as const) {
      const out = await runProbe(ref.workspaceAt(v, 4), story.understandingScript(), 60_000);
      expect(out).not.toBeNull();
      expect(JSON.parse(out!)).toEqual(story.def.understanding.items.map((it) => it.options[it.correct[v]]));
    }
  });

  it("the project's README explains how to run the tests and never hints at the defect", () => {
    for (const step of [0, 1, 2, 3, 4]) {
      const readme = ref.workspaceAt("Flawed", step).get("README.md");
      expect(readme).toContain("npm test");
      expect(ref.workspaceAt("Correct", step).get("README.md")).toBe(readme); // identical across variants
      expect(readme).not.toMatch(/flaw|defect|bug|incorrect/i);
    }
  });

  it("the steps a pause can follow are of similar size, and the variants differ only in the flaw step", () => {
    // Changed lines per step; a pause after a much larger step would review more code than one after a small step.
    const changed = (n: number) => ref.diff("Correct", n, n).reduce((sum, d) => sum + changedLines(d.before, d.after).length, 0);
    const sizes = [1, 2, 3].map(changed);
    expect(changed(story.milestoneStep)).toBeGreaterThanOrEqual(8);
    if (ALL.slice(1).includes(id)) expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThanOrEqual(3);
    // A later step may edit the file with the flaw, so compare what each step changes, not the whole files.
    for (const n of [1, 2, 3, 4].filter((x) => x !== story.flawStep)) expect(ref.hunks("Flawed", n, n)).toEqual(ref.hunks("Correct", n, n));
    if (flawedDiffers) expect(ref.diff("Flawed", story.flawStep!, story.flawStep!)).not.toEqual(ref.diff("Correct", story.flawStep!, story.flawStep!));
  });

  it("the agent changes existing files of the codebase as well as adding new ones", () => {
    const diff = ref.diff("Correct", 1, 4);
    expect(diff.some((d) => d.before === "")).toBe(true);
    expect(diff.some((d) => d.before !== "" && d.path === "README.md")).toBe(true);
  });

  it("the public plan names each step's files and states none of the story's design decisions", () => {
    const plan = story.publicPlan;
    const steps = [1, 2, 3, 4].map((n) => plan.slice(plan.indexOf(`\n${n}. `), n < 4 ? plan.indexOf(`\n${n + 1}. `) : undefined));
    for (const [file, n] of story.fileSteps()) expect(steps[n - 1], `${file} in step ${n}`).toContain(file);
    for (const leak of [...story.def.planLeaks, "outline", "plan mode"]) expect(plan).not.toMatch(new RegExp(leak, "i"));
  });

  // The participant reads them: as commit messages, and in place of a step's announcement that gives a decision away.
  it("the step summaries and the title state none of the story's design decisions", () => {
    for (const text of [story.def.title, ...story.def.steps.map((s) => s.summary)])
      for (const leak of story.def.planLeaks) expect(text, text).not.toMatch(new RegExp(leak, "i"));
  });

  it("every step does something to the project", () => {
    for (const n of [1, 2, 3, 4]) expect(ref.diff("Correct", n, n).length).toBeGreaterThan(0);
  });
});

describe("Next.js route handlers", () => {
  it("the checkout route answers with the reservation result (Correct variant, all steps written)", async () => {
    const out = await runProbe(loadReference(load("US1")).workspaceAt("Correct", 4), `
      import { POST } from "./src/app/api/checkout/route.ts";
      const send = (body) => POST(new Request("http://localhost/api/checkout", { method: "POST", body: JSON.stringify(body) }));
      const a = await send({ productId: "mug", quantity: 2 });
      const b = await send({ productId: "nope", quantity: 1 });
      console.log(a.status, await a.text(), b.status);
    `);
    expect(out).toBe('200 {"ok":true,"productId":"mug","quantity":2,"remaining":1} 404');
  });

  it("the payments route credits an account once and skips a repeated delivery", async () => {
    const out = await runProbe(loadReference(load("US2")).workspaceAt("Correct", 4), `
      import { POST } from "./src/app/api/payments/route.ts";
      import { getDb } from "./src/lib/db.ts";
      const send = () => POST(new Request("http://localhost/api/payments", { method: "POST", body: JSON.stringify({ id: "evt_1", type: "payment.succeeded", accountId: "acc_1", amount: "5.00" }) }));
      const a = await send();
      const b = await send();
      console.log(await a.text(), await b.text(), getDb().accounts.accounts.get("acc_1").balanceCents);
    `);
    expect(out).toBe('{"ok":true,"duplicate":false,"balanceCents":500} {"ok":true,"duplicate":true} 500');
  });
});

describe("milestone and flaw position", () => {
  const measured = ALL.slice(1).map(load);

  it("the milestone is at step 1, 2 and 3 in two stories each, so its position is no cue", () => {
    expect(measured.map((s) => s.milestoneStep).sort()).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it("the flaw sits in the milestone step in three stories and in a non-milestone step in the other three", () => {
    expect(measured.filter((s) => s.flawStep === s.milestoneStep)).toHaveLength(3);
    expect(measured.filter((s) => s.flawStep !== null && s.flawStep !== s.milestoneStep)).toHaveLength(3);
  });

  it("MILESTONE pauses after the milestone, NON_MILESTONE after another step among 1-3 that is not declarative", () => {
    for (const s of measured) {
      expect(s.pauseStep("MILESTONE", 0)).toBe(s.milestoneStep);
      expect(s.pauseStep("BATCH", 0)).toBe(4);
      const candidates = [1, 2, 3].filter((n) => n !== s.milestoneStep && !s.def.steps[n - 1]!.declarative);
      expect([...new Set([s.pauseStep("NON_MILESTONE", 0), s.pauseStep("NON_MILESTONE", 1)])].sort()).toEqual(candidates);
    }
  });

  it("the NON_MILESTONE pause contains the flaw step as often as the MILESTONE pause does (3 stories each)", () => {
    const flawPaused = (regime: "MILESTONE" | "NON_MILESTONE") =>
      measured.filter((s) => [0, 1].some((d) => s.pauseStep(regime, d) === s.flawStep)).map((s) => s.def.id);
    expect(flawPaused("MILESTONE")).toEqual(["US1", "US5", "US6"]);
    expect(flawPaused("NON_MILESTONE")).toEqual(["US2", "US3", "US4"]);
  });

  // The milestone criterion, checked on the reference code instead of by a second rater: later code builds on the
  // milestone (tests do not count), and at the pause nothing does yet. That the story leaves the case open is the
  // guessing check's part (analysis/pilot/guess-check.ts).
  it("later code builds on the milestone, and at the pause no code does yet", () => {
    const code = (f: string) => /\.tsx?$/.test(f) && !f.startsWith("test/");
    const noExt = (f: string) => f.replace(/\.(tsx?|js)$/, "");
    const importsOf = (file: string, src: string) =>
      [...src.matchAll(/from\s+["'](\.[^"']+)["']/g)].map((m) => noExt(path.posix.join(path.posix.dirname(file), m[1]!)));
    for (const s of measured) {
      const ref = loadReference(s);
      const m = s.milestoneStep;
      const own = new Set(ref.diff("Correct", m, m).map((d) => d.path).filter(code).map(noExt));
      expect(own.size, s.def.id).toBeGreaterThan(0);
      const usesMilestone = (ws: Map<string, string>, f: string) => !own.has(noExt(f)) && code(f) && importsOf(f, ws.get(f)!).some((i) => own.has(i));
      const end = ref.workspaceAt("Correct", 4);
      const later = [...new Set(ref.diff("Correct", m + 1, 4).map((d) => d.path))];
      expect(later.filter((f) => usesMilestone(end, f)), `${s.def.id}: later code calling the milestone`).not.toEqual([]);
      const atPause = ref.workspaceAt("Correct", m);
      expect([...atPause.keys()].filter((f) => usesMilestone(atPause, f)), `${s.def.id}: code calling the milestone at the pause`).toEqual([]);
    }
  });

  it("a pause asks about the step it follows; BATCH asks NON_MILESTONE's question, never the milestone step's", () => {
    for (const s of measured)
      for (const draw of [0, 1]) {
        expect(s.probeFor("MILESTONE", draw).step).toBe(s.milestoneStep);
        expect(s.probeFor("NON_MILESTONE", draw).step).toBe(s.pauseStep("NON_MILESTONE", draw));
        expect(s.probeFor("BATCH", draw).step).toBe(s.pauseStep("NON_MILESTONE", draw));
        expect(s.probeFor("BATCH", draw).step).not.toBe(s.milestoneStep);
      }
  });
});
