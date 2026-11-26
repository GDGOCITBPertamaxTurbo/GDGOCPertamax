"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.app = void 0;
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const node_cron_1 = __importDefault(require("node-cron"));
const campuses_js_1 = require("./data/campuses.js");
const db_js_1 = require("./services/db.js");
const scraper_js_1 = require("./services/scraper.js");
exports.app = (0, express_1.default)();
exports.app.use((0, cors_1.default)());
exports.app.use(express_1.default.json());
function toPublicProfile(profile, viewerId, requests) {
    const isSelf = viewerId === profile.id;
    let friendStatus = 'none';
    let friendRequestId;
    if (viewerId && !isSelf) {
        const rel = requests.find((r) => (r.sender_id === viewerId && r.receiver_id === profile.id) ||
            (r.sender_id === profile.id && r.receiver_id === viewerId));
        if (rel) {
            friendRequestId = rel.id;
            if (rel.status === 'accepted') {
                friendStatus = 'accepted';
            }
            else if (rel.status === 'pending') {
                friendStatus = rel.sender_id === viewerId ? 'pending_sent' : 'pending_received';
            }
        }
    }
    const canViewContact = isSelf || friendStatus === 'accepted';
    const result = {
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
exports.app.get('/api/health', (_req, res) => {
    res.json({ ok: true, supabase: db_js_1.db.isUsingSupabase() });
});
exports.app.get('/api/campuses', (_req, res) => {
    res.json({
        colleges: campuses_js_1.ALLOWED_COLLEGES,
        majorsByCollege: campuses_js_1.MAJORS_BY_COLLEGE,
    });
});
exports.app.get('/api/profiles', async (req, res) => {
    try {
        const viewerId = req.header('x-user-id')?.trim();
        const collegeFilter = typeof req.query.college === 'string' ? req.query.college.trim() : '';
        const majorFilter = typeof req.query.major === 'string' ? req.query.major.trim() : '';
        const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
        const [profiles, requests] = await Promise.all([
            db_js_1.db.getProfiles(),
            viewerId ? db_js_1.db.getFriendRequestsForUser(viewerId) : Promise.resolve([]),
        ]);
        const filtered = profiles.filter((p) => {
            if (collegeFilter && p.college !== collegeFilter)
                return false;
            if (majorFilter && p.major !== majorFilter)
                return false;
            if (query) {
                const haystack = `${p.name} ${p.college} ${p.major} ${p.description}`.toLowerCase();
                if (!haystack.includes(query))
                    return false;
            }
            return true;
        });
        res.json({
            profiles: filtered.map((p) => toPublicProfile(p, viewerId, requests)),
        });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to load profiles' });
    }
});
exports.app.post('/api/profiles', async (req, res) => {
    try {
        const { name, college, major, description, whatsapp = '', instagram = '', avatar_color } = req.body ?? {};
        if (!name || typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'Name is required' });
        }
        if (!college || typeof college !== 'string' || !(0, campuses_js_1.isValidCollege)(college)) {
            return res.status(400).json({
                error: `College must be one of: ${campuses_js_1.ALLOWED_COLLEGES.join(', ')}`,
            });
        }
        if (!major || typeof major !== 'string' || !(0, campuses_js_1.isValidMajorForCollege)(college, major)) {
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
        const profile = await db_js_1.db.createProfile({
            name: name.trim(),
            college,
            major,
            description: description.trim(),
            whatsapp: String(whatsapp).trim(),
            instagram: String(instagram).trim(),
            avatar_color: avatar_color || palette[Math.floor(Math.random() * palette.length)],
        });
        res.status(201).json({ profile });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to create profile' });
    }
});
exports.app.get('/api/friend-requests', async (req, res) => {
    try {
        const viewerId = req.header('x-user-id')?.trim();
        if (!viewerId) {
            return res.status(400).json({ error: 'x-user-id header is required' });
        }
        const [requests, profiles] = await Promise.all([
            db_js_1.db.getFriendRequestsForUser(viewerId),
            db_js_1.db.getProfiles(),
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
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to load friend requests' });
    }
});
exports.app.post('/api/friend-requests', async (req, res) => {
    try {
        const senderId = req.header('x-user-id')?.trim();
        const { receiver_id } = req.body ?? {};
        if (!senderId)
            return res.status(400).json({ error: 'x-user-id header is required' });
        if (!receiver_id || receiver_id === senderId) {
            return res.status(400).json({ error: 'Valid receiver_id is required' });
        }
        const request = await db_js_1.db.createFriendRequest(senderId, receiver_id);
        res.status(201).json({ request });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to send friend request' });
    }
});
exports.app.patch('/api/friend-requests/:id', async (req, res) => {
    try {
        const { status } = req.body ?? {};
        if (status !== 'accepted' && status !== 'declined') {
            return res.status(400).json({ error: 'status must be "accepted" or "declined"' });
        }
        const updated = await db_js_1.db.updateFriendRequestStatus(req.params.id, status);
        if (!updated)
            return res.status(404).json({ error: 'Friend request not found' });
        res.json({ request: updated });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update friend request' });
    }
});
exports.app.get('/api/events', async (req, res) => {
    try {
        const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
        let events = await db_js_1.db.getEvents();
        if (events.length === 0) {
            const scraped = await (0, scraper_js_1.runEventScraper)();
            await db_js_1.db.upsertEvents(scraped.events);
            events = scraped.events;
        }
        const filtered = category && category !== 'All'
            ? events.filter((e) => e.category.toLowerCase() === category.toLowerCase())
            : events;
        res.json({ events: filtered });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to load events' });
    }
});
exports.app.post('/api/events/scrape', async (_req, res) => {
    try {
        const result = await (0, scraper_js_1.runEventScraper)();
        await db_js_1.db.upsertEvents(result.events);
        res.json({
            message: 'Scrape completed',
            totalEvents: result.events.length,
            liveScrapedCount: result.liveScrapedCount,
            sourcesChecked: result.sourcesChecked,
            events: result.events,
        });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to scrape events' });
    }
});
// Start server only when executed directly (not when imported in tests)
const isDirectRun = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isDirectRun) {
    const port = Number(process.env.PORT || 4000);
    exports.app.listen(port, async () => {
        console.log(`[Server] Running on http://localhost:${port}`);
        // Initial background scrape on startup
        try {
            const result = await (0, scraper_js_1.runEventScraper)();
            await db_js_1.db.upsertEvents(result.events);
            console.log(`[Scraper] Initialized ${result.events.length} events`);
        }
        catch (err) {
            console.error('[Scraper] Initial scrape error:', err);
        }
    });
    // Schedule automated scraping every 6 hours
    node_cron_1.default.schedule('0 */6 * * *', async () => {
        console.log('[Scraper] Running scheduled 6-hour scrape...');
        const result = await (0, scraper_js_1.runEventScraper)();
        await db_js_1.db.upsertEvents(result.events);
    });
}
