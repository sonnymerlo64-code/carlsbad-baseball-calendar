import { deletePlayer, updatePlayer } from '../../../../lib/accounts';
import { isAdmin, noStore } from '../../../../lib/auth';
import { intId } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function PUT(req, { params }) {
  if (!(await isAdmin())) return noStore({ error: 'Unauthorized' }, 401);
  const id = intId(params.id);
  if (!id) return noStore({ error: 'Player not found' }, 404);
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter a player name and team.' }, 400); }
  try {
    const result = await updatePlayer(id, body);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ player: result.player });
  } catch {
    return noStore({ error: 'Unable to save that player' }, 500);
  }
}

export async function DELETE(req, { params }) {
  if (!(await isAdmin())) return noStore({ error: 'Unauthorized' }, 401);
  const id = intId(params.id);
  if (!id) return noStore({ error: 'Player not found' }, 404);
  try {
    const result = await deletePlayer(id);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true });
  } catch {
    return noStore({ error: 'Unable to delete that player' }, 500);
  }
}
