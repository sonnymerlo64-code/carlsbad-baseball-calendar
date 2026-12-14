import { importPlayers } from '../../../../lib/accounts';
import { getAdminSession, noStore } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const session = await getAdminSession();
  if (!session) return noStore({ error: 'Unauthorized' }, 401);
  let body = {};
  try { body = await req.json(); } catch { return noStore({ error: 'Upload a CSV file.' }, 400); }
  try {
    const result = await importPlayers(body?.csv, session);
    if (result.error) return noStore({ error: result.error }, result.status || 400);
    return noStore({ created: result.created, errors: result.errors });
  } catch {
    return noStore({ error: 'Unable to import that roster' }, 500);
  }
}
