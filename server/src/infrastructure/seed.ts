import type { User } from '../domain/user.ts';

const OPENING_BALANCE_PAISE = 100_000;

export function seedUsers(): User[] {
  return [
    { id: 'u1', name: 'Asha', balancePaise: OPENING_BALANCE_PAISE },
    { id: 'u2', name: 'Ravi', balancePaise: OPENING_BALANCE_PAISE },
    { id: 'u3', name: 'Meena', balancePaise: OPENING_BALANCE_PAISE },
    { id: 'u4', name: 'Kiran', balancePaise: OPENING_BALANCE_PAISE },
  ];
}
