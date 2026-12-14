import crypto from 'crypto';
import { promisify } from 'util';

const scryptAsync = promisify(crypto.scrypt);
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const SCRYPT = { cost: 16384, blockSize: 8, parallelization: 1, maxmem: 64 * 1024 * 1024 };
const DUMMY_HASH = `scrypt$${ '11'.repeat(16) }$${ '22'.repeat(32) }`;

export const ROSTER_TEAMS = ['Varsity', 'JV', 'Frosh', 'JV/Frosh'];
export const PIN_IP_LIMIT = 40;
export const PIN_GLOBAL_LIMIT = 400;

const PUBLIC_EVENT_KEYS = ['id', 'date', 'time', 'arrival_time', 'team', 'opponent', 'home_away', 'location', 'address', 'status', 'event_name', 'event_type', 'bus_departure', 'uniform', 'notes', 'created_at'];
const PUBLIC_BANNER_KEYS = ['id', 'start_date', 'end_date', 'title', 'subtitle'];

function secret() {
  return process.env.SESSION_SECRET || 'dev-secret';
}

function sig(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('hex');
}

function timingEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function signSession(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sig(body)}`;
}

function unsign(token) {
  if (!token || typeof token !== 'string') return null;
  const splitAt = token.lastIndexOf('.');
  if (splitAt <= 0) return null;
  const body = token.slice(0, splitAt);
  const mac = token.slice(splitAt + 1);
  if (!timingEqual(mac, sig(body))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (!data || typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function readLegacyAdminToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || parts[0] !== 'admin') return null;
  if (!timingEqual(parts[1], sig('admin'))) return null;
  return { role: 'super', legacy: true };
}

export function makeSuperToken() {
  return signSession({ role: 'super', exp: Date.now() + SESSION_MS });
}

export function makeCoachToken(id) {
  return signSession({ role: 'coach', id: Number(id), exp: Date.now() + SESSION_MS });
}

export function makePlayerToken(id) {
  return signSession({ role: 'player', id: Number(id), exp: Date.now() + SESSION_MS });
}

export function readAdminToken(token) {
  const legacy = readLegacyAdminToken(token);
  if (legacy) return legacy;
  const data = unsign(token);
  if (!data) return null;
  if (data.role === 'super') return { role: 'super' };
  if (data.role === 'coach' && Number.isInteger(data.id) && data.id > 0) return { role: 'coach', id: data.id };
  return null;
}

export function readPlayerToken(token) {
  const data = unsign(token);
  if (!data || data.role !== 'player' || !Number.isInteger(data.id) || data.id <= 0) return null;
  return { role: 'player', id: data.id };
}

export function passwordOk(input) {
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected) return false;
  const actualHash = crypto.createHash('sha256').update(String(input ?? ''), 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(actualHash, expectedHash);
}

export function normalizePin(pin) {
  const value = String(pin ?? '').replace(/\s+/g, '');
  if (!/^\d{4,6}$/.test(value)) return null;
  return value;
}

export function normalizeSignupCode(code) {
  const value = String(code ?? '').replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(value)) return null;
  return value;
}

export function codesMatch(stored, provided) {
  const left = normalizeSignupCode(stored);
  const right = normalizeSignupCode(provided);
  if (!left || !right) return false;
  const actual = crypto.createHash('sha256').update(left, 'utf8').digest();
  const expected = crypto.createHash('sha256').update(right, 'utf8').digest();
  return crypto.timingSafeEqual(actual, expected);
}

export function duplicateNameIds(people) {
  const groups = new Map();
  for (const person of people || []) {
    const key = String(person?.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(Number(person.id));
  }
  const ids = new Set();
  for (const list of groups.values()) {
    if (list.length > 1) list.forEach(id => ids.add(id));
  }
  return ids;
}

export function generatePin() {
  const blocked = new Set(['123456', '654321', '000000', '111111', '222222', '333333', '444444', '555555', '666666', '777777', '888888', '999999']);
  for (let i = 0; i < 20; i++) {
    const pin = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    if (!blocked.has(pin)) return pin;
  }
  return String(crypto.randomInt(100000, 1000000));
}

export function isPinConflict(error) {
  const code = String(error?.code || '');
  if (code === '23505') return true;
  const blob = [error?.constraint, error?.message, error?.detail].filter(Boolean).join(' ');
  return /duplicate key|unique constraint/i.test(blob);
}

export function pinLookup(pin) {
  return crypto.createHmac('sha256', secret()).update(`cbad-pin:${pin}`).digest('hex');
}

export async function hashPin(pin) {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(String(pin), salt, 32, SCRYPT);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPin(pin, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !/^[0-9a-f]+$/i.test(parts[1]) || !/^[0-9a-f]+$/i.test(parts[2])) return false;
  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');
  if (!salt.length || !expected.length) return false;
  const actual = await scryptAsync(String(pin), salt, expected.length, SCRYPT);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export async function dummyPinWork() {
  await verifyPin('00000000', DUMMY_HASH);
}

export function ipKey(ip) {
  return crypto.createHmac('sha256', secret()).update(`cbad-ip:${String(ip || 'unknown')}`).digest('hex').slice(0, 32);
}

export function clientIp(req) {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const ip = (forwarded.split(',')[0] || req.headers.get('x-real-ip') || 'unknown').trim().slice(0, 80);
  return ipKey(ip || 'unknown');
}

export function rateLimitExceeded(ipFails, globalFails) {
  return Number(ipFails) >= PIN_IP_LIMIT || Number(globalFails) >= PIN_GLOBAL_LIMIT;
}

export function levelsForCoach(level, combined = true) {
  if (level === 'Varsity') return ['Varsity'];
  if (level === 'JV/Frosh') return ['JV', 'Frosh', 'JV/Frosh'];
  if (level === 'JV') return combined ? ['JV', 'Frosh', 'JV/Frosh'] : ['JV', 'JV/Frosh'];
  if (level === 'Frosh') return combined ? ['JV', 'Frosh', 'JV/Frosh'] : ['Frosh', 'JV/Frosh'];
  return [];
}

export function coversLevel(session, level) {
  if (!session) return false;
  if (session.role === 'super') return true;
  const levels = session.levels || levelsForCoach(session.team, session.combined !== false);
  return levels.includes(level);
}

export function eventAppliesToPlayer(eventTeam, playerTeam) {
  if (!eventTeam || !playerTeam) return false;
  if (eventTeam === 'All' || eventTeam === playerTeam) return true;
  if (eventTeam === 'JV/Frosh' && (playerTeam === 'JV' || playerTeam === 'Frosh')) return true;
  return false;
}

export function normalizeTeam(value) {
  const key = String(value || '').trim().toLowerCase().replace(/\s+/g, '');
  const teams = {
    varsity: 'Varsity',
    jv: 'JV',
    frosh: 'Frosh',
    freshman: 'Frosh',
    'jv/frosh': 'JV/Frosh',
    jvfrosh: 'JV/Frosh',
    'jv-frosh': 'JV/Frosh',
  };
  return teams[key] || null;
}

export function cleanName(value) {
  const name = String(value || '').replace(/[\u0000-\u001f]/g, '').trim().replace(/\s+/g, ' ');
  if (name.length < 1 || name.length > 80) return null;
  return name;
}

export function cleanJersey(value) {
  const jersey = String(value || '').trim();
  if (!jersey) return '';
  if (!/^[A-Za-z0-9]{1,4}$/.test(jersey)) return null;
  return jersey;
}

export function cleanReason(value) {
  return String(value || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 500);
}

export function dateKey(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const match = String(value ?? '').match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

export function pacificToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function addDays(iso, days) {
  const [year, month, day] = String(iso).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));
}

export function intId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return id;
}

function pick(row, keys) {
  const out = {};
  if (!row || typeof row !== 'object') return out;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key)) out[key] = row[key];
  }
  return out;
}

export function toPublicEvent(row) {
  return pick(row, PUBLIC_EVENT_KEYS);
}

export function toPublicBanner(row) {
  return pick(row, PUBLIC_BANNER_KEYS);
}

export function parseCsv(text) {
  const source = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter(columns => columns.some(column => String(column).trim()));
}

export function parseRosterCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { error: 'The CSV is empty.' };
  const header = rows[0].map(column => String(column).trim().toLowerCase());
  const nameAt = header.indexOf('name');
  const teamAt = header.indexOf('team');
  const jerseyAt = header.indexOf('jersey');
  const pinAt = header.indexOf('pin');
  if (nameAt < 0 || teamAt < 0) return { error: 'CSV needs name and team columns.' };
  const records = [];
  for (let i = 1; i < rows.length; i++) {
    const columns = rows[i];
    records.push({
      line: i + 1,
      name: columns[nameAt] || '',
      team: columns[teamAt] || '',
      jersey: jerseyAt < 0 ? '' : (columns[jerseyAt] || ''),
      pin: pinAt < 0 ? '' : (columns[pinAt] || ''),
    });
  }
  return { records };
}
