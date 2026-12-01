# Analysis plan

What is tested, with which model, on which data. Written before any data are collected; the code is
`analysis/analyze.R`, and `analysis/simulate.R` runs it on fictitious data.

There is **one research question**: does a review pause at a critical point (a decision the user story leaves open and
later code builds on) strengthen understanding of that point, compared with an equal pause elsewhere and with a review
of the whole feature at the end? Understanding of the critical point is the primary outcome (H2); whether the pause
costs understanding elsewhere is H1; bug detection, confidence and changed decisions are secondary (H3–H5). They are
the analyses of those outcomes, not five research questions. The argument is in [study-design.md](study-design.md).

## 1. Design and data

- **N is not fixed:** as many people as the thesis allows, about 30 planned. Sessions run in group order (0–5): locally
  `study-harness/scripts/run-session.sh` picks the next group, and online Conditioner gives a new participant the
  group with the fewest participants who count; the round alternates within each group
  (`study-harness/deploy/make-conditions.mjs`). So at any N the six groups differ by at most one person, except for a
  short time after a dropout, until the next participant takes their place; the mixed models do not need equal
  groups. The N reached and the power at it are reported as a limitation. Counts below are for N = 30.
- Per person: 6 measured features, 2 per condition (BATCH, MILESTONE, NON_MILESTONE), in each condition one feature
  without the bug and one with (`Correct`, `Flawed`). The practice feature (`US0`) is not analysed.
- **180 features, 540 questions** (3 per feature, one per asked role: critical point, builds-on, combination;
  `ItemRole` in `shared/src/schema.ts`), **180 per condition**. The critical-point question: 180, **60 per condition**.
  Whether the bug is in the finished code (`flawAtEnd`) comes from the bug check, a script without a question.
- Source: `exports/trials.csv`, one row per feature (columns: `CSV_COLUMNS` in `study-harness/server/src/export.ts`, see
  `docs/data.md`).

| Counts at N = 30 | BATCH | MILESTONE | NON_MILESTONE |
|---|---|---|---|
| Features (`Correct` / `Flawed`) | 30 / 30 | 30 / 30 | 30 / 30 |
| Questions (all / critical point) | 180 / 60 | 180 / 60 | 180 / 60 |
| Features with the bug whose review contained the bug step | 30 | 15 | 15 |
| Changed lines in the review (reference code) | 162–392 | 29–63 | 18–88 |

NON_MILESTONE never pauses after a declarative step (types and constants only, `declarative` in `trial.json`), so
in five features its pause step is fixed and only US1 has two candidates (`docs/stimuli.md`).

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
level, so the condition coefficients are the planned contrasts directly. The two contrasts of each hypothesis are
Holm-corrected; α = .05, two-sided.

**What the two contrasts say.** MILESTONE vs. NON_MILESTONE asks whether it is the critical point or any small
pause: both pause once, partway, after one step of similar size (29–63 vs. 18–88 changed lines), and differ in which
step. MILESTONE vs. BATCH asks whether targeting the critical point beats the status quo, a review of everything at
the end: there the place and the amount of code (one step vs. all four, 162–392 lines) change together, which is
the situation the study starts from (much code at the end). Both stay planned and are reported.

### H2 (primary): understanding of the critical point

> After a pause at the critical point, people answer the critical-point question (how the critical point settled the
> case the user story leaves open) more often correctly than after a review at the end (H2a) or a pause elsewhere (H2b).

Question level, all three questions, binomial (logit):

```
correct ~ regime * item_type + position + (1 | participant) + (1 | feature) + (1 | feature:item)
```

`item_type` is the critical-point question or another question, with the critical-point question as reference. Then
`regimeBATCH` and `regimeNON_MILESTONE` are the two contrasts on the critical-point question. Reported as odds ratios
with 95 % CIs and as shares correct; the result is reported as the size of the gap (how much of the critical point is
lost without a pause there, and how much the pause recovers), not only whether it is significant.

**Sensitivity: without adapted questions.** Where the code as played did something no option said, that outcome replaced
a wrong option (`uK_adapted`). The same model without those questions.

What can dilute H2: every condition ends with a final look at the whole feature (without a decision), so everyone has
seen the code at the critical point by the time of the questions. H2 rests on the pause making the decision stick
beyond having seen it.

### H1: understanding elsewhere, does the pause cost anything?

> After a pause at the critical point, people answer the other questions of the feature (builds-on, combination) about
> as often correctly as after a review at the end (H1a) or a pause elsewhere (H1b).

From the same model: the condition contrasts on `item_type` other (`regime` plus the `regime` × other interaction),
Holm-corrected within H1. The combination question asks how two steps work together, the risk of reading only the
critical points (people who read only as needed miss interactions). A null is read through the equivalence test
below: "no sign of a cost", never "no cost".

**Equivalence.** The smallest difference that matters is 5 points of share correct (`SESOI_POINTS` in `analyze.R`),
fixed before data. For each H1 contrast, two one-sided tests: the contrast is equivalent when its 90 % CI lies within
±5 points, turned into log-odds at MILESTONE's share correct for a typical participant and question. At N = 24–36 the
test cannot succeed (§5), so in practice it marks a null H1 as inconclusive.

A NON_MILESTONE pause can show the code of the builds-on question (usually written after the critical point), which a
MILESTONE pause never shows; H1b may therefore favour NON_MILESTONE on that question.

**Exploratory: beyond the paused step.** A pause, with its pause question, may help the questions about the step it
follows whatever that step is. On the two pause conditions only:

```
correct ~ regime + reviewed + position + (1 | participant) + (1 | feature) + (1 | feature:item)
```

`reviewed` is 1 when the pause followed the question's step (`uK_step`). The condition coefficient is the
critical-point effect beyond having reviewed the step; reported next to H2, not Holm-corrected.
`correct ~ reviewed * item_type + …` separates the "reviewed this step" effect from the "critical point" effect.

**Exploratory: what builds on the critical point.** The builds-on question asks what later code relies on in the
critical point's decision. The code that decides its answer is usually written after the critical point, so a
NON_MILESTONE pause after that step shows it, and a MILESTONE pause cannot. Reported as shares correct per condition
and role, and as `correct ~ regime + position + (1 | participant) + (1 | feature)` on the builds-on questions alone.

### H3 (secondary): bug detection

> When the pause is at the critical point, people tell code with the bug from code without it better than in the other
> conditions.

Signal detection as a probit model on the first decision (before the pause question):

```
reject ~ regime * flawed + flawed:flaw_position + position + (1 | participant) + (1 | feature)
```

The `flawed` coefficient is d′ in the reference condition, `regimeX:flawed` the difference in d′; the intercept gives
the criterion c (tendency to reject). d′ per person is not estimable (one feature with the bug and one without per
condition).

**The bug as played.** `flawed` is whether the code under review had the bug at the first decision (`flawAtDecision`,
from the bug step's pause question, whose answers differ between the variants): the agent may not write a bug it was
told to, or make the wrong decision unasked in a feature without the bug (`Correct`). Where the bug step was not
written yet, the decision could not depend on it, and the assigned variant stands; features where the code does
something else (`unknown`) are left out. Sensitivity: the same model on the assigned variant. Reported with it, per
variant: the bug at the first decision and in the graded code (`flawAtEnd`), and the share of features whose critical
point came out as scripted (`openCaseAsScripted`).

**Where the bug lies relative to the pause** (`flaw_position`, from `flawStep` and `pauseStep`): in the review (the
paused step, or BATCH, which shows all of them), written before the pause (in the files, not in the review), or not
written yet. The bug lies in the critical-point step in three features and in the NON_MILESTONE pause in three others,
so the review contains it in every BATCH feature and in half of the MILESTONE and NON_MILESTONE features:

| Bug step at N = 30 (features) | in the review | before the pause | not yet written |
|---|---|---|---|
| BATCH | 60 | – | – |
| MILESTONE | 30 | 10 (US2) | 20 (US3, US4) |
| NON_MILESTONE | 30 | 15 (US1 round 1, US6) | 15 (US1 round 0, US5) |

`flawed:flaw_position` takes out what could not be seen, so `regimeX:flawed` compares d′ when the bug step was in
the review. Against BATCH that still differs in the amount of code (one step vs. all four). Also reported: d′ per
condition on only the features with `flawStepReviewed`.

**Exploratory.** The simulation (`analysis/scenario/power.txt`) finds the assumed d′ differences in 2–7 % of studies
at N = 24–36, so H3 is reported as estimates with 95 % CIs and not counted as a test. Without an effect, the covariate
keeps the false positives at the nominal 5 % (without it, MILESTONE vs. BATCH: 8–16 %).

### H4 (secondary): confidence vs. correctness

> A pause elsewhere raises confidence without raising understanding.

Per question, overconfidence = confidence − 100 × correct. Confidence runs from 25 % to 100 % (25, 40, 55, 70, 85, 100):
with four options per question 25 % is guessing, so someone who guesses and says so scores about 0. Linear mixed model
with the same terms as H2 (`lmerTest`, Satterthwaite df). Also reported: mean confidence and share correct per
condition × question type.

**Exploratory: calibration beyond the mean.** Overconfidence only shows the level of confidence, not whether people know
when they have not understood something. Per condition: the Brier score and the resolution (AUROC of confidence for a
correct answer, pooled over people).

### H5 (secondary): changed decisions

Share of features whose decision changed after the pause question, per condition × variant. A logistic mixed model
(`decisionReversed ~ regime + (1 | participant)`) only with at least 10 changed decisions in total; otherwise
descriptive.

### Exploratory: errors that follow the user story

> Without a pause at the critical point, the reviewer's expectation fills the gap: wrong answers on the critical-point
> question fall on the option people expect from the user story alone.

The guessing check (`analysis/pilot/guess-check.ts grade`) writes, per question, the option most often chosen by people
who saw only the user story and the plan (`analysis/pilot/expectation.csv`). On the critical-point questions whose
expected option is not the correct one (gradeable, not adapted, `openCaseAsScripted`): the share of answers on the
expected option per condition, and among the wrong answers compared with one third (errors at random).
`chose_expected ~ regime + position + (1 | participant) + (1 | feature)` only if every condition has at least 10 such
answers; otherwise descriptive. Questions where the expectation is spread evenly add nothing here; that is reported,
not corrected.

### Descriptive

**Manipulation check: was the code read?** Per condition: time before the first decision (`stage1DwellMs`, also per 100
changed lines), time in the changes view at the first decision and in the final look, time for the final look
(`finalReviewMs`), and the share of reviews with no hunk on screen. Not a reason to exclude a feature: reading time
depends on the condition.

Also: mental effort (Paas 1–9), "The agent stopped for my review at a good moment" (`pauseTiming`, 1–7, mean per
condition: whether people perceive the critical point as the better moment), share of correct final decisions, and from
the post-survey the preference (which of the two ways of working, and how strongly) and, per way of working, "helped me
understand the code" and "interrupted my work" (1–7). No tests.

## 4. Covariates and robustness

No covariates in the confirmatory models. Exploratory: NCS-6, S-TIAS, programming experience and AI-assistant use
as additional fixed effects in H2 and H1.

If a model does not converge or is singular, random effects are dropped in this order: `feature:item`, `feature`.
The participant intercept always stays. Singular fits (a variance estimated as zero) are common at N ≈ 30, because the
feature variance rests on six features; they are reported, not a reason to change the model.

## 5. Power

Low power at N ≈ 30 is accepted as a limitation of the master's thesis (agreed with the supervisor).

Estimated by simulation (`analysis/power.R`, results in `analysis/scenario/power.txt`): many fictitious studies on the
real design, each analysed exactly as above. The numbers below are from the design with five questions per feature;
with three questions H2 (one question per feature either way) is about unchanged, the contrasts on the other questions
lose power. To be rerun with three questions and the pilot's variances. With an assumed +16 points on the
critical-point question, N = 30 finds H2 in about 45 % of studies (N = 36: about 57 %, N = 24: about 35 %); 80 % power
for H2 needs about +24 points. The assumptions are guesses until the pilot.

**Where the questions lie** (five-question design). In the scenario `reviewed only` a pause helps the questions about
the step it follows (+0.3 log-odds) and the critical point nothing beyond that; H2 (both contrasts) then comes out
significant in 6–11 % of studies.

**Equivalence.** The equivalence test (±5 points) succeeded in none of the simulated studies at N = 24–36, not even
without any effect: the 90 % CI spanned about ±0.3 log-odds (about ±7 points), wider than the bounds, and with fewer
questions it is wider still. A non-significant H1 therefore stays inconclusive at this N ("no sign of a cost"); the test
keeps it from being read as "no cost".
Showing equivalence at ±5 points would take roughly five times as many participants (from the width of the CI, not
simulated).
