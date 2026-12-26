import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { apiError, json, type FakeBackend } from './support/fakeBackend';
import { FakeEventSource } from './support/fakeEventSource';
import {
  actingAs, advance, balances, changeVisibility, emit, loaded, renderApp, resetBrowser, setUpBrowser, transactions,
} from './support/renderApp';

let backend: FakeBackend;
beforeEach(() => {
  backend = setUpBrowser('/?user=u1');
});
afterEach(resetBrowser);

const status = () => screen.getByRole('status');
const userReads = () => backend.reads.filter((path) => path === '/api/users').length;

async function renderLive() {
  const view = renderApp();
  await loaded();
  await emit((source) => source.open());
  return view;
}

describe('acting user', () => {
  it.each(['/', '/?user=u9', '/?user=__proto__'])('falls back to Asha for %s', async (url) => {
    window.history.replaceState(null, '', url);
    renderApp();
    await loaded();
    expect(actingAs()).toHaveValue('u1');
  });

  it('comes from the URL, and changes replace it without adding history', async () => {
    window.history.replaceState(null, '', '/?user=u2&x=1');
    const before = window.history.length;
    const { user } = renderApp();
    await loaded();
    expect(actingAs()).toHaveValue('u2');
    await user.selectOptions(actingAs(), 'Meena');
    expect(new URLSearchParams(window.location.search).get('user')).toBe('u3');
    expect(new URLSearchParams(window.location.search).get('x')).toBe('1');
    expect(window.history.length).toBe(before);
  });

  it('ignores a late response for the previous user', async () => {
    backend.transfer('u1', 'u2', 11);
    const { user } = await renderLive();
    let release = () => {};
    backend.readReply = (path) =>
      path.includes('u1')
        ? new Promise((resolve) => {
            release = () => resolve(json([{ ...backend.transfers[0], type: 'sent' }]));
          })
        : undefined;
    await emit((source) => source.change());
    await user.selectOptions(actingAs(), 'Kiran');
    expect(await transactions().findByText('No transfers yet')).toBeInTheDocument();
    await act(async () => release());
    expect(transactions().getByText('No transfers yet')).toBeInTheDocument();
    expect(transactions().queryByRole('listitem')).not.toBeInTheDocument();
  });
});

describe('first load', () => {
  it('shows all balances in order, with their total', async () => {
    backend.transfer('u1', 'u2', 0.1);
    renderApp();
    const items = await loaded();
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/Asha.*₹999\.90/),
      expect.stringMatching(/Ravi.*₹1,000\.10/),
      expect.stringMatching(/Meena.*₹1,000\.00/),
      expect.stringMatching(/Kiran.*₹1,000\.00/),
    ]);
    expect(balances().getByText('₹4,000.00')).toBeInTheDocument();
  });

  it('offers a retry when it fails', async () => {
    backend.readReply = () => apiError(500, 'INTERNAL_ERROR', 'Oops');
    const { user } = renderApp();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    backend.readReply = undefined;
    await user.click(retry);
    await loaded();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});

describe('live updates', () => {
  it('refetches on a changed event', async () => {
    await renderLive();
    backend.transfer('u2', 'u1', 40);
    await emit((source) => source.change());
    expect(balances().getAllByRole('listitem')[0]).toHaveTextContent('₹1,040.00');
    expect(transactions().getByRole('listitem')).toHaveTextContent('Received from Ravi');
    expect(transactions().getByRole('listitem')).toHaveTextContent('+₹40.00');
  });

  it('does not poll while the stream is open', async () => {
    await renderLive();
    const before = userReads();
    await advance(10_000);
    expect(userReads()).toBe(before);
  });

  it('polls every 2 seconds while the stream is down, and refetches when it opens', async () => {
    renderApp();
    await loaded();
    backend.transfer('u2', 'u1', 40);
    await advance(2_100);
    expect(balances().getAllByRole('listitem')[0]).toHaveTextContent('₹1,040.00');
    const before = userReads();
    await emit((source) => source.open());
    expect(userReads()).toBe(before + 1);
  });

  it('closes the stream and polls while hidden, then catches up when visible', async () => {
    await renderLive();
    const first = FakeEventSource.latest;
    await changeVisibility('hidden');
    expect(first.readyState).toBe(FakeEventSource.CLOSED);
    const before = userReads();
    await advance(2_100);
    expect(userReads()).toBe(before + 1);
    await changeVisibility('visible');
    expect(userReads()).toBe(before + 2);
    expect(FakeEventSource.latest).not.toBe(first);
  });

  it('stops polling after 10 hidden minutes, and catches up when visible', async () => {
    await renderLive();
    await changeVisibility('hidden');
    await advance(9 * 60_000);
    const stillPolling = userReads();
    await advance(4_100);
    expect(userReads()).toBeGreaterThan(stillPolling);

    await advance(60_000);
    const paused = userReads();
    await advance(5 * 60_000);
    expect(userReads()).toBe(paused);

    await changeVisibility('visible');
    expect(userReads()).toBe(paused + 1);
    await changeVisibility('hidden');
    await advance(2_100);
    expect(userReads()).toBe(paused + 2);
  });

  it('recreates a stream that was refused', async () => {
    await renderLive();
    const first = FakeEventSource.latest;
    await emit((source) => source.fail('refused'));
    await advance(2_100);
    expect(FakeEventSource.latest).not.toBe(first);
    await emit((source) => source.open());
    expect(screen.getByText('Live')).toBeInTheDocument();
  });

  it('leaves a dropped stream to reconnect by itself', async () => {
    await renderLive();
    await emit((source) => source.fail('dropped'));
    await advance(5_000);
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it('keeps the last data on screen while reconnecting', async () => {
    await renderLive();
    backend.readReply = () => Promise.reject(new TypeError('Failed to fetch'));
    await emit((source) => source.fail('dropped'));
    await advance(2_100);
    expect(screen.getByText('Reconnecting')).toBeInTheDocument();
    expect(balances().getAllByRole('listitem')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('tries again when a refresh fails although the stream is open', async () => {
    await renderLive();
    backend.transfer('u2', 'u1', 40);
    backend.readReply = () => apiError(500, 'INTERNAL_ERROR', 'Oops');
    await emit((source) => source.change());
    backend.readReply = undefined;
    await advance(2_100);
    expect(balances().getAllByRole('listitem')[0]).toHaveTextContent('₹1,040.00');
  });

  it('closes the stream on unmount', async () => {
    const { unmount } = await renderLive();
    unmount();
    expect(FakeEventSource.latest.readyState).toBe(FakeEventSource.CLOSED);
  });
});

describe('received money', () => {
  it('announces new money once, then clears the message', async () => {
    await renderLive();
    backend.transfer('u2', 'u1', 250);
    await emit((source) => source.change());
    expect(status()).toHaveTextContent('Ravi sent you ₹250.00');
    await emit((source) => source.change());
    expect(screen.getAllByText('Ravi sent you ₹250.00')).toHaveLength(1);
    await advance(7_000);
    expect(status()).toBeEmptyDOMElement();
  });

  it('shows at most the two newest messages', async () => {
    await renderLive();
    backend.transfer('u2', 'u1', 1);
    backend.transfer('u3', 'u1', 2);
    backend.transfer('u4', 'u1', 3);
    await emit((source) => source.change());
    expect(status()).toHaveTextContent(/^\S*Meena sent you ₹2\.00\S*Kiran sent you ₹3\.00$/);
  });

  it('stays quiet about history that was already there', async () => {
    backend.transfer('u2', 'u1', 250);
    backend.transfer('u1', 'u3', 20);
    const { user } = await renderLive();
    expect(status()).toBeEmptyDOMElement();
    await user.selectOptions(actingAs(), 'Meena');
    await transactions().findByText('Received from Asha');
    await user.selectOptions(actingAs(), 'Asha');
    await transactions().findByText('Received from Ravi');
    expect(status()).toBeEmptyDOMElement();
  });
});
