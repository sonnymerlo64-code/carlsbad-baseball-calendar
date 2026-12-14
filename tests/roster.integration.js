import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, pacificToday } from '../lib/security.js';

const local = /@(localhost|127\.0\.0\.1)(?::|\/|$)/.test(process.env.DATABASE_URL || '');

test('roster, absences, and PIN login stay private', { skip: !local }, async () => {
  const { ensureDb, sql } = await import('../lib/db.js');
  const accounts = await import('../lib/accounts.js');
  await ensureDb();
  const q = sql();
  const day = addDays(pacificToday(), 21);
  const ip = 'zz-integration-ip';
  const limitIp = 'zz-integration-limit';
  async function cleanup() {
    await q`DELETE FROM absences WHERE event_id IN (SELECT id FROM events WHERE event_name = 'ZZTEST')`;
    await q`DELETE FROM events WHERE event_name = 'ZZTEST'`;
    await q`DELETE FROM players WHERE name LIKE 'ZZTEST %'`;
    await q`DELETE FROM coaches WHERE name LIKE 'ZZTEST %'`;
    await q`DELETE FROM pin_attempts WHERE ip IN (${ip}, ${limitIp})`;
  }
  await cleanup();
  try {
    const jv = await accounts.createPlayer({ name: 'ZZTEST JV Kid', team: 'JV', jersey: '7', pin: '135790' });
    const varsity = await accounts.createPlayer({ name: 'ZZTEST Var Kid', team: 'Varsity', jersey: '12', pin: '135790' });
    assert.equal(varsity.status, 409);
    const varsityOk = await accounts.createPlayer({ name: 'ZZTEST Var Kid', team: 'Varsity', jersey: '12', pin: '246801' });
    const frosh = await accounts.createPlayer({ name: 'ZZTEST Frosh Kid', team: 'Frosh', jersey: '', pin: '' });
    assert.equal(jv.player.team, 'JV');
    assert.match(jv.pin, /^\d{4,8}$/);
    assert.match(frosh.pin, /^\d{6}$/);

    const inserted = {};
    for (const team of ['Varsity', 'JV', 'Frosh', 'JV/Frosh', 'All']) {
      const rows = await q`INSERT INTO events(date, time, team, event_name, event_type, status) VALUES (${day}, '15:30', ${team}, 'ZZTEST', 'Practice', 'Scheduled') RETURNING id`;
      inserted[team] = Number(rows[0].id);
    }

    const jvSchedule = await accounts.playerSchedule({ id: jv.player.id, team: 'JV' });
    const jvTeams = jvSchedule.map(event => event.team).sort();
    assert.deepEqual(jvTeams, ['All', 'JV', 'JV/Frosh']);
    assert.equal(JSON.stringify(jvSchedule).includes('ZZTEST Var Kid'), false);

    const varsitySchedule = await accounts.playerSchedule({ id: varsityOk.player.id, team: 'Varsity' });
    assert.deepEqual(varsitySchedule.map(event => event.team).sort(), ['All', 'Varsity']);

    const denied = await accounts.setAbsence({ id: jv.player.id, team: 'JV' }, inserted.Varsity, 'Should fail');
    assert.equal(denied.status, 403);
    const saved = await accounts.setAbsence({ id: jv.player.id, team: 'JV' }, inserted.JV, 'Doctor appointment');
    assert.equal(saved.absence.reason, 'Doctor appointment');
    const updated = await accounts.setAbsence({ id: jv.player.id, team: 'JV' }, inserted.JV, 'Family');
    assert.equal(updated.absence.reason, 'Family');

    const after = await accounts.playerSchedule({ id: jv.player.id, team: 'JV' });
    const own = after.find(event => event.id === inserted.JV);
    assert.equal(own.reason, 'Family');
    const otherView = await accounts.playerSchedule({ id: varsityOk.player.id, team: 'Varsity' });
    assert.equal(JSON.stringify(otherView).includes('ZZTEST JV Kid'), false);
    assert.equal(JSON.stringify(otherView).includes('Family'), false);
    const shared = otherView.find(event => event.id === inserted.All);
    assert.equal(shared.absence_id, null);

    const stolen = await accounts.removeAbsence({ id: varsityOk.player.id, team: 'Varsity' }, inserted.JV);
    assert.equal(stolen.status, 404);
    const stillThere = await accounts.playerSchedule({ id: jv.player.id, team: 'JV' });
    assert.equal(stillThere.find(event => event.id === inserted.JV).reason, 'Family');

    const coachView = await accounts.listAbsences({ team: 'JV', from: day, to: day });
    assert.equal(coachView.length, 1);
    assert.equal(coachView[0].absences[0].name, 'ZZTEST JV Kid');
    assert.equal(coachView[0].absences[0].reason, 'Family');
    const counts = await accounts.absenceCounts();
    assert.equal(counts[String(inserted.JV)], 1);

    const roster = await accounts.listPlayers();
    const listed = roster.find(player => player.id === jv.player.id);
    assert.equal(Object.hasOwn(listed, 'pin_hash'), false);
    assert.equal(Object.hasOwn(listed, 'pin_lookup'), false);

    const badLogin = await accounts.loginWithPin('player', '0000', ip);
    assert.equal(badLogin.status, 401);
    const goodLogin = await accounts.loginWithPin('player', jv.pin, ip);
    assert.equal(goodLogin.account.name, 'ZZTEST JV Kid');
    assert.equal(Object.hasOwn(goodLogin.account, 'pin_hash'), false);
    const coach = await accounts.createCoach({ name: 'ZZTEST Assistant', pin: '555019' });
    const coachLogin = await accounts.loginWithPin('coach', coach.pin, ip);
    assert.equal(coachLogin.account.name, 'ZZTEST Assistant');
    const playerUsingCoachPin = await accounts.loginWithPin('player', coach.pin, ip);
    assert.equal(playerUsingCoachPin.status, 401);
    const coachUsingPlayerPin = await accounts.loginWithPin('coach', jv.pin, ip);
    assert.equal(coachUsingPlayerPin.status, 401);
    await accounts.updateCoach(coach.coach.id, { name: 'ZZTEST Assistant', active: false });
    const inactive = await accounts.loginWithPin('coach', coach.pin, ip);
    assert.equal(inactive.status, 401);

    for (let i = 0; i < 40; i++) await q`INSERT INTO pin_attempts(ip, kind, ok) VALUES (${limitIp}, 'player', FALSE)`;
    const limited = await accounts.loginWithPin('player', jv.pin, limitIp);
    assert.equal(limited.status, 429);

    const imported = await accounts.importPlayers('name,team,jersey,pin\nZZTEST Import Kid,jv,3,\nZZTEST Bad,Club,,\n');
    assert.equal(imported.created.length, 1);
    assert.equal(imported.created[0].team, 'JV');
    assert.equal(imported.errors.length, 1);
    assert.equal(imported.created[0].pin_hash, undefined);
  } finally {
    await cleanup();
  }
});
