import { removeAbsence, setAbsence } from '../../../../lib/accounts';
import { getPlayerSession, noStore } from '../../../../lib/auth';
import { intId } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

async function bodyOf(req) {
  try { return await req.json(); } catch { return null; }
}

export async function POST(req) {
  const player = await getPlayerSession();
  if (!player) return noStore({ error: 'Unauthorized' }, 401);
  const body = await bodyOf(req);
  const eventId = intId(body?.event_id);
  if (!eventId) return noStore({ error: 'Choose an event' }, 400);
  try {
    const result = await setAbsence(player, eventId, body?.reason);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true, absence: result.absence });
  } catch {
    return noStore({ error: 'Unable to save that report' }, 500);
  }
}

export async function DELETE(req) {
  const player = await getPlayerSession();
  if (!player) return noStore({ error: 'Unauthorized' }, 401);
  const body = await bodyOf(req);
  const eventId = intId(body?.event_id);
  if (!eventId) return noStore({ error: 'Choose an event' }, 400);
  try {
    const result = await removeAbsence(player, eventId);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true });
  } catch {
    return noStore({ error: 'Unable to withdraw that report' }, 500);
  }
}
