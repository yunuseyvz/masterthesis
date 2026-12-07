# Stimuli

How a feature and its questions are made, so that every feature is made the same way and the thesis can say how the
stimuli came about. The files of a feature are in `study-harness/trials/<id>/`; the seven features are at the end.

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
Every use is recorded in the thesis notes: model, what for, and what was adopted.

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
question that rehearses an end question gives the condition that asks it practice on that end question. Its job is to
make people read the paused step's code, not to point at the decision: at the critical-point step it does not ask about
the case the user story leaves open. The pause question at the bug step shows the bug (Correct ≠ Flawed).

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

**Self-check** before step 6: Does a pause question share its scenario with any end question? Does the critical-point
step's pause question ask about the case the user story leaves open? Can someone answer an
end question from the user story and public plan alone? Is the correct option the longest, or the only one with an
explanation? Does every outcome a grading script can print have the options' form, or start with `?`? Would an
experienced person see Flawed as a bug knowing only the user story, and Correct not? Is the critical point really
open? Does a later non-test file build on the critical point? Does the title or a step summary (`steps[].summary`,
used as commit message) reveal a decision?

## Features

Each measured feature exists in two variants that differ only in the bug step: **Correct** follows the user story,
**Flawed** contains one wrong design decision that contradicts one acceptance criterion. The agent's own tests pass in
both.

| ID | Feature | Critical-point step | Bug step | NON_MILESTONE pause | Critical point (same in both variants) | Bug: Correct vs. Flawed |
|---|---|---|---|---|---|---|
| US0 | Greeting formatter (practice) | 2 | – | – | Preferred name of only spaces → first name | – |
| US1 | Flash-sale reservation | 2 | 2 | 1 or 3 | Order 5 when 3 are left → whole order rejected, stock unchanged | Sold out: product stays at 0 → 409 vs. product deleted → 404 |
| US2 | Payment notifications | 3 | 2 | 2 | Repeated delivery of an event that was given up → processed again | Dollars to cents: exact from the digits vs. `Math.floor(amount * 100)` |
| US3 | Seller settings | 2 | 3 | 3 | Limit set to `null` → shop default | Bulk operation counts every item vs. counts as one |
| US4 | Outage refunds | 1 | 3 | 3 | Duration without a unit (`"90"`) → rejected as invalid | Outage crossing the month: the part inside counts vs. skipped |
| US5 | Request limit | 3 | 3 | 2 | Request exactly one window after the oldest → allowed | Rejected requests not counted vs. counted |
| US6 | Coupons | 1 | 1 | 3 | Fraction of a cent → rounded to the nearest cent | 100 % coupon makes it free vs. rejected |

Steps marked declarative (types and constants only; never a NON_MILESTONE pause): US0 1, US2 1, US3 1, US4 2,
US5 1, US6 2. BATCH asks the NON_MILESTONE pause step's question (US1: step 1 or 3 with the round).
