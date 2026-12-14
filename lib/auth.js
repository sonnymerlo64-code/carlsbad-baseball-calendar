import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ensureDb, sql } from './db.js';
import { jvFroshCombined } from './program.js';
import { levelsForCoach, makeCoachToken, makePlayerToken, makeSuperToken, readAdminToken, readPlayerToken } from './security.js';

const COOKIE = 'cb_admin';
const PLAYER_COOKIE = 'cb_player';
const MAX_AGE = 60 * 60 * 24 * 30;

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE,
    expires: new Date(Date.now() + MAX_AGE * 1000),
  };
}

export function noStore(data, status = 200) {
  const response = NextResponse.json(data, { status });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export function applyAdminCookie(response, token = makeSuperToken()) {
  response.cookies.set(COOKIE, token, cookieOptions());
  return response;
}

export function applyCoachCookie(response, coachId) {
  response.cookies.set(COOKIE, makeCoachToken(coachId), cookieOptions());
  return response;
}

export function applyPlayerCookie(response, playerId) {
  response.cookies.set(PLAYER_COOKIE, makePlayerToken(playerId), cookieOptions());
  return response;
}

export function clearAdminCookie(response) {
  response.cookies.set(COOKIE, '', { ...cookieOptions(), maxAge: 0, expires: new Date(0) });
  return response;
}

export function clearPlayerCookie(response) {
  response.cookies.set(PLAYER_COOKIE, '', { ...cookieOptions(), maxAge: 0, expires: new Date(0) });
  return response;
}

export async function getAdminSession() {
  const token = cookies().get(COOKIE)?.value || '';
  const data = readAdminToken(token);
  if (!data) return null;
  if (data.role === 'super') return { role: 'super', id: null, name: 'Head coach' };
  await ensureDb();
  const combined = await jvFroshCombined();
  const rows = await sql()`SELECT id, name, team, active, status FROM coaches WHERE id=${data.id}`;
  const coach = rows[0];
  if (!coach || !coach.active || coach.status === 'pending') return null;
  return { role: 'coach', id: Number(coach.id), name: coach.name, team: coach.team || '', combined, levels: levelsForCoach(coach.team, combined) };
}

export async function isAdmin() {
  return !!(await getAdminSession());
}

export async function isSuper() {
  const session = await getAdminSession();
  return session?.role === 'super';
}

export async function getPlayerSession() {
  const token = cookies().get(PLAYER_COOKIE)?.value || '';
  const data = readPlayerToken(token);
  if (!data) return null;
  await ensureDb();
  const rows = await sql()`SELECT id, name, team, jersey, active FROM players WHERE id=${data.id}`;
  const player = rows[0];
  if (!player || !player.active) return null;
  return {
    id: Number(player.id),
    name: player.name,
    team: player.team,
    jersey: player.jersey || '',
  };
}

export { COOKIE, PLAYER_COOKIE };
