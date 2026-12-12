const ADMIN_KEY = 'axi_admin_token';

function readAdminToken() {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage.getItem(ADMIN_KEY) || window.sessionStorage.getItem(ADMIN_KEY); }
  catch { return null; }
}

/** Customer authentication is an HttpOnly same-origin cookie. Never expose it to JavaScript. */
export async function authHeaders(extra: Record<string, string> = {}) {
  const adminToken = readAdminToken();
  return adminToken ? { ...extra, Authorization: `Bearer ${adminToken}` } : { ...extra };
}

/** The separate admin application continues to use its own administrator token. */
export function adminAuthHeaders(extra: Record<string, string> = {}) {
  const token = readAdminToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}
