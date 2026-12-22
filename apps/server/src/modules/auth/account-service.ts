import type { AccountStore, PasswordHasher } from './ports.js';
import { checkPasswordStrength, describePasswordProblem } from './password-policy.js';

/** A rule of the account was broken (weak password, account already exists...). Safe to show. */
export class AccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccountError';
  }
}

export class AccountService {
  constructor(
    private readonly store: AccountStore,
    private readonly hasher: PasswordHasher,
  ) {}

  /** Creates the single account. Fails if it already exists (use `resetPassword`). */
  async createAccount(password: string): Promise<void> {
    if (this.store.hasAccount()) {
      throw new AccountError(
        'The account already exists. Use reset-password to change the password.',
      );
    }
    this.store.setPasswordHash(await this.hashChecked(password));
  }

  /** Changes the password and ends every active session, so an old login cannot outlive it. */
  async resetPassword(password: string): Promise<{ sessionsClosed: number }> {
    if (!this.store.hasAccount()) {
      throw new AccountError('There is no account yet. Use create-user first.');
    }
    this.store.setPasswordHash(await this.hashChecked(password));
    return { sessionsClosed: this.store.deleteAllSessions() };
  }

  /** True when the password matches the account. False if there is no account. */
  async verifyPassword(password: string): Promise<boolean> {
    const stored = this.store.getPasswordHash();
    return stored !== undefined && this.hasher.verify(password, stored);
  }

  private async hashChecked(password: string): Promise<string> {
    const problem = checkPasswordStrength(password);
    if (problem) throw new AccountError(describePasswordProblem(problem));
    return this.hasher.hash(password);
  }
}
