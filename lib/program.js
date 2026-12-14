import { ensureDb, sql } from './db.js';

const KEY = 'jv_frosh_combined';

export async function jvFroshCombined() {
  await ensureDb();
  const setting = await sql()`SELECT value FROM app_settings WHERE key=${KEY}`;
  return !setting.length || setting[0].value !== 'off';
}

export async function setJvFroshCombined(on) {
  await ensureDb();
  const value = on ? 'on' : 'off';
  await sql()`INSERT INTO app_settings(key, value) VALUES (${KEY}, ${value}) ON CONFLICT (key) DO UPDATE SET value=${value}, updated_at=NOW()`;
  return !!on;
}
