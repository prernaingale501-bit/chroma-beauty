import React, { useState } from 'react';
import { ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { supabase } from '../lib/supabase';
import { usePreview } from '../preview/PreviewProvider';

export default function AuthPanel({ onDone, onDashboard, initialMode = 'signin', audience = 'customer' }) {
  const auth = useAuth();
  const preview = usePreview();
  const user = preview?.user || auth.user;
  const profile = preview?.user || auth.profile;
  const [mode, setMode] = useState(initialMode);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [identity, setIdentity] = useState('');
  const [error, setError] = useState('');

  function changeMode(next) {
    setMode(next);
    setMessage('');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const email = fields.email?.trim().toLowerCase();
    const phone = fields.phone?.trim();
    setMessage('');
    setError('');
    if (['signup','new-password'].includes(mode) && fields.password !== fields.confirm) {
      setError('Passwords must match.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        if (preview) {
          if (preview.customers.some(item => item.email.toLowerCase() === email || item.phone === phone) || email === 'admin@example.test') {
            throw new Error('That email or mobile number is already registered in this preview.');
          }
          preview.save('customers', { full_name: fields.full_name.trim(), email, phone, password: fields.password, is_active: true });
        } else {
          const { error: failure } = await supabase.auth.signUp({ email, password: fields.password, options: { data: { full_name: fields.full_name, phone } } });
          if (failure) throw failure;
        }
        changeMode('registered');
      } else if (mode === 'reset') {
        if (preview) {
          setIdentity(email);
          changeMode('new-password');
        } else {
          const { error: failure } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: new URL(import.meta.env.BASE_URL+'reset-password',window.location.origin).href });
          if (failure) throw failure;
          setMessage('If this address is registered, a reset link will arrive by email.');
        }
      } else if (mode === 'new-password') {
        const account = preview.customers.find(item => item.email === identity);
        if (!account) throw new Error('No matching preview account.');
        preview.save('customers', { id: account.id, password: fields.password });
        changeMode('signin');
        setMessage('Preview password updated.');
      } else {
        if (preview) {
          const failure = preview.signIn(fields.identity, fields.password);
          if (failure) throw new Error(failure);
        } else {
          const { error: failure } = await supabase.auth.signInWithPassword({ email, password: fields.password });
          if (failure) throw failure;
        }
        onDone?.();
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    if (preview) preview.signOut();
    else {
      const { error: failure } = await supabase.auth.signOut();
      if (failure) { setError(failure.message); return; }
    }
    setMessage('You are signed out.');
  }

  if (!auth.configured && !preview) return <div className="auth-panel"><p className="modal-lede">Authentication is not connected. You can exercise the account screens in the local preview.</p><a className="button button-dark" href={import.meta.env.BASE_URL+'?preview=1'}>Open frontend preview</a></div>;
  if (user && mode !== 'registered') return <div className="auth-panel"><h3>{profile?.full_name || user.email}</h3><p>{user.email}</p>{onDashboard && <button className="button button-outline modal-primary" onClick={onDashboard}>Open dashboard <ArrowRight size={15}/></button>}<button className="button button-dark modal-primary" onClick={logout}>Sign out <LogOut size={15}/></button>{error&&<p role="alert">{error}</p>}</div>;
  if (mode === 'registered') return <div className="auth-panel"><h3>Registration complete</h3><p role="status">{preview?'Your preview account is ready.':'Check your inbox to confirm your email address.'}</p><button className="button button-dark" onClick={() => user ? onDone?.() : changeMode('signin')}>{user?'Continue':'Continue to sign in'}</button></div>;

  const passwordMode = mode !== 'reset';
  const confirm = mode === 'signup' || mode === 'new-password';
  const title = { signin: audience === 'customer' ? 'Welcome back' : audience === 'vendor' ? 'Vendor sign in' : 'Admin sign in', signup: 'Create your account', reset: 'Forgot password', 'new-password': 'Choose a new password' }[mode];

  return <div className="auth-panel">
    <span className="eyebrow">CHROMA BEAUTY ACCOUNT</span><h3>{title}</h3>
    {preview && <p className="modal-lede">{audience==='admin'?'Preview credentials: admin@example.test / Preview123!':'Use sample details in this preview.'}</p>}
    <form key={mode} onSubmit={submit}>
      {mode==='signup' && <label>Full name<input name="full_name" autoComplete="name" maxLength={100} required/></label>}
      {mode==='signin' && preview
        ? <label>Email or mobile number<input name="identity" autoComplete="username" required/></label>
        : mode!=='new-password' && <label>Email<input name="email" type="email" autoComplete="email" required/></label>}
      {mode==='signup' && <label>Mobile number<input name="phone" type="tel" autoComplete="tel" pattern="[0-9]{7,15}" required/></label>}
      {passwordMode && <label>Password<input name="password" type={visible?'text':'password'} autoComplete={confirm?'new-password':'current-password'} minLength={8} required/></label>}
      {confirm && <label>Confirm password<input name="confirm" type={visible?'text':'password'} autoComplete="new-password" minLength={8} required/></label>}
      {passwordMode && <label className="check-label"><input type="checkbox" checked={visible} onChange={event=>setVisible(event.target.checked)}/>Show passwords</label>}
      {mode==='signup' && <label className="check-label"><input type="checkbox" required/>I accept the terms and conditions.</label>}
      <button className="button button-dark modal-primary" disabled={busy}>{busy?'Please wait…':{ signin:'Sign in', signup:'Create account', reset: preview?'Continue to reset':'Send reset link', 'new-password':'Update password' }[mode]} <ArrowRight size={15}/></button>
    </form>
    {message&&<p className="auth-message" role="status">{message}</p>}
    {error&&<p className="data-error" role="alert">{error}</p>}
    <div className="auth-links">
      {mode==='signin'&&<button onClick={()=>changeMode('reset')}>Forgot password?</button>}
      {mode==='signin'&&audience!=='admin'?<button onClick={()=>changeMode('signup')}>Create an account</button>:mode!=='signin'&&<button onClick={()=>changeMode('signin')}>Back to sign in</button>}
    </div>
  </div>;
}
