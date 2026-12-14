import { signupPlayer } from '../../../../lib/accounts';
import { applyPlayerCookie, noStore } from '../../../../lib/auth';
import { clientIp, isPinConflict } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter your name, level, PIN, and team sign-up code.' }, 400); }
  try {
    const result = await signupPlayer(body, clientIp(req));
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    const response = noStore({ ok: true, name: result.player.name, team: result.player.team });
    if (!result?.player?.id) throw new Error('Sign-up did not return a player');
    applyPlayerCookie(response, result.player.id);
    return response;
  } catch (error) {
    console.error('player signup failed', error?.code || '', error?.constraint || '', error?.message || error);
    if (isPinConflict(error)) return noStore({ error: 'That PIN is already used. Choose a different PIN.' }, 409);
    const code = /^[0-9A-Z]{5}$/.test(String(error?.code || '')) ? String(error.code) : '';
    const column = (String(error?.message || '').match(/column "([A-Za-z0-9_]+)"/) || [])[1] || '';
    return noStore({ error: 'Unable to create that PIN', ...(code ? { code } : {}), ...(column ? { column } : {}) }, 500);
  }
}
