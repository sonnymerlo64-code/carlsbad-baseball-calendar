import {getAdminSession,getPlayerSession,noStore} from '../../../lib/auth';
import {ensureDb,sql} from '../../../lib/db';
import {coversLevel,eventAppliesToPlayer,intId} from '../../../lib/security';
export const dynamic='force-dynamic';
export const runtime='nodejs';
async function context(){
 if(!process.env.SESSION_SECRET || process.env.SESSION_SECRET==='dev-secret') return null;
 const admin=await getAdminSession(); const player=admin?null:await getPlayerSession();
 if(!admin&&!player)return null;
 await ensureDb(); const q=sql();
 await q`CREATE TABLE IF NOT EXISTS scouting_reports (id SERIAL PRIMARY KEY,event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, title TEXT NOT NULL,pdf TEXT NOT NULL,created_at TIMESTAMPTZ DEFAULT NOW())`;
 await q`CREATE TABLE IF NOT EXISTS scouting_reviews (report_id INTEGER REFERENCES scouting_reports(id) ON DELETE CASCADE,player_id INTEGER REFERENCES players(id) ON DELETE CASCADE,reviewed_at TIMESTAMPTZ DEFAULT NOW(),PRIMARY KEY(report_id,player_id))`;
 return {admin,player,q};
}
function allowed(c,team){return c.admin?coversLevel(c.admin,team):eventAppliesToPlayer(team,c.player.team)}
function sameOrigin(req){return req.headers.get('origin')===new URL(req.url).origin}
export async function GET(req){
 try{
 const c=await context();if(!c)return noStore({error:'Sign in required'},401);
 const {q,admin,player}=c;const url=new URL(req.url);const id=intId(url.searchParams.get('pdf'));const reviews=intId(url.searchParams.get('reviews'));
 if(id||reviews){
 const rows=await q`SELECT r.id,e.team FROM scouting_reports r JOIN events e ON e.id=r.event_id WHERE r.id=${id||reviews}`;
 if(!rows[0]||!allowed(c,rows[0].team))return noStore({error:'Not found'},404);
 if(reviews){if(!admin)return noStore({error:'Forbidden'},403);
 const roster=await q`SELECT p.name,p.team,v.reviewed_at FROM players p LEFT JOIN scouting_reviews v ON v.player_id=p.id AND v.report_id=${reviews} WHERE p.active ORDER BY p.name`;
 return noStore({reviews:roster.filter(p=>eventAppliesToPlayer(rows[0].team,p.team))});}
 const data=await q`SELECT pdf FROM scouting_reports WHERE id=${id}`;
 if(!data[0])return noStore({error:'Not found'},404);
 return new Response(Buffer.from(data[0].pdf,'base64'),{headers:{'Content-Type':'application/pdf','Content-Disposition':'inline; filename="scouting-report.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'self'"}});
 }
 const reports=await q`SELECT r.id,r.title,r.event_id,e.team,e.date,e.opponent,e.event_name FROM scouting_reports r JOIN events e ON e.id=r.event_id ORDER BY e.date DESC,r.id DESC`;
 const seen=player?await q`SELECT report_id FROM scouting_reviews WHERE player_id=${player.id}`:[];
 const events=admin?await q`SELECT id,team,date,opponent,event_name FROM events WHERE event_type='Game' ORDER BY date DESC`:[];
 return noStore({role:admin?'coach':'player',name:admin?.name||player.name,reports:reports.filter(r=>allowed(c,r.team)).map(r=>({...r,reviewed:seen.some(s=>Number(s.report_id)===Number(r.id))})),events:events.filter(e=>allowed(c,e.team))});
 }catch{return noStore({error:'Unable to load scouting reports'},500)}
}
export async function POST(req){
 try{
 if(!sameOrigin(req))return noStore({error:'Forbidden'},403);
 const c=await context();if(!c)return noStore({error:'Sign in required'},401);
 const {q,admin,player}=c;const b=await req.json();
 if(b.action==='review'){
 if(!player)return noStore({error:'Players only'},403);
 const id=intId(b.id);if(!id)return noStore({error:'Invalid report'},400);
 const rows=await q`SELECT e.team FROM scouting_reports r JOIN events e ON e.id=r.event_id WHERE r.id=${id}`;
 if(!rows[0]||!allowed(c,rows[0].team))return noStore({error:'Not found'},404);
 await q`INSERT INTO scouting_reviews(report_id,player_id) VALUES(${id},${player.id}) ON CONFLICT DO NOTHING`;
 return noStore({ok:true});
 }
 if(!admin)return noStore({error:'Coaches only'},403);
 if(b.action==='delete'){
 const id=intId(b.id);const rows=await q`SELECT e.team FROM scouting_reports r JOIN events e ON e.id=r.event_id WHERE r.id=${id}`;
 if(!rows[0]||!allowed(c,rows[0].team))return noStore({error:'Not found'},404);
 await q`DELETE FROM scouting_reports WHERE id=${id}`;return noStore({ok:true});
 }
 if(b.action!=='upload')return noStore({error:'Invalid action'},400);
 const eventId=intId(b.event_id),title=String(b.title||'').trim().slice(0,120),pdf=b.pdf;
 if(!eventId||!title||typeof pdf!=='string'||pdf.length>4000000||!/^JVBERi0[A-Za-z0-9+/=]*$/.test(pdf))return noStore({error:'Choose a PDF under 3 MB and enter a title'},400);
 const rows=await q`SELECT team FROM events WHERE id=${eventId} AND event_type='Game'`;
 if(!rows[0]||!allowed(c,rows[0].team))return noStore({error:'Game not available'},403);
 const result=await q`INSERT INTO scouting_reports(event_id,title,pdf) VALUES(${eventId},${title},${pdf}) RETURNING id`;
 return noStore({id:result[0].id},201);
 }catch{return noStore({error:'Unable to save scouting report'},500)}
}
