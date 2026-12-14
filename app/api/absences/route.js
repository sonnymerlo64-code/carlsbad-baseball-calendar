import { listAbsences } from '../../../lib/accounts';
import { getAdminSession, noStore } from '../../../lib/auth';
import { addDays, coversLevel, pacificToday, validDate } from '../../../lib/security';

export const dynamic = 'force-dynamic';

const TEAMS = new Set(['All', 'Varsity', 'JV', 'Frosh', 'JV/Frosh']);

export async function GET(req) {
  const session = await getAdminSession();
  if (!session) return noStore({ error: 'Unauthorized' }, 401);
  const url = new URL(req.url);
  const team = url.searchParams.get('team') || 'All';
  if (!TEAMS.has(team)) return noStore({ error: 'Unknown team' }, 400);
  if (team !== 'All' && !coversLevel(session, team)) return noStore({ error: 'That level is outside your team.' }, 403);
  const today = pacificToday();
  const from = url.searchParams.get('from') || today;
  const to = url.searchParams.get('to') || addDays(today, 60);
  if (!validDate(from) || !validDate(to) || to < from) return noStore({ error: 'Enter a valid date range.' }, 400);
  try {
    const events = await listAbsences({ team, from, to, session });
    return noStore({ events });
  } catch {
    return noStore({ error: 'Unable to load absences' }, 500);
  }
}
