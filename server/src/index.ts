import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
import { runEventScraper, fetchOgImage } from './services/scraper.js';
import { FriendStatus, Profile, PublicProfile } from './types.js';

export const app = express();
export default app;
app.use(cors());
app.use(express.json());

const DEFAULT_EMPTY_DESCRIPTION = 'this user doesnt have any description yet';
const GMAIL_REGEX = /^[^\s@]+@(gmail\.com|googlemail\.com)$/i;

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function normalizeWhatsApp(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return { ok: true, value: '' };
  if (/[a-zA-Z]/.test(str)) {
    return { ok: false, error: 'Nomor WhatsApp hanya boleh diisi dengan angka.' };
  }
  const digits = str.replace(/\D/g, '');
  if (!digits) {
    return { ok: false, error: 'Nomor WhatsApp hanya boleh diisi dengan angka.' };
  }

  let local = digits;
  if (digits.startsWith('0')) {
    local = digits.slice(1);
  } else if (digits.startsWith('62')) {
    local = digits.slice(2);
  }

  if (local.length < 7 || local.length > 14) {
    return { ok: false, error: 'Nomor WhatsApp harus terdiri dari 8 hingga 15 digit angka.' };
  }

  const p1 = local.slice(0, 3);
  const p2 = local.slice(3, 7);
  const p3 = local.slice(7);
  const formatted = p3 ? `+62-${p1}-${p2}-${p3}` : p2 ? `+62-${p1}-${p2}` : `+62-${p1}`;
  return { ok: true, value: formatted };
}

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
    personality_traits: Array.isArray(profile.personality_traits) ? profile.personality_traits : [],
    created_at: profile.created_at,
    is_gmail_verified: Boolean(profile.email),
    friend_status: friendStatus,
    friend_request_id: friendRequestId,
  };

  if (isSelf && profile.email) {
    result.email = profile.email;
  }

  if (canViewContact) {
    result.whatsapp = profile.whatsapp;
    result.instagram = profile.instagram;
  }

  return result;
}

function extractBearerToken(req: express.Request): string | null {
  const auth = req.header('authorization');
  if (!auth || !auth.toLowerCase().startsWith('bearer ')) return null;
  return auth.slice(7).trim() || null;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, supabase: db.isUsingSupabase() });
});

app.get('/api/auth/config', (_req, res) => {
  res.json({
    supabaseConfigured: db.isUsingSupabase(),
  });
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !GMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Enter a valid Gmail address (@gmail.com).' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Password is required.' });
    }

    const profile = await db.getProfileByEmail(email);
    if (!profile || !profile.password_hash || !verifyPassword(password, profile.password_hash)) {
      return res.status(401).json({ error: 'Invalid Gmail or password.' });
    }

    const requests = await db.getFriendRequestsForUser(profile.id);
    res.json({ profile: toPublicProfile(profile, profile.id, requests) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to sign in with Gmail' });
  }
});

app.post('/api/auth/supabase-sync', async (req, res) => {
  try {
    const token = extractBearerToken(req) || (typeof req.body?.access_token === 'string' ? req.body.access_token.trim() : '');
    if (!token) {
      return res.status(400).json({ error: 'Supabase access token is required' });
    }

    const authUser = await db.verifySupabaseUser(token);
    if (!authUser) {
      return res.status(401).json({ error: 'Invalid or expired Supabase session' });
    }

    let profile = await db.getProfileByAuthUserId(authUser.id);
    if (!profile) {
      const byEmail = await db.getProfileByEmail(authUser.email);
      if (byEmail) {
        profile = (await db.updateProfile(byEmail.id, { auth_user_id: authUser.id })) ?? byEmail;
      }
    }

    const requests = profile ? await db.getFriendRequestsForUser(profile.id) : [];

    res.json({
      authUser,
      profile: profile ? toPublicProfile(profile, profile.id, requests) : null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to sync Supabase Auth session' });
  }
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

async function handleCreateProfile(req: express.Request, res: express.Response, requirePassword: boolean) {
  try {
    const {
      name,
      college,
      major,
      description,
      whatsapp = '',
      instagram = '',
      avatar_color,
      email,
      password,
      auth_user_id,
      personality_traits,
    } = req.body ?? {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Full name is required' });
    }
    if (!college || typeof college !== 'string' || !isValidCollege(college)) {
      return res.status(400).json({
        error: `University must be one of: ${ALLOWED_COLLEGES.join(', ')}`,
      });
    }
    if (!major || typeof major !== 'string' || !isValidMajorForCollege(college, major)) {
      return res.status(400).json({
        error: `Major "${major}" is not available for ${college}`,
      });
    }

    const waResult = normalizeWhatsApp(whatsapp);
    if (!waResult.ok) {
      return res.status(400).json({ error: waResult.error });
    }
    const normalizedWa = waResult.value;
    const trimmedIg = String(instagram).trim();

    if (!normalizedWa && !trimmedIg) {
      return res.status(400).json({
        error: 'Provide at least a WhatsApp number or Instagram handle so accepted friends can contact you.',
      });
    }

    let passwordHash: string | null = null;
    if (requirePassword || (typeof password === 'string' && password.length > 0)) {
      if (typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({
          error: 'Password must be at least 6 characters.',
        });
      }
      passwordHash = hashPassword(password);
    }

    let verifiedAuthUserId: string | null = null;
    let verifiedEmail: string | null = null;

    const token = extractBearerToken(req);
    if (token) {
      const authUser = await db.verifySupabaseUser(token);
      if (!authUser) {
        return res.status(401).json({ error: 'Invalid Supabase token' });
      }
      verifiedAuthUserId = authUser.id;
      verifiedEmail = authUser.email;

      const existing = await db.getProfileByAuthUserId(authUser.id);
      if (existing) {
        const reqs = await db.getFriendRequestsForUser(existing.id);
        return res.status(200).json({ profile: toPublicProfile(existing, existing.id, reqs) });
      }
      const existingByEmail = await db.getProfileByEmail(authUser.email);
      if (existingByEmail) {
        const linked = (await db.updateProfile(existingByEmail.id, { auth_user_id: authUser.id })) ?? existingByEmail;
        const reqs = await db.getFriendRequestsForUser(linked.id);
        return res.status(200).json({ profile: toPublicProfile(linked, linked.id, reqs) });
      }
    } else {
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      if (!normalizedEmail) {
        return res.status(400).json({
          error: 'Gmail address is required to create a new student account.',
        });
      }
      if (!GMAIL_REGEX.test(normalizedEmail)) {
        return res.status(400).json({
          error: 'Use a valid Gmail address (@gmail.com).',
        });
      }
      const existingByEmail = await db.getProfileByEmail(normalizedEmail);
      if (existingByEmail) {
        return res.status(409).json({
          error: 'This Gmail address is already registered. One Gmail per student account.',
        });
      }
      verifiedEmail = normalizedEmail;
      if (typeof auth_user_id === 'string' && /^[0-9a-f-]{36}$/i.test(auth_user_id.trim())) {
        verifiedAuthUserId = auth_user_id.trim();
      }
    }

    const trimmedDescription = typeof description === 'string' ? description.trim() : '';
    const finalDescription =
      trimmedDescription.length > 0 ? trimmedDescription : DEFAULT_EMPTY_DESCRIPTION;

    const cleanTraits = Array.isArray(personality_traits)
      ? personality_traits.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim())
      : [];

    const palette = ['#0F766E', '#1D4ED8', '#B45309', '#9F1239', '#374151'];
    const profile = await db.createProfile({
      auth_user_id: verifiedAuthUserId,
      email: verifiedEmail,
      password_hash: passwordHash,
      name: name.trim(),
      college,
      major,
      description: finalDescription,
      whatsapp: normalizedWa,
      instagram: trimmedIg,
      avatar_color: avatar_color || palette[Math.floor(Math.random() * palette.length)],
      personality_traits: cleanTraits,
    });

    const requests = await db.getFriendRequestsForUser(profile.id);
    res.status(201).json({ profile: toPublicProfile(profile, profile.id, requests) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create profile' });
  }
}

app.post('/api/profiles', (req, res) => handleCreateProfile(req, res, false));
app.post('/api/auth/register', (req, res) => handleCreateProfile(req, res, true));

app.patch('/api/profiles/:id', async (req, res) => {
  try {
    const viewerId = req.header('x-user-id')?.trim();
    const targetId = req.params.id;
    if (!viewerId) {
      return res.status(400).json({ error: 'x-user-id header is required' });
    }
    if (viewerId !== targetId) {
      return res.status(403).json({ error: 'You can only edit your own profile' });
    }

    const existing = await db.getProfileById(targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    const { name, college, major, description, whatsapp, instagram, email, personality_traits } = req.body ?? {};

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      return res.status(400).json({ error: 'Full name cannot be empty' });
    }

    const nextCollege = college !== undefined ? String(college).trim() : existing.college;
    const nextMajor = major !== undefined ? String(major).trim() : existing.major;

    if (!isValidCollege(nextCollege)) {
      return res.status(400).json({
        error: `University must be one of: ${ALLOWED_COLLEGES.join(', ')}`,
      });
    }
    if ((college !== undefined || major !== undefined) && !isValidMajorForCollege(nextCollege, nextMajor)) {
      return res.status(400).json({
        error: `Major "${nextMajor}" is not available for ${nextCollege}`,
      });
    }

    let nextWhatsapp = existing.whatsapp;
    if (whatsapp !== undefined) {
      const waResult = normalizeWhatsApp(whatsapp);
      if (!waResult.ok) {
        return res.status(400).json({ error: waResult.error });
      }
      nextWhatsapp = waResult.value;
    }
    const nextInstagram = instagram !== undefined ? String(instagram).trim() : existing.instagram;
    if (!nextWhatsapp && !nextInstagram) {
      return res.status(400).json({
        error: 'Keep at least one contact (WhatsApp or Instagram).',
      });
    }

    let nextEmail: string | null | undefined = undefined;
    if (email !== undefined) {
      const cleaned = typeof email === 'string' ? email.trim().toLowerCase() : '';
      if (!cleaned) {
        return res.status(400).json({ error: 'Each student account must be linked to a Gmail address.' });
      } else if (!GMAIL_REGEX.test(cleaned)) {
        return res.status(400).json({ error: 'Use a valid Gmail address (@gmail.com).' });
      } else {
        const other = await db.getProfileByEmail(cleaned);
        if (other && other.id !== targetId) {
          return res.status(409).json({ error: 'This Gmail address is already used by another student account.' });
        }
        nextEmail = cleaned;
      }
    }

    const trimmedDescription = typeof description === 'string' ? description.trim() : undefined;
    const finalDescription =
      trimmedDescription !== undefined
        ? trimmedDescription.length > 0
          ? trimmedDescription
          : DEFAULT_EMPTY_DESCRIPTION
        : undefined;

    const updated = await db.updateProfile(targetId, {
      name: name !== undefined ? String(name).trim() : undefined,
      college: college !== undefined ? (nextCollege as Profile['college']) : undefined,
      major: major !== undefined || college !== undefined ? nextMajor : undefined,
      description: finalDescription,
      whatsapp: whatsapp !== undefined ? nextWhatsapp : undefined,
      instagram: instagram !== undefined ? nextInstagram : undefined,
      email: nextEmail,
      personality_traits: Array.isArray(personality_traits)
        ? personality_traits.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim())
        : undefined,
    });

    if (!updated) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    const requests = await db.getFriendRequestsForUser(targetId);
    res.json({ profile: toPublicProfile(updated, viewerId, requests) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update profile' });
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

    res.json({ request: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update friend request' });
  }
});

async function populateTopThumbnails(events: Awaited<ReturnType<typeof db.getEvents>>) {
  const TARGET_WITH_THUMB = 5;
  const MAX_CANDIDATES = 15;

  const existingWithThumb = events.filter((ev) => ev.thumbnail_url && ev.thumbnail_url.trim() !== '').length;
  if (existingWithThumb >= TARGET_WITH_THUMB) return;

  const unchecked = events.slice(0, MAX_CANDIDATES).filter((ev) => ev.thumbnail_url == null);
  if (unchecked.length === 0) return;

  try {
    const updates: Array<{ id: string; thumbnail_url: string }> = [];
    let foundCount = existingWithThumb;

    // Fetch in small batches of 5 until we have 5 valid thumbnails or run out of candidates
    for (let i = 0; i < unchecked.length && foundCount < TARGET_WITH_THUMB; i += 5) {
      const batch = unchecked.slice(i, i + 5);
      const results = await Promise.all(
        batch.map(async (ev) => ({
          id: ev.id,
          thumbnail_url: (await fetchOgImage(ev.source_url)) ?? '',
        }))
      );
      for (const r of results) {
        updates.push(r);
        if (r.thumbnail_url) foundCount++;
        const target = events.find((e) => e.id === r.id);
        if (target) target.thumbnail_url = r.thumbnail_url;
      }
    }

    if (updates.length > 0) {
      await db.updateEventThumbnails(updates);
    }
  } catch (err) {
    console.error('[Thumbnails] Failed to fetch og:image:', err);
  }
}

function sortEventsWithThumbnailsFirst(events: Awaited<ReturnType<typeof db.getEvents>>) {
  events.sort((a, b) => {
    const aHas = a.thumbnail_url && a.thumbnail_url.trim() !== '' ? 1 : 0;
    const bHas = b.thumbnail_url && b.thumbnail_url.trim() !== '' ? 1 : 0;
    return bHas - aHas;
  });
}

// --- Events ---
app.get('/api/events', async (req, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : '';
    let events = await db.getEvents({ category, scope });

    if (events.length === 0) {
      const allEvents = category || scope ? await db.getEvents() : [];
      if (allEvents.length === 0) {
        const scraped = await runEventScraper();
        await db.replaceEvents(scraped.events);
        events = await db.getEvents({ category, scope });
      }
    }

    await populateTopThumbnails(events);
    sortEventsWithThumbnailsFirst(events);

    res.json({
      events,
      source: db.isUsingSupabase() ? 'supabase' : 'local',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load events' });
  }
});

app.post('/api/events/scrape', async (_req, res) => {
  try {
    const existing = await db.getEvents();
    const existingThumbMap = new Map(
      existing
        .filter((e) => e.thumbnail_url != null)
        .map((e) => [e.id, e.thumbnail_url!])
    );

    const result = await runEventScraper();
    for (const ev of result.events) {
      if (existingThumbMap.has(ev.id)) {
        ev.thumbnail_url = existingThumbMap.get(ev.id);
      }
    }

    const syncResult = await db.replaceEvents(result.events);

    await populateTopThumbnails(result.events);
    sortEventsWithThumbnailsFirst(result.events);

    res.json({
      message: 'Scrape completed',
      totalEvents: result.events.length,
      liveScrapedCount: result.liveScrapedCount,
      sourcesChecked: result.sourcesChecked,
      syncedToSupabase: syncResult.syncedToSupabase,
      savedCount: syncResult.savedCount,
      warning: syncResult.warning,
      events: result.events,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to scrape events' });
  }
});

// Serve built Vite frontend in production when client/dist is present
const clientDistCandidates = [
  path.resolve(process.cwd(), '../client/dist'),
  path.resolve(process.cwd(), 'client/dist'),
];
const clientDistDir = clientDistCandidates.find((dir) =>
  fs.existsSync(path.join(dir, 'index.html'))
);
if (clientDistDir) {
  app.use(express.static(clientDistDir));
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const isDirectRun = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isDirectRun) {
  const port = Number(process.env.PORT || 4000);
  app.listen(port, async () => {
    console.log(`[Server] Running on http://localhost:${port}`);
    try {
      const result = await runEventScraper();
      const syncResult = await db.replaceEvents(result.events);
      console.log(
        `[Scraper] Initialized ${result.events.length} verified events (Supabase synced: ${syncResult.syncedToSupabase}, saved: ${syncResult.savedCount})`
      );
    } catch (err) {
      console.error('[Scraper] Initial scrape error:', err);
    }
  });

  cron.schedule('0 */6 * * *', async () => {
    console.log('[Scraper] Running scheduled 6-hour scrape...');
    const result = await runEventScraper();
    const syncResult = await db.replaceEvents(result.events);
    console.log(
      `[Scraper] Scheduled scrape finished (${result.events.length} events, Supabase synced: ${syncResult.syncedToSupabase})`
    );
  });
}
