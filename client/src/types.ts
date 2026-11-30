export type College =
  | 'ITB'
  | 'PENS'
  | 'UNAIR'
  | 'Universitas Jember'
  | 'ITS';

export type FriendStatus = 'none' | 'pending_sent' | 'pending_received' | 'accepted';

export interface BuddyProfile {
  id: string;
  name: string;
  college: College;
  major: string;
  description: string;
  avatar_color: string;
  personality_traits?: string[];
  created_at: string;
  is_gmail_verified?: boolean;
  friend_status: FriendStatus;
  friend_request_id?: string;
  email?: string;
  whatsapp?: string;
  instagram?: string;
}

export interface SupabaseAuthUser {
  id: string;
  email: string;
  name?: string;
}

export interface FriendRequestItem {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  direction: 'incoming' | 'outgoing';
  other_profile: BuddyProfile | null;
}

export type EventCategory = 'Hackathon' | 'Bootcamp' | 'Scholarship' | 'Competition';
export type EventScope = 'National' | 'International' | 'Regional';
export type EventMode = 'Online' | 'Offline';

export interface EventNewsItem {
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
  thumbnail_url?: string | null;
}
