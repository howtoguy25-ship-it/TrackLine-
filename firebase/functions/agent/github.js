// Fix pass 9 §2: the few GitHub REST calls the report agent makes, with the AGENT_GITHUB_TOKEN
// secret (a fine-grained token for this one repository: Issues, Actions, Contents and Pull
// requests read/write -- no "Checks": personal tokens can't have it, so CI is read via Actions). `fetchImpl` is injected so the tests use recorded answers.
"use strict";

const API = "https://api.github.com";
const DEFAULT_REPO = "howtoguy25-ship-it/TrackLine-";
const FIX_BRANCH_PREFIX = "ai-fix/";
const OTA_WORKFLOW = "ota-release.yml";

class GitHubError extends Error {
  constructor(status, message) {
    super(`GitHub ${status}: ${message}`);
    this.status = status;
  }
}

function client({ token, repo = DEFAULT_REPO, fetchImpl = fetch }) {
  async function call(method, path, body) {
    const res = await fetchImpl(`${API}${path}`, {
      method,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "TrackLine-report-agent",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.status === 204) return null;
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new GitHubError(res.status, (json && json.message) || "request failed");
    return json;
  }
  const r = `/repos/${repo}`;
  return {
    repo,
    async createIssue({ title, body, labels }) {
      const j = await call("POST", `${r}/issues`, { title, body, labels });
      return { number: j.number, url: j.html_url };
    },
    async comment(number, body) {
      await call("POST", `${r}/issues/${number}/comments`, { body });
    },
    /** The open (or latest) pull request the fix workflow made for an issue, or null. */
    async fixPullFor(issueNumber) {
      const pulls = await call("GET", `${r}/pulls?state=all&per_page=50&sort=created&direction=desc`);
      const mine = (pulls || []).filter((p) => p.head && typeof p.head.ref === "string" && p.head.ref.startsWith(FIX_BRANCH_PREFIX) && new RegExp(`(^|[^0-9])${issueNumber}([^0-9]|$)`).test(`${p.head.ref} ${p.title} ${p.body || ""}`));
      const p = mine[0];
      return p ? { number: p.number, url: p.html_url, state: p.state, merged: !!p.merged_at, headSha: p.head.sha, headRef: p.head.ref } : null;
    },
    /**
     * CI on a commit: "success" only when every GitHub Actions run on it finished green. Read
     * from the Actions API, not check runs: a personal access token can't be given the "Checks"
     * permission (GitHub offers it to GitHub Apps only), but it can have "Actions".
     */
    async ciState(sha) {
      const j = await call("GET", `${r}/actions/runs?head_sha=${encodeURIComponent(sha)}&per_page=100`);
      const runs = ((j && j.workflow_runs) || []).map((w) => ({ name: w.name, status: w.status, conclusion: w.conclusion }));
      return { state: ciSummary(runs), runs };
    },
    async dispatchOta({ ref, pr, issue, itemId }) {
      await call("POST", `${r}/actions/workflows/${OTA_WORKFLOW}/dispatches`, { ref, inputs: { pr: String(pr), issue: String(issue), item: itemId } });
    },
    /** The latest OTA run for a pull request (run-name "OTA for PR #N"), or null. */
    async otaRunFor(pr) {
      const j = await call("GET", `${r}/actions/workflows/${OTA_WORKFLOW}/runs?per_page=30`);
      const run = ((j && j.workflow_runs) || []).find((w) => w.display_title === `OTA for PR #${pr}`);
      return run ? { id: run.id, url: run.html_url, status: run.status, conclusion: run.conclusion } : null;
    },
  };
}

/** Check runs -> "none" | "pending" | "success" | "failure". Pure. */
function ciSummary(runs) {
  if (!runs.length) return "none";
  if (runs.some((c) => c.status !== "completed")) return "pending";
  if (runs.every((c) => ["success", "skipped", "neutral"].includes(c.conclusion))) return "success";
  return "failure";
}

module.exports = { client, ciSummary, GitHubError, DEFAULT_REPO, FIX_BRANCH_PREFIX, OTA_WORKFLOW };
