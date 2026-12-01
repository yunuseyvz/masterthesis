# The study on one page

How to explain the study: the core first, then the one idea that most of the machinery follows from, then what the
rest is for. Details are in [study-design.md](study-design.md), [analysis-plan.md](analysis-plan.md) and
[stimuli.md](stimuli.md).

## The core

Developers do not need to understand every line an agent writes, only its **critical points**: the decisions the user
story leaves open and later code builds on. **Does a review pause right at that point help them understand it?**

- An AI coding agent implements six user stories, each in four steps.
- It stops for review in one of three places: right after the critical point (**MILESTONE**), after another step of
  similar size (**NON_MILESTONE**), or only at the end (**BATCH**). Each person sees each condition twice.
- After each feature the code is hidden, and a colleague from support asks **three questions** about what the code
  does: the critical point itself (**open case**, H2, the main question), code that builds on it (**dependency**), and
  two steps working together (**interplay**). The last two (H1) show whether the pause costs understanding elsewhere.

That is all the research question needs.

## The one idea behind the machinery

**The agent is real.** A real model writes the code live, following a hidden script, and sometimes does something
else. So no answer can be fixed in advance: **each question has a small script that runs the case it asks about on
the code that was actually written**, and whatever comes out is the correct answer.

Everything else follows from that:

| Thing | Why |
|---|---|
| A script per question (`understanding.ts`, `probe1–3.ts`, `flaw-check.ts`) | the correct answer is what the written code does |
| `adapted` | the code did something no option said; that outcome replaces a wrong option |
| `gradeable` | the script printed no answer on that code; the item is not graded, not wrong |
| `flawAtDecision`, `flawAtEnd` | whether the planted fault was really in the code, at the first decision and at the end |
| `openCaseAsScripted` | whether the agent settled the critical point as the script says |

## Where the questions are

Each story has a folder `study-harness/trials/USx/`. `trial.json` holds the texts, a script next to it the answers:

| Question | When | Text and options | Answer from |
|---|---|---|---|
| Three understanding questions | after the feature, code hidden | `trial.json` → `understanding.items` | `understanding.ts` |
| One behaviour question | at the pause (BATCH: at the end), code visible, before the final decision | `trial.json` → `probes` (one per step 1–3; the one for the paused step is asked, in BATCH the flaw step's) | `probe1.ts`–`probe3.ts` |
| Flaw check, not a question | after the feature | `trial.json` → `flawCheck` | `flaw-check.ts` |

## What the rest is for (secondary)

- **Correct and Flawed variants, flaw check:** in half the features the agent plants one fault against the story.
  H3 asks whether the pause helps to find it (Accept or Reject).
- **Behaviour question and changing the decision:** at the pause the person answers one question about the code and
  may then change their Accept/Reject. H5 counts those reversals.
- **Confidence per answer:** H4, over- or underconfidence.
- **Guessing check, P3:** before the study, people answer the questions without the code: no question may be
  answerable from the story alone. P3 (exploratory) asks whether wrong answers follow what the story suggests.
