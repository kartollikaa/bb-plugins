import { test } from "node:test";
import assert from "node:assert/strict";
import { labelSearchUrl, profileUrl } from "../lib/github-links.ts";

test("a person opens their profile and an app opens its app page", () => {
  assert.equal(profileUrl("octocat"), "https://github.com/octocat");
  assert.equal(profileUrl("app/linguineapp"), "https://github.com/apps/linguineapp");
  assert.equal(profileUrl("dependabot[bot]"), "https://github.com/apps/dependabot");
});

test("a label opens the repo's open PRs filtered by that label", () => {
  assert.equal(
    labelSearchUrl("acme/app", "needs QA"),
    "https://github.com/acme/app/pulls?q=is%3Apr%20is%3Aopen%20label%3A%22needs%20QA%22",
  );
  assert.equal(
    labelSearchUrl("acme/app", 'say "hi"'),
    "https://github.com/acme/app/pulls?q=is%3Apr%20is%3Aopen%20label%3A%22say%20hi%22",
  );
});
