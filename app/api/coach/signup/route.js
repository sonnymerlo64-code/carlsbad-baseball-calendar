import { signupCoach } from '../../../../lib/accounts';
import { noStore } from '../../../../lib/auth';
import { clientIp } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter your name, level, PIN, and coach sign-up code.' }, 400); }
  try {
    const result = await signupCoach(body, clientIp(req));
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true, pending: true, name: result.coach.name });
  } catch {
    return noStore({ error: 'Unable to request that PIN' }, 500);
  }
}
