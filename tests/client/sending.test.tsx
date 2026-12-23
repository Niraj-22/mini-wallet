import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { apiError, type FakeBackend } from './support/fakeBackend';
import {
  actingAs, advance, amountField, balances, fillForm, form, loaded, renderApp, resetBrowser, sendButton, setUpBrowser,
  transactions,
} from './support/renderApp';

let backend: FakeBackend;
beforeEach(() => {
  backend = setUpBrowser('/?user=u1');
});
afterEach(resetBrowser);

const networkError = () => Promise.reject(new TypeError('Failed to fetch'));
const retryButton = () => screen.findByRole('button', { name: 'Retry transfer' });

describe('sending money', () => {
  it('sends, confirms, and refreshes balances and history at once', async () => {
    const { user } = renderApp();
    await loaded();
    await fillForm(user, 'Ravi', '250');
    expect(sendButton()).toHaveAccessibleName('Send ₹250.00');
    await user.click(sendButton());

    expect(await screen.findByText('Sent ₹250.00 to Ravi')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Sent ₹250.00 to Ravi');
    const row = await transactions().findByRole('listitem');
    expect(row).toHaveTextContent('Sent to Ravi');
    expect(row).toHaveTextContent('−₹250.00');
    expect(balances().getAllByRole('listitem')[0]).toHaveTextContent('₹750.00');
    expect(backend.posts).toEqual([
      { key: expect.any(String), body: { fromUserId: 'u1', toUserId: 'u2', amount: 250 } },
    ]);
    expect(amountField()).toHaveValue('');
    expect(sessionStorage).toHaveLength(0);
  });

  it('offers everyone except the sender as receiver', async () => {
    renderApp();
    await loaded();
    expect(form().getByRole('radiogroup', { name: 'To' })).toBeInTheDocument();
    expect(form().getAllByRole('radio')).toHaveLength(3);
    expect(form().queryByRole('radio', { name: 'Asha' })).not.toBeInTheDocument();
  });

  it('sends once when submitted twice in the same tick', async () => {
    const { user } = renderApp();
    await loaded();
    await fillForm(user, 'Ravi', '10');
    const element = screen.getByRole('form', { name: 'Send money' });
    await act(async () => {
      fireEvent.submit(element);
      fireEvent.submit(element);
    });
    await advance(50);
    expect(backend.posts).toHaveLength(1);
  });

  it('treats a double click as one send, without a stray error', async () => {
    const { user } = renderApp();
    await loaded();
    await fillForm(user, 'Ravi', '10');
    await user.dblClick(sendButton());
    await advance(50);
    expect(backend.posts).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores the second click of a double click when the reply arrives between the two', async () => {
    const { user } = renderApp();
    await loaded();
    await fillForm(user, 'Ravi', '10');
    await user.click(sendButton());
    await screen.findByText('Sent ₹10.00 to Ravi');
    fireEvent.click(sendButton(), { detail: 2 });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('asks for a receiver, then an amount, and focuses the problem', async () => {
    const { user } = renderApp();
    await loaded();
    await user.click(sendButton());
    expect(screen.getByRole('alert')).toHaveTextContent('Choose who to send money to');
    await user.click(form().getByRole('radio', { name: 'Meena' }));
    await user.click(sendButton());
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an amount');
    expect(amountField()).toHaveFocus();
    expect(amountField()).toBeInvalid();
    expect(amountField()).toHaveAccessibleDescription('Enter an amount');
    expect(backend.posts).toHaveLength(0);
  });

  it('flags an amount above the balance while typing', async () => {
    const { user } = renderApp();
    await loaded();
    await fillForm(user, 'Ravi', '1000.01');
    expect(screen.getByRole('alert')).toHaveTextContent('You can send up to ₹1,000.00');
  });

  it('shows the server message on rejection and uses a new key next time', async () => {
    const { user } = renderApp();
    await loaded();
    await fillForm(user, 'Ravi', '900');
    backend.nextTransferReply = () => apiError(422, 'INSUFFICIENT_BALANCE', 'Asha does not have enough money.');
    await user.click(sendButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Asha does not have enough money.');
    expect(amountField()).toHaveValue('900');
    expect(sessionStorage).toHaveLength(0);

    await user.type(amountField(), '{Backspace}');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(sendButton());
    await screen.findByText('Sent ₹90.00 to Ravi');
    expect(backend.posts[1]!.key).not.toBe(backend.posts[0]!.key);
  });

  it('saves the attempt before the request leaves', async () => {
    const { user } = renderApp();
    await loaded();
    await fillForm(user, 'Ravi', '5');
    let savedItems = 0;
    backend.nextTransferReply = () => {
      savedItems = sessionStorage.length;
      return apiError(422, 'INSUFFICIENT_BALANCE', 'No');
    };
    await user.click(sendButton());
    await screen.findByRole('alert');
    expect(savedItems).toBe(1);
  });
});

describe('when no definite answer arrives', () => {
  async function loseReply() {
    const view = renderApp();
    await loaded();
    await fillForm(view.user, 'Ravi', '250');
    backend.nextTransferReply = networkError;
    await view.user.click(sendButton());
    await retryButton();
    return view;
  }

  it('locks the form and the acting user', async () => {
    await loseReply();
    expect(screen.getByRole('alert')).toHaveTextContent("couldn't confirm");
    expect(amountField()).toBeDisabled();
    expect(amountField()).toHaveValue('250');
    expect(form().getByRole('radio', { name: 'Ravi' })).toBeDisabled();
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    expect(actingAs()).toBeDisabled();
    fireEvent.submit(screen.getByRole('form', { name: 'Send money' }));
    expect(backend.posts).toHaveLength(1);
  });

  it('retries with the same key and body, then unlocks', async () => {
    const { user } = await loseReply();
    await user.click(await retryButton());
    await screen.findByText('Sent ₹250.00 to Ravi');
    expect(backend.posts).toHaveLength(2);
    expect(backend.posts[1]).toEqual(backend.posts[0]);
    expect(actingAs()).toBeEnabled();
    expect(amountField()).toBeEnabled();
    expect(sessionStorage).toHaveLength(0);
  });

  it('stays locked when the retry is lost too', async () => {
    const { user } = await loseReply();
    backend.nextTransferReply = networkError;
    await user.click(await retryButton());
    await retryButton();
    expect(actingAs()).toBeDisabled();
    expect(sessionStorage).toHaveLength(1);
  });

  it('survives a reload and acts as the sender, whatever the URL says', async () => {
    const { unmount } = await loseReply();
    unmount();
    window.history.replaceState(null, '', '/?user=u3');
    const { user } = renderApp();
    await loaded();
    expect(actingAs()).toHaveValue('u1');
    expect(actingAs()).toBeDisabled();
    expect(window.location.search).toBe('?user=u1');
    expect(amountField()).toHaveValue('250');
    await user.click(await retryButton());
    await screen.findByText('Sent ₹250.00 to Ravi');
    expect(backend.posts[1]).toEqual(backend.posts[0]);
  });

  it('ignores a damaged saved attempt', async () => {
    const { unmount } = await loseReply();
    unmount();
    sessionStorage.setItem(sessionStorage.key(0)!, '{"key":');
    renderApp();
    await loaded();
    expect(actingAs()).toBeEnabled();
  });
});
