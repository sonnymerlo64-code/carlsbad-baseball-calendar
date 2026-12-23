import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const PLANNER = 'https://www.cbhspracticeplanner.app';
export const CALENDAR = 'https://www.cbadbaseballcalendar.com';
export const GRANT_SECONDS = 7 * 24 * 60 * 60;
export const randomKey = () => randomBytes(32).toString('base64url');
export const validKey = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
export const digest = value => createHash('sha256').update(value).digest('base64url');
export function plannerLevel(team) {
  return team==='Varsity'?'Varsity':team==='JV'?'JV':team==='Freshman'?'Frosh':null;
}
export function validPracticeDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const t = new Date(date+'T12:00:00Z');
  return !Number.isNaN(t.valueOf()) && t.toISOString().slice(0,10) === date && date >= '1900-01-01';
}
export function tokenFrom(req) {
  const value = req.headers.get('authorization') || '';
  return value.startsWith('Bearer ') && validKey(value.slice(7)) ? value.slice(7) : null;
}

export const APPROVAL_COOKIE = '__Host-cb_planner_approval';
export function approvalProof(nonce,challenge,state,mode='redirect') {
  return validKey(nonce)&&validKey(challenge)&&validKey(state)&&['redirect','pair'].includes(mode)?digest(nonce+'.'+challenge+'.'+state+'.'+mode):null;
}
export function approvalCookie(req) {
  const matches=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(APPROVAL_COOKIE+'='));
  return matches.length===1?matches[0].slice(APPROVAL_COOKIE.length+1):null;
}
export function authorizeForm(req,form) {
  const origin=req.headers.get('origin');
  if (origin!==null&&origin!=='null'&&origin!==CALENDAR) return false;
  const expected=approvalProof(approvalCookie(req),form.get('challenge'),form.get('state'),form.get('mode')||'redirect');
  const proof=form.get('approval');
  return validKey(expected)&&validKey(proof)&&timingSafeEqual(Buffer.from(expected),Buffer.from(proof));
}

export function pairChallenge(challenge,state) {
  return validKey(challenge)&&validKey(state)?challenge+'.'+state:null;
}

export function sessionCookie(req) {
  const matches=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('cb_admin='));
  return matches.length===1?matches[0].slice('cb_admin='.length):null;
}
export function sessionApproval(token,challenge,state,mode,expires=Date.now()+10*60*1000) {
  if(typeof token!=='string'||!token||!validKey(challenge)||!validKey(state)||!['redirect','pair'].includes(mode)||!Number.isSafeInteger(expires))return null;
  const signature=createHmac('sha256',token).update(['planner-approval-v2',challenge,state,mode,String(expires)].join('.')).digest('base64url');
  return expires+'.'+signature;
}
export function authorizeSessionForm(req,form,now=Date.now()) {
  // A short-lived HMAC tied to the actual signed-in coach cookie is the CSRF proof.
  // An installed Safari app may send a nonstandard Origin; it cannot substitute for
  // the proof, and a foreign website cannot read the proof from the Calendar page.
  const approval=form.get('approval'),mode=form.get('mode')||'redirect';
  if(typeof approval!=='string'||!/^\d{13}\.[A-Za-z0-9_-]{43}$/.test(approval))return false;
  const expires=Number(approval.split('.')[0]);
  if(expires<=now||expires>now+10*60*1000)return false;
  const expected=sessionApproval(sessionCookie(req),form.get('challenge'),form.get('state'),mode,expires);
  return typeof expected==='string'&&expected.length===approval.length&&timingSafeEqual(Buffer.from(expected),Buffer.from(approval));
}
export function pairedAccessToken(verifier,state) {
  return validKey(verifier)&&validKey(state)?digest('cb-attendance-access-v2.'+verifier+'.'+state):null;
}

