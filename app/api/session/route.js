import { applyAdminCookie, applyCoachCookie, clearAdminCookie, getAdminSession, noStore } from '../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    const response = noStore({ error: 'Unauthorized' }, 401);
    clearAdminCookie(response);
    return response;
  }
  const response = noStore({ ok: true, role: session.role, name: session.name });
  if (session.role === 'coach') applyCoachCookie(response, session.id);
  else applyAdminCookie(response);
  return response;
}
