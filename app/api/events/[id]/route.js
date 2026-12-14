import {NextResponse} from 'next/server';
import {ensureDb,sql} from '../../../../lib/db';
import {getAdminSession} from '../../../../lib/auth';
import {coversLevel} from '../../../../lib/security';

function blocked(session, level) {
  if (!session) return NextResponse.json({error:'Unauthorized'},{status:401});
  if (!coversLevel(session, level)) return NextResponse.json({error:'That level is outside your team.'},{status:403});
  return null;
}

export async function PUT(req,{params}){
  const session=await getAdminSession();
  if(!session)return NextResponse.json({error:'Unauthorized'},{status:401});
  await ensureDb();
  const b=await req.json(),q=sql();
  const current=await q`SELECT team FROM events WHERE id=${params.id}`;
  if(!current.length)return NextResponse.json({error:'Event not found'},{status:404});
  const deny=blocked(session,current[0].team)||blocked(session,b.team);
  if(deny)return deny;
  const r=await q`UPDATE events SET date=${b.date},time=${b.time||''},arrival_time=${b.arrival_time||''},team=${b.team},opponent=${b.opponent||''},home_away=${b.home_away||'TBD'},location=${b.location||''},address=${b.address||''},status=${b.status||'Scheduled'},event_name=${b.event_name||b.opponent||''},event_type=${b.event_type||'Game'},bus_departure=${b.bus_departure||''},uniform=${b.uniform||''},notes=${b.notes||''} WHERE id=${params.id} RETURNING *`;
  return NextResponse.json(r[0]);
}
export async function DELETE(req,{params}){
  const session=await getAdminSession();
  if(!session)return NextResponse.json({error:'Unauthorized'},{status:401});
  await ensureDb();
  const q=sql();
  const current=await q`SELECT team FROM events WHERE id=${params.id}`;
  if(!current.length)return NextResponse.json({error:'Event not found'},{status:404});
  const deny=blocked(session,current[0].team);
  if(deny)return deny;
  await q`DELETE FROM events WHERE id=${params.id}`;
  return NextResponse.json({ok:true});
}
