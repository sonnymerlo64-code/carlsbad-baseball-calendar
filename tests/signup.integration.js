import assert from 'node:assert/strict';
import test from 'node:test';
import { levelsForCoach } from '../lib/security.js';

const local = /@(localhost|127\.0\.0\.1)(?::|\/|$)/.test(process.env.DATABASE_URL || '');

test('sign-up codes, unique PINs, and pending coaches', { skip: !local }, async () => {
  const { ensureDb, sql } = await import('../lib/db.js');
  const accounts = await import('../lib/accounts.js');
  await ensureDb();
  const q = sql();
  const ip = 'zz-signup-ip';
  async function cleanup() {
    await q`DELETE FROM players WHERE name ILIKE 'zzsign %'`;
    await q`DELETE FROM coaches WHERE name ILIKE 'zzsign %'`;
    await q`DELETE FROM pin_attempts WHERE ip = ${ip}`;
    await q`DELETE FROM app_settings WHERE key IN ('team_signup_code', 'coach_signup_code')`;
  }
  await cleanup();
  try {
    const closed = await accounts.signupPlayer({ name: 'ZZSIGN Player', level: 'JV', pin: '919201', confirm: '919201', code: 'TEAM1' }, ip);
    assert.equal(closed.status, 401);

    await accounts.setSignupCodes({ teamCode: 'team42', coachCode: 'coach99' });
    const codesForCoach = await accounts.getSignupCodes(false);
    assert.equal(codesForCoach.teamCode, 'TEAM42');
    assert.equal(codesForCoach.coachCode, undefined);
    const codesForSuper = await accounts.getSignupCodes(true);
    assert.equal(codesForSuper.coachCode, 'COACH99');

    const player = await accounts.signupPlayer({ name: 'ZZSIGN Player', level: 'JV', pin: '919201', confirm: '919201', code: 'team42' }, ip);
    assert.equal(player.player.team, 'JV');
    assert.equal(player.player.active, true);
    const samePin = await accounts.signupCoach({ name: 'ZZSIGN Coach', level: 'Varsity', pin: '919201', confirm: '919201', code: 'coach99' }, ip);
    assert.equal(samePin.error, 'That PIN is already used. Choose a different PIN.');
    const pending = await accounts.signupCoach({ name: 'ZZSIGN Coach', level: 'Varsity', pin: '919202', confirm: '919202', code: 'COACH99' }, ip);
    assert.equal(pending.coach.status, 'pending');
    assert.equal(pending.coach.active, false);
    const login = await accounts.loginWithPin('coach', '919202', ip);
    assert.equal(login.status, 403);
    const approved = await accounts.approveCoach(pending.coach.id);
    assert.equal(approved.coach.status, 'active');
    const after = await accounts.loginWithPin('coach', '919202', ip);
    assert.equal(after.account.name, 'ZZSIGN Coach');

    const twin = await accounts.signupPlayer({ name: 'zzsign player', level: 'Frosh', pin: '919203', confirm: '919203', code: 'TEAM42' }, ip);
    assert.equal(twin.error, undefined);
    assert.equal(twin.player.team, 'Frosh');
    const roster = await accounts.listPlayers();
    const flagged = roster.filter(row => String(row.name).toLowerCase().includes('zzsign player'));
    assert.equal(flagged.length, 2);
    assert.equal(flagged.every(row => row.duplicate_name), true);

    const changed = await accounts.changePlayerPin(player.player.id, '919204', '919204');
    assert.equal(changed.pin, '919204');
    const oldPin = await accounts.loginWithPin('player', '919201', ip);
    assert.equal(oldPin.status, 401);
    const newPin = await accounts.loginWithPin('player', '919204', ip);
    assert.equal(newPin.account.name, 'ZZSIGN Player');
  } finally {
    await cleanup();
  }
});

test('ensureDb restores a missing player pin_lookup column', { skip: !local }, async () => {
  const { ensureDb, sql } = await import('../lib/db.js');
  const accounts = await import('../lib/accounts.js');
  await ensureDb();
  const q = sql();
  await q`ALTER TABLE players DROP COLUMN IF EXISTS pin_lookup`;
  await q`DROP INDEX IF EXISTS players_pin_lookup_key`;
  await ensureDb();
  const cols = await q`SELECT column_name FROM information_schema.columns WHERE table_name = 'players' AND column_name = 'pin_lookup'`;
  assert.equal(cols.length, 1);
  await accounts.setSignupCodes({ teamCode: 'FIXCODE' });
  const created = await accounts.signupPlayer({ name: 'ZZFIX Column', level: 'Varsity', pin: '919301', confirm: '919301', code: 'FIXCODE' }, 'zz-fix-ip');
  assert.equal(created.error, undefined, created.error);
  await q`DELETE FROM players WHERE name = 'ZZFIX Column'`;
  await q`DELETE FROM pin_attempts WHERE ip = 'zz-fix-ip'`;
});

test('JV and Frosh coaches share both levels only while combined', { skip: !local }, async () => {
  const { ensureDb, sql } = await import('../lib/db.js');
  const accounts = await import('../lib/accounts.js');
  const { setJvFroshCombined } = await import('../lib/program.js');
  await ensureDb();
  const q = sql();
  async function cleanup() {
    await q`DELETE FROM players WHERE name LIKE 'ZZSCOPE %'`;
    await q`DELETE FROM app_settings WHERE key = 'jv_frosh_combined'`;
  }
  await cleanup();
  try {
    for (const [name, team] of [['ZZSCOPE JV', 'JV'], ['ZZSCOPE Frosh', 'Frosh'], ['ZZSCOPE Var', 'Varsity'], ['ZZSCOPE Shared', 'JV/Frosh']]) {
      const created = await accounts.createPlayer({ name, team, jersey: '', pin: '' });
      assert.equal(created.error, undefined, created.error);
    }
    await setJvFroshCombined(true);
    const froshCombined = { role: 'coach', team: 'Frosh', levels: levelsForCoach('Frosh', true) };
    const scoped = rows => rows.filter(player => String(player.name).startsWith('ZZSCOPE'));
    const combinedNames = scoped(await accounts.listPlayers(froshCombined)).map(player => player.name).sort();
    assert.deepEqual(combinedNames, ['ZZSCOPE Frosh', 'ZZSCOPE JV', 'ZZSCOPE Shared']);
    await setJvFroshCombined(false);
    const jvSplit = { role: 'coach', team: 'JV', levels: levelsForCoach('JV', false) };
    const froshSplit = { role: 'coach', team: 'Frosh', levels: levelsForCoach('Frosh', false) };
    const varsity = { role: 'coach', team: 'Varsity', levels: levelsForCoach('Varsity', false) };
    assert.deepEqual(scoped(await accounts.listPlayers(jvSplit)).map(player => player.team).sort(), ['JV', 'JV/Frosh']);
    assert.deepEqual(scoped(await accounts.listPlayers(froshSplit)).map(player => player.team).sort(), ['Frosh', 'JV/Frosh']);
    assert.deepEqual(scoped(await accounts.listPlayers(varsity)).map(player => player.name), ['ZZSCOPE Var']);
    const blocked = await accounts.createPlayer({ name: 'ZZSCOPE Extra', team: 'Frosh', jersey: '', pin: '' }, jvSplit);
    assert.equal(blocked.status, 403);
  } finally {
    await cleanup();
  }
});
