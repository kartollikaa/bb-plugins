import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { Markdown, useBbNavigate } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { Avatar, Badge, FileToken, PersonToken, ghostButton } from "@/components/Token";
import { cn } from "@/lib/utils";
import type { PrComment, PrCommentInput, PrCommentResult, PrDiscussion, PrDiscussionThread } from "@/lib/pr-discussion";

export type ReplyTarget = Pick<PrDiscussionThread, "id" | "path" | "line" | "originalLine" | "isOutdated">;
type PostedComment = { threadId: string | null; comment: PrComment };

function locationOf(thread: ReplyTarget): string {
  const line = thread.isOutdated ? thread.originalLine : thread.line;
  return line === null ? thread.path : `${thread.path}:${line}`;
}

function threadUrl(thread: PrDiscussionThread): string | undefined {
  return thread.comments.find((comment) => /^https:\/\/github\.com\//i.test(comment.url))?.url;
}

function withPosted(comments: PrComment[], posted: PostedComment[], threadId: string | null): PrComment[] {
  const ids = new Set(comments.map(({ id }) => id));
  return [...comments, ...posted.filter((item) => item.threadId === threadId && !ids.has(item.comment.id)).map(({ comment }) => comment)];
}

export function PrDiscussionView({
  discussion,
  posted,
  onReply,
  openOnGitHub,
  viewer,
}: {
  discussion: PrDiscussion;
  posted: PostedComment[];
  onReply: (thread: ReplyTarget) => void;
  openOnGitHub: () => void;
  viewer?: string;
}) {
  const comments = withPosted(discussion.comments, posted, null);
  const threads = [...discussion.threads].sort((a, b) =>
    Number(a.isResolved) - Number(b.isResolved) || Number(a.isOutdated) - Number(b.isOutdated));
  if (!threads.length && !comments.length && !discussion.threadCount && !discussion.commentCount) {
    return <p className="text-sm text-muted-foreground">No comments yet.</p>;
  }
  return (
    <div className="divide-y divide-border">
      {threads.map((thread) => (
        <article key={thread.id} className="min-w-0 py-4 first:pt-0">
          <div className="overflow-hidden rounded-lg border border-border">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 bg-muted/60 px-2 py-1.5">
              <FileToken location={locationOf(thread)} url={threadUrl(thread)} />
              {thread.isResolved || thread.isOutdated ? (
                <div className="flex flex-wrap gap-1.5">
                  {thread.isResolved ? <Badge icon="Check" tone="ready">Resolved</Badge> : null}
                  {thread.isOutdated ? <Badge icon="Clock">Outdated</Badge> : null}
                </div>
              ) : null}
            </div>
            {thread.diff ? (
              <pre tabIndex={0} aria-label={`Diff for ${thread.path}`} className="overflow-x-auto border-t border-border font-mono text-xs">
                {thread.diff.split("\n").map((line, index) => (
                  <code key={index} className={cn(
                    "block min-w-max px-3 py-0.5",
                    line.startsWith("+") && "bg-green-500/10",
                    line.startsWith("-") && "bg-red-500/10",
                  )}>{line || " "}</code>
                ))}
              </pre>
            ) : null}
          </div>
          {thread.commentCount > thread.comments.length ? (
            <button type="button" className={cn("mt-2 -ml-2", ghostButton)} onClick={openOnGitHub}>
              <Icon name="MessagesSquare" aria-hidden className="size-3.5 text-muted-foreground" />Earlier replies on GitHub
            </button>
          ) : null}
          <CommentList comments={withPosted(thread.comments, posted, thread.id)} viewer={viewer} />
          {thread.viewerCanReply ? (
            <button type="button" className={cn("mt-2 ml-7", ghostButton)} onClick={() => onReply(thread)}>
              <Icon name="Reply" aria-hidden className="size-3.5 text-muted-foreground" />
              Reply <span className="sr-only">to {locationOf(thread)}</span>
            </button>
          ) : null}
        </article>
      ))}
      {comments.length ? (
        <section className="py-4 first:pt-0" aria-label="Pull request comments">
          {threads.length ? <h3 className="text-sm font-semibold">Pull request comments</h3> : null}
          <CommentList comments={comments} viewer={viewer} />
        </section>
      ) : null}
      {discussion.threadCount > threads.length || discussion.commentCount > discussion.comments.length ? (
        <div className="pt-3">
          <button type="button" className={cn("-ml-2", ghostButton)} onClick={openOnGitHub}>
            <Icon name="ArrowUpRight" aria-hidden className="size-3.5 text-muted-foreground" />Full discussion on GitHub
          </button>
        </div>
      ) : null}
    </div>
  );
}

function CommentList({ comments, viewer }: { comments: PrComment[]; viewer?: string }) {
  const navigate = useBbNavigate();
  return (
    <ul className="mt-3 space-y-3">
      {comments.map((comment) => {
        const date = new Date(comment.createdAt);
        const stamp = Number.isNaN(date.valueOf()) ? "" : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
        return (
          <li key={comment.id} className="flex items-start gap-2">
            <Avatar login={comment.author?.login} className="mt-0.5 size-6 text-[10px]" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2">
                {comment.author ? <PersonToken login={comment.author.login} viewer={viewer} avatar={false} bot={comment.author.__typename === "Bot"} />
                  : <span className="text-xs font-semibold">Deleted account</span>}
                {stamp && /^https:\/\/github\.com\//i.test(comment.url) ? (
                  <button type="button" className="inline-flex items-center gap-0.5 rounded-sm text-xs text-muted-foreground underline decoration-border underline-offset-2 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring" onClick={() => navigate.openUrl(comment.url)} aria-label={`Comment on GitHub from ${stamp}`}>
                    {stamp}<Icon name="ArrowUpRight" aria-hidden className="size-3" />
                  </button>
                ) : null}
              </div>
              <Markdown className="mt-0.5 text-sm wrap-anywhere" content={comment.body} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function PrCommentComposer({
  draftRef,
  viewer,
  reply,
  clearReply,
  visibleComments,
  openOnGitHub,
  refreshDiscussion,
  onPost,
}: {
  draftRef: RefObject<HTMLTextAreaElement | null>;
  viewer?: string;
  reply: ReplyTarget | null;
  clearReply: () => void;
  visibleComments?: PrComment[];
  openOnGitHub: () => void;
  refreshDiscussion: () => Promise<unknown>;
  onPost: (input: Omit<PrCommentInput, "url">) => Promise<PrCommentResult>;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ target: string; message: string; error: boolean } | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const posting = useRef(false);
  const [unconfirmed, setUnconfirmed] = useState<Record<string, { body: string; viewer: string; knownIds: Set<string> }>>({});
  const target = reply?.id ?? "pr";
  const draft = drafts[target] ?? "";
  const attempt = unconfirmed[target];
  const waiting = attempt?.body === draft.trim();

  useEffect(() => {
    if (!attempt || !visibleComments?.some((comment) =>
      !attempt.knownIds.has(comment.id) && comment.author?.login === attempt.viewer && comment.body === attempt.body)) return;
    setUnconfirmed(({ [target]: _, ...previous }) => previous);
    setDrafts((previous) => previous[target]?.trim() === attempt.body ? { ...previous, [target]: "" } : previous);
    setFeedback({ target, message: "Comment found on GitHub.", error: false });
  }, [attempt, target, visibleComments]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!viewer || !body || posting.current || waiting) return;
    const knownIds = new Set(visibleComments?.map((comment) => comment.id));
    posting.current = true;
    setIsPosting(true);
    setFeedback(null);
    try {
      const result = await onPost({ viewer, body, threadId: reply?.id ?? null });
      if (result.state === "posted") {
        setDrafts((previous) => ({ ...previous, [target]: "" }));
        setFeedback({ target, message: reply ? "Reply posted on GitHub." : "Comment posted on GitHub.", error: false });
      } else if (result.state === "rejected") {
        setFeedback({ target, message: result.message, error: true });
      } else {
        setUnconfirmed((previous) => ({ ...previous, [target]: { body, viewer, knownIds } }));
      }
    } catch {
      setUnconfirmed((previous) => ({ ...previous, [target]: { body, viewer, knownIds } }));
      void refreshDiscussion().catch(() => undefined);
    } finally {
      posting.current = false;
      setIsPosting(false);
    }
  }

  return (
    <form className="space-y-2" onSubmit={submit}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className="text-lg font-semibold tracking-tight">{reply ? "Reply to discussion" : "Comment on PR"}</h2>
      </div>
      {reply ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>Replying on</span>
          <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-background py-0.5 pr-0.5 pl-2 text-foreground">
            <Icon name="FileCode" aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="font-mono wrap-anywhere">{locationOf(reply)}</span>
            <button type="button" title="Comment on the pull request instead" onClick={() => { clearReply(); draftRef.current?.focus(); }}
              className="grid size-5 shrink-0 place-items-center rounded-sm text-muted-foreground hover:bg-state-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              <Icon name="X" aria-hidden className="size-3.5" /><span className="sr-only">Cancel reply, comment on the pull request instead</span>
            </button>
          </span>
        </div>
      ) : null}
      <label htmlFor="github-folder-pr-draft" className="sr-only">{reply ? `Reply to ${locationOf(reply)}` : "Comment text"}</label>
      <textarea
        ref={draftRef}
        id="github-folder-pr-draft"
        className="block min-h-24 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground"
        placeholder={reply ? "Write a reply…" : "Write a comment…"}
        value={draft}
        maxLength={10_000}
        readOnly={isPosting}
        onChange={(event) => {
          const body = event.currentTarget.value;
          setDrafts((previous) => ({ ...previous, [target]: body }));
          if (feedback?.target === target) setFeedback(null);
        }}
      />
      {viewer ? (
        <button type="submit" disabled={isPosting || waiting || !draft.trim()} className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground enabled:hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50">
          {isPosting ? "Posting…" : `Post as @${viewer}`}
        </button>
      ) : <p className="text-xs text-muted-foreground">Posting is available after GitHub connects.</p>}
      {waiting ? (
        <p role="alert" className="text-xs text-muted-foreground">
          GitHub didn’t confirm the comment. <button type="button" className="font-medium text-foreground underline underline-offset-2" onClick={openOnGitHub}>Check on GitHub<Icon name="ArrowUpRight" aria-hidden className="ml-0.5 inline size-3 align-[-1px]" /></button>
        </p>
      ) : null}
      {feedback?.target === target ? (
        <p role={feedback.error ? "alert" : "status"} className={cn("text-xs", feedback.error ? "text-destructive" : "text-muted-foreground")}>
          {feedback.message}
        </p>
      ) : null}
    </form>
  );
}
