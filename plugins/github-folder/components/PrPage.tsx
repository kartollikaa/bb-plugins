import { useRef, useState } from "react";
import {
  Markdown,
  experimental_NewThreadComposer as NewThreadComposer,
  experimental_usePluginId as usePluginId,
  experimental_useRpcQuery as useRpcQuery,
  useBbNavigate,
  useRpc,
  useSdk,
  type PluginNavPanelProps,
} from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { PrDiscussionView, PrCommentComposer, type ReplyTarget } from "@/components/PrDiscussion";
import type { PrComment } from "@/lib/pr-discussion";
import { rpcContract } from "@/lib/contract";
import type { GithubPr } from "@/lib/github";
import {
  PR_PANEL_PATH,
  displayDescription,
  parsePrUrl,
  prSubPath,
  prUrlFromSubPath,
  type PrDetails,
} from "@/lib/pr-context";

export function PrPage({ subPath }: PluginNavPanelProps) {
  const url = prUrlFromSubPath(subPath);
  return <div className="h-full overflow-y-auto">{url ? <PrCompose key={url} url={url} /> : <PrIndex />}</div>;
}

function useFolderPr(url: string): GithubPr | undefined {
  const { data } = useRpcQuery({ contract: rpcContract, method: "folder", input: null });
  return [...(data?.items ?? []), ...(data?.snoozed ?? [])].find((item) => item.pr.url === url)?.pr;
}

function PrCompose({ url }: { url: string }) {
  const target = parsePrUrl(url)!;
  const summary = useFolderPr(url);
  const details = useRpcQuery({ contract: rpcContract, method: "prContext", input: { url } });
  const discussion = useRpcQuery({ contract: rpcContract, method: "prDiscussion", input: { url } });
  const rpc = useRpc<typeof rpcContract>();
  const navigate = useBbNavigate();
  const pluginId = usePluginId();
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const [reply, setReply] = useState<ReplyTarget | null>(null);
  const [askAgent, setAskAgent] = useState(false);
  const [posted, setPosted] = useState<{ threadId: string | null; comment: PrComment }[]>([]);
  const pr = details.data?.pr;
  const author = pr?.author || summary?.author;
  const description = pr ? displayDescription(pr.body, (asset) =>
    `/api/v1/plugins/${encodeURIComponent(pluginId)}/http/pr-image?pr=${encodeURIComponent(url)}&asset=${asset}`) : "";

  return (
    <section aria-label="Pull request details" className="@container mx-auto min-h-full w-full max-w-[70rem] px-4 py-5 @lg:px-7 @3xl:px-9 @3xl:py-7">
      <header className="pb-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-sm text-muted-foreground">
          <div className="flex min-w-0 items-center gap-2">
            <Icon name="GitPullRequest" aria-hidden className="size-4 shrink-0" />
            <span className="break-all">{target.repo} #{target.number}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setAskAgent(!askAgent)} className="text-foreground hover:underline">
              {askAgent ? "Close agent composer" : "Ask an agent"}
            </button>
            <button type="button" onClick={() => navigate.openUrl(url)} className="flex items-center gap-1 hover:text-foreground hover:underline">
              GitHub <Icon name="ArrowUpRight" aria-hidden className="size-3.5" />
            </button>
          </div>
        </div>
        <h1 className="max-w-4xl text-2xl font-semibold tracking-tight wrap-break-word @3xl:text-3xl">
          {pr?.title ?? summary?.title ?? `Pull request #${target.number}`}
        </h1>
        {author || pr?.head ? (
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted-foreground">
            {author ? <span>@{author}</span> : null}
            {pr?.head && pr.base ? <span className="font-mono text-xs wrap-anywhere">{pr.head} → {pr.base}</span> : null}
          </div>
        ) : null}
      </header>

      {askAgent ? <AgentComposer url={url} repo={target.repo} context={details.data?.context} /> : null}

      <div className="grid grid-cols-1 gap-y-6 border-t border-border pt-5 @3xl:grid-cols-[minmax(0,1fr)_minmax(14rem,.39fr)] @3xl:grid-rows-[auto_1fr] @3xl:gap-x-7">
        <section aria-label="Merge status" className="min-w-0 @3xl:col-start-2 @3xl:row-start-1 @3xl:border-l @3xl:border-border @3xl:pl-5">
          <PrMergeStatus details={pr} summary={summary} mergeState={discussion.data?.mergeState} />
        </section>
        <section aria-labelledby="pr-discussion" className="min-w-0 @3xl:col-start-1 @3xl:row-span-2 @3xl:row-start-1">
          {description ? (
            <Markdown content={description} className="mb-6 border-b border-border pb-5 text-sm" />
          ) : details.error ? (
            <p className="mb-5 text-sm text-destructive">Couldn’t load the description. <button type="button" onClick={() => void details.refetch()} className="underline">Retry</button></p>
          ) : !pr && details.isLoading ? <p role="status" className="mb-5 text-sm text-muted-foreground">Loading the description…</p> : null}
          <h2 id="pr-discussion" className="mb-3 text-lg font-semibold tracking-tight">Discussion</h2>
          {discussion.data ? (
            <PrDiscussionView
              discussion={discussion.data}
              posted={posted}
              onReply={(thread) => {
                setReply(thread);
                draftRef.current?.focus();
              }}
              openOnGitHub={() => navigate.openUrl(url)}
            />
          ) : null}
          {discussion.error ? (
            <p className="mt-3 text-sm text-destructive">Couldn’t load the discussion. <button type="button" onClick={() => void discussion.refetch()} className="underline">Retry</button></p>
          ) : discussion.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading discussions…</p> : null}
        </section>
        <section className="min-w-0 border-t border-border pt-4 @3xl:col-start-2 @3xl:row-start-2 @3xl:border-l @3xl:border-t-0 @3xl:pt-0 @3xl:pl-5">
          <PrCommentComposer
            draftRef={draftRef}
            viewer={discussion.data?.viewer}
            reply={reply}
            clearReply={() => setReply(null)}
            openOnGitHub={() => navigate.openUrl(url)}
            visibleComments={reply ? discussion.data?.threads.find((thread) => thread.id === reply.id)?.comments : discussion.data?.comments}
            refreshDiscussion={discussion.refetch}
            onPost={async (input) => {
              const result = await rpc.call("postPrComment", { url, ...input });
              if (result.state === "posted") setPosted((previous) => {
                if (previous.some(({ comment }) => comment.id === result.comment.id)) return previous;
                return [...previous, { threadId: input.threadId, comment: result.comment }];
              });
              return result;
            }}
          />
        </section>
      </div>
    </section>
  );
}

function AgentComposer({ url, repo, context }: { url: string; repo: string; context?: string }) {
  const project = useRpcQuery({ contract: rpcContract, method: "prProject", input: { repo } });
  const rpc = useRpc<typeof rpcContract>();
  const sdk = useSdk();
  const navigate = useBbNavigate();
  if (project.isLoading) return null;
  return (
    <div className="mb-5">
      <NewThreadComposer
        defaultProjectId={project.data?.projectId ?? undefined}
        placeholder="Ask about this pull request…"
        focusRequest={1}
        draftKey={`github-folder:pr:${url}`}
        onSubmit={async (request) => {
          const prContext = context ?? (await rpc.call("prContext", { url })).context;
          const thread = await sdk.threads.spawn({
            ...request,
            input: [...request.input, { type: "text", text: prContext, mentions: [], visibility: "agent-only" }],
          });
          navigate.toThread(thread.id);
        }}
      />
    </div>
  );
}

function PrMergeStatus({ details, summary, mergeState }: { details?: PrDetails; summary?: GithubPr; mergeState?: string | null }) {
  const isClosed = details?.state === "closed" || details?.state === "merged";
  const conflict = details?.conflicts ?? summary?.conflicts;
  const draft = details?.isDraft ?? summary?.isDraft;
  const review = details ? details.review : summary?.review;
  const failed = details?.checks.failed ?? [];
  const checksPending = details ? details.checks.pending > 0 : summary?.ci === "pending";
  const checksFailed = details ? failed.length > 0 : summary?.ci === "failed";
  const blocked = !isClosed && (conflict || draft || mergeState === "BLOCKED" || mergeState === "DIRTY" || mergeState === "BEHIND");
  const heading = isClosed ? (details?.state === "merged" ? "Merged" : "Closed") :
    blocked ? "Merge blocked" : mergeState === "CLEAN" ? "Ready to merge" : "Merge status";
  const reasons = [
    conflict || mergeState === "DIRTY" ? "Merge conflicts" : "",
    draft ? "Draft pull request" : "",
    mergeState === "BEHIND" ? "Branch is behind the base branch" : "",
    review === "changes_requested" ? "Changes requested" : review === "review_required" ? "Review required" : review === "approved" ? "Review approved" : "",
    checksFailed ? "Failed checks" : checksPending ? "Checks running" :
      details?.checks.passed || summary?.ci === "passed" ? "Checks passed" : "",
  ].filter(Boolean);

  return (
    <>
      <h2 className="flex items-start gap-2 text-lg font-semibold tracking-tight">
        {blocked ? <span aria-hidden className="mt-2.5 size-2 shrink-0 rounded-full bg-destructive" /> : null}
        {heading}
      </h2>
      {!isClosed && reasons.length ? (
        <ul className="mt-2 space-y-2.5 text-sm">
          {reasons.map((reason) => <li key={reason}>
            <span className="font-medium">{reason}</span>
            {reason === "Failed checks" && failed.length ? (
              <p className="mt-0.5 text-xs text-muted-foreground wrap-anywhere">{failed.slice(0, 4).join(", ")}{failed.length > 4 ? ` and ${failed.length - 4} more` : ""}</p>
            ) : null}
          </li>)}
        </ul>
      ) : null}
      {!isClosed && !blocked && mergeState !== "CLEAN" && reasons.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Awaiting status from GitHub.</p> : null}
    </>
  );
}

function PrIndex() {
  const { data, isLoading } = useRpcQuery({ contract: rpcContract, method: "folder", input: null });
  const navigate = useBbNavigate();
  const items = data?.items ?? [];
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-1 px-4 py-6">
      <p className="pb-2 text-sm text-muted-foreground">Pick a pull request to start a thread with its context.</p>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {!isLoading && items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing needs you.</p> : null}
      {items.map(({ pr }) => (
        <button
          key={pr.url}
          type="button"
          onClick={() => {
            const subPath = prSubPath(pr.url);
            if (subPath) navigate.toPluginPanel(PR_PANEL_PATH, { subPath });
          }}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-state-hover"
        >
          <Icon name={pr.isDraft ? "GitPullRequestDraft" : "GitPullRequest"} aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{pr.title}</span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {pr.repo}#{pr.number}
          </span>
        </button>
      ))}
    </div>
  );
}
