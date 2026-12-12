import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

// Run only against a disposable, isolated HTTPS staging environment.
// No Firebase endpoints, service accounts, or production accounts are used.
const { ACCOUNT_E2E_URL, ACCOUNT_E2E_EMAIL } = process.env;
assert.equal(process.env.ACCOUNT_E2E_CONFIRM,'isolated-staging','Set ACCOUNT_E2E_CONFIRM=isolated-staging');
assert.ok(ACCOUNT_E2E_URL && ACCOUNT_E2E_EMAIL,'Set ACCOUNT_E2E_URL and a disposable ACCOUNT_E2E_EMAIL');
const base = new URL(ACCOUNT_E2E_URL);
assert.equal(base.protocol,'https:','Use HTTPS staging');
assert.ok(!/(^|\.)axitrades\.com$/i.test(base.hostname),'Production hostname is not permitted');
const email = ACCOUNT_E2E_EMAIL.trim().toLowerCase();
const password = () => `Ax!2${randomBytes(20).toString('hex')}`;
const original = password();
const updated = password();
const inbox = createInterface({input:process.stdin,output:process.stdout});

function cookieHeader(response) {
  const values = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie') || ''];
  return values.map(value=>value.split(';',1)[0]).filter(Boolean).join('; ');
}
async function request(path, payload, cookie = '') {
  const response = await fetch(new URL(path,base),{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(20000),
    headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
    body:JSON.stringify(payload)
  });
  return {response,body:await response.json().catch(()=>null),cookie:cookieHeader(response)};
}
async function read(path,cookie='') {
  const response = await fetch(new URL(path,base),{
    redirect:'manual',signal:AbortSignal.timeout(20000),
    headers:cookie?{Cookie:cookie}:{}
  });
  return {response,body:await response.json().catch(()=>null)};
}
async function pastedLink(path,label) {
  const link = new URL((await inbox.question(`Paste the ${label} link from the isolated staging inbox: `)).trim());
  assert.equal(link.origin,base.origin,'Email link must point to this staging host');
  assert.equal(link.pathname,path,'Email link has an unexpected path');
  return link;
}
async function main() {
  // Google OAuth redirect contract: validates server configuration without
  // attempting to automate a real Google consent/login interaction.
  const oauth = await fetch(new URL('/api/auth/google/start',base),{redirect:'manual',signal:AbortSignal.timeout(20000)});
  assert.equal(oauth.status,302,'Google OAuth start endpoint did not redirect');
  const location = new URL(oauth.headers.get('location') || '');
  assert.equal(location.origin,'https://accounts.google.com','Google OAuth provider redirect is invalid');
  assert.equal(location.searchParams.get('response_type'),'code');
  assert.equal(location.searchParams.get('code_challenge_method'),'S256');
  assert.ok(location.searchParams.get('client_id'),'Google OAuth client ID is missing');
  assert.ok(location.searchParams.get('state'),'OAuth state is missing');
  assert.ok(location.searchParams.get('code_challenge'),'PKCE challenge is missing');
  assert.equal(location.searchParams.get('redirect_uri'),new URL('/api/auth/google/callback',base).toString());
  console.log('PASS: Google OAuth authorization-code + PKCE redirect contract');

  const created = await request('/api/auth/register',{
    email,password:original,firstName:'AXI',lastName:'Staging Test',country:'Nigeria',
    accountType:'Standard',tradingPlatform:'MT5',currency:'USD'
  });
  assert.equal(created.response.status,201,`Signup failed: ${created.body?.error || created.response.status}`);
  assert.ok(created.cookie.includes('axi_token='),'Signup did not issue an AXI HttpOnly session cookie');
  assert.equal(created.body?.user?.email,email);
  assert.equal(created.body?.user?.status,'Pending');
  assert.equal(created.body?.verificationEmailSent,true,'Registration verification email was not delivered');
  console.log('PASS: transactional signup and AXI server session');

  const verificationLink = await pastedLink('/verify-email','email verification');
  const token = verificationLink.searchParams.get('token');
  assert.ok(token && token.length >= 32,'Verification link is missing its one-time token');
  const verified = await request('/api/auth/verification/confirm',{token},created.cookie);
  assert.equal(verified.response.status,200,`Email verification failed: ${verified.body?.error || verified.response.status}`);
  console.log('PASS: one-time email verification');

  const signedIn = await request('/api/auth/login',{email,password:original});
  assert.equal(signedIn.response.status,200,`Email/password login failed: ${signedIn.body?.error || signedIn.response.status}`);
  assert.ok(signedIn.cookie.includes('axi_token='),'Login did not issue an AXI session cookie');
  const me = await read('/api/auth/me',signedIn.cookie);
  assert.equal(me.response.status,200,'Persistent session could not be restored');
  assert.equal(me.body?.user?.email,email);
  console.log('PASS: email/password login and persistent session restoration');

  const resetRequest = await request('/api/auth/password-reset/request',{email});
  assert.equal(resetRequest.response.status,200,'Password reset request failed');
  await inbox.question('Enter the six-digit password reset code from the staging inbox, then press Enter: ');
  const code = (await inbox.question('Reset code: ')).trim().replace(/\D/g,'').slice(0,6);
  assert.equal(code.length,6,'A six-digit reset code is required');
  const reset = await request('/api/auth/password-reset/complete',{email,code,newPassword:updated});
  assert.equal(reset.response.status,200,`Password reset failed: ${reset.body?.error || reset.response.status}`);
  assert.equal((await read('/api/auth/me',signedIn.cookie)).response.status,401,'Password reset did not revoke the previous session');
  const oldLogin = await request('/api/auth/login',{email,password:original});
  assert.equal(oldLogin.response.status,401,'Old password remained valid after reset');
  const newLogin = await request('/api/auth/login',{email,password:updated});
  assert.equal(newLogin.response.status,200,'New password could not sign in');
  console.log('PASS: one-time password recovery, old password rejection and session revocation');

  const logout = await request('/api/auth/logout',{},newLogin.cookie);
  assert.equal(logout.response.status,200,'Logout did not complete');
  assert.equal((await read('/api/auth/me',newLogin.cookie)).response.status,401,'Logout did not revoke the customer session');
  console.log('PASS: server-side logout revocation');
}
main().catch(error=>{console.error(error?.message || error);process.exitCode=1;}).finally(()=>inbox.close());
