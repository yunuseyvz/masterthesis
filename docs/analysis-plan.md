# Analysis plan

What is tested, with which model, on which data. Written before any data are collected; the code is
`analysis/analyze.R`, and `analysis/simulate.R` runs it on fictitious data.

There is **one research question**: does a review pause right after a critical point (a decision the user story leaves
open and later code builds on) help reviewers understand the code that builds on it, compared with an equal pause
elsewhere and with one review of the whole feature at the end? The builds-on question is the primary outcome (H1);
the critical-point question is the prerequisite (H2); the combination question is descriptive. Bug detection and
confidence are secondary (H3, descriptive; H4). They are the analyses of those outcomes, not separate research questions.
The argument is in [concept.md](concept.md).

## 1. Design and data

- **N is not fixed:** as many people as the thesis allows, about 30 planned. Sessions run in group order (0–5): locally
  `study-harness/scripts/run-session.sh` picks the next group, and online Conditioner gives a new participant the
  group with the fewest participants who count; the round alternates within each group
  (`study-harness/deploy/make-conditions.mjs`). So at any N the six groups differ by at most one person, except for a
  short time after a dropout, until the next participant takes their place; the mixed models do not need equal
  groups. The N reached and the power at it are reported as a limitation. Counts below are for N = 30.
- Per person: 6 measured features, 2 per condition (BATCH, MILESTONE, NON_MILESTONE), in each condition one feature
  without the bug and one with (`Correct`, `Flawed`). The practice feature (`US0`) is not analysed.
- **Time limit:** no measured feature starts once 60 minutes have passed since the practice started (the questionnaire
  and the welcome page do not count, so a slow reader does not lose features); the current one is finished, then the
  session goes to the post-survey (`time_limit_reached`, not shown in advance). The first measured feature always
  starts. So a person contributes one to six features. Against fatigue: in the pilot a session with all
  six took 80–90 minutes. Every completed feature is analysed. A missing late feature depends only on the time the
  earlier ones took, not on how it would have gone (missing at random), so the mixed models need no correction. Across
  the six groups each condition is equally often at each position, so cutting late positions removes the conditions
  about equally (condition × variant is balanced only over positions 5 and 6 together: a cut after the fifth feature
  unbalances the variants, which bears only on H3); reported: features per condition and group, features completed per
  person. The counts below and the power in §5 assume all six features; with fewer they are lower.
- **180 features, 540 questions** (3 per feature, one per role: builds-on, critical-point, combination; `ItemRole` in
  `shared/src/schema.ts`), **180 per condition**: 60 builds-on, 60 critical-point, 60 combination. Whether the bug is
  in the finished code (`flawAtEnd`) comes from the bug check, a script without a question.
- Source: `exports/trials.csv`, one row per feature (columns: `CSV_COLUMNS` in `study-harness/server/src/export.ts`, see
  `docs/data.md`).

| Counts at N = 30 | BATCH | MILESTONE | NON_MILESTONE |
|---|---|---|---|
| Features (`Correct` / `Flawed`) | 30 / 30 | 30 / 30 | 30 / 30 |
| Questions (builds-on / critical-point / combination) | 60 / 60 / 60 | 60 / 60 / 60 | 60 / 60 / 60 |
| Features with the bug whose review contained the bug step | 30 | 15 | 15 |
| Features whose pause question was on the bug step | 30 | 30 | 30 |
| Changed lines in the review (reference code) | 162–392 | 29–63 | 18–88 |

NON_MILESTONE never pauses after a declarative step (types and constants only, `declarative` in `trial.json`), so
in five features its pause step is fixed and only US1 has two candidates (`docs/stimuli.md`). BATCH asks the
NON_MILESTONE step's pause question (US1: step 1 or 3 with the round).

## 2. Exclusions

Decided before the data are seen:

- **When data collection ends** does not depend on the results: it ends when the thesis schedule or the supply of
  participants ends. The hypotheses are analysed once, after that. During data collection only exclusions and
  technical failures are checked (`featureComplete`, `pauseMissed`, the attention check), never the outcomes, since
  stopping when a result looks good would raise the false-positive rate.
- A person who fails the attention check (pre-survey) is excluded and replaced: locally the next session gets the same
  group and round again (`--group`, `--round`); online they are excluded on Conditioner's dashboard (the data
  stay), and the next participant takes their place.
- A session that does not reach Finish writes no `trials.csv` rows, and it is replaced: locally it is re-run, online
  a participant whose pod stopped before the debrief no longer counts, so the next one takes their place. Nobody
  plays twice: a pod started again shows only the end (`session_refused`). This includes a session the server ends
  because nobody is there (`session_abandoned`: 10 min without input, then 10 min without an answer to "Are you still
  there?", or 120 min in total). A session that ends this way at the debrief is complete and is exported as after
  Finish.
- Two feature-level exclusions, both about the condition actually played: a feature the agent left
  unfinished (`featureComplete` false), and a condition whose pause the agent never reached (`pauseMissed` true;
  the review then came at the end of its turn). The harness reminds the agent twice, hidden from the participant,
  before it gives up. Excluded features are reported per condition. Times are not trimmed.
- Every answer is graded on the code as played. When a question's script prints no answer on that code (the agent built
  something the script cannot run), the answer is **missing, not wrong**: left out of the question-level models and
  counted per condition. Features whose reviewed step was accepted after failing its check twice (`pauseStepForced`)
  stay in and are counted per condition.

## 3. Hypotheses and models

All models: `lme4` in R, random intercepts for participant and feature; for question-level models also for the question
within its feature. `position` (1–6, centred) as a fixed effect for practice and fatigue. MILESTONE is the reference
level, so the condition coefficients are the planned contrasts directly. H1 and H2 each Holm-correct their two
contrasts, α = .05, two-sided; the combination contrasts are descriptive.

**One model for all three question types:**

```
correct ~ regime * item_type + position + (1 | participant) + (1 | feature) + (1 | feature:item)
```

`item_type` has three levels (builds-on, critical-point, combination), refitted with each as the reference level. The
`regime` terms with that reference are the question type's two contrasts. The hypotheses below say how each refit is
read.

**What the two contrasts say.** MILESTONE vs. NON_MILESTONE asks whether the pause right after the decision, before the
code that builds on it, matters or any small pause does: both pause once, partway, after one step of similar size (29–63
vs. 18–88 changed lines), and differ in whether that step is the critical point. MILESTONE vs. BATCH asks whether
targeting the critical point beats the status quo, a review of everything at the end: there the place and the amount
of code (one step vs. all four, 162–392 lines) change together, which is the situation the study starts from (much
code at the end). Both stay planned and are reported.

### H1 (primary): the builds-on question

> After a pause at the critical point, people answer the builds-on question (what later code makes of the
> critical-point decision) more often correctly than after a review at the end (H1a) or a pause elsewhere (H1b).

With builds-on as the reference level of `item_type`, `regimeBATCH` and `regimeNON_MILESTONE` are the two contrasts;
Holm within H1. Reported as odds ratios with 95 % CIs and as shares correct; the result is reported as the size of the
gap, not only whether it is significant.

**Why it is a fair test.** In all six features the builds-on question asks about code written after the critical
point, so a MILESTONE pause never shows it. A NON_MILESTONE pause shows it in 3½ of 6 features (US1 in one round,
US3, US4, US6) and asks its pause question there. Exposure favours NON_MILESTONE, the key favours MILESTONE. If
MILESTONE still wins, it is the place of the pause, not exposure.

### H2 (prerequisite, confirmatory): the critical-point question

> After a pause at the critical point, people answer the critical-point question (how the critical point settled the
> case the user story leaves open) more often correctly than after a review at the end (H2a) or a pause elsewhere
> (H2b).

Same model with critical-point as the reference level; Holm within H2. This checks that the decision got across. The
MILESTONE pause shows exactly the code this question asks about, so a positive H2 can be read as "shown, so known";
H1 is the test of the key. If H2 fails, H1 cannot be read as a test of the key.

**How the two questions read together:**

| Critical-point question | Builds-on question | Reading |
|---|---|---|
| MILESTONE better | MILESTONE better | The key arrived and helped with the code after it: the place matters |
| MILESTONE better | no difference | The key arrived but did not help; reading times in the final look show whether it was skimmed |
| MILESTONE better | NON_MILESTONE better | Having seen the code beats knowing the key first |
| no difference | any | The pause did not even get the decision across |

**Sensitivity: without adapted questions.** Where the code as played did something no option said, that outcome
replaced a wrong option (`uK_adapted`). The same models without those questions.

**Sensitivity: the first three features.** Positions 1–3 hold each condition once in every group, so this subset is
balanced within every person who reached the third feature, wherever the time limit cut. The same models on it.

### Combination question (descriptive): does the pause cost understanding elsewhere?

Same model with combination as the reference level: the share correct per condition and the two contrasts as
estimates with 95 % CIs, no test. The combination question asks how two steps work together, the risk of reading
only the critical points (people who read only as needed miss interactions). A small difference reads as "no sign of
a cost", never as "no cost".

**Why it stays, and why without a test.** It stays in the material for two reasons. Without it, both end questions
are about the critical point; after one or two features people would notice and look for the critical point in every
condition, which narrows the gap H1 is to measure. And it answers the obvious objection to a targeted pause, that it
costs understanding elsewhere. It has no test because the only test that could support "no cost", an equivalence
test, cannot succeed at the planned N (in the simulation it never did at ±5 points).

### H1, exploratory: beyond having seen the code

The builds-on question can be shown by a NON_MILESTONE pause when the pause follows the step whose code answers it.
On the two pause conditions only:

```
correct ~ regime + reviewed + position + (1 | participant) + (1 | feature)
```

`reviewed` is 1 when the pause followed the step the question is about (`uK_step`). The condition coefficient is the
key effect beyond having reviewed the code; reported next to H1, not Holm-corrected.

### H3 (secondary, descriptive): bug detection

> At the critical point, do people tell code with the bug from code without it better than in the other conditions?

Descriptive only, no test: d′ per condition and the differences between conditions, with 95 % CIs, from a probit
model of the decision on `regime * flawed`, `position` and the bug's position relative to the review (`flaw_rel`: in
the review, before the pause, not yet written), with the same random intercepts; the intercept gives the criterion c
(with the sign reversed). d′ per person is not estimable (one feature with the bug and one without per condition).
The decision now comes after the pause question, and the question can point to the bug: it is on the bug step in 3 of
6 features in every condition (MILESTONE: US1, US5, US6; NON_MILESTONE and BATCH: US2, US3, US4). Also reported: the
share of correct decisions (accept a `Correct` feature, reject a `Flawed` one) per condition and by whether the pause
question was on the bug step (`probeStep == flawStep`).

**Why descriptive.** A test would promise more than these data can hold:

1. **The bug is not equally visible.** At the decision people see only the code written so far. BATCH reviews the
   whole feature and always sees the bug; MILESTONE and NON_MILESTONE see it in half the features (in US4, MILESTONE
   pauses after step 1 and the bug comes in step 3). A difference between conditions would mostly show whether the
   bug could be seen, not whether the pause was in the right place.
2. **The pause question can point to the bug.** It comes before the decision and is on the bug step in 3 of 6
   features in every condition, different features per condition; a bug found there may have been found through the
   question.
3. **Too little data.** One feature with the bug and one without per person and condition; the old plan's simulation
   found the assumed d′ differences in 2–7 % of studies at N = 24–36.
4. **Not the study's question.** The key argument is about understanding the code that builds on the decision, not
   about finding bugs.

**The bug as played.** `flawed` is whether the code under review had the bug (`flawAtDecision`: `present`, `absent`,
`unwritten` when its step came after the pause, `unknown`), from the bug step's question. Where its step was not
written yet, the assigned variant stands; features where the code does something else (`unknown`) are left out.
Reported per variant: the bug in the graded code (`flawAtEnd`) and the share of features whose critical point came
out as scripted (`openCaseAsScripted`).

### H4 (secondary): confidence vs. correctness

> A pause elsewhere raises confidence without raising understanding: overconfidence is higher under NON_MILESTONE
> than under MILESTONE.

Per question, overconfidence = confidence − 100 × correct. Confidence runs from 25 % to 100 % (25, 40, 55, 70, 85,
100): with four options per question 25 % is guessing, so someone who guesses and says so scores about 0. Linear
mixed model with the same terms as the one model (`lmerTest`, Satterthwaite df). Also reported: mean confidence and
share correct per condition × question type.

**Exploratory: calibration beyond the mean.** Overconfidence only shows the level of confidence, not whether people
know when they have not understood something. Per condition: the Brier score and the resolution (AUROC of confidence
for a correct answer, pooled over people).

### Descriptive

**Manipulation check: was the code read?** Per condition, from the time budget: time in the review at the pause
until the decision (`stage1DwellMs`, also per 100 changed lines), review code time and final-look code time, where
code time means code on screen in the changes view or the file view, and the share of reviews with no hunk on screen.
The hunk measures (`hunksViewed…`, coverage, "no hunk on screen") only see the changes view, so they are a lower bound
when people read in the file view; the time budget's code time is the main check for H1: the key can only help if
that code is read. Not a reason to exclude a feature: reading time depends on the condition.

**Time budget.** Per measured feature, `analysis/time-budget.ts` splits the time from `trial_start` to `trial_end`
into reading and approving the plan, waiting for the agent before and after the review, the review at the pause
(code in the changes view or file view, pause question, terminal, idle, unfocused, other), writing the message after a
rejection, the final look (code on screen vs. other) and the three end questions. It reads the event logs after the
fact; the harness and `trials.csv` do not change and the practice feature is left out. Per condition it reports
medians and shares of the feature time and the ratio of review time to waiting time. The segments add up to the
feature's total time; a small `other` holds `trial_start` to `plan_shown`, the BATCH close-out after an accept and
any gap between logged boundaries. BATCH has no pause partway: its review is at the end and all its building time is
before that review; only a rejection after the end review gives it a working-after interval. The review parts do not
overlap and add up to the review; idle and unfocused can therefore be smaller than the `…Stage1` columns, which
count them independently. Logs of the old harness have the pause question in a separate `stage2` window; there it
counts as the pause question. In current logs it is inside phase `stage1` and cannot be separated. Descriptive only,
no test.

**Waiting time.** The time budget also splits each wait for the agent into *away* (window unfocused or idle, idle
after 30 s without input), *read ahead* (focused, not idle, and code on screen in the changes view or a file view, the
same `ui_diff_view` signal as review code time) and *watch* (focused, not idle, no code on screen: following the agent
in the chat). The parts are exclusive and add up to the wait. Per condition it reports their shares separately for the
wait before the pause and the wait after it; BATCH has only the former unless its end review is rejected. Descriptive
only and not tested, fixed before data collection. The key argument suggests that after a MILESTONE pause people may
read ahead more than in BATCH, where the review comes at the end; this is exploratory, because waiting is observed and
not manipulated, so the comparison is correlational.

Also: the pause question share correct per condition (descriptive), mental effort (Paas 1–9), "The agent stopped for
my review at a good moment" (`pauseTiming`, 1–7, mean per condition: whether people perceive the critical point as the
better moment), the share of correct decisions, and from the post-survey the preference (which of the two ways of
working, and how strongly) and, per way of working, "helped me understand the code" and "interrupted my work" (1–7).
No tests.

## 4. Covariates and robustness

No covariates in the confirmatory models. Exploratory: NCS-6, S-TIAS, programming experience and AI-assistant use
as additional fixed effects in H1 and H2.

If a model does not converge or is singular, random effects are dropped in this order: `feature:item`, `feature`.
The participant intercept always stays. Singular fits (a variance estimated as zero) are common at N ≈ 30, because the
feature variance rests on six features; they are reported, not a reason to change the model.

## 5. Power

Low power at N ≈ 30 is accepted as a limitation of the master's thesis (agreed with the supervisor).

Estimated by simulation (`analysis/power.R`, results in `analysis/scenario/power.txt`): many fictitious studies on the
real design, each analysed exactly as above (250 per scenario and N; `Rscript analysis/power.R 250 24,30,36`).
Assumed, in log-odds: the key adds 0.4 to the builds-on question at MILESTONE (H1), the decision 0.3 to the
critical-point question beyond the 0.3 that any pause adds to the question about the step it follows (H2). At N = 30:

| Key effect on the builds-on question | H1a M vs. B | H1b M vs. N | both |
|---|---|---|---|
| none | 2 % | 1 % | 1 % |
| 0.25 | 4 % | 3 % | 1 % |
| 0.4 (assumed) | 8 % | 6 % | 2 % |
| 0.6 | 22 % | 13 % | 10 % |
| 0.8 (what the old plan assumed for the critical-point question) | 36 % | 20 % | 16 % |
| none, only having seen the code helps | 2 % | 3 % | 1 % |

H2 has about 20–30 % per contrast at N = 30 under the assumed effects. At N = 36 every value rises by a few points.
H1b is the hardest contrast by design: in 3½ of 6 features NON_MILESTONE's pause shows the code the builds-on
question asks about, which works against MILESTONE. The false-positive rate stays at or below 5 % without an effect.
At the planned N, H1 therefore detects only a key effect much larger than assumed; a null is inconclusive. The
assumptions are guesses until the pilot.

**The combination question** has no test and so no power. An equivalence test at ±5 points, simulated earlier,
succeeded in 0 % of studies in every scenario: its 90 % CI is wider than the bounds at this N. Showing "no cost" would
take many more participants; the combination question is therefore reported as estimates only (§3).
