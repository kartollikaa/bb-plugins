export const DIFF_SEGMENTS = 5;

/** GitHub's five-block bar: additions first, each non-zero side keeps at least one block. */
export function diffSegments(additions: number, deletions: number): { added: number; deleted: number } {
  const total = additions + deletions;
  if (total === 0) return { added: 0, deleted: 0 };
  let added = Math.round((DIFF_SEGMENTS * additions) / total);
  if (additions > 0 && added === 0) added = 1;
  if (deletions > 0 && added === DIFF_SEGMENTS) added = DIFF_SEGMENTS - 1;
  return { added, deleted: DIFF_SEGMENTS - added };
}
