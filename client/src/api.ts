import {
  BuddyProfile,
  College,
  EventNewsItem,
  FriendRequestItem,
  SupabaseAuthUser,
} from './types';

const API_BASE = '/api';

export async function fetchAuthConfig(): Promise<{ supabaseConfigured: boolean }> {
  const res = await fetch(`${API_BASE}/auth/config`);
  if (!res.ok) return { supabaseConfigured: false };
  return res.json();
}

export async function syncSupabaseSession(accessToken: string): Promise<{
  authUser: SupabaseAuthUser;
  profile: BuddyProfile | null;
}> {
  const res = await fetch(`${API_BASE}/auth/supabase-sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ access_token: accessToken }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to sync Supabase session');
  return data;
}

export async function fetchCampuses(): Promise<{
  colleges: College[];
  majorsByCollege: Record<College, string[]>;
}> {
  const res = await fetch(`${API_BASE}/campuses`);
  if (!res.ok) throw new Error('Failed to load campuses');
  return res.json();
}

export async function fetchProfiles(params: {
  viewerId?: string;
  college?: string;
  major?: string;
  q?: string;
}): Promise<BuddyProfile[]> {
  const search = new URLSearchParams();
  if (params.college) search.set('college', params.college);
  if (params.major) search.set('major', params.major);
  if (params.q) search.set('q', params.q);

  const res = await fetch(`${API_BASE}/profiles?${search.toString()}`, {
    headers: params.viewerId ? { 'x-user-id': params.viewerId } : {},
  });
  if (!res.ok) throw new Error('Failed to load profiles');
  const data = await res.json();
  return data.profiles;
}

export async function loginWithPassword(email: string, password: string): Promise<BuddyProfile> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Invalid Gmail or password.');
  return data.profile;
}

export async function createProfile(
  payload: {
    name: string;
    college: College;
    major: string;
    description?: string;
    whatsapp: string;
    instagram: string;
    email?: string;
    password?: string;
    auth_user_id?: string;
    personality_traits?: string[];
  },
  accessToken?: string | null
): Promise<BuddyProfile> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  const res = await fetch(`${API_BASE}/profiles`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create profile');
  return data.profile;
}

export async function updateProfile(
  profileId: string,
  updates: {
    name?: string;
    college?: College;
    major?: string;
    description?: string;
    whatsapp?: string;
    instagram?: string;
    email?: string;
    personality_traits?: string[];
  }
): Promise<BuddyProfile> {
  const res = await fetch(`${API_BASE}/profiles/${profileId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-user-id': profileId },
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to update profile');
  return data.profile;
}

export async function deleteProfile(profileId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/profiles/${profileId}`, {
    method: 'DELETE',
    headers: { 'x-user-id': profileId },
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || 'Failed to delete account');
  }
}

export async function fetchFriendRequests(viewerId: string): Promise<FriendRequestItem[]> {
  const res = await fetch(`${API_BASE}/friend-requests`, {
    headers: { 'x-user-id': viewerId },
  });
  if (!res.ok) throw new Error('Failed to load friend requests');
  const data = await res.json();
  return data.requests;
}

export async function sendFriendRequest(senderId: string, receiverId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/friend-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-user-id': senderId },
    body: JSON.stringify({ receiver_id: receiverId }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || 'Failed to send friend request');
  }
}

export async function respondFriendRequest(
  viewerId: string,
  requestId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const res = await fetch(`${API_BASE}/friend-requests/${requestId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-user-id': viewerId },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || 'Failed to update friend request');
  }
}

export async function fetchEvents(category?: string, scope?: string): Promise<EventNewsItem[]> {
  const search = new URLSearchParams();
  if (category && category !== 'All') search.set('category', category);
  if (scope && scope !== 'All') search.set('scope', scope);
  const res = await fetch(`${API_BASE}/events?${search.toString()}`);
  if (!res.ok) throw new Error('Failed to load events');
  const data = await res.json();
  return data.events;
}

export async function triggerScrape(): Promise<{
  totalEvents: number;
  liveScrapedCount: number;
  sourcesChecked: string[];
  events: EventNewsItem[];
}> {
  const res = await fetch(`${API_BASE}/events/scrape`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to scrape events');
  return res.json();
}
