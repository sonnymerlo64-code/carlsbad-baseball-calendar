import { applyPlayerCookie, clearPlayerCookie, getPlayerSession, noStore } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const player = await getPlayerSession();
  if (!player) {
    const response = noStore({ error: 'Unauthorized' }, 401);
    clearPlayerCookie(response);
    return response;
  }
  const response = noStore({ ok: true, name: player.name, team: player.team, jersey: player.jersey || '' });
  applyPlayerCookie(response, player.id);
  return response;
}
