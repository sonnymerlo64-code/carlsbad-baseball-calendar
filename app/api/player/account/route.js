import { clearPlayerCookie, noStore, PLAYER_COOKIE } from '../../../../lib/auth';
import { ensureDb, sql } from '../../../../lib/db';
import { readPlayerToken } from '../../../../lib/security';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export async function DELETE() {
  const data = readPlayerToken(cookies().get(PLAYER_COOKIE)?.value || '');
  if (!data?.id) return noStore({ error: 'Sign in required' }, 401);
  await ensureDb();
  const rows = await sql()`DELETE FROM players WHERE id=${data.id} RETURNING id`;
  const response = noStore({ ok: rows.length > 0 });
  clearPlayerCookie(response);
  return response;
}
