import assert from 'node:assert/strict';
import crypto from 'crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  eventAppliesToPlayer,
  isPinConflict,
  levelsForCoach,
  generatePin,
  hashPin,
  makeCoachToken,
  makePlayerToken,
  makeSuperToken,
  codesMatch,
  duplicateNameIds,
  normalizePin,
  normalizeSignupCode,
  parseRosterCsv,
  passwordOk,
  rateLimitExceeded,
  readAdminToken,
  readLegacyAdminToken,
  readPlayerToken,
  signSession,
  toPublicEvent,
  verifyPin,
} from './security.js';

process.env.SESSION_SECRET = 'test-session-secret';
process.env.ADMIN_PASSWORD = 'head-coach-secret';

test('legacy admin cookie still signs in as super admin', () => {
  const mac = readLegacyAdminToken(`admin.${'0'.repeat(64)}`);
  assert.equal(mac, null);
  const token = `admin.${signSession({ role: 'super', exp: Date.now() + 1000 }).split('.').pop()}`;
  assert.equal(readAdminToken(token), null);
  const legacy = `admin.${crypto.createHmac('sha256', process.env.SESSION_SECRET).update('admin').digest('hex')}`;
  assert.deepEqual(readAdminToken(legacy), { role: 'super', legacy: true });
});

test('session tokens are role-specific and expire', () => {
  const player = makePlayerToken(4);
  const coach = makeCoachToken(2);
  assert.deepEqual(readPlayerToken(player), { role: 'player', id: 4 });
  assert.equal(readPlayerToken(coach), null);
  assert.equal(readAdminToken(player), null);
  assert.deepEqual(readAdminToken(coach), { role: 'coach', id: 2 });
  assert.deepEqual(readAdminToken(makeSuperToken()), { role: 'super' });
  const expired = signSession({ role: 'player', id: 9, exp: Date.now() - 1000 });
  assert.equal(readPlayerToken(expired), null);
  const [body, mac] = player.split('.');
  const bad = `${body}.${mac[0] === '0' ? '1' : '0'}${mac.slice(1)}`;
  assert.equal(readPlayerToken(bad), null);
});

test('pins are hashed and checked in constant-length form', async () => {
  assert.equal(normalizePin(' 12 34 '), '1234');
  assert.equal(normalizePin('123'), null);
  assert.equal(normalizePin('12ab'), null);
  assert.equal(normalizePin('123456789'), null);
  assert.equal(normalizePin('1234567'), null);
  assert.equal(normalizePin('123456'), '123456');
  assert.match(generatePin(), /^\d{6}$/);
  const stored = await hashPin('2468');
  assert.equal(stored.includes('2468'), false);
  assert.equal(await verifyPin('2468', stored), true);
  assert.equal(await verifyPin('2469', stored), false);
  const again = await hashPin('2468');
  assert.notEqual(stored, again);
});

test('password check does not accept a blank or wrong password', () => {
  assert.equal(passwordOk('head-coach-secret'), true);
  assert.equal(passwordOk('nope'), false);
  assert.equal(passwordOk(''), false);
});

test('a taken PIN is recognized even when the database error omits the word unique', () => {
  assert.equal(isPinConflict({ code: '23505', message: 'duplicate key', constraint: 'players_pin_lookup_key' }), true);
  assert.equal(isPinConflict({ message: 'column "pin_lookup" of relation "players" does not exist' }), false);
});

test('coach levels follow the combined and split settings', () => {
  assert.deepEqual(levelsForCoach('Varsity', true), ['Varsity']);
  assert.deepEqual(levelsForCoach('Varsity', false), ['Varsity']);
  assert.deepEqual(levelsForCoach('JV', true), ['JV', 'Frosh', 'JV/Frosh']);
  assert.deepEqual(levelsForCoach('Frosh', true), ['JV', 'Frosh', 'JV/Frosh']);
  assert.deepEqual(levelsForCoach('JV', false), ['JV', 'JV/Frosh']);
  assert.deepEqual(levelsForCoach('Frosh', false), ['Frosh', 'JV/Frosh']);
  assert.deepEqual(levelsForCoach('JV/Frosh', false), ['JV', 'Frosh', 'JV/Frosh']);
  assert.deepEqual(levelsForCoach('All', true), []);
});

test('players only see their team, all-levels, and shared JV/Frosh events', () => {
  assert.equal(eventAppliesToPlayer('Varsity', 'Varsity'), true);
  assert.equal(eventAppliesToPlayer('All', 'JV'), true);
  assert.equal(eventAppliesToPlayer('JV/Frosh', 'JV'), true);
  assert.equal(eventAppliesToPlayer('JV/Frosh', 'Frosh'), true);
  assert.equal(eventAppliesToPlayer('JV', 'Frosh'), false);
  assert.equal(eventAppliesToPlayer('Frosh', 'JV'), false);
  assert.equal(eventAppliesToPlayer('Varsity', 'JV'), false);
  assert.equal(eventAppliesToPlayer('JV', 'Varsity'), false);
  assert.equal(eventAppliesToPlayer('JV', 'JV/Frosh'), false);
  assert.equal(eventAppliesToPlayer('Frosh', 'JV/Frosh'), false);
  assert.equal(eventAppliesToPlayer('JV/Frosh', 'JV/Frosh'), true);
  assert.equal(eventAppliesToPlayer('All', 'JV/Frosh'), true);
});

test('sign-up codes normalize and duplicate names are flagged', () => {
  assert.equal(normalizeSignupCode(' lancers '), 'LANCERS');
  assert.equal(normalizeSignupCode('ab'), null);
  assert.equal(normalizeSignupCode('no-dash'), null);
  assert.equal(codesMatch('LANCERS', 'lancers'), true);
  assert.equal(codesMatch('LANCERS', 'LANCER'), false);
  const ids = duplicateNameIds([
    { id: 1, name: 'Maya Chen' },
    { id: 2, name: 'maya  chen' },
    { id: 3, name: 'Luis Ortega' },
  ]);
  assert.equal(ids.has(1), true);
  assert.equal(ids.has(2), true);
  assert.equal(ids.has(3), false);
});

test('roster csv keeps quoted commas', () => {
  const parsed = parseRosterCsv('name,team,jersey,pin\n"Lee, Alex",JV,7,1234\nSam,Frosh,,\n');
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.records[0].name, 'Lee, Alex');
  assert.equal(parsed.records[0].pin, '1234');
  assert.equal(parsed.records[1].team, 'Frosh');
  assert.equal(parsed.records[1].pin, '');
});

test('public events cannot carry absence or roster fields', () => {
  const event = toPublicEvent({
    id: 5,
    date: '2026-12-15',
    team: 'JV',
    notes: 'Early release',
    absences: [{ name: 'Hidden Player' }],
    pin_hash: 'secret',
    pin_lookup: 'secret',
    player_name: 'Hidden Player',
  });
  assert.equal(event.id, 5);
  assert.equal(event.notes, 'Early release');
  assert.equal(event.absences, undefined);
  assert.equal(event.pin_hash, undefined);
  assert.equal(event.player_name, undefined);
  assert.equal(JSON.stringify(event).includes('Hidden'), false);
});

test('pin attempts lock out after the basic thresholds', () => {
  assert.equal(rateLimitExceeded(39, 0), false);
  assert.equal(rateLimitExceeded(40, 0), true);
  assert.equal(rateLimitExceeded(0, 399), false);
  assert.equal(rateLimitExceeded(0, 400), true);
});

test('private routes stay off the public events payload', () => {
  const eventsRoute = readFileSync(new URL('../app/api/events/route.js', import.meta.url), 'utf8');
  const coachesRoute = readFileSync(new URL('../app/api/coaches/route.js', import.meta.url), 'utf8');
  const absencesRoute = readFileSync(new URL('../app/api/absences/route.js', import.meta.url), 'utf8');
  assert.equal(eventsRoute.includes('absences'), false);
  assert.equal(eventsRoute.includes('toPublicEvent'), true);
  assert.equal(coachesRoute.includes('isSuper'), true);
  assert.equal(absencesRoute.includes('getAdminSession'), true);
});
