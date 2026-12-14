import { signupPlayer } from '../../../../lib/accounts';
import { applyPlayerCookie, noStore } from '../../../../lib/auth';
import { clientIp } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter your name, level, PIN, and team sign-up code.' }, 400); }
  try {
    const result = await signupPlayer(body, clientIp(req));
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    const response = noStore({ ok: true, name: result.player.name, team: result.player.team });
    applyPlayerCookie(response, result.player.id);
    return response;
  } catch {
    return noStore({ error: 'Unable to create that PIN' }, 500);
  }
}
