# AI report agent (fix pass 9 §2)

What happens to a driver's report after "Report sent — thanks".

## The flow

| Report | What the agent does | Who decides |
|---|---|---|
| Any new map report (`roadFeatureReports`) or in-app Help message (`supportTickets`, kind `help`) | **Dedupe** first, without AI: the same kind of road report within 150 m and 14 days (same speed limit too), or a Help message whose words overlap a recent one by 60%+. A duplicate is merged into the earlier one, with no model call. | -- |
| Not a duplicate | **Triage** with Claude (`agent/triage.js`): category (map data / app bug / question / spam / other), confidence 0–1, a short summary, and a bug write-up for app bugs. Emails and phone numbers are scrubbed out first, and the report text is treated as data, never as instructions. | -- |
| Map data, confidence ≥ 0.9 **and** 2+ different drivers | **Applied**: one versioned overlay change (`agentOverlayVersions/000001…`, before → after). The report is approved, so the existing pipeline puts it on the map (`communityRoadFeatures`) and the reporter's "My reports" says Fixed. | The agent; anyone with moderation rights can **Undo** it |
| Map data, confidence ≥ 0.6 | Waits on the dashboard's **AI agent** page | A moderator: Apply map fix / Dismiss |
| App bug, confidence ≥ 0.7 | A **GitHub issue** (labels `ai-agent`, `ai-fix`, `bug`), which starts `.github/workflows/ai-fix.yml`: Claude Code fixes it on an `ai-fix/…` branch with a regression test, and a pull request opens. The Tests workflow (CI) runs on it. More reports of the same bug add a comment. | -- |
| An app-bug PR with green CI | Shown on the AI agent page with the PR link and CI status | **Owner/admin**: tick "I've read every change", then Approve + release |
| Approved release | `.github/workflows/ota-release.yml`: checks run again on exactly what ships, then **EAS Update to 10%**. Every 5 minutes it compares EAS's own numbers for the new update against the one before it. Crash rate up 1.5× (and at least +1 point), or 5%+ failed installs: **rolled back automatically** (`eas update:revert-update-rollout`). Enough installs (20+) and no worse: **100%**, and the PR is merged. Too few installs in the hour: left at 10% for a person. | Automatic, inside those limits |
| Spam, questions, low confidence, no AI answer, agent switched off | "For a person". The agent never rejects a report itself, because a rejection gives the reporter a strike (fix pass 9 §3). | Staff |

Every dashboard action needs a reason and goes into the audit log. Roles:
- viewers can read;
- moderators can apply or undo map fixes;
- only the owner or an admin can release code or switch the agent off.

## Files

- `firebase/functions/agent/core.js`: the pure rules (dedupe, routing thresholds, versioned apply/undo, issue text, rollout decision).
- `firebase/functions/agent/triage.js`: the model call (same request shape as the support assistant).
- `firebase/functions/agent/github.js`: issues, fix PR + CI status, workflow dispatch.
- `firebase/functions/agent/index.js`: Firestore and the functions:
  - `agentOnRoadReport` and `agentOnHelpTicket` (triggers);
  - `adminAgent` (dashboard section).
- `admin/app/agent/page.tsx`: the dashboard page.
- `.github/workflows/ai-fix.yml`, `.github/workflows/ota-release.yml` and `scripts/ota/rollout.mjs`.
- Tests:
  - `__tests__/fixPass9/reportAgent.test.ts` (20 tests; the rollout rule is fed the real `eas update:insights --json` shape recorded in `__tests__/fixtures/eas-update-insights.json`);
  - `firebase/tests/agent.test.js` (4 tests on the emulators: the real apply/undo transactions, the trigger, role checks, rules).

## Setup (owner)

1. **GitHub secrets** (repo Settings › Secrets and variables › Actions):
   - `ANTHROPIC_API_KEY`: used by triage and by the fix workflow.
   - `AGENT_GITHUB_TOKEN`: a fine-grained personal access token for this repository only, with these permissions:
     - Contents: read/write;
     - Issues: read/write;
     - Pull requests: read/write;
     - Actions: read/write.

     No "Checks" permission: GitHub doesn't offer it for personal tokens, so the agent reads CI results from Actions.

     Pushes and PRs made with it start the Tests workflow; ones made with the built-in token would not.
   - `EXPO_TOKEN`: for the OTA release (already used by builds).
2. Run **Actions › Deploy Firebase** with Functions, Firestore rules and **Copy API keys** ticked. That copies `ANTHROPIC_API_KEY` and `AGENT_GITHUB_TOKEN` into Firebase secrets. `FIREBASE_SERVICE_ACCOUNT` must be set first.
3. **Merge the two workflow files into the default branch.** GitHub only starts `workflow_dispatch` and `issues` workflows that are on the default branch.
4. Deploy the dashboard (Actions › admin deploy) so the **AI agent** page appears.

Until then the agent is safe but limited:
- no AI key: every report goes to a person ("No AI answer");
- no GitHub token: app bugs go to a person and say why.

## What is proven, and what isn't yet

- Proven here:
  - the unit tests;
  - the emulator tests (apply → on the map → undo, including the receipt and the "changed since" refusal);
  - with no key, the trigger hands the report to a person;
  - role checks and audit;
  - rules deny clients.
- Not yet run live, because it needs the keys above in this project:
  - a real Claude triage;
  - a real issue, fix branch and PR;
  - a real EAS rollout and rollback.

  `eas update:insights`, `update:edit --rollout-percentage` and `update:revert-update-rollout` are real eas-cli commands, checked against eas-cli's own help, and the insights JSON shape was recorded from this project.
