import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { Markdown, useBbNavigate } from "@get-bb/plugin-sdk/app";
import { cn } from "@/lib/utils";
import type { PrComment, PrCommentInput, PrCommentResult, PrDiscussion, PrDiscussionThread } from "@/lib/pr-discussion";

export type ReplyTarget = Pick<PrDiscussionThread, "id" | "path" | "line" | "originalLine" | "isOutdated">;
type PostedComment = { threadId: string | null; comment: PrComment };

const linkStyle = "text-xs font-medium text-foreground underline-offset-4 hover:underline";

function locationOf(thread: ReplyTarget): string {
  const line = thread.isOutdated ? thread.originalLine : thread.line;
  return line === null ? thread.path : `${thread.path}:${line}`;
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
}: {
  discussion: PrDiscussion;
  posted: PostedComment[];
  onReply: (thread: ReplyTarget) => void;
  openOnGitHub: () => void;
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
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 bg-muted px-3 py-2 text-xs">
              <span className="min-w-0 font-mono wrap-anywhere text-muted-foreground">{locationOf(thread)}</span>
              {thread.isResolved || thread.isOutdated ? (
                <div className="flex flex-wrap gap-1.5 font-medium">
                  {thread.isResolved ? (
                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">Resolved</span>
                  ) : null}
                  {thread.isOutdated ? (
                    <span className="rounded-full bg-background px-2 py-0.5 text-muted-foreground">Outdated</span>
                  ) : null}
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
            <button type="button" className={`mt-2 ${linkStyle}`} onClick={openOnGitHub}>Earlier replies on GitHub</button>
          ) : null}
          <CommentList comments={withPosted(thread.comments, posted, thread.id)} />
          {thread.viewerCanReply ? (
            <button type="button" className={`mt-2 ${linkStyle}`} onClick={() => onReply(thread)}>
              Reply <span className="sr-only">to {locationOf(thread)}</span>
            </button>
          ) : null}
        </article>
      ))}
      {comments.length ? (
        <section className="py-4 first:pt-0" aria-label="Pull request comments">
          {threads.length ? <h3 className="text-sm font-semibold">Pull request comments</h3> : null}
          <CommentList comments={comments} />
        </section>
      ) : null}
      {discussion.threadCount > threads.length || discussion.commentCount > discussion.comments.length ? (
        <button type="button" className={`pt-4 ${linkStyle}`} onClick={openOnGitHub}>Full discussion on GitHub</button>
      ) : null}
    </div>
  );
}

function CommentList({ comments }: { comments: PrComment[] }) {
  const navigate = useBbNavigate();
  return (
    <ul className="mt-3 space-y-3">
      {comments.map((comment) => {
        const name = comment.author?.login ?? "Deleted account";
        const date = new Date(comment.createdAt);
        const stamp = Number.isNaN(date.valueOf()) ? "" : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
        return (
          <li key={comment.id} className="flex items-start gap-2">
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full border border-border text-[10px] font-semibold text-muted-foreground">
              {comment.author?.login.slice(0, 2).toUpperCase() ?? "—"}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-xs font-semibold wrap-anywhere">{name}</span>
                {stamp && /^https:\/\/github\.com\//i.test(comment.url) ? (
                  <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => navigate.openUrl(comment.url)} aria-label={`Comment on GitHub from ${stamp}`}>
                    {stamp}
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
        {reply ? <button type="button" className={linkStyle} onClick={() => { clearReply(); draftRef.current?.focus(); }}>Comment on PR</button> : null}
      </div>
      <label htmlFor="github-folder-pr-draft" className={cn("block text-xs text-muted-foreground wrap-anywhere", !reply && "sr-only")}>
        {reply ? locationOf(reply) : "Comment text"}
      </label>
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
        <button type="submit" disabled={isPosting || waiting || !draft.trim()} className="rounded-md border border-border bg-muted px-3 py-1.5 text-sm font-medium enabled:hover:bg-state-hover disabled:opacity-50">
          {isPosting ? "Posting…" : `Post as @${viewer}`}
        </button>
      ) : <p className="text-xs text-muted-foreground">Posting is available after GitHub connects.</p>}
      {waiting ? (
        <p role="alert" className="text-xs text-muted-foreground">
          GitHub didn’t confirm the comment. <button type="button" className={linkStyle} onClick={openOnGitHub}>Check on GitHub</button>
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
