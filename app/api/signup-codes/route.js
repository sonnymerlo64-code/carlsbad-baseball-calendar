import { getSignupCodes, setSignupCodes } from '../../../lib/accounts';
import { isAdmin, isSuper, noStore } from '../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return noStore({ error: 'Unauthorized' }, 401);
  try {
    return noStore(await getSignupCodes(await isSuper()));
  } catch {
    return noStore({ error: 'Unable to load sign-up codes' }, 500);
  }
}

export async function PUT(req) {
  if (!(await isSuper())) return noStore({ error: 'Unauthorized' }, 401);
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Enter a sign-up code.' }, 400); }
  try {
    const result = await setSignupCodes(body);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ ok: true, ...result });
  } catch {
    return noStore({ error: 'Unable to save that sign-up code' }, 500);
  }
}
