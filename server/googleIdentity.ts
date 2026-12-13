export type GoogleIdentityLinkDecision = 'create' | 'sign_in' | 'link' | 'link_required';

export function decideGoogleIdentityLink(
  user: { google_subject?: string | null; password_hash?: string | null } | null,
  googleSubject: string,
): GoogleIdentityLinkDecision {
  if (!user) return 'create';
  if (user.google_subject) return user.google_subject === googleSubject ? 'sign_in' : 'link_required';
  if (user.password_hash) return 'link_required';
  return 'link';
}
