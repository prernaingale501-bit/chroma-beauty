import React, { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    const loadProfile = async (user) => {
      if (!user) {
        if (alive) setProfile(null);
        return;
      }
      const { data, error } = await supabase.from('profiles').select('id, role, full_name, is_active').eq('id', user.id).maybeSingle();
      if (alive) setProfile(error ? null : data);
    };
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!alive) return;
      if (error) console.error('Could not restore Supabase session:', error.message);
      setSession(data?.session ?? null);
      await loadProfile(data?.session?.user ?? null);
      if (alive) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
        setLoading(false);
        return;
      }
      // Run the profile request after the auth callback returns to avoid locking the auth client.
      window.setTimeout(() => loadProfile(nextSession.user).finally(() => alive && setLoading(false)), 0);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={{ session, user: session?.user ?? null, profile, loading, configured: isSupabaseConfigured }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
