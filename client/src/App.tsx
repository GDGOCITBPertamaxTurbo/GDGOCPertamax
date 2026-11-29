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
  const [editError, setEditError] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);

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
          `Gmail ${synced.authUser.email} terverifikasi! Lengkapi data kampus di bawah untuk masuk.`
        );
      }
    } catch (err) {
      setAuthUser(null);
      setAuthToken(null);
      setAuthError(
        err instanceof Error ? err.message : 'Gagal menyinkronkan sesi login Supabase.'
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
      'Sinyal Pertemanan Terkirim!',
      target ? `Menunggu ${target.name} menerima ajakanmu.` : 'Menunggu persetujuan.',
      'violet'
    );
  }

  async function handleRespondRequest(requestId: string, status: 'accepted' | 'declined') {
    if (!currentUserId) return;
    await respondFriendRequest(currentUserId, requestId, status);
    await loadProfilesAndRequests(currentUserId);
    if (status === 'accepted') {
      pushToast('Yeay! Koneksi Terbuka', 'Kontak WhatsApp & Instagram sekarang bisa dilihat.', 'violet');
    } else {
      pushToast('Permintaan Dilewati', 'Kamu bisa fokus ke rekan belajar lainnya.', 'cool');
    }
  }

  async function handleGoogleLogin() {
    setAuthError('');
    setAuthMessage('');
    setAuthLoading(true);
    try {
      await signInWithGoogleOAuth();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal memulai login Google');
      setAuthLoading(false);
    }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthMessage('');
    const normalized = loginEmail.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(normalized)) {
      setAuthError('Masukkan alamat Gmail yang valid (@gmail.com).');
      return;
    }
    if (!loginPassword) {
      setAuthError('Password wajib diisi.');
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
          if (msg.toLowerCase().includes('diverifikasi')) {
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
      setAuthError(err instanceof Error ? err.message : 'Email Gmail atau password salah');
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
    const effectiveEmail = (authUser?.email || formEmail).trim().toLowerCase();
    if (!effectiveEmail || !/^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(effectiveEmail)) {
      setFormError('Wajib menggunakan alamat Gmail yang valid (@gmail.com).');
      return;
    }
    if (!authToken && formPassword.length < 6) {
      setFormError('Password minimal 6 karakter.');
      return;
    }
    if (!formCollege) {
      setFormError('Pilih kampus terlebih dahulu.');
      return;
    }
    if (!formMajor) {
      setFormError('Pilih jurusan terlebih dahulu.');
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

      if (requiresEmailVerification) {
        setLoginEmail(effectiveEmail);
        setAuthMessage(
          `Akun terdaftar! Silakan buka kotak masuk ${effectiveEmail} untuk verifikasi Gmail lewat Supabase, lalu Log In di bawah.`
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
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan akun');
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
    setEditError('');
    setShowEditModal(true);
  }

  async function handleEditProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserId) return;
    setEditError('');
    if (!editName.trim()) {
      setEditError('Nama lengkap tidak boleh kosong.');
      return;
    }
    const normalizedEditEmail = editEmail.trim().toLowerCase();
    if (!normalizedEditEmail || !/^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(normalizedEditEmail)) {
      setEditError('Setiap akun mahasiswa wajib memiliki alamat Gmail yang valid (@gmail.com).');
      return;
    }
    if (!editCollege || !editMajor) {
      setEditError('Pilih kampus dan jurusan terlebih dahulu.');
      return;
    }
    setEditSubmitting(true);
    try {
      await updateProfile(currentUserId, {
        name: editName.trim(),
        college: editCollege,
        major: editMajor,
        description: editDesc.trim(),
        whatsapp: editWhatsapp.trim(),
        instagram: editInstagram.trim(),
        email: normalizedEditEmail,
      });
      setShowEditModal(false);
      const fresh = await fetchProfiles({ viewerId: currentUserId });
      setSwitcherList(fresh);
      setAllProfiles(fresh);
      pushToast('Profil Diperbarui!', 'Biodata barumu sudah tampil di direktori.', 'violet');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal memperbarui profil');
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
      setDeleteError(err instanceof Error ? err.message : 'Gagal menghapus akun');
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
        `Diperbarui: ${res.totalEvents} agenda (${res.liveScrapedCount} diambil langsung dari portal).`
      );
      const filtered = res.events.filter((e) => {
        if (eventCategory !== 'All' && e.category !== eventCategory) return false;
        if (eventScope !== 'All' && e.scope !== eventScope) return false;
        return true;
      });
      setEvents(prioritizeThumbnails(filtered));
      pushToast('Agenda Disegarkan!', `${res.totalEvents} info lomba & beasiswa siap dicek.`, 'cool');
    } catch {
      setScrapeInfo('Gagal mengambil data terbaru, menampilkan daftar tersimpan.');
      pushToast('Menampilkan Data Tersimpan', 'Koneksi portal sedang sibuk.', 'warn');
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
          {/* Left Editorial Showcase with Real Botanical Photography */}
          <aside className="auth-showcase" aria-label="Tentang Ruang Antara">
            <img
              src="/images/botanical-real.jpg"
              alt="Dedaunan ungu gelap bernuansa Midnight Botanical"
              className="auth-showcase-img"
            />
            <div className="auth-showcase-scrim" />
            <div className="auth-showcase-top">
              <span className="editorial-pill">
                <Sparkles size={12} /> 5 Kampus Terhubung
              </span>
            </div>
            <div className="auth-showcase-bottom">
              <h2 className="auth-showcase-headline">
                Temukan rekan belajar yang{' '}
                <span className="serif-italic">sefrekuensi.</span>
              </h2>
              <p className="auth-showcase-copy">
                Ruang kolaborasi mahasiswa ITB, ITS, PENS, UNAIR, dan Universitas Jember — lengkap dengan kurasi hackathon &amp; beasiswa.
              </p>
              <div className="auth-floating-notes">
                <div className="floating-note-card">
                  <Lock size={13} />
                  <span>Kontak WA &amp; IG aman sampai kamu menyetujui</span>
                </div>
                <div className="floating-note-card">
                  <Compass size={13} />
                  <span>Update lomba &amp; beasiswa otomatis</span>
                </div>
              </div>
            </div>
          </aside>

          <div className="auth-gate-card">
          <div className="auth-gate-brand">
            <div className="brand-mark">RA</div>
            <div style={{ flex: 1 }}>
              <h1 className="auth-gate-title">Ruang Antara</h1>
              <p className="auth-gate-sub">
                Kolaborasi Belajar &amp; Info Lomba Lintas Kampus
              </p>
            </div>
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              title={theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}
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
              Log In (Masuk)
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
              Sign Up (Daftar)
            </button>
          </div>

          {gateTab === 'login' && (
            <>
              {authError && <div className="error-banner">{authError}</div>}
              {authMessage && <div className="info-banner">{authMessage}</div>}

              <form onSubmit={handlePasswordLogin}>
                <div className="form-group">
                  <label className="form-label" htmlFor="gate-login-gmail">
                    Email Gmail Terverifikasi
                  </label>
                  <input
                    id="gate-login-gmail"
                    type="email"
                    className="form-control"
                    required
                    placeholder="nama.kamu@gmail.com"
                    value={loginEmail}
                    disabled={authLoading}
                    onChange={(e) => setLoginEmail(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="gate-login-password">
                    Password
                  </label>
                  <input
                    id="gate-login-password"
                    type="password"
                    className="form-control"
                    required
                    placeholder="Masukkan password akunmu"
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
                  {authLoading ? 'Memverifikasi...' : 'Log In ke Ruang Antara'}
                </button>
              </form>

              {isSupabaseAuthEnabled && (
                <>
                  <div className="or-divider">
                    <span>atau masuk dengan Google</span>
                  </div>
                  <button
                    type="button"
                    className="btn-google btn-google-lg"
                    disabled={authLoading}
                    onClick={handleGoogleLogin}
                  >
                    <GoogleMark />
                    <span>Lanjutkan dengan Akun Google (Gmail)</span>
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
                  <label className="form-label" htmlFor="gate-name">
                    Nama Lengkap
                  </label>
                  <input
                    id="gate-name"
                    className="form-control"
                    type="text"
                    required
                    placeholder="cth. Sarah Wijaya"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="gate-email">
                      Email Gmail
                    </label>
                    <input
                      id="gate-email"
                      className="form-control"
                      type="email"
                      required
                      placeholder="nama@gmail.com"
                      disabled={Boolean(authUser?.email)}
                      value={authUser?.email || formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                    />
                  </div>
                  {!authToken && (
                    <div className="form-group" style={{ flex: 1 }}>
                      <label className="form-label" htmlFor="gate-password">
                        Password <span className="form-optional">(Min. 6)</span>
                      </label>
                      <input
                        id="gate-password"
                        className="form-control"
                        type="password"
                        required
                        minLength={6}
                        placeholder="Minimal 6 karakter"
                        value={formPassword}
                        onChange={(e) => setFormPassword(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="gate-college">
                      Asal Kampus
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
                      <option value="">— Pilih kampus —</option>
                      {colleges.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="gate-major">
                      Jurusan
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
                        {formCollege ? '— Pilih jurusan —' : '— Pilih kampus dulu —'}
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
                  <label className="form-label" htmlFor="gate-desc">
                    Deskripsi <span className="form-optional">(Opsional)</span>
                  </label>
                  <textarea
                    id="gate-desc"
                    className="form-control"
                    rows={2}
                    placeholder="Keahlian, topik belajar, atau karaktermu (opsional)..."
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="gate-wa">
                      WhatsApp <span className="form-optional">(Angka saja)</span>
                    </label>
                    <input
                      id="gate-wa"
                      className="form-control"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="089234567890"
                      value={formWhatsapp}
                      onChange={(e) => setFormWhatsapp(sanitizeDigitsOnly(e.target.value))}
                    />
                    {formWhatsapp && (
                      <div className="wa-preview-tag">
                        Format: <strong>{formatWhatsAppPreview(formWhatsapp)}</strong>
                      </div>
                    )}
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="gate-ig">
                      Instagram <span className="form-optional">(Privat)</span>
                    </label>
                    <input
                      id="gate-ig"
                      className="form-control"
                      type="text"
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
                  {submitting ? 'Mendaftarkan...' : 'Sign Up & Masuk ke Ruang Antara'}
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
                aria-label="Tutup notifikasi"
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
              <div className="brand-name">Ruang Antara</div>
              <div className="brand-sub">Direktori Belajar &amp; Lomba Lintas Kampus</div>
            </div>
          </div>

          <div className="header-right">
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              title={theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}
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
                  style={{ background: currentUser?.avatar_color ?? '#6b3a7d' }}
                >
                  {currentUser ? initials(currentUser.name) : '?'}
                </div>
                <span className="account-pill-label">
                  {currentUser ? currentUser.name : 'Masuk'}
                </span>
                {currentUser?.is_gmail_verified && (
                  <BadgeCheck size={14} color="currentColor" style={{ color: 'var(--accent)' }} aria-label="Akun Gmail terhubung" />
                )}
                <ChevronDown size={14} style={{ color: 'var(--ink-muted)' }} />
              </button>

              {showAccountMenu && (
                <div className="account-dropdown" role="menu">
                  <div className="auth-session-pill">
                    <Mail size={13} style={{ color: 'var(--accent)' }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="auth-session-label">Akun Aktif</div>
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
                      <span>Profil Saya</span>
                    </button>

                    <button
                      type="button"
                      className="btn-ink"
                      style={{ width: '100%' }}
                      onClick={handleSignOut}
                    >
                      <LogOut size={13} />
                      <span>Keluar (Log Out)</span>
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
                      <span>Hapus Akun</span>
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
              <div className="eyebrow">Akses Penuh</div>
              <h2 className="onboarding-title">Masuk untuk mulai berkolaborasi</h2>
              <p className="onboarding-sub">
                Hubungkan akun Gmail lewat Supabase atau buat profil mahasiswa untuk mengirim permintaan belajar.
              </p>
            </div>
            <div className="onboarding-actions">
              <button className="btn-google" onClick={() => setShowAuthModal(true)}>
                <GoogleMark /> Masuk dengan Gmail
              </button>
              <button className="btn-primary" onClick={() => setShowBiodataModal(true)}>
                <Plus size={14} /> Buat Profil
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
                <div className="eyebrow">Jejaring Akademik</div>
                <h1 className="editorial-hero-title">
                  Cari Teman <span className="serif-italic">Belajar</span> &amp; Tim Lomba
                </h1>
                <p className="editorial-hero-sub">
                  Tukar keahlian dengan mahasiswa terkurasi dari ITB, ITS, PENS, UNAIR, dan Universitas Jember.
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
                    <span>{visibleBuddies.length} Rekan Tersedia</span>
                  </div>
                  <button
                    type="button"
                    className="hero-stat-pill is-interactive"
                    onClick={() => setActiveTab('news')}
                  >
                    <Compass size={13} /> Lihat {events.length || 'Info'} Agenda Lomba
                  </button>
                </div>
              </div>
              <div className="editorial-hero-media">
                <img
                  src="/images/students-collab.jpg"
                  alt="Mahasiswa berdiskusi dan berkolaborasi bersama di depan laptop"
                  className="editorial-hero-img"
                />
                <div className="photo-tint-violet" aria-hidden="true" />
                <div className="editorial-hero-vignette" />
                <div className="media-sticker">
                  <Sparkles size={12} /> Lintas 5 Kampus
                </div>
              </div>
            </section>

            {/* Unified Search + 1-Click Campus Chips + Major Filter */}
            <div className="filter-panel">
              <div className="search-row">
                <Search size={16} style={{ color: 'var(--ink-muted)' }} />
                <input
                  type="text"
                  placeholder="Cari nama, keahlian (React, Python, Figma), atau gaya belajar..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="clear-search-btn"
                    aria-label="Hapus pencarian"
                    onClick={() => setSearchQuery('')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* 1-Click Campus Quick Filter Chips */}
              <div className="campus-chips-row" role="group" aria-label="Filter cepat kampus">
                <button
                  type="button"
                  className={`campus-filter-chip ${filterCollege === '' ? 'active' : ''}`}
                  onClick={() => {
                    setFilterCollege('');
                    setFilterMajor('');
                  }}
                >
                  Semua Kampus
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
                    Kampus
                  </label>
                  <select
                    id="filter-college"
                    aria-label="Filter by College"
                    className="select-field"
                    value={filterCollege}
                    onChange={(e) => {
                      setFilterCollege(e.target.value);
                      setFilterMajor('');
                    }}
                  >
                    <option value="">Semua 5 Kampus</option>
                    {colleges.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="select-wrap">
                  <label className="select-caption" htmlFor="filter-major">
                    Jurusan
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
                      {filterCollege ? 'Semua Jurusan' : 'Pilih kampus dahulu'}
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
                <p className="empty-title">Belum ada profil yang sesuai</p>
                <p className="empty-sub">
                  Sesuaikan filter kampus, jurusan, atau kata kunci di atas.
                </p>
              </div>
            ) : (
              <div className="cards-grid">
                {visibleBuddies.map((buddy, idx) => {
                  const isEmptyDesc =
                    buddy.description === 'this user doesnt have any description yet';
                  const parsedBio = parseBuddyDescription(buddy.description);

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
                            <span className="avatar-status-dot" title="Siap berkolaborasi" />
                          </div>
                          <div className="buddy-identity">
                            <div className="buddy-name-row">
                              <span className="buddy-name">{buddy.name}</span>
                              {buddy.is_gmail_verified && (
                                <span className="verified-chip" title="Terverifikasi Gmail">
                                  <BadgeCheck size={12} /> Gmail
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
                            aria-label={`Intip profil ${buddy.name}`}
                          >
                            <Eye size={12} /> Intip
                          </button>
                        </div>

                        {isEmptyDesc ? (
                          <p className="buddy-desc is-empty">{buddy.description}</p>
                        ) : parsedBio.isStructured ? (
                          <div className="buddy-bio-structured">
                            {parsedBio.mastered.length > 0 && (
                              <div className="bio-skill-group">
                                <span className="bio-micro-label">Kuasai</span>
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
                                <span className="bio-micro-label is-goal">Ingin belajar</span>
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
                              <Lock size={11} /> Kontak privat
                            </span>
                          </div>
                        )}

                        {buddy.friend_status === 'pending_sent' && (
                          <div className="foot-row">
                            <span className="status-tag pending">Menunggu Persetujuan</span>
                            <span className="contact-locked">
                              <Lock size={11} /> Kontak privat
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
                                <Check size={13} /> Terima Permintaan
                              </button>
                            </div>
                          )}

                        {buddy.friend_status === 'accepted' && (
                          <div className="contact-box">
                            <div className="contact-box-head">
                              <Unlock size={12} /> Terhubung · Kontak Terbuka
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
                                    aria-label={`Salin WhatsApp ${buddy.name}`}
                                  >
                                    <Copy size={11} /> Salin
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
                                    aria-label={`Salin Instagram ${buddy.name}`}
                                  >
                                    <Copy size={11} /> Salin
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
                          ? `Sorotan ${(spotlightIndex % spotlightEvents.length) + 1}/${spotlightEvents.length}`
                          : 'Kurasi Otomatis'}
                      </span>
                    </div>
                    <div className="spotlight-caption">
                      <span className="spotlight-caption-title">{activeSpotlight.title}</span>
                      <span className="spotlight-caption-cta">
                        Buka Website <ExternalLink size={11} />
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
                      <Sparkles size={12} /> Kurasi Otomatis
                    </div>
                  </>
                )}

                {hasCarousel && (
                  <>
                    <button
                      type="button"
                      className="spotlight-nav-btn prev"
                      onClick={goPrev}
                      aria-label="Event sebelumnya"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      className="spotlight-nav-btn next"
                      onClick={goNext}
                      aria-label="Event berikutnya"
                    >
                      <ChevronRight size={16} />
                    </button>
                    <div className="spotlight-dots" role="tablist" aria-label="Pilih sorotan event">
                      {spotlightEvents.map((ev, idx) => (
                        <button
                          key={ev.id}
                          type="button"
                          role="tab"
                          aria-selected={idx === spotlightIndex % spotlightEvents.length}
                          aria-label={`Sorotan ${idx + 1}: ${ev.title}`}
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
                <div className="eyebrow">Kurasi Agenda</div>
                <h1 className="editorial-hero-title">
                  Lomba, <span className="serif-italic">Hackathon</span> &amp; Beasiswa
                </h1>
                <p className="editorial-hero-sub">
                  {activeSpotlight
                    ? `Sorotan: ${activeSpotlight.title} (${activeSpotlight.registration_date}).`
                    : 'Pembaruan otomatis kompetisi nasional Indonesia, hackathon, dan program beasiswa.'}
                </p>
                <div className="lomba-spotlight-actions">
                  <button
                    className="btn-soft"
                    onClick={handleScrapeNow}
                    disabled={scraping}
                  >
                    <RefreshCw size={13} className={scraping ? 'spin' : ''} />
                    {scraping ? 'Memperbarui...' : 'Perbarui Data'}
                  </button>
                  {activeSpotlight && (
                    <a
                      href={activeSpotlight.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary"
                      style={{ textDecoration: 'none' }}
                    >
                      <span>Buka Sorotan</span>
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              </div>
            </section>

            {scrapeInfo && <div className="info-banner">{scrapeInfo}</div>}

            <div className="news-toolbar">
              <div className="segmented-tabs" role="tablist" aria-label="Filter Kategori">
                {[
                  { value: 'All', label: 'Semua' },
                  { value: 'Competition', label: 'Lomba' },
                  { value: 'Hackathon', label: 'Hackathon' },
                  { value: 'Bootcamp', label: 'Bootcamp' },
                  { value: 'Scholarship', label: 'Beasiswa' },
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

              <div className="scope-switch" role="group" aria-label="Filter Lingkup">
                {(
                  [
                    { value: 'All', label: 'Semua Lingkup' },
                    { value: 'National', label: 'Nasional' },
                    { value: 'International', label: 'Internasional' },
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
                <p className="empty-title">Belum ada agenda pada kategori ini</p>
                <p className="empty-sub">Coba ubah kategori atau pilih lingkup lain.</p>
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
                              {ev.category === 'Competition' ? 'Lomba' : ev.category}
                            </span>
                            <span className="dot-sep">·</span>
                            <span className="event-scope-text">
                              {ev.scope === 'National'
                                ? 'Nasional'
                                : ev.scope === 'International'
                                  ? 'Internasional'
                                  : ev.scope}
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
                              <dt>Pendaftaran</dt>
                              <dd>{ev.registration_date}</dd>
                            </div>
                            <div className="event-dl-row">
                              <dt>Biaya</dt>
                              <dd>{ev.is_free ? 'Gratis' : ev.price}</dd>
                            </div>
                            <div className="event-dl-row">
                              <dt>Pelaksanaan</dt>
                              <dd>
                                {ev.mode === 'Online'
                                  ? 'Daring (Online)'
                                  : `Luring — ${ev.location_detail}`}
                              </dd>
                            </div>
                          </dl>

                          <a
                            href={ev.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="event-source-link"
                          >
                            <span>Buka Portal Resmi</span>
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
                <div className="eyebrow">Koneksi</div>
                <h1 className="page-title">Permintaan Pertemanan</h1>
                <p className="page-subtitle">
                  Setujui permintaan untuk membuka detail kontak WhatsApp dan Instagram.
                </p>
              </div>
            </div>

            {requests.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon-frame">
                  <Bell size={20} strokeWidth={1.75} />
                </div>
                <p className="empty-title">Belum ada permintaan pertemanan</p>
                <p className="empty-sub">
                  Kirim permintaan dari tab Buddies, atau beralih akun di menu pojok kanan atas.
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
                            background: req.other_profile?.avatar_color ?? '#6b3a7d',
                          }}
                        >
                          {req.other_profile ? initials(req.other_profile.name) : '?'}
                        </div>
                        <div className="buddy-identity">
                          <div className="buddy-name-row">
                            <span className="buddy-name">
                              {req.other_profile?.name ?? 'Mahasiswa'}
                            </span>
                            <span
                              className={`dir-badge ${
                                req.direction === 'incoming' ? 'in' : 'out'
                              }`}
                            >
                              {req.direction === 'incoming' ? 'Masuk' : 'Terkirim'}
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
                            <Check size={13} /> Terima
                          </button>
                          <button
                            className="btn-soft"
                            onClick={() => handleRespondRequest(req.id, 'declined')}
                          >
                            <X size={13} /> Tolak
                          </button>
                        </div>
                      )}

                      {req.status === 'pending' && req.direction === 'outgoing' && (
                        <span className="status-tag pending">Menunggu persetujuan</span>
                      )}

                      {req.status === 'accepted' && req.other_profile && (
                        <div className="contact-box">
                          <div className="contact-box-head">
                            <Unlock size={12} /> Berteman · Kontak Terbuka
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
                        <span className="status-tag declined">Ditolak</span>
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
              <img
                src="/images/botanical-real.jpg"
                alt="Sampul profil Midnight Botanical"
                className="profile-cover-img"
              />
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
                      <BadgeCheck size={12} /> Gmail Terhubung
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
                <Edit3 size={13} /> Edit Profil
              </button>
            </div>

            <div className="profile-grid">
              <section className="profile-block">
                <h3 className="block-title">Tentang &amp; Gaya Belajar</h3>
                <p
                  className={`block-text ${
                    currentUser.description === 'this user doesnt have any description yet'
                      ? 'is-empty'
                      : ''
                  }`}
                >
                  {currentUser.description}
                </p>
              </section>

              <section className="profile-block">
                <h3 className="block-title">
                  <Lock size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
                  Kontak Pribadi
                </h3>
                <p className="block-note">
                  Hanya dibuka kepada teman yang permintaannya sudah kamu terima.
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
                  Akun Gmail &amp; Supabase
                </div>
                <p className="block-note" style={{ marginBottom: 0 }}>
                  {currentUser.email
                    ? `Profil ini terhubung dengan ${currentUser.email}.`
                    : 'Hubungkan akun Gmail lewat Supabase atau edit profil untuk menambahkan Gmail.'}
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
                  <GoogleMark /> Masuk / Hubungkan Gmail
                </button>
                <button
                  className="btn-soft"
                  onClick={() => {
                    setFormName('');
                    setFormEmail('');
                    setShowBiodataModal(true);
                  }}
                >
                  <Plus size={13} /> Buat Akun Lain
                </button>
                <button
                  className="btn-danger"
                  onClick={() => {
                    setDeleteError('');
                    setShowDeleteModal(true);
                  }}
                >
                  <Trash2 size={13} /> Hapus Akun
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
            <p className="empty-title">Belum ada akun aktif</p>
            <p className="empty-sub">
              Masuk dengan Gmail atau buat profil mahasiswa untuk mengelola biodata.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 16 }}>
              <button className="btn-google" onClick={() => setShowAuthModal(true)}>
                <GoogleMark /> Masuk dengan Gmail
              </button>
              <button className="btn-primary" onClick={() => setShowBiodataModal(true)}>
                <Plus size={13} /> Buat Akun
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
            aria-label="Kembali ke atas"
            title="Kembali ke atas"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <ArrowUp size={16} />
          </button>
        )}

        {showSparkPopover && (
          <div className="spark-popover" role="dialog" aria-label="Tips Kolaborasi">
            <div className="spark-popover-head">
              <span className="spark-popover-badge">
                <Sparkles size={12} /> Study Spark
              </span>
              <button
                type="button"
                className="cute-toast-close"
                aria-label="Tutup pop-up"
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
                <RefreshCw size={11} /> Tips Lain
              </button>
              <button
                type="button"
                className="spark-chip-btn"
                onClick={() => {
                  setActiveTab('news');
                  setEventCategory('Hackathon');
                  setShowSparkPopover(false);
                  pushToast('Filter Hackathon Aktif', 'Menampilkan agenda hackathon terbaru.', 'cool');
                }}
              >
                <Compass size={11} /> Cek Hackathon
              </button>
              <button
                type="button"
                className="spark-chip-btn"
                onClick={() => {
                  setActiveTab('buddies');
                  setShowSparkPopover(false);
                }}
              >
                <Users size={11} /> Cari Buddy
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
            <span>Lomba</span>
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
            <span>Profil</span>
          </button>
        </div>
      </nav>

      {/* Log In / Sign In Modal (Gmail + Password & Google OAuth) */}
      {showAuthModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Masuk ke Ruang Antara</h2>
                <p className="modal-sub">Gunakan Gmail &amp; password akun mahasiswamu</p>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="modal-close"
                aria-label="Tutup"
              >
                <X size={16} />
              </button>
            </div>

            <div className="auth-mode-tabs">
              <button type="button" className="auth-mode-tab active">
                Log In (Masuk)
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
                Sign Up (Daftar)
              </button>
            </div>

            {authError && <div className="error-banner">{authError}</div>}
            {authMessage && <div className="info-banner">{authMessage}</div>}

            <form onSubmit={handlePasswordLogin}>
              <div className="form-group">
                <label className="form-label" htmlFor="login-gmail">
                  Email Gmail
                </label>
                <input
                  id="login-gmail"
                  type="email"
                  className="form-control"
                  required
                  placeholder="nama.kamu@gmail.com"
                  value={loginEmail}
                  disabled={authLoading}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="login-password">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  className="form-control"
                  required
                  placeholder="Masukkan password akunmu"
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
                <span>{authLoading ? 'Memverifikasi...' : 'Log In dengan Gmail'}</span>
              </button>
            </form>

            {isSupabaseAuthEnabled && (
              <>
                <div className="or-divider">
                  <span>atau masuk dengan Google</span>
                </div>

                <button
                  type="button"
                  className="btn-google btn-google-lg"
                  disabled={authLoading}
                  onClick={handleGoogleLogin}
                >
                  <GoogleMark />
                  <span>Lanjutkan dengan Akun Google (Gmail)</span>
                </button>
              </>
            )}

            <div className="modal-alt-foot">
              <span>Belum punya akun mahasiswa?</span>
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
                Daftar Sekarang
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
                  {authUser ? 'Lengkapi Profil Kampus' : 'Buat Akun Ruang Antara'}
                </h2>
                <p className="modal-sub">
                  {authUser
                    ? `Terhubung sebagai ${authUser.email}`
                    : 'Lengkapi data kampus dan kontak pribadimu'}
                </p>
              </div>
              <button
                onClick={() => setShowBiodataModal(false)}
                className="modal-close"
                aria-label="Tutup"
              >
                <X size={16} />
              </button>
            </div>

            {formError && <div className="error-banner">{formError}</div>}

            <form onSubmit={handleCreateBiodata}>
              <div className="form-group">
                <label className="form-label" htmlFor="biodata-name">
                  Nama Lengkap
                </label>
                <input
                  id="biodata-name"
                  className="form-control"
                  type="text"
                  required
                  placeholder="cth. Sarah Wijaya"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="biodata-email">
                  Email Gmail <span className="form-optional">(Wajib · 1 Gmail = 1 Akun)</span>
                </label>
                <p className="form-hint">
                  Seluruh data mahasiswa (profil, koneksi, kontak) terkait pada satu alamat Gmail ini.
                </p>
                <input
                  id="biodata-email"
                  className="form-control"
                  type="email"
                  required
                  placeholder="nama@gmail.com"
                  disabled={Boolean(authUser?.email)}
                  value={authUser?.email || formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                />
              </div>

              {!authToken && (
                <div className="form-group">
                  <label className="form-label" htmlFor="biodata-password">
                    Password <span className="form-optional">(Min. 6 karakter)</span>
                  </label>
                  <input
                    id="biodata-password"
                    className="form-control"
                    type="password"
                    required
                    minLength={6}
                    placeholder="Buat password untuk login dengan Gmail"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                  />
                </div>
              )}

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="biodata-college">
                    Asal Kampus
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
                    <option value="">— Pilih kampus —</option>
                    {colleges.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="biodata-major">
                    Jurusan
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
                      {formCollege ? '— Pilih jurusan —' : '— Pilih kampus dulu —'}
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
                <label className="form-label" htmlFor="biodata-desc">
                  Deskripsi <span className="form-optional">(Opsional)</span>
                </label>
                <p className="form-hint">
                  Jika dikosongkan akan tampil sebagai{' '}
                  <em>&quot;this user doesnt have any description yet&quot;</em>.
                </p>
                <textarea
                  id="biodata-desc"
                  className="form-control"
                  rows={3}
                  placeholder="Keahlian, mata kuliah yang sedang didalami, atau gaya belajarmu..."
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="biodata-wa">
                    WhatsApp <span className="form-optional">(Angka saja · Privat)</span>
                  </label>
                  <input
                    id="biodata-wa"
                    className="form-control"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="089234567890"
                    value={formWhatsapp}
                    onChange={(e) => setFormWhatsapp(sanitizeDigitsOnly(e.target.value))}
                  />
                  {formWhatsapp && (
                    <div className="wa-preview-tag">
                      Format: <strong>{formatWhatsAppPreview(formWhatsapp)}</strong>
                    </div>
                  )}
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="biodata-ig">
                    Instagram <span className="form-optional">(Privat)</span>
                  </label>
                  <input
                    id="biodata-ig"
                    className="form-control"
                    type="text"
                    placeholder="@username"
                    value={formInstagram}
                    onChange={(e) => setFormInstagram(e.target.value)}
                  />
                </div>
              </div>
              <p className="form-hint" style={{ marginBottom: 16 }}>
                <Lock size={11} style={{ verticalAlign: 'middle' }} /> WA &amp; IG hanya
                dibuka setelah permintaan teman diterima.
              </p>

              <button
                type="submit"
                className="btn-primary"
                disabled={submitting}
                style={{ width: '100%', padding: '11px 16px' }}
              >
                {submitting ? 'Menyimpan...' : 'Simpan & Masuk ke Ruang Antara'}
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
                <h2 className="modal-title">Edit Profil</h2>
                <p className="modal-sub">Perbarui biodata dan detail kontak pribadimu</p>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                className="modal-close"
                aria-label="Tutup"
              >
                <X size={16} />
              </button>
            </div>

            {editError && <div className="error-banner">{editError}</div>}

            <form onSubmit={handleEditProfile}>
              <div className="form-group">
                <label className="form-label" htmlFor="edit-name">
                  Nama Lengkap
                </label>
                <input
                  id="edit-name"
                  className="form-control"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="edit-email">
                  Email Gmail <span className="form-optional">(Terkait Akun)</span>
                </label>
                <input
                  id="edit-email"
                  className="form-control"
                  type="email"
                  required
                  placeholder="nama@gmail.com"
                  disabled={Boolean(authUser?.email && currentUser.email === authUser.email)}
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="edit-college">
                    Kampus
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
                    Jurusan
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
                <label className="form-label" htmlFor="edit-desc">
                  Deskripsi <span className="form-optional">(Opsional)</span>
                </label>
                <textarea
                  id="edit-desc"
                  className="form-control"
                  rows={3}
                  placeholder="Keahlian, topik yang ingin dipelajari, atau gaya belajarmu..."
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="edit-wa">
                    WhatsApp <span className="form-optional">(Angka saja · Privat)</span>
                  </label>
                  <input
                    id="edit-wa"
                    className="form-control"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="089234567890"
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(sanitizeDigitsOnly(e.target.value))}
                  />
                  {editWhatsapp && (
                    <div className="wa-preview-tag">
                      Format: <strong>{formatWhatsAppPreview(editWhatsapp)}</strong>
                    </div>
                  )}
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor="edit-ig">
                    Instagram <span className="form-optional">(Privat)</span>
                  </label>
                  <input
                    id="edit-ig"
                    className="form-control"
                    type="text"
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
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={editSubmitting}
                >
                  {editSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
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
              Hapus Akun?
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginBottom: 16 }}>
              Akun <strong>{currentUser.name}</strong> ({currentUser.college}) akan dihapus
              permanen dan tidak akan muncul lagi di daftar Buddies.
            </p>
            {deleteError && <div className="error-banner">{deleteError}</div>}
            <div className="modal-footer">
              <button
                className="btn-soft"
                disabled={deletingAccount}
                onClick={() => setShowDeleteModal(false)}
              >
                Batal
              </button>
              <button
                className="btn-danger-solid"
                disabled={deletingAccount}
                onClick={handleDeleteCurrentAccount}
              >
                <Trash2 size={13} />
                {deletingAccount ? 'Menghapus...' : 'Ya, Hapus Akun'}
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
          aria-label={`Profil ${previewBuddy.name}`}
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
                aria-label="Tutup"
                onClick={() => setPreviewBuddy(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ marginTop: 12, marginBottom: 16 }}>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Bio &amp; Minat Belajar</div>
              {(() => {
                if (previewBuddy.description === 'this user doesnt have any description yet') {
                  return (
                    <p className="buddy-desc is-empty">
                      Mahasiswa ini belum menuliskan deskripsi belajar.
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
                        <span className="bio-micro-label">Kuasai</span>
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
                        <span className="bio-micro-label is-goal">Ingin belajar</span>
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
                  <Unlock size={12} /> Kontak Terbuka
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
                Tutup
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
                <span className="status-tag pending">Menunggu Persetujuan</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
