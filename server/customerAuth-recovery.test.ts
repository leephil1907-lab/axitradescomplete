import { describe, expect, it } from 'vitest';
import { isValidPasswordResetCode } from './customerAuth';

describe('password recovery code input validation', () => {
  it('accepts exactly six ASCII digits, including leading zeroes', () => {
    expect(isValidPasswordResetCode('000042')).toBe(true);
    expect(isValidPasswordResetCode('123456')).toBe(true);
  });

  it('rejects short, long, non-digit, and non-string input rather than silently transforming it', () => {
    expect(isValidPasswordResetCode('12345')).toBe(false);
    expect(isValidPasswordResetCode('1234567')).toBe(false);
    expect(isValidPasswordResetCode('12a456')).toBe(false);
    expect(isValidPasswordResetCode('\\D12345')).toBe(false);
    expect(isValidPasswordResetCode(123456)).toBe(false);
  });
});
