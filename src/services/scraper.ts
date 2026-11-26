import crypto from 'node:crypto';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { EventCategory, EventItem, EventMode, EventScope } from '../types.js';

function makeId(url: string, title: string): string {
  return crypto.createHash('sha1').update(`${url}::${title}`).digest('hex').slice(0, 16);
}

async function verifyUrlReachable(url: string): Promise<boolean> {
  try {
    const res = await axios.get(url, {
      timeout: 6000,
      maxRedirects: 5,
      validateStatus: (status) => status >= 200 && status < 400,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });
    return res.status >= 200 && res.status < 400;
  } catch {
    return false;
  }
}

function inferScope(text: string): EventScope {
  const lower = text.toLowerCase();
  if (
    lower.includes('international') ||
    lower.includes('internasional') ||
    lower.includes('global') ||
    lower.includes('luar negeri') ||
    lower.includes('abroad') ||
    lower.includes('chevening') ||
    lower.includes('fulbright') ||
    lower.includes('mext') ||
    lower.includes('australia') ||
    lower.includes('korea') ||
    lower.includes('japan')
  ) {
    return 'International';
  }
  if (
    lower.includes('jawa timur') ||
    lower.includes('east java') ||
    lower.includes('surabaya') ||
    lower.includes('bandung') ||
    lower.includes('jakarta') ||
    lower.includes('regional')
  ) {
    return 'Regional';
  }
  return 'National';
}

function inferModeAndLocation(text: string): { mode: EventMode; location_detail: string } {
  const lower = text.toLowerCase();
  if (lower.includes('online') || lower.includes('virtual') || lower.includes('remote') || lower.includes('daring')) {
    return { mode: 'Online', location_detail: 'Online' };
  }
  if (lower.includes('jakarta')) return { mode: 'Offline', location_detail: 'Jakarta, Indonesia' };
  if (lower.includes('bandung')) return { mode: 'Offline', location_detail: 'Bandung, Indonesia' };
  if (lower.includes('surabaya')) return { mode: 'Offline', location_detail: 'Surabaya, Indonesia' };
  return { mode: 'Online', location_detail: 'Online' };
}

interface DevpostHackathon {
  title: string;
  url: string;
  submission_period_dates: string;
  displayed_location?: { location?: string };
  open_state: string;
}

async function scrapeDevpostHackathons(): Promise<EventItem[]> {
  const apiUrl = 'https://devpost.com/api/hackathons?open_to[]=public&status[]=open&status[]=upcoming';
  const now = new Date().toISOString();
  const res = await axios.get<{ hackathons?: DevpostHackathon[] }>(apiUrl, {
    timeout: 8000,
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });

  const list = res.data.hackathons ?? [];
  return list.slice(0, 5).map((h) => {
    const loc = h.displayed_location?.location?.trim() || 'Online';
    const isOnline = loc.toLowerCase() === 'online';
    return {
      id: makeId(h.url, h.title),
      title: h.title.trim(),
      category: 'Hackathon' as EventCategory,
      registration_date: h.submission_period_dates || 'Open Now',
      is_free: true,
      price: 'Free',
      scope: 'International' as EventScope,
      mode: isOnline ? ('Online' as EventMode) : ('Offline' as EventMode),
      location_detail: loc,
      source_url: h.url,
      source_name: 'Devpost',
      scraped_at: now,
    };
  });
}

async function scrapeScholarshipRss(feedUrl: string, sourceName: string): Promise<EventItem[]> {
  const now = new Date().toISOString();
  const res = await axios.get<string>(feedUrl, {
    timeout: 8000,
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  const $ = cheerio.load(res.data, { xmlMode: true });
  const results: EventItem[] = [];

  $('item').each((_i, el) => {
    if (results.length >= 4) return;
    const title = $(el).find('title').first().text().trim();
    const link = $(el).find('link').first().text().trim();
    const desc = $(el).find('description').first().text().replace(/<[^>]+>/g, ' ').trim();
    const pubDate = $(el).find('pubDate').first().text().trim();

    if (!title || !link || !link.startsWith('http')) return;

    const combined = `${title} ${desc}`;

    // Must be scholarship-related
    if (!/beasiswa|scholarship|fellowship|lpdp|bantuan|kuliah/i.test(combined)) return;

    // Filter out content clearly aimed at SMA/SMP/SD level (not university students)
    if (/\b(sma|smp|sd|sekolah menengah|high school|secondary school)\b/i.test(combined) &&
        !/\b(mahasiswa|university|universitas|s1|s2|s3|sarjana|diploma)\b/i.test(combined)) return;

    // Try extracting a deadline/registration close date from text
    const datePatterns = [
      /(?:deadline|batas|pendaftaran|tutup|ditutup|hingga|sampai|closing)\s*:?\s*([0-9]{1,2}\s+[A-Za-z]+\s+20[0-9]{2})/i,
      /([0-9]{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+20[0-9]{2})/i,
      /([0-9]{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20[0-9]{2})/i,
    ];
    let registrationDate = '';
    for (const pat of datePatterns) {
      const m = combined.match(pat);
      if (m) { registrationDate = `Until ${m[1]}`; break; }
    }

    // If no deadline found, extract year from title for context
    if (!registrationDate) {
      const yearMatch = title.match(/(202[5-9]|203[0-9])/);
      registrationDate = yearMatch
        ? `Open Registration ${yearMatch[1]} (see link)`
        : 'Open Registration (see link)';
    }

    results.push({
      id: makeId(link, title),
      title,
      category: 'Scholarship',
      registration_date: registrationDate,
      is_free: true,
      price: 'Free',
      scope: inferScope(combined),
      mode: 'Online',
      location_detail: 'Online Application',
      source_url: link,
      source_name: sourceName,
      scraped_at: now,
    });
  });

  return results;
}

const VERIFIED_BOOTCAMP_AND_PORTAL_FALLBACKS: Omit<EventItem, 'id' | 'scraped_at'>[] = [
  {
    title: 'Hacktiv8 Full Stack JavaScript Immersive Bootcamp',
    category: 'Bootcamp',
    registration_date: 'Rolling Monthly Cohorts',
    is_free: false,
    price: 'Paid (ISA / Installment available — see site)',
    scope: 'National',
    mode: 'Online',
    location_detail: 'Online & Jakarta Campus',
    source_url: 'https://www.hacktiv8.com/',
    source_name: 'Hacktiv8',
  },
  {
    title: 'Binar Academy Full-Stack Web & Product Bootcamp',
    category: 'Bootcamp',
    registration_date: 'Open Batch Registration',
    is_free: false,
    price: 'Paid (Check current batch tuition on site)',
    scope: 'National',
    mode: 'Online',
    location_detail: 'Online (Live Mentoring)',
    source_url: 'https://www.binaracademy.com/',
    source_name: 'Binar Academy',
  },
  {
    title: 'Google Developer Student Clubs Solution Challenge',
    category: 'Hackathon',
    registration_date: 'Annual Cohort (Check portal for current cycle)',
    is_free: true,
    price: 'Free',
    scope: 'International',
    mode: 'Online',
    location_detail: 'Online (Global Virtual)',
    source_url: 'https://developers.google.com/community/gdsc-solution-challenge',
    source_name: 'Google Developers',
  },
  {
    title: 'LPDP Scholarship Official Portal (Kemenkeu RI)',
    category: 'Scholarship',
    registration_date: 'Batch 1 & Batch 2 Annually (Check portal)',
    is_free: true,
    price: 'Free',
    scope: 'International',
    mode: 'Online',
    location_detail: 'Online Application (Domestic & Abroad)',
    source_url: 'https://lpdp.kemenkeu.go.id/',
    source_name: 'LPDP Kemenkeu',
  },
];

export async function runEventScraper(): Promise<{
  events: EventItem[];
  liveScrapedCount: number;
  sourcesChecked: string[];
}> {
  const now = new Date().toISOString();
  const candidates: EventItem[] = [];
  const sourcesChecked: string[] = [];

  const tasks = [
    { name: 'Devpost API', fn: scrapeDevpostHackathons },
    { name: 'IndBeasiswa RSS', fn: () => scrapeScholarshipRss('https://www.indbeasiswa.com/feed/', 'IndBeasiswa') },
    { name: 'Beasiswa.id RSS', fn: () => scrapeScholarshipRss('https://beasiswa.id/feed/', 'Beasiswa.id') },
  ];

  await Promise.allSettled(
    tasks.map(async (task) => {
      try {
        const items = await task.fn();
        sourcesChecked.push(`${task.name} (${items.length} found)`);
        candidates.push(...items);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Request failed';
        sourcesChecked.push(`${task.name} (error: ${message})`);
      }
    })
  );

  const liveScrapedCount = candidates.length;

  // Add verified bootcamp & official portals
  for (const fb of VERIFIED_BOOTCAMP_AND_PORTAL_FALLBACKS) {
    candidates.push({
      ...fb,
      id: makeId(fb.source_url, fb.title),
      scraped_at: now,
    });
  }

  // Deduplicate by ID
  const deduped = Array.from(new Map(candidates.map((e) => [e.id, e])).values());

  // Verify every single URL actually resolves (HTTP 2xx/3xx) so broken links are never returned
  const verifiedChecks = await Promise.all(
    deduped.map(async (ev) => ({
      ev,
      ok: await verifyUrlReachable(ev.source_url),
    }))
  );

  const verifiedEvents = verifiedChecks.filter((x) => x.ok).map((x) => x.ev);

  return {
    events: verifiedEvents,
    liveScrapedCount,
    sourcesChecked,
  };
}
