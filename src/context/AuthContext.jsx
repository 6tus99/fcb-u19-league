import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import supabase from '../lib/supabase';

const AuthContext = createContext(null);
let profileChannelSequence = 0;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (uid, attempt = 0) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();
    if (!error && data) {
      setProfile(data);
      return;
    }
    // The profile row is created by a database trigger right after sign-up,
    // so it can briefly 404. Retry a couple of times.
    if (attempt < 3) {
      setTimeout(() => fetchProfile(uid, attempt + 1), 900);
    } else {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) fetchProfile(session.user.id);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) fetchProfile(session.user.id);
      else setProfile(null);
    });

    return () => sub.subscription.unsubscribe();
  }, [fetchProfile]);

  // Role/team changes must be reflected in an already-open session. The server
  // checks permissions immediately; this refresh removes stale dashboard UI too.
  useEffect(() => {
    const id = user?.id;
    if (!id) return undefined;
    const refresh = () => { if (document.visibilityState !== 'hidden') fetchProfile(id); };
    const channel = supabase.channel(`own-profile-${id}-${++profileChannelSequence}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${id}` }, refresh)
      .subscribe(status => { if (status === 'SUBSCRIBED') refresh(); });
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(refresh, 15000);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); supabase.removeChannel(channel); };
  }, [user?.id, fetchProfile]);

  const login = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  };

  const register = async ({ fullName, email, password, phone }) => {
    // Everyone registers as a fan. Role upgrades are granted later by a
    // league admin (with a phone verification code — see pending_role_changes).
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role: 'fan',
          phone: phone || null,
          team_id: null,
        },
      },
    });
    if (error) throw new Error(error.message);
    return data;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  };

  const refreshProfile = () => {
    if (user) fetchProfile(user.id);
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, login, register, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
