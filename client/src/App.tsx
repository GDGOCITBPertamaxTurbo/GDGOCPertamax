import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Globe,
  Home,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Unlock,
  User,
  UserPlus,
  ExternalLink,
  X,
} from 'lucide-react';
import {
  createProfile,
  deleteProfile,
  fetchAllMessages,
  fetchCampuses,
  fetchDirectMessages,
  fetchDirectThreads,
  fetchEvents,
  fetchFriendRequests,
  fetchProfiles,
  respondDirectThread,
  respondFriendRequest,
  sendAllMessage,
  sendDirectMessage,
  sendFriendRequest,
  triggerScrape,
} from './api';
import {
  AllChatMessage,
  BuddyProfile,
  College,
  DirectMessage,
  DirectThreadStatus,
  DirectThreadSummary,
  EventNewsItem,
  FriendRequestItem,
} from './types';

type Tab = 'buddies' | 'chat' | 'news' | 'requests' | 'profile';
type ChatMode = 'all' | 'direct';
type ScopeFilter = 'All' | 'National' | 'International';

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');
}

function formatChatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('buddies');
  const [colleges, setColleges] = useState<College[]>([]);
  const [majorsByCollege, setMajorsByCollege] = useState<Record<College, string[]>>(
    {} as Record<College, string[]>
  );

  const [allProfiles, setAllProfiles] = useState<BuddyProfile[]>([]);
  const [switcherList, setSwitcherList] = useState<BuddyProfile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [requests, setRequests] = useState<FriendRequestItem[]>([]);

  // Top-right Switch Account dropdown
  const [showAccountMenu, setShowAccountMenu] = useState<boolean>(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  // Buddy search filters
  const [filterCollege, setFilterCollege] = useState<string>('');
  const [filterMajor, setFilterMajor] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Chat state (All Chat + Personal DM)
  const [chatMode, setChatMode] = useState<ChatMode>('all');
  const [allMessages, setAllMessages] = useState<AllChatMessage[]>([]);
  const [allChatInput, setAllChatInput] = useState<string>('');
  const [sendingAllChat, setSendingAllChat] = useState<boolean>(false);

  const [dmThreads, setDmThreads] = useState<DirectThreadSummary[]>([]);
  const [activeDmPartnerId, setActiveDmPartnerId] = useState<string>('');
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [dmThreadMeta, setDmThreadMeta] = useState<{
    id: string | null;
    is_friend: boolean;
    status: DirectThreadStatus;
    direction: 'incoming' | 'outgoing';
    requires_acceptance: boolean;
  } | null>(null);
  const [dmInput, setDmInput] = useState<string>('');
  const [dmError, setDmError] = useState<string>('');
  const [sendingDm, setSendingDm] = useState<boolean>(false);

  // Event News state
  const [events, setEvents] = useState<EventNewsItem[]>([]);
  const [eventCategory, setEventCategory] = useState<string>('All');
  const [eventScope, setEventScope] = useState<ScopeFilter>('All');
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [scraping, setScraping] = useState<boolean>(false);
  const [scrapeInfo, setScrapeInfo] = useState<string>('');

  // Biodata Modal state
  const [showBiodataModal, setShowBiodataModal] = useState<boolean>(false);
  const [formName, setFormName] = useState('');
  const [formCollege, setFormCollege] = useState<College | ''>('');
  const [formMajor, setFormMajor] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formWhatsapp, setFormWhatsapp] = useState('');
  const [formInstagram, setFormInstagram] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete Account confirmation modal
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [deletingAccount, setDeletingAccount] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string>('');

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

  // Initial boot
  useEffect(() => {
    fetchProfiles({}).then((profs) => {
      setAllProfiles(profs);
      setSwitcherList(profs);
      if (profs.length > 0 && !currentUserId) {
        setCurrentUserId(profs[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (currentUserId) {
      loadProfilesAndRequests(currentUserId);
      fetchProfiles({ viewerId: currentUserId }).then(setSwitcherList);
    } else {
      setRequests([]);
    }
  }, [currentUserId, loadProfilesAndRequests]);

  useEffect(() => {
    fetchEvents(eventCategory, eventScope).then(setEvents);
  }, [eventCategory, eventScope]);

  // Load All Chat & DM threads
  const loadChatData = useCallback(async () => {
    if (!currentUserId) return;
    const [allMsgs, threads] = await Promise.all([
      fetchAllMessages(),
      fetchDirectThreads(currentUserId),
    ]);
    setAllMessages(allMsgs);
    setDmThreads(threads);

    if (activeDmPartnerId) {
      try {
        const res = await fetchDirectMessages(currentUserId, activeDmPartnerId);
        setDmThreadMeta(res.thread);
        setDmMessages(res.messages);
      } catch {
        setActiveDmPartnerId('');
        setDmThreadMeta(null);
        setDmMessages([]);
      }
    }
  }, [currentUserId, activeDmPartnerId]);

  useEffect(() => {
    if (currentUserId) {
      loadChatData();
    }
  }, [currentUserId, loadChatData]);

  // Light polling while user is in Chat tab
  useEffect(() => {
    if (activeTab !== 'chat' || !currentUserId) return;
    const timer = setInterval(() => {
      loadChatData();
    }, 4000);
    return () => clearInterval(timer);
  }, [activeTab, currentUserId, loadChatData]);

  const currentUser = useMemo(
    () =>
      switcherList.find((p) => p.id === currentUserId) ??
      allProfiles.find((p) => p.id === currentUserId) ??
      null,
    [switcherList, allProfiles, currentUserId]
  );

  const pendingIncomingCount = useMemo(
    () => requests.filter((r) => r.direction === 'incoming' && r.status === 'pending').length,
    [requests]
  );

  const pendingDmRequestCount = useMemo(
    () => dmThreads.filter((t) => t.requires_acceptance).length,
    [dmThreads]
  );

  const visibleBuddies = useMemo(
    () => allProfiles.filter((p) => p.id !== currentUserId),
    [allProfiles, currentUserId]
  );

  const otherAccounts = useMemo(
    () => switcherList.filter((p) => p.id !== currentUserId),
    [switcherList, currentUserId]
  );

  const activeDmPartner = useMemo(
    () => otherAccounts.find((p) => p.id === activeDmPartnerId) ?? null,
    [otherAccounts, activeDmPartnerId]
  );

  const availableFilterMajors = filterCollege
    ? majorsByCollege[filterCollege as College] ?? []
    : [];

  const availableFormMajors = formCollege ? majorsByCollege[formCollege] ?? [] : [];

  async function handleSendRequest(receiverId: string) {
    if (!currentUserId) return;
    await sendFriendRequest(currentUserId, receiverId);
    await loadProfilesAndRequests(currentUserId);
  }

  async function handleRespondRequest(requestId: string, status: 'accepted' | 'declined') {
    if (!currentUserId) return;
    await respondFriendRequest(currentUserId, requestId, status);
    await Promise.all([loadProfilesAndRequests(currentUserId), loadChatData()]);
  }

  function handleOpenDmWith(partnerId: string) {
    setActiveDmPartnerId(partnerId);
    setChatMode('direct');
    setActiveTab('chat');
    setDmError('');
  }

  async function handleSendAllChat(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserId || !allChatInput.trim()) return;
    setSendingAllChat(true);
    try {
      await sendAllMessage(currentUserId, allChatInput.trim());
      setAllChatInput('');
      await loadChatData();
    } finally {
      setSendingAllChat(false);
    }
  }

  async function handleSendDm(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserId || !activeDmPartnerId || !dmInput.trim()) return;
    setSendingDm(true);
    setDmError('');
    try {
      await sendDirectMessage(currentUserId, activeDmPartnerId, dmInput.trim());
      setDmInput('');
      await loadChatData();
    } catch (err) {
      setDmError(err instanceof Error ? err.message : 'Gagal mengirim pesan');
    } finally {
      setSendingDm(false);
    }
  }

  async function handleRespondDmRequest(threadId: string, status: 'accepted' | 'declined') {
    if (!currentUserId) return;
    setDmError('');
    await respondDirectThread(currentUserId, threadId, status);
    await loadChatData();
  }

  async function handleCreateBiodata(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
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
      const created = await createProfile({
        name: formName,
        college: formCollege,
        major: formMajor,
        description: formDesc,
        whatsapp: formWhatsapp,
        instagram: formInstagram,
      });
      setCurrentUserId(created.id);
      setShowBiodataModal(false);
      setFormName('');
      setFormCollege('');
      setFormMajor('');
      setFormDesc('');
      setFormWhatsapp('');
      setFormInstagram('');
      const fresh = await fetchProfiles({ viewerId: created.id });
      setSwitcherList(fresh);
      setAllProfiles(fresh);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan akun');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteCurrentAccount() {
    if (!currentUserId) return;
    setDeletingAccount(true);
    setDeleteError('');
    try {
      const deletedId = currentUserId;
      await deleteProfile(deletedId);
      const remaining = await fetchProfiles({});
      setSwitcherList(remaining);
      setAllProfiles(remaining);
      setActiveDmPartnerId('');
      setDmThreadMeta(null);
      setDmMessages([]);
      setShowDeleteModal(false);
      if (remaining.length > 0) {
        setCurrentUserId(remaining[0].id);
        setActiveTab('buddies');
      } else {
        setCurrentUserId('');
      }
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
        `Berhasil memperbarui ${res.totalEvents} info event (${res.liveScrapedCount} hasil scraping langsung).`
      );
      const filtered = res.events.filter((e) => {
        if (eventCategory !== 'All' && e.category !== eventCategory) return false;
        if (eventScope !== 'All' && e.scope !== eventScope) return false;
        return true;
      });
      setEvents(filtered);
    } catch {
      setScrapeInfo('Scraping gagal, menampilkan daftar tersimpan.');
    } finally {
      setScraping(false);
    }
  }

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="top-header">
        <div className="header-inner">
          <div className="brand-wrap">
            <div className="brand-mark">RA</div>
            <div>
              <div className="brand-name">Ruang Antara</div>
              <div className="brand-sub">Kolaborasi &amp; Info Lomba Lintas Kampus</div>
            </div>
          </div>

          <nav className="desktop-nav" aria-label="Desktop Navigation">
            <button
              className={`desktop-nav-btn ${activeTab === 'buddies' ? 'active' : ''}`}
              onClick={() => setActiveTab('buddies')}
            >
              <Home size={15} /> Buddies
            </button>
            <button
              className={`desktop-nav-btn ${activeTab === 'chat' ? 'active' : ''}`}
              onClick={() => setActiveTab('chat')}
            >
              <MessageSquare size={15} /> Chat
              {pendingDmRequestCount > 0 && (
                <span className="inline-badge">{pendingDmRequestCount}</span>
              )}
            </button>
            <button
              className={`desktop-nav-btn ${activeTab === 'news' ? 'active' : ''}`}
              onClick={() => setActiveTab('news')}
            >
              <Compass size={15} /> Lomba &amp; Event
            </button>
            <button
              className={`desktop-nav-btn ${activeTab === 'requests' ? 'active' : ''}`}
              onClick={() => setActiveTab('requests')}
            >
              <Bell size={15} /> Requests
              {pendingIncomingCount > 0 && (
                <span className="inline-badge">{pendingIncomingCount}</span>
              )}
            </button>
            <button
              className={`desktop-nav-btn ${activeTab === 'profile' ? 'active' : ''}`}
              onClick={() => setActiveTab('profile')}
            >
              <User size={15} /> Profil
            </button>
          </nav>

          {/* Switch Account & Auth Menu (Top Right) */}
          <div className="account-menu-wrap" ref={accountMenuRef}>
            <button
              type="button"
              className="account-pill"
              aria-label="Switch Account or Login"
              aria-expanded={showAccountMenu}
              onClick={() => setShowAccountMenu((prev) => !prev)}
            >
              <div
                className="avatar-fill"
                style={{
                  width: 26,
                  height: 26,
                  fontSize: 10,
                  borderRadius: 7,
                  background: currentUser?.avatar_color ?? '#0F766E',
                }}
              >
                {currentUser ? initials(currentUser.name) : '?'}
              </div>
              <span className="account-pill-label">
                {currentUser ? `${currentUser.name} (${currentUser.college})` : 'Masuk / Daftar'}
              </span>
              <ChevronDown size={14} color="#71717a" />
            </button>

            {showAccountMenu && (
              <div className="account-dropdown" role="menu">
                <div className="account-dropdown-title">Pilih Akun Mahasiswa</div>
                {switcherList.length === 0 ? (
                  <div style={{ padding: '8px 10px', fontSize: 12.5, color: 'var(--ink-muted)' }}>
                    Belum ada akun terdaftar.
                  </div>
                ) : (
                  <div className="account-list">
                    {switcherList.map((u) => {
                      const isActive = u.id === currentUserId;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          role="menuitem"
                          className={`account-option ${isActive ? 'active' : ''}`}
                          onClick={() => {
                            setCurrentUserId(u.id);
                            setShowAccountMenu(false);
                          }}
                        >
                          <div className="account-option-info">
                            <div
                              className="avatar-fill"
                              style={{
                                width: 28,
                                height: 28,
                                fontSize: 10,
                                borderRadius: 7,
                                background: u.avatar_color,
                              }}
                            >
                              {initials(u.name)}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div className="account-option-name">{u.name}</div>
                              <div className="account-option-sub">
                                {u.college} · {u.major}
                              </div>
                            </div>
                          </div>
                          {isActive && <Check size={15} color="#0F766E" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="account-divider" />

                <div className="account-actions-stack">
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ width: '100%' }}
                    onClick={() => {
                      setShowAccountMenu(false);
                      setShowBiodataModal(true);
                    }}
                  >
                    <Plus size={15} />
                    <span>Login / Buat Akun Baru</span>
                  </button>

                  {currentUser && (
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
                      <Trash2 size={14} />
                      <span>Hapus Akun ({currentUser.name})</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">
        {!currentUser && (
          <div className="surface-card" style={{ marginBottom: 18, alignItems: 'flex-start', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 17 }}>Belum ada akun aktif</h2>
              <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 4 }}>
                Buat akun baru lewat menu <strong>Masuk / Daftar</strong> di pojok kanan atas untuk mulai mencari teman belajar, mengirim DM, dan berdiskusi.
              </p>
            </div>
            <button className="btn-primary" onClick={() => setShowBiodataModal(true)}>
              <Plus size={14} /> Buat Akun Baru
            </button>
          </div>
        )}

        {/* TAB 1: BUDDIES */}
        {activeTab === 'buddies' && (
          <>
            <div className="page-header">
              <div>
                <h1 className="page-title">Cari Teman Belajar</h1>
                <p className="page-subtitle">
                  Temukan rekan diskusi dari ITB, ITS, PENS, UNAIR, dan Universitas Jember.
                </p>
              </div>
            </div>

            <div className="filter-box">
              <div className="search-input-wrap">
                <Search size={16} color="#71717a" />
                <input
                  type="text"
                  placeholder="Cari keahlian, mata kuliah, atau karakter..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <div className="filter-selects">
                <select
                  aria-label="Filter by College"
                  className="select-pill"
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

                <select
                  aria-label="Filter by Major"
                  className="select-pill"
                  value={filterMajor}
                  disabled={!filterCollege}
                  onChange={(e) => setFilterMajor(e.target.value)}
                >
                  <option value="">
                    {filterCollege ? 'Semua Jurusan' : 'Pilih Kampus Dulu'}
                  </option>
                  {availableFilterMajors.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {visibleBuddies.length === 0 ? (
              <div className="surface-card" style={{ textAlign: 'center', padding: 36 }}>
                <p style={{ fontWeight: 700, marginBottom: 6 }}>Tidak ada mahasiswa yang cocok</p>
                <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                  Coba ubah filter kampus, jurusan, atau kata kunci pencarian.
                </p>
              </div>
            ) : (
              <div className="cards-grid">
                {visibleBuddies.map((buddy) => {
                  const isEmptyDesc =
                    buddy.description === 'this user doesnt have any description yet';
                  return (
                    <article key={buddy.id} className="surface-card">
                      <div>
                        <div className="buddy-header">
                          <div className="buddy-user">
                            <div
                              className="avatar-fill"
                              style={{ background: buddy.avatar_color }}
                            >
                              {initials(buddy.name)}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div className="buddy-name">
                                <span>{buddy.name}</span>
                                <span className="campus-tag">{buddy.college}</span>
                              </div>
                              <div className="buddy-major">{buddy.major}</div>
                            </div>
                          </div>
                        </div>

                        <p className={`buddy-desc ${isEmptyDesc ? 'is-empty' : ''}`}>
                          {buddy.description}
                        </p>
                      </div>

                      <div className="buddy-footer">
                        <div className="buddy-actions">
                          {buddy.friend_status === 'none' && (
                            <button
                              className="btn-primary"
                              disabled={!currentUserId}
                              onClick={() => handleSendRequest(buddy.id)}
                            >
                              <UserPlus size={14} /> Add Buddy
                            </button>
                          )}

                          {buddy.friend_status === 'pending_sent' && (
                            <span className="btn-soft" style={{ cursor: 'default' }}>
                              Menunggu Konfirmasi
                            </span>
                          )}

                          {buddy.friend_status === 'pending_received' &&
                            buddy.friend_request_id && (
                              <button
                                className="btn-primary"
                                onClick={() =>
                                  handleRespondRequest(buddy.friend_request_id!, 'accepted')
                                }
                              >
                                <Check size={14} /> Terima Teman
                              </button>
                            )}

                          <button
                            className="btn-soft"
                            disabled={!currentUserId}
                            onClick={() => handleOpenDmWith(buddy.id)}
                          >
                            <MessageSquare size={14} /> DM
                          </button>
                        </div>

                        {buddy.friend_status !== 'accepted' && (
                          <span className="contact-locked">
                            <Lock size={12} /> Kontak terkunci
                          </span>
                        )}

                        {buddy.friend_status === 'accepted' && (
                          <div className="contact-unlocked">
                            <div className="contact-unlocked-title">
                              <Unlock size={13} /> Berteman · Kontak Terbuka
                            </div>
                            {buddy.whatsapp && (
                              <div>
                                <strong>WhatsApp:</strong> {buddy.whatsapp}
                              </div>
                            )}
                            {buddy.instagram && (
                              <div>
                                <strong>Instagram:</strong> {buddy.instagram}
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

        {/* TAB 2: CHAT (ALL & PERSONAL DM) */}
        {activeTab === 'chat' && (
          <>
            <div className="page-header">
              <div>
                <h1 className="page-title">Ruang Obrolan</h1>
                <p className="page-subtitle">
                  Diskusi terbuka untuk semua kampus atau pesan pribadi antar mahasiswa.
                </p>
              </div>
            </div>

            <div className="chat-mode-tabs">
              <button
                className={`chat-mode-btn ${chatMode === 'all' ? 'active' : ''}`}
                onClick={() => setChatMode('all')}
              >
                <Globe size={14} /> Obrolan Publik (All)
              </button>
              <button
                className={`chat-mode-btn ${chatMode === 'direct' ? 'active' : ''}`}
                onClick={() => setChatMode('direct')}
              >
                <MessageSquare size={14} /> Pesan Pribadi (DM)
                {pendingDmRequestCount > 0 && (
                  <span className="inline-badge">{pendingDmRequestCount}</span>
                )}
              </button>
            </div>

            {chatMode === 'all' && (
              <div className="chat-panel">
                <div className="chat-panel-header">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>
                      Forum Lintas Kampus (Semua Mahasiswa)
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      Setiap pesan menampilkan pengirim dan waktu kirim secara terbuka.
                    </div>
                  </div>
                  <button className="btn-soft" onClick={loadChatData}>
                    <RefreshCw size={13} /> Segarkan
                  </button>
                </div>

                <div className="chat-messages-scroll">
                  {allMessages.length === 0 ? (
                    <div style={{ textAlign: 'center', color: 'var(--ink-muted)', marginTop: 40 }}>
                      Belum ada pesan. Mulai percakapan pertama di ruang publik!
                    </div>
                  ) : (
                    allMessages.map((m) => {
                      const isMine = m.sender_id === currentUserId;
                      return (
                        <div
                          key={m.id}
                          className={`chat-msg-row ${isMine ? 'mine' : 'theirs'}`}
                        >
                          <div className="chat-msg-meta">
                            <span className="chat-msg-sender">
                              {isMine ? 'Kamu' : `${m.sender_name} (${m.sender_college})`}
                            </span>
                            <span>·</span>
                            <span className="chat-msg-time">{formatChatTime(m.created_at)}</span>
                          </div>
                          <div className="chat-bubble">{m.content}</div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form className="chat-composer" onSubmit={handleSendAllChat}>
                  <input
                    type="text"
                    placeholder={
                      currentUser
                        ? `Kirim pesan publik sebagai ${currentUser.name}...`
                        : 'Pilih atau buat akun terlebih dahulu'
                    }
                    value={allChatInput}
                    disabled={!currentUser || sendingAllChat}
                    onChange={(e) => setAllChatInput(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={!currentUser || sendingAllChat || !allChatInput.trim()}
                  >
                    <Send size={14} /> Kirim
                  </button>
                </form>
              </div>
            )}

            {chatMode === 'direct' && (
              <div className="dm-layout">
                <aside className="dm-sidebar">
                  <div className="dm-sidebar-section">Percakapan &amp; Permintaan DM</div>
                  <div className="dm-thread-list">
                    {dmThreads.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`dm-thread-btn ${
                          activeDmPartnerId === t.partner_id ? 'active' : ''
                        }`}
                        onClick={() => {
                          setActiveDmPartnerId(t.partner_id);
                          setDmError('');
                        }}
                      >
                        <div className="account-option-info">
                          <div
                            className="avatar-fill"
                            style={{
                              width: 34,
                              height: 34,
                              fontSize: 11,
                              background: t.partner_profile.avatar_color,
                            }}
                          >
                            {initials(t.partner_profile.name)}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div className="account-option-name">
                              {t.partner_profile.name}
                            </div>
                            <div className="account-option-sub">
                              {t.last_message
                                ? `${t.last_message.content.slice(0, 28)}${
                                    t.last_message.content.length > 28 ? '...' : ''
                                  }`
                                : t.partner_profile.college}
                            </div>
                          </div>
                        </div>

                        {t.requires_acceptance ? (
                          <span className="dm-status-pill dm-status-pending">Butuh Acc</span>
                        ) : t.is_friend ? (
                          <span className="dm-status-pill dm-status-friend">Teman</span>
                        ) : t.status === 'pending' ? (
                          <span className="dm-status-pill dm-status-pending">Pending</span>
                        ) : null}
                      </button>
                    ))}

                    <div className="dm-sidebar-section">Mulai Pesan Baru</div>
                    {otherAccounts
                      .filter((p) => !dmThreads.some((t) => t.partner_id === p.id))
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`dm-thread-btn ${
                            activeDmPartnerId === p.id ? 'active' : ''
                          }`}
                          onClick={() => {
                            setActiveDmPartnerId(p.id);
                            setDmError('');
                          }}
                        >
                          <div className="account-option-info">
                            <div
                              className="avatar-fill"
                              style={{
                                width: 32,
                                height: 32,
                                fontSize: 11,
                                background: p.avatar_color,
                              }}
                            >
                              {initials(p.name)}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div className="account-option-name">{p.name}</div>
                              <div className="account-option-sub">
                                {p.college} · {p.major}
                              </div>
                            </div>
                          </div>
                          {p.friend_status === 'accepted' && (
                            <span className="dm-status-pill dm-status-friend">Teman</span>
                          )}
                        </button>
                      ))}
                  </div>
                </aside>

                <div className="chat-panel">
                  {!activeDmPartner ? (
                    <div
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 24,
                        textAlign: 'center',
                        color: 'var(--ink-muted)',
                      }}
                    >
                      Pilih mahasiswa di sebelah kiri untuk melihat atau memulai obrolan pribadi.
                    </div>
                  ) : (
                    <>
                      <div className="chat-panel-header">
                        <div className="account-option-info">
                          <div
                            className="avatar-fill"
                            style={{
                              width: 34,
                              height: 34,
                              fontSize: 11,
                              background: activeDmPartner.avatar_color,
                            }}
                          >
                            {initials(activeDmPartner.name)}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>
                              {activeDmPartner.name}{' '}
                              <span className="campus-tag">{activeDmPartner.college}</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                              {dmThreadMeta?.is_friend
                                ? 'Sudah berteman · DM Pribadi langsung terbuka'
                                : dmThreadMeta?.status === 'accepted'
                                  ? 'Permintaan pesan diterima · DM terbuka'
                                  : 'Belum berteman · Penerima perlu Acc pesan terlebih dahulu'}
                            </div>
                          </div>
                        </div>
                        <button className="btn-soft" onClick={loadChatData}>
                          <RefreshCw size={13} />
                        </button>
                      </div>

                      <div className="chat-messages-scroll">
                        {dmMessages.length === 0 ? (
                          <div
                            style={{
                              textAlign: 'center',
                              color: 'var(--ink-muted)',
                              marginTop: 40,
                              fontSize: 13,
                            }}
                          >
                            {dmThreadMeta?.is_friend
                              ? `Mulai obrolan pribadi dengan ${activeDmPartner.name}.`
                              : `Kirim pesan pertama ke ${activeDmPartner.name}. Karena belum berteman, ${activeDmPartner.name} perlu meng-Acc pesanmu dulu.`}
                          </div>
                        ) : (
                          dmMessages.map((m) => {
                            const isMine = m.sender_id === currentUserId;
                            return (
                              <div
                                key={m.id}
                                className={`chat-msg-row ${isMine ? 'mine' : 'theirs'}`}
                              >
                                <div className="chat-msg-meta">
                                  <span className="chat-msg-sender">
                                    {isMine ? 'Kamu' : activeDmPartner.name}
                                  </span>
                                  <span>·</span>
                                  <span className="chat-msg-time">
                                    {formatChatTime(m.created_at)}
                                  </span>
                                </div>
                                <div className="chat-bubble">{m.content}</div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {dmThreadMeta?.requires_acceptance && dmThreadMeta.id && (
                        <div className="dm-request-banner">
                          <div style={{ fontSize: 12.5 }}>
                            <strong>{activeDmPartner.name}</strong> belum berteman denganmu dan
                            mengirim permintaan pesan. Terima untuk membalas?
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              className="btn-primary"
                              onClick={() => handleRespondDmRequest(dmThreadMeta.id!, 'accepted')}
                            >
                              <Check size={14} /> Terima Pesan (Acc)
                            </button>
                            <button
                              className="btn-soft"
                              onClick={() => handleRespondDmRequest(dmThreadMeta.id!, 'declined')}
                            >
                              <X size={14} /> Tolak
                            </button>
                          </div>
                        </div>
                      )}

                      {dmThreadMeta?.status === 'declined' && !dmThreadMeta.is_friend && (
                        <div className="dm-request-banner">
                          <div style={{ fontSize: 12.5, color: 'var(--danger-hover)' }}>
                            Permintaan pesan pada percakapan ini telah ditolak.
                          </div>
                        </div>
                      )}

                      {dmError && (
                        <div className="error-banner" style={{ margin: '8px 14px 0' }}>
                          {dmError}
                        </div>
                      )}

                      <form className="chat-composer" onSubmit={handleSendDm}>
                        <input
                          type="text"
                          placeholder={
                            dmThreadMeta?.requires_acceptance
                              ? 'Acc permintaan pesan dulu untuk membalas...'
                              : `Tulis pesan pribadi ke ${activeDmPartner.name}...`
                          }
                          value={dmInput}
                          disabled={
                            !currentUser ||
                            sendingDm ||
                            Boolean(dmThreadMeta?.requires_acceptance) ||
                            (dmThreadMeta?.status === 'declined' && !dmThreadMeta.is_friend)
                          }
                          onChange={(e) => setDmInput(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="btn-primary"
                          disabled={
                            !currentUser ||
                            sendingDm ||
                            !dmInput.trim() ||
                            Boolean(dmThreadMeta?.requires_acceptance) ||
                            (dmThreadMeta?.status === 'declined' && !dmThreadMeta.is_friend)
                          }
                        >
                          <Send size={14} /> Kirim
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 3: NEWS & LOMBA */}
        {activeTab === 'news' && (
          <>
            <div className="page-header">
              <div>
                <h1 className="page-title">Info Lomba, Bootcamp &amp; Beasiswa</h1>
                <p className="page-subtitle">
                  Scraping otomatis lomba nasional Indonesia, hackathon, bootcamp, dan beasiswa.
                </p>
              </div>
              <button
                className="btn-soft"
                onClick={handleScrapeNow}
                disabled={scraping}
              >
                <RefreshCw size={13} className={scraping ? 'spin' : ''} />
                {scraping ? 'Memperbarui...' : 'Perbarui Data'}
              </button>
            </div>

            {scrapeInfo && (
              <div
                style={{
                  fontSize: 12.5,
                  color: 'var(--accent-hover)',
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent-border)',
                  padding: '8px 12px',
                  borderRadius: 8,
                  marginBottom: 14,
                }}
              >
                {scrapeInfo}
              </div>
            )}

            <div className="news-filters-bar">
              <div className="chips-row">
                <span className="filter-group-label">Kategori:</span>
                {[
                  { value: 'All', label: 'Semua' },
                  { value: 'Competition', label: 'Lomba' },
                  { value: 'Hackathon', label: 'Hackathon' },
                  { value: 'Bootcamp', label: 'Bootcamp' },
                  { value: 'Scholarship', label: 'Beasiswa' },
                ].map((cat) => (
                  <button
                    key={cat.value}
                    className={`chip-btn ${eventCategory === cat.value ? 'active' : ''}`}
                    onClick={() => setEventCategory(cat.value)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="chips-row">
                <span className="filter-group-label">Lingkup:</span>
                {(
                  [
                    { value: 'All', label: 'Semua' },
                    { value: 'National', label: 'Nasional' },
                    { value: 'International', label: 'Internasional' },
                  ] as const
                ).map((sc) => (
                  <button
                    key={sc.value}
                    className={`chip-btn ${eventScope === sc.value ? 'scope-active' : ''}`}
                    onClick={() => setEventScope(sc.value)}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            {events.length === 0 ? (
              <div className="surface-card" style={{ textAlign: 'center', padding: 36 }}>
                <p style={{ fontWeight: 700, marginBottom: 6 }}>Belum ada event yang cocok</p>
                <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                  Coba ganti filter kategori atau lingkup (Nasional / Internasional).
                </p>
              </div>
            ) : (
              <div className="cards-grid">
                {events.map((ev) => {
                  const isOpen = expandedEventId === ev.id;
                  return (
                    <div key={ev.id} className="event-card">
                      <button
                        className="event-summary-btn"
                        onClick={() => setExpandedEventId(isOpen ? null : ev.id)}
                        aria-expanded={isOpen}
                      >
                        <div>
                          <div className="event-badges">
                            <span className={`event-cat-pill cat-${ev.category}`}>
                              {ev.category === 'Competition' ? 'Lomba' : ev.category}
                            </span>
                            <span className="event-scope-pill">
                              {ev.scope === 'National'
                                ? 'Nasional'
                                : ev.scope === 'International'
                                  ? 'Internasional'
                                  : ev.scope}
                            </span>
                          </div>
                          <div className="event-title">{ev.title}</div>
                        </div>
                        {isOpen ? (
                          <ChevronUp size={18} color="#71717a" />
                        ) : (
                          <ChevronDown size={18} color="#71717a" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="event-dropdown">
                          <div className="event-meta-grid">
                            <div className="event-meta-row">
                              <span className="meta-label">Jenis</span>
                              <span className="meta-value">{ev.category}</span>
                            </div>
                            <div className="event-meta-row">
                              <span className="meta-label">Pendaftaran</span>
                              <span className="meta-value">{ev.registration_date}</span>
                            </div>
                            <div className="event-meta-row">
                              <span className="meta-label">Biaya</span>
                              <span className="meta-value">
                                {ev.is_free ? 'Gratis' : ev.price}
                              </span>
                            </div>
                            <div className="event-meta-row">
                              <span className="meta-label">Lingkup</span>
                              <span className="meta-value">
                                {ev.scope === 'National'
                                  ? 'Nasional'
                                  : ev.scope === 'International'
                                    ? 'Internasional'
                                    : ev.scope}
                              </span>
                            </div>
                            <div className="event-meta-row">
                              <span className="meta-label">Lokasi</span>
                              <span className="meta-value">
                                {ev.mode === 'Online'
                                  ? 'Online'
                                  : `Offline — ${ev.location_detail}`}
                              </span>
                            </div>
                          </div>

                          <a
                            href={ev.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="event-source-link"
                          >
                            <span>Buka Info Resmi ({ev.source_name})</span>
                            <ExternalLink size={14} />
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* TAB 4: FRIEND REQUESTS */}
        {activeTab === 'requests' && (
          <>
            <div className="page-header">
              <div>
                <h1 className="page-title">Permintaan Pertemanan</h1>
                <p className="page-subtitle">
                  Terima permintaan untuk membuka kontak WhatsApp, Instagram, dan DM langsung.
                </p>
              </div>
            </div>

            {requests.length === 0 ? (
              <div className="surface-card" style={{ textAlign: 'center', padding: 36 }}>
                <p style={{ fontWeight: 700, marginBottom: 6 }}>Belum ada permintaan pertemanan</p>
                <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                  Kirim permintaan dari tab Buddies, atau ganti akun di pojok kanan atas untuk mencoba.
                </p>
              </div>
            ) : (
              <div className="cards-grid">
                {requests.map((req) => (
                  <div key={req.id} className="surface-card">
                    <div className="buddy-header">
                      <div className="buddy-user">
                        <div
                          className="avatar-fill"
                          style={{
                            background: req.other_profile?.avatar_color ?? '#0F766E',
                          }}
                        >
                          {req.other_profile ? initials(req.other_profile.name) : '?'}
                        </div>
                        <div>
                          <div className="buddy-name">
                            <span>{req.other_profile?.name ?? 'Mahasiswa'}</span>
                            {req.other_profile && (
                              <span className="campus-tag">{req.other_profile.college}</span>
                            )}
                          </div>
                          <div className="buddy-major">
                            {req.other_profile?.major} ·{' '}
                            {req.direction === 'incoming' ? 'Masuk' : 'Terkirim'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {req.status === 'pending' && req.direction === 'incoming' && (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          className="btn-primary"
                          onClick={() => handleRespondRequest(req.id, 'accepted')}
                        >
                          <Check size={14} /> Terima
                        </button>
                        <button
                          className="btn-soft"
                          onClick={() => handleRespondRequest(req.id, 'declined')}
                        >
                          <X size={14} /> Tolak
                        </button>
                      </div>
                    )}

                    {req.status === 'pending' && req.direction === 'outgoing' && (
                      <span className="contact-locked">
                        <Lock size={12} /> Menunggu persetujuan
                      </span>
                    )}

                    {req.status === 'accepted' && req.other_profile && (
                      <div className="contact-unlocked">
                        <div className="contact-unlocked-title">
                          <Unlock size={13} /> Berteman · Kontak Terbuka
                        </div>
                        {req.other_profile.whatsapp && (
                          <div>
                            <strong>WhatsApp:</strong> {req.other_profile.whatsapp}
                          </div>
                        )}
                        {req.other_profile.instagram && (
                          <div>
                            <strong>Instagram:</strong> {req.other_profile.instagram}
                          </div>
                        )}
                      </div>
                    )}

                    {req.status === 'declined' && (
                      <span className="contact-locked">Ditolak</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 5: PROFILE */}
        {activeTab === 'profile' && currentUser && (
          <div className="profile-container">
            <div className="profile-header-card">
              <div className="buddy-user">
                <div
                  className="avatar-fill"
                  style={{
                    width: 56,
                    height: 56,
                    fontSize: 18,
                    background: currentUser.avatar_color,
                  }}
                >
                  {initials(currentUser.name)}
                </div>
                <div>
                  <div className="buddy-name" style={{ fontSize: 20 }}>
                    <span>{currentUser.name}</span>
                    <span className="campus-tag">{currentUser.college}</span>
                  </div>
                  <div className="buddy-major" style={{ fontSize: 13.5 }}>
                    {currentUser.major}
                  </div>
                </div>
              </div>

              <button
                className="btn-ink"
                onClick={() => setShowBiodataModal(true)}
              >
                <Plus size={14} /> Buat Akun Baru
              </button>
            </div>

            <div className="profile-cards">
              <div className="surface-card">
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
                    Deskripsi Belajar &amp; Karakter
                  </div>
                  <p
                    className={`buddy-desc ${
                      currentUser.description === 'this user doesnt have any description yet'
                        ? 'is-empty'
                        : ''
                    }`}
                    style={{ marginBottom: 0 }}
                  >
                    {currentUser.description}
                  </p>
                </div>
              </div>

              <div className="surface-card">
                <div>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 13,
                      marginBottom: 6,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Lock size={14} color="#0F766E" /> Kontak Pribadi
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 10 }}>
                    Hanya terlihat oleh teman yang sudah kamu terima.
                  </p>
                  {currentUser.whatsapp && (
                    <div style={{ fontSize: 13, marginBottom: 4 }}>
                      <strong>WhatsApp:</strong> {currentUser.whatsapp}
                    </div>
                  )}
                  {currentUser.instagram && (
                    <div style={{ fontSize: 13 }}>
                      <strong>Instagram:</strong> {currentUser.instagram}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="danger-zone">
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--danger-hover)' }}>
                  Hapus Akun Permanen
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                  Akun yang dihapus akan langsung hilang dari daftar Buddies beserta seluruh riwayat pesan dan pertemanannya.
                </p>
              </div>
              <button
                className="btn-danger-solid"
                onClick={() => {
                  setDeleteError('');
                  setShowDeleteModal(true);
                }}
              >
                <Trash2 size={14} /> Hapus Akun
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Bottom Navigation Bar */}
      <nav className="bottom-nav" aria-label="Main Navigation">
        <div className="bottom-nav-inner">
          <button
            className={`nav-btn ${activeTab === 'buddies' ? 'active' : ''}`}
            onClick={() => setActiveTab('buddies')}
          >
            <Home size={19} />
            <span>Buddies</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            <MessageSquare size={19} />
            {pendingDmRequestCount > 0 && (
              <span className="nav-badge">{pendingDmRequestCount}</span>
            )}
            <span>Chat</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'news' ? 'active' : ''}`}
            onClick={() => setActiveTab('news')}
          >
            <Compass size={19} />
            <span>Lomba</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => setActiveTab('requests')}
          >
            <Bell size={19} />
            {pendingIncomingCount > 0 && (
              <span className="nav-badge">{pendingIncomingCount}</span>
            )}
            <span>Requests</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <User size={19} />
            <span>Profil</span>
          </button>
        </div>
      </nav>

      {/* Biodata / Create Account Modal */}
      {showBiodataModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Buat Akun Ruang Antara</h2>
              <button
                onClick={() => setShowBiodataModal(false)}
                className="btn-soft"
                style={{ padding: 6 }}
                aria-label="Tutup modal"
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
                  <option value="">-- Pilih salah satu dari 5 kampus --</option>
                  {colleges.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="biodata-major">
                  Program Studi / Jurusan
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
                    {formCollege ? '-- Pilih jurusan --' : '-- Pilih kampus dulu --'}
                  </option>
                  {availableFormMajors.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="biodata-desc">
                  Deskripsi (Opsional)
                </label>
                <p className="form-hint">
                  Tidak wajib diisi. Jika dikosongkan akan tampil sebagai{' '}
                  <em>&quot;this user doesnt have any description yet&quot;</em>.
                </p>
                <textarea
                  id="biodata-desc"
                  className="form-control"
                  rows={3}
                  placeholder="Opsional: tulis keahlian, topik yang ingin dipelajari, atau gaya belajarmu..."
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="biodata-wa">
                  Nomor WhatsApp (Privat)
                </label>
                <input
                  id="biodata-wa"
                  className="form-control"
                  type="text"
                  placeholder="cth. +62 812-3456-7890"
                  value={formWhatsapp}
                  onChange={(e) => setFormWhatsapp(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="biodata-ig">
                  Instagram (Privat)
                </label>
                <input
                  id="biodata-ig"
                  className="form-control"
                  type="text"
                  placeholder="cth. @sarah.itb"
                  value={formInstagram}
                  onChange={(e) => setFormInstagram(e.target.value)}
                />
                <p className="form-hint" style={{ marginTop: 6 }}>
                  <Lock size={11} style={{ verticalAlign: 'middle' }} /> WA &amp; IG hanya dibuka setelah permintaan teman diterima.
                </p>
              </div>

              <button
                type="submit"
                className="btn-primary"
                disabled={submitting}
                style={{ width: '100%', padding: '10px 16px' }}
              >
                {submitting ? 'Menyimpan...' : 'Simpan & Masuk ke Ruang Antara'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && currentUser && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 420 }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>
              Hapus Akun {currentUser.name}?
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginBottom: 16 }}>
              Akun <strong>{currentUser.name}</strong> ({currentUser.college}) akan dihapus permanen dan tidak akan muncul lagi di daftar Buddies.
            </p>
            {deleteError && <div className="error-banner">{deleteError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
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
                <Trash2 size={14} />
                {deletingAccount ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
