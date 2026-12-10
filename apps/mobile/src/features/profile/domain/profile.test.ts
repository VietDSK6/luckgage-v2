import { validateDisplayName, validateNewPassword } from './profile';

describe('profile validation', () => {
  test('accepts trimmed display names of 1 to 80 characters', () => {
    expect(validateDisplayName('  Minh  ')).toBeNull();
    expect(validateDisplayName('   ')).toBe('length');
    expect(validateDisplayName('a'.repeat(81))).toBe('length');
  });

  test('requires a new password of 10 to 128 characters that differs from the current one', () => {
    expect(validateNewPassword('old-password', 'short')).toBe('length');
    expect(validateNewPassword('old-password', 'x'.repeat(129))).toBe('length');
    expect(validateNewPassword('same-password', 'same-password')).toBe('unchanged');
    expect(validateNewPassword('old-password', 'a-new-password')).toBeNull();
  });
});
