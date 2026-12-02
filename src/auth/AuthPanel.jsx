import React, { useState } from 'react';
import { ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { supabase } from '../lib/supabase';

export default function AuthPanel({ onDone, onDashboard }) {
  const { user, profile, configured } = useAuth();
  const [mode, setMode] = useState('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    let error;
    if (mode === 'signup') {
      ({ error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } }));
      if (!error) setMessage('Check your email to confirm your account, then sign in.');
    } else if (mode === 'reset') {
      ({ error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }));
      if (!error) setMessage('If an account exists for that email, a password reset link is on its way.');
    } else {
      ({ error } = await supabase.auth.signInWithPassword({ email, password }));
      if (!error) onDone?.();
    }
    if (error) setMessage(error.message);
    setBusy(false);
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) setMessage(error.message);
    else setMessage('You are signed out.');
  };

  if (!configured) return <div className="auth-panel"><p className="modal-lede">Authentication is not connected yet. Add your Supabase project URL and public anon key to <code>.env.local</code>, then restart the dev server.</p></div>;
  if (user) return <div className="auth-panel"><span className="eyebrow">YOUR CHROMA ACCOUNT</span><h3>{profile?.full_name || user.email}</h3><p className="modal-lede">{user.email}<br/>Account type: {profile?.role ?? 'customer'}{profile?.is_active === false ? ' · inactive' : ''}</p>{profile?.role==='customer'&&<button className="button button-outline modal-primary" onClick={onDashboard}>My account dashboard <ArrowRight size={15}/></button>}<button className="button button-dark modal-primary" onClick={logout}>Sign out <LogOut size={15}/></button>{message&&<p className="auth-message" role="status">{message}</p>}</div>;

  return <div className="auth-panel">
    <span className="eyebrow">CHROMA BEAUTY ACCOUNT</span>
    <h3>{mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Welcome back'}</h3>
    <form onSubmit={submit}>
      {mode === 'signup'&&<label>Full name<input autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)} required/></label>}
      <label>Email<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
      {mode!=='reset'&&<label>Password<input type="password" autoComplete={mode==='signup'?'new-password':'current-password'} minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required/></label>}
      <button className="button button-dark modal-primary" disabled={busy}>{busy?'Please wait…':mode==='signup'?'Create account':mode==='reset'?'Send reset link':'Sign in'} <ArrowRight size={15}/></button>
    </form>
    {message&&<p className="auth-message" role="status">{message}</p>}
    <div className="auth-links">
      {mode==='signin'&&<button onClick={()=>{setMode('reset');setMessage('')}}>Forgot password?</button>}
      <button onClick={()=>{setMode(mode==='signup'?'signin':'signup');setMessage('')}}>{mode==='signup'?'Already have an account? Sign in':'New to Chroma? Create an account'}</button>
    </div>
  </div>;
}
