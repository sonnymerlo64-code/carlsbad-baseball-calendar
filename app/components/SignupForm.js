'use client';

import { useState } from 'react';

const LEVELS = ['Varsity', 'JV', 'Frosh', 'JV/Frosh'];

export function SignupForm({ kind }) {
  const player = kind === 'player';
  const [name, setName] = useState('');
  const [level, setLevel] = useState('Varsity');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(player ? '/api/player/signup' : '/api/coach/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, level, pin, confirm, code }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(body.error || 'Unable to save that PIN');
        return;
      }
      if (player) {
        window.location.href = '/availability';
        return;
      }
      setDone(`Thanks, ${body.name || name}. The head coach has to approve your PIN before you can sign in.`);
    } catch {
      setMessage('Unable to save that PIN');
    } finally {
      setBusy(false);
    }
  }

  return <main className="wrap avail">
    <div className="card availLogin">
      <img src="/carlsbad-logo.png" className="adminlogo" alt="Carlsbad Baseball" />
      <h2>{player ? 'Create your PIN' : 'Request a coach PIN'}</h2>
      <p className="muted">{player
        ? 'Use the team sign-up code from your coach. Your PIN works as soon as this form is saved.'
        : 'Use the coach sign-up code from the head coach. Your PIN stays pending until he approves it.'}</p>
      {message ? <div className="error" role="alert">{message}</div> : null}
      {done ? <div className="manageNote" role="status">{done}</div> : null}
      {done ? <div className="actions"><a className="btn" href="/admin">Back to Coach Admin</a></div> : <form onSubmit={submit}>
        <div className="field"><label htmlFor="signup-name">Name</label><input id="signup-name" value={name} onChange={e => setName(e.target.value)} required maxLength={80} autoComplete="name" /></div>
        <div className="field"><label htmlFor="signup-level">Level</label><select id="signup-level" value={level} onChange={e => setLevel(e.target.value)}>{LEVELS.map(item => <option key={item}>{item}</option>)}</select></div>
        <div className="field"><label htmlFor="signup-pin">PIN (4–6 digits)</label><input id="signup-pin" className="pinInput" inputMode="numeric" autoComplete="new-password" pattern="[0-9]*" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} required /></div>
        <div className="field"><label htmlFor="signup-confirm">PIN again</label><input id="signup-confirm" className="pinInput" inputMode="numeric" autoComplete="new-password" pattern="[0-9]*" maxLength={6} value={confirm} onChange={e => setConfirm(e.target.value.replace(/\D/g, ''))} required /></div>
        <div className="field"><label htmlFor="signup-code">{player ? 'Team sign-up code' : 'Coach sign-up code'}</label><input id="signup-code" value={code} onChange={e => setCode(e.target.value)} required maxLength={12} autoCapitalize="characters" autoComplete="off" /></div>
        <div className="actions">
          <button type="submit" disabled={busy}>{busy ? 'Saving…' : player ? 'Create PIN' : 'Request PIN'}</button>
          <a className="btn secondary" href={player ? '/availability' : '/admin'}>Back</a>
        </div>
      </form>}
    </div>
  </main>;
}
