import { loginWithPin } from '../../../../lib/accounts';
import { applyPlayerCookie, noStore } from '../../../../lib/auth';
import { clientIp } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  try {
    const result = await loginWithPin('player', body?.pin, clientIp(req));
    if (result.error) return noStore({ error: result.error }, result.status || 401);
    const response = noStore({
      ok: true,
      name: result.account.name,
      team: result.account.team,
      jersey: result.account.jersey || '',
    });
    applyPlayerCookie(response, result.account.id);
    return response;
  } catch (error) {
    console.error('player login failed', error?.code || '', error?.constraint || '', error?.message || error);
    return noStore({ error: 'Unable to log in' }, 500);
  }
}
