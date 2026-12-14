import { loginWithPin } from '../../../../lib/accounts';
import { applyCoachCookie, noStore } from '../../../../lib/auth';
import { jvFroshCombined } from '../../../../lib/program';
import { clientIp, levelsForCoach } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  try {
    const result = await loginWithPin('coach', body?.pin, clientIp(req));
    if (result.error) return noStore({ error: result.error }, result.status || 401);
    const combined = await jvFroshCombined();
    const response = noStore({ ok: true, role: 'coach', name: result.account.name, team: result.account.team || '', combined, levels: levelsForCoach(result.account.team, combined) });
    applyCoachCookie(response, result.account.id);
    return response;
  } catch {
    return noStore({ error: 'Unable to log in' }, 500);
  }
}
