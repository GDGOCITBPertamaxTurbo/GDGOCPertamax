import { College } from './data/campuses.js';

export interface Profile {
  id: string;
  name: string;
  college: College;
  major: string;
  description: string;
  whatsapp: string;
  instagram: string;
  avatar_color: string;
  created_at: string;
}

export type FriendStatus = 'none' | 'pending_sent' | 'pending_received' | 'accepted';

export interface PublicProfile {
  id: string;
  name: string;
  college: College;
  major: string;
  description: string;
  avatar_color: string;
  created_at: string;
  friend_status: FriendStatus;
  friend_request_id?: string;
  // Contact fields are ONLY populated when friend_status === 'accepted' or when viewing own profile
  whatsapp?: string;
  instagram?: string;
}

export interface FriendRequestRecord {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
}

export type EventCategory = 'Hackathon' | 'Bootcamp' | 'Scholarship';
export type EventScope = 'National' | 'International' | 'Regional';
export type EventMode = 'Online' | 'Offline';

export interface EventItem {
  id: string;
  title: string;
  category: EventCategory;
  registration_date: string;
  is_free: boolean;
  price: string;
  scope: EventScope;
  mode: EventMode;
  location_detail: string;
  source_url: string;
  source_name: string;
  scraped_at: string;
}
