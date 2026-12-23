import { createHash, randomBytes } from 'node:crypto';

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
