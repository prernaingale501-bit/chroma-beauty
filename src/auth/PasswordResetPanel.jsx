import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthProvider';

export default function PasswordResetPanel({ onDone }) {
  const {user}=useAuth();const [password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const submit=async(event)=>{event.preventDefault();setBusy(true);setError('');const {error:resetError}=await supabase.auth.updateUser({password});if(resetError)setError(resetError.message);else{setMessage('Your password has been updated.');setPassword('');}setBusy(false);};
  return <main className="password-reset"><span className="eyebrow">CHROMA ACCOUNT SECURITY</span><h1>Choose a new password</h1>{user?<form onSubmit={submit}><label>New password<input type="password" minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="button button-dark" disabled={busy}>{busy?'Updating…':'Update password'} <ArrowRight size={15}/></button></form>:<p className="data-error">Open this page from the password reset email so we can verify your recovery link.</p>}{error&&<p className="data-error" role="alert">{error}</p>}{message&&<p className="workspace-message" role="status">{message}</p>}<button className="table-action" onClick={onDone}>Return to the shop</button></main>;
}
