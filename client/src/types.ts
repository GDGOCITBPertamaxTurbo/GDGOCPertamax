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
  created_at: string;
  friend_status: FriendStatus;
  friend_request_id?: string;
  whatsapp?: string;
  instagram?: string;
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
}

export interface AllChatMessage {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
  sender_name: string;
  sender_college: College;
  sender_avatar_color: string;
}

export type DirectThreadStatus = 'none' | 'pending' | 'accepted' | 'declined';

export interface DirectMessage {
  id: string;
  thread_id: string;
  sender_id: string;
  content: string;
  created_at: string;
}

export interface DirectThreadSummary {
  id: string;
  partner_id: string;
  partner_profile: BuddyProfile;
  is_friend: boolean;
  status: Exclude<DirectThreadStatus, 'none'>;
  direction: 'incoming' | 'outgoing';
  requires_acceptance: boolean;
  last_message: DirectMessage | null;
  created_at: string;
  updated_at: string;
}
