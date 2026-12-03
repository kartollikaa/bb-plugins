import { useBbNavigate } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import type { GithubPr } from "@/lib/github";
import type { PrDetails } from "@/lib/pr-context";
import { prStatus, type StatusTone } from "@/lib/pr-status";
import { cn } from "@/lib/utils";

const styles: Record<StatusTone, { surface: string; icon: string; text: string }> = {
  neutral: { surface: "bg-muted/70", icon: "bg-background", text: "text-muted-foreground" },
  open: { surface: "bg-blue-500/8", icon: "bg-blue-500/13", text: "text-blue-700 dark:text-blue-300" },
  pending: { surface: "bg-amber-500/10", icon: "bg-amber-500/16", text: "text-amber-800 dark:text-amber-300" },
  attention: { surface: "bg-rose-500/9", icon: "bg-rose-500/14", text: "text-rose-700 dark:text-rose-300" },
  ready: { surface: "bg-emerald-500/9", icon: "bg-emerald-500/14", text: "text-emerald-800 dark:text-emerald-300" },
  merged: { surface: "bg-violet-500/9", icon: "bg-violet-500/14", text: "text-violet-700 dark:text-violet-300" },
};

export function PrStatus({ url, details, summary, mergeState }: {
  url: string;
  details?: PrDetails;
  summary?: GithubPr;
  mergeState?: string | null;
}) {
  const navigate = useBbNavigate();
  const status = prStatus(details, summary, mergeState);
  const style = styles[status.tone];
  const ended = status.endedAt ? new Date(status.endedAt) : null;
  const date = ended && Number.isFinite(ended.valueOf()) ? ended.toLocaleDateString(undefined, { dateStyle: "medium" }) : null;

  return (
    <div aria-live="polite" className="overflow-hidden rounded-xl border border-border bg-card">
      <div className={cn("flex items-start gap-3 px-3.5 py-3.5", style.surface)}>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", style.icon, style.text)}>
          <Icon name={status.icon} aria-hidden className="size-[18px]" />
        </span>
        <div className="min-w-0 self-center">
          <h2 className="text-base leading-tight font-semibold tracking-tight wrap-anywhere">{status.heading}</h2>
          {status.detail || date ? (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground wrap-anywhere">
              {status.detail}
              {status.detail && date ? " · " : null}
              {date ? <time dateTime={status.endedAt}>{date}</time> : null}
            </p>
          ) : null}
        </div>
      </div>
      {status.review || status.checks ? (
        <dl className="divide-y divide-border border-t border-border px-3.5 text-xs">
          {status.review ? (
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 gap-y-0.5 py-2.5">
              <dt className="font-medium text-muted-foreground">Review</dt>
              <dd className={cn("text-right font-semibold", styles[status.review.tone].text)}>{status.review.text}</dd>
              {status.review.detail ? <dd className="col-span-full leading-relaxed text-muted-foreground wrap-anywhere">{status.review.detail}</dd> : null}
            </div>
          ) : null}
          {status.checks ? (
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 gap-y-0.5 py-2.5">
                <dt>
                  {status.checks.tone === "neutral" ? (
                    <span className="font-medium text-muted-foreground">Checks</span>
                  ) : (
                    <button type="button" onClick={() => navigate.openUrl(`${url}/checks`)} className="flex items-center gap-0.5 font-medium text-muted-foreground hover:text-foreground hover:underline" aria-label="Open checks on GitHub">
                      Checks <Icon name="ArrowUpRight" aria-hidden className="size-3" />
                    </button>
                  )}
                </dt>
              <dd className={cn("flex flex-wrap justify-end gap-x-2 text-right font-semibold tabular-nums", styles[status.checks.tone].text)}>
                {status.checks.counts
                  ? status.checks.counts.map((count) => <span key={count.tone} className={cn("whitespace-nowrap", styles[count.tone].text)}>{count.text}</span>)
                  : status.checks.text}
              </dd>
              {status.checks.detail ? <dd className="col-span-full leading-relaxed text-muted-foreground wrap-anywhere">{status.checks.detail}</dd> : null}
            </div>
          ) : null}
        </dl>
      ) : null}
    </div>
  );
}
