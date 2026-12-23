import { getAdminSession } from '../../../lib/auth';
import { sql } from '../../../lib/db';
import { jvFroshCombined } from '../../../lib/program';
import { levelsForCoach, coversLevel } from '../../../lib/security';
import { PLANNER, CALENDAR, GRANT_SECONDS, randomKey, validKey, digest, plannerLevel, validPracticeDate, tokenFrom, APPROVAL_COOKIE, authorizeForm, pairChallenge, sessionCookie, sessionApproval, authorizeSessionForm, pairedAccessToken } from '../../../lib/plannerSync.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = {'Cache-Control':'no-store, private', 'Referrer-Policy':'no-referrer', 'X-Content-Type-Options':'nosniff'};
const json = (body,status=200) => Response.json(body,{status,headers:HEADERS});
const redirect = location => new Response(null,{status:303,headers:{...HEADERS,Location:location}});
const html = (body,status=200) => new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Connect Practice Planner</title><style>body{font:17px system-ui,sans-serif;max-width:500px;margin:8vh auto;padding:24px;color:#211b2b;background:#f7f5fa}h1{font-size:26px}button,a.button{display:inline-block;background:#502980;color:white;border:0;border-radius:6px;padding:12px 16px;font:inherit;text-decoration:none;cursor:pointer}a{color:#502980}p{line-height:1.6}</style><main><h1>Connect Practice Planner</h1>'+body+'</main></html>',{status,headers:{...HEADERS,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
let initialized;
async function table() {
  if (!initialized) initialized=sql()`CREATE TABLE IF NOT EXISTS planner_sync_grants (
    key_hash TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('code','access')),
    challenge TEXT, role TEXT NOT NULL CHECK (role IN ('super','coach')),
    coach_id BIGINT, expires_at TIMESTAMPTZ NOT NULL
  )`.catch(e=>{initialized=null;throw e;});
  await initialized;
  return sql();
}
async function currentSession(grant) {
  if (!grant) return null;
  if (grant.role==='super') return {role:'super'};
  const q=sql();
  const rows=await q`SELECT id, team, active, status FROM coaches WHERE id=${grant.coach_id}`;
  const coach=rows[0];
  if (!coach || !coach.active || coach.status==='pending') return null;
  const combined=await jvFroshCombined();
  return {role:'coach',id:Number(coach.id),team:coach.team,combined,levels:levelsForCoach(coach.team,combined)};
}
async function attendance(req,url) {
  const token=tokenFrom(req);
  if (!token) return json({error:'Connect your Calendar coach account first.'},401);
  const date=url.searchParams.get('date'),team=url.searchParams.get('team'),level=plannerLevel(team);
  if (!validPracticeDate(date)||!level) return json({error:'Select a valid practice date and team.'},400);
  const q=await table();
  const grants=await q`SELECT role,coach_id FROM planner_sync_grants WHERE key_hash=${digest(token)} AND kind='access' AND expires_at>NOW()`;
  const session=await currentSession(grants[0]);
  if (!session) return json({error:'Calendar connection expired. Reconnect your coach account.'},401);
  if (!coversLevel(session,level)) return json({error:'Your Calendar coach account does not cover this team.'},403);
  const rows=await q`SELECT DISTINCT p.name
    FROM absences a JOIN players p ON p.id=a.player_id JOIN events e ON e.id=a.event_id
    WHERE e.date=${date}::date AND p.active IS TRUE
      AND (LOWER(COALESCE(e.event_type,'')) LIKE '%practice%' OR LOWER(COALESCE(e.event_type,'')) LIKE '%live ab%'
        OR (COALESCE(e.event_type,'')='' AND LOWER(COALESCE(e.event_name,'')) LIKE '%practice%'))
      AND LOWER(COALESCE(e.status,'')) NOT LIKE '%cancel%'
      AND (e.team=${level} OR e.team='All' OR (${level}<>'Varsity' AND e.team='JV/Frosh'))
      AND (p.team=${level} OR (${level}<>'Varsity' AND p.team='JV/Frosh'))
    ORDER BY p.name`;
  return json({date,team,names:rows.map(row=>row.name)});
}
export async function GET(req) {
  try {
    const u=new URL(req.url);
    if (u.searchParams.get('action')!=='authorize') return await attendance(req,u);
    const challenge=u.searchParams.get('challenge'),state=u.searchParams.get('state'),mode=u.searchParams.get('mode')==='pair'?'pair':'redirect';
    if (!validKey(challenge)||!validKey(state)) return html('<p>Connection request expired. Please return to the Practice Planner and reconnect.</p><a href="'+PLANNER+'">Practice Planner</a>',400);
    const session=await getAdminSession();
    if (!session) return html('<p>Sign into the Calendar with your head coach password or coach PIN, then return here and retry. No player login can authorize this connection.</p><p><a class="button" href="'+CALENDAR+'/admin" target="_blank" rel="noopener noreferrer">Sign in to Calendar</a></p><p><a href="'+CALENDAR+'/api/planner-sync?action=authorize&amp;challenge='+challenge+'&amp;state='+state+'&amp;mode='+mode+'">I signed in — retry</a></p><p><a href="'+PLANNER+'">Back to Practice Planner</a></p>');
    const proof=sessionApproval(sessionCookie(req),challenge,state,mode);
    if(!proof) return html('<p>Calendar login could not be verified. Sign into Calendar again and retry.</p><a href="'+CALENDAR+'/admin">Coach sign-in</a>',401);
    const response=html('<p>Allow Practice Planner to automatically read reported practice absences for the teams your coach account can access. The connection expires after seven days and can be disconnected at any time.</p>'+(mode==='pair'?'<p><strong>Connection code: '+challenge.slice(0,6).toUpperCase()+'</strong><br>Verify this matches the code in your original Practice Planner. Only approve a connection you started yourself.</p>':'')+'<form method="post" action="/api/planner-sync"><input type="hidden" name="action" value="authorize"><input type="hidden" name="challenge" value="'+challenge+'"><input type="hidden" name="state" value="'+state+'"><input type="hidden" name="mode" value="'+mode+'"><input type="hidden" name="approval" value="'+proof+'"><button type="submit">Connect Practice Planner</button></form><p><a href="'+PLANNER+'">Cancel</a></p>');
    response.headers.set('Referrer-Policy','same-origin');
    return response;
  } catch { return json({error:'Calendar attendance is temporarily unavailable.'},503); }
}
export async function POST(req) {
  try {
    if ((req.headers.get('content-type')||'').startsWith('application/x-www-form-urlencoded')) {
      const form=await req.formData();
      const challenge=form.get('challenge'),state=form.get('state'),mode=form.get('mode')||'redirect';
      if (!authorizeSessionForm(req,form)&&!authorizeForm(req,form)) return html('<p>For your security, this approval has expired or is invalid. Return to the Practice Planner and select Connect Calendar again.</p><a class="button" href="'+PLANNER+'">Back to Practice Planner</a>',403);
      if (form.get('action')!=='authorize'||!validKey(challenge)||!validKey(state)) return json({error:'Invalid connection request.'},400);
      const session=await getAdminSession();
      if (!session) return html('<p>Sign into the Calendar as a coach, then reconnect from the Practice Planner.</p><a href="'+PLANNER+'">Practice Planner</a>',401);
      const q=await table(),code=randomKey();
      await q`DELETE FROM planner_sync_grants WHERE expires_at<=NOW()`;
      await q`INSERT INTO planner_sync_grants(key_hash,kind,challenge,role,coach_id,expires_at)
        VALUES (${digest(code)},'code',${mode==='pair'?pairChallenge(challenge,state):challenge},${session.role},${session.id??null},NOW()+INTERVAL '15 minutes')`;
      const response=mode==='pair'?html('<p>Calendar access approved. Return to your original Practice Planner window. The connection will finish automatically, even if the Planner is installed as a separate Mac app.</p><p>You can close this Calendar tab.</p>'):redirect(PLANNER+'/api/attendance/callback?'+new URLSearchParams({code,state}));
      response.headers.set('Set-Cookie',APPROVAL_COOKIE+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
      return response;
    }
    const body=await req.json();
    if (body.action==='exchange'||body.action==='pair') {
      const pairing=body.action==='pair';
      if (!validKey(body.verifier)||(pairing?!validKey(body.state):!validKey(body.code))) return json({error:'Invalid authorization request.'},400);
      const q=await table();
      const expected=digest(body.verifier);
      if(pairing){
        // The same short-lived pairing secret always recovers the same read-only token.
        // Conversion is atomic, so a network interruption never consumes approval without making the token recoverable.
        const token=pairedAccessToken(body.verifier,body.state), binding=pairChallenge(expected,body.state);
        await q`WITH approval AS (
          DELETE FROM planner_sync_grants WHERE kind='code' AND challenge=${binding} AND expires_at>NOW() RETURNING role,coach_id
        )
        INSERT INTO planner_sync_grants(key_hash,kind,challenge,role,coach_id,expires_at)
        SELECT ${digest(token)},'access',${binding},role,coach_id,NOW()+INTERVAL '7 days' FROM approval LIMIT 1
        ON CONFLICT (key_hash) DO NOTHING`;
        const rows=await q`SELECT role,coach_id,expires_at FROM planner_sync_grants WHERE key_hash=${digest(token)} AND kind='access' AND challenge=${binding} AND expires_at>NOW()`;
        if(!rows.length)return json({pending:true},202);
        if(!await currentSession(rows[0]))return json({error:'Calendar coach authorization is no longer valid.'},401);
        return json({token,expiresIn:Math.max(0,Math.floor((new Date(rows[0].expires_at).getTime()-Date.now())/1000))});
      }
      const rows=await q`DELETE FROM planner_sync_grants WHERE key_hash=${digest(body.code)} AND kind='code' AND challenge=${expected} AND expires_at>NOW() RETURNING role,coach_id`;
      if (!await currentSession(rows[0])) return json({error:'Authorization expired or no longer valid.'},401);
      const token=randomKey();
      await q`INSERT INTO planner_sync_grants(key_hash,kind,role,coach_id,expires_at) VALUES (${digest(token)},'access',${rows[0].role},${rows[0].coach_id??null},NOW()+INTERVAL '7 days')`;
      return json({token,expiresIn:GRANT_SECONDS});
    }
    if (body.action==='disconnect') {
      const token=tokenFrom(req);
      if (!token) return json({error:'Missing connection.'},401);
      const q=await table();
      await q`DELETE FROM planner_sync_grants WHERE key_hash=${digest(token)} AND kind='access'`;
      return json({ok:true});
    }
    return json({error:'Invalid action.'},400);
  } catch { return json({error:'Calendar attendance is temporarily unavailable.'},503); }
}
