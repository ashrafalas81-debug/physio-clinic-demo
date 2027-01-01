import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import {
  createDemoFunctions,
  createDemoQuery,
  createDemoStorage,
  getActiveDemoRole,
  runDemoRpc,
} from './demoStore';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-ref'),
);

const fallbackUrl = 'https://placeholder.supabase.co';
const fallbackKey = 'placeholder-anon-key';

const realSupabase: SupabaseClient<Database> = createClient<Database>(
  isSupabaseConfigured && supabaseUrl ? supabaseUrl : fallbackUrl,
  isSupabaseConfigured && supabaseAnonKey ? supabaseAnonKey : fallbackKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);

const demoStorage = createDemoStorage();
const demoFunctions = createDemoFunctions();

export const supabase: SupabaseClient<Database> = new Proxy(realSupabase, {
  get(target, prop, receiver) {
    if (getActiveDemoRole() !== null) {
      if (prop === 'from') {
        return (table: string) => createDemoQuery(table);
      }
      if (prop === 'rpc') {
        return (fn: string, args?: Record<string, unknown>) =>
          runDemoRpc(fn, args);
      }
      if (prop === 'storage') {
        return demoStorage;
      }
      if (prop === 'functions') {
        return demoFunctions;
      }
    }
    return Reflect.get(target, prop, receiver);
  },
});
