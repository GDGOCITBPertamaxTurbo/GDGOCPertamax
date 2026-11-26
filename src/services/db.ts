import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { EventItem, FriendRequestRecord, Profile } from '../types.js';

interface LocalDatabase {
  profiles: Profile[];
  friend_requests: FriendRequestRecord[];
  events: EventItem[];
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
      'Good at: Algorithms, Data Structures, C++, and Backend APIs. Need teaching: UI/UX Prototyping & Figma. Character: Calm, structured, loves late-night coffee study sessions and whiteboard problem solving.',
    whatsapp: '+62 812-3456-7801',
    instagram: '@rakapratama.itb',
    avatar_color: '#8B5CF6',
    created_at: '2026-11-20T09:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    name: 'Nadia Kusuma',
    college: 'ITS',
    major: 'Sistem Informasi',
    description:
      'Good at: Database Design, SQL, Business Process Modeling, and React. Need teaching: Machine Learning & Linear Algebra. Character: Energetic, organized, always brings snacks and keeps the group on schedule.',
    whatsapp: '+62 813-9876-5402',
    instagram: '@nadiakusuma_',
    avatar_color: '#EC4899',
    created_at: '2026-11-21T10:30:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    name: 'Dimas Wijaya',
    college: 'PENS',
    major: 'Sains Data Terapan',
    description:
      'Good at: Python, Pandas, IoT sensors, and Microcontrollers. Need teaching: English Academic Writing & Public Speaking. Character: Curious, hands-on builder, prefers practical mini-projects over just reading slides.',
    whatsapp: '+62 857-1122-3303',
    instagram: '@dimas.pens',
    avatar_color: '#F97316',
    created_at: '2026-11-22T14:15:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    name: 'Alya Putri',
    college: 'UNAIR',
    major: 'Kedokteran',
    description:
      'Good at: Anatomy, Biochemistry, and Flashcard/Anki memorization systems. Need teaching: Biostatistics & Python for research data. Character: Patient, empathetic, very consistent with Pomodoro 50/10 study blocks.',
    whatsapp: '+62 811-2233-4404',
    instagram: '@alyaputri.md',
    avatar_color: '#6366F1',
    created_at: '2026-11-23T08:45:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    name: 'Bagus Santoso',
    college: 'Universitas Jember',
    major: 'Teknologi Informasi',
    description:
      'Good at: Web Frontend (HTML/CSS/Tailwind), Git, and Video Editing. Need teaching: Calculus II & Computer Networks. Character: Friendly, humorous, easygoing, loves collaborative Discord study rooms.',
    whatsapp: '+62 822-5566-7705',
    instagram: '@bagus.unej',
    avatar_color: '#10B981',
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

export class DatabaseService {
  private supabase: SupabaseClient | null = null;
  private localDb: LocalDatabase = {
    profiles: [...SEED_PROFILES],
    friend_requests: [...SEED_REQUESTS],
    events: [],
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
          profiles: parsed.profiles?.length ? parsed.profiles : [...SEED_PROFILES],
          friend_requests: parsed.friend_requests ?? [...SEED_REQUESTS],
          events: parsed.events ?? [],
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
      // Clear stale/broken events and insert only freshly verified ones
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
