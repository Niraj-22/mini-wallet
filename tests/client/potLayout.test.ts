import { describe, expect, it } from 'vitest';
import { layOutPot } from '../../client/src/features/balances/potLayout';

const calloutsOf = (balances: number[]) => layOutPot(balances).map((s) => s.calloutAt);

describe('layOutPot', () => {
  it('gives each balance its share of the total', () => {
    expect(layOutPot([750, 1250, 1000, 1000]).map((s) => s.share)).toEqual([0.1875, 0.3125, 0.25, 0.25]);
  });

  it('keeps labels inside segments that have room', () => {
    expect(calloutsOf([1000, 1000, 1000, 1000])).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('moves the label of a narrow segment below the bar, at its start', () => {
    expect(calloutsOf([1900, 100, 1000, 1000])).toEqual([undefined, 0.475, undefined, undefined]);
  });

  it.each([
    [[4000, 0, 0, 0]],
    [[0, 0, 0, 4000]],
    [[0, 4000, 0, 0]],
    [[3970, 10, 10, 10]],
    [[10, 10, 3970, 10]],
  ])('never overlaps labels or pushes them off the bar for %j', (balances) => {
    const callouts = calloutsOf(balances).filter((at) => at !== undefined);
    expect(callouts).toHaveLength(3);
    callouts.forEach((at, i) => {
      expect(at).toBeGreaterThanOrEqual(0);
      expect(at).toBeLessThanOrEqual(0.85 + 1e-9);
      if (i > 0) expect(at - callouts[i - 1]!).toBeGreaterThanOrEqual(0.15 - 1e-9);
    });
  });

  it('copes with an empty pot', () => {
    expect(layOutPot([0, 0, 0, 0]).map((s) => s.share)).toEqual([0, 0, 0, 0]);
  });
});
