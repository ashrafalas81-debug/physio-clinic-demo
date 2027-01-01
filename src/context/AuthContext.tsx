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
import {
  DEMO_USERS,
  getActiveDemoRole,
  setActiveDemoRole,
  type DemoRole,
} from '../lib/demoStore';
import { mapAuthErrorToArabic } from '../lib/errors';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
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
  demoRole: DemoRole | null;
  enterDemo: (role: DemoRole) => void;
  exitDemo: () => void;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<Profile | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function buildDemoUser(role: DemoRole): User {
  const demo = DEMO_USERS[role];
  return {
    id: demo.profile.id,
    email: demo.email,
    app_metadata: { role: demo.profile.role },
    user_metadata: { full_name: demo.profile.full_name },
    aud: 'authenticated',
    created_at: demo.profile.created_at,
  };
}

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
  const initialDemo = getActiveDemoRole();
  const [demoRole, setDemoRole] = useState<DemoRole | null>(initialDemo);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(
    initialDemo ? DEMO_USERS[initialDemo].profile : null,
  );
  const [loading, setLoading] = useState<boolean>(
    !initialDemo && isSupabaseConfigured,
  );

  const enterDemo = useCallback((role: DemoRole): void => {
    setActiveDemoRole(role);
    setDemoRole(role);
    setSession(null);
    setProfile(DEMO_USERS[role].profile);
    setLoading(false);
  }, []);

  const exitDemo = useCallback((): void => {
    setActiveDemoRole(null);
    setDemoRole(null);
    setProfile(null);
    setSession(null);
    // Clean ?demo= query parameter if present
    if (typeof window !== 'undefined' && window.location.search.includes('demo=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('demo');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (demoRole) {
      const demoId = DEMO_USERS[demoRole].profile.id;
      const nextProfile = await fetchProfileById(demoId);
      setProfile(nextProfile);
      return nextProfile;
    }
    if (!isSupabaseConfigured || !session?.user) {
      return null;
    }
    const nextProfile = await fetchProfileById(session.user.id);
    setProfile(nextProfile);
    return nextProfile;
  }, [demoRole, session?.user]);

  useEffect(() => {
    if (demoRole) {
      setLoading(false);
      return;
    }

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
  }, [demoRole]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      setActiveDemoRole(null);
      setDemoRole(null);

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
          error: 'تعذّر تحميل ملف المستخدم. يرجى التواصل مع إدارة مركز الأهرام.',
        };
      }

      if (!loadedProfile.is_active) {
        return {
          profile: loadedProfile,
          error: 'تم إيقاف هذا الحساب. يرجى التواصل مع إدارة مركز الأهرام.',
        };
      }

      return { profile: loadedProfile, error: null };
    },
    [],
  );

  const signOut = useCallback(async (): Promise<void> => {
    if (demoRole) {
      exitDemo();
      return;
    }
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
  }, [demoRole, exitDemo]);

  const activeUser = useMemo<User | null>(
    () => (demoRole ? buildDemoUser(demoRole) : (session?.user ?? null)),
    [demoRole, session?.user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: activeUser,
      profile,
      loading,
      demoRole,
      enterDemo,
      exitDemo,
      signIn,
      signOut,
      refreshProfile,
    }),
    [
      session,
      activeUser,
      profile,
      loading,
      demoRole,
      enterDemo,
      exitDemo,
      signIn,
      signOut,
      refreshProfile,
    ],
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
