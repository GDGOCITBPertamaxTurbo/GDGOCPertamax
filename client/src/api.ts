import {
  AllChatMessage,
  BuddyProfile,
  College,
  DirectMessage,
  DirectThreadStatus,
  DirectThreadSummary,
  EventNewsItem,
  FriendRequestItem,
} from './types';

const API_BASE = '/api';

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

export async function createProfile(payload: {
  name: string;
  college: College;
  major: string;
  description?: string;
  whatsapp: string;
  instagram: string;
}): Promise<BuddyProfile> {
  const res = await fetch(`${API_BASE}/profiles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create profile');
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

// --- All Chat ---
export async function fetchAllMessages(): Promise<AllChatMessage[]> {
  const res = await fetch(`${API_BASE}/chat/all`);
  if (!res.ok) throw new Error('Failed to load all-chat messages');
  const data = await res.json();
  return data.messages;
}

export async function sendAllMessage(senderId: string, content: string): Promise<AllChatMessage> {
  const res = await fetch(`${API_BASE}/chat/all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-user-id': senderId },
    body: JSON.stringify({ content }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to send message');
  return data.message;
}

// --- Personal DM Chat ---
export async function fetchDirectThreads(viewerId: string): Promise<DirectThreadSummary[]> {
  const res = await fetch(`${API_BASE}/chat/direct`, {
    headers: { 'x-user-id': viewerId },
  });
  if (!res.ok) throw new Error('Failed to load direct threads');
  const data = await res.json();
  return data.threads;
}

export async function fetchDirectMessages(
  viewerId: string,
  partnerId: string
): Promise<{
  thread: {
    id: string | null;
    partner_id: string;
    is_friend: boolean;
    status: DirectThreadStatus;
    direction: 'incoming' | 'outgoing';
    requires_acceptance: boolean;
  };
  messages: DirectMessage[];
}> {
  const res = await fetch(`${API_BASE}/chat/direct/${partnerId}/messages`, {
    headers: { 'x-user-id': viewerId },
  });
  if (!res.ok) throw new Error('Failed to load direct messages');
  return res.json();
}

export async function sendDirectMessage(
  senderId: string,
  partnerId: string,
  content: string
): Promise<{ message: DirectMessage }> {
  const res = await fetch(`${API_BASE}/chat/direct/${partnerId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-user-id': senderId },
    body: JSON.stringify({ content }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to send direct message');
  return data;
}

export async function respondDirectThread(
  viewerId: string,
  threadId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const res = await fetch(`${API_BASE}/chat/direct/${threadId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-user-id': viewerId },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || 'Failed to update message request');
  }
}

// --- Events ---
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
