import { z } from "zod";

const commentFields = "id body createdAt url author { __typename login }";
export const DISCUSSION_QUERY = `query($owner: String!, $repo: String!, $number: Int!) {
  viewer { login }
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      mergeStateStatus
      threads: reviewThreads(last: 12) {
        totalCount
        nodes {
          id path line originalLine isResolved isOutdated viewerCanReply
          root: comments(first: 1) { nodes { diffHunk } }
          comments(last: 6) { totalCount nodes { ${commentFields} } }
        }
      }
      comments(last: 8) { totalCount nodes { ${commentFields} } }
    }
  }
}`;

export const POST_TARGET_QUERY = `query($owner: String!, $repo: String!, $number: Int!, $thread: ID!, $reply: Boolean!) {
  viewer { login }
  repository(owner: $owner, name: $repo) { pullRequest(number: $number) { id } }
  node(id: $thread) @include(if: $reply) {
    ... on PullRequestReviewThread { viewerCanReply pullRequest { id } }
  }
}`;

export const POST_COMMENT_MUTATION = `mutation($target: ID!, $body: String!) {
  addComment(input: { subjectId: $target, body: $body }) { commentEdge { node { ${commentFields} } } }
}`;

export const POST_REPLY_MUTATION = `mutation($target: ID!, $body: String!) {
  addPullRequestReviewThreadReply(input: { pullRequestReviewThreadId: $target, body: $body }) {
    comment { ${commentFields} }
  }
}`;

const loginSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/i);
const authorSchema = z.object({ login: z.string(), __typename: z.string().optional() }).nullable();
export const prCommentSchema = z.object({
  id: z.string(),
  body: z.string(),
  createdAt: z.string(),
  url: z.string(),
  author: authorSchema,
});
export type PrComment = z.infer<typeof prCommentSchema>;
export const prCommentResultSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("posted"), comment: prCommentSchema }),
  z.object({ state: z.literal("rejected"), message: z.string() }),
  z.object({ state: z.literal("unconfirmed") }),
]);
export type PrCommentResult = z.infer<typeof prCommentResultSchema>;

const commentsSchema = z.object({
  totalCount: z.number(),
  nodes: z.array(prCommentSchema.nullable()).nullable(),
});

const threadFields = z.object({
  id: z.string(),
  path: z.string(),
  line: z.number().nullable(),
  originalLine: z.number().nullable(),
  isResolved: z.boolean(),
  isOutdated: z.boolean(),
  viewerCanReply: z.boolean(),
});

const rawDiscussionSchema = z.object({
  viewer: z.object({ login: loginSchema }),
  repository: z.object({
    pullRequest: z.object({
      mergeStateStatus: z.string().nullable(),
      threads: z.object({
        totalCount: z.number(),
        nodes: z.array(threadFields.extend({
          root: z.object({ nodes: z.array(z.object({ diffHunk: z.string().nullable() }).nullable()).nullable() }),
          comments: commentsSchema,
        }).nullable()).nullable(),
      }),
      comments: commentsSchema,
    }),
  }),
});

const discussionThreadSchema = threadFields.extend({
  diff: z.string(),
  comments: z.array(prCommentSchema),
  commentCount: z.number(),
});
export type PrDiscussionThread = z.infer<typeof discussionThreadSchema>;

export const prDiscussionSchema = z.object({
  viewer: loginSchema,
  mergeState: z.string().nullable(),
  threads: z.array(discussionThreadSchema),
  threadCount: z.number(),
  comments: z.array(prCommentSchema),
  commentCount: z.number(),
});
export type PrDiscussion = z.infer<typeof prDiscussionSchema>;

export const prCommentInputSchema = z.object({
  url: z.string().min(1).max(400),
  viewer: loginSchema,
  threadId: z.string().min(1).max(160).nullable(),
  body: z.string().trim().min(1).max(10_000),
}).strict();
export type PrCommentInput = z.infer<typeof prCommentInputSchema>;

const POST_REPLAY_WINDOW_MS = 120_000;

export function createPrCommentSender(send: (input: PrCommentInput) => Promise<PrCommentResult>) {
  const attempts = new Map<string, { result: Promise<PrCommentResult>; completedAt: number | null }>();
  return (input: PrCommentInput): Promise<PrCommentResult> => {
    const now = Date.now();
    for (const [key, entry] of attempts) {
      if (entry.completedAt !== null && now - entry.completedAt >= POST_REPLAY_WINDOW_MS) attempts.delete(key);
    }
    const key = JSON.stringify([input.url.toLowerCase(), input.viewer.toLowerCase(), input.threadId, input.body]);
    const existing = attempts.get(key);
    if (existing) return existing.result;
    const entry = { result: send(input), completedAt: null as number | null };
    attempts.set(key, entry);
    void entry.result.then(
      (result) => {
        if (result.state === "rejected") attempts.delete(key);
        else entry.completedAt = Date.now();
      },
      () => { attempts.delete(key); },
    );
    return entry.result;
  };
}

export function parseDiscussion(data: unknown): PrDiscussion {
  const { viewer, repository: { pullRequest } } = rawDiscussionSchema.parse(data);
  const { comments, threads } = pullRequest;
  return {
    viewer: viewer.login,
    mergeState: pullRequest.mergeStateStatus,
    threads: (threads.nodes ?? []).flatMap((thread) => {
      if (!thread) return [];
      const { root, comments, ...fields } = thread;
      return [{
        ...fields,
        diff: (root.nodes?.[0]?.diffHunk ?? "").trimEnd().split("\n").filter((line) => !line.startsWith("@@")).slice(-10)
          .map((line) => line.length <= 420 ? line : line.slice(0, 420) + "…").join("\n"),
        comments: (comments.nodes ?? []).filter((comment) => comment !== null),
        commentCount: comments.totalCount,
      }];
    }),
    threadCount: threads.totalCount,
    comments: (comments.nodes ?? []).filter((comment) => comment !== null),
    commentCount: comments.totalCount,
  };
}

const postTargetSchema = z.object({
  viewer: z.object({ login: loginSchema }),
  repository: z.object({ pullRequest: z.object({ id: z.string() }) }),
  node: z.object({
    viewerCanReply: z.boolean(),
    pullRequest: z.object({ id: z.string() }),
  }).nullish(),
});

export function postTarget(data: unknown, viewer: string, threadId: string | null): string {
  const target = postTargetSchema.parse(data);
  if (target.viewer.login.toLowerCase() !== viewer.toLowerCase()) throw new Error("GitHub account changed. Reload the PR and try again.");
  const prId = target.repository.pullRequest.id;
  if (threadId === null) return prId;
  if (target.node?.pullRequest.id !== prId || !target.node.viewerCanReply) {
    throw new Error("This account can’t reply to that discussion in this pull request.");
  }
  return threadId;
}

export function postedComment(data: unknown, reply: boolean): PrComment {
  const schema = reply
    ? z.object({ addPullRequestReviewThreadReply: z.object({ comment: prCommentSchema }) })
        .transform(({ addPullRequestReviewThreadReply }) => addPullRequestReviewThreadReply.comment)
    : z.object({ addComment: z.object({ commentEdge: z.object({ node: prCommentSchema }) }) })
        .transform(({ addComment }) => addComment.commentEdge.node);
  return schema.parse(data);
}
