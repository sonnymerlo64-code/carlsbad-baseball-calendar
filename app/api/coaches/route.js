import { createCoach, listCoaches } from '../../../lib/accounts';
import { isSuper, noStore } from '../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isSuper())) return noStore({ error: 'Unauthorized' }, 401);
  try {
    return noStore({ coaches: await listCoaches() });
  } catch {
    return noStore({ error: 'Unable to load coaches' }, 500);
  }
}

export async function POST(req) {
  if (!(await isSuper())) return noStore({ error: 'Unauthorized' }, 401);
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter a coach name.' }, 400); }
  try {
    const result = await createCoach(body);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ coach: result.coach, pin: result.pin });
  } catch {
    return noStore({ error: 'Unable to add that coach' }, 500);
  }
}
