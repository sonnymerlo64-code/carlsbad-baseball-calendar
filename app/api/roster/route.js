import { createPlayer, listPlayers } from '../../../lib/accounts';
import { getAdminSession, noStore } from '../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getAdminSession();
  if (!session) return noStore({ error: 'Unauthorized' }, 401);
  try {
    return noStore({ players: await listPlayers(session), levels: session.role === 'super' ? null : session.levels });
  } catch {
    return noStore({ error: 'Unable to load the roster' }, 500);
  }
}

export async function POST(req) {
  const session = await getAdminSession();
  if (!session) return noStore({ error: 'Unauthorized' }, 401);
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter a player name and team.' }, 400); }
  try {
    const result = await createPlayer(body, session);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ player: result.player, pin: result.pin });
  } catch {
    return noStore({ error: 'Unable to add that player' }, 500);
  }
}
