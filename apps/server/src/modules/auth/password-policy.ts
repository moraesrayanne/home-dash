/** Minimum length: a long passphrase is the whole rule (no symbol or digit requirements). */
export const MIN_PASSWORD_LENGTH = 12;
/** Upper bound so a huge input cannot be used to burn CPU and memory in the hasher. */
export const MAX_PASSWORD_LENGTH = 256;

export type PasswordProblem = 'too-short' | 'too-long' | 'blank';

/** Counts characters, not UTF-16 units, so an emoji or accent is one character. */
const lengthOf = (value: string): number => [...value].length;

/** Returns the problem with the password, or undefined when it is acceptable. */
export function checkPasswordStrength(password: string): PasswordProblem | undefined {
  if (password.trim() === '') return 'blank';
  const length = lengthOf(password);
  if (length < MIN_PASSWORD_LENGTH) return 'too-short';
  if (length > MAX_PASSWORD_LENGTH) return 'too-long';
  return undefined;
}

export const describePasswordProblem = (problem: PasswordProblem): string =>
  problem === 'too-long'
    ? `The password must have at most ${MAX_PASSWORD_LENGTH} characters.`
    : problem === 'blank'
      ? 'The password cannot be blank.'
      : `The password must have at least ${MIN_PASSWORD_LENGTH} characters.`;
