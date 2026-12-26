import { useEffect, useState } from 'react';
import App from '../App';
import { accountConfigError, authReturn, supabase } from '../services/supabase';
import googleLogo from '../assets/google-g.png';
import './Accounts.css';

export function Brand() {
  return <span className="fahhem-wordmark" aria-label="Fahhem">FA<span className="accent">HH</span>EM</span>;
}

function AccountForm({ recovery, onRecoveryDone, callbackError }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState(callbackError || '');
  const [notice, setNotice] = useState('');
  const current = recovery ? 'recovery' : mode;
  const disabled = busy || googleBusy;
  const showGoogle = current === 'login' || current === 'signup';
  const headings = { login: 'Welcome back', signup: 'Create your account', reset: 'Reset your password', recovery: 'Choose a new password' };

  function switchMode(next) {
    setMode(next);
    setPassword('');
    setError('');
    setNotice('');
  }
  async function signInWithGoogle() {
    if (disabled) return;
    setGoogleBusy(true);
    setError('');
    setNotice('');
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { prompt: 'select_account' },
          skipBrowserRedirect: true,
        },
      });
      if (error) throw error;
      if (!data?.url) throw new Error('Unable to start Google sign-in.');
      window.location.assign(data.url);
    } catch (err) {
      setError(err.message || 'Could not start Google sign-in. Try again.');
      setGoogleBusy(false);
    }
  }

  useEffect(() => {
    const resetPending = event => { if (event.persisted) setGoogleBusy(false); };
    window.addEventListener('pageshow', resetPending);
    return () => window.removeEventListener('pageshow', resetPending);
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (disabled) return;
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
        {showGoogle && <>
          <button type="button" className="account-google" onClick={signInWithGoogle} disabled={disabled}>
            <img src={googleLogo} alt="" width="20" height="20" />
            <span>{googleBusy ? 'Connecting to Google…' : 'Continue with Google'}</span>
          </button>
          <div className="account-divider"><span>or use email</span></div>
        </>}
        <form onSubmit={submit}>
          {current !== 'recovery' && <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} disabled={disabled} placeholder="you@example.com" /></label>}
          {current !== 'reset' && <label>Password<input type="password" autoComplete={current === 'login' ? 'current-password' : 'new-password'} minLength={current === 'login' ? 1 : 8} required value={password} onChange={e => setPassword(e.target.value)} disabled={disabled} /></label>}
          {current === 'login' && <button type="button" className="account-link account-forgot" disabled={disabled} onClick={() => switchMode('reset')}>Forgot password?</button>}
          {error && <p className="account-error" role="alert">{error}</p>}
          {notice && <p className="account-notice" role="status">{notice}</p>}
          <button type="submit" className="account-primary" disabled={disabled}>{busy ? 'Please wait…' : { login: 'Sign in', signup: 'Create account', reset: 'Send reset link', recovery: 'Update password' }[current]}</button>
        </form>
        {current === 'login' ? <p className="account-switch">New to Fahhem? <button type="button" className="account-link" disabled={disabled} onClick={() => switchMode('signup')}>Create an account</button></p> :
          current !== 'recovery' && <p className="account-switch"><button type="button" className="account-link" disabled={disabled} onClick={() => switchMode('login')}>Back to sign in</button></p>}
      </div>
    </section>
  </main>;
}

export default function AccountGate() {
  const [session, setSession] = useState(null);
  const [initialized, setInitialized] = useState(!supabase);
  const [recovery, setRecovery] = useState(false);
  const [callbackError, setCallbackError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') { setRecovery(false); setCallbackError(''); }
      if (event === 'INITIAL_SESSION' && !nextSession && (authReturn.error || authReturn.errorCode || authReturn.code)) {
        setCallbackError(authReturn.error === 'access_denied' ? 'Sign-in was cancelled. Try again.' : 'This sign-in link could not be completed. Please try again in the same browser.');
        // Remove only callback parameters after the SDK has finished initializing.
        const url = new URL(window.location.href);
        for (const key of ['code', 'error', 'error_code', 'error_description']) url.searchParams.delete(key);
        const hash = new URLSearchParams(url.hash.slice(1));
        if (hash.has('error') || hash.has('error_code')) url.hash = '';
        window.history.replaceState(window.history.state, '', url.href);
      }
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
  if (!session || recovery) return <AccountForm recovery={recovery} onRecoveryDone={() => setRecovery(false)} callbackError={callbackError} />;
  // A different account must never reuse the previous account's in-memory viewer or quiz.
  return <App key={session.user.id} account={session.user} onSignOut={signOut} />;
}
