import type { GithubPr } from "./github";
import type { PrDetails } from "./pr-context";

export type StatusTone = "neutral" | "open" | "pending" | "attention" | "ready" | "merged";
type StatusLine = { text: string; tone: StatusTone; detail?: string };
type ReviewStatusLine = StatusLine & { reviewers?: { shown: string[]; remaining: number } };
export type FailedCheck = { name: string; url?: string };
type CheckStatusLine = StatusLine & { counts?: StatusLine[]; failures?: { items: FailedCheck[]; remaining: number } };
type PrStatus = {
  heading: string;
  tone: StatusTone;
  icon: string;
  detail?: string;
  endedAt?: string;
  action?: "github" | "discussion";
  review?: ReviewStatusLine;
  checks?: CheckStatusLine;
};

const reviewLines: Record<NonNullable<PrDetails["review"]>, StatusLine> = {
  approved: { text: "Approved", tone: "ready" },
  changes_requested: { text: "Changes requested", tone: "attention" },
  review_required: { text: "Required", tone: "pending" },
};
const folderChecks: Record<NonNullable<GithubPr["ci"]>, StatusLine> = {
  failed: { text: "Failing", tone: "attention" },
  pending: { text: "Running", tone: "pending" },
  passed: { text: "Passed", tone: "ready" },
};

function checksLine(details?: PrDetails, summary?: GithubPr): CheckStatusLine | undefined {
  if (!details) return summary?.ci ? folderChecks[summary.ci] : undefined;
  const { failed, pending, passed } = details.checks;
  if (!failed.length && !pending && !passed) return { text: "No checks reported", tone: "neutral" };
  const counts = [
    ...(failed.length ? [{ text: `${failed.length.toLocaleString()} failed`, tone: "attention" as const }] : []),
    ...(pending ? [{ text: `${pending.toLocaleString()} running`, tone: "pending" as const }] : []),
    ...(passed ? [{ text: `${passed.toLocaleString()} passed`, tone: "ready" as const }] : []),
  ];
  const items = failed.slice(0, 2).map((name, index) => {
    const url = details.checks.failedUrls?.[index];
    return url ? { name, url } : { name };
  });
  return {
    text: counts.map((count) => count.text).join(" · "),
    counts,
    tone: failed.length ? "attention" : pending ? "pending" : "ready",
    failures: failed.length ? { items, remaining: failed.length - items.length } : undefined,
  };
}

function openStatus(
  details: PrDetails | undefined,
  summary: GithubPr | undefined,
  mergeState: string | null | undefined,
  review: PrDetails["review"] | undefined,
  checks: StatusLine | undefined,
): PrStatus {
  if ((details?.isDraft ?? summary?.isDraft) || mergeState === "DRAFT") {
    return { heading: "Draft", tone: "neutral", icon: "GitPullRequestDraft", detail: "Waiting to be marked ready for review.", action: "github" };
  }
  if ((details?.conflicts ?? summary?.conflicts) || mergeState === "DIRTY") {
    return { heading: "Merge conflicts", tone: "attention", icon: "X", detail: "Resolve conflicts with the base branch before merging.", action: "github" };
  }
  if (mergeState === "BEHIND") {
    return { heading: "Branch behind", tone: "pending", icon: "GitPullRequest", detail: "Update this branch before merging.", action: "github" };
  }
  if (mergeState === "CLEAN") {
    return { heading: "Ready to merge", tone: "ready", icon: "Check" };
  }
  if (mergeState === "HAS_HOOKS") {
    return { heading: "Mergeable with hooks", tone: "open", icon: "GitPullRequest", detail: "GitHub will run repository hooks on merge." };
  }
  if (review === "changes_requested") {
    return { heading: "Changes requested", tone: "attention", icon: "GitPullRequest", action: "discussion" };
  }
  if (review === "review_required") {
    return { heading: "Awaiting review", tone: "pending", icon: "Clock", detail: "Approval is required before merging." };
  }
  if (mergeState === "BLOCKED") {
    return { heading: "Merge blocked", tone: "attention", icon: "X", detail: "GitHub reports unmet merge requirements.", action: "github" };
  }
  if (checks?.tone === "pending") {
    return { heading: "Checks running", tone: "pending", icon: "Clock" };
  }
  if (checks?.tone === "attention" || mergeState === "UNSTABLE") {
    return { heading: "Checks need attention", tone: "attention", icon: "X" };
  }
  if (!review && details?.requestedReviewers?.length) {
    return { heading: "Review requested", tone: "pending", icon: "Clock" };
  }
  if (!details && !summary && (!mergeState || mergeState === "UNKNOWN")) {
    return { heading: "Loading status", tone: "neutral", icon: "GitPullRequest" };
  }
  return { heading: "Open", tone: "open", icon: "GitPullRequest",
    detail: mergeState === "UNKNOWN" ? "GitHub hasn’t provided a merge status yet." : undefined };
}

export function prStatus(details?: PrDetails, summary?: GithubPr, discussionMergeState?: string | null, unavailable = false): PrStatus {
  if (details?.state === "merged") {
    return { heading: "Merged", tone: "merged", icon: "GitMerge",
      detail: details.mergedBy ? `By @${details.mergedBy}` : undefined, endedAt: details.endedAt };
  }
  if (details?.state === "closed") {
    return { heading: "Closed", tone: "neutral", icon: "X", endedAt: details.endedAt };
  }
  const review = details ? details.review : summary?.review;
  const requested = details?.requestedReviewers ?? [];
  const reviewLine = review ? reviewLines[review] : requested.length ? { text: "Requested", tone: "pending" as const } : undefined;
  const checks = checksLine(details, summary);
  const primaryMergeState = details?.mergeState;
  const mergeState = !primaryMergeState || primaryMergeState === "UNKNOWN"
    ? discussionMergeState ?? primaryMergeState
    : primaryMergeState;
  if (unavailable && !summary && (!mergeState || mergeState === "UNKNOWN")) {
    return { heading: "Status unavailable", tone: "neutral", icon: "GitPullRequest" };
  }
  return {
    ...openStatus(details, summary, mergeState, review, checks),
    review: reviewLine && requested.length ? {
      ...reviewLine,
      detail: `Requested from ${requested.slice(0, 2).join(", ")}${requested.length > 2 ? ` +${requested.length - 2} more` : ""}`,
      reviewers: { shown: requested.slice(0, 2), remaining: Math.max(0, requested.length - 2) },
    } : reviewLine,
    checks,
  };
}
