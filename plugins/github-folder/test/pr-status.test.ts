import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePrView } from "../lib/pr-context.ts";
import { prStatus } from "../lib/pr-status.ts";

test("ready to merge retains a failing check as a separate signal", () => {
  const pr = parsePrView({
    mergeStateStatus: "CLEAN",
    baseRefName: "main",
    statusCheckRollup: [
      { name: "preview", conclusion: "FAILURE", detailsUrl: "https://ci.example/run/7" },
      { name: "build", conclusion: "SUCCESS" },
      { name: "e2e", status: "IN_PROGRESS" },
    ],
  });

  const status = prStatus(pr);

  assert.equal(status.heading, "Ready to merge");
  assert.equal(status.tone, "ready");
  assert.deepEqual(status.checks?.failures, { items: [{ name: "preview", url: "https://ci.example/run/7" }], remaining: 0 });
  assert.deepEqual(status.checks?.counts, [
    { text: "1 failed", tone: "attention" },
    { text: "1 running", tone: "pending" },
    { text: "1 passed", tone: "ready" },
  ]);
});

test("the check preview shows two failing jobs and keeps the full count", () => {
  const pr = parsePrView({
    statusCheckRollup: ["build", "preview", "e2e", "lint"].map((name) => ({ name, conclusion: "FAILURE" })),
  });

  const checks = prStatus(pr).checks;

  assert.equal(checks?.text, "4 failed");
  assert.deepEqual(checks?.failures, { items: [{ name: "build" }, { name: "preview" }], remaining: 2 });
});

test("an unavailable status is distinct from loading and preserves a known merge state", () => {
  assert.equal(prStatus().heading, "Loading status");
  assert.equal(prStatus(undefined, undefined, "UNKNOWN", true).heading, "Status unavailable");
  assert.equal(prStatus(undefined, undefined, "CLEAN", true).heading, "Ready to merge");
});

test("changes requested and conflicts offer distinct next actions", () => {
  assert.equal(prStatus(parsePrView({ reviewDecision: "CHANGES_REQUESTED" })).action, "discussion");
  assert.equal(prStatus(parsePrView({ mergeStateStatus: "DIRTY" })).action, "github");
});

test("review requirements identify the requested people and teams", () => {
  const pr = parsePrView({
    mergeStateStatus: "BLOCKED",
    reviewDecision: "REVIEW_REQUIRED",
    reviewRequests: [{ login: "chris" }, { slug: "mobile" }, { login: "chris" }, { login: "sam" }],
  });

  const status = prStatus(pr);

  assert.equal(status.heading, "Awaiting review");
  assert.equal(status.review?.detail, "Requested from @chris, team mobile +1 more");
  assert.deepEqual(status.review?.reviewers, { shown: ["@chris", "team mobile"], remaining: 1 });
});

test("failed checks and a generic GitHub blocker appear independently", () => {
  const pr = parsePrView({
    mergeStateStatus: "BLOCKED",
    statusCheckRollup: [{ name: "build", conclusion: "STALE" }],
  });

  const status = prStatus(pr);

  assert.equal(status.heading, "Merge blocked");
  assert.equal(status.checks?.text, "1 failed");
});

test("running checks are reported separately when the blocker is unspecified", () => {
  const pr = parsePrView({ mergeStateStatus: "BLOCKED", statusCheckRollup: [{ status: "IN_PROGRESS" }] });

  const status = prStatus(pr);

  assert.equal(status.heading, "Merge blocked");
  assert.equal(status.checks?.text, "1 running");
});

test("a known merge status fills in an unknown result from the PR summary", () => {
  const status = prStatus(parsePrView({ mergeStateStatus: "UNKNOWN" }), undefined, "CLEAN");

  assert.equal(status.heading, "Ready to merge");
});

for (const [name, data, heading, tone] of [
  ["draft", { isDraft: true, mergeable: "CONFLICTING" }, "Draft", "neutral"],
  ["conflicts", { mergeStateStatus: "DIRTY", reviewDecision: "REVIEW_REQUIRED" }, "Merge conflicts", "attention"],
  ["behind", { mergeStateStatus: "BEHIND" }, "Branch behind", "pending"],
  ["changes requested", { reviewDecision: "CHANGES_REQUESTED" }, "Changes requested", "attention"],
  ["checks running", { statusCheckRollup: [{ status: "QUEUED" }] }, "Checks running", "pending"],
  ["unstable", { mergeStateStatus: "UNSTABLE" }, "Checks need attention", "attention"],
  ["hooks", { mergeStateStatus: "HAS_HOOKS" }, "Mergeable with hooks", "open"],
  ["optional review", { reviewRequests: [{ login: "sam" }], mergeStateStatus: "UNKNOWN" }, "Review requested", "pending"],
  ["unknown", { mergeStateStatus: "UNKNOWN" }, "Open", "open"],
] as const) {
  test(`${name} has its own status treatment`, () => {
    const status = prStatus(parsePrView(data));

    assert.equal(status.heading, heading);
    assert.equal(status.tone, tone);
  });
}

test("a merged PR shows the merge author and date instead of open-state reasons", () => {
  const pr = parsePrView({ state: "MERGED", mergedBy: { login: "dima" }, mergedAt: "2026-12-03T10:00:00Z", mergeable: "CONFLICTING" });

  const status = prStatus(pr);

  assert.equal(status.heading, "Merged");
  assert.equal(status.detail, "By @dima");
  assert.equal(status.endedAt, "2026-12-03T10:00:00Z");
  assert.equal(status.checks, undefined);
});

test("a closed PR shows the closing date even when the previous merge state was clean", () => {
  const pr = parsePrView({ state: "CLOSED", closedAt: "2026-12-03T10:00:00Z", mergeStateStatus: "CLEAN" });

  const status = prStatus(pr);

  assert.equal(status.heading, "Closed");
  assert.equal(status.endedAt, "2026-12-03T10:00:00Z");
});
