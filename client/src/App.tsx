import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BadgeCheck,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Heart,
  Home,
  Lock,
  LogOut,
  Mail,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createProfile,
  deleteProfile,
  fetchCampuses,
  fetchEvents,
  fetchFriendRequests,
  fetchProfiles,
  loginWithPassword,
  respondFriendRequest,
  sendFriendRequest,
  syncSupabaseSession,
  triggerScrape,
  updateProfile,
} from './api';
import {
  isSupabaseAuthEnabled,
  signInWithGoogleOAuth,
  signInWithSupabasePassword,
  signOutSupabase,
  signUpWithSupabaseEmail,
  supabase,
} from './lib/supabase';
import {
  BuddyProfile,
  College,
  EventNewsItem,
  FriendRequestItem,
  SupabaseAuthUser,
} from './types';
import {
  PERSONALITY_TRAITS,
  computeBuddyCompatibility,
  getTraitLabel,
} from './personality';

type Tab = 'buddies' | 'news' | 'requests' | 'profile';
type ScopeFilter = 'All' | 'National' | 'International';

interface CuteToast {
  id: string;
  title: string;
  desc?: string;
  tone?: 'violet' | 'cool' | 'warn';
}

const SPARK_TIPS = [
  'Try cross-campus filters to find hackathon teammates with complementary skills!',
  'Send a buddy request first — WhatsApp & Instagram unlock automatically once accepted.',
  'Check the Events tab for the latest hackathons, bootcamps, and scholarships.',
  'Click "Preview" on any student card to quickly inspect their skills and bio.',
];

const FIELD_LIMITS = {
  name: 40,
  email: 60,
  passwordMin: 6,
  passwordMax: 30,
  bio: 200,
  whatsapp: 15,
  instagram: 30,
} as const;

function charCounterClass(len: number, max: number): string {
  if (len >= max) return 'char-counter is-full';
  if (len >= Math.floor(max * 0.85)) return 'char-counter is-near';
  return 'char-counter';
}

interface ParsedBuddyBio {
  isStructured: boolean;
  mastered: string[];
  learning: string;
  character: string;
  raw: string;
}

function parseBuddyDescription(raw: string): ParsedBuddyBio {
  const trimmed = (raw || '').trim();
  const kuasaiMatch = trimmed.match(/Kuasai:\s*([^.]+)(?:\.|$)/i);
  const belajarMatch = trimmed.match(/Butuh belajar:\s*([^.]+)(?:\.|$)/i);
  const karakterMatch = trimmed.match(/Karakter:\s*([\s\S]+)$/i);

  if (!kuasaiMatch && !belajarMatch && !karakterMatch) {
    return { isStructured: false, mastered: [], learning: '', character: '', raw: trimmed };
  }

  const masteredRaw = kuasaiMatch?.[1] ?? '';
  const mastered = masteredRaw
    .replace(/\s+dan\s+/gi, ', ')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    isStructured: true,
    mastered,
    learning: belajarMatch?.[1]?.trim() ?? '',
    character: karakterMatch?.[1]?.trim().replace(/\.$/, '') ?? '',
    raw: trimmed,
  };
}

function prioritizeThumbnails(list: EventNewsItem[]): EventNewsItem[] {
  return [...list].sort((a, b) => {
    const aHas = a.thumbnail_url && a.thumbnail_url.trim() !== '' ? 1 : 0;
    const bHas = b.thumbnail_url && b.thumbnail_url.trim() !== '' ? 1 : 0;
    return bHas - aHas;
  });
}

function shortCollegeLabel(college: string): string {
  if (college === 'Universitas Jember') return 'UNEJ';
  return college;
}

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');
}

function sanitizeDigitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

function formatWhatsAppPreview(rawDigits: string): string {
  const digits = sanitizeDigitsOnly(rawDigits);
  if (!digits) return '';
  let local = digits;
  if (digits.startsWith('0')) {
    local = digits.slice(1);
  } else if (digits.startsWith('62')) {
    local = digits.slice(2);
  }
  if (!local) return '+62-';
  const p1 = local.slice(0, 3);
  const p2 = local.slice(3, 7);
  const p3 = local.slice(7);
  return p3 ? `+62-${p1}-${p2}-${p3}` : p2 ? `+62-${p1}-${p2}` : `+62-${p1}`;
}

function unformatWhatsAppToDigits(formatted: string): string {
  const digits = sanitizeDigitsOnly(formatted);
  if (!digits) return '';
  if (digits.startsWith('62')) return `0${digits.slice(2)}`;
  return digits;
}

function GoogleMark() {

  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export default function App() {
  // Dark mode theme state (defaults to Midnight Botanical dark palette)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('ruang_antara_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch { /* ignore */ }
    return 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('ruang_antara_theme', theme); } catch { /* ignore */ }
  }, [theme]);

  // Cute floating toast pop-ups
  const [toasts, setToasts] = useState<CuteToast[]>([]);
  const pushToast = useCallback((title: string, desc?: string, tone: CuteToast['tone'] = 'violet') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, desc, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    pushToast(
      next === 'dark' ? 'Obsidian Slate Mode' : 'Crisp Light Mode',
      next === 'dark' ? 'Easy on the eyes for late-night study sessions.' : 'Clean, high-contrast daylight view.',
      'cool'
    );
  };

  const [activeTab, setActiveTab] = useState<Tab>('buddies');
  const [colleges, setColleges] = useState<College[]>([]);
  const [majorsByCollege, setMajorsByCollege] = useState<Record<College, string[]>>(
    {} as Record<College, string[]>
  );

  const [allProfiles, setAllProfiles] = useState<BuddyProfile[]>([]);
  const [switcherList, setSwitcherList] = useState<BuddyProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<BuddyProfile | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>(() => {
    try {
      return localStorage.getItem('ruang_antara_uid') || '';
    } catch {
      return '';
    }
  });
  const [requests, setRequests] = useState<FriendRequestItem[]>([]);

  // Auth Gate & Login/Sign-Up state (Gmail + Password & Supabase Auth)
  const [gateTab, setGateTab] = useState<'login' | 'signup'>('login');
  const [authUser, setAuthUser] = useState<SupabaseAuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authMessage, setAuthMessage] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');

  // Top-right Account dropdown
  const [showAccountMenu, setShowAccountMenu] = useState<boolean>(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  // Buddy search filters
  const [filterCollege, setFilterCollege] = useState<string>('');
  const [filterMajor, setFilterMajor] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Event News state
  const [events, setEvents] = useState<EventNewsItem[]>([]);
  const [eventCategory, setEventCategory] = useState<string>('All');
  const [eventScope, setEventScope] = useState<ScopeFilter>('All');
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [scraping, setScraping] = useState<boolean>(false);
  const [scrapeInfo, setScrapeInfo] = useState<string>('');
  const [spotlightIndex, setSpotlightIndex] = useState<number>(0);
  const [spotlightPaused, setSpotlightPaused] = useState<boolean>(false);
  const spotlightTouchStartX = useRef<number | null>(null);

  const spotlightEvents = useMemo(() => {
    return events
      .filter((ev) => Boolean(ev.thumbnail_url && ev.thumbnail_url.trim() !== ''))
      .slice(0, 5);
  }, [events]);

  useEffect(() => {
    setSpotlightIndex(0);
  }, [spotlightEvents.length, eventCategory, eventScope]);

  useEffect(() => {
    if (activeTab !== 'news' || spotlightPaused || spotlightEvents.length <= 1) return;
    const timer = window.setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightEvents.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [activeTab, spotlightPaused, spotlightEvents.length]);

  // Create Account / Onboarding Biodata Modal state
  const [showBiodataModal, setShowBiodataModal] = useState<boolean>(false);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formCollege, setFormCollege] = useState<College | ''>('');
  const [formMajor, setFormMajor] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formWhatsapp, setFormWhatsapp] = useState('');
  const [formInstagram, setFormInstagram] = useState('');
  const [formTraits, setFormTraits] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit Profile Modal state
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [editName, setEditName] = useState('');
  const [editCollege, setEditCollege] = useState<College | ''>('');
  const [editMajor, setEditMajor] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editInstagram, setEditInstagram] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTraits, setEditTraits] = useState<string[]>([]);
  const [editError, setEditError] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);

  function toggleTrait(list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, traitId: string) {
    setList(list.includes(traitId) ? list.filter((t) => t !== traitId) : [...list, traitId]);
  }

  // Delete Account confirmation modal
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [deletingAccount, setDeletingAccount] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string>('');

  // Cute interactive pop-ups & helpers
  const [previewBuddy, setPreviewBuddy] = useState<BuddyProfile | null>(null);
  const [showSparkPopover, setShowSparkPopover] = useState<boolean>(false);
  const [tipIndex, setTipIndex] = useState<number>(0);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 320);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewBuddy(null);
        setShowSparkPopover(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  async function handleCopyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      pushToast(`${label} Copied!`, value, 'cool');
    } catch {
      pushToast(`Copy ${label}`, value, 'cool');
    }
  }

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setShowAccountMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
  
  return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    fetchCampuses().then((data) => {
      setColleges(data.colleges);
      setMajorsByCollege(data.majorsByCollege);
    });
  }, []);

  const loadProfilesAndRequests = useCallback(
    async (viewerId: string) => {
      const [profs, reqs] = await Promise.all([
        fetchProfiles({
          viewerId,
          college: filterCollege || undefined,
          major: filterMajor || undefined,
          q: searchQuery || undefined,
        }),
        viewerId ? fetchFriendRequests(viewerId) : Promise.resolve([]),
      ]);
      setAllProfiles(profs);
      setRequests(reqs);
    },
    [filterCollege, filterMajor, searchQuery]
  );

  // Sync Supabase Auth session (Google / Gmail) with Ruang Antara profiles
  const handleSupabaseAccessToken = useCallback(async (accessToken: string) => {
    try {
      const synced = await syncSupabaseSession(accessToken);
      setAuthUser(synced.authUser);
      setAuthToken(accessToken);
      if (synced.profile) {
        setActiveProfile(synced.profile);
        setCurrentUserId(synced.profile.id);
        setShowAuthModal(false);
        const fresh = await fetchProfiles({ viewerId: synced.profile.id });
        setSwitcherList(fresh);
        setAllProfiles(fresh);
      } else {
        // Verified Supabase user without campus profile yet -> switch Auth Gate to Sign Up
        setFormName(synced.authUser.name || '');
        setFormEmail(synced.authUser.email || '');
        setShowAuthModal(false);
        setGateTab('signup');
        setFormError(
          `Gmail ${synced.authUser.email} verified! Complete your campus details below to continue.`
        );
      }
    } catch (err) {
      setAuthUser(null);
      setAuthToken(null);
      setAuthError(
        err instanceof Error ? err.message : 'Failed to sync Supabase login session.'
      );
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.access_token) {
        handleSupabaseAccessToken(data.session.access_token);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        handleSupabaseAccessToken(session.access_token);
      } else {
        setAuthUser(null);
        setAuthToken(null);
      }
    });

  
  return () => listener.subscription.unsubscribe();
  }, [handleSupabaseAccessToken]);

  // Initial profiles load (no auto-login; user must authenticate first)
  useEffect(() => {
    fetchProfiles({}).then((profs) => {
      setAllProfiles(profs);
      setSwitcherList(profs);
      if (currentUserId && !profs.some((p) => p.id === currentUserId)) {
        setCurrentUserId('');
        try {
          localStorage.removeItem('ruang_antara_uid');
        } catch {
          // ignore
        }
      }
    });
  }, []);

  useEffect(() => {
    if (currentUserId) {
      try {
        localStorage.setItem('ruang_antara_uid', currentUserId);
      } catch {
        // ignore
      }
      loadProfilesAndRequests(currentUserId);
      fetchProfiles({ viewerId: currentUserId }).then(setSwitcherList);
    } else {
      setRequests([]);
    }
  }, [currentUserId, loadProfilesAndRequests]);

  useEffect(() => {
    fetchEvents(eventCategory, eventScope).then((evs) => setEvents(prioritizeThumbnails(evs)));
  }, [eventCategory, eventScope]);

  const currentUser = useMemo(
    () =>
      switcherList.find((p) => p.id === currentUserId) ??
      allProfiles.find((p) => p.id === currentUserId) ??
      (activeProfile?.id === currentUserId ? activeProfile : null),
    [switcherList, allProfiles, activeProfile, currentUserId]
  );

  const pendingIncomingCount = useMemo(
    () => requests.filter((r) => r.direction === 'incoming' && r.status === 'pending').length,
    [requests]
  );

  const visibleBuddies = useMemo(
    () => allProfiles.filter((p) => p.id !== currentUserId),
    [allProfiles, currentUserId]
  );

  const compatibilityByBuddyId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeBuddyCompatibility>>();
    for (const buddy of visibleBuddies) {
      map.set(buddy.id, computeBuddyCompatibility(currentUser, buddy));
    }
    return map;
  }, [visibleBuddies, currentUser]);

  const sortedVisibleBuddies = useMemo(() => {
    if (!currentUser) return visibleBuddies;
    return [...visibleBuddies].sort((a, b) => {
      const sa = compatibilityByBuddyId.get(a.id)?.score ?? 0;
      const sb = compatibilityByBuddyId.get(b.id)?.score ?? 0;
      return sb - sa;
    });
  }, [visibleBuddies, currentUser, compatibilityByBuddyId]);

  const recommendedBuddies = useMemo(() => {
    if (!currentUser) return [];
    return sortedVisibleBuddies
      .filter((b) => (compatibilityByBuddyId.get(b.id)?.score ?? 0) > 0)
      .slice(0, 4);
  }, [sortedVisibleBuddies, currentUser, compatibilityByBuddyId]);

  const availableFilterMajors = filterCollege
    ? majorsByCollege[filterCollege as College] ?? []
    : [];

  const availableFormMajors = formCollege ? majorsByCollege[formCollege] ?? [] : [];
  const availableEditMajors = editCollege ? majorsByCollege[editCollege] ?? [] : [];

  async function handleSendRequest(receiverId: string) {
    if (!currentUserId) return;
    const target = allProfiles.find((p) => p.id === receiverId);
    await sendFriendRequest(currentUserId, receiverId);
    await loadProfilesAndRequests(currentUserId);
    pushToast(
      'Buddy Request Sent!',
      target ? `Waiting for ${target.name} to accept.` : 'Awaiting approval.',
      'violet'
    );
  }

  async function handleRespondRequest(requestId: string, status: 'accepted' | 'declined') {
    if (!currentUserId) return;
    await respondFriendRequest(currentUserId, requestId, status);
    await loadProfilesAndRequests(currentUserId);
    if (status === 'accepted') {
      pushToast('Connected!', 'WhatsApp & Instagram contacts are now visible.', 'violet');
    } else {
      pushToast('Request Declined', 'You can focus on other study partners.', 'cool');
    }
  }

  async function handleGoogleLogin() {
    setAuthError('');
    setAuthMessage('');
    setAuthLoading(true);
    try {
      await signInWithGoogleOAuth();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to start Google login');
      setAuthLoading(false);
    }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthMessage('');
    const normalized = loginEmail.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(normalized)) {
      setAuthError('Enter a valid Gmail address (@gmail.com).');
      return;
    }
    if (normalized.length > FIELD_LIMITS.email) {
      setAuthError(`Email must be at most ${FIELD_LIMITS.email} characters.`);
      return;
    }
    if (!loginPassword) {
      setAuthError('Password is required.');
      return;
    }
    if (loginPassword.length < FIELD_LIMITS.passwordMin || loginPassword.length > FIELD_LIMITS.passwordMax) {
      setAuthError(`Password must be ${FIELD_LIMITS.passwordMin}–${FIELD_LIMITS.passwordMax} characters.`);
      return;
    }
    setAuthLoading(true);
    try {
      if (isSupabaseAuthEnabled) {
        try {
          const authData = await signInWithSupabasePassword(normalized, loginPassword);
          if (authData.session?.access_token) {
            await handleSupabaseAccessToken(authData.session.access_token);
            setShowAuthModal(false);
            setLoginEmail('');
            setLoginPassword('');
            return;
          }
        } catch (supaErr) {
          const msg = supaErr instanceof Error ? supaErr.message : '';
          if (msg.toLowerCase().includes('not verified')) {
            throw supaErr;
          }
          // Fall back to backend password check for accounts created without Supabase Auth client
        }
      }

      const loggedIn = await loginWithPassword(normalized, loginPassword);
      setActiveProfile(loggedIn);
      setCurrentUserId(loggedIn.id);
      setShowAuthModal(false);
      setLoginEmail('');
      setLoginPassword('');
      const fresh = await fetchProfiles({ viewerId: loggedIn.id });
      setSwitcherList(fresh);
      setAllProfiles(fresh);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid Gmail or password');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOutSupabase();
    try {
      localStorage.removeItem('ruang_antara_uid');
    } catch {
      // ignore
    }
    setActiveProfile(null);
    setCurrentUserId('');
    setAuthUser(null);
    setAuthToken(null);
    setShowAccountMenu(false);
    setGateTab('login');
  }

  async function handleCreateBiodata(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const trimmedName = formName.trim();
    if (!trimmedName || trimmedName.length > FIELD_LIMITS.name) {
      setFormError(`Full name is required (max ${FIELD_LIMITS.name} characters).`);
      return;
    }
    const effectiveEmail = (authUser?.email || formEmail).trim().toLowerCase();
    if (!effectiveEmail || !/^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(effectiveEmail)) {
      setFormError('A valid Gmail address (@gmail.com) is required.');
      return;
    }
    if (effectiveEmail.length > FIELD_LIMITS.email) {
      setFormError(`Email must be at most ${FIELD_LIMITS.email} characters.`);
      return;
    }
    if (!authToken && (formPassword.length < FIELD_LIMITS.passwordMin || formPassword.length > FIELD_LIMITS.passwordMax)) {
      setFormError(`Password must be ${FIELD_LIMITS.passwordMin}–${FIELD_LIMITS.passwordMax} characters.`);
      return;
    }
    if (formDesc.trim().length > FIELD_LIMITS.bio) {
      setFormError(`Description must be at most ${FIELD_LIMITS.bio} characters.`);
      return;
    }
    if (formWhatsapp.length > FIELD_LIMITS.whatsapp) {
      setFormError(`WhatsApp must be at most ${FIELD_LIMITS.whatsapp} digits.`);
      return;
    }
    if (formInstagram.trim().length > FIELD_LIMITS.instagram) {
      setFormError(`Instagram handle must be at most ${FIELD_LIMITS.instagram} characters.`);
      return;
    }
    if (!formCollege) {
      setFormError('Please select a university first.');
      return;
    }
    if (!formMajor) {
      setFormError('Please select a major first.');
      return;
    }
    if (formTraits.length === 0) {
      setFormError('Please select at least 1 personality trait.');
      return;
    }
    setSubmitting(true);
    try {
      let activeToken = authToken;
      let supabaseAuthUserId: string | undefined = authUser?.id;
      let requiresEmailVerification = false;

      if (isSupabaseAuthEnabled && !activeToken) {
        const signUpRes = await signUpWithSupabaseEmail(effectiveEmail, formPassword, formName);
        supabaseAuthUserId = signUpRes.user?.id;
        if (signUpRes.session?.access_token) {
          activeToken = signUpRes.session.access_token;
          setAuthToken(activeToken);
        } else {
          requiresEmailVerification = true;
        }
      }

      const created = await createProfile(
        {
          name: formName,
          college: formCollege,
          major: formMajor,
          description: formDesc,
          whatsapp: formWhatsapp,
          instagram: formInstagram,
          email: effectiveEmail,
          password: formPassword || undefined,
          auth_user_id: supabaseAuthUserId,
          personality_traits: formTraits,
        },
        activeToken
      );

      setShowBiodataModal(false);
      setFormName('');
      setFormEmail('');
      setFormPassword('');
      setFormCollege('');
      setFormMajor('');
      setFormDesc('');
      setFormWhatsapp('');
      setFormInstagram('');
      setFormTraits([]);

      if (requiresEmailVerification) {
        setLoginEmail(effectiveEmail);
        setAuthMessage(
          `Account registered! Please check your inbox at ${effectiveEmail} to verify via Supabase, then Log In below.`
        );
        setGateTab('login');
        return;
      }

      setActiveProfile(created);
      setCurrentUserId(created.id);
      const fresh = await fetchProfiles({ viewerId: created.id });
      setSwitcherList(fresh);
      setAllProfiles(fresh);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save account');
    } finally {
      setSubmitting(false);
    }
  }

  function openEditModal() {
    if (!currentUser) return;
    setEditName(currentUser.name);
    setEditCollege(currentUser.college);
    setEditMajor(currentUser.major);
    setEditDesc(
      currentUser.description === 'this user doesnt have any description yet'
        ? ''
        : currentUser.description
    );
    setEditWhatsapp(unformatWhatsAppToDigits(currentUser.whatsapp ?? ''));
    setEditInstagram(currentUser.instagram ?? '');
    setEditEmail(currentUser.email ?? '');
    setEditTraits(Array.isArray(currentUser.personality_traits) ? currentUser.personality_traits : []);
    setEditError('');
    setShowEditModal(true);
  }

  async function handleEditProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserId) return;
    setEditError('');
    if (!editName.trim() || editName.trim().length > FIELD_LIMITS.name) {
      setEditError(`Full name is required (max ${FIELD_LIMITS.name} characters).`);
      return;
    }
    const normalizedEditEmail = editEmail.trim().toLowerCase();
    if (!normalizedEditEmail || !/^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(normalizedEditEmail)) {
      setEditError('Each student account must have a valid Gmail address (@gmail.com).');
      return;
    }
    if (normalizedEditEmail.length > FIELD_LIMITS.email) {
      setEditError(`Email must be at most ${FIELD_LIMITS.email} characters.`);
      return;
    }
    if (!editCollege || !editMajor) {
      setEditError('Please select a university and major first.');
      return;
    }
    setEditSubmitting(true);
    try {
      await updateProfile(currentUserId, {
        name: editName.trim(),
        college: editCollege,
        major: editMajor,
        description: editDesc.trim().slice(0, FIELD_LIMITS.bio),
        whatsapp: editWhatsapp.trim().slice(0, FIELD_LIMITS.whatsapp),
        instagram: editInstagram.trim().slice(0, FIELD_LIMITS.instagram),
        email: normalizedEditEmail,
        personality_traits: editTraits,
      });
      setShowEditModal(false);
      const fresh = await fetchProfiles({ viewerId: currentUserId });
      setSwitcherList(fresh);
      setAllProfiles(fresh);
      pushToast('Profile Updated!', 'Your updated bio is now live in the directory.', 'violet');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setEditSubmitting(false);
    }
  }

  async function handleDeleteCurrentAccount() {
    if (!currentUserId) return;
    setDeletingAccount(true);
    setDeleteError('');
    try {
      const deletedId = currentUserId;
      await deleteProfile(deletedId);
      if (authUser && currentUser?.email === authUser.email) {
        await signOutSupabase();
        setAuthUser(null);
        setAuthToken(null);
      }
      const remaining = await fetchProfiles({});
      setSwitcherList(remaining);
      setAllProfiles(remaining);
      setShowDeleteModal(false);
      try {
        localStorage.removeItem('ruang_antara_uid');
      } catch {
        // ignore
      }
      setActiveProfile(null);
      setCurrentUserId('');
      setActiveTab('buddies');
      setGateTab('login');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete account');
    } finally {
      setDeletingAccount(false);
    }
  }

  async function handleScrapeNow() {
    setScraping(true);
    setScrapeInfo('');
    try {
      const res = await triggerScrape();
      setScrapeInfo(
        `Updated: ${res.totalEvents} events (${res.liveScrapedCount} scraped live from portals).`
      );
      const filtered = res.events.filter((e) => {
        if (eventCategory !== 'All' && e.category !== eventCategory) return false;
        if (eventScope !== 'All' && e.scope !== eventScope) return false;
        return true;
      });
      setEvents(prioritizeThumbnails(filtered));
      pushToast('Events Refreshed!', `${res.totalEvents} competitions & scholarships ready to browse.`, 'cool');
    } catch {
      setScrapeInfo('Failed to fetch latest data, showing cached list.');
      pushToast('Showing Cached Data', 'Portal connection is busy.', 'warn');
    } finally {
      setScraping(false);
    }
  }


  // Auth Gate: require Log In or Sign Up before entering the core website
  if (!currentUser) {
    return (
      <div className="auth-gate-shell">
        <div className="ambient-bg" aria-hidden="true">
          <div className="ambient-orb ambient-orb-1" />
          <div className="ambient-orb ambient-orb-2" />
          <div className="ambient-orb ambient-orb-3" />
        </div>
        <div className="grain-overlay" aria-hidden="true" />

        <div className="auth-gate-layout">
          {/* Left Editorial Showcase with Gist Sunset Gradient & 3-Layer Mountains */}
          <aside className="auth-showcase" aria-label="About Ruangantara">
            <svg
              className="auth-showcase-mountains"
              viewBox="0 0 400 300"
              preserveAspectRatio="xMidYMax slice"
              aria-hidden="true"
            >
              <defs>
                <filter id="b3" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.5" /></filter>
                <filter id="b2"><feGaussianBlur stdDeviation="2" /></filter>
                <filter id="b1"><feGaussianBlur stdDeviation=".9" /></filter>
                <filter id="bs" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9" /></filter>
                <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E77AB8" /><stop offset="1" stopColor="#FFA582" /></linearGradient>
                <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9B4FC4" /><stop offset="1" stopColor="#E0587A" /></linearGradient>
                <linearGradient id="g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4A2399" /><stop offset="1" stopColor="#7B2F95" /></linearGradient>
                <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFD9A8" stopOpacity="0" /><stop offset="1" stopColor="#FFD9A8" stopOpacity=".65" /></linearGradient>
              </defs>
              <circle cx="200" cy="120" r="44" fill="#FFE27A" filter="url(#bs)" opacity=".9" />
              <g filter="url(#b3)" opacity=".62">
                <path d="M-10 190 L50 138 L82 165 L128 102 L172 160 L218 118 L262 170 L312 110 L362 160 L410 132 V300 H-10Z" fill="url(#g1)" />
              </g>
              <rect y="150" width="400" height="60" fill="url(#mist)" />
              <g filter="url(#b2)" opacity=".8">
                <path d="M-10 232 L58 182 L100 208 L176 68 L256 208 L300 160 L346 196 L410 150 V300 H-10Z" fill="url(#g2)" />
                <path d="M176 68 L153 112 L167 106 L176 124 L187 104 L201 112Z" fill="#FFF1E2" opacity=".85" />
              </g>
              <rect y="190" width="400" height="60" fill="url(#mist)" opacity=".8" />
              <g filter="url(#b1)" opacity=".92">
                <path d="M-10 258 L70 208 L120 242 L190 188 L252 246 L322 202 L410 252 V300 H-10Z" fill="url(#g3)" />
              </g>
              <path d="M-10 272 Q100 252 200 266 T410 258 V300 H-10Z" fill="#0B6E6E" opacity=".85" filter="url(#b1)" />
            </svg>
            <div className="auth-showcase-top">
              <span className="editorial-pill">
                <Sparkles size={12} /> 5 Universities Connected
              </span>
            </div>
            <div className="auth-showcase-bottom">
              <h2 className="auth-showcase-headline">
                Competitions are better with the{' '}
                <span className="serif-italic">right team.</span>
              </h2>
              <p className="auth-showcase-copy">
                Find study partners across ITB, ITS, PENS, UNAIR, and Universitas Jember — with curated hackathon &amp; scholarship briefs.
              </p>
              <div className="auth-floating-notes">
                <div className="floating-note-card">
                  <Lock size={13} />
                  <span>WA &amp; IG contacts stay private until you approve</span>
                </div>
                <div className="floating-note-card">
                  <Compass size={13} />
                  <span>Auto-updated competitions &amp; scholarships</span>
                </div>
              </div>
            </div>
          </aside>

          <div className="auth-gate-card">
          <div className="auth-gate-brand">
            <div className="brand-mark">RA</div>
            <div style={{ flex: 1 }}>
              <h1 className="auth-gate-title">Ruangantara</h1>
              <p className="auth-gate-sub">
                Cross-Campus Study &amp; Competition Hub
              </p>
            </div>
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              title={theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>

          <div className="auth-mode-tabs">
            <button
              type="button"
              className={`auth-mode-tab ${gateTab === 'login' ? 'active' : ''}`}
              onClick={() => {
                setGateTab('login');
                setAuthError('');
                setFormError('');
              }}
            >
              Log In
            </button>
            <button
              type="button"
              className={`auth-mode-tab ${gateTab === 'signup' ? 'active' : ''}`}
              onClick={() => {
                setGateTab('signup');
                setAuthError('');
                setAuthMessage('');
                setFormError('');
              }}
            >
              Sign Up
            </button>
          </div>

          {gateTab === 'login' && (
            <>
              {authError && <div className="error-banner">{authError}</div>}
              {authMessage && <div className="info-banner">{authMessage}</div>}

              <form onSubmit={handlePasswordLogin}>
                <div className="form-group">
                  <div className="label-row">
                    <label className="form-label" htmlFor="gate-login-gmail">
                      Verified Gmail
                    </label>
                    <span className={charCounterClass(loginEmail.length, FIELD_LIMITS.email)}>
                      {loginEmail.length}/{FIELD_LIMITS.email}
                    </span>
                  </div>
                  <input
                    id="gate-login-gmail"
                    type="email"
                    className="form-control"
                    required
                    maxLength={FIELD_LIMITS.email}
                    placeholder="you@gmail.com"
                    value={loginEmail}
                    disabled={authLoading}
                    onChange={(e) => setLoginEmail(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <div className="label-row">
                    <label className="form-label" htmlFor="gate-login-password">
                      Password
                    </label>
                    <span className={charCounterClass(loginPassword.length, FIELD_LIMITS.passwordMax)}>
                      {loginPassword.length}/{FIELD_LIMITS.passwordMax}
                    </span>
                  </div>
                  <input
                    id="gate-login-password"
                    type="password"
                    className="form-control"
                    required
                    minLength={FIELD_LIMITS.passwordMin}
                    maxLength={FIELD_LIMITS.passwordMax}
                    placeholder={`Enter your password (${FIELD_LIMITS.passwordMin}–${FIELD_LIMITS.passwordMax} chars)`}
                    value={loginPassword}
                    disabled={authLoading}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  style={{ width: '100%', padding: '11px 16px', marginTop: 4 }}
                  disabled={authLoading || !loginEmail.trim() || !loginPassword}
                >
                  {authLoading ? 'Verifying...' : 'Log In to Ruangantara'}
                </button>
              </form>

              {isSupabaseAuthEnabled && (
                <>
                  <div className="or-divider">
                    <span>or sign in with Google</span>
                  </div>
                  <button
                    type="button"
                    className="btn-google btn-google-lg"
                    disabled={authLoading}
                    onClick={handleGoogleLogin}
                  >
                    <GoogleMark />
                    <span>Continue with Google (Gmail)</span>
                  </button>
                </>
              )}
            </>
          )}

          {gateTab === 'signup' && (
            <>
              {formError && <div className="error-banner">{formError}</div>}

              <form onSubmit={handleCreateBiodata}>
                <div className="form-group">
                  <div className="label-row">
                    <label className="form-label" htmlFor="gate-name">
                      Full Name
                    </label>
                    <span className={charCounterClass(formName.length, FIELD_LIMITS.name)}>
                      {formName.length}/{FIELD_LIMITS.name}
                    </span>
                  </div>
                  <input
                    id="gate-name"
                    className="form-control"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.name}
                    placeholder="e.g. Sarah Wijaya"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <div className="label-row">
                      <label className="form-label" htmlFor="gate-email">
                        Email Gmail
                      </label>
                      <span className={charCounterClass((authUser?.email || formEmail).length, FIELD_LIMITS.email)}>
                        {(authUser?.email || formEmail).length}/{FIELD_LIMITS.email}
                      </span>
                    </div>
                    <input
                      id="gate-email"
                      className="form-control"
                      type="email"
                      required
                      maxLength={FIELD_LIMITS.email}
                      placeholder="name@gmail.com"
                      disabled={Boolean(authUser?.email)}
                      value={authUser?.email || formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                    />
                  </div>
                  {!authToken && (
                    <div className="form-group" style={{ flex: 1 }}>
                      <div className="label-row">
                        <label className="form-label" htmlFor="gate-password">
                          Password <span className="form-optional">({FIELD_LIMITS.passwordMin}–{FIELD_LIMITS.passwordMax})</span>
                        </label>
                        <span className={charCounterClass(formPassword.length, FIELD_LIMITS.passwordMax)}>
                          {formPassword.length}/{FIELD_LIMITS.passwordMax}
                        </span>
                      </div>
                      <input
                        id="gate-password"
                        className="form-control"
                        type="password"
                        required
                        minLength={FIELD_LIMITS.passwordMin}
                        maxLength={FIELD_LIMITS.passwordMax}
                        placeholder={`${FIELD_LIMITS.passwordMin}–${FIELD_LIMITS.passwordMax} characters`}
                        value={formPassword}
                        onChange={(e) => setFormPassword(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="gate-college">
                      University
                    </label>
                    <select
                      id="gate-college"
                      className="form-control"
                      required
                      value={formCollege}
                      onChange={(e) => {
                        setFormCollege(e.target.value as College | '');
                        setFormMajor('');
                      }}
                    >
                      <option value="">— Select university —</option>
                      {colleges.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="gate-major">
                      Major
                    </label>
                    <select
                      id="gate-major"
                      className="form-control"
                      required
                      disabled={!formCollege}
                      value={formMajor}
                      onChange={(e) => setFormMajor(e.target.value)}
                    >
                      <option value="">
                        {formCollege ? '— Select major —' : '— Select university first —'}
                      </option>
                      {availableFormMajors.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <div className="label-row">
                    <label className="form-label">
                      Personality Traits <span className="form-optional">(Select 1 or more)</span>
                    </label>
                    <span className="char-counter">{formTraits.length} selected</span>
                  </div>
                  <div className="trait-checklist-grid" role="group" aria-label="Personality Traits">
                    {PERSONALITY_TRAITS.map((trait) => {
                      const checked = formTraits.includes(trait.id);
                      return (
                        <label
                          key={trait.id}
                          className={`trait-check-card ${checked ? 'is-selected' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTrait(formTraits, setFormTraits, trait.id)}
                          />
                          <span>
                            <span className="trait-check-label">{trait.label}</span>
                            <span className="trait-check-hint">{trait.hint}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group">
                  <div className="label-row">
                    <label className="form-label" htmlFor="gate-desc">
                      Description <span className="form-optional">(Optional)</span>
                    </label>
                    <span className={charCounterClass(formDesc.length, FIELD_LIMITS.bio)}>
                      {formDesc.length}/{FIELD_LIMITS.bio}
                    </span>
                  </div>
                  <textarea
                    id="gate-desc"
                    className="form-control"
                    rows={2}
                    maxLength={FIELD_LIMITS.bio}
                    placeholder="Your skills, study topics, or character (optional)..."
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <div className="label-row">
                      <label className="form-label" htmlFor="gate-wa">
                        WhatsApp <span className="form-optional">(Digits only)</span>
                      </label>
                      <span className={charCounterClass(formWhatsapp.length, FIELD_LIMITS.whatsapp)}>
                        {formWhatsapp.length}/{FIELD_LIMITS.whatsapp}
                      </span>
                    </div>
                    <input
                      id="gate-wa"
                      className="form-control"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={FIELD_LIMITS.whatsapp}
                      placeholder="089234567890"
                      value={formWhatsapp}
                      onChange={(e) =>
                        setFormWhatsapp(sanitizeDigitsOnly(e.target.value).slice(0, FIELD_LIMITS.whatsapp))
                      }
                    />
                    {formWhatsapp && (
                      <div className="wa-preview-tag">
                        Format: <strong>{formatWhatsAppPreview(formWhatsapp)}</strong>
                      </div>
                    )}
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <div className="label-row">
                      <label className="form-label" htmlFor="gate-ig">
                        Instagram <span className="form-optional">(Private)</span>
                      </label>
                      <span className={charCounterClass(formInstagram.length, FIELD_LIMITS.instagram)}>
                        {formInstagram.length}/{FIELD_LIMITS.instagram}
                      </span>
                    </div>
                    <input
                      id="gate-ig"
                      className="form-control"
                      type="text"
                      maxLength={FIELD_LIMITS.instagram}
                      placeholder="@username"
                      value={formInstagram}
                      onChange={(e) => setFormInstagram(e.target.value)}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={submitting}
                  style={{ width: '100%', padding: '11px 16px', marginTop: 4 }}
                >
                  {submitting ? 'Signing up...' : 'Sign Up & Enter Ruangantara'}
                </button>
              </form>
            </>
          )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="ambient-bg" aria-hidden="true">
        <div className="ambient-orb ambient-orb-1" />
        <div className="ambient-orb ambient-orb-2" />
        <div className="ambient-orb ambient-orb-3" />
      </div>
      <div className="grain-overlay" aria-hidden="true" />

      {/* Cute Floating Toast Pop-Ups */}
      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite" aria-atomic="true">
          {toasts.map((t) => (
            <div key={t.id} className={`cute-toast tone-${t.tone ?? 'violet'}`}>
              <div className="cute-toast-icon">
                {t.tone === 'cool' ? <Sparkles size={15} /> : <Heart size={15} />}
              </div>
              <div className="cute-toast-body">
                <div className="cute-toast-title">{t.title}</div>
                {t.desc && <div className="cute-toast-desc">{t.desc}</div>}
              </div>
              <button
                type="button"
                className="cute-toast-close"
                aria-label="Close notification"
                onClick={() => dismissToast(t.id)}
              >
                <X size={13} />
              </button>
              <div className="cute-toast-bar" />
            </div>
          ))}
        </div>
      )}

      {/* Minimal Architectural Header — strictly clean, zero inline nav tabs */}
      <header className="top-header">
        <div className="header-inner">
          <div className="brand-wrap">
            <div className="brand-mark">RA</div>
            <div>
              <div className="brand-name">Ruangantara</div>
              <div className="brand-sub">Cross-Campus Study &amp; Competition Directory</div>
            </div>
          </div>

          <div className="header-right">
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              title={theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <div className="account-menu-wrap" ref={accountMenuRef}>
              <button
                type="button"
                className="account-pill"
                aria-label="Switch Account or Login"
                aria-expanded={showAccountMenu}
                onClick={() => setShowAccountMenu((prev) => !prev)}
              >
                <div
                  className="avatar-sm"
                  style={{ background: currentUser?.avatar_color ?? '#6B3BD8' }}
                >
                  {currentUser ? initials(currentUser.name) : '?'}
                </div>
                <span className="account-pill-label">
                  {currentUser ? currentUser.name : 'Sign In'}
                </span>
                {currentUser?.is_gmail_verified && (
                  <BadgeCheck size={14} color="currentColor" style={{ color: 'var(--accent)' }} aria-label="Gmail account connected" />
                )}
                <ChevronDown size={14} style={{ color: 'var(--ink-muted)' }} />
              </button>

              {showAccountMenu && (
                <div className="account-dropdown" role="menu">
                  <div className="auth-session-pill">
                    <Mail size={13} style={{ color: 'var(--accent)' }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="auth-session-label">Active Account</div>
                      <div className="auth-session-email">
                        {currentUser.email || authUser?.email || currentUser.name}
                      </div>
                    </div>
                  </div>

                  <div className="account-actions-stack">
                    <button
                      type="button"
                      className="btn-soft"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setShowAccountMenu(false);
                        setActiveTab('profile');
                      }}
                    >
                      <User size={13} />
                      <span>My Profile</span>
                    </button>

                    <button
                      type="button"
                      className="btn-ink"
                      style={{ width: '100%' }}
                      onClick={handleSignOut}
                    >
                      <LogOut size={13} />
                      <span>Sign Out</span>
                    </button>

                    <button
                      type="button"
                      className="btn-danger"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setShowAccountMenu(false);
                        setDeleteError('');
                        setShowDeleteModal(true);
                      }}
                    >
                      <Trash2 size={13} />
                      <span>Delete Account</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">
        {!currentUser && (
          <section className="onboarding-strip">
            <div className="onboarding-copy">
              <div className="eyebrow">Full Access</div>
              <h2 className="onboarding-title">Sign in to start collaborating</h2>
              <p className="onboarding-sub">
                Connect your Gmail via Supabase or create a student profile to start networking.
              </p>
            </div>
            <div className="onboarding-actions">
              <button className="btn-google" onClick={() => setShowAuthModal(true)}>
                <GoogleMark /> Sign in with Gmail
              </button>
              <button className="btn-primary" onClick={() => setShowBiodataModal(true)}>
                <Plus size={14} /> Create Profile
              </button>
            </div>
          </section>
        )}

        {/* TAB 1: BUDDIES */}
        <div key={activeTab} className="tab-stage">
        {activeTab === 'buddies' && (
          <>
            {/* Editorial Asymmetric Hero Banner */}
            <section className="editorial-hero">
              <div className="editorial-hero-copy">
                <div className="eyebrow">Academic Network</div>
                <h1 className="editorial-hero-title">
                  Find Study <span className="serif-italic">Partners</span> &amp; Competition Teams
                </h1>
                <p className="editorial-hero-sub">
                  Exchange skills with curated students from ITB, ITS, PENS, UNAIR, and Universitas Jember.
                </p>
                <div className="editorial-hero-stats">
                  <div className="hero-stat-pill">
                    {visibleBuddies.length > 0 && (
                      <div className="avatar-stack" aria-hidden="true">
                        {visibleBuddies.slice(0, 4).map((b) => (
                          <span
                            key={b.id}
                            className="avatar-stack-item"
                            style={{ background: b.avatar_color }}
                          >
                            {initials(b.name)}
                          </span>
                        ))}
                      </div>
                    )}
                    <span>{visibleBuddies.length} Buddies Available</span>
                  </div>
                  <button
                    type="button"
                    className="hero-stat-pill is-interactive"
                    onClick={() => setActiveTab('news')}
                  >
                    <Compass size={13} /> View {events.length || ''} Events
                  </button>
                </div>
              </div>
              <div className="editorial-hero-media">
                <img
                  src="/images/students-collab.jpg"
                  alt="Students collaborating together"
                  className="editorial-hero-img"
                />
                <div className="photo-tint-violet" aria-hidden="true" />
                <div className="editorial-hero-vignette" />
                <div className="media-sticker">
                  <Sparkles size={12} /> Across 5 Universities
                </div>
              </div>
            </section>

            {/* Recommended Buddies Section (Top Priority by Compatibility + Same Major) */}
            {currentUser && recommendedBuddies.length > 0 && (
              <section className="recommended-section" aria-label="Recommended Study Buddies">
                <div className="recommended-head">
                  <div>
                    <h2 className="recommended-title">
                      <Sparkles size={18} /> Recommended for You
                    </h2>
                    <p className="recommended-sub">
                      Ranked by personality synergy &amp; same-major bonus (+15 pts even across campuses).
                    </p>
                  </div>
                </div>
                <div className="cards-grid">
                  {recommendedBuddies.map((buddy) => {
                    const compat = compatibilityByBuddyId.get(buddy.id);
                    const traits = Array.isArray(buddy.personality_traits) ? buddy.personality_traits : [];
                    return (
                      <article key={`rec-${buddy.id}`} className="buddy-card">
                        <div className="buddy-card-body">
                          <div className="buddy-head">
                            <div className="avatar-wrap">
                              <div className="avatar-md" style={{ background: buddy.avatar_color }}>
                                {initials(buddy.name)}
                              </div>
                              <span className="avatar-status-dot" title="Ready to collaborate" />
                            </div>
                            <div className="buddy-identity">
                              <div className="buddy-name-row">
                                <span className="buddy-name">{buddy.name}</span>
                                {compat && compat.score > 0 && (
                                  <span className="match-score-pill">
                                    +{compat.score} pts Match
                                  </span>
                                )}
                              </div>
                              <div className="buddy-affiliation">
                                <span className={`campus-sticker campus-${shortCollegeLabel(buddy.college)}`}>
                                  {shortCollegeLabel(buddy.college)}
                                </span>
                                <span className="buddy-major-text">{buddy.major}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="buddy-peek-btn"
                              onClick={() => setPreviewBuddy(buddy)}
                              aria-label={`Preview ${buddy.name}'s profile`}
                            >
                              <Eye size={12} /> Preview
                            </button>
                          </div>

                          {compat && compat.reasons.length > 0 && (
                            <div className="match-reasons-row">
                              {compat.reasons.map((reason) => (
                                <span key={reason} className="match-reason-pill">
                                  {reason}
                                </span>
                              ))}
                            </div>
                          )}

                          {traits.length > 0 && (
                            <div className="trait-pill-list">
                              {traits.map((t) => (
                                <span key={t} className="trait-pill">
                                  {getTraitLabel(t)}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="buddy-card-foot">
                          {buddy.friend_status === 'none' && (
                            <div className="foot-row">
                              <button
                                className="btn-primary"
                                onClick={() => handleSendRequest(buddy.id)}
                              >
                                <UserPlus size={13} /> Add Buddy
                              </button>
                              <span className="contact-locked">
                                <Lock size={11} /> Private contact
                              </span>
                            </div>
                          )}
                          {buddy.friend_status === 'pending_sent' && (
                            <div className="foot-row">
                              <span className="status-tag pending">Pending Approval</span>
                            </div>
                          )}
                          {buddy.friend_status === 'pending_received' && buddy.friend_request_id && (
                            <div className="foot-row">
                              <button
                                className="btn-primary"
                                onClick={() => handleRespondRequest(buddy.friend_request_id!, 'accepted')}
                              >
                                <Check size={13} /> Accept Request
                              </button>
                            </div>
                          )}
                          {buddy.friend_status === 'accepted' && (
                            <div className="foot-row">
                              <span className="status-tag" style={{ background: 'var(--teal)', color: '#fff' }}>
                                <Unlock size={11} /> Connected
                              </span>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Unified Search + 1-Click Campus Chips + Major Filter */}
            <div className="filter-panel">
              <div className="search-row">
                <Search size={16} style={{ color: 'var(--ink-muted)' }} />
                <input
                  type="text"
                  placeholder="Search name, skills (React, Python, Figma), or study style..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="clear-search-btn"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* 1-Click Campus Quick Filter Chips */}
              <div className="campus-chips-row" role="group" aria-label="Quick campus filter">
                <button
                  type="button"
                  className={`campus-filter-chip ${filterCollege === '' ? 'active' : ''}`}
                  onClick={() => {
                    setFilterCollege('');
                    setFilterMajor('');
                  }}
                >
                  All Universities
                </button>
                {colleges.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`campus-filter-chip ${filterCollege === c ? 'active' : ''}`}
                    onClick={() => {
                      setFilterCollege(filterCollege === c ? '' : c);
                      setFilterMajor('');
                    }}
                  >
                    {shortCollegeLabel(c)}
                  </button>
                ))}
                {(filterCollege || filterMajor || searchQuery) && (
                  <button
                    type="button"
                    className="campus-filter-chip is-reset"
                    onClick={() => {
                      setFilterCollege('');
                      setFilterMajor('');
                      setSearchQuery('');
                    }}
                  >
                    <X size={11} /> Reset
                  </button>
                )}
              </div>

              <div className="filter-row-below">
                <div className="select-wrap">
                  <label className="select-caption" htmlFor="filter-college">
                    University
                  </label>
                  <select
                    id="filter-college"
                    aria-label="Filter by University"
                    className="select-field"
                    value={filterCollege}
                    onChange={(e) => {
                      setFilterCollege(e.target.value);
                      setFilterMajor('');
                    }}
                  >
                    <option value="">All 5 Universities</option>
                    {colleges.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="select-wrap">
                  <label className="select-caption" htmlFor="filter-major">
                    Major
                  </label>
                  <select
                    id="filter-major"
                    aria-label="Filter by Major"
                    className="select-field"
                    value={filterMajor}
                    disabled={!filterCollege}
                    onChange={(e) => setFilterMajor(e.target.value)}
                  >
                    <option value="">
                      {filterCollege ? 'All Majors' : 'Select university first'}
                    </option>
                    {availableFilterMajors.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {visibleBuddies.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon-frame">
                  <Users size={20} strokeWidth={1.75} />
                </div>
                <p className="empty-title">No matching profiles found</p>
                <p className="empty-sub">
                  Adjust the university, major, or keyword filters above.
                </p>
              </div>
            ) : (
              <div className="cards-grid">
                {sortedVisibleBuddies.map((buddy, idx) => {
                  const isEmptyDesc =
                    buddy.description === 'this user doesnt have any description yet';
                  const parsedBio = parseBuddyDescription(buddy.description);
                  const compat = compatibilityByBuddyId.get(buddy.id);
                  const traits = Array.isArray(buddy.personality_traits) ? buddy.personality_traits : [];

  return (
                    <article
                      key={buddy.id}
                      className="buddy-card"
                      style={{ '--stagger': idx } as React.CSSProperties}
                    >
                      <div className="buddy-card-body">
                        <div className="buddy-head">
                          <div className="avatar-wrap">
                            <div
                              className="avatar-md"
                              style={{ background: buddy.avatar_color }}
                            >
                              {initials(buddy.name)}
                            </div>
                            <span className="avatar-status-dot" title="Ready to collaborate" />
                          </div>
                          <div className="buddy-identity">
                            <div className="buddy-name-row">
                              <span className="buddy-name">{buddy.name}</span>
                              {buddy.is_gmail_verified && (
                                <span className="verified-chip" title="Gmail Verified">
                                  <BadgeCheck size={12} /> Gmail
                                </span>
                              )}
                              {compat && compat.score > 0 && (
                                <span className="match-score-pill">+{compat.score} pts</span>
                              )}
                            </div>
                            <div className="buddy-affiliation">
                              <span className={`campus-sticker campus-${shortCollegeLabel(buddy.college)}`}>
                                {shortCollegeLabel(buddy.college)}
                              </span>
                              <span className="buddy-major-text">{buddy.major}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="buddy-peek-btn"
                            onClick={() => setPreviewBuddy(buddy)}
                            aria-label={`Preview ${buddy.name}'s profile`}
                          >
                            <Eye size={12} /> Preview
                          </button>
                        </div>

                        {isEmptyDesc ? (
                          <p className="buddy-desc is-empty">{buddy.description}</p>
                        ) : parsedBio.isStructured ? (
                          <div className="buddy-bio-structured">
                            {parsedBio.mastered.length > 0 && (
                              <div className="bio-skill-group">
                                <span className="bio-micro-label">Mastered</span>
                                <div className="skill-pill-list">
                                  {parsedBio.mastered.slice(0, 4).map((skill) => (
                                    <span key={skill} className="skill-pill is-strength">
                                      {skill}
                                    </span>
                                  ))}
                                  {parsedBio.mastered.length > 4 && (
                                    <span className="skill-pill is-more">
                                      +{parsedBio.mastered.length - 4}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                            {parsedBio.learning && (
                              <div className="bio-goal-row">
                                <span className="bio-micro-label is-goal">Wants to Learn</span>
                                <span className="bio-goal-text">{parsedBio.learning}</span>
                              </div>
                            )}
                            {parsedBio.character && (
                              <p className="bio-character-quote">“{parsedBio.character}”</p>
                            )}
                          </div>
                        ) : (
                          <p className="buddy-desc">{buddy.description}</p>
                        )}

                        {traits.length > 0 && (
                          <div className="trait-pill-list">
                            {traits.map((t) => (
                              <span key={t} className="trait-pill">
                                {getTraitLabel(t)}
                              </span>
                            ))}
                          </div>
                        )}

                        {compat && (compat.reasons.length > 0 || compat.warnings.length > 0) && (
                          <div className="match-reasons-row">
                            {compat.reasons.map((r) => (
                              <span key={r} className="match-reason-pill">{r}</span>
                            ))}
                            {compat.warnings.map((w) => (
                              <span key={w} className="match-reason-pill is-warn">{w}</span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="buddy-card-foot">
                        {buddy.friend_status === 'none' && (
                          <div className="foot-row">
                            <button
                              className="btn-primary"
                              disabled={!currentUserId}
                              onClick={() => handleSendRequest(buddy.id)}
                            >
                              <UserPlus size={13} /> Add Buddy
                            </button>
                            <span className="contact-locked">
                              <Lock size={11} /> Private contact
                            </span>
                          </div>
                        )}

                        {buddy.friend_status === 'pending_sent' && (
                          <div className="foot-row">
                            <span className="status-tag pending">Pending Approval</span>
                            <span className="contact-locked">
                              <Lock size={11} /> Private contact
                            </span>
                          </div>
                        )}

                        {buddy.friend_status === 'pending_received' &&
                          buddy.friend_request_id && (
                            <div className="foot-row">
                              <button
                                className="btn-primary"
                                onClick={() =>
                                  handleRespondRequest(buddy.friend_request_id!, 'accepted')
                                }
                              >
                                <Check size={13} /> Accept Request
                              </button>
                            </div>
                          )}

                        {buddy.friend_status === 'accepted' && (
                          <div className="contact-box">
                            <div className="contact-box-head">
                              <Unlock size={12} /> Connected · Contacts Unlocked
                            </div>
                            {buddy.whatsapp && (
                              <div className="contact-line">
                                <span className="contact-key">WhatsApp</span>
                                <span className="contact-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                  {buddy.whatsapp}
                                  <button
                                    type="button"
                                    className="copy-mini-btn"
                                    onClick={() => handleCopyText('WhatsApp', buddy.whatsapp!)}
                                    aria-label={`Copy WhatsApp ${buddy.name}`}
                                  >
                                    <Copy size={11} /> Copy
                                  </button>
                                </span>
                              </div>
                            )}
                            {buddy.instagram && (
                              <div className="contact-line">
                                <span className="contact-key">Instagram</span>
                                <span className="contact-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                  {buddy.instagram}
                                  <button
                                    type="button"
                                    className="copy-mini-btn"
                                    onClick={() => handleCopyText('Instagram', buddy.instagram!)}
                                    aria-label={`Copy Instagram ${buddy.name}`}
                                  >
                                    <Copy size={11} /> Copy
                                  </button>
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* TAB 2: NEWS & LOMBA */}
        {activeTab === 'news' && (() => {
          const activeSpotlight =
            spotlightEvents.length > 0
              ? spotlightEvents[spotlightIndex % spotlightEvents.length]
              : events[0];
          const hasCarousel = spotlightEvents.length > 1;
          const goPrev = (e: React.MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (!hasCarousel) return;
            setSpotlightIndex((prev) => (prev - 1 + spotlightEvents.length) % spotlightEvents.length);
          };
          const goNext = (e: React.MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (!hasCarousel) return;
            setSpotlightIndex((prev) => (prev + 1) % spotlightEvents.length);
          };

          return (
          <>
            <section className="lomba-spotlight">
              <div
                className="lomba-spotlight-media"
                onMouseEnter={() => setSpotlightPaused(true)}
                onMouseLeave={() => setSpotlightPaused(false)}
                onTouchStart={(e) => {
                  spotlightTouchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (spotlightTouchStartX.current === null || !hasCarousel) return;
                  const endX = e.changedTouches[0]?.clientX ?? spotlightTouchStartX.current;
                  const diff = endX - spotlightTouchStartX.current;
                  spotlightTouchStartX.current = null;
                  if (Math.abs(diff) > 36) {
                    if (diff < 0) {
                      setSpotlightIndex((prev) => (prev + 1) % spotlightEvents.length);
                    } else {
                      setSpotlightIndex((prev) => (prev - 1 + spotlightEvents.length) % spotlightEvents.length);
                    }
                  }
                }}
              >
                {activeSpotlight ? (
                  <a
                    href={activeSpotlight.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="spotlight-slide-link"
                    title={`Buka ${activeSpotlight.title}`}
                  >
                    <img
                      key={activeSpotlight.id}
                      src={activeSpotlight.thumbnail_url || '/images/night-hackathon.jpg'}
                      alt={activeSpotlight.title}
                      className="lomba-spotlight-img spotlight-fade-img"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = '/images/night-hackathon.jpg';
                      }}
                    />
                    <div className="photo-tint-indigo" aria-hidden="true" />
                    <div className="editorial-hero-vignette" />
                    <div className="media-sticker spotlight-top-badge">
                      <Sparkles size={12} />
                      <span>
                        {spotlightEvents.length > 0
                          ? `Spotlight ${(spotlightIndex % spotlightEvents.length) + 1}/${spotlightEvents.length}`
                          : 'Auto-Curated'}
                      </span>
                    </div>
                    <div className="spotlight-caption">
                      <span className="spotlight-caption-title">{activeSpotlight.title}</span>
                      <span className="spotlight-caption-cta">
                        Open Website <ExternalLink size={11} />
                      </span>
                    </div>
                  </a>
                ) : (
                  <>
                    <img
                      src="/images/night-hackathon.jpg"
                      alt="Event Spotlight"
                      className="lomba-spotlight-img"
                    />
                    <div className="photo-tint-indigo" aria-hidden="true" />
                    <div className="editorial-hero-vignette" />
                    <div className="media-sticker">
                      <Sparkles size={12} /> Auto-Curated
                    </div>
                  </>
                )}

                {hasCarousel && (
                  <>
                    <button
                      type="button"
                      className="spotlight-nav-btn prev"
                      onClick={goPrev}
                      aria-label="Previous event"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      className="spotlight-nav-btn next"
                      onClick={goNext}
                      aria-label="Next event"
                    >
                      <ChevronRight size={16} />
                    </button>
                    <div className="spotlight-dots" role="tablist" aria-label="Select spotlight event">
                      {spotlightEvents.map((ev, idx) => (
                        <button
                          key={ev.id}
                          type="button"
                          role="tab"
                          aria-selected={idx === spotlightIndex % spotlightEvents.length}
                          aria-label={`Spotlight ${idx + 1}: ${ev.title}`}
                          className={`spotlight-dot ${idx === spotlightIndex % spotlightEvents.length ? 'active' : ''}`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSpotlightIndex(idx);
                          }}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="lomba-spotlight-body">
                <div className="eyebrow">Curated Events</div>
                <h1 className="editorial-hero-title">
                  Competitions, <span className="serif-italic">Hackathons</span> &amp; Scholarships
                </h1>
                <p className="editorial-hero-sub">
                  {activeSpotlight
                    ? `Spotlight: ${activeSpotlight.title} (${activeSpotlight.registration_date}).`
                    : 'Auto-updated Indonesian competitions, hackathons, and scholarship programs.'}
                </p>
                <div className="lomba-spotlight-actions">
                  <button
                    className="btn-soft"
                    onClick={handleScrapeNow}
                    disabled={scraping}
                  >
                    <RefreshCw size={13} className={scraping ? 'spin' : ''} />
                    {scraping ? 'Refreshing...' : 'Refresh Data'}
                  </button>
                  {activeSpotlight && (
                    <a
                      href={activeSpotlight.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary"
                      style={{ textDecoration: 'none' }}
                    >
                      <span>Open Spotlight</span>
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              </div>
            </section>

            {scrapeInfo && <div className="info-banner">{scrapeInfo}</div>}

            <div className="news-toolbar">
              <div className="segmented-tabs" role="tablist" aria-label="Category Filter">
                {[
                  { value: 'All', label: 'All' },
                  { value: 'Competition', label: 'Competition' },
                  { value: 'Hackathon', label: 'Hackathon' },
                  { value: 'Bootcamp', label: 'Bootcamp' },
                  { value: 'Scholarship', label: 'Scholarship' },
                ].map((cat) => (
                  <button
                    key={cat.value}
                    role="tab"
                    aria-selected={eventCategory === cat.value}
                    className={`seg-tab ${eventCategory === cat.value ? 'active' : ''}`}
                    onClick={() => setEventCategory(cat.value)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="scope-switch" role="group" aria-label="Scope Filter">
                {(
                  [
                    { value: 'All', label: 'All Scopes' },
                    { value: 'National', label: 'National' },
                    { value: 'International', label: 'International' },
                  ] as const
                ).map((sc) => (
                  <button
                    key={sc.value}
                    className={`scope-btn ${eventScope === sc.value ? 'active' : ''}`}
                    onClick={() => setEventScope(sc.value)}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            {events.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon-frame">
                  <BookOpen size={20} strokeWidth={1.75} />
                </div>
                <p className="empty-title">No events in this category</p>
                <p className="empty-sub">Try changing the category or scope filter.</p>
              </div>
            ) : (
              <div className="cards-grid events-grid">
                {events.map((ev, idx) => {
                  const isOpen = expandedEventId === ev.id;

                  return (
                    <div
                      key={ev.id}
                      className={`event-card ${isOpen ? 'is-open' : ''}`}
                      style={{ '--stagger': idx } as React.CSSProperties}
                    >
                      <button
                        className="event-summary-btn"
                        onClick={() => setExpandedEventId(isOpen ? null : ev.id)}
                        aria-expanded={isOpen}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="event-meta-top">
                            <span className={`event-cat cat-${ev.category}`}>
                              {ev.category}
                            </span>
                            <span className="dot-sep">·</span>
                            <span className="event-scope-text">
                              {ev.scope}
                            </span>
                          </div>
                          <div className="event-title">{ev.title}</div>
                          <div className="event-source-sub">{ev.source_name}</div>
                        </div>
                        <span className="event-chevron">
                          {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="event-drawer">
                          <dl className="event-dl">
                            <div className="event-dl-row">
                              <dt>Registration</dt>
                              <dd>{ev.registration_date}</dd>
                            </div>
                            <div className="event-dl-row">
                              <dt>Fee</dt>
                              <dd>{ev.is_free ? 'Free' : ev.price}</dd>
                            </div>
                            <div className="event-dl-row">
                              <dt>Format</dt>
                              <dd>
                                {ev.mode === 'Online'
                                  ? 'Online'
                                  : `In-Person — ${ev.location_detail}`}
                              </dd>
                            </div>
                          </dl>

                          <a
                            href={ev.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="event-source-link"
                          >
                            <span>Open Official Portal</span>
                            <ExternalLink size={13} />
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
          );
        })()}

        {/* TAB 3: FRIEND REQUESTS */}
        {activeTab === 'requests' && (
          <>
            <div className="page-header">
              <div>
                <div className="eyebrow">Connections</div>
                <h1 className="page-title">Friend Requests</h1>
                <p className="page-subtitle">
                  Accept requests to unlock WhatsApp and Instagram contact details.
                </p>
              </div>
            </div>

            {requests.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon-frame">
                  <Bell size={20} strokeWidth={1.75} />
                </div>
                <p className="empty-title">No friend requests yet</p>
                <p className="empty-sub">
                  Send requests from the Buddies tab, or switch accounts in the top-right menu.
                </p>
              </div>
            ) : (
              <div className="cards-grid">
                {requests.map((req) => (
                  <div key={req.id} className="buddy-card">
                    <div className="buddy-card-body">
                      <div className="buddy-head">
                        <div
                          className="avatar-md"
                          style={{
                            background: req.other_profile?.avatar_color ?? '#6B3BD8',
                          }}
                        >
                          {req.other_profile ? initials(req.other_profile.name) : '?'}
                        </div>
                        <div className="buddy-identity">
                          <div className="buddy-name-row">
                            <span className="buddy-name">
                              {req.other_profile?.name ?? 'Student'}
                            </span>
                            <span
                              className={`dir-badge ${
                                req.direction === 'incoming' ? 'in' : 'out'
                              }`}
                            >
                              {req.direction === 'incoming' ? 'Incoming' : 'Sent'}
                            </span>
                          </div>
                          <div className="buddy-affiliation">
                            <span className="campus-label">
                              {req.other_profile?.college}
                            </span>
                            <span className="dot-sep">·</span>
                            <span>{req.other_profile?.major}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="buddy-card-foot">
                      {req.status === 'pending' && req.direction === 'incoming' && (
                        <div className="foot-row">
                          <button
                            className="btn-primary"
                            onClick={() => handleRespondRequest(req.id, 'accepted')}
                          >
                            <Check size={13} /> Accept
                          </button>
                          <button
                            className="btn-soft"
                            onClick={() => handleRespondRequest(req.id, 'declined')}
                          >
                            <X size={13} /> Decline
                          </button>
                        </div>
                      )}

                      {req.status === 'pending' && req.direction === 'outgoing' && (
                        <span className="status-tag pending">Awaiting approval</span>
                      )}

                      {req.status === 'accepted' && req.other_profile && (
                        <div className="contact-box">
                          <div className="contact-box-head">
                            <Unlock size={12} /> Friends · Contacts Unlocked
                          </div>
                          {req.other_profile.whatsapp && (
                            <div className="contact-line">
                              <span className="contact-key">WhatsApp</span>
                              <span className="contact-val">
                                {req.other_profile.whatsapp}
                              </span>
                            </div>
                          )}
                          {req.other_profile.instagram && (
                            <div className="contact-line">
                              <span className="contact-key">Instagram</span>
                              <span className="contact-val">
                                {req.other_profile.instagram}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {req.status === 'declined' && (
                        <span className="status-tag declined">Declined</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 4: PROFILE */}
        {activeTab === 'profile' && currentUser && (
          <div className="profile-sheet">
            <div className="profile-cover-banner">
              <div className="profile-cover-scrim" />
              <span className={`campus-sticker campus-${shortCollegeLabel(currentUser.college)} profile-cover-badge`}>
                {currentUser.college}
              </span>
            </div>
            <div className="profile-hero">
              <div
                className="avatar-lg"
                style={{ background: currentUser.avatar_color }}
              >
                {initials(currentUser.name)}
              </div>
              <div className="profile-hero-info">
                <div className="profile-name-row">
                  <h2 className="profile-name">{currentUser.name}</h2>
                  {currentUser.is_gmail_verified && (
                    <span className="verified-chip">
                      <BadgeCheck size={12} /> Gmail Connected
                    </span>
                  )}
                </div>
                <div className="profile-affiliation">
                  <strong>{currentUser.college}</strong>
                  <span className="dot-sep">·</span>
                  <span>{currentUser.major}</span>
                </div>
                {currentUser.email && (
                  <div className="profile-email-line">
                    <Mail size={12} />
                    <span>{currentUser.email}</span>
                  </div>
                )}
              </div>
              <button className="btn-ink" onClick={openEditModal}>
                <Edit3 size={13} /> Edit Profile
              </button>
            </div>

            <div className="profile-grid">
              <section className="profile-block">
                <h3 className="block-title">About &amp; Study Style</h3>
                <p
                  className={`block-text ${
                    currentUser.description === 'this user doesnt have any description yet'
                      ? 'is-empty'
                      : ''
                  }`}
                >
                  {currentUser.description}
                </p>
                {Array.isArray(currentUser.personality_traits) &&
                  currentUser.personality_traits.length > 0 && (
                    <div className="trait-pill-list" style={{ marginTop: 12 }}>
                      {currentUser.personality_traits.map((t) => (
                        <span key={t} className="trait-pill">
                          {getTraitLabel(t)}
                        </span>
                      ))}
                    </div>
                  )}
              </section>

              <section className="profile-block">
                <h3 className="block-title">
                  <Lock size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
                  Private Contacts
                </h3>
                <p className="block-note">
                  Only visible to friends whose requests you have accepted.
                </p>
                <div className="contact-lines">
                  <div className="contact-line">
                    <span className="contact-key">WhatsApp</span>
                    <span className="contact-val">
                      {currentUser.whatsapp || '—'}
                    </span>
                  </div>
                  <div className="contact-line">
                    <span className="contact-key">Instagram</span>
                    <span className="contact-val">
                      {currentUser.instagram || '—'}
                    </span>
                  </div>
                </div>
              </section>
            </div>

            <section className="profile-account-bar">
              <div>
                <div className="block-title" style={{ marginBottom: 2 }}>
                  Gmail &amp; Supabase Account
                </div>
                <p className="block-note" style={{ marginBottom: 0 }}>
                  {currentUser.email
                    ? `This profile is linked to ${currentUser.email}.`
                    : 'Connect Gmail via Supabase or edit your profile to add Gmail.'}
                </p>
              </div>
              <div className="profile-bar-actions">
                <button
                  className="btn-google"
                  onClick={() => {
                    setAuthError('');
                    setAuthMessage('');
                    setShowAuthModal(true);
                  }}
                >
                  <GoogleMark /> Sign In / Link Gmail
                </button>
                <button
                  className="btn-soft"
                  onClick={() => {
                    setFormName('');
                    setFormEmail('');
                    setShowBiodataModal(true);
                  }}
                >
                  <Plus size={13} /> Create Another Account
                </button>
                <button
                  className="btn-danger"
                  onClick={() => {
                    setDeleteError('');
                    setShowDeleteModal(true);
                  }}
                >
                  <Trash2 size={13} /> Delete Account
                </button>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'profile' && !currentUser && (
          <div className="empty-state">
            <div className="empty-icon-frame">
              <User size={20} strokeWidth={1.75} />
            </div>
            <p className="empty-title">No active account</p>
            <p className="empty-sub">
              Sign in with Gmail or create a student profile to manage your bio.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 16 }}>
              <button className="btn-google" onClick={() => setShowAuthModal(true)}>
                <GoogleMark /> Sign in with Gmail
              </button>
              <button className="btn-primary" onClick={() => setShowBiodataModal(true)}>
                <Plus size={13} /> Create Account
              </button>
            </div>
          </div>
        )}
        </div>
      </main>

      {/* Cute Floating Spark Companion & Scroll-to-Top Helper */}
      <div className="floating-helpers">
        {showScrollTop && (
          <button
            type="button"
            className="scroll-top-fab"
            aria-label="Back to top"
            title="Back to top"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <ArrowUp size={16} />
          </button>
        )}

        {showSparkPopover && (
          <div className="spark-popover" role="dialog" aria-label="Collaboration Tips">
            <div className="spark-popover-head">
              <span className="spark-popover-badge">
                <Sparkles size={12} /> Study Spark
              </span>
              <button
                type="button"
                className="cute-toast-close"
                aria-label="Close pop-up"
                onClick={() => setShowSparkPopover(false)}
              >
                <X size={14} />
              </button>
            </div>
            <p className="spark-popover-text">{SPARK_TIPS[tipIndex]}</p>
            <div className="spark-quick-actions">
              <button
                type="button"
                className="spark-chip-btn"
                onClick={() => {
                  setTipIndex((i) => (i + 1) % SPARK_TIPS.length);
                }}
              >
                <RefreshCw size={11} /> More Tips
              </button>
              <button
                type="button"
                className="spark-chip-btn"
                onClick={() => {
                  setActiveTab('news');
                  setEventCategory('Hackathon');
                  setShowSparkPopover(false);
                  pushToast('Hackathon Filter Active', 'Showing latest hackathon events.', 'cool');
                }}
              >
                <Compass size={11} /> Browse Hackathons
              </button>
              <button
                type="button"
                className="spark-chip-btn"
                onClick={() => {
                  setActiveTab('buddies');
                  setShowSparkPopover(false);
                }}
              >
                <Users size={11} /> Find Buddy
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          className="spark-fab"
          aria-expanded={showSparkPopover}
          onClick={() => setShowSparkPopover((prev) => !prev)}
        >
          <Sparkles size={15} />
          <span>Spark Tips</span>
        </button>
      </div>

      {/* Fixed Bottom Navigation Bar */}
      <nav className="bottom-nav" aria-label="Main Navigation">
        <div className="bottom-nav-inner">
          <button
            className={`nav-btn ${activeTab === 'buddies' ? 'active' : ''}`}
            onClick={() => setActiveTab('buddies')}
          >
            <Home size={18} strokeWidth={activeTab === 'buddies' ? 2.1 : 1.75} />
            <span>Buddies</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'news' ? 'active' : ''}`}
            onClick={() => setActiveTab('news')}
          >
            <Compass size={18} strokeWidth={activeTab === 'news' ? 2.1 : 1.75} />
            <span>Events</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => setActiveTab('requests')}
          >
            <Bell size={18} strokeWidth={activeTab === 'requests' ? 2.1 : 1.75} />
            {pendingIncomingCount > 0 && (
              <span className="nav-badge">{pendingIncomingCount}</span>
            )}
            <span>Requests</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <User size={18} strokeWidth={activeTab === 'profile' ? 2.1 : 1.75} />
            <span>Profile</span>
          </button>
        </div>
      </nav>

      {/* Log In / Sign In Modal (Gmail + Password & Google OAuth) */}
      {showAuthModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Sign In to Ruangantara</h2>
                <p className="modal-sub">Use your student Gmail &amp; password</p>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="modal-close"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="auth-mode-tabs">
              <button type="button" className="auth-mode-tab active">
                Log In
              </button>
              <button
                type="button"
                className="auth-mode-tab"
                onClick={() => {
                  setShowAuthModal(false);
                  setFormName('');
                  setFormEmail('');
                  setFormPassword('');
                  setFormError('');
                  setShowBiodataModal(true);
                }}
              >
                Sign Up
              </button>
            </div>

            {authError && <div className="error-banner">{authError}</div>}
            {authMessage && <div className="info-banner">{authMessage}</div>}

            <form onSubmit={handlePasswordLogin}>
              <div className="form-group">
                <div className="label-row">
                  <label className="form-label" htmlFor="login-gmail">
                    Email Gmail
                  </label>
                  <span className={charCounterClass(loginEmail.length, FIELD_LIMITS.email)}>
                    {loginEmail.length}/{FIELD_LIMITS.email}
                  </span>
                </div>
                <input
                  id="login-gmail"
                  type="email"
                  className="form-control"
                  required
                  maxLength={FIELD_LIMITS.email}
                  placeholder="you@gmail.com"
                  value={loginEmail}
                  disabled={authLoading}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label className="form-label" htmlFor="login-password">
                    Password
                  </label>
                  <span className={charCounterClass(loginPassword.length, FIELD_LIMITS.passwordMax)}>
                    {loginPassword.length}/{FIELD_LIMITS.passwordMax}
                  </span>
                </div>
                <input
                  id="login-password"
                  type="password"
                  className="form-control"
                  required
                  minLength={FIELD_LIMITS.passwordMin}
                  maxLength={FIELD_LIMITS.passwordMax}
                  placeholder={`Enter your password (${FIELD_LIMITS.passwordMin}–${FIELD_LIMITS.passwordMax} chars)`}
                  value={loginPassword}
                  disabled={authLoading}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="btn-primary"
                style={{ width: '100%', padding: '10px 16px' }}
                disabled={authLoading || !loginEmail.trim() || !loginPassword}
              >
                <span>{authLoading ? 'Verifying...' : 'Log In with Gmail'}</span>
              </button>
            </form>

            {isSupabaseAuthEnabled && (
              <>
                <div className="or-divider">
                  <span>or sign in with Google</span>
                </div>

                <button
                  type="button"
                  className="btn-google btn-google-lg"
                  disabled={authLoading}
                  onClick={handleGoogleLogin}
                >
                  <GoogleMark />
                  <span>Continue with Google (Gmail)</span>
                </button>
              </>
            )}

            <div className="modal-alt-foot">
              <span>Don&apos;t have an account?</span>
              <button
                type="button"
                className="text-link-btn"
                onClick={() => {
                  setShowAuthModal(false);
                  setFormName('');
                  setFormEmail('');
                  setFormPassword('');
                  setFormError('');
                  setShowBiodataModal(true);
                }}
              >
                Sign Up Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Account / Biodata Modal */}
      {showBiodataModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">
                  {authUser ? 'Complete Campus Profile' : 'Create Ruangantara Account'}
                </h2>
                <p className="modal-sub">
                  {authUser
                    ? `Connected as ${authUser.email}`
                    : 'Fill in your campus and private contact details'}
                </p>
              </div>
              <button
                onClick={() => setShowBiodataModal(false)}
                className="modal-close"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            {formError && <div className="error-banner">{formError}</div>}

            <form onSubmit={handleCreateBiodata}>
              <div className="form-group">
                <div className="label-row">
                  <label className="form-label" htmlFor="biodata-name">
                    Full Name
                  </label>
                  <span className={charCounterClass(formName.length, FIELD_LIMITS.name)}>
                    {formName.length}/{FIELD_LIMITS.name}
                  </span>
                </div>
                <input
                  id="biodata-name"
                  className="form-control"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.name}
                  placeholder="e.g. Sarah Wijaya"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label className="form-label" htmlFor="biodata-email">
                    Email Gmail <span className="form-optional">(Required · 1 Gmail = 1 Account)</span>
                  </label>
                  <span className={charCounterClass((authUser?.email || formEmail).length, FIELD_LIMITS.email)}>
                    {(authUser?.email || formEmail).length}/{FIELD_LIMITS.email}
                  </span>
                </div>
                <p className="form-hint">
                  All student data (profile, connections, contacts) is linked to this Gmail address.
                </p>
                <input
                  id="biodata-email"
                  className="form-control"
                  type="email"
                  required
                  maxLength={FIELD_LIMITS.email}
                  placeholder="name@gmail.com"
                  disabled={Boolean(authUser?.email)}
                  value={authUser?.email || formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                />
              </div>

              {!authToken && (
                <div className="form-group">
                  <div className="label-row">
                    <label className="form-label" htmlFor="biodata-password">
                      Password <span className="form-optional">({FIELD_LIMITS.passwordMin}–{FIELD_LIMITS.passwordMax} chars)</span>
                    </label>
                    <span className={charCounterClass(formPassword.length, FIELD_LIMITS.passwordMax)}>
                      {formPassword.length}/{FIELD_LIMITS.passwordMax}
                    </span>
                  </div>
                  <input
                    id="biodata-password"
                    className="form-control"
                    type="password"
                    required
                    minLength={FIELD_LIMITS.passwordMin}
                    maxLength={FIELD_LIMITS.passwordMax}
                    placeholder="Create a password for Gmail login"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                  />
                </div>
              )}

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="biodata-college">
                    University
                  </label>
                  <select
                    id="biodata-college"
                    className="form-control"
                    required
                    value={formCollege}
                    onChange={(e) => {
                      setFormCollege(e.target.value as College | '');
                      setFormMajor('');
                    }}
                  >
                    <option value="">— Select university —</option>
                    {colleges.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="biodata-major">
                    Major
                  </label>
                  <select
                    id="biodata-major"
                    className="form-control"
                    required
                    disabled={!formCollege}
                    value={formMajor}
                    onChange={(e) => setFormMajor(e.target.value)}
                  >
                    <option value="">
                      {formCollege ? '— Select major —' : '— Select university first —'}
                    </option>
                    {availableFormMajors.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label className="form-label">
                    Personality Traits <span className="form-optional">(Select 1 or more)</span>
                  </label>
                  <span className="char-counter">{formTraits.length} selected</span>
                </div>
                <div className="trait-checklist-grid" role="group" aria-label="Personality Traits">
                  {PERSONALITY_TRAITS.map((trait) => {
                    const checked = formTraits.includes(trait.id);
                    return (
                      <label
                        key={trait.id}
                        className={`trait-check-card ${checked ? 'is-selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTrait(formTraits, setFormTraits, trait.id)}
                        />
                        <span>
                          <span className="trait-check-label">{trait.label}</span>
                          <span className="trait-check-hint">{trait.hint}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label className="form-label" htmlFor="biodata-desc">
                    Description <span className="form-optional">(Optional)</span>
                  </label>
                  <span className={charCounterClass(formDesc.length, FIELD_LIMITS.bio)}>
                    {formDesc.length}/{FIELD_LIMITS.bio}
                  </span>
                </div>
                <p className="form-hint">
                  If left empty, it will show as{' '}
                  <em>&quot;this user doesnt have any description yet&quot;</em>.
                </p>
                <textarea
                  id="biodata-desc"
                  className="form-control"
                  rows={3}
                  maxLength={FIELD_LIMITS.bio}
                  placeholder="Your skills, current courses, or study style..."
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <div className="label-row">
                    <label className="form-label" htmlFor="biodata-wa">
                      WhatsApp <span className="form-optional">(Digits only · Private)</span>
                    </label>
                    <span className={charCounterClass(formWhatsapp.length, FIELD_LIMITS.whatsapp)}>
                      {formWhatsapp.length}/{FIELD_LIMITS.whatsapp}
                    </span>
                  </div>
                  <input
                    id="biodata-wa"
                    className="form-control"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={FIELD_LIMITS.whatsapp}
                    placeholder="089234567890"
                    value={formWhatsapp}
                    onChange={(e) =>
                      setFormWhatsapp(sanitizeDigitsOnly(e.target.value).slice(0, FIELD_LIMITS.whatsapp))
                    }
                  />
                  {formWhatsapp && (
                    <div className="wa-preview-tag">
                      Format: <strong>{formatWhatsAppPreview(formWhatsapp)}</strong>
                    </div>
                  )}
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <div className="label-row">
                    <label className="form-label" htmlFor="biodata-ig">
                      Instagram <span className="form-optional">(Private)</span>
                    </label>
                    <span className={charCounterClass(formInstagram.length, FIELD_LIMITS.instagram)}>
                      {formInstagram.length}/{FIELD_LIMITS.instagram}
                    </span>
                  </div>
                  <input
                    id="biodata-ig"
                    className="form-control"
                    type="text"
                    maxLength={FIELD_LIMITS.instagram}
                    placeholder="@username"
                    value={formInstagram}
                    onChange={(e) => setFormInstagram(e.target.value)}
                  />
                </div>
              </div>
              <p className="form-hint" style={{ marginBottom: 16 }}>
                <Lock size={11} style={{ verticalAlign: 'middle' }} /> WA &amp; IG contacts are only
                unlocked after a friend request is accepted.
              </p>

              <button
                type="submit"
                className="btn-primary"
                disabled={submitting}
                style={{ width: '100%', padding: '11px 16px' }}
              >
                {submitting ? 'Saving...' : 'Save & Enter Ruangantara'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {showEditModal && currentUser && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Edit Profile</h2>
                <p className="modal-sub">Update your bio and private contact details</p>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                className="modal-close"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            {editError && <div className="error-banner">{editError}</div>}

            <form onSubmit={handleEditProfile}>
              <div className="form-group">
                <div className="label-row">
                  <label className="form-label" htmlFor="edit-name">
                    Full Name
                  </label>
                  <span className={charCounterClass(editName.length, FIELD_LIMITS.name)}>
                    {editName.length}/{FIELD_LIMITS.name}
                  </span>
                </div>
                <input
                  id="edit-name"
                  className="form-control"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.name}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label className="form-label" htmlFor="edit-email">
                    Email Gmail <span className="form-optional">(Linked to Account)</span>
                  </label>
                  <span className={charCounterClass(editEmail.length, FIELD_LIMITS.email)}>
                    {editEmail.length}/{FIELD_LIMITS.email}
                  </span>
                </div>
                <input
                  id="edit-email"
                  className="form-control"
                  type="email"
                  required
                  maxLength={FIELD_LIMITS.email}
                  placeholder="name@gmail.com"
                  disabled={Boolean(authUser?.email && currentUser.email === authUser.email)}
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="edit-college">
                    University
                  </label>
                  <select
                    id="edit-college"
                    className="form-control"
                    required
                    value={editCollege}
                    onChange={(e) => {
                      const nextCol = e.target.value as College | '';
                      setEditCollege(nextCol);
                      const majors = nextCol ? majorsByCollege[nextCol] ?? [] : [];
                      setEditMajor(majors[0] ?? '');
                    }}
                  >
                    {colleges.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="edit-major">
                    Major
                  </label>
                  <select
                    id="edit-major"
                    className="form-control"
                    required
                    value={editMajor}
                    onChange={(e) => setEditMajor(e.target.value)}
                  >
                    {availableEditMajors.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label className="form-label">
                    Personality Traits <span className="form-optional">(Select 1 or more)</span>
                  </label>
                  <span className="char-counter">{editTraits.length} selected</span>
                </div>
                <div className="trait-checklist-grid" role="group" aria-label="Edit Personality Traits">
                  {PERSONALITY_TRAITS.map((trait) => {
                    const checked = editTraits.includes(trait.id);
                    return (
                      <label
                        key={trait.id}
                        className={`trait-check-card ${checked ? 'is-selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTrait(editTraits, setEditTraits, trait.id)}
                        />
                        <span>
                          <span className="trait-check-label">{trait.label}</span>
                          <span className="trait-check-hint">{trait.hint}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label className="form-label" htmlFor="edit-desc">
                    Description <span className="form-optional">(Optional)</span>
                  </label>
                  <span className={charCounterClass(editDesc.length, FIELD_LIMITS.bio)}>
                    {editDesc.length}/{FIELD_LIMITS.bio}
                  </span>
                </div>
                <textarea
                  id="edit-desc"
                  className="form-control"
                  rows={3}
                  maxLength={FIELD_LIMITS.bio}
                  placeholder="Your skills, topics to learn, or study style..."
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <div className="label-row">
                    <label className="form-label" htmlFor="edit-wa">
                      WhatsApp <span className="form-optional">(Digits only · Private)</span>
                    </label>
                    <span className={charCounterClass(editWhatsapp.length, FIELD_LIMITS.whatsapp)}>
                      {editWhatsapp.length}/{FIELD_LIMITS.whatsapp}
                    </span>
                  </div>
                  <input
                    id="edit-wa"
                    className="form-control"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={FIELD_LIMITS.whatsapp}
                    placeholder="089234567890"
                    value={editWhatsapp}
                    onChange={(e) =>
                      setEditWhatsapp(sanitizeDigitsOnly(e.target.value).slice(0, FIELD_LIMITS.whatsapp))
                    }
                  />
                  {editWhatsapp && (
                    <div className="wa-preview-tag">
                      Format: <strong>{formatWhatsAppPreview(editWhatsapp)}</strong>
                    </div>
                  )}
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <div className="label-row">
                    <label className="form-label" htmlFor="edit-ig">
                      Instagram <span className="form-optional">(Private)</span>
                    </label>
                    <span className={charCounterClass(editInstagram.length, FIELD_LIMITS.instagram)}>
                      {editInstagram.length}/{FIELD_LIMITS.instagram}
                    </span>
                  </div>
                  <input
                    id="edit-ig"
                    className="form-control"
                    type="text"
                    maxLength={FIELD_LIMITS.instagram}
                    placeholder="@username"
                    value={editInstagram}
                    onChange={(e) => setEditInstagram(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-soft"
                  onClick={() => setShowEditModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={editSubmitting}
                >
                  {editSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && currentUser && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 400 }}>
            <h2 className="modal-title" style={{ marginBottom: 8 }}>
              Delete Account?
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginBottom: 16 }}>
              Account <strong>{currentUser.name}</strong> ({currentUser.college}) will be permanently
              deleted and will no longer appear in the Buddies list.
            </p>
            {deleteError && <div className="error-banner">{deleteError}</div>}
            <div className="modal-footer">
              <button
                className="btn-soft"
                disabled={deletingAccount}
                onClick={() => setShowDeleteModal(false)}
              >
                Cancel
              </button>
              <button
                className="btn-danger-solid"
                disabled={deletingAccount}
                onClick={handleDeleteCurrentAccount}
              >
                <Trash2 size={13} />
                {deletingAccount ? 'Deleting...' : 'Yes, Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cute Buddy Quick-Preview Pop-up Modal */}
      {previewBuddy && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Profile ${previewBuddy.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewBuddy(null);
          }}
        >
          <div className="modal-card" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="avatar-wrap">
                  <div className="avatar-md" style={{ background: previewBuddy.avatar_color }}>
                    {initials(previewBuddy.name)}
                  </div>
                  <span className="avatar-status-dot" />
                </div>
                <div>
                  <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {previewBuddy.name}
                    {previewBuddy.is_gmail_verified && (
                      <BadgeCheck size={15} style={{ color: 'var(--accent)' }} />
                    )}
                  </h2>
                  <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                    {previewBuddy.college} · {previewBuddy.major}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Close"
                onClick={() => setPreviewBuddy(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ marginTop: 12, marginBottom: 16 }}>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Bio &amp; Study Interests</div>
              {(() => {
                if (previewBuddy.description === 'this user doesnt have any description yet') {
                  return (
                    <p className="buddy-desc is-empty">
                      This student hasn&apos;t written a study description yet.
                    </p>
                  );
                }
                const parsed = parseBuddyDescription(previewBuddy.description);
                if (!parsed.isStructured) {
                  return (
                    <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
                      {previewBuddy.description}
                    </p>
                  );
                }
                return (
                  <div className="buddy-bio-structured">
                    {parsed.mastered.length > 0 && (
                      <div className="bio-skill-group">
                        <span className="bio-micro-label">Mastered</span>
                        <div className="skill-pill-list">
                          {parsed.mastered.map((skill) => (
                            <span key={skill} className="skill-pill is-strength">
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {parsed.learning && (
                      <div className="bio-goal-row">
                        <span className="bio-micro-label is-goal">Wants to Learn</span>
                        <span className="bio-goal-text">{parsed.learning}</span>
                      </div>
                    )}
                    {parsed.character && (
                      <p className="bio-character-quote">“{parsed.character}”</p>
                    )}
                  </div>
                );
              })()}
            </div>

            {previewBuddy.friend_status === 'accepted' && (
              <div className="contact-box" style={{ marginBottom: 16 }}>
                <div className="contact-box-head">
                  <Unlock size={12} /> Contacts Unlocked
                </div>
                {previewBuddy.whatsapp && (
                  <div className="contact-line">
                    <span className="contact-key">WhatsApp</span>
                    <span className="contact-val">{previewBuddy.whatsapp}</span>
                  </div>
                )}
                {previewBuddy.instagram && (
                  <div className="contact-line">
                    <span className="contact-key">Instagram</span>
                    <span className="contact-val">{previewBuddy.instagram}</span>
                  </div>
                )}
              </div>
            )}

            <div className="modal-footer">
              <button
                type="button"
                className="btn-soft"
                onClick={() => setPreviewBuddy(null)}
              >
                Close
              </button>
              {previewBuddy.friend_status === 'none' && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={async () => {
                    const id = previewBuddy.id;
                    setPreviewBuddy(null);
                    await handleSendRequest(id);
                  }}
                >
                  <UserPlus size={13} /> Add Buddy
                </button>
              )}
              {previewBuddy.friend_status === 'pending_sent' && (
                <span className="status-tag pending">Pending Approval</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
