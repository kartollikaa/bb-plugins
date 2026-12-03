import type { GithubPr } from "./github";
import type { PrDetails } from "./pr-context";

export type StatusTone = "neutral" | "open" | "pending" | "attention" | "ready" | "merged";
type StatusLine = { text: string; tone: StatusTone; detail?: string; counts?: Pick<StatusLine, "text" | "tone">[] };
type PrStatus = {
  heading: string;
  tone: StatusTone;
  icon: string;
  detail?: string;
  endedAt?: string;
  review?: StatusLine;
  checks?: StatusLine;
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

function checksLine(details?: PrDetails, summary?: GithubPr): StatusLine | undefined {
  if (!details) return summary?.ci ? folderChecks[summary.ci] : undefined;
  const { failed, pending, passed } = details.checks;
  if (!failed.length && !pending && !passed) return { text: "No checks reported", tone: "neutral" };
  const counts = [
    ...(failed.length ? [{ text: `${failed.length} failed`, tone: "attention" as const }] : []),
    ...(pending ? [{ text: `${pending} running`, tone: "pending" as const }] : []),
    ...(passed ? [{ text: `${passed} passed`, tone: "ready" as const }] : []),
  ];
  return {
    text: counts.map((count) => count.text).join(" · "),
    counts,
    tone: failed.length ? "attention" : pending ? "pending" : "ready",
    detail: failed.length ? failed.slice(0, 3).join(", ") + (failed.length > 3 ? ` +${failed.length - 3} more` : "") : undefined,
  };
}

function openStatus(
  details: PrDetails | undefined,
  summary: GithubPr | undefined,
  mergeState: string | null | undefined,
  review: PrDetails["review"] | undefined,
  checks: StatusLine | undefined,
): PrStatus {
  const base = details?.base;
  if ((details?.isDraft ?? summary?.isDraft) || mergeState === "DRAFT") {
    return { heading: "Draft", tone: "neutral", icon: "GitPullRequestDraft", detail: "Mark ready for review on GitHub." };
  }
  if ((details?.conflicts ?? summary?.conflicts) || mergeState === "DIRTY") {
    return { heading: "Merge conflicts", tone: "attention", icon: "X", detail: base ? `Resolve conflicts with ${base}.` : "Resolve conflicts with the base branch." };
  }
  if (mergeState === "BEHIND") {
    return { heading: "Branch behind", tone: "pending", icon: "GitPullRequest", detail: base ? `Update the branch from ${base}.` : "Update the branch from its base." };
  }
  if (mergeState === "CLEAN") {
    return { heading: "Ready to merge", tone: "ready", icon: "Check", detail: base ? `Can merge into ${base}.` : undefined };
  }
  if (mergeState === "HAS_HOOKS") {
    return { heading: "Mergeable with hooks", tone: "open", icon: "GitPullRequest", detail: "GitHub will run repository hooks on merge." };
  }
  if (review === "changes_requested") {
    return { heading: "Changes requested", tone: "attention", icon: "GitPullRequest", detail: "Review the feedback in the discussion." };
  }
  if (review === "review_required") {
    return { heading: "Awaiting review", tone: "pending", icon: "Clock", detail: "Approval is required before merging." };
  }
  if (mergeState === "BLOCKED") {
    return { heading: "Merge blocked", tone: "attention", icon: "X", detail: "View the merge requirements on GitHub." };
  }
  if (checks?.tone === "pending") {
    return { heading: "Checks running", tone: "pending", icon: "Clock", detail: "GitHub is waiting for check results." };
  }
  if (checks?.tone === "attention" || mergeState === "UNSTABLE") {
    return { heading: "Checks need attention", tone: "attention", icon: "X", detail: "Open the checks to see what needs fixing." };
  }
  if (!review && details?.requestedReviewers?.length) {
    return { heading: "Review requested", tone: "pending", icon: "Clock" };
  }
  return { heading: details || summary ? "Open" : "Status pending", tone: "open", icon: "GitPullRequest",
    detail: mergeState === "UNKNOWN" ? "GitHub hasn’t provided a merge status yet." : undefined };
}

export function prStatus(details?: PrDetails, summary?: GithubPr, discussionMergeState?: string | null): PrStatus {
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
  return {
    ...openStatus(details, summary, mergeState, review, checks),
    review: reviewLine && requested.length ? {
      ...reviewLine,
      detail: `Requested from ${requested.slice(0, 2).join(", ")}${requested.length > 2 ? ` +${requested.length - 2} more` : ""}`,
    } : reviewLine,
    checks,
  };
}
