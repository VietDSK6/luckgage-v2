export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Mirrors the server rule for display names: 1–80 characters after trimming. */
export function validateDisplayName(value: string): 'length' | null {
  const length = value.trim().length;
  return length >= 1 && length <= 80 ? null : 'length';
}

/** Mirrors the server rules so the form can explain a mistake before a request is sent. */
export function validateNewPassword(current: string, next: string): 'length' | 'unchanged' | null {
  if (next.length < PASSWORD_MIN_LENGTH || next.length > PASSWORD_MAX_LENGTH) return 'length';
  if (next === current) return 'unchanged';
  return null;
}
