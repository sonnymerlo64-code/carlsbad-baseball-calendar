import { ensureDb, sql } from './db.js';
import {
  cleanJersey,
  cleanName,
  cleanReason,
  dateKey,
  dummyPinWork,
  eventAppliesToPlayer,
  generatePin,
  hashPin,
  normalizePin,
  normalizeTeam,
  pacificToday,
  parseRosterCsv,
  pinLookup,
  rateLimitExceeded,
  verifyPin,
} from './security.js';

function uniquePinMessage(error) {
  return /pin_lookup|unique/i.test(String(error?.message || error || ''));
}

async function choosePin(kind, requested, exceptId) {
  const attempt = async pin => {
    const normal = normalizePin(pin);
    if (!normal) return { error: 'PIN must be 4 to 8 digits.', status: 400 };
    const lookup = pinLookup(normal);
    const q = sql();
    const existing = kind === 'coach'
      ? await q`SELECT id FROM coaches WHERE pin_lookup=${lookup}`
      : await q`SELECT id FROM players WHERE pin_lookup=${lookup}`;
    if (existing.length && Number(existing[0].id) !== Number(exceptId || 0)) {
      return { error: 'That PIN is already in use. Choose a different one.', status: 409 };
    }
    return { pin: normal, pin_hash: await hashPin(normal), pin_lookup: lookup };
  };
  if (requested) return attempt(requested);
  for (let i = 0; i < 8; i++) {
    const result = await attempt(generatePin());
    if (!result.error) return result;
    if (result.status !== 409) return result;
  }
  return { error: 'Could not generate a PIN. Try again.', status: 500 };
}

export async function loginWithPin(kind, pin, ipHash) {
  await ensureDb();
  const q = sql();
  await q`DELETE FROM pin_attempts WHERE created_at < NOW() - INTERVAL '2 days'`;
  const ipRows = await q`SELECT COUNT(*)::int AS n FROM pin_attempts WHERE ip=${ipHash} AND ok=FALSE AND created_at > NOW() - INTERVAL '15 minutes'`;
  const allRows = await q`SELECT COUNT(*)::int AS n FROM pin_attempts WHERE ok=FALSE AND created_at > NOW() - INTERVAL '15 minutes'`;
  if (rateLimitExceeded(ipRows[0]?.n, allRows[0]?.n)) {
    return { error: 'Too many attempts. Try again in a few minutes.', status: 429 };
  }
  const normal = normalizePin(pin);
  if (!normal) {
    await dummyPinWork();
    await q`INSERT INTO pin_attempts(ip, kind, ok) VALUES (${ipHash}, ${kind}, FALSE)`;
    return { error: 'Incorrect PIN', status: 401 };
  }
  const lookup = pinLookup(normal);
  const rows = kind === 'coach'
    ? await q`SELECT id, name, pin_hash, active FROM coaches WHERE pin_lookup=${lookup}`
    : await q`SELECT id, name, team, jersey, pin_hash, active FROM players WHERE pin_lookup=${lookup}`;
  const match = rows[0];
  if (!match) await dummyPinWork();
  const verified = match ? await verifyPin(normal, match.pin_hash) : false;
  if (!match || !verified || !match.active) {
    await q`INSERT INTO pin_attempts(ip, kind, ok) VALUES (${ipHash}, ${kind}, FALSE)`;
    return { error: 'Incorrect PIN', status: 401 };
  }
  await q`INSERT INTO pin_attempts(ip, kind, ok) VALUES (${ipHash}, ${kind}, TRUE)`;
  const account = { id: Number(match.id), name: match.name };
  if (kind === 'player') {
    account.team = match.team;
    account.jersey = match.jersey || '';
  }
  return { account };
}

function playerInput(body) {
  const name = cleanName(body?.name);
  const team = normalizeTeam(body?.team);
  const jersey = cleanJersey(body?.jersey);
  if (!name) return { error: 'Enter a player name (1–80 characters).', status: 400 };
  if (!team) return { error: 'Team must be Varsity, JV, Frosh, or JV/Frosh.', status: 400 };
  if (jersey === null) return { error: 'Jersey must be blank or up to 4 letters or numbers.', status: 400 };
  return { name, team, jersey };
}

export async function listPlayers() {
  await ensureDb();
  return sql()`SELECT id, name, team, jersey, active, created_at FROM players ORDER BY team, name, id`;
}

export async function createPlayer(body) {
  const input = playerInput(body);
  if (input.error) return input;
  await ensureDb();
  const chosen = await choosePin('player', body?.pin ? String(body.pin) : '', null);
  if (chosen.error) return chosen;
  try {
    const rows = await sql()`INSERT INTO players(name, team, jersey, pin_hash, pin_lookup) VALUES (${input.name}, ${input.team}, ${input.jersey}, ${chosen.pin_hash}, ${chosen.pin_lookup}) RETURNING id, name, team, jersey, active`;
    return { player: rows[0], pin: chosen.pin };
  } catch (error) {
    if (uniquePinMessage(error)) return { error: 'That PIN is already in use. Choose a different one.', status: 409 };
    throw error;
  }
}

export async function updatePlayer(id, body) {
  const input = playerInput(body);
  if (input.error) return input;
  await ensureDb();
  const current = await sql()`SELECT active FROM players WHERE id=${id}`;
  if (!current.length) return { error: 'Player not found', status: 404 };
  const active = typeof body?.active === 'boolean' ? body.active : current[0].active !== false;
  const rows = await sql()`UPDATE players SET name=${input.name}, team=${input.team}, jersey=${input.jersey}, active=${active}, updated_at=NOW() WHERE id=${id} RETURNING id, name, team, jersey, active`;
  if (!rows.length) return { error: 'Player not found', status: 404 };
  return { player: rows[0] };
}

export async function deletePlayer(id) {
  await ensureDb();
  const rows = await sql()`DELETE FROM players WHERE id=${id} RETURNING id`;
  if (!rows.length) return { error: 'Player not found', status: 404 };
  return { ok: true };
}

export async function resetPlayerPin(id, pin) {
  await ensureDb();
  const existing = await sql()`SELECT id FROM players WHERE id=${id}`;
  if (!existing.length) return { error: 'Player not found', status: 404 };
  const chosen = await choosePin('player', pin ? String(pin) : '', id);
  if (chosen.error) return chosen;
  try {
    await sql()`UPDATE players SET pin_hash=${chosen.pin_hash}, pin_lookup=${chosen.pin_lookup}, updated_at=NOW() WHERE id=${id}`;
    return { pin: chosen.pin };
  } catch (error) {
    if (uniquePinMessage(error)) return { error: 'That PIN is already in use. Choose a different one.', status: 409 };
    throw error;
  }
}

export async function importPlayers(csvText) {
  if (String(csvText || '').length > 100000) return { error: 'That file is too large.', status: 413 };
  const parsed = parseRosterCsv(csvText);
  if (parsed.error) return { error: parsed.error, status: 400 };
  if (!parsed.records.length) return { error: 'No player rows found.', status: 400 };
  if (parsed.records.length > 300) return { error: 'Import up to 300 players at a time.', status: 400 };
  const created = [];
  const errors = [];
  const seen = new Set();
  for (const record of parsed.records) {
    const pin = String(record.pin || '').replace(/\s+/g, '');
    if (pin && seen.has(pin)) {
      errors.push({ line: record.line, error: 'Duplicate PIN in this file.' });
      continue;
    }
    if (pin && !normalizePin(pin)) {
      errors.push({ line: record.line, error: 'PIN must be 4–8 digits or blank.' });
      continue;
    }
    const result = await createPlayer({ name: record.name, team: record.team, jersey: record.jersey, pin });
    if (result.error) {
      errors.push({ line: record.line, error: result.error });
      continue;
    }
    if (pin) seen.add(pin);
    created.push({
      line: record.line,
      name: result.player.name,
      team: result.player.team,
      jersey: result.player.jersey || '',
      pin: result.pin,
    });
  }
  return { created, errors };
}

export async function listCoaches() {
  await ensureDb();
  return sql()`SELECT id, name, active, created_at FROM coaches ORDER BY name, id`;
}

export async function createCoach(body) {
  const name = cleanName(body?.name);
  if (!name) return { error: 'Enter a coach name (1–80 characters).', status: 400 };
  await ensureDb();
  const chosen = await choosePin('coach', body?.pin ? String(body.pin) : '', null);
  if (chosen.error) return chosen;
  try {
    const rows = await sql()`INSERT INTO coaches(name, pin_hash, pin_lookup) VALUES (${name}, ${chosen.pin_hash}, ${chosen.pin_lookup}) RETURNING id, name, active`;
    return { coach: rows[0], pin: chosen.pin };
  } catch (error) {
    if (uniquePinMessage(error)) return { error: 'That PIN is already in use. Choose a different one.', status: 409 };
    throw error;
  }
}

export async function updateCoach(id, body) {
  const name = cleanName(body?.name);
  if (!name) return { error: 'Enter a coach name (1–80 characters).', status: 400 };
  await ensureDb();
  const current = await sql()`SELECT active FROM coaches WHERE id=${id}`;
  if (!current.length) return { error: 'Coach not found', status: 404 };
  const active = typeof body?.active === 'boolean' ? body.active : current[0].active !== false;
  const rows = await sql()`UPDATE coaches SET name=${name}, active=${active}, updated_at=NOW() WHERE id=${id} RETURNING id, name, active`;
  if (!rows.length) return { error: 'Coach not found', status: 404 };
  return { coach: rows[0] };
}

export async function deleteCoach(id) {
  await ensureDb();
  const rows = await sql()`DELETE FROM coaches WHERE id=${id} RETURNING id`;
  if (!rows.length) return { error: 'Coach not found', status: 404 };
  return { ok: true };
}

export async function resetCoachPin(id, pin) {
  await ensureDb();
  const existing = await sql()`SELECT id FROM coaches WHERE id=${id}`;
  if (!existing.length) return { error: 'Coach not found', status: 404 };
  const chosen = await choosePin('coach', pin ? String(pin) : '', id);
  if (chosen.error) return chosen;
  try {
    await sql()`UPDATE coaches SET pin_hash=${chosen.pin_hash}, pin_lookup=${chosen.pin_lookup}, updated_at=NOW() WHERE id=${id}`;
    return { pin: chosen.pin };
  } catch (error) {
    if (uniquePinMessage(error)) return { error: 'That PIN is already in use. Choose a different one.', status: 409 };
    throw error;
  }
}

export async function playerSchedule(player) {
  await ensureDb();
  const today = pacificToday();
  const rows = await sql()`
    SELECT e.id, e.date, e.time, e.team, e.opponent, e.event_name, e.event_type, e.home_away, e.location, e.status, e.notes,
           a.id AS absence_id, a.reason AS absence_reason
    FROM events e
    LEFT JOIN absences a ON a.event_id = e.id AND a.player_id = ${player.id}
    WHERE e.date >= ${today} AND e.status <> 'Canceled'
    ORDER BY e.date, e.time, e.id`;
  return rows
    .filter(event => eventAppliesToPlayer(event.team, player.team))
    .map(event => ({
      id: Number(event.id),
      date: dateKey(event.date),
      time: event.time || '',
      team: event.team,
      opponent: event.opponent || '',
      event_name: event.event_name || '',
      event_type: event.event_type || '',
      home_away: event.home_away || '',
      location: event.location || '',
      status: event.status || '',
      notes: event.notes || '',
      absence_id: event.absence_id ? Number(event.absence_id) : null,
      reason: event.absence_reason || '',
    }));
}

export async function setAbsence(player, eventId, reason) {
  await ensureDb();
  const rows = await sql()`SELECT id, team FROM events WHERE id=${eventId}`;
  const event = rows[0];
  if (!event) return { error: 'Event not found', status: 404 };
  if (!eventAppliesToPlayer(event.team, player.team)) return { error: 'That event is not on your schedule', status: 403 };
  const saved = await sql()`
    INSERT INTO absences(player_id, event_id, reason)
    VALUES (${player.id}, ${eventId}, ${cleanReason(reason)})
    ON CONFLICT (player_id, event_id)
    DO UPDATE SET reason=${cleanReason(reason)}, updated_at=NOW()
    RETURNING id, reason`;
  return { absence: { id: Number(saved[0].id), reason: saved[0].reason || '' } };
}

export async function removeAbsence(player, eventId) {
  await ensureDb();
  const rows = await sql()`DELETE FROM absences WHERE player_id=${player.id} AND event_id=${eventId} RETURNING id`;
  if (!rows.length) return { error: 'Report not found', status: 404 };
  return { ok: true };
}

export async function listAbsences({ team, from, to }) {
  await ensureDb();
  const rows = await sql()`
    SELECT a.id, a.reason, a.updated_at, a.event_id,
           p.id AS player_id, p.name AS player_name, p.team AS player_team, p.jersey, p.active AS player_active,
           e.date, e.time, e.team, e.opponent, e.event_name, e.event_type, e.home_away, e.status, e.location
    FROM absences a
    JOIN players p ON p.id = a.player_id
    JOIN events e ON e.id = a.event_id
    WHERE e.date >= ${from} AND e.date <= ${to}
    ORDER BY e.date, e.time, e.id, p.name`;
  const events = [];
  const byId = new Map();
  for (const row of rows) {
    if (team && team !== 'All' && row.team !== team && row.team !== 'All') continue;
    let event = byId.get(row.event_id);
    if (!event) {
      event = {
        id: Number(row.event_id),
        date: dateKey(row.date),
        time: row.time || '',
        team: row.team,
        opponent: row.opponent || '',
        event_name: row.event_name || '',
        event_type: row.event_type || '',
        home_away: row.home_away || '',
        status: row.status || '',
        location: row.location || '',
        absences: [],
      };
      byId.set(row.event_id, event);
      events.push(event);
    }
    event.absences.push({
      id: Number(row.id),
      player_id: Number(row.player_id),
      name: row.player_name,
      team: row.player_team,
      jersey: row.jersey || '',
      active: row.player_active !== false,
      reason: row.reason || '',
    });
  }
  return events;
}

export async function absenceCounts() {
  await ensureDb();
  const rows = await sql()`SELECT event_id, COUNT(*)::int AS count FROM absences GROUP BY event_id`;
  const counts = {};
  for (const row of rows) counts[String(row.event_id)] = Number(row.count) || 0;
  return counts;
}
