import { changePlayerPin } from '../../../../lib/accounts';
import { getPlayerSession, noStore } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const player = await getPlayerSession();
  if (!player) return noStore({ error: 'Unauthorized' }, 401);
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter a PIN.' }, 400); }
  try {
    const result = await changePlayerPin(player.id, body?.pin, body?.confirm);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true });
  } catch {
    return noStore({ error: 'Unable to change that PIN' }, 500);
  }
}
