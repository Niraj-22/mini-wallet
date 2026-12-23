import { expect, it, vi } from 'vitest';
import { createRefresher } from '../../client/src/live/refresher';

function setUp() {
  const loads: { signal: AbortSignal; resolve: (value: string) => void; reject: (error: Error) => void }[] = [];
  const onData = vi.fn();
  const onError = vi.fn();
  const refresher = createRefresher({
    load: (signal) =>
      new Promise<string>((resolve, reject) => {
        loads.push({ signal, resolve, reject });
      }),
    onData,
    onError,
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  return { loads, onData, onError, refresher, settle };
}

it('finishes the running load during a burst, then loads once more', async () => {
  const { loads, onData, refresher, settle } = setUp();
  for (let i = 0; i < 20; i += 1) refresher.request();
  expect(loads).toHaveLength(1);
  expect(loads[0]!.signal.aborted).toBe(false);
  loads[0]!.resolve('first');
  await settle();
  expect(onData).toHaveBeenCalledWith('first');
  expect(loads).toHaveLength(2);
  loads[1]!.resolve('second');
  await settle();
  expect(onData).toHaveBeenLastCalledWith('second');
  expect(loads).toHaveLength(2);
});

it('aborts and ignores the running load when a refresh is urgent', async () => {
  const { loads, onData, refresher, settle } = setUp();
  refresher.request();
  refresher.requestNow();
  expect(loads[0]!.signal.aborted).toBe(true);
  loads[1]!.resolve('new');
  loads[0]!.resolve('old');
  await settle();
  expect(onData.mock.calls).toEqual([['new']]);
});

it('does not queue a poll behind a running load', async () => {
  const { loads, refresher, settle } = setUp();
  refresher.poll();
  refresher.poll();
  loads[0]!.resolve('x');
  await settle();
  expect(loads).toHaveLength(1);
});

it('reports a failure and can load again', async () => {
  const { loads, onError, refresher, settle } = setUp();
  refresher.request();
  loads[0]!.reject(new Error('down'));
  await settle();
  expect(onError).toHaveBeenCalledOnce();
  refresher.poll();
  expect(loads).toHaveLength(2);
});

it('stays silent once disposed', async () => {
  const { loads, onData, onError, refresher, settle } = setUp();
  refresher.request();
  refresher.request();
  refresher.dispose();
  expect(loads[0]!.signal.aborted).toBe(true);
  loads[0]!.reject(new Error('aborted'));
  await settle();
  refresher.requestNow();
  expect(loads).toHaveLength(1);
  expect(onData).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
});
