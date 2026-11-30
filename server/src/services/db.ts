import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  EventItem,
  FriendRequestRecord,
  Profile,
} from '../types.js';

// Load server/.env first, then fallback to workspace root ../.env if empty/unset
dotenv.config();
if (!process.env.SUPABASE_URL?.trim() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
  const rootEnvPath = path.resolve(process.cwd(), '../.env');
  if (fs.existsSync(rootEnvPath)) {
    dotenv.config({ path: rootEnvPath, override: true });
  }
}

interface AuthShadowRecord {
  profile_id: string;
  auth_user_id?: string | null;
  email?: string | null;
  password_hash?: string | null;
  personality_traits?: string[] | null;
}

interface LocalDatabase {
  profiles: Profile[];
  friend_requests: FriendRequestRecord[];
  events: EventItem[];
  auth_links?: AuthShadowRecord[];
}

// Vercel serverless has a read-only filesystem; only /tmp is writable.
const IS_VERCEL = !!process.env.VERCEL;
const DATA_DIR = IS_VERCEL
  ? path.join('/tmp', 'data')
  : path.resolve(process.cwd(), 'data');
const LOCAL_DB_PATH = path.join(DATA_DIR, 'local-db.json');

const SEED_PROFILES: Profile[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    auth_user_id: null,
    email: 'raka.pratama@gmail.com',
    name: 'Raka Pratama',
    college: 'ITB',
    major: 'Teknik Informatika',
    description:
      'Kuasai: Algoritma, Struktur Data, C++, dan Backend API. Butuh belajar: UI/UX Prototyping & Figma. Karakter: Tenang, terstruktur, suka diskusi soal di papan tulis.',
    whatsapp: '+62 812-3456-7801',
    instagram: '@rakapratama.itb',
    avatar_color: '#0F766E',
    personality_traits: ['Ambis & Terstruktur', 'Suka Diskusi Aktif'],
    created_at: '2026-11-20T09:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    auth_user_id: null,
    email: 'nadia.kusuma@gmail.com',
    name: 'Nadia Kusuma',
    college: 'ITS',
    major: 'Sistem Informasi',
    description:
      'Kuasai: Desain Database, SQL, Pemodelan Bisnis, dan React. Butuh belajar: Machine Learning & Aljabar Linear. Karakter: Energik, terorganisir, menjaga progres kelompok tetap tepat waktu.',
    whatsapp: '+62 813-9876-5402',
    instagram: '@nadiakusuma_',
    avatar_color: '#B45309',
    personality_traits: ['Ambis & Terstruktur', 'Pendengar & Eksekutor'],
    created_at: '2026-11-21T10:30:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    auth_user_id: null,
    email: 'dimas.wijaya@gmail.com',
    name: 'Dimas Wijaya',
    college: 'PENS',
    major: 'Sains Data Terapan',
    description:
      'Kuasai: Python, Pandas, Sensor IoT, dan Mikrokontroler. Butuh belajar: Academic Writing & Public Speaking. Karakter: Suka eksperimen mini-project praktis.',
    whatsapp: '+62 857-1122-3303',
    instagram: '@dimas.pens',
    avatar_color: '#1D4ED8',
    personality_traits: ['Praktis & Langsung Coba', 'Tim Begadang (Night Owl)'],
    created_at: '2026-11-22T14:15:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    auth_user_id: null,
    email: 'alya.putri@gmail.com',
    name: 'Alya Putri',
    college: 'UNAIR',
    major: 'Kedokteran',
    description:
      'Kuasai: Anatomi, Biokimia, dan sistem hafalan Anki. Butuh belajar: Biostatistika & Python untuk olah data riset. Karakter: Sabar, konsisten dengan blok belajar Pomodoro 50/10.',
    whatsapp: '+62 811-2233-4404',
    instagram: '@alyaputri.md',
    avatar_color: '#9F1239',
    personality_traits: ['Fokus Mandiri (Silent Study)', 'Pendengar & Eksekutor'],
    created_at: '2026-11-23T08:45:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    auth_user_id: null,
    email: 'bagus.santoso@gmail.com',
    name: 'Bagus Santoso',
    college: 'Universitas Jember',
    major: 'Teknologi Informasi',
    description:
      'Kuasai: Web Frontend (HTML/CSS/Tailwind), Git, dan Video Editing. Butuh belajar: Kalkulus II & Jaringan Komputer. Karakter: Ramah, santai, suka belajar bareng lewat voice room.',
    whatsapp: '+62 822-5566-7705',
    instagram: '@bagus.unej',
    avatar_color: '#374151',
    personality_traits: ['Santai & Fleksibel', 'Deadliner / SKS'],
    created_at: '2026-11-24T13:20:00.000Z',
  },
];

const SEED_REQUESTS: FriendRequestRecord[] = [
  {
    id: '22222222-2222-4222-8222-222222222201',
    sender_id: '11111111-1111-4111-8111-111111111102', // Nadia (ITS) -> Raka (ITB)
    receiver_id: '11111111-1111-4111-8111-111111111101',
    status: 'pending',
    created_at: '2026-11-25T11:00:00.000Z',
  },
];

export interface VerifiedSupabaseUser {
  id: string;
  email: string;
  name?: string;
}

export class DatabaseService {
  private supabase: SupabaseClient | null = null;
  private localDb: LocalDatabase = {
    profiles: [...SEED_PROFILES],
    friend_requests: [...SEED_REQUESTS],
    events: [],
    auth_links: [],
  };

  constructor() {
    const url = process.env.SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    this.loadLocal();
    if (url && key) {
      this.supabase = createClient(url, key);
      console.log('[DB] Connected to Supabase PostgreSQL');
    } else {
      console.log('[DB] SUPABASE_URL not set — using local JSON store fallback (data/local-db.json)');
    }
  }

  public isUsingSupabase(): boolean {
    return this.supabase !== null;
  }

  private loadLocal() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(LOCAL_DB_PATH)) {
        try {
          const raw = fs.readFileSync(LOCAL_DB_PATH, 'utf-8');
          const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
          this.localDb = {
            profiles: parsed.profiles ?? [...SEED_PROFILES],
            friend_requests: parsed.friend_requests ?? [...SEED_REQUESTS],
            events: parsed.events ?? [],
            auth_links: parsed.auth_links ?? [],
          };
        } catch {
          this.saveLocal();
        }
      } else {
        this.saveLocal();
      }
    } catch (err) {
      console.warn('[DB] loadLocal fs error (serverless?):', err);
    }
  }

  private saveLocal() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(this.localDb, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[DB] saveLocal fs error (serverless?):', err);
    }
  }

  private isMissingColumnError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const code = (err as { code?: string }).code;
    const msg = (err as { message?: string }).message ?? '';
    return code === '42703' || code === 'PGRST204' || msg.includes('does not exist') || msg.includes('schema cache');
  }

  private upsertAuthLink(profile: Profile) {
    if (!profile.email && !profile.auth_user_id && !profile.password_hash && !profile.personality_traits?.length) return;
    const links = this.localDb.auth_links ?? [];
    const idx = links.findIndex((l) => l.profile_id === profile.id);
    const record: AuthShadowRecord = {
      profile_id: profile.id,
      auth_user_id: profile.auth_user_id ?? (idx !== -1 ? links[idx].auth_user_id : null),
      email: profile.email ?? (idx !== -1 ? links[idx].email : null),
      password_hash: profile.password_hash ?? (idx !== -1 ? links[idx].password_hash : null),
      personality_traits: profile.personality_traits ?? (idx !== -1 ? links[idx].personality_traits : []),
    };
    if (idx !== -1) {
      links[idx] = record;
    } else {
      links.push(record);
    }
    this.localDb.auth_links = links;
    this.saveLocal();
  }

  private mergeAuthLink(profile: Profile): Profile {
    const link = (this.localDb.auth_links ?? []).find((l) => l.profile_id === profile.id);
    const seedTraits = SEED_PROFILES.find((s) => s.id === profile.id)?.personality_traits;
    return {
      ...profile,
      auth_user_id: profile.auth_user_id ?? link?.auth_user_id ?? null,
      email: profile.email ?? link?.email ?? null,
      password_hash: profile.password_hash ?? link?.password_hash ?? null,
      personality_traits:
        Array.isArray(profile.personality_traits) && profile.personality_traits.length > 0
          ? profile.personality_traits
          : link?.personality_traits ?? seedTraits ?? [],
    };
  }

  async verifySupabaseUser(accessToken: string): Promise<VerifiedSupabaseUser | null> {
    if (!this.supabase || !accessToken) return null;
    const { data, error } = await this.supabase.auth.getUser(accessToken);
    if (error || !data.user || !data.user.email) return null;
    const fullName =
      (typeof data.user.user_metadata?.full_name === 'string' && data.user.user_metadata.full_name) ||
      (typeof data.user.user_metadata?.name === 'string' && data.user.user_metadata.name) ||
      undefined;
    return {
      id: data.user.id,
      email: data.user.email.toLowerCase(),
      name: fullName,
    };
  }

  async getProfiles(): Promise<Profile[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return ((data ?? []) as Profile[]).map((p) => this.mergeAuthLink(p));
    }
    return [...this.localDb.profiles].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  async getProfileById(id: string): Promise<Profile | null> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data ? this.mergeAuthLink(data as Profile) : null;
    }
    return this.localDb.profiles.find((p) => p.id === id) ?? null;
  }

  async getProfileByAuthUserId(authUserId: string): Promise<Profile | null> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .select('*')
        .eq('auth_user_id', authUserId)
        .maybeSingle();
      if (error) {
        if (this.isMissingColumnError(error)) {
          const shadow = (this.localDb.auth_links ?? []).find((l) => l.auth_user_id === authUserId);
          return this.getProfileById(shadow?.profile_id ?? authUserId);
        }
        throw error;
      }
      if (data) return this.mergeAuthLink(data as Profile);
      const shadow = (this.localDb.auth_links ?? []).find((l) => l.auth_user_id === authUserId);
      if (shadow) return this.getProfileById(shadow.profile_id);
      return this.getProfileById(authUserId);
    }
    return this.localDb.profiles.find((p) => p.auth_user_id === authUserId || p.id === authUserId) ?? null;
  }

  async getProfileByEmail(email: string): Promise<Profile | null> {
    const normalized = email.trim().toLowerCase();
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .select('*')
        .eq('email', normalized)
        .maybeSingle();
      if (error) {
        if (this.isMissingColumnError(error)) {
          const shadow = (this.localDb.auth_links ?? []).find(
            (l) => l.email?.toLowerCase() === normalized
          );
          return shadow ? this.getProfileById(shadow.profile_id) : null;
        }
        throw error;
      }
      if (data) return this.mergeAuthLink(data as Profile);
      const shadow = (this.localDb.auth_links ?? []).find(
        (l) => l.email?.toLowerCase() === normalized
      );
      return shadow ? this.getProfileById(shadow.profile_id) : null;
    }
    return (
      this.localDb.profiles.find((p) => p.email?.toLowerCase() === normalized) ?? null
    );
  }

  async createProfile(input: Omit<Profile, 'id' | 'created_at'>): Promise<Profile> {
    const newProfile: Profile = {
      ...input,
      auth_user_id: input.auth_user_id ?? null,
      email: input.email ? input.email.trim().toLowerCase() : null,
      id: input.auth_user_id || crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .insert(newProfile)
        .select()
        .single();
      if (error) {
        if (this.isMissingColumnError(error)) {
          const { auth_user_id: _a, email: _e, password_hash: _p, personality_traits: _pt, ...legacyProfile } = newProfile;
          const retry = await this.supabase
            .from('profiles')
            .insert(legacyProfile)
            .select()
            .single();
          if (retry.error) throw retry.error;
          this.upsertAuthLink(newProfile);
          return this.mergeAuthLink(retry.data as Profile);
        }
        throw error;
      }
      this.upsertAuthLink(newProfile);
      return this.mergeAuthLink(data as Profile);
    }
    this.localDb.profiles.unshift(newProfile);
    this.saveLocal();
    return newProfile;
  }

  async updateProfile(
    id: string,
    updates: Partial<Omit<Profile, 'id' | 'created_at'>>
  ): Promise<Profile | null> {
    const cleanUpdates: Partial<Omit<Profile, 'id' | 'created_at'>> = {};
    for (const [key, val] of Object.entries(updates)) {
      if (val !== undefined) {
        (cleanUpdates as Record<string, unknown>)[key] = val;
      }
    }
    if (Object.keys(cleanUpdates).length === 0) {
      return this.getProfileById(id);
    }

    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .update(cleanUpdates)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) {
        if (this.isMissingColumnError(error)) {
          const { auth_user_id, email, password_hash, personality_traits, ...legacyUpdates } = cleanUpdates;
          if (
            auth_user_id !== undefined ||
            email !== undefined ||
            password_hash !== undefined ||
            personality_traits !== undefined
          ) {
            this.upsertAuthLink({
              id,
              auth_user_id,
              email,
              password_hash,
              personality_traits,
              name: '',
              college: 'ITB',
              major: '',
              description: '',
              whatsapp: '',
              instagram: '',
              avatar_color: '',
              created_at: '',
            });
          }
          if (Object.keys(legacyUpdates).length === 0) {
            return this.getProfileById(id);
          }
          const retry = await this.supabase
            .from('profiles')
            .update(legacyUpdates)
            .eq('id', id)
            .select()
            .maybeSingle();
          if (retry.error) throw retry.error;
          return retry.data ? this.mergeAuthLink(retry.data as Profile) : null;
        }
        throw error;
      }
      if (data) {
        this.upsertAuthLink({ ...(data as Profile), ...cleanUpdates });
        return this.mergeAuthLink(data as Profile);
      }
      return null;
    }
    const idx = this.localDb.profiles.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    this.localDb.profiles[idx] = { ...this.localDb.profiles[idx], ...cleanUpdates };
    this.saveLocal();
    return this.localDb.profiles[idx];
  }

  async deleteProfile(id: string): Promise<boolean> {
    this.localDb.auth_links = (this.localDb.auth_links ?? []).filter((l) => l.profile_id !== id);
    this.saveLocal();

    if (this.supabase) {
      const { data: existing, error: findErr } = await this.supabase
        .from('profiles')
        .select('id')
        .eq('id', id)
        .maybeSingle();
      if (findErr) throw findErr;
      if (!existing) return false;

      const { error: delErr } = await this.supabase.from('profiles').delete().eq('id', id);
      if (delErr) throw delErr;
      return true;
    }

    const beforeCount = this.localDb.profiles.length;
    this.localDb.profiles = this.localDb.profiles.filter((p) => p.id !== id);
    if (this.localDb.profiles.length === beforeCount) return false;

    this.localDb.friend_requests = this.localDb.friend_requests.filter(
      (r) => r.sender_id !== id && r.receiver_id !== id
    );
    this.saveLocal();
    return true;
  }

  async getFriendRequestsForUser(userId: string): Promise<FriendRequestRecord[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('friend_requests')
        .select('*')
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as FriendRequestRecord[];
    }
    return this.localDb.friend_requests.filter(
      (r) => r.sender_id === userId || r.receiver_id === userId
    );
  }

  async createFriendRequest(senderId: string, receiverId: string): Promise<FriendRequestRecord> {
    if (this.supabase) {
      const { data: existing } = await this.supabase
        .from('friend_requests')
        .select('*')
        .or(
          `and(sender_id.eq.${senderId},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${senderId})`
        )
        .maybeSingle();
      if (existing) return existing as FriendRequestRecord;

      const record: FriendRequestRecord = {
        id: crypto.randomUUID(),
        sender_id: senderId,
        receiver_id: receiverId,
        status: 'pending',
        created_at: new Date().toISOString(),
      };
      const { data, error } = await this.supabase
        .from('friend_requests')
        .insert(record)
        .select()
        .single();
      if (error) throw error;
      return data as FriendRequestRecord;
    }

    const existing = this.localDb.friend_requests.find(
      (r) =>
        (r.sender_id === senderId && r.receiver_id === receiverId) ||
        (r.sender_id === receiverId && r.receiver_id === senderId)
    );
    if (existing) return existing;

    const record: FriendRequestRecord = {
      id: crypto.randomUUID(),
      sender_id: senderId,
      receiver_id: receiverId,
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    this.localDb.friend_requests.unshift(record);
    this.saveLocal();
    return record;
  }

  async updateFriendRequestStatus(
    requestId: string,
    status: 'accepted' | 'declined'
  ): Promise<FriendRequestRecord | null> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('friend_requests')
        .update({ status })
        .eq('id', requestId)
        .select()
        .maybeSingle();
      if (error) throw error;
      return (data as FriendRequestRecord) ?? null;
    }
    const idx = this.localDb.friend_requests.findIndex((r) => r.id === requestId);
    if (idx === -1) return null;
    this.localDb.friend_requests[idx].status = status;
    this.saveLocal();
    return this.localDb.friend_requests[idx];
  }

  // --- Events ---
  async getEvents(filters?: { category?: string; scope?: string }): Promise<EventItem[]> {
    const category = filters?.category?.trim();
    const scope = filters?.scope?.trim();

    if (this.supabase) {
      let query = this.supabase
        .from('events')
        .select('*')
        .order('scraped_at', { ascending: false });

      if (category && category !== 'All') {
        query = query.ilike('category', category);
      }
      if (scope && scope !== 'All') {
        query = query.ilike('scope', scope);
      }

      const { data, error } = await query;
      if (error) throw error;
      const rows = (data ?? []) as EventItem[];
      if (rows.length > 0) return rows;

      // Only fall back to local cache if Supabase has no events at all,
      // or if filtering for Competition before schema.sql constraint migration is applied.
      const { count, error: countError } = await this.supabase
        .from('events')
        .select('id', { count: 'exact', head: true });
      if (!countError && (count ?? 0) > 0 && category?.toLowerCase() !== 'competition') {
        return [];
      }
      return this.filterLocalEvents(category, scope);
    }

    return this.filterLocalEvents(category, scope);
  }

  private filterLocalEvents(category?: string, scope?: string): EventItem[] {
    return this.localDb.events.filter((e) => {
      if (category && category !== 'All' && e.category.toLowerCase() !== category.toLowerCase()) {
        return false;
      }
      if (scope && scope !== 'All' && e.scope.toLowerCase() !== scope.toLowerCase()) {
        return false;
      }
      return true;
    });
  }

  async replaceEvents(events: EventItem[]): Promise<{
    syncedToSupabase: boolean;
    savedCount: number;
    warning?: string;
  }> {
    if (!events.length) {
      return { syncedToSupabase: false, savedCount: 0 };
    }

    const deduped = Array.from(new Map(events.map((e) => [e.id, e])).values());
    this.localDb.events = [...deduped];

    if (this.supabase) {
      const { error: insError } = await this.supabase
        .from('events')
        .upsert(deduped, { onConflict: 'id' });

      if (insError) {
        if ((insError as { code?: string }).code === '23514') {
          const warning =
            'Supabase events_category_check does not yet allow "Competition". Run server/schema.sql in Supabase SQL Editor.';
          console.warn(`[DB] ${warning} Saving compatible categories to Supabase and keeping full list in cache.`);

          // Still persist Hackathon, Bootcamp, and Scholarship rows to Supabase
          const compatible = deduped.filter((e) => e.category !== 'Competition');
          if (compatible.length > 0) {
            await this.supabase.from('events').upsert(compatible, { onConflict: 'id' });
          }
          this.saveLocal();
          return {
            syncedToSupabase: false,
            savedCount: compatible.length,
            warning,
          };
        }
        throw insError;
      }

      // Remove stale events that are no longer in the latest verified scrape
      const activeIds = deduped.map((e) => e.id);
      const { data: existingRows, error: listError } = await this.supabase
        .from('events')
        .select('id');
      if (!listError && existingRows) {
        const staleIds = existingRows
          .map((r: { id: string }) => r.id)
          .filter((id) => !activeIds.includes(id));
        if (staleIds.length > 0) {
          await this.supabase.from('events').delete().in('id', staleIds);
        }
      }

      this.saveLocal();
      return { syncedToSupabase: true, savedCount: deduped.length };
    }

    this.saveLocal();
    return { syncedToSupabase: false, savedCount: deduped.length };
  }

  /**
   * Update thumbnail_url for a list of events (by id).
   * Works with both Supabase and local fallback.
   */
  async updateEventThumbnails(events: Array<{ id: string; thumbnail_url: string | null }>): Promise<void> {
    // Update local cache first
    for (const { id, thumbnail_url } of events) {
      const idx = this.localDb.events.findIndex((e) => e.id === id);
      if (idx !== -1) {
        this.localDb.events[idx].thumbnail_url = thumbnail_url;
      }
    }
    this.saveLocal();

    // Sync to Supabase
    if (this.supabase) {
      const results = await Promise.all(
        events.map(({ id, thumbnail_url }) =>
          this.supabase!.from('events').update({ thumbnail_url }).eq('id', id)
        )
      );
      for (const r of results) {
        if (r.error) {
          console.error('[DB] Failed to update event thumbnail_url:', r.error.message);
        }
      }
    }
  }
}

export const db = new DatabaseService();
