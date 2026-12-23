import type { TransactionDto, TransferDto, TransferRequestDto, UserDto } from '@shared/contracts';
import { vi } from 'vitest';

export interface SentTransfer {
  key: string | null;
  body: TransferRequestDto;
}

type Reply = () => Response | Promise<Response>;

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const apiError = (status: number, code: string, message: string) =>
  json({ error: { code, message } }, status);

/** A small in-memory wallet behind a fake `fetch`. `nextTransferReply` and `readReply` override one side. */
export class FakeBackend {
  users: UserDto[] = [
    { id: 'u1', name: 'Asha', balance: 1000 },
    { id: 'u2', name: 'Ravi', balance: 1000 },
    { id: 'u3', name: 'Meena', balance: 1000 },
    { id: 'u4', name: 'Kiran', balance: 1000 },
  ];
  transfers: TransferDto[] = [];
  posts: SentTransfer[] = [];
  reads: string[] = [];
  nextTransferReply: Reply | undefined;
  /** Return undefined to fall through to the normal reply. */
  readReply: ((path: string) => Response | Promise<Response> | undefined) | undefined;

  readonly fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const path = String(input);
    const work = init.method === 'POST' ? this.receive(init) : this.read(path);
    return abortable(work, init.signal);
  });

  /** Moves money as if another tab had done it. */
  transfer(fromUserId: string, toUserId: string, amount: number): TransferDto {
    this.users = this.users.map((user) => {
      const change = (user.id === toUserId ? amount : 0) - (user.id === fromUserId ? amount : 0);
      return { ...user, balance: Math.round((user.balance + change) * 100) / 100 };
    });
    const transfer = {
      id: `t${this.transfers.length + 1}`,
      fromUserId,
      toUserId,
      amount,
      createdAt: new Date().toISOString(),
    };
    this.transfers = [transfer, ...this.transfers];
    return transfer;
  }

  private async receive(init: RequestInit): Promise<Response> {
    const body = JSON.parse(String(init.body)) as TransferRequestDto;
    this.posts.push({ key: new Headers(init.headers).get('Idempotency-Key'), body });
    const reply = this.nextTransferReply;
    this.nextTransferReply = undefined;
    return reply ? reply() : json(this.transfer(body.fromUserId, body.toUserId, body.amount), 201);
  }

  private async read(path: string): Promise<Response> {
    this.reads.push(path);
    const override = this.readReply?.(path);
    if (override) return override;
    if (path === '/api/users') return json(this.users);
    const userId = path.split('/')[3];
    const transactions: TransactionDto[] = this.transfers
      .filter((t) => t.fromUserId === userId || t.toUserId === userId)
      .map((t) => ({ ...t, type: t.fromUserId === userId ? 'sent' : 'received' }));
    return json(transactions);
  }
}

function abortable<T>(work: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  return new Promise((resolve, reject) => {
    signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    work.then(resolve, reject);
  });
}
