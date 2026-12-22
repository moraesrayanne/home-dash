import { randomBytes } from 'node:crypto';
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

  /**
   * True when the password matches the account. False if there is no account; that case still
   * pays for one hash check, so the time taken does not reveal whether an account exists.
   */
  async verifyPassword(password: string): Promise<boolean> {
    const stored = this.store.getPasswordHash();
    if (stored === undefined) {
      await this.hasher.verify(password, await this.decoyHash());
      return false;
    }
    return this.hasher.verify(password, stored);
  }

  private decoy: Promise<string> | undefined;

  private decoyHash(): Promise<string> {
    this.decoy ??= this.hasher.hash(randomBytes(16).toString('hex'));
    return this.decoy;
  }

  private async hashChecked(password: string): Promise<string> {
    const problem = checkPasswordStrength(password);
    if (problem) throw new AccountError(describePasswordProblem(problem));
    return this.hasher.hash(password);
  }
}
