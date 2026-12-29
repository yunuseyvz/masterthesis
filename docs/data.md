# Data collected

## Files

Each session writes to `exports/`:

| File | Contents |
|---|---|
| `<id>_<seed>.events.jsonl` | Every event as `{t, type, data}`, written as it happens |
| `<id>_<seed>.recording.jsonl` | Screen recording (rrweb), every 5 s; off with `--no-recording` |
| `<id>_<seed>.code.jsonl` | The code as played, one line per feature as it ends (`TrialCode` in `machine.ts`): the files that changed at each passed step check, at the decision and at grading, each since the snapshot before; about 100 KB per session |
| `<id>_<seed>.json` | At Finish: session plan, feature results, surveys, full event log |
| `trials.csv` | At Finish: one row per measured feature, appended across sessions; `decision` (accept/reject, made after the pause question) follows `probeStep`. `initialDecision`, `finalDecision`, `decisionReversed`, `stage2ProbeLatencyMs` and `terminalCommandsProbe` are gone |

A session that is aborted has a log but no bundle and no CSV rows. All timestamps are server receipt times. A pod that
the platform starts again appends to the same log: `session_refused` when an earlier run got as far as a feature (the
session isn't played again), `session_restarted` when it ended during the questionnaire. `session_start` carries the
harness's git commit (`version`).

Answers are graded on the code as played. When a question's grading script prints no answer on that code, the answer
is missing (`null` in the bundle, an empty cell in `trials.csv`), not wrong.

## Direct

- **Before:** consent (online on Conditioner's entry page, locally in the questionnaire), demographics, NCS-6,
  attention check, S-TIAS. After the practice, the pledge to work without other AI tools (`ready_done`, `pledge`, from
  28.12.2026): feature 1 starts only with it.
- **Per feature:** plan approval, pause question, accept/reject, answer to the agent after a rejection, three end
  questions with confidence (the critical-point question, the builds-on question, the combination question; `u1`–`u3`
  in `trials.csv`, in step order), mental effort (Paas), "The agent stopped for my review at a good moment"
  (`pauseTiming`).
- **After:** which of the two ways of working (a pause partway, or a review at the end) the participant preferred
  (`ranking`, favourite first) and how strongly (`strength`: 1 slightly, 2 clearly, 3 strongly), the order the two were
  shown in (`shown`, swapped for half the participants), per way of working "Reviewing at that point helped me
  understand the code" and "Stopping for the review interrupted my work" (`statements.PAUSE` / `statements.END`, 1–7),
  optional comment.
- **Time limit:** `time_limit_reached` (features completed; `ms` since the practice started, `sessionMs` since the
  session started) when the 60-minute limit ended the session before the sixth feature; the bundle and `trials.csv` then hold fewer than six features.
- **Help window:** each time the help window (question mark, top right) was opened or closed (`ui_info`, with the
  phase); each change of
  text size (the study's own text only, not the code), contrast or theme there (`ui_a11y`: text size can change reading times).
- **Ended by the participant:** "End the study" in the help window, after a confirmation, closes the session as
  `session_abandoned` with `reason: "withdrawn"`; the data so far are kept, and the participant is replaced like any
  dropout. Online, the end page then leads to Conditioner's compensation form (`STUDY_WITHDRAW_URL`).

## Indirect

- **Times:** plan, review at the pause until the decision, final look, per question. `analysis/time-budget.ts` splits
  each measured feature after the fact from `trial_start` to `trial_end` into plan, waiting, review (with its parts),
  writing after a rejection, final look and end questions; the practice feature is left out. Code time there means
  code on screen in the changes view or a file view; `changesViewMs…`, coverage, hunks and "no hunk on screen" only
  see the changes view.
- **Review behaviour:** changes view open, scroll coverage, files opened, hunks on screen for at least 1 s,
  terminal commands, test runs and failures, unfocused time, idle time (beyond 30 s), chat scroll-backs, tool
  expansions, clicks.
- **Away from the study** (events only, no columns): `ui_focus` says for every change whether the page has the focus
  and whether its tab is on screen (`visible`, from 28.12.2026). Visible without focus is, for example, a click into a
  window next to it; not visible is another tab or a minimised window. Looking at another window without clicking, or
  at a second device, leaves no trace. `ui_question` logs when each end question came on screen, so time away can be
  assigned to a question. `ui_clipboard` logs each copy, cut and paste with its length and place (pause question or
  study page, code, terminal, chat, text field, copy button), never the text.
- **Known errors in the logs:** In sessions on version `d2bc489` (28.12.2026), two `ui_focus` events sent within a few
  milliseconds can be stored in the wrong order, so a participant who came back looks away until the next change; this
  also affects `unfocusedMs…`. Conditioner's mouse and key events show who was there. Up to and including `d2bc489`,
  code in a file opened from a link in the chat is logged in `ui_diff_view` under the file last picked in a file tree,
  which also affects `hunksViewed…`; the line numbers are right.
- **Agent and server:** every model call (with the model that answered), checkpoint, hidden reminder, opencode event
  and blocked API request.
- **Measurement windows:** `stage1` (the review with the pause question, until the decision) and `final` (final look).
  `stage1DwellMs` and the other `…Stage1` columns cover that whole review. The pause question is inside `stage1`; the
  `probe` window, phase `stage2` and the events `stage2_submit` and `probe_shown` no longer exist. `stage1_submit`
  carries the pause answer and the decision; `live_probe` is logged when the review opens. `probeStep` is the step
  whose pause question was asked (BATCH: the NON_MILESTONE step). In logs from before 05.12.2026 the decision was in
  `stage1` and the pause question in a separate `stage2` window; the time budget counts both as the review at the
  pause.
- **The feature as played:** whether the code under review had the bug (`flawAtDecision`: `present`,
  `absent`, `unwritten` when its step came after the pause, `unknown`) and in the graded code (`flawAtEnd`), from the
  bug step's question and the bug check (`flawCheck` in `trial.json`); in the `Correct` variant "present" means
  the model made the wrong decision on its own. Whether the critical point came out as the agent's script settles it
  (`openCaseAsScripted`), and whether a step under review was accepted after failing its check twice
  (`pauseStepForced`). Per question: whether its grading script printed an answer (`uK_gradeable`) and whether that
  answer was none of the options and replaced a wrong one (`uK_adapted`).

"On screen" is not "read": the code-on-screen measures are an upper bound on attention. How long the bug was on screen
is not measured live: the per-hunk times in each `review_window` event, with the code as played (`code.jsonl`), give it
afterwards.

The columns of `trials.csv` are defined by `CSV_COLUMNS` in `study-harness/server/src/export.ts`, the events by
`UiEvent` in `shared/src/view.ts` and the session events logged in `study-harness/server/src/machine.ts`.

## Online, recorded by Conditioner

Behind Conditioner the harness's own recording is off (`SESSION_RECORDING=0`), and the fork records instead, in its
database:

- **Input:** its `tracker.js`, injected into every page of the pod, logs every key press, including in password
  fields, plus mouse movements, clicks and scrolling (`activity_events`).
- **Page recording:** rrweb, with input values masked but page content and canvases, so also the terminal, about once
  a second (`recording_chunks`).
- **Model traffic:** LiteLLM logs each request's time, tokens, cost and status under Conditioner's user ID
  (`LiteLLM_SpendLogs`), but not its text (`store_prompts_in_spend_logs: false`); the harness's own log has the calls.
- **Session:** consent time, pod starts and stops, completion, and the study app's progress reports (phase and feature,
  never answers).
- **Compensation:** PayPal e-mail or matriculation number, in tables without the user ID or a timestamp.
- **Prolific only:** the Prolific ID, in the participant's row (`users.prolific_id`) and in the web server's access log,
  not in the exports or `participants.csv`. No compensation details.

The consent text on the entry page names all of this.

## Not collected

No name or contact data in the study data (a random participant ID is used, which the debrief shows for deletion
requests), no camera, microphone or other windows, and not what is copied or pasted (only that it happened, how long the
text was and where). Run locally, nothing records the terminal's contents
or password input (the harness's recording masks inputs), only the terminal's commands and test results; online, see
above. The optional comment is free text and may contain personal data.

## Open

The page recording, the key presses and the command log are the most sensitive data. The consent text follows the
group's template (`conditioner/studies/agentic-coding/consent.html`): non-anonymised data are kept for six months from
consent, anonymised data may be published (for example on OSF), consent can be withdrawn at any time with the
participant ID, and stopping early keeps the compensation for the time taken part ("End the study" leads to the
compensation form; after a timeout or a closed tab the participant writes in with the ID). On Prolific, both go through Prolific.
