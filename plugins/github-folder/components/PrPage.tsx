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
import { PrStatus } from "@/components/PrStatus";
import { PrDiscussionView, PrCommentComposer, type ReplyTarget } from "@/components/PrDiscussion";
import type { PrComment } from "@/lib/pr-discussion";
import { rpcContract } from "@/lib/contract";
import type { GithubPr } from "@/lib/github";
import type { PrDetails } from "@/lib/pr-context";
import { cn } from "@/lib/utils";
import {
  PR_PANEL_PATH,
  displayDescription,
  parsePrUrl,
  prSubPath,
  prUrlFromSubPath,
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
  const discussionHeading = useRef<HTMLHeadingElement>(null);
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
        <PrMeta author={author} pr={pr} />
      </header>

      {askAgent ? <AgentComposer url={url} repo={target.repo} context={details.data?.context} /> : null}

      <div className="grid grid-cols-1 gap-y-6 border-t border-border pt-5 @3xl:grid-cols-[minmax(0,1fr)_minmax(14rem,.39fr)] @3xl:grid-rows-[auto_1fr] @3xl:gap-x-7">
        <section aria-label="Pull request status" className="min-w-0 @3xl:col-start-2 @3xl:row-start-1 @3xl:border-l @3xl:border-border @3xl:pl-5">
          <PrStatus
            url={url}
            details={pr}
            summary={summary}
            mergeState={discussion.data?.mergeState}
            requestFailed={Boolean(details.error)}
            refreshing={details.isFetching}
            onRetry={() => void details.refetch()}
            onDiscussion={() => discussionHeading.current?.focus()}
          />
        </section>
        <section aria-labelledby="pr-discussion" className="min-w-0 @3xl:col-start-1 @3xl:row-span-2 @3xl:row-start-1">
          {description ? (
            <Markdown content={description} className="mb-6 border-b border-border pb-5 text-sm" />
          ) : details.error ? (
            <p className="mb-5 text-sm text-muted-foreground">Couldn’t load the description.</p>
          ) : !pr && details.isLoading ? <p role="status" className="mb-5 text-sm text-muted-foreground">Loading the description…</p> : null}
          <h2 id="pr-discussion" ref={discussionHeading} tabIndex={-1} className="mb-3 w-fit rounded-sm text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">Discussion</h2>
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

const count = new Intl.NumberFormat();
const chip = "inline-flex max-w-full items-center rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs text-foreground";

function PrMeta({ author, pr }: { author?: string; pr?: PrDetails }) {
  const hasBranches = Boolean(pr?.head && pr.base);
  const labels = pr?.labels ?? [];
  const hasStats = Boolean(pr && (pr.changedFiles > 0 || pr.additions > 0 || pr.deletions > 0));
  const hasAnyBranch = Boolean(pr?.head || pr?.base);
  if (!author && !hasAnyBranch && labels.length === 0 && !hasStats) return null;
  return (
    <div className="mt-3 flex max-w-4xl flex-col gap-2 text-sm">
      {author || hasStats ? (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {author ? <span className="font-medium text-foreground wrap-anywhere">@{author}</span> : null}
          {hasStats && pr ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              <span className="sr-only">Changes: </span>
              {pr.changedFiles > 0 ? `${count.format(pr.changedFiles)} ${pr.changedFiles === 1 ? "file" : "files"} · ` : ""}
              <span className="text-emerald-700 dark:text-emerald-300"><span aria-hidden>+{count.format(pr.additions)}</span><span className="sr-only">{count.format(pr.additions)} additions</span></span>{" "}
              <span className="text-red-600 dark:text-red-400"><span aria-hidden>−{count.format(pr.deletions)}</span><span className="sr-only">{count.format(pr.deletions)} deletions</span></span>
            </span>
          ) : null}
        </div>
      ) : null}
      {pr && hasAnyBranch ? (
        <div role="group" aria-label={branchSummary(pr.head, pr.base)} className="flex flex-wrap items-center gap-1.5">
          {pr.head ? <BranchChip role="From" name={pr.head} /> : null}
          {hasBranches ? <Icon name="ArrowRight" aria-hidden className="hidden size-3.5 shrink-0 text-muted-foreground @md:block" /> : null}
          {pr.base ? <BranchChip role="Into" name={pr.base} /> : null}
        </div>
      ) : null}
      {labels.length > 0 ? (
        <ul aria-label="Labels" className="flex flex-wrap gap-1.5">
          {labels.map((label) => (
            <li key={label} className={cn(chip, "text-muted-foreground wrap-anywhere")}>{label}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function branchSummary(head: string, base: string) {
  if (head && base) return `Merge source branch ${head} into target branch ${base}`;
  return head ? `Source branch ${head}` : `Target branch ${base}`;
}

function BranchChip({ role, name }: { role: "From" | "Into"; name: string }) {
  return (
    <span className={cn(chip, "gap-1.5")}>
      <span className="shrink-0 text-muted-foreground">{role}</span>
      <span className="font-mono wrap-anywhere">{name}</span>
    </span>
  );
}
