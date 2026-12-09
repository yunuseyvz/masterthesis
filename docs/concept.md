# The study on one page

Developers do not need to understand every line an agent writes, only its **critical points**: decisions the user story
leaves open and later code builds on. **Does a review pause right after a critical point help reviewers understand the
code that builds on it, compared with an equal pause elsewhere and with one review of the whole feature at the end?**
How the features are made is in [stimuli.md](stimuli.md); the planned analysis in [analysis-plan.md](analysis-plan.md).

## The key idea

The decision at a critical point is the key to the code that builds on it, and a key helps only if you get it before
you read that code. People read code with an expectation and misread code that departs from it; context helps when it
comes before the text, not after. So the pause belongs right after the decision and before the code that builds on it.

In US4 (outage refunds), step 1 decides that a duration without a unit (`"90"`) is rejected, which the user story leaves
open. Step 3 reads the refund policy's threshold with the same parser:
`if (minutes <= parseDurationMinutes(policy.threshold)) return 0;`. Whoever knows the decision reads the line
correctly: a threshold of `"30"` makes the bill fail. Whoever does not fills the gap with "30 minutes".

## Design

- An AI coding agent implements six features, each in four steps.
- It stops for review in one of three places: right after the critical point (**MILESTONE**), after another step of
  similar size (**NON_MILESTONE**), or only at the end (**BATCH**). Each person sees each condition up to twice;
  about 30 people. No feature starts once 60 minutes have passed since the practice
  started (the current one is finished), so some people do fewer than six.
- At the pause (BATCH: at the end) one review screen shows the changes, Files and terminal. The **pause question** with
  its options comes first; Accept and Reject stay greyed out until it is answered. Then the decision, and after a
  rejection one message to the agent. BATCH asks the NON_MILESTONE step's pause question.
- The pause question makes sure the pause is a review: every condition has one, always about the step paused at, so
  answering it means reading that step's code. At the critical-point step it never asks about the case the user story
  leaves open, so it does not hand over the decision.
- After the feature the code is hidden, and a colleague from support asks **three end questions** about what the code
  does: what later code makes of the critical-point decision (**builds-on question**), how the critical point itself
  settled the case the user story leaves open (**critical-point question**), and how two steps work together
  (**combination question**).
- In half the features the agent plants one bug against the user story (variant `Flawed`). The bugs keep the review
  real: without them Accept would always be right, and people would learn to click through. Whether the pause helped to
  find a bug is reported as a by-product (H3, descriptive).

| Condition | Review | Pause question |
|---|---|---|
| BATCH | Once at the end, the whole feature (about 160–390 changed lines) | The NON_MILESTONE step's |
| MILESTONE | After the critical-point step (about 29–63 lines) | That step's |
| NON_MILESTONE | After another step with behaviour of its own (about 18–88 lines) | That step's |

Measured: the pause question (share correct, descriptive); the three end questions, each with a confidence rating
(25–100 %), plus mental effort (Paas, 1–9) and "The agent stopped for my review at a good moment" (1–7) per feature;
the decision (accept or reject, H3); and process data — plan approval, timings, reading at the pause and in the final
look (manipulation check), review behaviour ([data.md](data.md)).

## Hypotheses

Mixed-effects models with random intercepts for participant, feature and question within feature, `position` as a
covariate, MILESTONE as the reference level. H1 and H2 each Holm-correct their two contrasts (MILESTONE vs. BATCH,
MILESTONE vs. NON_MILESTONE), α = .05, two-sided. The model formula and all details are in
[analysis-plan.md](analysis-plan.md).

| | Outcome | Reading |
|---|---|---|
| H1 (primary) | Builds-on question: does the pause help understanding of the code after the decision? | tested, Holm |
| H2 (prerequisite, confirmatory) | Critical-point question: did the decision get across? | tested, Holm; if H2 fails, H1 cannot be read as a test of the key |
| Combination (descriptive) | Does the pause cost understanding elsewhere? | estimates with 95 % CI, no test |
| H3 (descriptive) | Bug detection | d′ per condition and differences with 95 % CI, no test |
| H4 (secondary) | Confidence vs. correctness | confidence minus 100 × correct |

## The one idea behind the machinery

**The agent is real.** A real model writes the code live, following the agent's script, which the participant cannot
see, and sometimes does something else. So no answer can be fixed in advance: **each question has a small grading
script that runs the case it asks about on the code that was actually written**, and whatever comes out is the correct
answer. Hence `adapted` (the code did something no option said; that outcome replaces a wrong option), `gradeable` (the
script printed no answer; the question is not graded, not wrong), and `flawAtDecision` / `flawAtEnd` /
`openCaseAsScripted` (whether the planted bug was really in the code, at the review and at the end, and whether the
critical point was settled as the script says).

## Words and what the code calls them

The docs use one word per thing. The code and the data keep their older names:

| In the docs | In code and data |
|---|---|
| feature | `story`, `trial` (`trial.json`, `trials.csv`, one row per feature) |
| step | `step`, `subtask` |
| critical point; the step that settles it | `milestone`, `milestoneStep`, step kind `milestone` |
| condition | `regime`; values `MILESTONE`, `NON_MILESTONE`, `BATCH` |
| end question | `understanding` item (`understanding.items`, columns `u1`–`u3`) |
| critical-point / builds-on / combination question | roles `open-case` / `dependency` / `interplay` |
| pause question | `probes`, `probeAnswer`, `probeStep` (part of phase `stage1`) |
| review at the pause | phase `stage1`, columns `…Stage1` |
| decision | `decision` (after the pause question, phase `stage1`) |
| bug; with / without the bug | `flaw`; variants `Flawed` / `Correct` (`flawStep`, `flawAtEnd`) |
| bug check | `flawCheck`, `flaw-check.ts` |
| the agent's script | `drehbuch.md`, `outline-*.md` |
