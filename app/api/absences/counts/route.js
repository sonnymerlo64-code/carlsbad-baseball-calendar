import { absenceCounts } from '../../../../lib/accounts';
import { getAdminSession, noStore } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getAdminSession();
  if (!session) return noStore({ error: 'Unauthorized' }, 401);
  try {
    return noStore({ counts: await absenceCounts(session) });
  } catch {
    return noStore({ error: 'Unable to load absence counts' }, 500);
  }
}
