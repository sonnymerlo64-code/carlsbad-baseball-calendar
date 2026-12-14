import { neon } from '@neondatabase/serverless';
import postgres from 'postgres';

const E=(date,time,team,name,type='Practice',status='Scheduled',location='Carlsbad High School',notes='',home='TBD')=>[date,time,team,name,type,status,location,notes,home];
const seed=[
E('2026-08-25','13:30','Varsity','Varsity Practice'),E('2026-08-25','15:30','JV/Frosh','JV/Frosh Practice'),
E('2026-08-27','13:45','Varsity','Varsity Practice','Practice','Scheduled','Carlsbad High School','Assembly schedule; ends 3:45pm'),E('2026-08-27','15:45','JV/Frosh','JV/Frosh Practice','Practice','Scheduled','Carlsbad High School','Assembly schedule; ends 5:30pm'),
E('2026-09-02','13:30','Varsity','Varsity Practice'),E('2026-09-04','13:30','Varsity','Varsity Practice'),E('2026-09-04','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-09-09','13:30','Varsity','Varsity Practice'),E('2026-09-09','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-09-11','13:30','Varsity','Varsity Practice'),E('2026-09-11','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-09-15','13:30','Varsity','Varsity Practice'),E('2026-09-17','13:30','Varsity','Varsity Practice'),E('2026-09-18','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-09-19','10:00','All','Var–Fresh TBD','Team Event','TBD','Carlsbad High School','10:00am–2:30pm'),E('2026-09-21','12:10','Varsity','Varsity Practice','Practice','Scheduled','Carlsbad High School','Early release; ends 2:20pm'),E('2026-09-21','14:30','JV/Frosh','JV/Frosh Practice','Practice','Scheduled','Carlsbad High School','Early release; ends 4:30pm'),E('2026-09-23','13:30','Varsity','Varsity Practice'),E('2026-09-23','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-09-25','13:30','Varsity','Varsity Practice'),E('2026-09-25','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-09-29','13:30','Varsity','Varsity Practice'),E('2026-09-30','15:30','JV/Frosh','JV/Frosh Practice'),
E('2026-10-01','13:30','Varsity','Varsity Practice'),E('2026-10-02','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-03','10:00','All','Var–Fresh TBD','Team Event','TBD','Carlsbad High School','10:00am–2:30pm'),E('2026-10-06','13:30','Varsity','Varsity Practice'),E('2026-10-07','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-08','13:30','Varsity','Varsity Practice'),E('2026-10-10','10:00','All','Var–Fresh TBD','Team Event','TBD','Carlsbad High School','10:00am–2:30pm'),E('2026-10-13','13:30','Varsity','Varsity Practice'),E('2026-10-13','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-15','13:30','Varsity','Varsity Practice'),E('2026-10-15','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-17','10:00','All','Var–Fresh TBD','Team Event','TBD','Carlsbad High School','10:00am–2:30pm'),E('2026-10-19','12:10','Varsity','Varsity Practice','Practice','Scheduled','Carlsbad High School','Early release; ends 2:20pm'),E('2026-10-19','14:30','JV/Frosh','JV/Frosh Practice','Practice','Scheduled','Carlsbad High School','Early release; ends 4:30pm'),E('2026-10-21','13:30','Varsity','Varsity Practice'),E('2026-10-21','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-22','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-23','13:30','Varsity','Varsity Practice'),E('2026-10-23','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-24','10:00','All','Var–Fresh TBD','Team Event','TBD','Carlsbad High School','10:00am–2:30pm'),E('2026-10-27','13:30','Varsity','Varsity Practice'),E('2026-10-27','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-28','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-29','13:30','Varsity','Varsity Practice'),E('2026-10-29','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-10-31','10:00','All','Var–Fresh TBD','Team Event','TBD','Carlsbad High School','10:00am–2:30pm'),
E('2026-11-02','12:10','Varsity','Varsity Practice','Practice','Scheduled','Carlsbad High School','Early release; ends 2:20pm'),E('2026-11-02','14:30','JV/Frosh','JV/Frosh Practice','Practice','Scheduled','Carlsbad High School','Early release; ends 4:30pm'),E('2026-11-03','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-11-04','13:30','Varsity','Varsity Practice'),E('2026-11-04','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-11-05','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-11-06','13:30','Varsity','Varsity Practice'),E('2026-11-06','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-11-07','10:00','All','Var–Fresh TBD','Team Event','TBD','Carlsbad High School','10:00am–2:30pm'),E('2026-11-10','13:30','Varsity','Varsity Practice'),E('2026-11-10','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-11-13','13:30','Varsity','Varsity Practice'),E('2026-11-13','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-11-14','10:00','All','Var–Fresh TBD','Team Event','TBD','Carlsbad High School','10:00am–2:30pm'),E('2026-11-17','13:30','Varsity','Varsity Practice'),E('2026-11-17','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-11-19','13:30','Varsity','Varsity Practice'),E('2026-11-19','15:30','JV/Frosh','JV/Frosh Practice'),
E('2026-11-21','10:30','Varsity','Patrick Henry','Game','Scheduled','Carlsbad High School','', 'Home'),E('2026-11-21','13:00','JV','Patrick Henry','Game','Scheduled','Carlsbad High School','', 'Home'),E('2026-11-21','','Frosh','Patrick Henry','Game','TBD','TBD','FR-TBD'),
E('2026-11-23','08:00','All','Baseball Camp','Camp','Scheduled','Carlsbad High School','8:00am–2:00pm'),E('2026-11-24','08:00','All','Baseball Camp','Camp','Scheduled','Carlsbad High School','8:00am–2:00pm'),E('2026-11-25','08:00','All','Baseball Camp','Camp','Scheduled','Carlsbad High School','8:00am–2:00pm'),
E('2026-12-01','12:10','Varsity','Varsity Practice','Practice','Scheduled','Carlsbad High School','Early release; ends 2:20pm'),E('2026-12-01','14:30','JV/Frosh','JV/Frosh Practice','Practice','Scheduled','Carlsbad High School','Early release; ends 4:30pm'),E('2026-12-03','13:30','Varsity','Varsity Practice'),E('2026-12-03','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-12-05','10:00','All','WS Game 1','Game','TBD','TBD','10:00am–2:30pm Var–Fresh TBD'),E('2026-12-08','13:30','Varsity','Varsity Practice'),E('2026-12-08','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-12-10','13:30','Varsity','Varsity Practice'),E('2026-12-10','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-12-12','10:00','All','WS Game 2 / Family BBQ','Game','Scheduled','Carlsbad High School','Family BBQ; 10:00am–4:00pm'),E('2026-12-15','13:30','Varsity','Varsity Practice'),E('2026-12-15','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-12-16','13:30','Varsity','Varsity Practice'),E('2026-12-16','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-12-17','13:30','Varsity','Varsity Practice'),E('2026-12-17','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-12-18','13:30','Varsity','Varsity Practice'),E('2026-12-18','15:30','JV/Frosh','JV/Frosh Practice'),E('2026-12-19','10:30','Varsity','Rancho Bernardo','Game','Scheduled','Rancho Bernardo','', 'Away'),E('2026-12-19','10:30','JV','Rancho Bernardo','Game','Scheduled','Carlsbad High School','', 'Home'),E('2026-12-19','10:30','Frosh','Rancho Bernardo','Game','Scheduled','Rancho Bernardo','', 'Away'),
E('2027-01-09','10:30','Varsity','Oceanside','Game','Scheduled','Carlsbad High School','', 'Home'),E('2027-01-09','13:00','JV','Oceanside','Game','Scheduled','Carlsbad High School','', 'Home'),E('2027-01-09','','Frosh','Oceanside','Game','TBD','TBD','FR-TBD'),E('2027-01-16','10:30','Varsity','Great Oak','Game','Scheduled','Carlsbad High School','Possible at UCSD','Home'),E('2027-01-16','13:00','JV','Great Oak','Game','Scheduled','Carlsbad High School','Possible at UCSD','Home'),E('2027-01-16','10:30','Frosh','Great Oak','Game','Scheduled','Great Oak','Possible at UCSD','Away'),E('2027-01-17','','All','Possible UCSD Event','Team Event','TBD','UCSD',''),E('2027-01-23','08:00','All','CYB','Team Event','Scheduled','Carlsbad High School','8am–12pm'),E('2027-01-23','13:00','Varsity','RBV','Game','Scheduled','Carlsbad High School','', 'Home'),E('2027-01-23','','JV','RBV','Game','TBD','TBD',''),E('2027-01-23','','Frosh','RBV','Game','TBD','TBD',''),
E('2027-02-06','10:30','Varsity','Torrey Pines','Game','Scheduled','Carlsbad High School','', 'Home'),E('2027-02-06','','JV','Torrey Pines','Game','TBD','TBD',''),E('2027-02-06','','Frosh','Torrey Pines','Game','TBD','TBD',''),E('2027-02-13','','All','Tryouts','Tryout'),E('2027-02-15','','All','Tryouts','Tryout'),E('2027-02-16','','All','Tryouts','Tryout'),E('2027-02-20','11:00','Varsity','Opponent TBD','Game','TBD','Carlsbad High School','', 'Home'),E('2027-02-20','14:20','JV','Opponent TBD','Game','TBD','Carlsbad High School','', 'Home'),E('2027-02-20','11:00','Frosh','Opponent TBD','Game','TBD','Dana Middle School',''),E('2027-02-22','','JV/Frosh','Pirate Classic','Tournament','TBD','TBD',''),E('2027-02-24','','All','Pirate Classic','Tournament','TBD','TBD',''),E('2027-02-26','','JV/Frosh','Pirate Classic','Tournament','TBD','TBD',''),E('2027-02-27','','Varsity','Pirate Classic','Tournament','TBD','TBD',''),
E('2027-03-02','','Varsity','Texas Travel','Travel','Scheduled','Texas','JV and Frosh OFF'),E('2027-03-03','','Varsity','Texas Practice','Practice','Scheduled','Texas','JV and Frosh OFF'),E('2027-03-04','','Varsity','Texas Game','Game','TBD','Texas','JV and Frosh OFF'),E('2027-03-05','','Varsity','Texas Game','Game','TBD','Texas','JV and Frosh OFF'),E('2027-03-06','','Varsity','Texas Game','Game','TBD','Texas','JV and Frosh OFF'),E('2027-03-10','','All','Pirate Classic','Tournament','TBD','TBD',''),E('2027-03-13','','All','Pirate Classic','Tournament','TBD','TBD',''),E('2027-03-16','','All','North County Tournament','Tournament','TBD','TBD','Dates shown as a tournament span in source calendar'),E('2027-03-22','','Varsity','Game TBD','Game','TBD','TBD',''),E('2027-03-24','','Varsity','Game TBD','Game','TBD','TBD',''),E('2027-03-27','','Varsity','Game TBD','Game','TBD','TBD',''),E('2027-03-29','','All','League Starts','Team Event','Scheduled','TBD','Source calendar shows league starts at end of March')
];
const banners=[
['2026-09-07','2026-09-07','Labor Day Holiday','NO SCHOOL'],['2026-10-05','2026-10-05','Professional Development Day','NO SCHOOL FOR STUDENTS'],['2026-10-09','2026-10-09','Lancer Day','0–6 Day • Minimum Day Schedule • NO PRACTICE'],['2026-11-11','2026-11-11','Veterans Day Observed','NO SCHOOL'],['2026-11-23','2026-11-27','Thanksgiving Break','NO SCHOOL'],['2026-12-18','2026-12-18','Semester Break Day','Non-Student Day'],['2026-12-21','2027-01-04','Winter Break','NO SCHOOL'],['2027-01-18','2027-01-18','MLK Holiday','NO SCHOOL'],['2027-02-12','2027-02-12',"President's Day Holiday",'NO SCHOOL'],['2027-02-15','2027-02-15',"President's Day Holiday",'NO SCHOOL'],['2027-04-05','2027-04-09','Spring Break','NO SCHOOL'],['2027-05-31','2027-05-31','Memorial Day','NO SCHOOL']
];
let localDb;
let localTag;
function isLocalDb(url){return /@(localhost|127\.0\.0\.1)(?::|\/|$)/.test(url)}
function normalizeRows(rows){
  if(!rows||typeof rows.length!=='number')return rows;
  return Array.from(rows,row=>{
    if(!row||typeof row!=='object')return row;
    const out={};
    for(const [key,value] of Object.entries(row)) out[key]=value instanceof Date?value.toISOString():value;
    return out;
  });
}
export function sql(){
  const url=process.env.DATABASE_URL;
  if(!url) throw new Error('DATABASE_URL is not configured');
  if(isLocalDb(url)){
    if(!localTag){
      localDb=postgres(url,{max:5,idle_timeout:5,connect_timeout:10,ssl:false,onnotice(){}});
      localTag=(strings,...values)=>localDb(strings,...values).then(normalizeRows);
    }
    return localTag;
  }
  return neon(url);
}
async function columnNames(q, table) {
  const rows = await q`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${table}`;
  return new Set(rows.map(row => row.column_name));
}
async function addMissingColumns(q, table, columns) {
  const have = await columnNames(q, table);
  for (const [column, add] of columns) {
    if (have.has(column)) continue;
    try { await add(); }
    catch (error) {
      if (error?.code === '42701') continue;
      console.error('add column failed', table, column, error?.code || '', error?.message || error);
      throw error;
    }
  }
}
export async function ensureDb(){const q=sql();
 await q`CREATE TABLE IF NOT EXISTS events (id SERIAL PRIMARY KEY,date DATE NOT NULL,time TEXT DEFAULT '',arrival_time TEXT DEFAULT '',team TEXT NOT NULL DEFAULT 'Varsity',opponent TEXT DEFAULT '',home_away TEXT DEFAULT 'TBD',location TEXT DEFAULT '',address TEXT DEFAULT '',status TEXT DEFAULT 'Scheduled',event_name TEXT DEFAULT '',event_type TEXT DEFAULT 'Game',bus_departure TEXT DEFAULT '',uniform TEXT DEFAULT '',notes TEXT DEFAULT '',created_at TIMESTAMPTZ DEFAULT NOW())`;
 await q`ALTER TABLE events ADD COLUMN IF NOT EXISTS event_type TEXT DEFAULT 'Game'`;
 await q`CREATE TABLE IF NOT EXISTS hs_teams (id SERIAL PRIMARY KEY,name TEXT NOT NULL,address TEXT DEFAULT '',field_address TEXT DEFAULT '',field_name TEXT DEFAULT '',place_id TEXT DEFAULT '',notes TEXT DEFAULT '')`;
 await q`CREATE TABLE IF NOT EXISTS game_venues (id SERIAL PRIMARY KEY,name TEXT NOT NULL,address TEXT DEFAULT '',place_id TEXT DEFAULT '',notes TEXT DEFAULT '')`;
 await q`CREATE TABLE IF NOT EXISTS home_fields (team TEXT PRIMARY KEY,venue_id INTEGER REFERENCES game_venues(id) ON DELETE SET NULL)`;
 await q`CREATE TABLE IF NOT EXISTS schedule_banners (id SERIAL PRIMARY KEY,start_date DATE NOT NULL,end_date DATE NOT NULL,title TEXT NOT NULL,subtitle TEXT DEFAULT '')`;
 await q`CREATE TABLE IF NOT EXISTS players (id SERIAL PRIMARY KEY,name TEXT NOT NULL,team TEXT NOT NULL,jersey TEXT NOT NULL DEFAULT '',pin_hash TEXT NOT NULL,pin_lookup TEXT NOT NULL UNIQUE,active BOOLEAN NOT NULL DEFAULT TRUE,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
 await q`CREATE TABLE IF NOT EXISTS coaches (id SERIAL PRIMARY KEY,name TEXT NOT NULL,pin_hash TEXT NOT NULL,pin_lookup TEXT NOT NULL UNIQUE,active BOOLEAN NOT NULL DEFAULT TRUE,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
 await q`CREATE TABLE IF NOT EXISTS absences (id SERIAL PRIMARY KEY,player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,reason TEXT NOT NULL DEFAULT '',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),UNIQUE(player_id,event_id))`;
 await q`CREATE INDEX IF NOT EXISTS absences_event_id ON absences(event_id)`;
 await q`CREATE TABLE IF NOT EXISTS pin_attempts (id SERIAL PRIMARY KEY,ip TEXT NOT NULL,kind TEXT NOT NULL,ok BOOLEAN NOT NULL DEFAULT FALSE,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
 await q`CREATE INDEX IF NOT EXISTS pin_attempts_created ON pin_attempts(created_at)`;
 await q`CREATE INDEX IF NOT EXISTS pin_attempts_ip_created ON pin_attempts(ip, created_at)`;
 await addMissingColumns(q, 'coaches', [
  ['pin_hash', () => q`ALTER TABLE coaches ADD COLUMN pin_hash TEXT`],
  ['pin_lookup', () => q`ALTER TABLE coaches ADD COLUMN pin_lookup TEXT`],
  ['team', () => q`ALTER TABLE coaches ADD COLUMN team TEXT NOT NULL DEFAULT ''`],
  ['status', () => q`ALTER TABLE coaches ADD COLUMN status TEXT NOT NULL DEFAULT 'active'`],
  ['active', () => q`ALTER TABLE coaches ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE`],
  ['name', () => q`ALTER TABLE coaches ADD COLUMN name TEXT NOT NULL DEFAULT ''`],
 ]);
 await addMissingColumns(q, 'players', [
  ['name', () => q`ALTER TABLE players ADD COLUMN name TEXT NOT NULL DEFAULT ''`],
  ['team', () => q`ALTER TABLE players ADD COLUMN team TEXT NOT NULL DEFAULT ''`],
  ['jersey', () => q`ALTER TABLE players ADD COLUMN jersey TEXT NOT NULL DEFAULT ''`],
  ['pin_hash', () => q`ALTER TABLE players ADD COLUMN pin_hash TEXT`],
  ['pin_lookup', () => q`ALTER TABLE players ADD COLUMN pin_lookup TEXT`],
  ['active', () => q`ALTER TABLE players ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE`],
  ['created_at', () => q`ALTER TABLE players ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`],
  ['updated_at', () => q`ALTER TABLE players ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`],
 ]);
 try { await q`CREATE UNIQUE INDEX IF NOT EXISTS players_pin_lookup_key ON players (pin_lookup)`; }
 catch (error) { console.error('players pin index', error?.message || error); }
 try { await q`CREATE UNIQUE INDEX IF NOT EXISTS coaches_pin_lookup_key ON coaches (pin_lookup)`; }
 catch (error) { console.error('coaches pin index', error?.message || error); }
 await q`CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '', updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
 // Never seed or delete production calendar records during normal requests.
 // Historical demo seed removed: a missing marker must not reset a live schedule.

}
export async function getEvents(){await ensureDb();return sql()`SELECT * FROM events ORDER BY date,time,team`}
export async function getBanners(){await ensureDb();return sql()`SELECT * FROM schedule_banners ORDER BY start_date`}
