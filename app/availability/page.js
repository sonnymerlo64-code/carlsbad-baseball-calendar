'use client';

import { useEffect, useState } from 'react';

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

function monthLabel(iso) {
  const [year, month, day] = String(iso || '').split('-').map(Number);
  if (!year || !month || !day) return '';
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function eventTitle(event) {
  const name = event.opponent || event.event_name || 'Event';
  if (event.event_type === 'Game' && String(event.home_away || '').toLowerCase() === 'away') {
    return `@ ${String(name).replace(/^@\s*/, '')}`;
  }
  return event.event_type === 'Game' ? name : (event.event_name || event.opponent || event.event_type || 'Event');
}

function ChangePin() {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/player/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, confirm }),
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 401) { window.location.reload(); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to change PIN');
      setPin('');
      setConfirm('');
      setOpen(false);
      setMessage('PIN updated.');
    } catch (error) {
      setMessage(error.message || 'Unable to change PIN');
    } finally {
      setBusy(false);
    }
  }

  return <section className="managePanel pinChange">
    {message ? <p role="status">{message}</p> : null}
    {open ? <form onSubmit={save}>
      <div className="field"><label htmlFor="new-pin">New PIN (4–6 digits)</label><input id="new-pin" inputMode="numeric" autoComplete="new-password" pattern="[0-9]*" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} required /></div>
      <div className="field"><label htmlFor="new-pin-again">New PIN again</label><input id="new-pin-again" inputMode="numeric" autoComplete="new-password" pattern="[0-9]*" maxLength={6} value={confirm} onChange={e => setConfirm(e.target.value.replace(/\D/g, ''))} required /></div>
      <div className="actions"><button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save PIN'}</button><button type="button" className="secondary" onClick={() => setOpen(false)}>Cancel</button></div>
    </form> : <button type="button" className="secondary" onClick={() => { setOpen(true); setMessage(''); }}>Change my PIN</button>}
  </section>;
}

export default function AvailabilityPage() {
  const [ready, setReady] = useState(false);
  const [player, setPlayer] = useState(null);
  const [events, setEvents] = useState([]);
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [draftId, setDraftId] = useState(null);
  const [draftReason, setDraftReason] = useState('');

  async function loadEvents() {
    const response = await fetch('/api/player/events', { cache: 'no-store' });
    if (response.status === 401) {
      setPlayer(null);
      setEvents([]);
      return false;
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Unable to load your schedule');
    setPlayer(body.player);
    setEvents(Array.isArray(body.events) ? body.events : []);
    return true;
  }

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const response = await fetch('/api/player/session', { cache: 'no-store' });
        if (!response.ok || cancel) return;
        const session = await response.json();
        if (!cancel) setPlayer({ name: session.name, team: session.team, jersey: session.jersey || '' });
        await loadEvents();
      } catch (error) {
        if (!cancel) setMessage(error.message || 'Unable to load your schedule');
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => { cancel = true; };
  }, []);

  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/player/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(body.error || 'Incorrect PIN');
        return;
      }
      setPin('');
      await loadEvents();
    } catch {
      setMessage('Unable to log in');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch('/api/player/logout', { method: 'POST' });
    setPlayer(null);
    setEvents([]);
    setDraftId(null);
    setMessage('');
  }

  function startDraft(item) {
    setDraftId(item.id);
    setDraftReason(item.reason || '');
    setMessage('');
  }

  async function saveReport(item) {
    setSavingId(item.id);
    setMessage('');
    try {
      const response = await fetch('/api/player/absences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_id: item.id, reason: draftId === item.id ? draftReason : item.reason }),
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 401) { setPlayer(null); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to save');
      setDraftId(null);
      await loadEvents();
    } catch (error) {
      setMessage(error.message || 'Unable to save');
    } finally {
      setSavingId(null);
    }
  }

  async function withdraw(item) {
    if (!window.confirm('Remove your "can\'t make it" report for this event?')) return;
    setSavingId(item.id);
    setMessage('');
    try {
      const response = await fetch('/api/player/absences', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_id: item.id }),
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 401) { setPlayer(null); return; }
      if (!response.ok) throw new Error(body.error || 'Unable to withdraw');
      setDraftId(null);
      await loadEvents();
    } catch (error) {
      setMessage(error.message || 'Unable to withdraw');
    } finally {
      setSavingId(null);
    }
  }

  if (!ready) {
    return <main className="wrap avail"><div className="card availLogin"><h2>Player Portal</h2><p className="muted">Checking your PIN session…</p></div></main>;
  }

  if (!player) {
    return <main className="wrap avail">
      <div className="card availLogin">
        <img src="/carlsbad-logo.png" className="adminlogo" alt="Carlsbad Baseball" />
        <h2>Player Portal</h2>
        <p className="muted">Enter the PIN your coach gave you. You will only see your own schedule and your own reports.</p>
        {message ? <div className="error" role="alert">{message}</div> : null}
        <form onSubmit={login}>
          <div className="field">
            <label htmlFor="player-pin">Player PIN</label>
            <input id="player-pin" className="pinInput" inputMode="numeric" autoComplete="off" pattern="[0-9]*" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} required />
          </div>
          <div className="actions">
            <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            <a className="btn secondary" href="/">Calendar</a>
          </div>
        </form>
        <p className="signupLink"><a href="/availability/signup">New player? Create your PIN</a></p>
      </div>
    </main>;
  }

  let lastMonth = '';
  return <main className="wrap avail">
    <div className="availBar">
      <div>
        <strong>{player.name}</strong>
        <span>{player.team}{player.jersey ? ` · #${player.jersey}` : ''}</span>
      </div>
      <button type="button" className="secondary" onClick={logout}>Log out</button>
    </div>
    <section className="card managePanel"><h2>Player Portal</h2><div className="actions"><a className="btn" href="/scouting">Scouting Reports</a><a className="btn secondary" href="#my-schedule">My Schedule / Can't Make It</a></div></section>
    <ChangePin />
    <section id="my-schedule" className="scheduleHero availHero">
      <div>
        <div className="eyebrow">YOUR SCHEDULE</div>
        <h2>My Schedule / Can't Make It</h2>
        <p>Mark upcoming practices and games you cannot attend. Coaches are the only people who can see this.</p>
      </div>
    </section>
    {message ? <div className="error" role="alert">{message}</div> : null}
    {events.length ? events.map(item => {
      const month = monthLabel(item.date);
      const showMonth = month !== lastMonth;
      lastMonth = month;
      const open = draftId === item.id;
      const out = !!item.absence_id;
      const saving = savingId === item.id;
      return <div key={item.id}>
        {showMonth ? <h3 className="availMonth">{month}</h3> : null}
        <article className={`availCard${out ? ' isOut' : ''}`}>
          <div className="availWhen">
            <strong>{prettyDate(item.date)}</strong>
            <span>{time12(item.time)}</span>
          </div>
          <div className="availInfo">
            <div className="gametop">
              <span className="teampill">{item.team}</span>
              <span className="status">{item.event_type}</span>
              {out ? <span className="status canceled">Can't make it</span> : null}
            </div>
            <strong>{eventTitle(item)}</strong>
            {item.location ? <span className="availMeta">{item.location}</span> : null}
            {out && !open && item.reason ? <p className="availReason">{item.reason}</p> : null}
            {open ? <label className="field availReasonField">
              <span>Reason (optional)</span>
              <textarea rows={3} maxLength={500} value={draftReason} onChange={e => setDraftReason(e.target.value)} placeholder="Doctor, school event, family…" />
            </label> : null}
            <div className="availActions">
              {open ? <>
                <button type="button" disabled={saving} onClick={() => saveReport(item)}>{saving ? 'Saving…' : out ? 'Save reason' : 'Save — I can\'t make it'}</button>
                <button type="button" className="secondary" disabled={saving} onClick={() => setDraftId(null)}>Cancel</button>
              </> : out ? <>
                <button type="button" className="secondary" disabled={saving} onClick={() => startDraft(item)}>Edit reason</button>
                <button type="button" className="danger" disabled={saving} onClick={() => withdraw(item)}>{saving ? 'Removing…' : 'I can make it'}</button>
              </> : <button type="button" disabled={saving} onClick={() => startDraft(item)}>I can't make this</button>}
            </div>
          </div>
        </article>
      </div>;
    }) : <div className="emptyState">No upcoming events for the {player.team} team.</div>}
  </main>;
}
