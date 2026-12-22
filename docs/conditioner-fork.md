# The Conditioner fork

The online study runs on [Conditioner](https://github.com/mimuc/conditioner) (Thomas Weber, LMU), in the fork
[yunuseyvz/conditioner-agentic](https://github.com/yunuseyvz/conditioner-agentic), included here as the submodule
`conditioner/`. The fork branched after upstream's last commit, `1cd07aa` (4 Nov 2026); everything from its first
commit `21d333a` (11 Nov) on is part of this thesis. This page says what each part does and why the study needed it;
the fork's README (*Changes from upstream*) has the technical list. How the harness uses the fork is in
[harness.md](harness.md#online-deployment-conditioner).

**Versions.** The submodule pins the fork's commit the study runs on; update it with each deploy
(`git -C conditioner checkout <commit> && git add conditioner`). Each participant's row also stores the commit that
provisioned them (`conditioner_commit` in `participants.csv`), next to the harness version in `session_start`.

## What comes from Conditioner

The architecture is upstream's: one Podman container and volume per participant from a condition's image; nginx
checking every request against provisioning (`auth_request` to `/resolve`) and injecting the activity tracker;
assignment to the most under-filled condition relative to its target ratio; stopping idle pods and pods past a
session ceiling, and resuming them with their data (`app/background.py` is unchanged); input events and rrweb
recordings with a replay page; a LiteLLM gateway with a virtual key per pod; studies seeded from `conditions.json`; a
dashboard listing participants.

## What the fork adds

| Area | Change | Why the study needed it | General or study-specific |
|---|---|---|---|
| Security | Admin pages only on a second listener (`127.0.0.1:8089`, over the tailnet); public listener only for participants | Upstream warns that nothing is authenticated: anyone reaching nginx could see participants and start or stop pods | General |
| Security | Pods on an internal network without host ports or internet; a per-pod token on every proxied request | Participants get a terminal and an agent; without the token one pod could reach another participant's app | General |
| Security | Rate limits on entry and compensation, pinned images, `POD_CAPACITY` (6, load-tested) | A public URL on a small VM; reproducible images | General |
| Entry | Own information and consent page; the pod starts only after consent, checked against the current text by hash; a signed cookie returns to the same run | Upstream expects consent in an external pre-survey; this study has none | General |
| Compensation | Single-use claim after completion or after ending early (`STUDY_WITHDRAW_URL`, own key, run `ended`, not completed), claims stored without any link to the run, not logged | Payment (12 €/h, also for the time until stopping early, as the consent text promises) without making the data identifiable | General |
| Recruitment | `via_prolific` requires a Prolific ID at the entry; redirects for ending early and declining, next to upstream's for completing | A second study recruits on Prolific, which needs each end reported back with its own code | General |
| Counting | Only participants who count are balanced and count towards the cap: no test pods, no exclusions, no dropouts; the cap (`stop_at_n`) is enforced | Six counterbalancing groups must stay balanced over complete sessions; upstream counts every created pod and doesn't enforce the cap | General |
| Counting | `STUDY_CONDITION_NUMBER`, the participant's number within the group; a study-level lock | The round order comes from it (`% 2`) inside Beacon; parallel starts | Mechanism general, use study-specific |
| Administration | Exclude, End session (final), Delete a run completely incl. its backup copy | Removing failed attention checks from balancing, ending runs, withdrawal of consent | General |
| Administration | Editing the study on the dashboard; seeding by slug | Changing dates and cap without touching the database | General |
| Data | ZIP downloads of all exports with `participants.csv` and merged `trials.csv`; claims as CSV | Getting the data out of the pods' volumes | General |
| Monitoring | Host, pod memory, LLM gateway, backup reports, each session's step (new progress endpoint) | Running unattended sessions with a model service that can fail | General; phase labels study-specific |
| Recording | Recorder under a neutral URL; a blocked recorder is reported and flagged | Ad blockers had stopped the recording | General |
| Study files | `conditions.json` (two studies with the same six groups, from `study-harness/deploy/make-conditions.mjs`), `studies/agentic-coding/` and `studies/coding-agent-prolific/`, the model in `litellm.yaml` | This study's groups, texts and model | Study-specific |

In size, the fork roughly doubles the provisioning service (`app/service.py` 597 → 1012 lines, `app/main.py`
196 → 587) and the dashboard (386 → 803 lines), and adds `app/monitor.py`, `deploy/nginx-admin.conf` and the
compensation page.

## Contributing back

Everything marked *general* would also serve other studies on Conditioner and could go upstream as pull requests;
the study-specific files would stay in the fork.
