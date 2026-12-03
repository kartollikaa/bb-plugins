import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useBbNavigate } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { DIFF_SEGMENTS, diffSegments } from "@/lib/diff-stat";
import { labelSearchUrl, profileUrl } from "@/lib/github-links";
import { cn } from "@/lib/utils";

const tokenBase = "inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-left text-xs leading-snug";
const interactive = "border border-border bg-background text-foreground cursor-pointer hover:bg-state-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export const ghostButton = "inline-flex min-h-7 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-foreground hover:bg-state-hover focus-visible:outline-2 focus-visible:outline-ring";

export function ActionToken({ action, onClick, className, style, children }: {
  action: string;
  onClick: () => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <button type="button" title={action} onClick={onClick} style={style} className={cn(tokenBase, interactive, className)}>
      {children}
      <span className="sr-only">, {action}</span>
    </button>
  );
}

export type BadgeTone = "neutral" | "ready";

const badgeTones: Record<BadgeTone, string> = {
  neutral: "bg-foreground/8 text-muted-foreground",
  ready: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",
};

export function Badge({ icon, tone = "neutral", children }: { icon: string; tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={cn(tokenBase, "font-medium", badgeTones[tone])}>
      <Icon name={icon} aria-hidden className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}

export function Avatar({ login, className }: { login?: string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-[18px] shrink-0 place-items-center rounded-full bg-primary/15 text-[9px] font-semibold text-primary", className)}>
      {login ? login.slice(0, 2).toUpperCase() : "—"}
    </span>
  );
}

/** A GitHub user; `login` may carry the "@" GitHub shows, and a "team …" reviewer stays plain text. */
export function PersonToken({ login, viewer, avatar = true, bot, className }: { login: string; viewer?: string; avatar?: boolean; bot?: boolean; className?: string }) {
  const navigate = useBbNavigate();
  const name = login.replace(/^@/, "");
  if (name.startsWith("team ")) {
    return (
      <span className={cn(tokenBase, "bg-foreground/8 text-foreground", className)}>
        <Icon name="Users" aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="wrap-anywhere">{name}</span>
      </span>
    );
  }
  const isViewer = Boolean(viewer) && viewer!.toLowerCase() === name.toLowerCase();
  return (
    <ActionToken
      action={`Open ${name} on GitHub`}
      onClick={() => navigate.openUrl(profileUrl(bot ? `app/${name}` : name))}
      className={cn(isViewer && "border-primary/50 bg-primary/10", className)}
    >
      {avatar ? <Avatar login={name} /> : null}
      <span className="font-medium wrap-anywhere">{name}</span>
      {isViewer ? <span className="text-primary">you</span> : null}
    </ActionToken>
  );
}

export function CopyToken({ value, action, leading, className, children }: {
  value: string;
  action: string;
  leading: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mounted = useRef(true);
  useEffect(() => () => {
    mounted.current = false;
    clearTimeout(timer.current);
  }, []);
  async function copy() {
    clearTimeout(timer.current);
    const result = await navigator.clipboard.writeText(value).then(() => "done" as const, () => "failed" as const);
    if (!mounted.current) return;
    setCopied(result);
    timer.current = setTimeout(() => setCopied(null), 1500);
  }
  return (
    <>
    <ActionToken action={action} onClick={() => void copy()} className={className}>
      {copied === "done" ? (
        <span className="flex shrink-0 items-center gap-1 text-emerald-700 dark:text-emerald-300">
          <Icon name="Check" aria-hidden className="size-3.5" />Copied
        </span>
      ) : copied === "failed" ? (
        <span className="shrink-0 text-destructive">Couldn’t copy</span>
      ) : leading}
      {children}
    </ActionToken>
    <span role="status" className="sr-only">{copied === "done" ? "Copied" : copied === "failed" ? "Couldn’t copy" : ""}</span>
    </>
  );
}

export function BranchToken({ role, name, accent }: { role: "From" | "Into"; name: string; accent?: boolean }) {
  return (
    <CopyToken
      value={name}
      action={`Copy branch name ${name}`}
      className={cn(accent && "border-primary/40 bg-primary/8")}
      leading={(
        <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
          <Icon name="GitBranch" aria-hidden className="size-3.5" />{role}
        </span>
      )}
    >
      <span className="font-mono wrap-anywhere">{name}</span>
    </CopyToken>
  );
}

export function LabelToken({ name, color, repo }: { name: string; color?: string; repo: string }) {
  const navigate = useBbNavigate();
  return (
    <ActionToken
      action={`Show open pull requests labelled ${name}`}
      onClick={() => navigate.openUrl(labelSearchUrl(repo, name))}
      style={color ? { backgroundColor: `#${color}1f`, borderColor: `#${color}73` } : undefined}
    >
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-muted-foreground" style={color ? { backgroundColor: `#${color}` } : undefined} />
      <span className="wrap-anywhere">{name}</span>
    </ActionToken>
  );
}

const count = new Intl.NumberFormat();

export function DiffStatToken({ url, files, additions, deletions }: { url: string; files: number; additions: number; deletions: number }) {
  const navigate = useBbNavigate();
  const { added, deleted } = diffSegments(additions, deletions);
  return (
    <ActionToken action="Open changed files on GitHub" onClick={() => navigate.openUrl(`${url}/files`)} className="tabular-nums">
      {files > 0 ? <span className="text-muted-foreground">{count.format(files)} {files === 1 ? "file" : "files"}</span> : null}
      <span className="text-emerald-700 dark:text-emerald-300"><span aria-hidden>+{count.format(additions)}</span><span className="sr-only">{count.format(additions)} additions</span></span>
      <span className="text-red-600 dark:text-red-400"><span aria-hidden>−{count.format(deletions)}</span><span className="sr-only">{count.format(deletions)} deletions</span></span>
      <span aria-hidden className="flex gap-px">
        {Array.from({ length: DIFF_SEGMENTS }, (_, index) => (
          <span key={index} className={cn("size-[7px] rounded-[1px]",
            index < added ? "bg-emerald-600 dark:bg-emerald-400" : index < added + deleted ? "bg-red-500 dark:bg-red-400" : "bg-border")} />
        ))}
      </span>
    </ActionToken>
  );
}

export function FileToken({ location, url }: { location: string; url?: string }) {
  const navigate = useBbNavigate();
  const content = (
    <>
      <Icon name="FileCode" aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="font-mono wrap-anywhere">{location}</span>
    </>
  );
  if (!url) return <span className={cn(tokenBase, "text-foreground")}>{content}</span>;
  return <ActionToken action={`Open ${location} on GitHub`} onClick={() => navigate.openUrl(url)}>{content}</ActionToken>;
}
