# Stimuli

How a feature and its questions are made, so that every feature is made the same way and the thesis can say how the
stimuli came about. The files of a feature are in `study-harness/trials/<id>/`.

## Fixed slots

The domains are free, the slots are not: the critical point falls twice at each of steps 1, 2 and 3, and in three of six
features the bug is in the critical-point step, so the placement gives nothing away.

| Feature | Critical-point step | Bug step | NON_MILESTONE pause |
|---|---|---|---|
| US0 (practice) | 2 | none | none |
| US1 | 2 | 2 | 1 or 3 |
| US2 | 3 | 2 | 2 |
| US3 | 2 | 3 | 3 |
| US4 | 1 | 3 | 3 |
| US5 | 3 | 3 | 2 |
| US6 | 1 | 1 | 3 |

NON_MILESTONE never pauses after a declarative step (types and constants only, `declarative` in `trial.json`), so
only US1 has two candidates. BATCH asks the NON_MILESTONE pause step's question (US1: step 1 or 3 with the round).

**Checked by `npm test`:** four steps, exactly one critical point, the bug step in 1–3; steps 1–3 differ by at most a
factor of 3 in changed lines, the critical-point step has at least 8 changed lines; the variants differ only in the
bug step; the visible tests pass in Correct; one pause question per step 1–3, three end questions and the bug check,
whose grading scripts print the expected answer on the reference in both variants; no end question depends on the bug;
the critical-point step and the bug step are never declarative; the public plan contains no `planLeaks` match.

**Not checked by a test:**

- A critical point at step 3 needs production code in step 4 that builds on it (tests do not count).
- No acceptance criterion settles the critical point.
- The bug contradicts exactly one acceptance criterion, or a convention in the project README. The critical point is
  settled the same way in both variants; the bug is a separate decision in the same or another step.
- The visible tests do not find the bug, and a grading script can observe it.

## The recipe

Every feature goes through these steps in order; the next one starts only once the previous one has passed its check.

| # | Step | Check |
|---|---|---|
| 1 | Choose the slot: critical-point step and bug step | The seven slots stay spread as above |
| 2 | User story with acceptance criteria, then the critical point: what the user story leaves open, which two solutions are reasonable? | No criterion settles the critical point |
| 3 | The bug: which criterion it contradicts, how a grading script sees it | Correct and Flawed answer one input differently |
| 4 | The agent's script (`outline-correct.md`, `outline-flawed.md`) and the public plan (`plan-public.md`) | The public plan names files, not values (`planLeaks`) |
| 5 | Pause questions and end questions, by the rules below | The self-check below |
| 6 | Files in `trials/<id>/`, one live run, the reference code (`reference/`) | `npm test` |
| 7 | Evaluation matrix: several live runs per variant | The bug is present in the Flawed runs, every end question can be graded |
| 8 | Guessing check without code, 6–8 people (`analysis/pilot/guess-check.ts`); it also gives the option people expect from the user story alone (`expectation.csv`) | No end question is solvable by everyone without code; the critical-point answers spread over at least two reasonable options (the user story leaves the critical point open) |
| 9 | Contestability check: 3–5 people judge blind whether Flawed and Correct contradict the user story | Flawed is seen as a bug, Correct is not |

The rest of the critical-point criterion (later code builds on the critical point, at the pause none does yet) is a test
on the reference code (`trials.test.ts`); there is no second rater.

**Role of an LLM.** Steps 1–3 decide what a feature measures. Step 1 is done by hand. In steps 2 and 3 an LLM may word
the user story and its acceptance criteria and propose critical points and bugs; which critical point and which bug a
feature gets, and that no criterion settles the critical point, is decided by hand against the step's check. From
step 4 an LLM may supply drafts (wording, options, grading scripts, files); they are checked and adopted by hand.
Every use is recorded under [Provenance](#provenance): model, what for, and what was adopted.

Trying a draft without touching the real `study-harness/trials` (step 6):

```sh
cp -r study-harness/trials /tmp/draft   # change the feature there
cd study-harness/server && set -a && . ../../.env && set +a
TRIALS_DIR=/tmp/draft npx tsx src/live-run.ts --story US1 --variant Flawed --regime MILESTONE --model "$LIVE_MODEL"
```

**The words user story and acceptance criteria** are explained on the welcome page, on an example that belongs to no
feature, and the help window repeats them. The user story itself stays as it is: it is also the agent's input.

## Questions

**Pause questions** (one per step 1–3; the paused step's is asked, in BATCH the NON_MILESTONE step's; the participant
may run the code): an input and its consequence for the feature, never a constant or a type ("What is the default?"),
and not one an acceptance criterion answers. Its scenario differs from every end question of the feature: a pause
question that rehearses an end question gives the condition that asks it practice on that end question. The pause
question at the bug step shows the bug (Correct ≠ Flawed).

**End questions** name a concrete input and ask for the consequence. The answer follows from the code;
`understanding.ts` determines it on the code as played. The user story and public plan must not give it away. Every
measured feature has one end question per role (`ItemRole` in `shared/src/schema.ts`), and none depends on the bug:
both variants give the same answer.

| Question | The input | The answer depends on | Not |
|---|---|---|---|
| Critical-point question (`open-case`) | hits exactly the case the user story leaves open | the solution in the critical-point step, the same in both variants | a case a criterion settles |
| Builds-on question (`dependency`) | goes through a file written later that is not a test | what that file makes of the critical-point decision | the critical-point question one level up |
| Combination question (`interplay`) | needs two steps that together give the answer | both steps; neither alone is enough | a case a criterion settles |

**Bug check** (`flawCheck` in `trial.json`, grading script `flaw-check.ts`): not a question. A scenario in which
Correct and Flawed behave differently; run on the finished code, its output says whether the bug is in it (`flawAtEnd`),
compared with the expected output of each variant.

**Options.** Four, exactly one correct. The wrong ones come from the sheet:

- Critical point: the other reasonable solutions, plus at most one that violates a criterion.
- Builds-on, combination: what would follow if the critical-point decision had gone the other way, or if only one of
  the two steps counted.

The form gives nothing away: the correct option is not conspicuously longer and carries no explanation the others
lack; no option is obviously absurd (a number no code prints, a unit that does not fit); all four have the same form.
The harness shuffles the order per participant.

**Outcomes no option names.** When the code as played does something no option says, the outcome a grading script
prints replaces a wrong option. It must then look like the others: the grading script prints it in the options' form
(`404: not found`, `25% of the subtotal`, `Five times`), or starts it with `?` when it has no such form. A `?` answer
is not graded (missing, not wrong), so a raw text never stands out as the right answer.

**Self-check** before step 6: Does a pause question share its scenario with any end question? Can someone answer an
end question from the user story and public plan alone? Is the correct option the longest, or the only one with an
explanation? Does every outcome a grading script can print have the options' form, or start with `?`? Would an
experienced person see Flawed as a bug knowing only the user story, and Correct not? Is the critical point really
open? Does a later non-test file build on the critical point? Does the title or a step summary (`steps[].summary`,
used as commit message) reveal a decision?

## Provenance

An LLM took part in three parts: the base project, the features, and the reference code. What a feature measures (the
slot, the critical point, the bug, the correct answers) was decided by hand, and steps 6–9 check it.

| Features | By hand | With an LLM | Reference code |
|---|---|---|---|
| Base project (`study-harness/project/`) | Requirements (domain, size, simple structure, no setup); simplified and shortened afterwards | Claude Opus 5.5: generated the project. Prompt: [TODO: link] | – |
| US0–US6 (as of 21.11.2026) | Idea of each feature, slots, choice of critical point and bug | Claude ([TODO: model]): wording of the user story and acceptance criteria, proposals for critical points and bugs. Prompts: [TODO: link]. DeepSeek V4.1 Flash 1017: drafts of texts and other material, checked and adopted by hand | Live runs of the agent (DeepSeek V4.1 Flash), checked by hand |
| US1–US6, plain terms (24.11.2026) | Which terms to replace, and the new terms | Claude Opus 5.5: renamed terms and identifiers in all files under `study-harness/trials` and in the base project (SKU → product, webhook → payment notification, tenant → seller, SLA credits → outage refunds, gateway and sliding window → request wrapper and recent requests); logic, critical points, bugs and correct answers unchanged | Renamed with the rest; `npm test` passes on both variants |
| US1–US6, options (21.11.2026) | Scenarios and correct answers unchanged | Claude Opus 5.5: rewording of 37 options in 16 end questions so the correct one no longer stands out by length or an added explanation; `understanding.ts` adjusted to print the new texts | Unchanged; `npm test` passes on both variants |

## Open

- Guessing check (step 8) and contestability check (step 9) have not run yet. The evaluation matrix (step 7) is done
  (five rounds below).
- Evaluation matrix (step 7), 2.12.2026, DeepSeek V4.1 Flash, every feature × variant × condition: a first round
  (36 runs) found US2's critical-point and combination scripts misgrading every run (they read `processEventOnce`'s
  return value, which the agent's script leaves open; now graded by the balance). The second round (72 runs, twice each)
  after the fix: the pause was never missed, no feature was left unfinished, no step was forced, the critical point
  always came out as the script says, the agent's tests always passed, 214 of 216 end questions matched the
  reference answer and none needed adapted options. The bug did not land in 3 of 36 runs with the bug (US2, US3, US6;
  the first round: once more in US2), and once a Correct run of US6 broke `summarizeOrder` (it took the order's items
  instead of the order): 2 end questions not gradeable and the bug check unknown. The agent's text leaked a decision
  7 times; every time the harness replaced it before it was shown. Median 2 minutes per feature for the agent.
- Third round (96 runs; US2 and US6 four times each) after clarifying US6's `summarizeOrder` and stating US2's bug as
  the team's decision: US6 had no problem in 24 runs. 4 runs read the study's own files outside their project (the
  reference code and both scripts), because `live-run.ts` runs the agent without the sandbox; inside the Docker image
  the agent's user cannot read `/app`. Without those 4: the pause was never missed, nothing was unfinished or forced,
  the critical point always came out as scripted, 271 of 273 end questions were graded as in the reference. The bug
  did not land in 4 of 44 runs with the bug (US1 twice, US2, US3). In one US2 run the agent counted attempts across
  deliveries, so a repeated delivery of a given-up event fails: its critical-point and builds-on scripts print "?"
  (not graded) instead of naming that outcome.
- Fourth round (72 runs, twice each), with the agent isolated as in the study (`SANDBOX_UID`; one run still found an
  old world-readable copy of the scripts in `/tmp/oldrules`, now locked): the pause was never missed, nothing was
  unfinished or forced, the critical point always came out as scripted, the agent's tests always passed, 215 of 216
  end questions were graded as in the reference. The bug did not land in 2 of 36 runs (US1 once; US2 once, where the
  agent used `Math.round`; a test run before used `Math.floor` with a small correction added). The one ungraded
  question: in US1 `checkout(store, body)` took the parsed body, not the JSON text; the script says only "validates the
  JSON request body".
- Fifth round (48 runs, US1 and US2 four times each, isolated) after US1's script says the body is JSON text and US2's
  Flawed script spells out `Math.floor(Number(amount) * 100)`: all 144 end questions graded as in the reference, the
  pause never missed, the critical point always as scripted; US2's bug landed in 12 of 12, US1's in 11 of 12 (once the
  agent removed the sold-out product but made the lookups treat a missing product as 0, so the bug had no visible
  effect; the bug check rightly says absent).
- Possibly solvable without code, for the guessing check: US2 end question 3 (builds-on), US3 end question 3
  (combination), US4 end question 3 (combination), US5 end question 2 (builds-on).
- US5 end question 3 (combination) may depend on step 4 alone.
- After the option rewording the correct option is never the longest and in 18 of 30 end questions the second longest;
  left as it is until the guessing check.
