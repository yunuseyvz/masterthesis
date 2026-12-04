# The study on one page

How to explain the study: the core first, then the one idea that most of the machinery follows from, then what the
rest is for. Details are in [study-design.md](study-design.md), [analysis-plan.md](analysis-plan.md) and
[stimuli.md](stimuli.md). The words used here, and what the code and data call them, are in the table at the end.

## The core

Developers do not need to understand every line an agent writes, only its **critical points**: the decisions the user
story leaves open and later code builds on. **The decision at a critical point is the key to the code that builds on
it, and a key only helps if you get it before you read that code.** So the pause belongs right after the decision and
before the code that builds on it.

**Does a review pause right after a critical point (a decision the user story leaves open and later code builds on)
help reviewers understand the code that builds on it, compared with an equal pause elsewhere and with one review of
the whole feature at the end?**

- An AI coding agent implements six features, each in four steps.
- It stops for review in one of three places: right after the critical point (**MILESTONE**), after another step of
  similar size (**NON_MILESTONE**), or only at the end (**BATCH**). Each person sees each condition twice.
- At the pause (BATCH: at the end) one review screen shows the changes, Files and terminal. The **pause question**
  with its options comes first; Accept and Reject stay greyed out until it is answered. Then the decision, and after a
  rejection one message to the agent. BATCH asks the NON_MILESTONE step's pause question.
- After the feature the code is hidden, and a colleague from support asks **three end questions** about what the code
  does: what later code makes of the critical-point decision (**builds-on question**, H1, the main question), how the
  critical point itself settled the case the user story leaves open (**critical-point question**, H2, the prerequisite:
  did the decision get across?), and how two steps work together (**combination question**, exploratory: does the
  pause cost understanding elsewhere?).

That is all the research question needs.

## The one idea behind the machinery

**The agent is real.** A real model writes the code live, following the agent's script, which the participant cannot
see, and sometimes does something else. So no answer can be fixed in advance: **each question has a small grading
script that runs the case it asks about on the code that was actually written**, and whatever comes out is the correct
answer.

Everything else follows from that:

| Thing | Why |
|---|---|
| A grading script per question | the correct answer is what the written code does |
| `adapted` | the code did something no option said; that outcome replaces a wrong option |
| `gradeable` | the script printed no answer on that code; the question is not graded, not wrong |
| `flawAtDecision`, `flawAtEnd` | whether the planted bug was really in the code, at the review and at the end |
| `openCaseAsScripted` | whether the agent settled the critical point as the script says |

## Where the questions are

Each feature has a folder `study-harness/trials/USx/`. `trial.json` holds the texts, a script next to it the answers:

| Question | When | Text and options | Answer from |
|---|---|---|---|
| Three end questions | after the feature, code hidden | `trial.json` → `understanding.items` | `understanding.ts` |
| One pause question | at the pause (BATCH: at the end), code visible, before the decision | `trial.json` → `probes` (one per step 1–3; the paused step's, in BATCH the NON_MILESTONE step's) | `probe1.ts`–`probe3.ts` |
| Bug check, not a question | after the feature | `trial.json` → `flawCheck` | `flaw-check.ts` |

## What the rest is for (secondary)

- **With and without a bug:** in half the features the agent plants one bug against the user story (variant
  `Flawed`). H3 describes whether the pause helps to find it (Accept or Reject); the pause question can point to the
  bug, so this is descriptive (estimates with 95 % CI, no test).
- **Confidence per answer:** H4, over- or underconfidence.
- **Pause question answers:** the share correct per condition, descriptive.
- **Guessing check, P3:** before the study, people answer the questions without the code: no question may be
  answerable from the user story alone. P3 (exploratory) asks whether wrong answers follow what the story suggests.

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
