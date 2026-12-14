import { absenceCounts } from '../../../../lib/accounts';
import { isAdmin, noStore } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return noStore({ error: 'Unauthorized' }, 401);
  try {
    return noStore({ counts: await absenceCounts() });
  } catch {
    return noStore({ error: 'Unable to load absence counts' }, 500);
  }
}
