# Recipe: how the study is built

Step by step, how this study was put together and how to rebuild or rerun it. Each step names what it produces, where
that lives, and how it is checked. Details are in the linked documents; this file is the order.

| Phase | What | Detail |
|---|---|---|
| 1 | Question and conditions | [study-design.md](study-design.md) |
| 2 | Base project | `study-harness/project/` |
| 3 | Harness | [harness.md](harness.md) |
| 4 | Features and questions | [stimuli.md](stimuli.md) |
| 5 | Session plan and counterbalancing | `shared/src/session.ts` |
| 6 | Instruments and data | [data.md](data.md) |
| 7 | Analysis plan and power | [analysis-plan.md](analysis-plan.md) |
| 8 | Checks before the pilot | below |
| 9 | Pilot | below |
| 10 | Data collection and analysis | below |

## 1. Question and conditions

1. **Research question:** does a review pause right after a critical point (a decision the user story leaves open and
   later code builds on) help reviewers understand the code that builds on it, compared with an equal pause elsewhere
   and with one review of the whole feature at the end? The argument (the decision is the key to the code that builds
   on it, and a key helps only before that code) is in [study-design.md](study-design.md).
2. **Define the critical point** with three criteria that must all hold: the user story leaves a decision open (more
   than one outcome is reasonable), later code builds on it (tests do not count), and that code does not exist yet
   (so the pause comes before the code that needs the key).
3. **Fix the conditions**, one mandatory pause per feature:
   - BATCH: one review at the end
   - MILESTONE: a pause right after the critical-point step
   - NON_MILESTONE: a pause after another step of similar size
4. **Fix the comparisons:** MILESTONE vs. NON_MILESTONE asks whether the pause right after the decision, before the
   code that builds on it, matters or any small pause does (same number of pauses, similar amount of code, different
   place). MILESTONE vs. BATCH asks whether targeting the critical point beats the status quo; place and amount change
   together.
5. **Fix the design:** within participants, six measured features, two per condition, in each condition one `Correct`
   and one `Flawed` variant, plus one practice feature.

## 2. Base project

1. A small Next.js shop in TypeScript (`study-harness/project/`), in-memory data, no setup. Work on every feature
   starts from a fresh copy of it.
2. Business logic in `src/lib/` without framework imports, so other code can call it directly; tests run with Node's
   built-in runner (`npm test`, Node 24, TypeScript without a build step).
3. The README states conventions (for example "amounts are integer cents") that a bug may contradict.
4. **Made with an LLM:** Claude Opus 5.5 generated the project from fixed requirements (domain, size, simple
   structure, no setup); it was then simplified and shortened by hand. The aim is a small, plain codebase (about 520
   lines of TypeScript in `src/` and `test/`) so that the code around a feature does not become a confounder.
   Prompt: [TODO: link to prompt or chat log]. Recorded under Provenance in [stimuli.md](stimuli.md).

## 3. Harness

The participant works in the real opencode web app (v2.1.3, study build); a real model (DeepSeek V4.1 Flash) plays the
agent live.

1. **Study build of opencode:** `study-harness/agent-ui/build.sh` clones opencode at the pinned tag, adds the study
   module (`agent-ui/study/`) and applies `agent-ui/opencode.patch`. Output: `agent-ui/dist`.
2. **The agent's script:** the study server sits between opencode and the model (`server/src/live.ts`). It adds
   `trials/drehbuch.md` and the feature's script to the system prompt on the way upstream, so neither opencode nor the
   participant's terminal can read it.
3. **Pause as a tool:** the agent calls `review_checkpoint` after steps 1–3 in every condition. The server answers at
   once or holds the call while the participant reviews. So the conversation looks the same in every condition and
   the pause does not depend on the model stopping by itself.
4. **What a pause shows:** after each step the server commits the work, so at a pause the working tree holds exactly
   the paused step. The changes view shows only the working tree ("Git changes") and reloads when a review starts.
   Before the final look the server resets these commits (the files stay), so in every condition it shows the whole
   feature.
5. **Plan on screen:** fixed public text per feature, the same in both variants; the model's own plan is not shown.
6. **Grading on the code as played:** answers are scored by running each feature's grading scripts on the code the agent
   actually wrote, as a separate user in a private directory.
7. **Isolation, limits, deployment:** see [harness.md](harness.md) (sandbox users, inactivity limits 10 + 10 min and
   120 min, Conditioner).

Check: `npm run typecheck` and `npm test` (unit, flow and `trials` tests; `OPENCODE_IT=1` adds real-opencode tests).

## 4. Features and questions

Every feature is made by the nine-step recipe in [stimuli.md](stimuli.md). In short:

| # | Step | By |
|---|---|---|
| 1 | Choose the slot: critical point and bug step (fixed spread across the six features) | hand |
| 2 | Write the user story and acceptance criteria; name the critical point and its two reasonable solutions | LLM draft allowed, decided by hand |
| 3 | Choose the bug: which criterion it contradicts, which input shows it | LLM proposals allowed, chosen by hand |
| 4 | Agent scripts (`Correct`, `Flawed`) and the public plan | LLM draft allowed |
| 5 | Pause questions, three end questions with four options each, and the bug check | LLM draft allowed |
| 6 | Files in `trials/<id>/`, one live run, the checked reference code | `npm test` |
| 7 | Evaluation matrix: several live runs per variant | live runs |
| 8 | Guessing check without code; gives the expected option per question | 6–8 people |
| 9 | Contestability check | 3–5 people |

Every use of an LLM is recorded under Provenance in [stimuli.md](stimuli.md).

## 5. Session plan and counterbalancing

1. `shared/src/session.ts` turns participant ID, seed, group and round into a session plan.
2. **Order:** a 6 × 6 Williams design (`WILLIAMS_6`) fixes the order of the six features per group.
3. **Conditions:** feature *s* in group *g* gets cell (*s* + *g*) mod 6 of the six condition × variant cells, so across
   the six groups every feature meets every cell once.
4. **NON_MILESTONE pause step:** never after a declarative step; where two steps qualify (only US1), the round
   alternates them.
5. **Pause question:** the paused step's; BATCH asks the NON_MILESTONE step's (US1: step 1 or 3 with the round).
6. **Option order:** shuffled per participant from the seed.
7. **Assignment:** `run-session.sh` (or Conditioner's six groups, with the round alternating within each) fills the
   groups in turn, so at any N they differ by at most one person.

## 6. Instruments and data

Session flow: consent (Conditioner's entry page) → questionnaire → introduction → guided practice (US0) → summary page →
three features → short break → three features → preference (which way of working, how strongly) and two statements
per way of working → debrief. A question mark at the top right opens a help window: the scenario from the
introduction, text size, contrast and theme, the contacts (as on the consent page, with the participant ID), and
ending the study (with a confirmation; data so far kept).

| When | What |
|---|---|
| Before | Demographics and experience; Need for Cognition (6 questions) with an attention check; trust in AI coding assistants (3 questions, 1–7) |
| Per feature, at the review | Pause question (may run the code, "I don't know" allowed), then accept or reject; after a rejection one message to the agent |
| Per feature, after it, code hidden | Three end questions (critical-point, builds-on, combination), each with confidence (25–100 %); mental effort (Paas, 1–9); "The agent stopped for my review at a good moment" (1–7) |
| After | Which way of working they preferred and how strongly; per way of working "helped me understand the code" and "interrupted my work" (1–7); free text; debrief |
| Throughout | Timings, interactions in the changes view, files, terminal, the agent session, a screen recording |

Everything recorded is listed in [data.md](data.md); exports go to `exports/` (`trials.csv`, a bundle and events per
session).

## 7. Analysis plan and power

1. **Write the plan before data:** [analysis-plan.md](analysis-plan.md), H1 (primary, builds-on), H2 (prerequisite,
   critical-point), the combination question (descriptive), H3 (descriptive), H4, models, exclusions, stopping
   rule.
2. **Code it:** `analysis/analyze.R` runs the planned models on `trials.csv`.
3. **Test it on fictitious data:**
   ```sh
   npx tsx analysis/design.ts 30 > design.csv
   Rscript analysis/simulate.R design.csv trials.csv
   Rscript analysis/analyze.R trials.csv
   ```
4. **Power by simulation:** `Rscript analysis/power.R 250 24,30,36` (about 40 min on 4 cores); results in
   `analysis/scenario/power.txt`. Re-run for the builds-on question as primary and the pilot's variances.
5. **Time budget (descriptive):** `npx tsx analysis/time-budget.ts EXPORT_DIR > time-budget.csv` writes one row per
   measured feature and prints the per-condition summary; the practice feature is left out. It reads the event logs
   after the fact, so nothing in the harness or `trials.csv` changes. Old logs with a separate `stage2` pause question
   are counted with both windows as the review at the pause.

## 8. Checks before the pilot

| Check | How | Passes when |
|---|---|---|
| Tests | `npm run typecheck`, `npm test` | no errors |
| Evaluation matrix | `server/src/live-run.ts` several times per feature and variant | the bug is written, every question can be graded |
| Guessing check | 6–8 people outside the sample: `npx tsx analysis/pilot/guess-check.ts sheet SEED`, then `grade SEED:answers.txt …` (writes `analysis/pilot/expectation.csv`) | overall not above chance (one-sided p < .05, as the command prints); on each critical-point question the answers do not converge on the correct option and spread over at least two of the reasonable ones |
| Critical-point criterion | `npm test` (`trials.test.ts`: later code builds on the critical point, at the pause no code does yet) | passes; replaces a second rater, together with the guessing check |
| Contestability | 3–5 people judge `Correct` and `Flawed` against the user story, blind | `Flawed` seen as a bug, `Correct` not |
| Walkthrough | one whole session clicked through in a browser as a participant (`run-session.sh --demo`) | every phase works, the review shows the right code |

## 9. Pilot

1. A few sessions with real people, run exactly as the study.
2. Read them with `npx tsx analysis/pilot/pilot-check.ts EXPORT_DIR`: session length, difficulty per question and role,
   share correct per position, idle stretches per phase, and the premise check.
3. **The premise (fixed rule):** the critical-point question and the builds-on question in BATCH and NON_MILESTONE
   (no pause at the critical point) must each be answered correctly clearly less than almost always, below 90 %
   overall. A feature whose critical-point or builds-on question everyone gets right there is too easy: rework the
   question or the critical point. At 90 % or more overall the premise is not met for this material; it must get
   harder before data collection. Also look at the reading times at the pause and in the final look.
4. **If the session is too long:** median over 75 min: move "good moment" to the post-survey as well; over 90 min:
   decide with the supervisor.
5. Change only stimuli and limits, never the hypotheses; rerun power with the pilot's baseline and variances only.
6. Pilot data are not analysed with the study data.

## 10. Data collection and analysis

1. Run sessions in group order (`study-harness/scripts/run-session.sh`, or online through Conditioner).
2. During collection check only exclusions and technical problems (`featureComplete`, `pauseMissed`, attention check),
   never the outcomes.
3. Stop by schedule or participant supply, never by results.
4. Analyse once: `Rscript analysis/analyze.R exports/trials.csv [excluded IDs]`.

## Decision log

Decisions that shaped the study, with their reason. Details in the linked documents.

| Date | Decision | Reason |
|---|---|---|
| 19.10.2026 | One small, plain base project (a shop), generated by an LLM and simplified by hand | Unfamiliar or complex surrounding code would add a confounder to understanding |
| 07.11.2026 | User stories carry acceptance criteria; the bug contradicts one of them | Without a criterion a bug is a matter of opinion, and bug detection has no ground truth |
| 09.11.2026 | A bug in the critical-point step is a separate wrong decision; the decision at the critical point is settled the same way in both variants | The user story leaves the decision at the critical point open; a bug must contradict an acceptance criterion |
| 15.11.2026 | H1 is understanding of the whole feature (all five questions), also reported without the bug question | One question per feature is too noisy; the bug question is answerable from the criterion in the `Correct` variant |
| 18.11.2026 | Pause questions ask for the consequence of an input, never a constant or type | A lookup question is an easier pause; checking that something exists is not understanding |
| 21.11.2026 | The pause is mandatory; only an inactivity guard limits time (10 + 10 min, 120 min cap) | Supervisor meeting 19.11; the guard protects the server, it is not a review budget |
| 21.11.2026 | NON_MILESTONE never pauses after a declarative step | Such a pause shows nothing to run and would not be comparable |
| 21.11.2026 | Three statements about each review (1–7), descriptive only | How the pause felt, without adding tests |
| 21.11.2026 | Bug detection (H3) gets the bug's position relative to the pause as a covariate and is exploratory | Whether a bug could be seen decides detection; power is only 2–7 % |
| 21.11.2026 | N is not fixed (about 30); collection stops by schedule, analysis once | Stopping on results inflates false positives |
| 21.11.2026 | Recipe for stimuli; steps 1–3 by hand, LLM use recorded | Supervisor meeting 19.11: the stimuli must be reproducible |
| 21.11.2026 | Answer options reworded so the correct one no longer stands out by length or an explanation | The longest option was correct in 13 of 30 questions |
| 22.11.2026 | The changes view shows only the working tree and reloads at each review | In the walkthrough a pause showed no code, or all earlier steps together |
| 24.11.2026 | User stories use everyday shop terms (product, seller, refund, bill) instead of business jargon (SKU, tenant, SLA, invoice, gateway); logic, critical points, bugs and answers unchanged | Jargon from one domain would make understanding depend on domain knowledge, a confounder |
| 24.11.2026 | Base project and the LLM's part in steps 2–3 recorded as they happened | The user stories' wording, criteria and proposals for critical points and bugs came from an LLM; the documents must say so |
| 27.11.2026 | An answer whose grading script prints no answer on the code as played is missing, not wrong | Counted as wrong, a gap in the grading looked like a gap in understanding, and the CSV could not tell them apart |
| 27.11.2026 | H3 uses the bug as played at the first decision; the assigned variant is a sensitivity analysis | A bug the agent did not write, or wrote unasked in a `Correct` variant, decides what there was to detect |
| 27.11.2026 | H1 is also reported beyond the paused step, power is simulated for a pause that only helps what it shows, and a null H1b is read through an equivalence test (±5 points) | MILESTONE pauses after the step of more questions (14 vs. 10 of 30); at about 50 % power a plain null on H1b would say nothing |
| 27.11.2026 | Grading scripts print an outcome no option names in the options' form, or with `?` (not graded) | Raw outputs such as `It answers 404` replaced a wrong option and stood out as the right one |
| 01.12.2026 | The argument is critical points: engineers need the decisions the user story leaves open and later code builds on, not every line. H2 (the critical-point question) is primary; H1 runs on the other questions and asks whether the pause costs anything elsewhere | The critical-point criterion was derived from where intervening pays off, but the outcome is understanding; this links the two. "Timing" left the subtitle: the study varies which step, not when |
| 01.12.2026 | Three end questions asked instead of five (critical-point, builds-on, combination); the bug and emergent questions are not shown, their grading scripts still run (`flawAtEnd`) | Session length: 14 answers per feature were too many. The bug question is answerable from the criterion in the `Correct` variant, the emergent question depends on the agent; the combination question stands for the risk of reading only critical points |
| 01.12.2026 | Per feature only "good moment"; "helped" and "interrupted" once in the post-survey, per way of working | Shorter; only a per-feature statement shows whether people perceive the critical point as the better moment |
| 01.12.2026 | A short break after the third feature, and a help window (question mark) with the scenario, text size, contrast, theme and ending the study | Fatigue in a 60-minute session; participants forget the role-play |
| 01.12.2026 | No second rater for the critical points: the guessing check (6–8 people) and a test on the reference code check the criterion | The critical points are a designed property of the stimuli; the study no longer claims the criterion picks the right step in free agent runs |
| 01.12.2026 | The bug and emergent questions are removed from the features; the bug question's grading script becomes the bug check (`flawCheck`: a scenario, a grading script, the expected output per variant), without a question | Defined but not asked, they made the material hard to follow; only the bug's grading script was still used (`flawAtEnd`) |
| 02.12.2026 | The participant-facing words are explained: the welcome page shows an example with marks, the help window lists user story, acceptance criteria, plan, changes | Pilot feedback: it was not clear what a user story is. The bug breaks an acceptance criterion, so knowing that the criteria are binding is needed to find it (H3) |
| 04.12.2026 | The key argument: the decision at the critical point is the key to the code that builds on it, and a key helps only before that code. The builds-on question is primary (H1), the critical-point question the prerequisite (H2), the combination question exploratory; this supersedes the 01.12 choice of the critical-point question as primary and its "varies which step, not when" framing | The old justification was circular: the MILESTONE pause shows exactly the code the critical-point question asks about, so a better result was expected from exposure alone ("shown, so known"). In all features the builds-on question asks about code written after the critical point, so a MILESTONE pause never shows it; exposure favours NON_MILESTONE, the key favours MILESTONE. Built on branch `key-argument`, adopted and merged into `main` on 05.12.2026 |
| 04.12.2026 | The pause question comes before the decision on one review screen; Accept and Reject stay greyed out until it is answered. H5 (changed decisions) is gone; H3 becomes descriptive | Without a decision before the question there is no earlier decision to change; the question makes people work through the step before deciding. It can also point to the bug, so bug detection can no longer be attributed to the place of the pause |
| 04.12.2026 | BATCH asks the NON_MILESTONE step's pause question, not the bug step's | Without a decision before it, nothing needs the bug step's question in BATCH; with the critical-point step's, BATCH would get the key before the final look in US1, US5 and US6, and the question would point at the bug in every feature |
| 04.12.2026 | The pilot premise also covers the builds-on question: in BATCH and NON_MILESTONE it must be answered correctly below 90 % | H1 is now the primary test; if the builds-on question is almost always correct without a pause at the critical point, there is no room to detect the key |
| 04.12.2026 | Hypotheses fixed: H1 (builds-on, primary) and H2 (critical-point, prerequisite) tested, Holm within each; H4 secondary; the combination question and H3 (bug detection) descriptive, no test; P3 removed. Bugs and six features stay | The combination question stays so the end questions do not reveal the critical point and to answer "it costs elsewhere", but its equivalence test can never succeed at this N. Bug detection is not equally visible across conditions (BATCH always sees the bug) and the pause question can point to it. P3 would end up descriptive at this N and is not needed for H1; the guessing check stays for the criterion |
| 05.12.2026 | Time budget per feature and condition, descriptive, computed after the fact from the event logs; no harness change and no new `trials.csv` columns | The supervisor asked several times how waiting for the agent, reviewing, writing and reading code relate; the event log already records the phase boundaries and the review states |
| 05.12.2026 | The review buttons read only "Accept" and "Reject"; the hint on where to look shows only in the practice; the help window gets a contact window (the consent page's three contacts and the participant ID) | "Reject / flag defect" pointed people at hunting bugs, which bears on bug detection (H3); after the practice the hint only repeated what people knew. Participants need a way to reach the investigators during the session |
| 01.12.2026 | Low power at N ≈ 30 is a limitation, not a reason to redesign | Supervisor |
| 27.11.2026 | The final look shows the whole feature in every condition | Before, the steps before a pause never appeared in the changes view. NON_MILESTONE pauses later on average (step 2.5 vs. 2.0), so 8 of 30 questions asked about code it never showed as a diff (MILESTONE: 1), and in 3.5 of 6 features the critical-point step's code itself; the comparison would have measured exposure, not the place of the pause |

## Open

- Evaluation matrix done (see [stimuli.md](stimuli.md)); guessing check and contestability check have not run yet.
- Before going online: see "Still missing" in [harness.md](harness.md).
