import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseAuthEnabled = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseAuthEnabled
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function signUpWithSupabaseEmail(
  email: string,
  password: string,
  fullName: string
) {
  if (!supabase) {
    throw new Error('Supabase client belum dikonfigurasi.');
  }
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: {
        full_name: fullName.trim(),
      },
    },
  });
  if (error) throw error;
  return data;
}

export async function signInWithSupabasePassword(email: string, password: string) {
  if (!supabase) {
    throw new Error('Supabase client belum dikonfigurasi.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) {
    if (error.message.toLowerCase().includes('email not confirmed')) {
      throw new Error(
        'Gmail kamu belum diverifikasi. Silakan buka kotak masuk Gmail dan klik tautan verifikasi dari Supabase terlebih dahulu.'
      );
    }
    throw new Error('Email Gmail atau password salah.');
  }
  return data;
}

export async function signInWithGoogleOAuth(): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase client belum dikonfigurasi (VITE_SUPABASE_ANON_KEY belum diisi).');
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        access_type: 'offline',
        prompt: 'select_account',
      },
    },
  });
  if (error) throw error;
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}
