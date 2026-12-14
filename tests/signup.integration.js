import assert from 'node:assert/strict';
import test from 'node:test';

const local = /@(localhost|127\.0\.0\.1)(?::|\/|$)/.test(process.env.DATABASE_URL || '');

test('sign-up codes, unique PINs, and pending coaches', { skip: !local }, async () => {
  const { ensureDb, sql } = await import('../lib/db.js');
  const accounts = await import('../lib/accounts.js');
  await ensureDb();
  const q = sql();
  const ip = 'zz-signup-ip';
  async function cleanup() {
    await q`DELETE FROM players WHERE name LIKE 'ZZSIGN %'`;
    await q`DELETE FROM coaches WHERE name LIKE 'ZZSIGN %'`;
    await q`DELETE FROM pin_attempts WHERE ip = ${ip}`;
    await q`DELETE FROM app_settings WHERE key IN ('team_signup_code', 'coach_signup_code')`;
  }
  await cleanup();
  try {
    const closed = await accounts.signupPlayer({ name: 'ZZSIGN Player', level: 'JV', pin: '135791', confirm: '135791', code: 'TEAM1' }, ip);
    assert.equal(closed.status, 401);

    await accounts.setSignupCodes({ teamCode: 'team42', coachCode: 'coach99' });
    const codesForCoach = await accounts.getSignupCodes(false);
    assert.equal(codesForCoach.teamCode, 'TEAM42');
    assert.equal(codesForCoach.coachCode, undefined);
    const codesForSuper = await accounts.getSignupCodes(true);
    assert.equal(codesForSuper.coachCode, 'COACH99');

    const player = await accounts.signupPlayer({ name: 'ZZSIGN Player', level: 'JV', pin: '135791', confirm: '135791', code: 'team42' }, ip);
    assert.equal(player.player.team, 'JV');
    assert.equal(player.player.active, true);
    const samePin = await accounts.signupCoach({ name: 'ZZSIGN Coach', level: 'Varsity', pin: '135791', confirm: '135791', code: 'coach99' }, ip);
    assert.equal(samePin.error, 'Choose a different PIN.');
    const pending = await accounts.signupCoach({ name: 'ZZSIGN Coach', level: 'Varsity', pin: '246802', confirm: '246802', code: 'COACH99' }, ip);
    assert.equal(pending.coach.status, 'pending');
    assert.equal(pending.coach.active, false);
    const login = await accounts.loginWithPin('coach', '246802', ip);
    assert.equal(login.status, 403);
    const approved = await accounts.approveCoach(pending.coach.id);
    assert.equal(approved.coach.status, 'active');
    const after = await accounts.loginWithPin('coach', '246802', ip);
    assert.equal(after.account.name, 'ZZSIGN Coach');

    const twin = await accounts.signupPlayer({ name: 'zzsign player', level: 'Frosh', pin: '135792', confirm: '135792', code: 'TEAM42' }, ip);
    assert.equal(twin.player.team, 'Frosh');
    const roster = await accounts.listPlayers();
    const flagged = roster.filter(row => String(row.name).toLowerCase().includes('zzsign player'));
    assert.equal(flagged.length, 2);
    assert.equal(flagged.every(row => row.duplicate_name), true);

    const changed = await accounts.changePlayerPin(player.player.id, '135793', '135793');
    assert.equal(changed.pin, '135793');
    const oldPin = await accounts.loginWithPin('player', '135791', ip);
    assert.equal(oldPin.status, 401);
    const newPin = await accounts.loginWithPin('player', '135793', ip);
    assert.equal(newPin.account.name, 'ZZSIGN Player');
  } finally {
    await cleanup();
  }
});
