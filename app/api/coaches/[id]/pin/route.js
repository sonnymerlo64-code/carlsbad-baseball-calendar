import { resetCoachPin } from '../../../../../lib/accounts';
import { isSuper, noStore } from '../../../../../lib/auth';
import { intId } from '../../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req, { params }) {
  if (!(await isSuper())) return noStore({ error: 'Unauthorized' }, 401);
  const id = intId(params.id);
  if (!id) return noStore({ error: 'Coach not found' }, 404);
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  try {
    const result = await resetCoachPin(id, body?.pin || '');
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true, pin: result.pin });
  } catch {
    return noStore({ error: 'Unable to reset that PIN' }, 500);
  }
}
