export interface PotSegment {
  /** Part of the whole pot, from 0 to 1. */
  share: number;
  /** Where the label goes below the bar, from 0 to 1, when the segment is too narrow to hold it. */
  calloutAt: number | undefined;
}

/** Room one label needs, as part of the bar's width. */
const LABEL_WIDTH = 0.15;

/** Works out segment sizes, and moves labels of narrow segments below the bar without overlaps. */
export function layOutPot(balances: number[]): PotSegment[] {
  const total = balances.reduce((sum, balance) => sum + balance, 0);
  const shares = balances.map((balance) => (total > 0 ? balance / total : 0));

  const callouts: (number | undefined)[] = [];
  let start = 0;
  let free = 0;
  for (const share of shares) {
    const at = share < LABEL_WIDTH ? Math.max(start, free) : undefined;
    callouts.push(at);
    if (at !== undefined) free = at + LABEL_WIDTH;
    start += share;
  }

  // Pushing labels right may have run past the end, so pull them back from there.
  let limit = 1 - LABEL_WIDTH;
  for (let i = callouts.length - 1; i >= 0; i -= 1) {
    const at = callouts[i];
    if (at === undefined) continue;
    callouts[i] = Math.min(at, limit);
    limit = callouts[i]! - LABEL_WIDTH;
  }

  return shares.map((share, i) => ({ share, calloutAt: callouts[i] }));
}
