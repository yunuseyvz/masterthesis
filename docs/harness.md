# Study harness

Participants work in [opencode](https://opencode.ai) v2 (its own web app, in a study build). A real model plays the
agent live. The study server sits between opencode and the model: it adds the agent's script for each feature to
the agent's system prompt and serves a `review_checkpoint` tool that it holds while the participant reviews.

```
browser ── HTTP/WS ──► study server (Fastify)
                         ├─ /_study/*   study API, telemetry, recording
                         ├─ /api, /auth proxy to opencode (blocklist, password)
                         └─ /*          agent-ui/dist (the web app)
                       opencode serve (sandbox uid) ──► live endpoint ──► model
                         └─ review_checkpoint (MCP) ── held while the participant reviews
```

## Layout

| Path | Contents |
|---|---|
| `shared/src/` | Session plan, feature results, UI events, seeded PRNG |
| `study-harness/server/src/` | `machine.ts` state machine, `live.ts` model endpoint, `checkpoint.ts`, `agent.ts` (opencode host), `workspace.ts`, `runner.ts` (grading), `export.ts` |
| `study-harness/agent-ui/` | Study module and patch for opencode's web app |
| `study-harness/trials/` | `drehbuch.md` and one folder per feature: `trial.json`, the agent's scripts, pause-question and end-question grading scripts, `reference/` |
| `study-harness/project/` | The Next.js project every feature starts from |
| `study-harness/scripts/` | `run-session.sh`, `forward.mjs`, `play-session.py`, `fetch-study-data.sh` |
| `study-harness/deploy/` | Condition generator for the fork's `conditions.json`, `code-pause/` (backups on the study VM) |
| `conditioner/` | Submodule: the Conditioner fork the online study runs on, see [conditioner-fork.md](conditioner-fork.md) |
| `thesis/` | Submodule: the thesis in LaTeX |
| `analysis/` | Analysis, simulation and power code |

## How a feature runs

1. A fresh copy of the project is created. The brief is sent in Plan mode in the background; the participant sees the
   feature's public plan, not the model's.
2. **Approve plan** starts the build. The agent works in four steps and calls `review_checkpoint` after steps 1–3.
3. Depending on the condition the call returns at once or is held. When held, the changes view shows exactly that
   step. BATCH reviews once at the end. The pause question is the paused step's; BATCH asks the NON_MILESTONE step's
   (US1: step 1 or 3 with the round).
4. At the pause (BATCH: at the end) one review screen shows the changes view, Files and terminal. The pause question
   with its options sits in the bar at the bottom; Accept and Reject stay greyed out until it is answered; then the
   decision. After a rejection, the agent asks what to change, the participant answers once in the message box, the
   agent fixes the step and finishes. After an acceptance, the agent goes on.
5. Then the final look without a decision shows the whole feature in every condition: the commits that limited the
   pause to one step are reset, the files stay. Three end questions with confidence, then mental effort. Answers are
   graded by running the feature's grading scripts on the code the agent wrote.

Session flow: questionnaire → welcome (Shopfront) → practice feature with a guide → "You're ready" summary → up to
six features, without a break (the time limit ends the session earlier; the pages never name the total) → preference
(which way of working, how strongly) → debrief. The terminal
toggle at the top right, next to the review toggle, opens the terminal in every phase of a feature, also while the
agent works. The question
mark at the top right opens the help window (the scenario, text size, contrast, theme, the contacts, ending the study). The guide (`agent-ui/study/tour.tsx`) runs only
in the practice: a spotlight and a card per part of the screen, and in the first review three tasks (open a changed
file, open a file via Files, run `npm test`), then the pause question, before Accept and Reject unlock. Only the
practice's review shows the hint on where to look (changes view, Files, terminal). The practice's
plan is prepared while the questionnaire is filled in. The practice asks two end questions (the critical-point
question and a builds-on question) instead of three; its answers are not analysed. The welcome page explains who is
who at Shopfront (sellers, customers, clients, the payment provider) with a small diagram.

## Design decisions

- **The agent's script is added on the way to the model**, not in `AGENTS.md` or opencode's config, because the
  participant's terminal can read those.
- **The checkpoint is a tool**, called in every condition, so the conversation looks the same everywhere and the pause
  does not depend on the model stopping by itself.
- **The pause question comes before the decision**, on the same screen. The decision is made after working through the
  step; without a decision before the question there is no earlier decision to change, and the question can point to
  the bug.
- **BATCH asks the NON_MILESTONE step's pause question.** Without a decision before it, nothing needs the bug step's
  question in BATCH; with the critical-point step's, BATCH would get the key before the final look in US1, US5 and
  US6, and the question would point at the bug in every feature.
- **The bug is a wrong design decision**, stated as the team's final decision, not an obvious coding mistake. Models
  refuse or overdo obvious coding mistakes.
- **The plan on screen is fixed text.** A model-written plan leaks instructions and differs between variants.
- **Questions are graded on the code as played.** If the code does something no option says, that outcome replaces a
  distractor.

## Isolation

- The server runs as root only to start opencode as a sandbox uid, which owns only the feature repositories and
  opencode's home. Code, feature definitions, answer keys and exports are `0700`.
- Grading runs the participant's code as a third uid, in a private directory, with an empty environment.
- The server reads project files as their owner and gives git no environment; the participant controls links, hooks
  and git config.
- At startup the server verifies the paths are unreadable and refuses to start otherwise.
- Known gap: the terminal can reach the model endpoint and checkpoint server over loopback. Acceptable when
  supervised; online, the pod has no internet either (see Online deployment).

## Running

```bash
study-harness/scripts/run-session.sh            # one session in a container
npm install && npm run build                    # local development, no isolation
npm test                                        # unit and flow tests; OPENCODE_IT=1 adds real-opencode tests
```

Key environment variables: `PARTICIPANT_ID`, `STUDY_SEED`, `STUDY_GROUP`, `LIVE_MODEL`, `LIVE_API_KEY`,
`LIVE_UPSTREAM`, `EXPORT_DIR`, `SANDBOX_UID`, `PROBE_UID`, `AGENT=fake` (no model, for tests). All of them are read in
`study-harness/server/src/main.ts`.

**Inactivity limits** protect the server from sessions nobody is at (minutes, `0` = off):

| Variable | Default | Effect |
|---|---|---|
| `STUDY_AFK_WARN_MIN` | 10 | Without input while it is the participant's turn (not while the agent works), "Are you still there?" appears; Continue resets it |
| `STUDY_AFK_ABORT_MIN` | 10 | Without an answer to that prompt, the session ends (`session_abandoned`): end page, sandbox processes killed, no bundle, so it does not count towards the group balance (online, the participant stops counting once the pod has stopped). At the debrief it is exported as after Finish |
| `STUDY_MAX_SESSION_MIN` | 120 | Hard cap in every phase, also while the agent works |

A closed window ends the same way. Conditioner's own idle stop is only the second line.

**The time limit** is part of the design, not server protection: `STUDY_TIME_LIMIT_MIN` (default 60, `0` = off). After
each measured feature, if that many minutes have passed since the practice started (the questionnaire and the welcome page do not
count), no further feature starts and the
post-survey follows (`time_limit_reached`), which says the time is up. The first measured feature always starts. The
next feature's plan is not prepared once the limit has passed. See [analysis-plan.md](analysis-plan.md) §1.

`study-harness/server/src/live-run.ts` plays one feature against the real model without a participant.

## Before and during data collection

The analysis plan is [analysis-plan.md](analysis-plan.md); `analysis/analyze.R` implements it. Fictitious data, the
analysis and the power simulation:

```sh
npx tsx analysis/design.ts 30 > design.csv
Rscript analysis/simulate.R design.csv trials.csv
Rscript analysis/analyze.R trials.csv
Rscript analysis/power.R 250 24,30,36          # about 40 min on 4 cores; analysis/scenario/power.txt
npx tsx analysis/time-budget.ts EXPORT_DIR > time-budget.csv
```

The time budget writes one row per measured feature and prints the per-condition summary; the practice feature is
left out. It reads the event logs after the fact, so the harness and `trials.csv` do not change.

**Checks before the pilot:**

| Check | How | Passes when |
|---|---|---|
| Tests | `npm run typecheck`, `npm test` | no errors |
| Evaluation matrix | `server/src/live-run.ts` several times per feature and variant | the bug is written, every question can be graded |
| Critical-point criterion | `npm test` (`trials.test.ts`: later code builds on the critical point, at the pause no code does yet) | passes; replaces a second rater |
| Walkthrough | one whole session clicked through in a browser as a participant (`run-session.sh --demo`) | every phase works, the review shows the right code |

**Pilot.** A few sessions with real people, run exactly as the study, read with
`npx tsx analysis/pilot/pilot-check.ts EXPORT_DIR`: session length, difficulty per question and role, share correct per
position, idle stretches per phase, and the premise check.

**The premise (fixed rule):** the critical-point question and the builds-on question in BATCH and NON_MILESTONE (no
pause at the critical point) must each be answered correctly clearly less than almost always, below 90 % overall. A
feature whose critical-point or builds-on question everyone gets right there is too easy: rework the question or the
critical point. At 90 % or more overall the premise is not met for this material; it must get harder before data
collection. Also look at the reading times at the pause and in the final look.

If the session is too long (median over 75 min), move "good moment" to the post-survey as well; over 90 min, decide
with the supervisor. Change only stimuli and limits, never the hypotheses; rerun power with the pilot's baseline and
variances only. Pilot data are not analysed with the study data.

**Data collection.** Run sessions in group order (`study-harness/scripts/run-session.sh`, or online through
Conditioner). During collection check only exclusions and technical problems (`featureComplete`, `pauseMissed`, the
attention check), never the outcomes. Stop by schedule or participant supply, never by results. Analyse once:
`Rscript analysis/analyze.R exports/trials.csv [excluded IDs]`.

## Changing things

- **A feature:** edit the agent's script, public plan and questions, update `reference/`, run `npm test`, then check
  with a few `live-run.ts` runs.
- **opencode version:** change the tag in `agent-ui/build.sh` and the `Dockerfile`, re-apply `opencode.patch`, run
  `OPENCODE_IT=1 npm test`, and re-check the DOM selectors in `agent-ui/study/telemetry.ts`.

## Online deployment (Conditioner)

The harness runs as one container per participant behind Conditioner, in the private fork
[yunuseyvz/conditioner-agentic](https://github.com/yunuseyvz/conditioner-agentic) (submodule `conditioner/`; what it
changes from upstream and why: [conditioner-fork.md](conditioner-fork.md)), with a LiteLLM gateway holding the
real model key. The fork carries the deployment (`deploy/`: compose, nginx, `litellm.yaml`) and the study's entry
pages (`studies/agentic-coding/`). Its `conditions.json` comes from `study-harness/deploy/make-conditions.mjs`: one
Conditioner "condition" per counterbalancing group (0–5), not per study condition; the fork's dashboard calls them
groups.

**Balance.** A new participant gets the group with the fewest participants who count, ties to the lowest. Everyone
counts except dropouts (their pod stopped before the debrief) and participants excluded on the dashboard, for example
after a failed attention check (in the nightly exports); the next participant takes their place. Conditioner numbers
the participants within a group (`STUDY_CONDITION_NUMBER`, a dropout's number goes to their replacement), and the
round is that number modulo 2. `stop_at_n` (36) counts participants who count, and at most `POD_CAPACITY` pods (6) run
at once: a participant beyond that gets a "try again later" page and isn't recorded. The 6 come from a load test on
the VM (2 vCPU, 11 GiB): 8 simulated sessions at once ran, limited by CPU, not memory
(notes/2026-12-06/stress-test.md).

Consent is collected only by the entry page of the Conditioner fork (served at the site root, study
`agentic-coding`: `info.html` and `consent.html`, with required checkboxes). The pod starts only after that.
`make-conditions.mjs` sets `STUDY_CONSENT=external`, so the questionnaire does not ask again. Local runs without that
variable keep the harness's own consent checkbox.

The pods' network (`internal_network`) is internal: pods reach only Conditioner's nginx and LiteLLM, not the internet.
opencode and the project need no internet (`live-opencode.test.ts` passes without a network). Because all pods share
that network, Conditioner gives each pod a token (`STUDY_PROXY_TOKEN`) that its nginx sends with every request; the
harness refuses requests without it, including websockets, so one participant's terminal can't use another's pod.

**Monitoring.** Behind Conditioner, the study page (`agent-ui/study/progress.ts`) sends its phase, the current feature
and whether "Are you still there?" is showing to `/__tracking/<study>/<user>/progress` on every change, never answers.
The dashboard shows from this where each participant is and flags sessions that look stuck.

After the debrief, the harness sends the browser to Conditioner's completion URL (it reaches the browser only then,
since it carries a key), which opens a compensation form outside the pod: PayPal email or matriculation number, stored
without participant ID or timestamp (see the fork's README).

**Prolific.** Participants from Prolific take part in a second Conditioner study, `coding-agent-prolific`: same image and
groups, balanced on its own, with its own consent text (`studies/coding-agent-prolific/`). Finishing, ending early and
declining each lead back to Prolific with their own code, and there is no compensation form. The pods get
`STUDY_RECRUITMENT=prolific`, which only changes the texts about payment and contact on the last pages and in the help
window. `make-conditions.mjs COMPLETED ENDED_EARLY NO_CONSENT` writes the codes into `conditions.json`; without them it
has placeholders. Setup on Prolific: the fork's README.

Conditioner stops a pod 135 min after it started (`SESSION_CEILING_SECONDS`), after the harness's own 120-min limit.

**Data.** Each pod writes its exports to `/data/exports` in its own volume; the screen recordings go to Conditioner's
database (`SESSION_RECORDING=0`). On the study VM, `deploy/code-pause/study-backup.sh` runs nightly at 03:15 (user
timer `study-backup.timer`, before the 5–6 am reboot window). It copies every volume's exports to `~/exports/<user id>/`
(kept when only a pod goes; removed for runs deleted on the dashboard) and dumps the `provisioning` and `litellm`
databases plus a tarball of `~/exports` to `~/backups/`, kept 7 days. Data leave the VM only through
`study-harness/scripts/fetch-study-data.sh [DEST]` (SSH over eduVPN, default `~/study-data`), which first collects
the latest exports and lists completed sessions (Conditioner's status `completed`, not withdrawals) that have no `<id>_<seed>.json`. Each
run reports its outcome to Conditioner's dashboard (`POST 127.0.0.1:8180/monitor/report/backup`, or `.../collect`),
also when it fails. Install or update on the VM: copy the script to `~/bin/` and the two units to
`~/.config/systemd/user/`, then `systemctl --user daemon-reload && systemctl --user enable --now study-backup.timer`.

**Restarts.** Conditioner starts a stopped pod again when its participant opens the link: after Finish, inactivity,
the time limit, a crash or its own idle stop. The harness doesn't resume a session. A run that got as far as the first
feature isn't played again, because by then the participant knows the features. The harness shows the end page instead
(`session_refused` in the events), with the completion link again if a result exists (`earlierRun` in `export.ts`). A
run that ended during the questionnaire starts afresh (`session_restarted`).

**Version.** Build the image with `--build-arg HARNESS_COMMIT=$(git rev-parse --short HEAD)$(git diff --quiet HEAD ||
echo -dirty)`, as `run-session.sh` does: `session_start` records it as `version`. The Conditioner conditions name
`localhost/beacon:latest`, and a pod keeps the image it was created with, so a rebuild reaches only participants who
join afterwards.

**Deploy.** The image is built on the study VM with Podman, from a clean `main`; the VM has no GitHub access, so the
build context goes over SSH. The build runs at the lowest CPU priority (`nice -n 19`), so a session running meanwhile
(`podman ps`) keeps the VM's two CPUs first.

```sh
SHA=$(git rev-parse --short HEAD)
git archive HEAD | ssh code-pause "d=\$(mktemp -d); tar -x -C \$d && cd \$d \
  && nice -n 19 podman build -f study-harness/Dockerfile -t localhost/beacon:$SHA --build-arg HARNESS_COMMIT=$SHA . \
  && podman tag localhost/beacon:$SHA localhost/beacon:latest; cd /; rm -rf \$d"
```

Every image keeps its commit tag, so going back is `ssh code-pause podman tag localhost/beacon:<commit>
localhost/beacon:latest`.

Still missing before participants: an allowlist for opencode's API and a load test with several sessions.
