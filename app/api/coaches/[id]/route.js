import { deleteCoach, updateCoach } from '../../../../lib/accounts';
import { isSuper, noStore } from '../../../../lib/auth';
import { intId } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function PUT(req, { params }) {
  if (!(await isSuper())) return noStore({ error: 'Unauthorized' }, 401);
  const id = intId(params.id);
  if (!id) return noStore({ error: 'Coach not found' }, 404);
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter a coach name.' }, 400); }
  try {
    const result = await updateCoach(id, body);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ coach: result.coach });
  } catch {
    return noStore({ error: 'Unable to save that coach' }, 500);
  }
}

export async function DELETE(req, { params }) {
  if (!(await isSuper())) return noStore({ error: 'Unauthorized' }, 401);
  const id = intId(params.id);
  if (!id) return noStore({ error: 'Coach not found' }, 404);
  try {
    const result = await deleteCoach(id);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true });
  } catch {
    return noStore({ error: 'Unable to remove that coach' }, 500);
  }
}
