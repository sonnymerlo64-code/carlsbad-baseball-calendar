'use client';

import { useEffect, useState } from 'react';

const TEAMS = ['Varsity', 'JV', 'Frosh', 'JV/Frosh'];
const FILTERS = ['All', ...TEAMS];

function time12(value) {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})/);
  if (!match) return value ? String(value) : 'TBD';
  let hour = Number(match[1]);
  const ap = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;
  return `${hour}:${match[2]} ${ap}`;
}

function prettyDate(iso) {
  const [year, month, day] = String(iso || '').split('-').map(Number);
  if (!year || !month || !day) return iso || '';
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function localDate(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function eventTitle(event) {
  const name = event.opponent || event.event_name || 'Event';
  if (event.event_type === 'Game' && String(event.home_away || '').toLowerCase() === 'away') {
    return `@ ${String(name).replace(/^@\s*/, '')}`;
  }
  return event.event_type === 'Game' ? name : (event.event_name || event.opponent || event.event_type || 'Event');
}

async function readJson(response) {
  return response.json().catch(() => ({}));
}

function PinReveal({ title, rows, onClose }) {
  const [copied, setCopied] = useState(false);
  const text = rows.map(row => [row.name, row.team, row.jersey ? `#${row.jersey}` : '', row.pin].filter(Boolean).join(', ')).join('\n');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return <div className="pinReveal" role="status">
    <strong>{title}</strong>
    <p>Share {rows.length === 1 ? 'this PIN' : 'these PINs'} now. {rows.length === 1 ? 'It is' : 'They are'} stored hashed and will not be shown again.</p>
    <ul>{rows.map(row => <li key={`${row.name}-${row.pin}`}><span>{row.name}{row.team ? ` · ${row.team}` : ''}{row.jersey ? ` · #${row.jersey}` : ''}</span><b>{row.pin}</b></li>)}</ul>
    <div className="actions">
      <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      <button type="button" className="secondary" onClick={onClose}>Done</button>
    </div>
  </div>;
}

export function AbsencesPanel({ onUnauthorized, levels }) {
  const [team, setTeam] = useState('All');
  const [from, setFrom] = useState(() => localDate(0));
  const [to, setTo] = useState(() => localDate(45));
  const [events, setEvents] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    (async () => {
      if (to < from) {
        setMessage('The end date has to be on or after the start date.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setMessage('');
      try {
        const response = await fetch(`/api/absences?team=${encodeURIComponent(team)}&from=${from}&to=${to}`, { cache: 'no-store' });
        if (response.status === 401) { onUnauthorized?.(); return; }
        const body = await readJson(response);
        if (!response.ok) throw new Error(body.error || 'Unable to load absences');
        if (!cancel) setEvents(body.events || []);
      } catch (error) {
        if (!cancel) setMessage(error.message || 'Unable to load absences');
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => { cancel = true; };
  }, [team, from, to]);

  const filters = levels ? ['All', ...levels] : FILTERS;
  const total = events.reduce((sum, event) => sum + event.absences.length, 0);
  return <section className="managePanel">
    <h2>Who's out</h2>
    <p className="muted">Only coaches can see this. It is not on the public calendar or the public schedule feed.</p>
    {levels ? <p className="muted">Showing {levels.join(', ')}.</p> : null}
    <div className="manageFilters">
      <label>Team<select value={team} onChange={e => setTeam(e.target.value)}>{filters.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>From<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label>To<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
    </div>
    {message ? <div className="error" role="alert">{message}</div> : null}
    {loading ? <p className="muted">Loading absences…</p> : null}
    {!loading && !message && !events.length ? <div className="emptyState">No reported absences for these filters.</div> : null}
    {!loading && events.length ? <p className="manageCount">{total} {total === 1 ? 'absence' : 'absences'} across {events.length} {events.length === 1 ? 'event' : 'events'}.</p> : null}
    <div className="manageList">
      {events.map(event => <article className="manageCard" key={event.id}>
        <div className="manageHead">
          <div>
            <strong>{prettyDate(event.date)} · {time12(event.time)}</strong>
            <span>{event.team} · {event.event_type} · {eventTitle(event)}</span>
          </div>
          <b className="outPill">{event.absences.length} out</b>
        </div>
        <ul className="absenceList">
          {event.absences.map(absence => <li key={absence.id}>
            <span>{absence.name}{absence.jersey ? ` #${absence.jersey}` : ''} · {absence.team}{absence.active ? '' : ' · inactive'}</span>
            {absence.reason ? <em>{absence.reason}</em> : <em className="muted">No reason given</em>}
          </li>)}
        </ul>
      </article>)}
    </div>
  </section>;
}

export function RosterPanel({ onUnauthorized, superAdmin, levels }) {
  const blank = { name: '', team: 'Varsity', jersey: '', pin: '' };
  const [players, setPlayers] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState(blank);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState(null);
  const [pinFor, setPinFor] = useState(null);
  const [pinValue, setPinValue] = useState('');
  const [teamCode, setTeamCode] = useState('');
  const [codeDraft, setCodeDraft] = useState('');
  const teamChoices = levels ? TEAMS.filter(team => levels.includes(team)) : TEAMS;

  async function load() {
    const response = await fetch('/api/roster', { cache: 'no-store' });
    if (response.status === 401) { onUnauthorized?.(); return; }
    const body = await readJson(response);
    if (!response.ok) throw new Error(body.error || 'Unable to load the roster');
    setPlayers(body.players || []);
  }

  useEffect(() => {
    load().catch(error => setMessage(error.message));
    fetch('/api/signup-codes', { cache: 'no-store' }).then(async response => {
      if (response.status === 401) { onUnauthorized?.(); return; }
      const body = await readJson(response);
      if (response.ok) {
        setTeamCode(body.teamCode || '');
        setCodeDraft(body.teamCode || '');
      }
    }).catch(() => {});
    if (levels?.length) setForm(current => levels.includes(current.team) ? current : { ...current, team: levels[0] });
  }, [levels]);

  async function saveTeamCode(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/signup-codes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamCode: codeDraft }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to save the team code');
      setTeamCode(body.teamCode || '');
      setCodeDraft(body.teamCode || '');
      setMessage(body.teamCode ? 'Team sign-up code saved.' : 'Team sign-up is closed until you set a code.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function addPlayer(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to add that player');
      setReveal({ title: `PIN for ${body.player.name}`, rows: [{ name: body.player.name, team: body.player.team, jersey: body.player.jersey, pin: body.pin }] });
      setForm(blank);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const current = players.find(player => player.id === editing);
      const response = await fetch(`/api/roster/${editing}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...editForm, active: current ? current.active !== false : true }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to save that player');
      setEditing(null);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(player) {
    setMessage('');
    const response = await fetch(`/api/roster/${player.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: player.name, team: player.team, jersey: player.jersey || '', active: player.active === false }),
    });
    const body = await readJson(response);
    if (response.status === 401) { onUnauthorized?.(); return; }
    if (!response.ok) { setMessage(body.error || 'Unable to update that player'); return; }
    await load();
  }

  async function remove(player) {
    if (!window.confirm(`Delete ${player.name}? Their absence reports will be removed too.`)) return;
    const response = await fetch(`/api/roster/${player.id}`, { method: 'DELETE' });
    const body = await readJson(response);
    if (response.status === 401) { onUnauthorized?.(); return; }
    if (!response.ok) { setMessage(body.error || 'Unable to delete that player'); return; }
    await load();
  }

  async function resetPin(player) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/roster/${player.id}/pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinValue }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to reset that PIN');
      setPinFor(null);
      setPinValue('');
      setReveal({ title: `New PIN for ${player.name}`, rows: [{ name: player.name, team: player.team, jersey: player.jersey, pin: body.pin }] });
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function importCsv(file) {
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      const csv = await file.text();
      const response = await fetch('/api/roster/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to import that roster');
      const created = body.created || [];
      const errors = body.errors || [];
      if (created.length) setReveal({ title: `${created.length} player PIN${created.length === 1 ? '' : 's'} from import`, rows: created });
      setMessage(errors.length ? `${created.length} added. ${errors.length} row${errors.length === 1 ? '' : 's'} skipped: ${errors.map(error => `line ${error.line} (${error.error})`).join('; ')}` : `${created.length} players added.`);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="managePanel">
    <h2>Roster and player PINs</h2>
    <p className="muted">Players sign in at <a href="/availability">Can't Make It</a> with their own PIN. They never see this roster or anyone else's reports.</p>
    {levels ? <p className="muted">You can manage {levels.join(', ')} players.</p> : null}
    <div className="importBox">
      <div>
        <strong>Team sign-up code</strong>
        <p className="muted">Players enter this on Create your PIN. {teamCode ? 'Share it with the team.' : 'No code is set, so player sign-up is closed.'}</p>
        {teamCode ? <p className="codeValue">{teamCode}</p> : null}
      </div>
      {superAdmin ? <form className="codeForm" onSubmit={saveTeamCode}>
        <input value={codeDraft} onChange={e => setCodeDraft(e.target.value.toUpperCase())} maxLength={12} aria-label="Team sign-up code" autoCapitalize="characters" />
        <button type="submit" disabled={busy}>Save code</button>
      </form> : null}
    </div>
    {message ? <div className={(message.includes('saved') || message.includes('closed') || (message.includes('added') && !message.includes('skipped'))) ? 'manageNote' : 'error'} role="status">{message}</div> : null}
    {reveal ? <PinReveal title={reveal.title} rows={reveal.rows} onClose={() => setReveal(null)} /> : null}
    <form className="manageForm" onSubmit={addPlayer}>
      <div className="field"><label>Name</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required maxLength={80} /></div>
      <div className="field"><label>Team</label><select value={form.team} onChange={e => setForm({ ...form, team: e.target.value })}>{teamChoices.map(team => <option key={team}>{team}</option>)}</select></div>
      <div className="field"><label>Jersey (optional)</label><input value={form.jersey} onChange={e => setForm({ ...form, jersey: e.target.value })} maxLength={4} /></div>
      <div className="field"><label>PIN (blank generates one)</label><input inputMode="numeric" autoComplete="off" pattern="[0-9]*" maxLength={6} value={form.pin} onChange={e => setForm({ ...form, pin: e.target.value.replace(/\D/g, '') })} /></div>
      <div className="actions"><button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add player'}</button></div>
    </form>
    <div className="importBox">
      <div>
        <strong>Bulk import</strong>
        <p className="muted">CSV columns: name, team, jersey, pin. Leave pin blank to generate one. Delete the sample rows in the template before importing.</p>
      </div>
      <div className="actions">
        <a className="btn secondary" href="/Roster-Import-Template.csv" download>Download template</a>
        <label className="fileButton">Import CSV<input type="file" accept=".csv,text/csv" onChange={e => { importCsv(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
    </div>
    <div className="manageList">
      {players.map(player => <article className={`manageCard${player.active === false ? ' isInactive' : ''}`} key={player.id}>
        {editing === player.id ? <form className="manageForm" onSubmit={saveEdit}>
          <div className="field"><label>Name</label><input value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} required maxLength={80} /></div>
          <div className="field"><label>Team</label><select value={editForm.team} onChange={e => setEditForm({ ...editForm, team: e.target.value })}>{(levels ? TEAMS.filter(team => levels.includes(team) || team === editForm.team) : TEAMS).map(team => <option key={team}>{team}</option>)}</select></div>
          <div className="field"><label>Jersey</label><input value={editForm.jersey} onChange={e => setEditForm({ ...editForm, jersey: e.target.value })} maxLength={4} /></div>
          <div className="actions">
            <button type="submit" disabled={busy}>Save</button>
            <button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form> : <>
          <div className="manageHead">
            <div>
              <strong>{player.name}{player.jersey ? ` #${player.jersey}` : ''}</strong>
              <span>{player.team}{player.active === false ? ' · inactive' : ''}{player.duplicate_name ? ' · Same name as another player' : ''}</span>
            </div>
          </div>
          {pinFor === player.id ? <div className="pinReset">
            <label className="field"><span>New PIN (blank generates one)</span><input inputMode="numeric" autoComplete="off" pattern="[0-9]*" maxLength={6} value={pinValue} onChange={e => setPinValue(e.target.value.replace(/\D/g, ''))} /></label>
            <div className="actions">
              <button type="button" disabled={busy} onClick={() => resetPin(player)}>Reset PIN</button>
              <button type="button" className="secondary" onClick={() => { setPinFor(null); setPinValue(''); }}>Cancel</button>
            </div>
          </div> : <div className="actions">
            <button type="button" className="secondary" onClick={() => { setEditing(player.id); setEditForm({ name: player.name, team: player.team, jersey: player.jersey || '', pin: '' }); }}>Edit</button>
            <button type="button" className="secondary" onClick={() => { setPinFor(player.id); setPinValue(''); }}>Reset PIN</button>
            <button type="button" className="secondary" onClick={() => toggleActive(player)}>{player.active === false ? 'Activate' : 'Deactivate'}</button>
            <button type="button" className="danger" onClick={() => remove(player)}>Delete</button>
          </div>}
        </>}
      </article>)}
    </div>
    {!players.length ? <div className="emptyState">No players yet.</div> : null}
  </section>;
}

export function CoachesPanel({ onUnauthorized }) {
  const [coaches, setCoaches] = useState([]);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editName, setEditName] = useState('');
  const [pinFor, setPinFor] = useState(null);
  const [pinValue, setPinValue] = useState('');
  const [level, setLevel] = useState('Varsity');
  const [coachCode, setCoachCode] = useState('');
  const [codeDraft, setCodeDraft] = useState('');
  const [combined, setCombined] = useState(true);
  const [editLevel, setEditLevel] = useState('Varsity');

  async function load() {
    const response = await fetch('/api/coaches', { cache: 'no-store' });
    if (response.status === 401) { onUnauthorized?.(); return; }
    const body = await readJson(response);
    if (!response.ok) throw new Error(body.error || 'Unable to load coaches');
    setCoaches(body.coaches || []);
  }

  useEffect(() => {
    load().catch(error => setMessage(error.message));
    fetch('/api/signup-codes', { cache: 'no-store' }).then(async response => {
      if (response.status === 401) { onUnauthorized?.(); return; }
      const body = await readJson(response);
      if (response.ok) {
        setCoachCode(body.coachCode || '');
        setCodeDraft(body.coachCode || '');
        setCombined(body.combined !== false);
      }
    }).catch(() => {});
  }, []);

  async function saveCoachCode(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/signup-codes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coachCode: codeDraft }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to save the coach code');
      setCoachCode(body.coachCode || '');
      setCodeDraft(body.coachCode || '');
      setMessage(body.coachCode ? 'Coach sign-up code saved. Only you can see it.' : 'Coach sign-up is closed until you set a code.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveCombined(on) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/signup-codes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ combined: on }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to save that setting');
      setCombined(body.combined !== false);
      setMessage(body.combined === false ? 'JV and Frosh are split.' : 'JV and Frosh are combined.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function approve(coach) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/coaches/${coach.id}/approve`, { method: 'POST' });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to approve that coach');
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function addCoach(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/coaches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, pin, level }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to add that coach');
      setReveal({ title: `PIN for ${body.coach.name}`, rows: [{ name: body.coach.name, pin: body.pin }] });
      setName('');
      setPin('');
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(event) {
    event.preventDefault();
    const coach = coaches.find(item => item.id === editing);
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/coaches/${editing}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName, level: editLevel, active: coach ? coach.active !== false : true }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to save that coach');
      setEditing(null);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(coach) {
    const response = await fetch(`/api/coaches/${coach.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: coach.name, active: coach.active === false }),
    });
    const body = await readJson(response);
    if (response.status === 401) { onUnauthorized?.(); return; }
    if (!response.ok) { setMessage(body.error || 'Unable to update that coach'); return; }
    await load();
  }

  async function remove(coach) {
    if (!window.confirm(`Remove ${coach.name}'s coach PIN? They will lose admin access.`)) return;
    const response = await fetch(`/api/coaches/${coach.id}`, { method: 'DELETE' });
    if (response.status === 401) { onUnauthorized?.(); return; }
    if (!response.ok) { const body = await readJson(response); setMessage(body.error || 'Unable to remove that coach'); return; }
    await load();
  }

  async function resetPin(coach) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/coaches/${coach.id}/pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinValue }),
      });
      const body = await readJson(response);
      if (response.status === 401) { onUnauthorized?.(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to reset that PIN');
      setPinFor(null);
      setPinValue('');
      setReveal({ title: `New PIN for ${coach.name}`, rows: [{ name: coach.name, pin: body.pin }] });
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="managePanel">
    <h2>Coach PINs</h2>
    <p className="muted">Assistant coaches can edit the calendar, see absences, and manage player PINs. Only the head coach can add, reset, remove, or approve coach PINs. Your admin password is still the head coach login and is not listed here.</p>
    <div className="importBox">
      <div>
        <strong>Coach sign-up code</strong>
        <p className="muted">Only you can see or change this. New coaches stay pending until you approve them. {coachCode ? '' : 'No code is set, so coach sign-up is closed.'}</p>
        {coachCode ? <p className="codeValue">{coachCode}</p> : null}
      </div>
      <form className="codeForm" onSubmit={saveCoachCode}>
        <input value={codeDraft} onChange={e => setCodeDraft(e.target.value.toUpperCase())} maxLength={12} aria-label="Coach sign-up code" autoCapitalize="characters" />
        <button type="submit" disabled={busy}>Save code</button>
      </form>
    </div>
    <label className="combineToggle"><input type="checkbox" checked={combined} disabled={busy} onChange={e => saveCombined(e.target.checked)} /> JV &amp; Frosh combined</label>
    <p className="muted">On by default. JV and Frosh coaches both manage JV, Frosh, and shared JV/Frosh. Off: each manages their own level, and both can still edit shared JV/Frosh events and players. Only you can change this.</p>
    {message ? <div className={message.includes('saved') || message.includes('closed') ? 'manageNote' : 'error'} role="status">{message}</div> : null}
    {reveal ? <PinReveal title={reveal.title} rows={reveal.rows} onClose={() => setReveal(null)} /> : null}
    <form className="manageForm" onSubmit={addCoach}>
      <div className="field"><label>Coach name</label><input value={name} onChange={e => setName(e.target.value)} required maxLength={80} /></div>
      <div className="field"><label>Level</label><select value={level} onChange={e => setLevel(e.target.value)}>{TEAMS.map(team => <option key={team}>{team}</option>)}</select></div>
      <div className="field"><label>PIN (blank generates one)</label><input inputMode="numeric" autoComplete="off" pattern="[0-9]*" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /></div>
      <div className="actions"><button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add coach PIN'}</button></div>
    </form>
    <div className="manageList">
      {coaches.map(coach => <article className={`manageCard${coach.active === false ? ' isInactive' : ''}`} key={coach.id}>
        {editing === coach.id ? <form className="manageForm" onSubmit={saveEdit}>
          <div className="field"><label>Name</label><input value={editName} onChange={e => setEditName(e.target.value)} required maxLength={80} /></div>
          <div className="field"><label>Level</label><select value={editLevel} onChange={e => setEditLevel(e.target.value)}>{TEAMS.map(team => <option key={team}>{team}</option>)}</select></div>
          <div className="actions">
            <button type="submit" disabled={busy}>Save</button>
            <button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form> : <>
          <div className="manageHead">
            <div>
              <strong>{coach.name}</strong>
              <span>{coach.status === 'pending' ? `Signed up for ${coach.team || 'no level'} · Waiting for approval` : `${coach.team ? coach.team + ' · ' : ''}${coach.active === false ? 'Inactive' : 'Active assistant coach'}`}</span>
            </div>
          </div>
          {pinFor === coach.id ? <div className="pinReset">
            <label className="field"><span>New PIN (blank generates one)</span><input inputMode="numeric" autoComplete="off" pattern="[0-9]*" maxLength={6} value={pinValue} onChange={e => setPinValue(e.target.value.replace(/\D/g, ''))} /></label>
            <div className="actions">
              <button type="button" disabled={busy} onClick={() => resetPin(coach)}>Reset PIN</button>
              <button type="button" className="secondary" onClick={() => { setPinFor(null); setPinValue(''); }}>Cancel</button>
            </div>
          </div> : coach.status === 'pending' ? <div className="actions">
            <button type="button" disabled={busy} onClick={() => approve(coach)}>Approve</button>
            <button type="button" className="danger" onClick={() => remove(coach)}>Remove</button>
          </div> : <div className="actions">
            <button type="button" className="secondary" onClick={() => { setEditing(coach.id); setEditName(coach.name); setEditLevel(coach.team || 'Varsity'); }}>Edit</button>
            <button type="button" className="secondary" onClick={() => { setPinFor(coach.id); setPinValue(''); }}>Reset PIN</button>
            <button type="button" className="secondary" onClick={() => toggleActive(coach)}>{coach.active === false ? 'Activate' : 'Deactivate'}</button>
            <button type="button" className="danger" onClick={() => remove(coach)}>Remove</button>
          </div>}
        </>}
      </article>)}
    </div>
    {!coaches.length ? <div className="emptyState">No assistant coach PINs yet.</div> : null}
  </section>;
}
