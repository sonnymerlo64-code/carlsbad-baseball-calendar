import { signupCoach } from '../../../../lib/accounts';
import { noStore } from '../../../../lib/auth';
import { clientIp, isPinConflict } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter your name, level, PIN, and coach sign-up code.' }, 400); }
  try {
    const result = await signupCoach(body, clientIp(req));
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    if (!result?.coach?.id) throw new Error('Coach sign-up did not return a coach');
    return noStore({ ok: true, pending: true, name: result.coach.name });
  } catch (error) {
    console.error('coach signup failed', error?.code || '', error?.constraint || '', error?.message || error);
    if (isPinConflict(error)) return noStore({ error: 'That PIN is already used. Choose a different PIN.' }, 409);
    return noStore({ error: 'Unable to request that PIN' }, 500);
  }
}
