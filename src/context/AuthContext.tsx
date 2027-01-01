import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { mapAuthErrorToArabic } from '../lib/errors';
import type { Profile } from '../types/database';

interface SignInResult {
  profile: Profile | null;
  error: string | null;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<Profile | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchProfileById(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, role, phone, is_active, created_at')
    .eq('id', userId)
    .single();

  if (error || !data) {
    return null;
  }

  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!isSupabaseConfigured || !session?.user) {
      return null;
    }
    const nextProfile = await fetchProfileById(session.user.id);
    setProfile(nextProfile);
    return nextProfile;
  }, [session?.user]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    async function initializeAuth(): Promise<void> {
      try {
        const {
          data: { session: initialSession },
        } = await supabase.auth.getSession();

        if (!isMounted) return;

        setSession(initialSession);

        if (initialSession?.user) {
          const loadedProfile = await fetchProfileById(initialSession.user.id);
          if (!isMounted) return;
          setProfile(loadedProfile);
        } else {
          setProfile(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      setSession(nextSession);

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        setProfile(null);
        setLoading(false);
        return;
      }

      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        const userId = nextSession.user.id;
        queueMicrotask(() => {
          void fetchProfileById(userId).then((loadedProfile) => {
            if (isMounted) {
              setProfile(loadedProfile);
            }
          });
        });
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      if (!isSupabaseConfigured) {
        return {
          profile: null,
          error: 'إعدادات الاتصال بقاعدة البيانات غير مكتملة (.env.local).',
        };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user || !data.session) {
        return {
          profile: null,
          error: mapAuthErrorToArabic(error?.message),
        };
      }

      setSession(data.session);
      const loadedProfile = await fetchProfileById(data.user.id);
      setProfile(loadedProfile);

      if (!loadedProfile) {
        return {
          profile: null,
          error: 'تعذّر تحميل ملف المستخدم. يرجى التواصل مع إدارة العيادة.',
        };
      }

      if (!loadedProfile.is_active) {
        return {
          profile: loadedProfile,
          error: 'تم إيقاف هذا الحساب. يرجى التواصل مع إدارة العيادة.',
        };
      }

      return { profile: loadedProfile, error: null };
    },
    [],
  );

  const signOut = useCallback(async (): Promise<void> => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      signIn,
      signOut,
      refreshProfile,
    }),
    [session, profile, loading, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
