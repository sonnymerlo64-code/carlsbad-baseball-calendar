import { createPlayer, listPlayers } from '../../../lib/accounts';
import { isAdmin, noStore } from '../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return noStore({ error: 'Unauthorized' }, 401);
  try {
    return noStore({ players: await listPlayers() });
  } catch {
    return noStore({ error: 'Unable to load the roster' }, 500);
  }
}

export async function POST(req) {
  if (!(await isAdmin())) return noStore({ error: 'Unauthorized' }, 401);
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter a player name and team.' }, 400); }
  try {
    const result = await createPlayer(body);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ player: result.player, pin: result.pin });
  } catch {
    return noStore({ error: 'Unable to add that player' }, 500);
  }
}
