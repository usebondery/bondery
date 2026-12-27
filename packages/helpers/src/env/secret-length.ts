/** The shortest secret that Bondery accepts from an operator. */
export const MIN_SECRET_LENGTH = 32;

/**
 * Fails when a secret is missing or too short to be safe.
 *
 * A short secret can be guessed offline. Any user can test guesses of the webapp session secret
 * against their own cookie, and a copy of the database does the same for the OAuth client secret.
 *
 * The message never contains the value or its length.
 *
 * @param name - The environment variable, so the operator knows which one to replace.
 * @param value - The configured secret. Spaces at both ends do not count.
 */
export function assertSecretLength(name: string, value: string | undefined): void {
  if ((value?.trim().length ?? 0) >= MIN_SECRET_LENGTH) {
    return;
  }

  throw new Error(
    `${name} must have at least ${MIN_SECRET_LENGTH} characters. Create a new value with: openssl rand -hex 32`,
  );
}
