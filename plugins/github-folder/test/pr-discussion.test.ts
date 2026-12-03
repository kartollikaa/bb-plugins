import { test } from "node:test";
import assert from "node:assert/strict";
import { createPrCommentSender, parseDiscussion, postTarget } from "../lib/pr-discussion.ts";

const verifiedViewer = { login: "reviewer" };
const verifiedPr = { id: "PR_one" };
const postVerification = {
  viewer: verifiedViewer,
  repository: { pullRequest: verifiedPr },
  node: { pullRequest: verifiedPr, viewerCanReply: true },
};

test("review threads keep their anchor and show the tail of the original diff", () => {
  const lines = Array.from({ length: 13 }, (_, index) => `+${index}`);
  const excerpt = ["@@ -1 +1,13 @@", ...lines].join("\n");
  const noComments = { nodes: [], totalCount: 0 };
  const data = {
    viewer: verifiedViewer,
    repository: { pullRequest: {
      mergeStateStatus: "BLOCKED",
      threads: { totalCount: 19, nodes: [null, {
        id: "RT_one",
        path: "src/cart.ts",
        line: null,
        originalLine: 42,
        isOutdated: true,
        isResolved: false,
        viewerCanReply: true,
        root: { nodes: [{ diffHunk: excerpt }] },
        comments: noComments,
      }] },
      comments: noComments,
    } },
  };

  const discussion = parseDiscussion(data);

  assert.equal(discussion.threadCount, 19);
  assert.equal(discussion.threads[0]?.originalLine, 42);
  assert.equal(discussion.threads[0]?.diff, lines.slice(-10).join("\n"));
});

test("a general comment targets the PR and a reply targets the verified thread", () => {
  assert.equal(postTarget(postVerification, "Reviewer", null), "PR_one");
  assert.equal(postTarget(postVerification, "Reviewer", "RT_one"), "RT_one");
});

test("posting is rejected when GitHub authenticates a different account", () => {
  assert.throws(() => postTarget(postVerification, "another-account", null), /account changed/);
});

test("replying is rejected when the thread belongs to a different PR", () => {
  const verification = { ...postVerification, node: { pullRequest: { id: "PR_other" }, viewerCanReply: true } };

  assert.throws(() => postTarget(verification, "reviewer", "RT_other"), /can’t reply/);
});

test("replying is rejected when GitHub denies it for this thread", () => {
  const verification = { ...postVerification, node: { ...postVerification.node, viewerCanReply: false } };

  assert.throws(() => postTarget(verification, "reviewer", "RT_one"), /can’t reply/);
});

const reply = {
  url: "https://github.com/acme/app/pull/42",
  viewer: "reviewer",
  threadId: "RT_one",
  body: "I’ll check this.",
};

test("concurrent requests and replays after an unconfirmed write share one GitHub attempt", async () => {
  let requests = 0;
  const send = createPrCommentSender(async () => {
    requests += 1;
    return { state: "unconfirmed" };
  });

  await Promise.all([send(reply), send(reply)]);
  const replay = await send(reply);

  assert.equal(requests, 1);
  assert.deepEqual(replay, { state: "unconfirmed" });
});

test("a rejected preflight can be retried once the account has access", async () => {
  let requests = 0;
  const send = createPrCommentSender(async () => {
    requests += 1;
    return { state: "rejected", message: "Cannot access this repository" };
  });

  await send(reply);
  await send(reply);

  assert.equal(requests, 2);
});
