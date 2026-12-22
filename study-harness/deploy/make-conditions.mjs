#!/usr/bin/env node
// Writes the study's entry for Conditioner's conditions.json: one condition per counterbalancing group, all with the
// same image. Conditioner gives a new participant the group with the fewest participants who count (dropouts and
// excluded participants don't), ties to the earliest, so the six groups differ by at most one. It also numbers the
// participants within a group (STUDY_CONDITION_NUMBER, a dropout's number goes to their replacement), and the harness
// takes the round from it: 0, 1, 0, …
//
// Two studies with the same groups: the direct link, and Prolific with its own consent text and ends. The codes are the
// ones Prolific shows under "Completion paths"; without them the file gets placeholders, which Prolific doesn't accept.
//
// Usage: node study-harness/deploy/make-conditions.mjs [COMPLETED ENDED_EARLY NO_CONSENT] > conditions.json
const codes = process.argv.slice(2);
if (codes.length !== 0 && codes.length !== 3) throw new Error("give all three Prolific codes (completed, ended early, no consent), or none");
const [completed, endedEarly, noConsent] = codes.length ? codes : ["CODE_COMPLETED", "CODE_ENDED_EARLY", "CODE_NO_CONSENT"];
const prolific = (code) => `https://app.prolific.com/submissions/complete?cc=${encodeURIComponent(code)}`;

// As in run-session.sh; the image's own environment does the rest.
const isolation = ["--cap-drop", "ALL", ...["SETUID", "SETGID", "CHOWN", "DAC_OVERRIDE", "KILL"].flatMap((c) => ["--cap-add", c]), "--security-opt", "no-new-privileges", "--pids-limit", "512", "--memory", "3g"];
const env = (values) => Object.entries(values).flatMap(([k, v]) => ["--env", `${k}=${v}`]);

const conditions = (extra = {}) =>
  Array.from({ length: 6 }, (_, group) => ({
    condition_name: `g${group}`,
    image_ref: "localhost/beacon:latest",
    exposed_port: 5185,
    idle_timeout_seconds: 3600,
    podman_args: [
      ...env({ STUDY_GROUP: group, LISTEN_SOCKET: "", LISTEN_HOST: "0.0.0.0", EXPORT_DIR: "/data/exports", LIVE_MODEL: "study-chat", LIVE_UPSTREAM: "http://litellm:4000/v1", SESSION_RECORDING: 0, STUDY_CONSENT: "external", ...extra }),
      ...isolation,
    ],
  }));

// Shown on the dashboard only
const supervisor = "Prof. Dr. Albrecht Schmidt; Thomas Weber, Isabel Wanderwitz";

console.log(JSON.stringify([{
  // Shown to participants (page title) and in their URLs: generic on purpose.
  study_name: "Working with an AI coding agent",
  study_slug: "agentic-coding",
  supervisor,
  // Participants who count (not dropouts or excluded ones). A technical cap, not the planned N (about 30).
  stop_at_n: 36,
  info_html: "studies/agentic-coding/info.html",
  consent_html: "studies/agentic-coding/consent.html",
  // Compensation form after completion, by session length (Conditioner rounds up to 15 minutes).
  compensation_eur_per_hour: 12,
  conditions: conditions(),
}, {
  study_name: "Working with an AI coding agent (Prolific)",
  // Not "agentic-coding-...": volume names start with the slug, and the backup finds a study's volumes by that prefix.
  study_slug: "coding-agent-prolific",
  supervisor,
  // Nobody joins without a Prolific ID. No stop_at_n: the places are set on Prolific.
  via_prolific: true,
  info_html: "studies/coding-agent-prolific/info.html",
  consent_html: "studies/coding-agent-prolific/consent.html",
  // Back to Prolific, which pays: no compensation form (Prolific doesn't allow asking for an email address).
  completion_redirect: prolific(completed),
  withdraw_redirect: prolific(endedEarly),
  decline_redirect: prolific(noConsent),
  conditions: conditions({ STUDY_RECRUITMENT: "prolific" }),
}], null, 2));
