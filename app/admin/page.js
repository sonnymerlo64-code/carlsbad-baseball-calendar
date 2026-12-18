'use client';
import { useEffect, useState } from 'react';
import { AbsencesPanel, CoachesPanel, RosterPanel } from './manage';

const EMPTY = {date:'',time:'',arrival_time:'',team:'Varsity',opponent:'',home_away:'TBD',location:'',address:'',status:'Scheduled',event_name:'',event_type:'Game',bus_departure:'',uniform:'',notes:''};
const LEVELS=['Varsity','JV','Frosh','JV/Frosh','All'];
const TYPES=['Game','Practice','Tournament','Tryout','Camp','Travel','Team Event'];

function d(v){ return String(v || '').slice(0,10); }
function timeInput(v){
  const m=String(v||'').match(/^(\d{1,2}):(\d{2})/);
  return m ? `${String(Number(m[1])).padStart(2,'0')}:${m[2]}` : '';
}
function time12(v){
  const m=String(v||'').match(/^(\d{1,2}):(\d{2})/);
  if(!m) return v || 'TBD';
  let h=Number(m[1]); const min=m[2];
  const ap=h>=12?'PM':'AM'; h=h%12||12;
  return `${h}:${min} ${ap}`;
}
function localDateKey(n){return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`}
function cls(v){ return String(v||'all').toLowerCase().replace(/\//g,'-').replace(/\s+/g,'-'); }

function gameDisplayName(e){const name=e.opponent||e.event_name||'Game';return e.event_type==='Game'&&String(e.home_away||'').toLowerCase()==='away'?'@ '+String(name).replace(/^@\s*/,''):name;}
export default function AdminPage(){
  const [loggedIn,setLoggedIn]=useState(false);
  const [password,setPassword]=useState('');
  const [coachPin,setCoachPin]=useState('');
  const [role,setRole]=useState('');
  const [who,setWho]=useState('');
  const [levels,setLevels]=useState(null);
  const [coachTeam,setCoachTeam]=useState('');
  const [lockedEvent,setLockedEvent]=useState(false);
  const [view,setView]=useState('calendar');
  const [absenceCounts,setAbsenceCounts]=useState({});
  const [authReady,setAuthReady]=useState(false);
  const [events,setEvents]=useState([]);
  const [banners,setBanners]=useState([]);
  const [holidayOpen,setHolidayOpen]=useState(false);
  const [holiday,setHoliday]=useState({title:'',subtitle:'',start_date:'',end_date:''});
  const [holidayBusy,setHolidayBusy]=useState(false);
  const [holidayError,setHolidayError]=useState('');
  function editHoliday(b){setHoliday(b?{...b,start_date:d(b.start_date),end_date:d(b.end_date)}:{title:'',subtitle:'',start_date:localDateKey(month),end_date:localDateKey(month)});setHolidayError('');setHolidayOpen(true)}
  async function saveHoliday(method){
    if(holidayBusy)return;
    if(method==='DELETE'&&!window.confirm('Delete this special date? Games and practices will remain unchanged.'))return;
    setHolidayBusy(true);setHolidayError('');
    try{const r=await fetch('/api/banners',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(holiday)});const x=await r.json();if(!r.ok)throw Error(x.error||'Unable to save');await load();editHoliday(null);setHolidayError(method==='DELETE'?'Deleted.':'Saved.')}
    catch(e){setHolidayError(e.message)}finally{setHolidayBusy(false)}
  }
  const [message,setMessage]=useState('');
  const [month,setMonth]=useState(()=>{const n=new Date();return new Date(n.getFullYear(),n.getMonth(),1)});
  const [todayKey,setTodayKey]=useState(()=>localDateKey(new Date()));
  useEffect(()=>{
    const refreshToday=()=>{
      const n=new Date(), nextKey=localDateKey(n);
      setTodayKey(prevKey=>{
        if(prevKey!==nextKey){
          setMonth(prev=>{
            const [py,pm]=prevKey.split('-').map(Number);
            const wasCurrent=prev.getFullYear()===py&&prev.getMonth()===pm-1;
            return wasCurrent ? new Date(n.getFullYear(),n.getMonth(),1) : prev;
          });
        }
        return nextKey;
      });
    };
    refreshToday();
    const timer=setInterval(refreshToday,30000);
    window.addEventListener('focus',refreshToday);
    document.addEventListener('visibilitychange',refreshToday);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',refreshToday);document.removeEventListener('visibilitychange',refreshToday)};
  },[]);
  const [filter,setFilter]=useState('All');
  const [selectMode,setSelectMode]=useState(false);
  const [selectedIds,setSelectedIds]=useState([]);
  const [bulkType,setBulkType]=useState('All');
  const [bulkFrom,setBulkFrom]=useState('');
  const [bulkTo,setBulkTo]=useState('');
  const [bulkBusy,setBulkBusy]=useState(false);
  const [bulkNotice,setBulkNotice]=useState('');
  const toggleSelected=id=>setSelectedIds(a=>a.includes(Number(id))?a.filter(x=>x!==Number(id)):[...a,Number(id)]);
  function exitSelection(){setSelectMode(false);setSelectedIds([]);setBulkNotice('')}
  async function deleteSelected(){
    if(!selectedIds.length||bulkBusy)return;
    if(!window.confirm(`Permanently delete ${selectedIds.length} selected event(s)? This cannot be undone.`))return;
    setBulkBusy(true);setBulkNotice('');
    try{
      const r=await fetch('/api/events/bulk-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:selectedIds})});
      const x=await r.json();if(r.status===401){endSession();exitSelection();return}
      if(!r.ok)throw Error(x.error||'Unable to delete selected events');
      await load();setSelectedIds([]);setBulkNotice(`Deleted ${x.deleted} events.`);
    }catch(e){setBulkNotice(e.message)}finally{setBulkBusy(false)}
  }

  const [open,setOpen]=useState(false);
  const [editId,setEditId]=useState(null);
  const [form,setForm]=useState(EMPTY);
  const [importOpen,setImportOpen]=useState(false);
  const [importRows,setImportRows]=useState([]);
  const [importPreview,setImportPreview]=useState([]);
  const [importError,setImportError]=useState('');
  const [importBusy,setImportBusy]=useState(false);
  const [importName,setImportName]=useState('');
  const fields=['date','team','opponent','time','arrival_time','home_away','location','address','bus_departure','uniform','notes','status'];
  function normalizeDate(v){
    if(typeof v==='number'){const d=new Date(Math.round((v-25569)*86400000));return Number.isNaN(d.getTime())?'':d.toISOString().slice(0,10)}
    const s=String(v??'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;
    const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?`${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`:s;
  }
  async function readGameFile(file){
    if(!file)return;setImportError('');setImportPreview([]);setImportName(file.name);
    try{
      const XLSX=await import('xlsx');
      const book=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true});
      const sheet=book.Sheets[book.SheetNames[0]];
      const records=XLSX.utils.sheet_to_json(sheet,{defval:'',raw:false});
      const aliases={'Date':'date','Team':'team','Opponent':'opponent','Game Time':'time','Arrival Time':'arrival_time','Home/Away':'home_away','Location':'location','Address':'address','Bus Departure':'bus_departure','Uniform':'uniform','Notes':'notes','Status':'status'};
      const rows=records.map(obj=>{const r={};for(const [k,v] of Object.entries(obj)){const f=aliases[k.trim()]||fields.includes(k.trim())&&k.trim();if(f)r[f]=String(v??'').trim()}r.date=normalizeDate(r.date);return r}).filter(r=>Object.values(r).some(Boolean));
      if(!rows.length||rows.length>500)throw Error('Upload 1–500 rows. Use the provided template.');
      setImportRows(rows);await previewGameRows(rows);
    }catch(e){setImportError(e.message||'Could not read spreadsheet')}
  }
  async function previewGameRows(rows){
    setImportBusy(true);
    try{const r=await fetch('/api/games/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows,commit:false})});const x=await r.json();if(!r.ok)throw Error(x.error||'Preview failed');setImportPreview(x.preview||[])}
    catch(e){setImportError(e.message)}finally{setImportBusy(false)}
  }
  async function confirmGameImport(){
    if(!importRows.length||importPreview.some(x=>x.errors.length))return;
    setImportBusy(true);setImportError('');
    try{const r=await fetch('/api/games/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:importRows,commit:true})});const x=await r.json();if(!r.ok){if(x.preview)setImportPreview(x.preview);throw Error(x.error||'Import failed')}await load();setImportRows([]);setImportPreview([]);setImportName('');setImportError('Imported '+x.created+' games successfully.');}
    catch(e){setImportError(e.message)}finally{setImportBusy(false)}
  }

  const [practiceOpen,setPracticeOpen]=useState(false);
  const [practiceMonth,setPracticeMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const [practiceDates,setPracticeDates]=useState([]);
  const [practiceTeams,setPracticeTeams]=useState(['Varsity']);
  const [practiceTime,setPracticeTime]=useState('15:30');
  const [practiceArrival,setPracticeArrival]=useState('');
  const [practiceLocation,setPracticeLocation]=useState('Carlsbad High School');
  const [practiceAddress,setPracticeAddress]=useState('3557 Lancer Way, Carlsbad, CA 92008');
  const [practiceName,setPracticeName]=useState('Practice');
  const [practiceNotes,setPracticeNotes]=useState('');
  const [practiceSaving,setPracticeSaving]=useState(false);
  const [practiceMessage,setPracticeMessage]=useState('');
  const [templateDays,setTemplateDays]=useState([1,3,5]);
  const [templateEnd,setTemplateEnd]=useState('');
  const togglePracticeDate=(date)=>setPracticeDates(a=>a.includes(date)?a.filter(x=>x!==date):[...a,date].sort());
  function addTemplate(){
    if(!templateEnd){setPracticeMessage('Choose a template end date first.');return}
    const start=localDateKey(practiceMonth);
    if(templateEnd<start){setPracticeMessage('End date must be on or after the displayed month.');return}
    const out=[];const cursor=new Date(start+'T12:00:00');const last=new Date(templateEnd+'T12:00:00');
    for(let i=0;cursor<=last&&i<366;i++,cursor.setDate(cursor.getDate()+1)){if(templateDays.includes(cursor.getDay()))out.push(localDateKey(cursor))}
    setPracticeDates(a=>[...new Set([...a,...out])].sort());setPracticeMessage(out.length+' template dates selected. Review and remove any unwanted dates before saving.');
  }
  function copyPracticeWeek(){
    const first=localDateKey(practiceMonth);const base=new Date(first+'T12:00:00');const shift=(base.getDay()+6)%7;base.setDate(base.getDate()-shift);
    const end=new Date(base);end.setDate(end.getDate()+6);
    const picked=practiceDates.filter(x=>x>=localDateKey(base)&&x<=localDateKey(end));
    if(!picked.length){setPracticeMessage('Select dates in the first displayed week before copying.');return}
    const next=picked.map(x=>{const d=new Date(x+'T12:00:00');d.setDate(d.getDate()+7);return localDateKey(d)});
    setPracticeDates(a=>[...new Set([...a,...next])].sort());setPracticeMessage('Copied '+next.length+' practice dates into the following week.');
  }
  const practiceConflicts=practiceDates.flatMap(date=>practiceTeams.flatMap(team=>events.filter(ev=>d(ev.date)===date&&(ev.team===team||ev.team==='All')&&ev.status!=='Canceled').map(ev=>({date,team,title:ev.event_name||ev.opponent||ev.event_type,time:ev.time||''}))));
  async function savePractices(){
    if(!practiceDates.length||!practiceTeams.length){setPracticeMessage('Choose practice dates and at least one team.');return}
    setPracticeSaving(true);setPracticeMessage('');
    try{
      const r=await fetch('/api/practices/batch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dates:practiceDates,teams:practiceTeams,time:practiceTime,arrival_time:practiceArrival,location:practiceLocation,address:practiceAddress,name:practiceName,notes:practiceNotes})});
      const x=await r.json();if(!r.ok)throw Error(x.error||'Could not save practices');
      await load();setPracticeDates([]);setPracticeMessage('Created '+x.created+' practices.'+(x.skipped?.length?' Skipped '+x.skipped.length+' duplicates.':''));
    }catch(e){setPracticeMessage(e.message)}finally{setPracticeSaving(false)}
  }

  const [venues,setVenues]=useState([]);
  const [homeFields,setHomeFields]=useState([]);
  const [venueOpen,setVenueOpen]=useState(false);
  const [venueId,setVenueId]=useState(null);
  const [venue,setVenue]=useState({name:'',address:'',place_id:'',notes:''});
  const [venueQuery,setVenueQuery]=useState('');
  const [venueResults,setVenueResults]=useState([]);
  const [venueError,setVenueError]=useState('');
  async function loadVenues(){const r=await fetch('/api/venues');if(r.ok){const x=await r.json();setVenues(x.venues||[]);setHomeFields(x.homeFields||[])}}
  useEffect(()=>{if(loggedIn)loadVenues()},[loggedIn]);
  useEffect(()=>{if(!venueOpen||venueQuery.trim().length<3){setVenueResults([]);return}const c=new AbortController();const t=setTimeout(async()=>{try{const r=await fetch('/api/places/search?q='+encodeURIComponent(venueQuery),{signal:c.signal});const x=await r.json();if(!r.ok)throw Error(x.error||'Lookup failed');setVenueResults(x.results||[]);setVenueError('')}catch(e){if(e.name!=='AbortError')setVenueError(e.message)}},450);return()=>{clearTimeout(t);c.abort()}},[venueQuery,venueOpen]);
  async function saveVenue(e){e.preventDefault();const r=await fetch(venueId?'/api/venues/'+venueId:'/api/venues',{method:venueId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(venue)});if(!r.ok){setVenueError('Could not save venue');return}await loadVenues();setVenue({name:'',address:'',place_id:'',notes:''});setVenueId(null);setVenueQuery('');setVenueError('Venue saved')}
  async function deleteVenue(){if(!venueId||!confirm('Delete venue?'))return;await fetch('/api/venues/'+venueId,{method:'DELETE'});await loadVenues();setVenue({name:'',address:'',place_id:'',notes:''});setVenueId(null)}
  async function saveHomeField(team,id){const r=await fetch('/api/home-fields',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({team,venue_id:id||null})});if(r.ok)await loadVenues();else setVenueError('Unable to set home field')}
  function homeVenue(team){const id=homeFields.find(x=>x.team===team)?.venue_id;return venues.find(x=>x.id===id)}
  function selectVenue(id){const v=venues.find(x=>String(x.id)===String(id));if(v)setForm(f=>({...f,location:v.name,address:v.address}))}
  const [teams,setTeams]=useState([]);
  const [libraryOpen,setLibraryOpen]=useState(false);
  const blankTeam={name:'',address:'',field_address:'',field_name:'',place_id:'',notes:''};
  const [school,setSchool]=useState(blankTeam);
  const [schoolId,setSchoolId]=useState(null);
  const [query,setQuery]=useState('');
  const [results,setResults]=useState([]);
  const [lookupError,setLookupError]=useState('');
  async function loadTeams(){const r=await fetch('/api/teams');if(r.ok){const x=await r.json();setTeams(x.teams||[])}}
  useEffect(()=>{if(loggedIn)loadTeams()},[loggedIn]);
  useEffect(()=>{if(!libraryOpen||query.trim().length<3){setResults([]);return}const c=new AbortController();const t=setTimeout(async()=>{try{const r=await fetch('/api/schools/search?q='+encodeURIComponent(query),{signal:c.signal});const x=await r.json();if(!r.ok)throw Error(x.error);setResults(x.results||[]);setLookupError('')}catch(e){if(e.name!=='AbortError')setLookupError(e.message)}},450);return()=>{clearTimeout(t);c.abort()}},[query,libraryOpen]);
  async function saveSchool(e){e.preventDefault();const r=await fetch(schoolId?'/api/teams/'+schoolId:'/api/teams',{method:schoolId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(school)});if(!r.ok){setMessage('Unable to save school');return}await loadTeams();setSchool(blankTeam);setSchoolId(null);setQuery('');setMessage('School saved')}
  async function deleteSchool(id=schoolId){
    if(!id)return;
    const selected=teams.find(t=>String(t.id)===String(id));
    if(!window.confirm(`Delete ${selected?.name||'this school'} from the School Library? Existing games will remain on the calendar.`))return;
    try{const r=await fetch('/api/teams/'+id,{method:'DELETE'});if(!r.ok){const x=await r.json().catch(()=>({}));throw Error(x.error||'Unable to delete school')}await loadTeams();if(String(schoolId)===String(id)){setSchool(blankTeam);setSchoolId(null)}setMessage('School deleted. Existing games were not changed.')}catch(e){setMessage(e.message)}
  }
  function selectOpponent(name){
    const t=teams.find(x=>x.name===name);if(!t)return;
    setForm(f=>{const home=homeVenue(f.team);const location=f.home_away==='Home'?(home?.name||'Carlsbad High School'):(t.field_name||t.name);const address=f.home_away==='Home'?(home?.address||'3557 Lancer Way, Carlsbad, CA 92008'):(t.field_address||t.address||'');return {...f,opponent:t.name,event_name:f.event_type==='Game'?t.name:f.event_name,location,address}})
  }
  function selectHomeAway(v){setForm(f=>{const t=teams.find(x=>x.name===f.opponent);const hv=homeVenue(f.team);return {...f,home_away:v,...(v==='Home'?{location:hv?.name||'Carlsbad High School',address:hv?.address||'3557 Lancer Way, Carlsbad, CA 92008'}:t?{location:t.field_name||t.name,address:t.field_address||t.address||''}:{})}})}


  useEffect(function(){ load(); },[]);
  useEffect(function(){
    let cancel=false;
    (async()=>{
      try{
        const r=await fetch('/api/session',{cache:'no-store'});
        if(r.ok){
          const x=await r.json();
          if(!cancel){setLoggedIn(true);setRole(x.role||'');setWho(x.name||'');setCoachTeam(x.team||'');setLevels(x.role==='coach'?x.levels||[]:null);}
        }
      }catch(e){}
      finally{if(!cancel)setAuthReady(true)}
    })();
    return()=>{cancel=true};
  },[]);
  useEffect(function(){
    if(!loggedIn||view!=='calendar')return;
    let cancel=false;
    (async()=>{
      try{
        const r=await fetch('/api/absences/counts',{cache:'no-store'});
        if(r.status===401){if(!cancel){setLoggedIn(false);setRole('');setWho('');}return}
        if(!r.ok)return;
        const x=await r.json();
        if(!cancel)setAbsenceCounts(x.counts||{});
      }catch(e){}
    })();
    return()=>{cancel=true};
  },[loggedIn,view,events]);

  async function load(){
    try{
      const r=await fetch('/api/events',{cache:'no-store'});
      const x=await r.json();
      if(!r.ok) throw new Error(x.error || 'Unable to load schedule');
      setEvents(Array.isArray(x.events)?x.events:[]);
      setBanners(Array.isArray(x.banners)?x.banners:[]);
    }catch(e){ setMessage(e.message || 'Unable to load schedule'); }
  }
  function endSession(){setLoggedIn(false);setRole('');setWho('');setCoachTeam('');setLevels(null);setView('calendar');setAbsenceCounts({})}
  function canEditLevel(team){return !levels||levels.includes(team);}
  async function login(e){
    e.preventDefault(); setMessage('');
    try{
      const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});
      const x=await r.json().catch(()=>({}));
      if(!r.ok){setMessage(x.error||'Incorrect admin password');return;}
      setLoggedIn(true); setPassword(''); setRole(x.role||'super'); setWho(x.name||'Head coach'); setCoachTeam(''); setLevels(null); setView('calendar');
    }catch(e){setMessage('Unable to log in');}
  }
  async function loginPin(e){
    e.preventDefault(); setMessage('');
    try{
      const r=await fetch('/api/coach/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:coachPin})});
      const x=await r.json().catch(()=>({}));
      if(!r.ok){setMessage(x.error||'Incorrect PIN');return;}
      setLoggedIn(true); setCoachPin(''); setRole(x.role||'coach'); setWho(x.name||'Coach'); setCoachTeam(x.team||''); setLevels(x.levels||[]); setView('calendar');
    }catch(e){setMessage('Unable to log in');}
  }
  async function logout(){
    await fetch('/api/logout',{method:'POST'});
    endSession();
  }
  function add(date){
    const team=(levels||['Varsity']).find(level=>level!=='All')||'Varsity';
    setLockedEvent(false); setEditId(null); setForm({...EMPTY,team,date:date||''}); setOpen(true);
  }
  function edit(ev){
    setLockedEvent(!canEditLevel(ev.team));
    setEditId(ev.id);
    setForm({...EMPTY,...ev,date:d(ev.date),time:timeInput(ev.time),arrival_time:timeInput(ev.arrival_time),notes:String(ev.notes||'').replace(/V5_SOURCE_SEED/g,'').replace(' • ','').trim()});
    setOpen(true);
  }
  async function save(e){
    e.preventDefault(); setMessage('');
    const r=await fetch(editId?`/api/events/${editId}`:'/api/events',{method:editId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)});
    const saved=await r.json().catch(()=>({}));
    if(r.status===401){endSession();setOpen(false);setMessage('Please log in again');return;}
    if(!r.ok){setMessage(saved.error||'Unable to save event');return;}
    await load(); setOpen(false); setEditId(null); setForm(EMPTY);
  }
  async function remove(){
    if(!editId || !window.confirm('Delete this event?')) return;
    const r=await fetch(`/api/events/${editId}`,{method:'DELETE'});
    const removed=await r.json().catch(()=>({}));
    if(r.status===401){endSession();setOpen(false);setMessage('Please log in again');return;}
    if(!r.ok){setMessage(removed.error||'Unable to delete event');return;}
    await load(); setOpen(false); setEditId(null); setForm(EMPTY);
  }

  const y=month.getFullYear(), mo=month.getMonth();
  const first=new Date(y,mo,1).getDay(), count=new Date(y,mo+1,0).getDate();
  const prefix=`${y}-${String(mo+1).padStart(2,'0')}`;
  const visible=events.filter(ev=>filter==='All'||ev.team===filter||ev.team==='All');
  const bulkEligible=visible.filter(ev=>d(ev.date).startsWith(prefix)&&(bulkType==='All'||ev.event_type===bulkType)&&(!bulkFrom||d(ev.date)>=bulkFrom)&&(!bulkTo||d(ev.date)<=bulkTo));
  const eligibleIds=new Set(bulkEligible.map(ev=>Number(ev.id)));
  const selectedVisible=bulkEligible.filter(ev=>selectedIds.includes(Number(ev.id)));
  const monthBanners=banners.filter(b=>d(b.start_date).slice(0,7)<=prefix&&d(b.end_date).slice(0,7)>=prefix);

  if(!authReady){
    return <main className="wrap"><div className="card login"><h2>Coach Admin</h2><p className="muted">Checking your session…</p></div></main>;
  }
  if(!loggedIn){
    return <main className="wrap"><div className="card login">
      <img src="/carlsbad-logo.png" className="adminlogo" alt="Carlsbad Baseball"/>
      <h2>Coach Admin</h2><p className="muted">Assistant coaches sign in with a PIN. The head coach signs in with the admin password.</p>
      {message?<div className="error">{message}</div>:null}
      <form onSubmit={loginPin}><div className="field"><label htmlFor="coach-pin">Coach PIN</label><input id="coach-pin" inputMode="numeric" autoComplete="off" pattern="[0-9]*" maxLength={6} value={coachPin} onChange={e=>setCoachPin(e.target.value.replace(/\D/g,''))} required/></div>
      <div className="actions"><button type="submit">Sign in with PIN</button></div></form>
      <form onSubmit={login} className="headCoachLogin"><div className="field"><label htmlFor="admin-password">Head coach password</label><input id="admin-password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></div>
      <div className="actions"><button type="submit">Sign in as head coach</button><a className="btn secondary" href="/">View Calendar</a></div></form>
      <p className="signupLink"><a href="/admin/signup">New coach? Request a PIN</a></p>
    </div></main>;
  }

  return <main className="wrap">
    {message?<div className="error">{message}</div>:null}
    <section className="scheduleHero"><div><div className="eyebrow">COACH ADMIN</div><h2>Carlsbad Baseball Schedule</h2><p>Click an event to edit it. Use + to add an event.</p></div></section>
    <div className="adminTabs">
      <a className="btn secondary" href="/scouting">Scouting Reports</a>
      <button type="button" className={view==='calendar'?'':'secondary'} onClick={()=>setView('calendar')}>Calendar</button>
      <button type="button" className={view==='absences'?'':'secondary'} onClick={()=>setView('absences')}>Absences</button>
      <button type="button" className={view==='roster'?'':'secondary'} onClick={()=>setView('roster')}>Roster</button>
      {role==='super'?<button type="button" className={view==='coaches'?'':'secondary'} onClick={()=>setView('coaches')}>Coach PINs</button>:null}
      <button type="button" className="secondary" onClick={logout}>Log Out</button>
    </div>
    {who?<p className="adminWho">Signed in as <strong>{who}</strong>{role==='coach'?` · ${coachTeam||'unassigned'} coach`:''}</p>:null}
    {view==='absences'?<AbsencesPanel levels={levels} onUnauthorized={()=>{endSession();setMessage('Please log in again')}}/>:null}
    {view==='roster'?<RosterPanel superAdmin={role==='super'} levels={levels} onUnauthorized={()=>{endSession();setMessage('Please log in again')}}/>:null}
    {view==='coaches'&&role==='super'?<CoachesPanel onUnauthorized={()=>{endSession();setMessage('Please log in again')}}/>:null}
    {view==='calendar'?<>
    <div className="toolbar adminToolbar">
      <div className="navgroup"><button type="button" className="iconbtn" onClick={()=>setMonth(new Date(y,mo-1,1))}>‹</button><div className="monthnav">{month.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</div><button type="button" className="iconbtn" onClick={()=>setMonth(new Date(y,mo+1,1))}>›</button></div>
      <div className="filtergroup"><select value={filter} onChange={e=>setFilter(e.target.value)}>{['All','Varsity','JV','Frosh','JV/Frosh'].map(x=><option key={x} value={x}>{x}</option>)}</select></div>
      <button type="button" className="secondary" onClick={()=>{loadTeams();setLibraryOpen(true)}}>Manage HS Teams</button><button type="button" className="secondary" onClick={()=>{loadVenues();setVenueOpen(true)}}>Manage Venues</button><button type="button" className="secondary" onClick={()=>{setPracticeOpen(true);setPracticeMessage('')}}>+ Schedule Practices</button><button type="button" className="secondary" onClick={()=>{setImportOpen(true);setImportError('')}}>Import Games</button><button type="button" className="secondary" onClick={()=>selectMode?exitSelection():(setSelectMode(true),setBulkNotice(''))}>{selectMode?'Cancel Selection':'Select Events'}</button><button type="button" onClick={()=>add('')}>+ Add Event</button><a className="btn secondary" href="/print">Print Calendar</a><a className="btn secondary" href="/">Public View</a>
    </div>
    {selectMode?<section className="bulkPanel">
      <div className="bulkPanelHeader"><strong>Bulk Delete Events — {selectedIds.length} selected</strong><span>Showing eligible events in {month.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</span></div>
      <div className="bulkFilters"><label>Event type <select value={bulkType} onChange={e=>setBulkType(e.target.value)}><option value="All">All types</option>{TYPES.map(t=><option key={t} value={t}>{t}</option>)}</select></label><label>From <input type="date" value={bulkFrom} onChange={e=>setBulkFrom(e.target.value)}/></label><label>To <input type="date" value={bulkTo} onChange={e=>setBulkTo(e.target.value)}/></label></div>
      <div className="practiceTools"><button type="button" className="secondary" onClick={()=>setSelectedIds(a=>[...new Set([...a,...bulkEligible.map(ev=>Number(ev.id))])])}>Select All Matching ({bulkEligible.length})</button><button type="button" className="secondary" onClick={()=>setSelectedIds(a=>a.filter(id=>!eligibleIds.has(id)))}>Clear Matching</button><button type="button" className="secondary" onClick={()=>setSelectedIds([])}>Clear All</button><button type="button" className="danger" disabled={!selectedIds.length||bulkBusy} onClick={deleteSelected}>{bulkBusy?'Deleting…':`Delete Selected (${selectedIds.length})`}</button></div>
      {bulkNotice?<p role="status">{bulkNotice}</p>:null}
      <div className="bulkSelectionList">{bulkEligible.length?bulkEligible.map(ev=><label key={ev.id}><input type="checkbox" checked={selectedIds.includes(Number(ev.id))} onChange={()=>toggleSelected(ev.id)}/><span>{d(ev.date)} · {ev.team} · {ev.event_type} · {time12(ev.time)} · {ev.event_type==='Game'?gameDisplayName(ev):(ev.event_name||ev.opponent||'Event')}</span></label>):<p>No matching events in this month.</p>}</div>
      <p className="muted">The team filter above also applies. Selection is retained when changing months or filters until you clear it or leave selection mode.</p>
    </section>:null}
    <div className="legend"><span><i className="dot varsity"/>Varsity</span><span><i className="dot jv"/>JV</span><span><i className="dot frosh"/>Frosh</span><span><i className="dot combo"/>JV/Frosh</span><span><i className="dot all"/>All Levels</span></div>
    <div className="actions"><button type="button" className="secondary" onClick={()=>editHoliday(null)}>Manage Holidays &amp; Special Dates</button></div>
    {monthBanners.map(b=><button type="button" className="breakBanner" style={{width:'100%',textAlign:'left'}} key={String(b.id)} onClick={()=>editHoliday(b)}><b>{b.title}</b><span>{b.subtitle} · Edit</span></button>)}
    {holidayOpen&&<div className="modal"><div className="modalbox adminModal" style={{maxHeight:'90vh',overflowY:'auto'}}>
      <div className="modalhead"><h2>Holidays &amp; Special Dates</h2><button type="button" className="closebtn" disabled={holidayBusy} onClick={()=>setHolidayOpen(false)}>×</button></div>
      <div className="field"><label>Choose existing special date</label><select disabled={holidayBusy} value={holiday.id||''} onChange={e=>editHoliday(banners.find(b=>String(b.id)===e.target.value))}><option value="">+ New special date</option>{banners.map(b=><option key={b.id} value={b.id}>{b.title} ({d(b.start_date)} – {d(b.end_date)})</option>)}</select></div>
      <form className="grid2" onSubmit={e=>{e.preventDefault();saveHoliday(holiday.id?'PUT':'POST')}}>
      <div className="field full"><label>Name</label><input required maxLength={200} value={holiday.title} onChange={e=>setHoliday({...holiday,title:e.target.value})}/></div>
      <div className="field"><label>Start date</label><input required type="date" value={holiday.start_date} onChange={e=>setHoliday({...holiday,start_date:e.target.value})}/></div>
      <div className="field"><label>End date (inclusive)</label><input required type="date" min={holiday.start_date} value={holiday.end_date} onChange={e=>setHoliday({...holiday,end_date:e.target.value})}/></div>
      <div className="field full"><label>Notes (No School, No Practice, etc.)</label><textarea maxLength={1000} value={holiday.subtitle||''} onChange={e=>setHoliday({...holiday,subtitle:e.target.value})}/></div>
      <div className="actions full"><button disabled={holidayBusy} type="submit">{holiday.id?'Save Changes':'Add Special Date'}</button>{holiday.id&&<button disabled={holidayBusy} type="button" className="danger" onClick={()=>saveHoliday('DELETE')}>Delete</button>}<button disabled={holidayBusy} type="button" className="secondary" onClick={()=>setHolidayOpen(false)}>Close</button></div>
      </form>{holidayError&&<p role="status">{holidayError}</p>}<p className="muted">Special dates apply to all teams. They do not cancel or delete scheduled events.</p>
    </div></div>}
    <div className="calendar adminCalendar">
      {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=><div className="dow" key={x}>{x}</div>)}
      {Array.from({length:first},(_,i)=><div className="day empty" key={`e${i}`}/>)}
      {Array.from({length:count},(_,i)=>i+1).map(day=>{
        const ds=`${prefix}-${String(day).padStart(2,'0')}`;
        const dayEvents=visible.filter(ev=>d(ev.date)===ds);
        const dayBreaks=banners.filter(b=>d(b.start_date)<=ds&&d(b.end_date)>=ds);
        const isToday=ds===todayKey; return <div data-date={ds} className={`day ${dayBreaks.length?'breakday ':''}${isToday?'today':''}`} key={ds}>
          <div className="adminDayHead"><span className="num">{day}</span><button type="button" className="dayAdd" onClick={()=>add(ds)}>+</button></div>
          {dayBreaks.map(b=><div className="miniBreak" key={String(b.id)}>{b.title}</div>)}
          {dayEvents.map(ev=><button type="button" key={String(ev.id)} onClick={()=>selectMode?toggleSelected(ev.id):edit(ev)} className={`${selectMode&&selectedIds.includes(Number(ev.id))?'bulkChosen ':''}event team-${cls(ev.team)} type-${cls(ev.event_type)}`}>{selectMode?<span className="bulkCheck">{selectedIds.includes(Number(ev.id))?'☑':'☐'}</span>:null}<span className="eventteam">{ev.team}</span><span>{time12(ev.time)}</span><strong>{ev.event_type==='Game' ? gameDisplayName(ev) : (ev.event_name||ev.opponent||'Event')}</strong><em>{ev.event_type}</em>{Number(absenceCounts[String(ev.id)])>0?<span className="outCount">{absenceCounts[String(ev.id)]} out</span>:null}</button>)}
        </div>;
      })}
    </div>
    {venueOpen?<div className="modal" onClick={()=>setVenueOpen(false)}><div className="modalbox adminModal" onClick={e=>e.stopPropagation()}>
      <div className="modalhead"><h2>Game Venues Library</h2><button type="button" className="closebtn" onClick={()=>setVenueOpen(false)}>×</button></div>
      <div className="field"><label>Search any park, field, school or street address (Google Places)</label><input placeholder="Poinsettia Park, Carlsbad, CA" value={venueQuery} onChange={e=>setVenueQuery(e.target.value)}/>{venueError?<p>{venueError}</p>:null}{venueResults.map((v,i)=><button type="button" className="schoolResult" key={v.place_id||i} onClick={()=>{setVenue({name:v.name,address:v.address,place_id:v.place_id,notes:''});setVenueId(null);setVenueResults([]);setVenueQuery('')}}><strong>{v.name}</strong><small>{v.address}</small></button>)}</div>
      <form className="grid2" onSubmit={saveVenue}>{[['name','Venue / Field Name'],['address','Full Street Address'],['notes','Notes']].map(([k,label])=><div className="field" key={k}><label>{label}</label><input value={venue[k]||''} required={k==='name'} onChange={e=>setVenue(f=>({...f,[k]:e.target.value}))}/></div>)}<div className="actions full"><button type="submit">Save Venue</button>{venueId?<button type="button" className="danger" onClick={deleteVenue}>Delete Venue</button>:null}<button type="button" className="secondary" onClick={()=>{setVenue({name:'',address:'',place_id:'',notes:''});setVenueId(null)}}>New Venue</button></div></form>
      <h3>Default Home Fields</h3><div className="grid2">{['Varsity','JV','Frosh','JV/Frosh'].map(team=><div className="field" key={team}><label>{team}</label><select value={homeFields.find(x=>x.team===team)?.venue_id||''} onChange={e=>saveHomeField(team,e.target.value)}><option value="">Carlsbad High School (fallback)</option>{venues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></div>)}</div>
      <h3>Saved Venues ({venues.length})</h3><div className="schoolList">{venues.map(v=><button type="button" className="schoolResult" key={v.id} onClick={()=>{setVenue(v);setVenueId(v.id)}}><strong>{v.name}</strong><small>{v.address||'No address entered'}</small></button>)}</div>
    </div></div>:null}
    {libraryOpen?<div className="modal" onClick={()=>setLibraryOpen(false)}><div className="modalbox adminModal" onClick={e=>e.stopPropagation()}>
      <div className="modalhead"><h2>High School Team Library</h2><button className="closebtn" onClick={()=>setLibraryOpen(false)}>×</button></div>
      <div className="field"><label>Search school addresses (Google Places)</label><input placeholder="Search high school name" value={query} onChange={e=>setQuery(e.target.value)}/>{lookupError?<p className="error">{lookupError}</p>:null}{results.map((t,i)=><button type="button" className="schoolResult" key={t.place_id||i} onClick={()=>{setSchool({...blankTeam,...t});setSchoolId(null);setResults([]);setQuery('')}}><strong>{t.name}</strong><small>{t.address}</small></button>)}</div>
      <form className="grid2" onSubmit={saveSchool}>{[['name','School Name'],['address','School Address'],['field_name','Baseball Field Name'],['field_address','Baseball Field Address (override)'],['notes','Notes']].map(([k,label])=><div className="field" key={k}><label>{label}</label><input value={school[k]||''} required={k==='name'} onChange={e=>setSchool(f=>({...f,[k]:e.target.value}))}/></div>)}<div className="actions full"><button type="submit">Save School</button>{schoolId?<button type="button" className="danger" onClick={deleteSchool}>Delete School</button>:null}<button type="button" className="secondary" onClick={()=>{setSchool(blankTeam);setSchoolId(null)}}>New School</button></div></form>
      <h3>Saved Schools ({teams.length})</h3><div className="schoolList">{teams.map(t=><div className="schoolRow" key={t.id}><div><strong>{t.name}</strong><small>{t.field_address||t.address||'No address saved'}</small></div><div className="schoolRowActions"><button type="button" className="secondary" onClick={()=>{setSchool(t);setSchoolId(t.id)}}>Edit</button><button type="button" className="danger" onClick={()=>deleteSchool(t.id)}>Delete</button></div></div>)}</div>
    </div></div>:null}
    {importOpen?<div className="modal" onClick={()=>setImportOpen(false)}><div className="modalbox adminModal" onClick={e=>e.stopPropagation()}>
      <div className="modalhead"><div><div className="eyebrow dark">COACH ADMIN</div><h2>Bulk Game Import</h2></div><button type="button" className="closebtn" onClick={()=>setImportOpen(false)}>×</button></div>
      <p className="muted">Download the template, fill in games, then upload an Excel (.xlsx) or CSV file. Preview opponent and venue matching before importing.</p>
      <div className="practiceTools"><a className="btn secondary" href="/Game-Import-Template.xlsx" download>Download Excel Template</a><a className="btn secondary" href="/Game-Import-Template.csv" download>Download CSV Template</a></div>
      <div className="field"><label>Choose completed schedule</label><input type="file" accept=".xlsx,.xls,.csv" onChange={e=>readGameFile(e.target.files?.[0])}/></div>
      {importName?<p className="muted">{importName} — {importRows.length} rows</p>:null}
      {importError?<div role="status" className="practiceWarning">{importError}</div>:null}
      {importBusy?<p>Checking games…</p>:null}
      {importPreview.length?<><h3>Review before importing</h3><p className="muted">Red rows must be corrected in your spreadsheet and uploaded again. Yellow warnings indicate missing school/venue matches; you can still import after reviewing them.</p>
        <div className="gameImportTable"><table><thead><tr><th>Row</th><th>Date</th><th>Team</th><th>Opponent</th><th>Time</th><th>Home/Away</th><th>Venue</th><th>Address</th><th>Review</th></tr></thead><tbody>{importPreview.map(r=><tr key={r.row}><td>{r.row}</td><td>{r.data.date}</td><td>{r.data.team}</td><td>{r.data.opponent}</td><td>{time12(r.data.time)}</td><td>{r.data.home_away}</td><td>{r.data.location}</td><td>{r.data.address}</td><td>{r.errors.length?<strong style={{color:'#b91c1c'}}>{r.errors.join('; ')}</strong>:r.warnings.length?<span style={{color:'#915a12'}}>{r.warnings.join('; ')}</span>:'Ready'}</td></tr>)}</tbody></table></div>
        <div className="actions"><button type="button" disabled={importBusy||importPreview.some(r=>r.errors.length)} onClick={confirmGameImport}>Confirm Import ({importPreview.length} Games)</button><button type="button" className="secondary" onClick={()=>setImportOpen(false)}>Cancel</button></div>
      </>:null}
    </div></div>:null}
    {practiceOpen?<div className="modal" onClick={()=>setPracticeOpen(false)}><div className="modalbox adminModal" onClick={e=>e.stopPropagation()}>
      <div className="modalhead"><div><div className="eyebrow dark">COACH ADMIN</div><h2>Flexible Practice Scheduler</h2></div><button type="button" className="closebtn" onClick={()=>setPracticeOpen(false)}>×</button></div>
      <p className="muted">Select any combination of dates. There is no required weekly pattern. You can also add dates from a weekly template or copy a week, then adjust individual dates.</p>
      <div className="field full"><label>Teams</label><div className="practiceTeamOptions">{LEVELS.filter(t=>t!=='All'&&canEditLevel(t)).map(team=><label key={team}><input type="checkbox" checked={practiceTeams.includes(team)} onChange={e=>setPracticeTeams(a=>e.target.checked?[...a,team]:a.filter(x=>x!==team))}/>{team}</label>)}</div></div>
      <div className="practiceCalendarHeader"><button type="button" className="secondary" onClick={()=>setPracticeMonth(m=>new Date(m.getFullYear(),m.getMonth()-1,1))}>‹</button><strong>{practiceMonth.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</strong><button type="button" className="secondary" onClick={()=>setPracticeMonth(m=>new Date(m.getFullYear(),m.getMonth()+1,1))}>›</button></div>
      <div className="practiceDateGrid">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((w,i)=><div key={i} className="practiceDow">{w}</div>)}{Array.from({length:new Date(practiceMonth.getFullYear(),practiceMonth.getMonth(),1).getDay()},(_,i)=><div key={'empty'+i}/>)}
      {Array.from({length:new Date(practiceMonth.getFullYear(),practiceMonth.getMonth()+1,0).getDate()},(_,i)=>{const date=localDateKey(new Date(practiceMonth.getFullYear(),practiceMonth.getMonth(),i+1));return <button type="button" key={date} className={'practiceDate '+(practiceDates.includes(date)?'chosen':'')} onClick={()=>togglePracticeDate(date)}>{i+1}</button>})}</div>
      <div className="practiceTools"><span>{practiceDates.length} dates selected</span><button type="button" className="secondary" onClick={()=>setPracticeDates([])}>Clear dates</button><button type="button" className="secondary" onClick={copyPracticeWeek}>Copy first week → next</button></div>
      <div className="field"><label>Optional weekly template (select weekdays, then choose end date)</label><div className="practiceTeamOptions">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((w,i)=><label key={w}><input type="checkbox" checked={templateDays.includes(i)} onChange={e=>setTemplateDays(a=>e.target.checked?[...a,i]:a.filter(v=>v!==i))}/>{w}</label>)}</div><div className="practiceTools"><input type="date" value={templateEnd} onChange={e=>setTemplateEnd(e.target.value)}/><button type="button" className="secondary" onClick={addTemplate}>Add template dates</button></div></div>
      <div className="grid2">
        <div className="field"><label>Practice time</label><input type="time" value={practiceTime} onChange={e=>setPracticeTime(e.target.value)}/></div>
        <div className="field"><label>Player arrival (optional)</label><input type="time" value={practiceArrival} onChange={e=>setPracticeArrival(e.target.value)}/></div>
        <div className="field"><label>Practice name</label><input value={practiceName} onChange={e=>setPracticeName(e.target.value)}/></div>
        <div className="field"><label>Saved venue (optional)</label><select value="" onChange={e=>{const v=venues.find(v=>String(v.id)===e.target.value);if(v){setPracticeLocation(v.name);setPracticeAddress(v.address)}}}><option value="">Select venue</option>{venues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
        <div className="field"><label>Location / Field</label><input value={practiceLocation} onChange={e=>setPracticeLocation(e.target.value)}/></div>
        <div className="field"><label>Street address</label><input value={practiceAddress} onChange={e=>setPracticeAddress(e.target.value)}/></div>
        <div className="field full"><label>Notes</label><textarea rows="2" value={practiceNotes} onChange={e=>setPracticeNotes(e.target.value)}/></div>
      </div>
      {practiceConflicts.length?<div className="practiceWarning"><strong>Schedule review: {practiceConflicts.length} existing event(s) on selected team dates.</strong><div>{practiceConflicts.slice(0,12).map((c,i)=><div key={i}>{c.date} · {c.team}: {c.title}{c.time?' ('+time12(c.time)+')':''}</div>)}</div><small>Review before saving. These are date-level warnings, not confirmed time overlaps.</small></div>:null}
      {practiceMessage?<p role="status">{practiceMessage}</p>:null}
      <div className="actions"><button type="button" disabled={practiceSaving||!practiceDates.length||!practiceTeams.length} onClick={savePractices}>{practiceSaving?'Saving…':'Save '+(practiceDates.length*practiceTeams.length)+' Practices'}</button><button type="button" className="secondary" onClick={()=>setPracticeOpen(false)}>Close</button></div>
      <p className="muted">Each saved practice is an individual calendar event, so you can edit, move, or cancel one practice without changing the others.</p>
    </div></div>:null}
    {open?<div className="modal"  onClick={()=>setOpen(false)}><div className="modalbox adminModal" onClick={e=>e.stopPropagation()}>
      <div className="modalhead"><div><div className="eyebrow dark">COACH ADMIN</div><h2>{editId?'Edit Event':'Add Event'}</h2></div><button type="button" className="closebtn" onClick={()=>setOpen(false)}>×</button></div>
      <form className="grid2" onSubmit={save}>
        {form.event_type==='Game'?<div className="field full"><label>Saved Opponent</label><select value={teams.some(t=>t.name===form.opponent)?form.opponent:''} onChange={e=>selectOpponent(e.target.value)}><option value="">Choose school (or type below)</option>{teams.map(t=><option key={t.id} value={t.name}>{t.name}</option>)}</select><button type="button" className="secondary" onClick={()=>{loadTeams();setLibraryOpen(true)}}>Search / Add School</button></div>:null}
        <div className="field full"><label>Choose Saved Game Venue (optional override)</label><select value="" onChange={e=>selectVenue(e.target.value)}><option value="">Select a saved park, school or field</option>{venues.map(v=><option key={v.id} value={v.id}>{v.name} — {v.address}</option>)}</select><button type="button" className="secondary" onClick={()=>{loadVenues();setVenueOpen(true)}}>Search / Add Venue</button></div>
        {[['date','Date','date'],['time','Start / Game Time','time'],['arrival_time','Arrival Time','time'],['opponent','Opponent','text'],['event_name','Event Name','text'],['location','Location / Field','text'],['address','Address','text'],['bus_departure','Bus / Departure','text'],['uniform','Uniform','text']].map(a=><div className="field" key={a[0]}><label>{a[1]}</label><input type={a[2]} value={form[a[0]]||''} onChange={e=>setForm({...form,[a[0]]:e.target.value})} required={a[0]==='date'}/></div>)}
        <div className="field"><label>Level</label><select disabled={lockedEvent} value={form.team} onChange={e=>setForm(f=>{const hv=homeVenue(e.target.value);return {...f,team:e.target.value,...(f.home_away==='Home'?{location:hv?.name||'Carlsbad High School',address:hv?.address||'3557 Lancer Way, Carlsbad, CA 92008'}:{})}})}>{LEVELS.filter(x=>canEditLevel(x)||x===form.team).map(x=><option key={x}>{x}</option>)}</select></div>
        <div className="field"><label>Event Type</label><select value={form.event_type} onChange={e=>setForm({...form,event_type:e.target.value})}>{TYPES.map(x=><option key={x}>{x}</option>)}</select></div>
        <div className="field"><label>Home / Away</label><select value={form.home_away} onChange={e=>selectHomeAway(e.target.value)}>{['Home','Away','TBD'].map(x=><option key={x}>{x}</option>)}</select></div>
        <div className="field"><label>Status</label><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{['Scheduled','TBD','Changed','Canceled','Final'].map(x=><option key={x}>{x}</option>)}</select></div>
        <div className="field full"><label>Notes</label><textarea rows="3" value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
        {lockedEvent?<p className="muted">You can view this event. Only the head coach can change All Levels events and events outside your level.</p>:null}
        <div className="actions full">{lockedEvent?null:<button type="submit">{editId?'Save Changes':'Add Event'}</button>}{editId&&!lockedEvent?<button type="button" className="danger" onClick={remove}>Delete Event</button>:null}<button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancel</button></div>
      </form>
    </div></div>:null}
    </>:null}
  </main>;
}
