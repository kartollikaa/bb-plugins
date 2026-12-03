import { useBbNavigate } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import type { GithubPr } from "@/lib/github";
import type { PrDetails } from "@/lib/pr-context";
import { prStatus, type StatusTone } from "@/lib/pr-status";
import { PersonToken } from "@/components/Token";
import { cn } from "@/lib/utils";

const styles: Record<StatusTone, { surface: string; icon: string; text: string }> = {
  neutral: { surface: "bg-muted/70", icon: "bg-background", text: "text-muted-foreground" },
  open: { surface: "bg-blue-500/8", icon: "bg-blue-500/13", text: "text-blue-700 dark:text-blue-300" },
  pending: { surface: "bg-amber-500/10", icon: "bg-amber-500/16", text: "text-amber-800 dark:text-amber-300" },
  attention: { surface: "bg-rose-500/9", icon: "bg-rose-500/14", text: "text-rose-700 dark:text-rose-300" },
  ready: { surface: "bg-emerald-500/9", icon: "bg-emerald-500/14", text: "text-emerald-800 dark:text-emerald-300" },
  merged: { surface: "bg-violet-500/9", icon: "bg-violet-500/14", text: "text-violet-700 dark:text-violet-300" },
};

const actionStyle = "inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-state-hover focus-visible:outline-2 focus-visible:outline-ring";

export function PrStatus({ url, details, summary, viewer, mergeState, requestFailed, refreshing, onRetry, onDiscussion }: {
  url: string;
  details?: PrDetails;
  summary?: GithubPr;
  viewer?: string;
  mergeState?: string | null;
  requestFailed: boolean;
  refreshing: boolean;
  onRetry: () => void;
  onDiscussion: () => void;
}) {
  const navigate = useBbNavigate();
  const status = prStatus(details, summary, mergeState, requestFailed && !details);
  const style = styles[status.tone];
  const ended = status.endedAt ? new Date(status.endedAt) : null;
  const date = ended && Number.isFinite(ended.valueOf()) ? ended.toLocaleDateString(undefined, { dateStyle: "medium" }) : null;
  const hasSubtitle = Boolean(status.detail || date);
  const showChecks = status.checks && status.checks.tone !== "neutral";

  return (
    <div className="@container/pr-status overflow-hidden rounded-xl border border-border bg-card">
      <div className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 px-3.5 py-3.5", style.surface)}>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", style.icon, style.text,
          hasSubtitle && "@min-[15rem]/pr-status:row-span-2")}>
          <Icon name={status.icon} aria-hidden className="size-[18px]" />
        </span>
        <h2 aria-live="polite" className={cn("text-base leading-tight font-semibold tracking-tight wrap-anywhere",
          hasSubtitle && "@min-[15rem]/pr-status:self-end")}>{status.heading}</h2>
        {hasSubtitle ? (
          <p className="col-span-full text-xs leading-relaxed text-muted-foreground wrap-anywhere @min-[15rem]/pr-status:col-span-1 @min-[15rem]/pr-status:col-start-2">
            {status.detail}
            {status.detail && date ? " · " : null}
            {date ? <time dateTime={status.endedAt}>{date}</time> : null}
          </p>
        ) : null}
      </div>
      {status.review || status.checks ? (
        <dl className="divide-y divide-border border-t border-border px-3.5 text-xs">
          {status.review ? (
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2.5">
              <dt className="font-medium text-muted-foreground">Review</dt>
              <dd className={cn("font-semibold", styles[status.review.tone].text)}>{status.review.text}</dd>
              {status.review.reviewers ? (
                <dd className="flex w-full flex-wrap items-center gap-1.5">
                  <span className="text-muted-foreground">Requested from</span>
                  {status.review.reviewers.shown.map((reviewer) => <PersonToken key={reviewer} login={reviewer} viewer={viewer} />)}
                  {status.review.reviewers.remaining ? <span className="text-muted-foreground">+{status.review.reviewers.remaining} more</span> : null}
                </dd>
              ) : status.review.detail ? <dd className="w-full leading-relaxed text-muted-foreground wrap-anywhere">{status.review.detail}</dd> : null}
            </div>
          ) : null}
          {status.checks ? (
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2.5">
              <dt className="font-medium text-muted-foreground">Checks</dt>
              <dd className={cn("flex flex-wrap gap-x-2.5 gap-y-0.5 font-semibold tabular-nums", styles[status.checks.tone].text)}>
                {status.checks.counts
                  ? status.checks.counts.map((count) => <span key={count.tone} className={cn("whitespace-nowrap", styles[count.tone].text)}>{count.text}</span>)
                  : status.checks.text}
              </dd>
              {status.checks.failures ? (
                <dd className="w-full min-w-0">
                  <ul aria-label="Failing checks" className="mt-1 space-y-1 text-muted-foreground">
                    {status.checks.failures.items.map((check, index) => (
                      <li key={index} className="flex min-w-0 items-start gap-2">
                        <span aria-hidden className={cn("mt-1.5 size-1.5 shrink-0 rounded-full bg-current", styles.attention.text)} />
                        {check.url ? (
                          <button type="button" onClick={() => navigate.openUrl(check.url!)} title="Open this check's run"
                            className="min-w-0 rounded-sm text-left text-foreground underline decoration-border underline-offset-2 wrap-anywhere hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring">
                            {check.name}<span className="sr-only">, open its run</span>
                            <Icon name="ArrowUpRight" aria-hidden className="ml-0.5 inline size-3 align-[-1px] text-muted-foreground" />
                          </button>
                        ) : <span className="min-w-0 wrap-anywhere">{check.name}</span>}
                      </li>
                    ))}
                  </ul>
                  {status.checks.failures.remaining ? (
                    <p className="mt-1 pl-3.5 text-muted-foreground">+{status.checks.failures.remaining} more failed</p>
                  ) : null}
                </dd>
              ) : null}
            </div>
          ) : null}
        </dl>
      ) : null}
      {showChecks || status.action || requestFailed ? (
        <div className="border-t border-border px-3.5 py-2.5">
          {requestFailed && status.heading !== "Status unavailable" ? (
            <p role="status" className="mb-2 text-xs text-muted-foreground">Some status details couldn’t load.</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {requestFailed ? (
              <button type="button" className={cn(actionStyle, "disabled:opacity-60")} onClick={onRetry} disabled={refreshing}>
                <Icon name="RefreshCw" aria-hidden className="size-3.5 shrink-0" />
                {refreshing ? "Retrying…" : "Retry status"}
              </button>
            ) : null}
            {status.action === "discussion" ? (
              <button type="button" className={actionStyle} onClick={onDiscussion}>View discussion</button>
            ) : null}
            {status.action === "github" ? (
              <button type="button" className={actionStyle} onClick={() => navigate.openUrl(url)}>
                Open on GitHub <Icon name="ArrowUpRight" aria-hidden className="size-3.5 shrink-0" />
              </button>
            ) : null}
            {showChecks ? (
              <button type="button" className={actionStyle} onClick={() => navigate.openUrl(`${url}/checks`)} aria-label="View checks on GitHub">
                View checks <Icon name="ArrowUpRight" aria-hidden className="size-3.5 shrink-0" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
