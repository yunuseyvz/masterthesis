# Study design

Does a review pause right after a critical point (a decision the user story leaves open and later code builds on)
help reviewers understand the code that builds on it, compared with an equal pause elsewhere and with one review of
the whole feature at the end?

## Why critical points

Coding agents write whole features, and the developers who review them lose track of what the code does. They cannot,
and need not, follow every line: much of a feature is predictable from its user story (types, wiring, boilerplate).
What they need to know are the **critical points**, decisions that are

- **not predictable:** the user story is silent on the case, more than one outcome is reasonable, so only the code
  shows how it was settled; a reviewer who skims fills the gap with their own guess;
- **consequential:** code still to be written builds on the decision.

**The key argument.** The decision at a critical point is the key to the code that builds on it, and a key only helps
if you get it before you read that code. People read code with an expectation of what it should do (Brooks 1983) and
misread code that departs from it (Soloway & Ehrlich 1984). Context helps only when it comes first: a passage was
understood and remembered better when its topic was given before it; given after, it helped no more than no topic at
all (Bransford & Johnson 1972). (Citations from memory; to check in the full texts.) So the pause belongs right after
the decision and before the code that builds on it.

Each part of the critical-point criterion has a reason in terms of understanding:

1. **Case settled.** The user story leaves the case open, so the reader cannot guess the key.
2. **Built upon.** Later code builds on the decision, so it is the key to that code.
3. **Not yet built upon.** Nothing builds on it yet, so the pause comes before the code that needs the key. This is
   the core, not only a precondition.

A single review pause can target exactly these. The study tests whether a pause at a critical point helps
understanding of the code that builds on the decision, compared with a pause of the same size elsewhere and with a
review of the whole feature at the end, and whether that comes at a cost elsewhere.

**Understanding** here is an accurate, retained model of how the feature behaves on concrete inputs, asked with the
code hidden after the feature is finished. **A pause** is a blocking review of the step just written; the pause
question comes first, then the accept/reject decision. The question's testing effect is part of the intervention.

## Critical points

The agent builds each feature in four steps. A **critical point** is a step that settles a case the user story leaves
open, in a decision that code still to be written builds on. All three must hold:

1. **Case settled.** The code handles a failure, empty, boundary or ambiguous case in one particular way; the user
   story is silent on it; more than one outcome would be reasonable.
2. **Built upon.** The step owns the state or rule that encodes the decision, and at least one file still to be
   written calls it (tests do not count).
3. **Not yet built upon.** No downstream code exists yet.

Parts 1 and 2 are why the point matters for understanding; part 3 is what puts the pause before the code that needs
the key. The study varies whether the reviewer meets the decision before the code that builds on it: MILESTONE right
after the decision, NON_MILESTONE after another step (often after some of that code), BATCH only at the end.

Example (US4, outage refunds). Step 1 decides that a duration without a unit (`"90"`) is rejected; the user story does
not say. Step 3 reads the refund policy's threshold with the same parser:
`if (minutes <= parseDurationMinutes(policy.threshold)) return 0;`. Whoever knows the decision reads this line
correctly: a threshold of `"30"` makes the bill fail. Whoever does not fills the gap with "30 minutes".

The critical points are designed properties of the stimuli, not a classification of natural agent output, and are
checked without a second rater: part 1 by the guessing check (people answering from the user story alone do not
converge on the outcome; `analysis/pilot/guess-check.ts`), parts 2 and 3 by a test on the reference code
(`trials.test.ts`).

## Design

Within-participants, online, about 60 minutes, about 30 participants (not fixed; at most 36). Six features, two per
condition, one `Correct` and one `Flawed`. Six counterbalancing groups (Williams design) filled in turn.

| Condition | Review | Pause question |
|---|---|---|
| BATCH | Once at the end, the whole feature (about 160–390 changed lines) | The NON_MILESTONE step's |
| MILESTONE | After the critical-point step (about 29–63 lines) | That step's |
| NON_MILESTONE | After another step with behaviour of its own (about 18–88 lines) | That step's |

Per feature: approve the plan, the agent builds, and at the pause (BATCH: at the end) one review screen shows the
changes, Files and terminal. The pause question with its options sits in the bar at the bottom; Accept and Reject stay
greyed out until it is answered; then the decision. After a rejection, the agent asks what to change, the participant
answers once in the message box, the agent fixes the step and finishes. Then a final look at the whole feature, then
three end questions with a confidence rating (the critical-point question, the builds-on question, the combination
question), a mental-effort rating (Paas, 1–9) and one statement: "The agent stopped for my review at a good moment"
(1–7). After the third feature a short break. At the end: which way of working people prefer, and for each ("paused
partway", "finished first") whether reviewing then helped them understand the code and whether stopping interrupted
their work (1–7). A button at the top right shows the scenario from the welcome page again.

## Materials

- **Corpus:** six features in a small Next.js shop (`study-harness/project`), plus a practice feature (US0). How they
  are made: [stimuli.md](stimuli.md).
- **Bug:** in the `Flawed` variant the agent's script contains one plausible but wrong design decision that
  contradicts a criterion of the user story; the agent's own tests do not catch it.
- **Plan:** a fixed public text per feature that names the steps but not the decisions, so it is identical in both
  variants.
- **Agent:** a real model (DeepSeek V4.1 Flash) in opencode, following the agent's script for each feature. Answers
  are graded on the code the agent actually wrote.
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

Mixed-effects models (`lme4`) with random intercepts for participant, feature and question within feature,
`position` as a covariate, MILESTONE as the reference level. One question-level model for all three question types:

```
correct ~ regime * item_type + position + (1 | participant) + (1 | feature) + (1 | feature:item)
```

`item_type` has three levels (builds-on, critical-point, combination) and is refitted with each as the reference
level. The full plan is [analysis-plan.md](analysis-plan.md); the code is `analysis/analyze.R`.

| | Outcome | Model |
|---|---|---|
| H1 (primary) | The builds-on question: does the pause help understanding of the code after the decision? | logistic, `regime × item_type`, builds-on as reference |
| H2 (prerequisite, confirmatory) | The critical-point question: did the decision get across? | same model, critical-point as reference |
| Combination (descriptive) | Does the pause cost understanding elsewhere? | same model, combination as reference; estimates with 95 % CI, no test |
| H3 (descriptive) | Bug detection | d′ per condition and differences with 95 % CI; share of correct decisions by whether the pause question was on the bug step; no test |
| H4 | Confidence vs. correctness | linear, confidence minus 100 × correct |

The planned contrasts are MILESTONE vs. BATCH (targeting the critical point vs. the status quo) and MILESTONE vs.
NON_MILESTONE (the critical point vs. any small pause). H1 and H2 each Holm-correct their two contrasts, α = .05,
two-sided. If H2 fails, H1 cannot be read as a test of the key.

The combination question stays in the material so that the end questions do not reveal what the study looks for, and
because it answers the objection that a targeted pause costs understanding elsewhere; it is not tested, since an
equivalence test cannot succeed at this N. H3 is descriptive because the bug is not equally visible at the decision
(BATCH always sees it, the pause conditions in half the features), the pause question comes before the decision and
can point to the bug, power is a few percent, and bug detection is not what the key argument is about.

Descriptive: reading at the pause and especially in the final look (manipulation check), time, mental effort, the
statements, preference, the pause question share correct per condition.

**Pilot rule (the premise).** The study assumes understanding of the critical point and of the code that builds on it
is lost without a pause there. In the pilot, the critical-point question and the builds-on question in BATCH and
NON_MILESTONE must each be answered correctly clearly less than almost always (below 90 %); a feature whose
critical-point or builds-on question everyone gets right there is too easy and is reworked
(`analysis/pilot/pilot-check.ts`).

**Exclusions** (fixed before data collection): failed attention check (replaced); sessions that do not reach Finish
(slot re-run); features the agent left unfinished or never paused in. An answer whose grading script cannot grade it
on the code as played is missing, not wrong. Data collection ends by schedule, not by results; the hypotheses are
analysed once.

**Power** at N = 30 is low; this is a limitation of a master's thesis, agreed with the supervisor, not a reason to
change the design. For H1 it is very low: at N = 30 and the assumed key effect (0.4 log-odds) about 8 % against BATCH
and 6 % against NON_MILESTONE; 36 % and 20 % even if the key were as large as the old plan assumed for the
critical-point question (0.8). H2 has about 20–30 % per contrast ([analysis-plan.md](analysis-plan.md) §5,
`analysis/scenario/power.txt`). The assumptions are guesses until the pilot.

## Limits

- Power is low at N = 30; a null on H1 is inconclusive, and "no cost elsewhere" (combination question) cannot be
  shown, only "no sign of a cost".
- The "shown, so known" concern is answered for H1 by design: in all six features the builds-on question asks about
  code written after the critical point, so a MILESTONE pause never shows it; a NON_MILESTONE pause shows it in 3½
  of 6 features and asks its pause question there, which favours NON_MILESTONE. For H2 it stays true: the MILESTONE
  pause shows exactly the critical-point step, so H2 alone cannot separate the key from exposure; it is the
  prerequisite.
- The key only helps if the code after the pause is read in the final look; reading times there are the main
  manipulation check.
- The builds-on question can sometimes be answered by inference from the decision ("the parser rejects `"30"`, so
  the bill fails"), without reading the later code. It then measures carrying the decision forward, weaker but still
  about the place of the pause.
- In US2 the builds-on answer depends on how the critical-point step gives up rather than directly on the case it
  settles; to check, and to rework if needed.
- The MILESTONE pause question asks about another input on purpose (US4: `"2h 15m"`, not `"90"`), so the key only
  arrives if people notice the rule while reading.
- Bug detection is helped by the pause question now, so H3 is descriptive.
- One designed critical point per feature; real agent runs have many silent decisions, and nobody marks them. In a
  real tool the agent would have to flag its own (future work).
- The study varies whether the reviewer meets the decision before the code that builds on it; whether interrupting is
  needed (versus pointing to the decision at the end before the final look) is future work.
- Understanding is measured from memory; the review at the end in BATCH is closest to the questions (recency).
- Participants may not perceive a difference between a pause at the critical point and a pause elsewhere (the "good
  moment" statement per feature shows it).
- Sessions are long (about 60 minutes, six features); fatigue is balanced across conditions by the Williams design and
  `position` is modelled, so it lowers power rather than biasing the comparison.
- The agent is real but instructed: its code varies, and a bug it is told to make may not land (checked per feature).
- Both questions are needed: the study cannot say which of the critical-point and builds-on questions matters more in
  practice.

## Future work: finding critical points automatically

Parts 2 and 3 are cheap to check at a step boundary: whether code still to be written will call what the step defines
(from the agent's plan), and whether anything calls it yet (static analysis). Part 1 is the hard one: several models
implement the step from the user story alone; where their versions disagree on an edge case, the story leaves the
case open, and that input becomes the pause question.
