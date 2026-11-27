import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  AllChatMessageRecord,
  DirectMessageRecord,
  DirectThreadRecord,
  DirectThreadStatus,
  EventItem,
  FriendRequestRecord,
  Profile,
} from '../types.js';

interface LocalDatabase {
  profiles: Profile[];
  friend_requests: FriendRequestRecord[];
  events: EventItem[];
  all_messages: AllChatMessageRecord[];
  direct_threads: DirectThreadRecord[];
  direct_messages: DirectMessageRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LOCAL_DB_PATH = path.join(DATA_DIR, 'local-db.json');

const SEED_PROFILES: Profile[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    name: 'Raka Pratama',
    college: 'ITB',
    major: 'Teknik Informatika',
    description:
      'Kuasai: Algoritma, Struktur Data, C++, dan Backend API. Butuh belajar: UI/UX Prototyping & Figma. Karakter: Tenang, terstruktur, suka diskusi soal di papan tulis.',
    whatsapp: '+62 812-3456-7801',
    instagram: '@rakapratama.itb',
    avatar_color: '#0F766E',
    created_at: '2026-11-20T09:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    name: 'Nadia Kusuma',
    college: 'ITS',
    major: 'Sistem Informasi',
    description:
      'Kuasai: Desain Database, SQL, Pemodelan Bisnis, dan React. Butuh belajar: Machine Learning & Aljabar Linear. Karakter: Energik, terorganisir, menjaga progres kelompok tetap tepat waktu.',
    whatsapp: '+62 813-9876-5402',
    instagram: '@nadiakusuma_',
    avatar_color: '#B45309',
    created_at: '2026-11-21T10:30:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    name: 'Dimas Wijaya',
    college: 'PENS',
    major: 'Sains Data Terapan',
    description:
      'Kuasai: Python, Pandas, Sensor IoT, dan Mikrokontroler. Butuh belajar: Academic Writing & Public Speaking. Karakter: Suka eksperimen mini-project praktis.',
    whatsapp: '+62 857-1122-3303',
    instagram: '@dimas.pens',
    avatar_color: '#1D4ED8',
    created_at: '2026-11-22T14:15:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    name: 'Alya Putri',
    college: 'UNAIR',
    major: 'Kedokteran',
    description:
      'Kuasai: Anatomi, Biokimia, dan sistem hafalan Anki. Butuh belajar: Biostatistika & Python untuk olah data riset. Karakter: Sabar, konsisten dengan blok belajar Pomodoro 50/10.',
    whatsapp: '+62 811-2233-4404',
    instagram: '@alyaputri.md',
    avatar_color: '#9F1239',
    created_at: '2026-11-23T08:45:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    name: 'Bagus Santoso',
    college: 'Universitas Jember',
    major: 'Teknologi Informasi',
    description:
      'Kuasai: Web Frontend (HTML/CSS/Tailwind), Git, dan Video Editing. Butuh belajar: Kalkulus II & Jaringan Komputer. Karakter: Ramah, santai, suka belajar bareng lewat voice room.',
    whatsapp: '+62 822-5566-7705',
    instagram: '@bagus.unej',
    avatar_color: '#374151',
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

const SEED_ALL_MESSAGES: AllChatMessageRecord[] = [
  {
    id: '33333333-3333-4333-8333-333333333301',
    sender_id: '11111111-1111-4111-8111-111111111101',
    content: 'Halo teman-teman lintas kampus! Ada yang lagi cari partner tim buat GEMASTIK atau lomba nasional bulan ini?',
    created_at: '2026-11-26T09:15:00.000Z',
  },
  {
    id: '33333333-3333-4333-8333-333333333302',
    sender_id: '11111111-1111-4111-8111-111111111102',
    content: 'Aku tertarik banget! Kebetulan lagi butuh teman yang jago backend atau data buat kolaborasi.',
    created_at: '2026-11-26T09:22:00.000Z',
  },
];

export class DatabaseService {
  private supabase: SupabaseClient | null = null;
  private localDb: LocalDatabase = {
    profiles: [...SEED_PROFILES],
    friend_requests: [...SEED_REQUESTS],
    events: [],
    all_messages: [...SEED_ALL_MESSAGES],
    direct_threads: [],
    direct_messages: [],
  };

  constructor() {
    const url = process.env.SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (url && key) {
      this.supabase = createClient(url, key);
      console.log('[DB] Connected to Supabase PostgreSQL');
    } else {
      console.log('[DB] SUPABASE_URL not set — using local JSON store fallback (data/local-db.json)');
      this.loadLocal();
    }
  }

  public isUsingSupabase(): boolean {
    return this.supabase !== null;
  }

  private loadLocal() {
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
          all_messages: parsed.all_messages ?? [...SEED_ALL_MESSAGES],
          direct_threads: parsed.direct_threads ?? [],
          direct_messages: parsed.direct_messages ?? [],
        };
      } catch {
        this.saveLocal();
      }
    } else {
      this.saveLocal();
    }
  }

  private saveLocal() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(this.localDb, null, 2), 'utf-8');
  }

  async getProfiles(): Promise<Profile[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Profile[];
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
      return (data as Profile) ?? null;
    }
    return this.localDb.profiles.find((p) => p.id === id) ?? null;
  }

  async createProfile(input: Omit<Profile, 'id' | 'created_at'>): Promise<Profile> {
    const newProfile: Profile = {
      ...input,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .insert(newProfile)
        .select()
        .single();
      if (error) throw error;
      return data as Profile;
    }
    this.localDb.profiles.unshift(newProfile);
    this.saveLocal();
    return newProfile;
  }

  async updateProfile(id: string, updates: Partial<Omit<Profile, 'id' | 'created_at'>>): Promise<Profile | null> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('profiles')
        .update(updates)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw error;
      return (data as Profile) ?? null;
    }
    const idx = this.localDb.profiles.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    this.localDb.profiles[idx] = { ...this.localDb.profiles[idx], ...updates };
    this.saveLocal();
    return this.localDb.profiles[idx];
  }

  async deleteProfile(id: string): Promise<boolean> {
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
    this.localDb.all_messages = this.localDb.all_messages.filter((m) => m.sender_id !== id);

    const removedThreadIds = new Set(
      this.localDb.direct_threads
        .filter((t) => t.sender_id === id || t.receiver_id === id)
        .map((t) => t.id)
    );
    this.localDb.direct_threads = this.localDb.direct_threads.filter((t) => !removedThreadIds.has(t.id));
    this.localDb.direct_messages = this.localDb.direct_messages.filter(
      (m) => !removedThreadIds.has(m.thread_id) && m.sender_id !== id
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

  async areFriends(userA: string, userB: string): Promise<boolean> {
    const requests = await this.getFriendRequestsForUser(userA);
    return requests.some(
      (r) =>
        r.status === 'accepted' &&
        ((r.sender_id === userA && r.receiver_id === userB) ||
          (r.sender_id === userB && r.receiver_id === userA))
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

  // --- All Chat ---
  async getAllMessages(): Promise<AllChatMessageRecord[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('all_messages')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as AllChatMessageRecord[];
    }
    return [...this.localDb.all_messages].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }

  async createAllMessage(senderId: string, content: string): Promise<AllChatMessageRecord> {
    const record: AllChatMessageRecord = {
      id: crypto.randomUUID(),
      sender_id: senderId,
      content,
      created_at: new Date().toISOString(),
    };
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('all_messages')
        .insert(record)
        .select()
        .single();
      if (error) throw error;
      return data as AllChatMessageRecord;
    }
    this.localDb.all_messages.push(record);
    this.saveLocal();
    return record;
  }

  // --- Direct Personal Chat ---
  async getDirectThreadsForUser(userId: string): Promise<DirectThreadRecord[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('direct_threads')
        .select('*')
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as DirectThreadRecord[];
    }
    return this.localDb.direct_threads
      .filter((t) => t.sender_id === userId || t.receiver_id === userId)
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  }

  async getDirectThreadBetween(userA: string, userB: string): Promise<DirectThreadRecord | null> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('direct_threads')
        .select('*')
        .or(
          `and(sender_id.eq.${userA},receiver_id.eq.${userB}),and(sender_id.eq.${userB},receiver_id.eq.${userA})`
        )
        .maybeSingle();
      if (error) throw error;
      return (data as DirectThreadRecord) ?? null;
    }
    return (
      this.localDb.direct_threads.find(
        (t) =>
          (t.sender_id === userA && t.receiver_id === userB) ||
          (t.sender_id === userB && t.receiver_id === userA)
      ) ?? null
    );
  }

  async getDirectThreadById(threadId: string): Promise<DirectThreadRecord | null> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('direct_threads')
        .select('*')
        .eq('id', threadId)
        .maybeSingle();
      if (error) throw error;
      return (data as DirectThreadRecord) ?? null;
    }
    return this.localDb.direct_threads.find((t) => t.id === threadId) ?? null;
  }

  async createDirectThread(
    senderId: string,
    receiverId: string,
    status: DirectThreadStatus
  ): Promise<DirectThreadRecord> {
    const existing = await this.getDirectThreadBetween(senderId, receiverId);
    if (existing) return existing;

    const now = new Date().toISOString();
    const record: DirectThreadRecord = {
      id: crypto.randomUUID(),
      sender_id: senderId,
      receiver_id: receiverId,
      status,
      created_at: now,
      updated_at: now,
    };
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('direct_threads')
        .insert(record)
        .select()
        .single();
      if (error) throw error;
      return data as DirectThreadRecord;
    }
    this.localDb.direct_threads.unshift(record);
    this.saveLocal();
    return record;
  }

  async updateDirectThreadStatus(
    threadId: string,
    status: DirectThreadStatus
  ): Promise<DirectThreadRecord | null> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('direct_threads')
        .update({ status, updated_at: now })
        .eq('id', threadId)
        .select()
        .maybeSingle();
      if (error) throw error;
      return (data as DirectThreadRecord) ?? null;
    }
    const idx = this.localDb.direct_threads.findIndex((t) => t.id === threadId);
    if (idx === -1) return null;
    this.localDb.direct_threads[idx].status = status;
    this.localDb.direct_threads[idx].updated_at = now;
    this.saveLocal();
    return this.localDb.direct_threads[idx];
  }

  async getDirectMessages(threadId: string): Promise<DirectMessageRecord[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('direct_messages')
        .select('*')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as DirectMessageRecord[];
    }
    return this.localDb.direct_messages
      .filter((m) => m.thread_id === threadId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }

  async createDirectMessage(
    threadId: string,
    senderId: string,
    content: string
  ): Promise<DirectMessageRecord> {
    const now = new Date().toISOString();
    const record: DirectMessageRecord = {
      id: crypto.randomUUID(),
      thread_id: threadId,
      sender_id: senderId,
      content,
      created_at: now,
    };
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('direct_messages')
        .insert(record)
        .select()
        .single();
      if (error) throw error;
      await this.supabase
        .from('direct_threads')
        .update({ updated_at: now })
        .eq('id', threadId);
      return data as DirectMessageRecord;
    }
    this.localDb.direct_messages.push(record);
    const tIdx = this.localDb.direct_threads.findIndex((t) => t.id === threadId);
    if (tIdx !== -1) {
      this.localDb.direct_threads[tIdx].updated_at = now;
    }
    this.saveLocal();
    return record;
  }

  // --- Events ---
  async getEvents(): Promise<EventItem[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('events')
        .select('*')
        .order('scraped_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as EventItem[];
    }
    return [...this.localDb.events];
  }

  async upsertEvents(events: EventItem[]): Promise<void> {
    if (!events.length) return;
    if (this.supabase) {
      const { error } = await this.supabase.from('events').upsert(events, { onConflict: 'id' });
      if (error) throw error;
      return;
    }
    const map = new Map(this.localDb.events.map((e) => [e.id, e]));
    for (const ev of events) {
      map.set(ev.id, ev);
    }
    this.localDb.events = Array.from(map.values());
    this.saveLocal();
  }

  async replaceEvents(events: EventItem[]): Promise<void> {
    if (!events.length) return;
    if (this.supabase) {
      const { error: delError } = await this.supabase.from('events').delete().neq('id', '');
      if (delError) throw delError;
      const { error: insError } = await this.supabase.from('events').upsert(events, { onConflict: 'id' });
      if (insError) throw insError;
      return;
    }
    this.localDb.events = [...events];
    this.saveLocal();
  }
}

export const db = new DatabaseService();
