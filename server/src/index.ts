import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import {
  ALLOWED_COLLEGES,
  MAJORS_BY_COLLEGE,
  isValidCollege,
  isValidMajorForCollege,
} from './data/campuses.js';
import { db } from './services/db.js';
import { runEventScraper } from './services/scraper.js';
import { FriendStatus, Profile, PublicProfile } from './types.js';

export const app = express();
app.use(cors());
app.use(express.json());

const DEFAULT_EMPTY_DESCRIPTION = 'this user doesnt have any description yet';

function toPublicProfile(
  profile: Profile,
  viewerId: string | undefined,
  requests: Awaited<ReturnType<typeof db.getFriendRequestsForUser>>
): PublicProfile {
  const isSelf = viewerId === profile.id;
  let friendStatus: FriendStatus = 'none';
  let friendRequestId: string | undefined;

  if (viewerId && !isSelf) {
    const rel = requests.find(
      (r) =>
        (r.sender_id === viewerId && r.receiver_id === profile.id) ||
        (r.sender_id === profile.id && r.receiver_id === viewerId)
    );
    if (rel) {
      friendRequestId = rel.id;
      if (rel.status === 'accepted') {
        friendStatus = 'accepted';
      } else if (rel.status === 'pending') {
        friendStatus = rel.sender_id === viewerId ? 'pending_sent' : 'pending_received';
      }
    }
  }

  const canViewContact = isSelf || friendStatus === 'accepted';

  const result: PublicProfile = {
    id: profile.id,
    name: profile.name,
    college: profile.college,
    major: profile.major,
    description: profile.description,
    avatar_color: profile.avatar_color,
    created_at: profile.created_at,
    friend_status: friendStatus,
    friend_request_id: friendRequestId,
  };

  if (canViewContact) {
    result.whatsapp = profile.whatsapp;
    result.instagram = profile.instagram;
  }

  return result;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, supabase: db.isUsingSupabase() });
});

app.get('/api/campuses', (_req, res) => {
  res.json({
    colleges: ALLOWED_COLLEGES,
    majorsByCollege: MAJORS_BY_COLLEGE,
  });
});

app.get('/api/profiles', async (req, res) => {
  try {
    const viewerId = req.header('x-user-id')?.trim();
    const collegeFilter = typeof req.query.college === 'string' ? req.query.college.trim() : '';
    const majorFilter = typeof req.query.major === 'string' ? req.query.major.trim() : '';
    const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const [profiles, requests] = await Promise.all([
      db.getProfiles(),
      viewerId ? db.getFriendRequestsForUser(viewerId) : Promise.resolve([]),
    ]);

    const filtered = profiles.filter((p) => {
      if (collegeFilter && p.college !== collegeFilter) return false;
      if (majorFilter && p.major !== majorFilter) return false;
      if (query) {
        const haystack = `${p.name} ${p.college} ${p.major} ${p.description}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    res.json({
      profiles: filtered.map((p) => toPublicProfile(p, viewerId, requests)),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load profiles' });
  }
});

app.post('/api/profiles', async (req, res) => {
  try {
    const { name, college, major, description, whatsapp = '', instagram = '', avatar_color } = req.body ?? {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }
    if (!college || typeof college !== 'string' || !isValidCollege(college)) {
      return res.status(400).json({
        error: `College must be one of: ${ALLOWED_COLLEGES.join(', ')}`,
      });
    }
    if (!major || typeof major !== 'string' || !isValidMajorForCollege(college, major)) {
      return res.status(400).json({
        error: `Major "${major}" is not valid for ${college}`,
      });
    }
    if (!String(whatsapp).trim() && !String(instagram).trim()) {
      return res.status(400).json({
        error: 'Please provide at least a WhatsApp number or an Instagram tag so accepted buddies can contact you.',
      });
    }

    const trimmedDescription = typeof description === 'string' ? description.trim() : '';
    const finalDescription =
      trimmedDescription.length > 0 ? trimmedDescription : DEFAULT_EMPTY_DESCRIPTION;

    const palette = ['#0F766E', '#1D4ED8', '#B45309', '#9F1239', '#374151'];
    const profile = await db.createProfile({
      name: name.trim(),
      college,
      major,
      description: finalDescription,
      whatsapp: String(whatsapp).trim(),
      instagram: String(instagram).trim(),
      avatar_color: avatar_color || palette[Math.floor(Math.random() * palette.length)],
    });

    res.status(201).json({ profile });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create profile' });
  }
});

app.delete('/api/profiles/:id', async (req, res) => {
  try {
    const viewerId = req.header('x-user-id')?.trim();
    const targetId = req.params.id;
    if (!viewerId) {
      return res.status(400).json({ error: 'x-user-id header is required' });
    }
    if (viewerId !== targetId) {
      return res.status(403).json({ error: 'You can only delete your own account' });
    }

    const deleted = await db.deleteProfile(targetId);
    if (!deleted) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    res.json({ deleted: true, id: targetId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete profile' });
  }
});

app.get('/api/friend-requests', async (req, res) => {
  try {
    const viewerId = req.header('x-user-id')?.trim();
    if (!viewerId) {
      return res.status(400).json({ error: 'x-user-id header is required' });
    }

    const [requests, profiles] = await Promise.all([
      db.getFriendRequestsForUser(viewerId),
      db.getProfiles(),
    ]);
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const enriched = requests.map((r) => {
      const otherId = r.sender_id === viewerId ? r.receiver_id : r.sender_id;
      const other = profileMap.get(otherId);
      return {
        ...r,
        direction: r.sender_id === viewerId ? 'outgoing' : 'incoming',
        other_profile: other ? toPublicProfile(other, viewerId, requests) : null,
      };
    });

    res.json({ requests: enriched });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load friend requests' });
  }
});

app.post('/api/friend-requests', async (req, res) => {
  try {
    const senderId = req.header('x-user-id')?.trim();
    const { receiver_id } = req.body ?? {};
    if (!senderId) return res.status(400).json({ error: 'x-user-id header is required' });
    if (!receiver_id || receiver_id === senderId) {
      return res.status(400).json({ error: 'Valid receiver_id is required' });
    }

    const request = await db.createFriendRequest(senderId, receiver_id);
    res.status(201).json({ request });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to send friend request' });
  }
});

app.patch('/api/friend-requests/:id', async (req, res) => {
  try {
    const { status } = req.body ?? {};
    if (status !== 'accepted' && status !== 'declined') {
      return res.status(400).json({ error: 'status must be "accepted" or "declined"' });
    }
    const updated = await db.updateFriendRequestStatus(req.params.id, status);
    if (!updated) return res.status(404).json({ error: 'Friend request not found' });

    // Becoming friends automatically unlocks any pending DM thread between them
    if (status === 'accepted') {
      const thread = await db.getDirectThreadBetween(updated.sender_id, updated.receiver_id);
      if (thread && thread.status === 'pending') {
        await db.updateDirectThreadStatus(thread.id, 'accepted');
      }
    }

    res.json({ request: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update friend request' });
  }
});

// --- Global All Chat ---
app.get('/api/chat/all', async (_req, res) => {
  try {
    const [messages, profiles] = await Promise.all([db.getAllMessages(), db.getProfiles()]);
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const enriched = messages
      .filter((m) => profileMap.has(m.sender_id))
      .map((m) => {
        const sender = profileMap.get(m.sender_id)!;
        return {
          ...m,
          sender_name: sender.name,
          sender_college: sender.college,
          sender_avatar_color: sender.avatar_color,
        };
      });

    res.json({ messages: enriched });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load all-chat messages' });
  }
});

app.post('/api/chat/all', async (req, res) => {
  try {
    const senderId = req.header('x-user-id')?.trim();
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!senderId) return res.status(400).json({ error: 'x-user-id header is required' });
    if (!content) return res.status(400).json({ error: 'Message content cannot be empty' });

    const sender = await db.getProfileById(senderId);
    if (!sender) return res.status(404).json({ error: 'Sender profile not found' });

    const created = await db.createAllMessage(senderId, content);
    res.status(201).json({
      message: {
        ...created,
        sender_name: sender.name,
        sender_college: sender.college,
        sender_avatar_color: sender.avatar_color,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// --- Personal DM Chat ---
app.get('/api/chat/direct', async (req, res) => {
  try {
    const viewerId = req.header('x-user-id')?.trim();
    if (!viewerId) return res.status(400).json({ error: 'x-user-id header is required' });

    const [threads, profiles, friendRequests] = await Promise.all([
      db.getDirectThreadsForUser(viewerId),
      db.getProfiles(),
      db.getFriendRequestsForUser(viewerId),
    ]);

    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const summaries = await Promise.all(
      threads.map(async (t) => {
        const partnerId = t.sender_id === viewerId ? t.receiver_id : t.sender_id;
        const partner = profileMap.get(partnerId);
        if (!partner) return null;

        const isFriend = friendRequests.some(
          (r) =>
            r.status === 'accepted' &&
            ((r.sender_id === viewerId && r.receiver_id === partnerId) ||
              (r.sender_id === partnerId && r.receiver_id === viewerId))
        );

        const messages = await db.getDirectMessages(t.id);
        const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
        const effectiveStatus = isFriend ? 'accepted' : t.status;
        const direction = t.receiver_id === viewerId ? 'incoming' : 'outgoing';

        return {
          id: t.id,
          partner_id: partnerId,
          partner_profile: toPublicProfile(partner, viewerId, friendRequests),
          is_friend: isFriend,
          status: effectiveStatus,
          direction,
          requires_acceptance: !isFriend && t.status === 'pending' && t.receiver_id === viewerId,
          last_message: lastMessage,
          created_at: t.created_at,
          updated_at: t.updated_at,
        };
      })
    );

    res.json({ threads: summaries.filter(Boolean) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load direct chat threads' });
  }
});

app.get('/api/chat/direct/:partnerId/messages', async (req, res) => {
  try {
    const viewerId = req.header('x-user-id')?.trim();
    const { partnerId } = req.params;
    if (!viewerId) return res.status(400).json({ error: 'x-user-id header is required' });

    const [partner, isFriend, thread] = await Promise.all([
      db.getProfileById(partnerId),
      db.areFriends(viewerId, partnerId),
      db.getDirectThreadBetween(viewerId, partnerId),
    ]);

    if (!partner) return res.status(404).json({ error: 'Partner profile not found' });

    if (!thread) {
      return res.json({
        thread: {
          id: null,
          partner_id: partnerId,
          is_friend: isFriend,
          status: isFriend ? 'accepted' : 'none',
          direction: 'outgoing',
          requires_acceptance: false,
        },
        messages: [],
      });
    }

    const messages = await db.getDirectMessages(thread.id);
    const effectiveStatus = isFriend ? 'accepted' : thread.status;

    res.json({
      thread: {
        id: thread.id,
        partner_id: partnerId,
        is_friend: isFriend,
        status: effectiveStatus,
        direction: thread.receiver_id === viewerId ? 'incoming' : 'outgoing',
        requires_acceptance: !isFriend && thread.status === 'pending' && thread.receiver_id === viewerId,
      },
      messages,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load direct messages' });
  }
});

app.post('/api/chat/direct/:partnerId/messages', async (req, res) => {
  try {
    const senderId = req.header('x-user-id')?.trim();
    const { partnerId } = req.params;
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

    if (!senderId) return res.status(400).json({ error: 'x-user-id header is required' });
    if (!partnerId || partnerId === senderId) {
      return res.status(400).json({ error: 'Valid partnerId is required' });
    }
    if (!content) return res.status(400).json({ error: 'Message content cannot be empty' });

    const [sender, partner, isFriend] = await Promise.all([
      db.getProfileById(senderId),
      db.getProfileById(partnerId),
      db.areFriends(senderId, partnerId),
    ]);
    if (!sender || !partner) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    let thread = await db.getDirectThreadBetween(senderId, partnerId);

    if (!thread) {
      // Friends start immediately as accepted; non-friends start as pending message request
      thread = await db.createDirectThread(senderId, partnerId, isFriend ? 'accepted' : 'pending');
    } else if (isFriend && thread.status !== 'accepted') {
      thread = (await db.updateDirectThreadStatus(thread.id, 'accepted')) ?? thread;
    }

    if (!isFriend) {
      if (thread.status === 'declined') {
        return res.status(403).json({
          error: 'Permintaan pesan ditolak oleh penerima.',
        });
      }
      if (thread.status === 'pending' && thread.receiver_id === senderId) {
        return res.status(403).json({
          error: 'Terima (Acc) permintaan pesan terlebih dahulu sebelum membalas.',
        });
      }
    }

    const message = await db.createDirectMessage(thread.id, senderId, content);
    res.status(201).json({
      thread: {
        ...thread,
        is_friend: isFriend,
        status: isFriend ? 'accepted' : thread.status,
      },
      message,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to send direct message' });
  }
});

app.patch('/api/chat/direct/:threadId', async (req, res) => {
  try {
    const viewerId = req.header('x-user-id')?.trim();
    const { status } = req.body ?? {};
    if (!viewerId) return res.status(400).json({ error: 'x-user-id header is required' });
    if (status !== 'accepted' && status !== 'declined') {
      return res.status(400).json({ error: 'status must be "accepted" or "declined"' });
    }

    const existing = await db.getDirectThreadById(req.params.threadId);
    if (!existing) return res.status(404).json({ error: 'Chat thread not found' });
    if (existing.receiver_id !== viewerId) {
      return res.status(403).json({ error: 'Only the recipient can accept or decline this message request' });
    }

    const updated = await db.updateDirectThreadStatus(existing.id, status);
    res.json({ thread: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update direct chat thread' });
  }
});

// --- Events ---
app.get('/api/events', async (req, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : '';
    let events = await db.getEvents();
    if (events.length === 0) {
      const scraped = await runEventScraper();
      await db.replaceEvents(scraped.events);
      events = scraped.events;
    }

    const filtered = events.filter((e) => {
      if (category && category !== 'All' && e.category.toLowerCase() !== category.toLowerCase()) {
        return false;
      }
      if (scope && scope !== 'All' && e.scope.toLowerCase() !== scope.toLowerCase()) {
        return false;
      }
      return true;
    });

    res.json({ events: filtered });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load events' });
  }
});

app.post('/api/events/scrape', async (_req, res) => {
  try {
    const result = await runEventScraper();
    await db.replaceEvents(result.events);
    res.json({
      message: 'Scrape completed',
      totalEvents: result.events.length,
      liveScrapedCount: result.liveScrapedCount,
      sourcesChecked: result.sourcesChecked,
      events: result.events,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to scrape events' });
  }
});

// Start server only when executed directly (not when imported in tests)
const isDirectRun = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isDirectRun) {
  const port = Number(process.env.PORT || 4000);
  app.listen(port, async () => {
    console.log(`[Server] Running on http://localhost:${port}`);
    try {
      const result = await runEventScraper();
      await db.replaceEvents(result.events);
      console.log(`[Scraper] Initialized ${result.events.length} verified events`);
    } catch (err) {
      console.error('[Scraper] Initial scrape error:', err);
    }
  });

  // Schedule automated scraping every 6 hours
  cron.schedule('0 */6 * * *', async () => {
    console.log('[Scraper] Running scheduled 6-hour scrape...');
    const result = await runEventScraper();
    await db.replaceEvents(result.events);
  });
}
