import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from '../../../client/src/app/App';
import { FakeBackend } from './fakeBackend';
import { FakeEventSource } from './fakeEventSource';

/** Installs fake network and timers. Call in `beforeEach`; undo with `resetBrowser`. */
export function setUpBrowser(url = '/'): FakeBackend {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const backend = new FakeBackend();
  FakeEventSource.instances = [];
  vi.stubGlobal('fetch', backend.fetch);
  vi.stubGlobal('EventSource', FakeEventSource);
  sessionStorage.clear();
  window.history.replaceState(null, '', url);
  setVisibility('visible');
  return backend;
}

export function resetBrowser() {
  vi.useRealTimers();
  vi.unstubAllGlobals();
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  document.dispatchEvent(new Event('visibilitychange'));
}

export const changeVisibility = (state: DocumentVisibilityState) => act(async () => setVisibility(state));

export const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

export const emit = (action: (source: FakeEventSource) => void) =>
  act(async () => {
    action(FakeEventSource.latest);
    await vi.advanceTimersByTimeAsync(0);
  });

export function renderApp() {
  const view = render(<App />);
  return { ...view, user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }) };
}

export const balances = () => within(screen.getByRole('region', { name: 'Balances' }));
export const transactions = () => within(screen.getByRole('region', { name: 'Transactions' }));
export const form = () => within(screen.getByRole('form', { name: 'Send money' }));
export const actingAs = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Acting as' });
export const amountField = () => form().getByRole<HTMLInputElement>('textbox', { name: 'Amount' });
export const sendButton = () => form().getByRole('button', { name: /^Send/ });
export const loaded = () => balances().findAllByRole('listitem');

export async function fillForm(user: ReturnType<typeof userEvent.setup>, receiver: string, amount: string) {
  await user.click(form().getByRole('radio', { name: receiver }));
  await user.clear(amountField());
  await user.type(amountField(), amount);
}
