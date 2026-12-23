import type { TransactionDto, TransferDto, UserDto } from '../../../shared/contracts.ts';
import { paiseToRupees } from '../domain/money.ts';
import type { Transfer } from '../domain/transfer.ts';
import type { User } from '../domain/user.ts';

export function presentUser({ id, name, balancePaise }: User): UserDto {
  return { id, name, balance: paiseToRupees(balancePaise) };
}

export function presentTransfer({ id, fromUserId, toUserId, amountPaise, createdAt }: Transfer): TransferDto {
  return { id, fromUserId, toUserId, amount: paiseToRupees(amountPaise), createdAt };
}

export function presentTransaction(transfer: Transfer, userId: string): TransactionDto {
  return { ...presentTransfer(transfer), type: transfer.fromUserId === userId ? 'sent' : 'received' };
}
