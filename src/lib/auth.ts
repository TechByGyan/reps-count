/**
 * Username login on top of Supabase.
 *
 * Supabase accounts are keyed by email, so each username is turned into a
 * private, never-emailed address like `gyan.singh@users.repcount.app`
 * (a space becomes a dot). Email confirmation is switched off in Supabase,
 * so nothing is ever sent there.
 *
 * Usernames are shown in CAPITALS but capitals don't matter when logging in:
 * "GYAN SINGH", "Gyan Singh" and "gyan  singh" are the same account.
 */
const LOGIN_DOMAIN = 'users.repcount.app';

export const USERNAME_RULE = '3–20 characters: letters, numbers, _ or spaces';
export const PASSWORD_MIN = 8;

/** Lower case, no spaces at the ends, and single spaces between words. */
export function normaliseUsername(raw: string) {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** How a username is shown on screen: in capitals. */
export function displayUsername(raw: string) {
  return raw.toUpperCase();
}

export function usernameError(raw: string): string | undefined {
  const u = normaliseUsername(raw);
  if (!u) return 'Enter a username';
  if (/[^a-z0-9_ ]/.test(u)) return 'Only letters, numbers, _ and spaces';
  if (u.length < 3 || u.length > 20) return USERNAME_RULE;
  return undefined;
}

export function passwordError(pw: string): string | undefined {
  if (!pw) return 'Enter a password';
  if (pw.length < PASSWORD_MIN) return `At least ${PASSWORD_MIN} characters`;
  return undefined;
}

export function usernameToEmail(raw: string) {
  return `${normaliseUsername(raw).replace(/ /g, '.')}@${LOGIN_DOMAIN}`;
}

/** Turn Supabase's technical errors into plain English. */
export function friendlyAuthError(message: string, mode: 'signin' | 'signup'): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Wrong username or password.';
  if (m.includes('already registered') || m.includes('already exists') || m.includes('database error saving new user'))
    return 'That username is taken. Try another one.';
  if (m.includes('email not confirmed'))
    return 'Account needs confirming. Turn off "Confirm email" in Supabase (see setup guide).';
  if (m.includes('signups not allowed')) return 'New sign-ups are switched off in Supabase.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many tries. Wait a minute and try again.';
  if (m.includes('network') || m.includes('fetch')) return 'No connection. Check your internet and try again.';
  if (m.includes('password')) return message;
  return mode === 'signin' ? 'Could not sign in. Please try again.' : 'Could not create the account. Please try again.';
}
