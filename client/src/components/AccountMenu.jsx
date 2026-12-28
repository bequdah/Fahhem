import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../services/api';

function Avatar({ account }) {
  const metadata = account.user_metadata || {};
  const name = metadata.full_name || metadata.name || account.email || 'Student';
  const initial = Array.from(String(name).trim())[0]?.toUpperCase() || 'S';
  const [failed, setFailed] = useState('');
  let picture = '';
  try {
    const url = new URL(metadata.avatar_url || metadata.picture || '');
    // Only load Google profile images; do not request arbitrary user-controlled URLs.
    if (url.protocol === 'https:' && (url.hostname === 'googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com'))) picture = url.href;
  } catch { /* Use the initial when no Google photo is available. */ }
  return <span className="profile-avatar" aria-hidden="true">
    {picture && picture !== failed ? <img src={picture} alt="" referrerPolicy="no-referrer" onError={() => setFailed(picture)} /> : initial}
  </span>;
}

export default function AccountMenu({ account, onSignOut, onNavigate, inLibrary = false, inMistakes = false, onMistakes, onHome, onEngineering, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [ownerAccess, setOwnerAccess] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const metadata = account.user_metadata || {};
  const name = metadata.full_name || metadata.name || 'Student';

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    function keyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keyDown);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !onEngineering) { setOwnerAccess(false); return; }
    const controller = new AbortController();
    setOwnerAccess(false);
    apiFetch('/api/admin/access', { signal: controller.signal, cache: 'no-store' })
      .then(async response => response.ok && (await response.json()).allowed === true)
      .then(allowed => { if (!controller.signal.aborted) setOwnerAccess(allowed); })
      .catch(() => { if (!controller.signal.aborted) setOwnerAccess(false); });
    return () => controller.abort();
  }, [open, account.id, onEngineering]);

  async function signOut() {
    if (disabled || signingOut) return;
    setSigningOut(true);
    setError('');
    try { await onSignOut(); }
    catch (err) {
      setError(err.message || 'Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  function navigate() {
    if (disabled || signingOut) return;
    setOpen(false);
    onNavigate();
  }

  return <div className="profile-menu" ref={root} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button ref={trigger} type="button" className="profile-trigger" aria-label="Account menu" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <Avatar account={account} />
    </button>
    {open && <section className="profile-popover" aria-label="Your account">
      <div className="profile-identity">
        <Avatar account={account} />
        <div className="profile-details"><strong>{name}{ownerAccess && <small className="profile-owner-label">Admin</small>}</strong><span>{account.email}</span></div>
      </div>
      <button type="button" className="profile-action" disabled={disabled || signingOut} onClick={navigate}>
        <span className="profile-folder" aria-hidden="true" />{inLibrary ? 'Home' : 'My Lectures'}
      </button>
      {onMistakes && !inMistakes && <button type="button" className="profile-action" disabled={disabled || signingOut} onClick={() => { setOpen(false); onMistakes(); }}><span className="profile-bank-icon" aria-hidden="true">↻</span>Mistake Bank</button>}
      {inMistakes && onHome && <button type="button" className="profile-action" disabled={disabled || signingOut} onClick={() => { setOpen(false); onHome(); }}>Home</button>}
      {ownerAccess && onEngineering && <button type="button" className="profile-action profile-engineering" disabled={disabled || signingOut} onClick={() => { setOpen(false); onEngineering(); }}><span aria-hidden="true">⌘</span>Engineering Explorer</button>}
      <button type="button" className="profile-action profile-signout" disabled={disabled || signingOut} onClick={signOut}>
        <span className="profile-exit" aria-hidden="true">↪</span>{signingOut ? 'Signing out…' : 'Sign out'}
      </button>
      {error && <p className="account-error" role="alert">{error}</p>}
    </section>}
  </div>;
}
