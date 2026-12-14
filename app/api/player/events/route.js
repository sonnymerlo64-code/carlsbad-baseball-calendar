import { playerSchedule } from '../../../../lib/accounts';
import { getPlayerSession, noStore } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const player = await getPlayerSession();
  if (!player) return noStore({ error: 'Unauthorized' }, 401);
  try {
    const events = await playerSchedule(player);
    return noStore({
      player: { name: player.name, team: player.team, jersey: player.jersey || '' },
      events,
    });
  } catch {
    return noStore({ error: 'Unable to load your schedule' }, 500);
  }
}
