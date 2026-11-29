import crypto from 'node:crypto';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { EventCategory, EventItem, EventMode, EventScope } from '../types.js';

function makeId(url: string, title: string): string {
  return crypto.createHash('sha1').update(`${url}::${title}`).digest('hex').slice(0, 16);
}

/**
 * Scrape og:image / twitter:image from a URL.
 * Returns the image URL string, or null if not found / on error.
 */
export async function fetchOgImage(url: string): Promise<string | null> {
  try {
    const res = await axios.get(url, {
      timeout: 8000,
      maxRedirects: 5,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      responseType: 'text',
    });
    const $ = cheerio.load(res.data as string);
    const og =
      $('meta[property="og:image"]').attr('content') ||
      $('meta[property="og:image:secure_url"]').attr('content') ||
      $('meta[property="og:image:url"]').attr('content') ||
      $('meta[name="twitter:image"]').attr('content') ||
      $('meta[name="twitter:image:src"]').attr('content') ||
      $('link[rel="image_src"]').attr('href') ||
      null;
    if (!og) return null;
    const trimmed = og.trim();
    if (!trimmed) return null;
    // Resolve relative URLs
    if (trimmed.startsWith('/')) {
      const base = new URL(url);
      return `${base.origin}${trimmed}`;
    }
    return trimmed;
  } catch {
    return null;
  }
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
    lower.includes('japan') ||
    lower.includes('kaust') ||
    lower.includes('kfupm')
  ) {
    return 'International';
  }
  if (
    lower.includes('jawa timur') ||
    lower.includes('east java') ||
    lower.includes('pemprov dki') ||
    lower.includes('regional')
  ) {
    return 'Regional';
  }
  return 'National';
}

function inferCompetitionCategory(title: string): EventCategory {
  const lower = title.toLowerCase();
  if (/hackathon|hack\b|coding challenge/i.test(lower)) return 'Hackathon';
  if (/bootcamp|camp\b|academy|pijak/i.test(lower)) return 'Bootcamp';
  return 'Competition';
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
  return list.slice(0, 4).map((h) => {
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

async function scrapeInfoLombaId(): Promise<EventItem[]> {
  const baseUrl = 'https://infolomba.id/';
  const now = new Date().toISOString();
  const res = await axios.get<string>(baseUrl, {
    timeout: 8000,
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });

  const $ = cheerio.load(res.data);
  const seen = new Set<string>();
  const results: EventItem[] = [];

  $('a[href^="info-"]').each((_i, el) => {
    if (results.length >= 10) return;
    const href = $(el).attr('href')?.trim() || '';
    const title = $(el).text().replace(/\s+/g, ' ').trim();
    if (!href || !title || title.length < 5 || seen.has(href)) return;
    seen.add(href);

    const fullUrl = `https://infolomba.id/${href}`;
    const yearMatch = title.match(/(202[5-9]|203[0-9])/);
    const scope = /international|internasional|global/i.test(title) ? 'International' : 'National';

    results.push({
      id: makeId(fullUrl, title),
      title,
      category: inferCompetitionCategory(title),
      registration_date: yearMatch
        ? `Pendaftaran ${yearMatch[1]} (cek info resmi)`
        : 'Pendaftaran Dibuka (cek info resmi)',
      is_free: true,
      price: 'Lihat Ketentuan Penyelenggara',
      scope,
      mode: /expo|cup|festival/i.test(title) ? 'Offline' : 'Online',
      location_detail: /expo|cup|festival/i.test(title) ? 'Indonesia (Nasional)' : 'Online / Hybrid (Indonesia)',
      source_url: fullUrl,
      source_name: 'InfoLomba.id',
      scraped_at: now,
    });
  });

  return results;
}

async function scrapeDicodingFeed(): Promise<EventItem[]> {
  const feedUrl = 'https://www.dicoding.com/blog/feed/';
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
    const combined = `${title} ${desc}`;

    if (!title || !link || !link.startsWith('http')) return;
    if (!/camp|bootcamp|challenge|hackathon|beasiswa|pijak|bangkit|lomba/i.test(combined)) return;

    const yearMatch = title.match(/(202[5-9]|203[0-9])/);
    results.push({
      id: makeId(link, title),
      title,
      category: /challenge|hackathon|lomba/i.test(combined) ? 'Competition' : 'Bootcamp',
      registration_date: yearMatch ? `Batch ${yearMatch[1]} (cek Dicoding)` : 'Pendaftaran Terbuka (cek Dicoding)',
      is_free: true,
      price: 'Gratis / Beasiswa Pelatihan (cek detail)',
      scope: 'National',
      mode: 'Online',
      location_detail: 'Online (Indonesia)',
      source_url: link,
      source_name: 'Dicoding Indonesia',
      scraped_at: now,
    });
  });

  return results;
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

    if (!title || !link || !link.startsWith('http')) return;

    const combined = `${title} ${desc}`;

    if (!/beasiswa|scholarship|fellowship|lpdp|bantuan|kuliah/i.test(combined)) return;

    if (
      /\b(sma|smp|sd|sekolah menengah|high school|secondary school)\b/i.test(combined) &&
      !/\b(mahasiswa|university|universitas|s1|s2|s3|sarjana|diploma)\b/i.test(combined)
    ) {
      return;
    }

    const datePatterns = [
      /(?:deadline|batas|pendaftaran|tutup|ditutup|hingga|sampai|closing)\s*:?\s*([0-9]{1,2}\s+[A-Za-z]+\s+20[0-9]{2})/i,
      /([0-9]{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+20[0-9]{2})/i,
      /([0-9]{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20[0-9]{2})/i,
    ];
    let registrationDate = '';
    for (const pat of datePatterns) {
      const m = combined.match(pat);
      if (m) {
        registrationDate = `Until ${m[1]}`;
        break;
      }
    }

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

const VERIFIED_NATIONAL_AND_PORTAL_FALLBACKS: Omit<EventItem, 'id' | 'scraped_at'>[] = [
  {
    title: 'COMPFEST UI — Kompetisi IT & Hackathon Mahasiswa Nasional',
    category: 'Competition',
    registration_date: 'Siklus Tahunan (cek portal resmi)',
    is_free: true,
    price: 'Gratis / Biaya Registrasi Tim (cek portal)',
    scope: 'National',
    mode: 'Online',
    location_detail: 'Online & Kampus UI Depok',
    source_url: 'https://compfest.id/',
    source_name: 'COMPFEST UI',
  },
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
    title: 'Dicoding Challenge & Developer Event Nasional',
    category: 'Competition',
    registration_date: 'Ongoing Monthly Challenges',
    is_free: true,
    price: 'Gratis',
    scope: 'National',
    mode: 'Online',
    location_detail: 'Online (Nasional Indonesia)',
    source_url: 'https://www.dicoding.com/',
    source_name: 'Dicoding Indonesia',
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
    { name: 'InfoLomba.id (Nasional)', fn: scrapeInfoLombaId },
    { name: 'Dicoding Blog RSS (Nasional)', fn: scrapeDicodingFeed },
    { name: 'Devpost API', fn: scrapeDevpostHackathons },
    { name: 'IndBeasiswa RSS', fn: () => scrapeScholarshipRss('https://www.indbeasiswa.com/feed/', 'IndBeasiswa') },
    { name: 'Beasiswa.id RSS', fn: () => scrapeScholarshipRss('https://beasiswa.id/feed/', 'Beasiswa.id') },
    { name: 'SeputarKuliah RSS', fn: () => scrapeScholarshipRss('https://seputarkuliah.com/feed/', 'SeputarKuliah') },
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

  for (const fb of VERIFIED_NATIONAL_AND_PORTAL_FALLBACKS) {
    candidates.push({
      ...fb,
      id: makeId(fb.source_url, fb.title),
      scraped_at: now,
    });
  }

  const deduped = Array.from(new Map(candidates.map((e) => [e.id, e])).values());

  // Verify every URL resolves (HTTP 2xx/3xx) so broken links are never returned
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
