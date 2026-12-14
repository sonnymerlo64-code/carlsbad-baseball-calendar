import {NextResponse} from 'next/server';
import {ensureDb,sql} from '../../../lib/db';
import {isAdmin} from '../../../lib/auth';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>NextResponse.json(data,{status});
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
async function mutate(req,method){
 if(!(await isAdmin()))return reply({error:'Unauthorized'},401);
 try{
 const b=await req.json(),id=Number(b.id);
 if(method!=='POST'&&(!Number.isSafeInteger(id)||id<1))return reply({error:'Invalid ID'},400);
 if(method!=='DELETE'&&(!validDate(b.start_date)||!validDate(b.end_date)||b.end_date<b.start_date||typeof b.title!=='string'||!b.title.trim()||b.title.length>200||String(b.subtitle||'').length>1000))return reply({error:'Enter a title and valid start/end dates.'},400);
 await ensureDb();const q=sql();let rows;
 if(method==='DELETE')rows=await q`DELETE FROM schedule_banners WHERE id=${id} RETURNING id`;
 else if(method==='PUT')rows=await q`UPDATE schedule_banners SET title=${b.title.trim()},subtitle=${String(b.subtitle||'')},start_date=${b.start_date},end_date=${b.end_date} WHERE id=${id} RETURNING *`;
 else rows=await q`INSERT INTO schedule_banners(title,subtitle,start_date,end_date) VALUES(${b.title.trim()},${String(b.subtitle||'')},${b.start_date},${b.end_date}) RETURNING *`;
 return rows.length?reply(rows[0]):reply({error:'Special date not found'},404);
 }catch(e){return reply({error:'Unable to save special date'},500)}
}
export const POST=req=>mutate(req,'POST');
export const PUT=req=>mutate(req,'PUT');
export const DELETE=req=>mutate(req,'DELETE');
