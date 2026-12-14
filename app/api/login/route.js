import { applyAdminCookie, noStore } from '../../../lib/auth';
import { passwordOk } from '../../../lib/security';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  if (!passwordOk(body?.password)) return noStore({ error: 'Incorrect password' }, 401);
  const response = noStore({ ok: true, role: 'super', name: 'Head coach' });
  applyAdminCookie(response);
  return response;
}
