import { clearPlayerCookie, noStore } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const response = noStore({ ok: true });
  clearPlayerCookie(response);
  return response;
}
