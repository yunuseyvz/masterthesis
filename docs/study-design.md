# Study design

Does a review pause at a critical point (a decision the user story leaves open and later code builds on) strengthen
reviewers' understanding of that point, compared with an equal pause elsewhere and with a review of the whole feature
at the end?

## Why critical points

Coding agents write whole features, and the developers who review them lose track of what the code does. They cannot,
and need not, follow every line: much of a feature is predictable from its user story (types, wiring, boilerplate).
What they need to know are the **critical points**, decisions that are

- **not predictable:** the user story is silent on the case, more than one outcome is reasonable, so only the code
  shows how it was settled; a reviewer who skims fills the gap with their own guess;
- **consequential:** code still to be written builds on the decision.

A single review pause can target exactly these. The study tests whether a pause at a critical point strengthens
understanding of it, compared with a pause of the same size elsewhere and with a review of the whole feature at the
end, and whether that comes at a cost elsewhere.

**Understanding** here is an accurate, retained model of how the feature behaves on concrete inputs, asked with the
code hidden after the feature is finished. **A pause** is a blocking review of the step just written followed by a
pause question about it; the question's testing effect is part of the intervention.

## Critical points

The agent builds each feature in four steps. A **critical point** is a step that settles a case the user story leaves
open, in a decision that code still to be written builds on. All three must hold:

1. **Case settled.** The code handles a failure, empty, boundary or ambiguous case in one particular way; the user
   story is silent on it; more than one outcome would be reasonable.
2. **Built upon.** The step owns the state or rule that encodes the decision, and at least one file still to be
   written calls it (tests do not count).
3. **Not yet built upon.** No downstream code exists yet.

Parts 1 and 2 are why the point matters for understanding; part 3 is what makes a pause partway possible at all. The
study varies *which* step the pause follows, not when: in both pause conditions later code does not exist yet.

Example: a webhook handler that records an event as processed only after the handler ran. A crash in between credits
the customer twice; "never twice, sometimes not at all" would be just as reasonable, and the user story does not say.
The retry loop, the endpoint and the tests will all build on it, and none exists yet.

The critical points are designed properties of the stimuli, not a classification of natural agent output, and are
checked without a second rater: part 1 by the guessing check (people answering from the user story alone do not
converge on the outcome; `analysis/pilot/guess-check.ts`), parts 2 and 3 by a test on the reference code
(`trials.test.ts`).

## Design

Within-participants, online, about 60 minutes, about 30 participants (not fixed; at most 36). Six features, two per
condition, one `Correct` and one `Flawed`. Six counterbalancing groups (Williams design) filled in turn.

| Condition | Review |
|---|---|
| BATCH | Once at the end, the whole feature (about 160–390 changed lines) |
| MILESTONE | After the critical-point step (about 29–63 lines) |
| NON-MILESTONE | After another step with behaviour of its own (about 18–88 lines) |

Per feature: accept or reject, then a pause question answered by running the code, then a final look at the whole
feature, then three end questions with a confidence rating (the critical-point question, the builds-on question, the
combination question), a mental-effort rating (Paas, 1–9) and one statement: "The agent stopped for my review at a
good moment" (1–7). After the third feature a short break. At the end: which way of working people prefer, and
for each ("paused partway", "finished first") whether reviewing then helped them understand the code and whether
stopping interrupted their work (1–7). A button at the top right shows the scenario from the welcome page again.

## Materials

- **Corpus:** six features in a small Next.js shop (`study-harness/project`), plus a practice feature (US0). How they
  are made: [stimuli.md](stimuli.md).
- **Bug:** in the `Flawed` variant the agent's script (Drehbuch) contains one plausible but wrong design decision that
  contradicts a criterion of the user story; the agent's own tests do not catch it.
- **Plan:** a fixed public text per feature that names the steps but not the decisions, so it is identical in both
  variants.
- **Agent:** a real model (DeepSeek V4.1 Flash) in opencode, following the script per feature. Answers are graded on
  the code the agent actually wrote.
- **Questions:** three end questions per feature (`trial.json`): the critical-point question, the builds-on question,
  the combination question. Whether the bug is in the finished code (`flawAtEnd`) comes from a bug check, a grading
  script without a question (`flawCheck`).

| Feature | Critical point | Case it settles | Bug in | The wrong decision |
|---|---|---|---|---|
| US1 Flash-sale reservation | 2 | an order for more than is left | 2 | sold-out items are removed: 404 instead of 409 |
| US2 Payment notifications | 3 | a repeated delivery of an event that was given up | 2 | cents by rounding down: "19.99" credits 1998 |
| US3 Seller settings | 2 | a limit set to `null` | 3 | a bulk operation counts as one against the limit |
| US4 Outage refunds | 1 | a duration without a unit | 3 | outages crossing the billing month are skipped |
| US5 Request limit | 3 | a request exactly one window after the oldest | 3 | rejected requests count: a retrying client stays blocked |
| US6 Coupons | 1 | a discount of a fraction of a cent | 1 | a 100 % coupon is refused |

## Hypotheses and analysis

Mixed-effects models (`lme4`) with random intercepts for participant and feature, `position` as a covariate, MILESTONE
as the reference level; the full plan is [analysis-plan.md](analysis-plan.md). The planned contrasts are MILESTONE vs.
BATCH (targeting the critical point vs. the status quo) and MILESTONE vs. NON-MILESTONE (the critical point vs. any
small pause), Holm-corrected, α = .05. The code is `analysis/analyze.R`.

| | Outcome | Model |
|---|---|---|
| H2 (primary) | Understanding of the critical point (critical-point question) | logistic, question level, `regime × item_type` |
| H1 | Understanding elsewhere (builds-on and combination questions): does the pause cost anything? | same model, other questions; a null read as "no sign of a cost", not "no cost" |
| H3 | Bug detection | probit signal detection on the first decision and the bug as played; exploratory |
| H4 | Confidence vs. correctness | linear, confidence minus 100 × correct |
| H5 | Changed decisions | logistic if at least 10 changed decisions, otherwise descriptive |

Exploratory: whether wrong answers to the critical-point question follow what people expect from the user story alone
(the guessing check gives the expectation). Descriptive: reading at the pause and in the final look (manipulation
check), time, mental effort, the statements, preference.

**Pilot rule (the premise).** The study assumes understanding of the critical point is lost without a pause there. In
the pilot, the critical-point question in BATCH and NON-MILESTONE must be answered correctly clearly less than almost
always (below 90 %); a feature whose critical-point question everyone gets right there is too easy and is reworked
(`analysis/pilot/pilot-check.ts`).

**Exclusions** (fixed before data collection): failed attention check (replaced); sessions that do not reach Finish
(slot re-run); features the agent left unfinished or never paused in. An answer whose grading script cannot grade it
on the code as played is missing, not wrong. Data collection ends by schedule, not by results; the hypotheses are
analysed once.

**Power** at N = 30 is low (H2 about 45 % at an assumed +16 points); this is a limitation of a master's thesis, agreed
with the supervisor, not a reason to change the design. The assumptions are guesses until the pilot.

## Limits

- Power is low at N = 30; a null on H2 is inconclusive, and "no cost elsewhere" (H1) cannot be shown, only "no sign of
  a cost".
- A positive H2 can be read as "shown, so known". Everyone sees the whole feature in the final look and NON-MILESTONE
  costs the same effort, so the result is reported as how much understanding of the critical point is lost without a
  targeted pause and how much the pause recovers, with the reading times.
- One designed critical point per feature; real agent runs have many silent decisions, and nobody marks them. In a
  real tool the agent would have to flag its own (future work).
- The study varies which step the pause follows, not when; whether reviewing a decision before later code builds on
  it matters (a pause vs. the same step shown at the end) is future work.
- Understanding is measured from memory; the review at the end in BATCH is closest to the questions (recency).
- Participants may not perceive a difference between a pause at the critical point and a pause elsewhere (the "good
  moment" statement per feature shows it).
- Sessions are long (about 60 minutes, six features); fatigue is balanced across conditions by the Williams design and
  `position` is modelled, so it lowers power rather than biasing the comparison.
- The agent is real but instructed: its code varies, and a bug it is told to make may not land (checked per feature).
- One fused criterion: the study cannot say whether the critical-point question or the builds-on question matters
  more.
