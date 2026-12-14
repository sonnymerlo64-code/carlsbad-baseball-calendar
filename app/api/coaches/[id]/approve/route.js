import { approveCoach } from '../../../../../lib/accounts';
import { isSuper, noStore } from '../../../../../lib/auth';
import { intId } from '../../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req, { params }) {
  if (!(await isSuper())) return noStore({ error: 'Unauthorized' }, 401);
  const id = intId(params.id);
  if (!id) return noStore({ error: 'Coach not found' }, 404);
  try {
    const result = await approveCoach(id);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true, coach: result.coach });
  } catch {
    return noStore({ error: 'Unable to approve that coach' }, 500);
  }
}
