import { describe, expect, it } from 'vitest';
import { decideGoogleIdentityLink } from './googleIdentity';

describe('Google identity linking policy', () => {
  it('creates a new account when no email account exists', () => {
    expect(decideGoogleIdentityLink(null, 'google-sub')).toBe('create');
  });
  it('allows sign-in with the already linked Google subject', () => {
    expect(decideGoogleIdentityLink({ google_subject: 'google-sub', password_hash: 'hash' }, 'google-sub')).toBe('sign_in');
  });
  it('rejects a different Google subject for an already linked account', () => {
    expect(decideGoogleIdentityLink({ google_subject: 'other-sub' }, 'google-sub')).toBe('link_required');
  });
  it('requires an explicit account-security linking step for an existing password account', () => {
    expect(decideGoogleIdentityLink({ password_hash: 'scrypt-hash' }, 'google-sub')).toBe('link_required');
  });
  it('allows linking a legacy account that has no password credential', () => {
    expect(decideGoogleIdentityLink({ password_hash: null, google_subject: null }, 'google-sub')).toBe('link');
  });
});
