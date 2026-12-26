import { useEffect, useState } from 'react';
import App from '../App';
import { accountConfigError, supabase } from '../services/supabase';
import './Accounts.css';

export function Brand() {
  return <span className="fahhem-wordmark" aria-label="Fahhem">FA<span className="accent">HH</span>EM</span>;
}

function AccountForm({ recovery, onRecoveryDone }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const current = recovery ? 'recovery' : mode;
  const headings = { login: 'Welcome back', signup: 'Create your account', reset: 'Reset your password', recovery: 'Choose a new password' };

  function switchMode(next) {
    setMode(next);
    setPassword('');
    setError('');
    setNotice('');
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (current === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (current === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (!data.session) {
          switchMode('login');
          setNotice('Check your inbox to confirm your email, then sign in.');
        }
      } else if (current === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
        if (error) throw error;
        setNotice('If an account exists for this email, check your inbox for a reset link.');
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onRecoveryDone();
      }
    } catch (err) {
      setError(err.message || 'Could not complete the request. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="account-page">
    <header className="account-header"><Brand /></header>
    <section className="account-layout">
      <div className="account-intro"><h1>Don't just read.<br /><span>Understand.</span></h1><p>Keep your lectures in one place and reopen them from any device.</p></div>
      <div className="account-panel">
        <h2>{headings[current]}</h2>
        <p className="account-muted">{current === 'login' ? 'Sign in to your personal study space.' : current === 'signup' ? 'Start building your lecture library.' : current === 'reset' ? 'We’ll send a recovery link to your email.' : 'Choose a password with at least 8 characters.'}</p>
        <form onSubmit={submit}>
          {current !== 'recovery' && <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} disabled={busy} placeholder="you@example.com" /></label>}
          {current !== 'reset' && <label>Password<input type="password" autoComplete={current === 'login' ? 'current-password' : 'new-password'} minLength={current === 'login' ? 1 : 8} required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /></label>}
          {current === 'login' && <button type="button" className="account-link account-forgot" disabled={busy} onClick={() => switchMode('reset')}>Forgot password?</button>}
          {error && <p className="account-error" role="alert">{error}</p>}
          {notice && <p className="account-notice" role="status">{notice}</p>}
          <button type="submit" className="account-primary" disabled={busy}>{busy ? 'Please wait…' : { login: 'Sign in', signup: 'Create account', reset: 'Send reset link', recovery: 'Update password' }[current]}</button>
        </form>
        {current === 'login' ? <p className="account-switch">New to Fahhem? <button type="button" className="account-link" disabled={busy} onClick={() => switchMode('signup')}>Create an account</button></p> :
          current !== 'recovery' && <p className="account-switch"><button type="button" className="account-link" disabled={busy} onClick={() => switchMode('login')}>Back to sign in</button></p>}
      </div>
    </section>
  </main>;
}

export default function AccountGate() {
  const [session, setSession] = useState(null);
  const [initialized, setInitialized] = useState(!supabase);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') setRecovery(false);
      setInitialized(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function signOut() {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
  }

  if (accountConfigError) return <main className="account-state"><Brand /><p role="alert">Account configuration is incomplete. Set both Supabase environment variables.</p></main>;
  if (!supabase) return <App />;
  if (!initialized) return <main className="account-state"><Brand /><p role="status">Opening your study space…</p></main>;
  if (!session || recovery) return <AccountForm recovery={recovery} onRecoveryDone={() => setRecovery(false)} />;
  // A different account must never reuse the previous account's in-memory viewer or quiz.
  return <App key={session.user.id} account={session.user} onSignOut={signOut} />;
}
