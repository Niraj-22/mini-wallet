import type { AccountStore } from '../application/ports.ts';
import type { User } from '../domain/user.ts';

export class InMemoryAccountStore implements AccountStore {
  private readonly users: Map<string, User>;

  constructor(users: User[]) {
    this.users = new Map(users.map((user) => [user.id, user]));
  }

  list(): User[] {
    return [...this.users.values()];
  }

  find(id: string): User | undefined {
    return this.users.get(id);
  }

  save(...users: User[]): void {
    for (const user of users) this.users.set(user.id, user);
  }
}
