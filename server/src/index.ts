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
    if (!description || typeof description !== 'string' || description.trim().length < 10) {
      return res.status(400).json({
        error: 'Please enter a description (at least 10 characters) covering subjects you are good at, subjects you need help with, and your character.',
      });
    }
    if (!String(whatsapp).trim() && !String(instagram).trim()) {
      return res.status(400).json({
        error: 'Please provide at least a WhatsApp number or an Instagram tag so accepted buddies can contact you.',
      });
    }

    const palette = ['#8B5CF6', '#EC4899', '#F97316', '#6366F1', '#10B981'];
    const profile = await db.createProfile({
      name: name.trim(),
      college,
      major,
      description: description.trim(),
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
    res.json({ request: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update friend request' });
  }
});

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
    // Initial background scrape on startup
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
