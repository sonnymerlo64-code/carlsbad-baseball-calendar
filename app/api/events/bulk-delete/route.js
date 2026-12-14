import {NextResponse} from 'next/server';
import {ensureDb,sql} from '../../../../lib/db';
import {getAdminSession} from '../../../../lib/auth';
import {coversLevel} from '../../../../lib/security';
export async function POST(req){
 const session=await getAdminSession();
 if(!session)return NextResponse.json({error:'Unauthorized'},{status:401});
 try{
  const {ids}=await req.json();
  if(!Array.isArray(ids)||!ids.length||ids.length>500||ids.some(id=>!Number.isSafeInteger(id)||id<=0)||new Set(ids).size!==ids.length){
   return NextResponse.json({error:'Select between 1 and 500 unique events.'},{status:400});
  }
  await ensureDb();const q=sql();
  const current=await q`SELECT id, team FROM events WHERE id=ANY(${ids}::int[])`;
  if(current.some(row=>!coversLevel(session,row.team)))return NextResponse.json({error:'That level is outside your team.'},{status:403});
  const result=await q`DELETE FROM events WHERE id=ANY(${ids}::int[]) RETURNING id`;
  return NextResponse.json({deleted:result.length});
 }catch(e){return NextResponse.json({error:'Bulk delete failed'},{status:500})}
}
