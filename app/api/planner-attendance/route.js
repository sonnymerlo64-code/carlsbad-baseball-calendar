import { getAdminSession } from '../../../lib/auth';
import { listAbsences } from '../../../lib/accounts';
import { coversLevel, validDate } from '../../../lib/security';
export const dynamic = 'force-dynamic';
export async function GET(req) {
 const session = await getAdminSession();
 const u = new URL(req.url), date=u.searchParams.get('date'), team=u.searchParams.get('team');
 const level=team==='Freshman'?'Frosh':team;
 if(!session) return new Response('Sign in to the Calendar App as a coach, then retry the sync.',{status:401,headers:{'Cache-Control':'no-store'}});
 if(!validDate(date)||!['Varsity','JV','Frosh'].includes(level)||!coversLevel(session,level)) return new Response('Invalid date or unauthorized team.',{status:403});
 const events=await listAbsences({team:'All',from:date,to:date,session});
 const names=[...new Set(events.filter(e=>/practice/i.test(e.event_type||e.event_name)&&!/cancel/i.test(e.status)&&[level,'All',...(level==='Varsity'?[]:['JV/Frosh'])].includes(e.team)).flatMap(e=>e.absences.filter(a=>a.active&&[level,...(level==='Varsity'?[]:['JV/Frosh'])].includes(a.team)).map(a=>a.name)))];
 const payload=JSON.stringify({type:'cb-attendance',date,team,names}).replace(/</g,'\\u003c');
 return new Response('<!doctype html><meta charset="utf-8"><title>Transfer attendance</title><h2>Coach attendance sync</h2><p>'+names.length+' reported absent for this practice date.</p><button id="send">Apply to Practice Planner</button><script>document.getElementById("send").onclick=()=>{if(window.opener){window.opener.postMessage('+payload+', "https://cbhspracticeplanner.app");window.close()}else{document.body.textContent="Open this page from the Practice Planner."}}</script>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
}
