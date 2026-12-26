import { Router } from 'express';
import type { ListTransactions } from '../../application/listTransactions.ts';
import type { ListUsers } from '../../application/listUsers.ts';
import { presentTransaction, presentUser } from '../presenters.ts';

export function usersRouter(listUsers: ListUsers, listTransactions: ListTransactions): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json((await listUsers.execute()).map(presentUser));
  });

  router.get('/:id/transactions', async (req, res) => {
    const { id } = req.params;
    res.json((await listTransactions.execute(id)).map((transfer) => presentTransaction(transfer, id)));
  });

  return router;
}
