import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Home,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Unlock,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createProfile,
  fetchCampuses,
  fetchEvents,
  fetchFriendRequests,
  fetchProfiles,
  respondFriendRequest,
  sendFriendRequest,
  triggerScrape,
} from './api';
import { BuddyProfile, College, EventNewsItem, FriendRequestItem } from './types';

type Tab = 'buddies' | 'news' | 'requests' | 'profile';
type ScopeFilter = 'All' | 'National' | 'International';

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('buddies');
  const [colleges, setColleges] = useState<College[]>([]);
  const [majorsByCollege, setMajorsByCollege] = useState<Record<College, string[]>>(
    {} as Record<College, string[]>
  );

  const [allProfiles, setAllProfiles] = useState<BuddyProfile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [requests, setRequests] = useState<FriendRequestItem[]>([]);

  // Top-right Switch Account dropdown menu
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

  // Close switch account dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setShowAccountMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Load initial campus options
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

  // First boot: load unfiltered profiles so we can pick a default demo user
  useEffect(() => {
    fetchProfiles({}).then((profs) => {
      setAllProfiles(profs);
      if (profs.length > 0 && !currentUserId) {
        setCurrentUserId(profs[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (currentUserId) {
      loadProfilesAndRequests(currentUserId);
    }
  }, [currentUserId, loadProfilesAndRequests]);

  useEffect(() => {
    fetchEvents(eventCategory, eventScope).then(setEvents);
  }, [eventCategory, eventScope]);

  const [switcherList, setSwitcherList] = useState<BuddyProfile[]>([]);
  useEffect(() => {
    fetchProfiles({ viewerId: currentUserId || undefined }).then(setSwitcherList);
  }, [currentUserId]);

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

  const visibleBuddies = useMemo(
    () => allProfiles.filter((p) => p.id !== currentUserId),
    [allProfiles, currentUserId]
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
    await loadProfilesAndRequests(currentUserId);
  }

  async function handleCreateBiodata(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!formCollege) {
      setFormError('Please select your college from the dropdown.');
      return;
    }
    if (!formMajor) {
      setFormError('Please select your major from the dropdown.');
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
      setFormError(err instanceof Error ? err.message : 'Failed to save biodata');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleScrapeNow() {
    setScraping(true);
    setScrapeInfo('');
    try {
      const res = await triggerScrape();
      setScrapeInfo(
        `Updated ${res.totalEvents} events (${res.liveScrapedCount} live-scraped).`
      );
      const filtered = res.events.filter((e) => {
        if (eventCategory !== 'All' && e.category !== eventCategory) return false;
        if (eventScope !== 'All' && e.scope !== eventScope) return false;
        return true;
      });
      setEvents(filtered);
    } catch {
      setScrapeInfo('Scrape failed; showing cached events.');
    } finally {
      setScraping(false);
    }
  }

  return (
    <div className="app-outer">
      <div className="app-shell">
        {/* Top Header */}
        <header className="top-header">
          <div className="header-inner">
            <div className="brand-logo">
              <span className="brand-dot" />
              <span>Ruang Antara</span>
            </div>

            <div className="account-menu-wrap" ref={accountMenuRef}>
              <button
                type="button"
                className="account-pill"
                aria-label="Switch Account or Login"
                aria-expanded={showAccountMenu}
                onClick={() => setShowAccountMenu((prev) => !prev)}
                title="Switch active student or create new account"
              >
                <div
                  className="avatar-fill"
                  style={{
                    width: 26,
                    height: 26,
                    fontSize: 10,
                    border: 'none',
                    background: currentUser?.avatar_color ?? '#2563eb',
                  }}
                >
                  {currentUser ? initials(currentUser.name) : '?'}
                </div>
                <span className="account-pill-label">
                  {currentUser ? `${currentUser.name} (${currentUser.college})` : 'Switch Account'}
                </span>
                <ChevronDown size={14} color="#64748b" />
              </button>

              {showAccountMenu && (
                <div className="account-dropdown" role="menu">
                  <div className="account-dropdown-title">Switch Account</div>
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
                                border: 'none',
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
                          {isActive && <Check size={15} color="#2563eb" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="account-divider" />

                  <button
                    type="button"
                    className="account-create-btn"
                    onClick={() => {
                      setShowAccountMenu(false);
                      setShowBiodataModal(true);
                    }}
                  >
                    <Plus size={15} />
                    <span>Login / Buat Akun Baru</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="main-content">
          {activeTab === 'buddies' && (
            <>
              <div className="filter-box">
                <div className="search-input-wrap">
                  <Search size={16} color="#64748b" />
                  <input
                    type="text"
                    placeholder="Search subject (e.g. Calculus, React) or character..."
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
                    <option value="">All 5 Campuses</option>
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
                      {filterCollege ? 'All Majors' : 'Pick Campus First'}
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
                <div className="buddy-card" style={{ textAlign: 'center', padding: 32 }}>
                  <p style={{ fontWeight: 700, marginBottom: 6 }}>No study buddies matched</p>
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    Try clearing the major or keyword filter, or add your biodata via Switch Account at the top right.
                  </p>
                </div>
              ) : (
                <div className="cards-grid">
                  {visibleBuddies.map((buddy) => (
                    <article key={buddy.id} className="buddy-card">
                      <div>
                        <div className="buddy-header">
                          <div className="buddy-user">
                            <div className="avatar-circle">
                              <div
                                className="avatar-fill"
                                style={{ background: buddy.avatar_color }}
                              >
                                {initials(buddy.name)}
                              </div>
                            </div>
                            <div>
                              <div className="buddy-name">
                                <span>{buddy.name}</span>
                                <span className="campus-badge">{buddy.college}</span>
                              </div>
                              <div className="buddy-major">{buddy.major}</div>
                            </div>
                          </div>
                        </div>

                        <p className="buddy-desc">{buddy.description}</p>
                      </div>

                      <div className="buddy-footer">
                        {buddy.friend_status === 'none' && (
                          <>
                            <span className="contact-locked">
                              <Lock size={12} /> WA / IG hidden until accepted
                            </span>
                            <button
                              className="btn-primary"
                              onClick={() => handleSendRequest(buddy.id)}
                            >
                              <UserPlus size={14} /> Add Buddy
                            </button>
                          </>
                        )}

                        {buddy.friend_status === 'pending_sent' && (
                          <>
                            <span className="contact-locked">
                              <Lock size={12} /> Waiting for acceptance
                            </span>
                            <span className="btn-soft" style={{ cursor: 'default' }}>
                              Request Sent
                            </span>
                          </>
                        )}

                        {buddy.friend_status === 'pending_received' && buddy.friend_request_id && (
                          <>
                            <span className="contact-locked">
                              <Lock size={12} /> Wants to study with you
                            </span>
                            <button
                              className="btn-primary"
                              onClick={() =>
                                handleRespondRequest(buddy.friend_request_id!, 'accepted')
                              }
                            >
                              <Check size={14} /> Accept Request
                            </button>
                          </>
                        )}

                        {buddy.friend_status === 'accepted' && (
                          <div className="contact-unlocked">
                            <div className="contact-unlocked-title">
                              <Unlock size={13} /> Connected! Contact Unlocked:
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
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'news' && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 14,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 800 }}>Upcoming Event News</h2>
                  <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Auto-scraped Hackathons, Bootcamps &amp; Scholarships
                  </p>
                </div>
                <button
                  className="btn-soft"
                  onClick={handleScrapeNow}
                  disabled={scraping}
                  style={{ padding: '8px 14px', fontSize: 12.5 }}
                >
                  <RefreshCw size={13} className={scraping ? 'spin' : ''} />
                  {scraping ? 'Scraping...' : 'Refresh'}
                </button>
              </div>

              {scrapeInfo && (
                <div
                  style={{
                    fontSize: 12,
                    color: '#047857',
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    padding: '8px 12px',
                    borderRadius: 10,
                    marginBottom: 12,
                  }}
                >
                  {scrapeInfo}
                </div>
              )}

              <div className="news-filters-bar">
                <div className="chips-row">
                  <span className="filter-group-label">Kategori:</span>
                  {['All', 'Hackathon', 'Bootcamp', 'Scholarship'].map((cat) => (
                    <button
                      key={cat}
                      className={`chip-btn ${eventCategory === cat ? 'active' : ''}`}
                      onClick={() => setEventCategory(cat)}
                    >
                      {cat}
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
                <div className="buddy-card" style={{ textAlign: 'center', padding: 32 }}>
                  <p style={{ fontWeight: 700, marginBottom: 6 }}>No events matched</p>
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    Try switching the category or scope filter (Nasional / Internasional).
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
                                {ev.category}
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
                            <ChevronUp size={18} color="#64748b" />
                          ) : (
                            <ChevronDown size={18} color="#64748b" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="event-dropdown">
                            <div className="event-meta-grid">
                              <div className="event-meta-row">
                                <span className="meta-label">Kind</span>
                                <span className="meta-value">{ev.category}</span>
                              </div>
                              <div className="event-meta-row">
                                <span className="meta-label">Registration</span>
                                <span className="meta-value">{ev.registration_date}</span>
                              </div>
                              <div className="event-meta-row">
                                <span className="meta-label">Cost</span>
                                <span className="meta-value">
                                  {ev.is_free ? 'Free' : ev.price}
                                </span>
                              </div>
                              <div className="event-meta-row">
                                <span className="meta-label">Scope</span>
                                <span className="meta-value">{ev.scope}</span>
                              </div>
                              <div className="event-meta-row">
                                <span className="meta-label">Held At</span>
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
                              <span>Go to Official Info ({ev.source_name})</span>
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

          {activeTab === 'requests' && (
            <>
              <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 4 }}>
                Friend Requests
              </h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 16 }}>
                Accept a request to reveal each other&apos;s WhatsApp or Instagram tag.
              </p>

              {requests.length === 0 ? (
                <div className="buddy-card" style={{ textAlign: 'center', padding: 32 }}>
                  <p style={{ fontWeight: 700, marginBottom: 6 }}>No requests yet</p>
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    Send a study buddy request from the Buddies tab, or switch demo accounts at the top right.
                  </p>
                </div>
              ) : (
                <div className="cards-grid">
                  {requests.map((req) => (
                    <div key={req.id} className="buddy-card">
                      <div className="buddy-header">
                        <div className="buddy-user">
                          <div className="avatar-circle">
                            <div
                              className="avatar-fill"
                              style={{
                                background: req.other_profile?.avatar_color ?? '#2563eb',
                              }}
                            >
                              {req.other_profile ? initials(req.other_profile.name) : '?'}
                            </div>
                          </div>
                          <div>
                            <div className="buddy-name">
                              <span>{req.other_profile?.name ?? 'Student'}</span>
                              {req.other_profile && (
                                <span className="campus-badge">
                                  {req.other_profile.college}
                                </span>
                              )}
                            </div>
                            <div className="buddy-major">
                              {req.other_profile?.major} ·{' '}
                              {req.direction === 'incoming' ? 'Incoming' : 'Sent by you'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {req.status === 'pending' && req.direction === 'incoming' && (
                        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                          <button
                            className="btn-primary"
                            onClick={() => handleRespondRequest(req.id, 'accepted')}
                          >
                            <Check size={14} /> Accept
                          </button>
                          <button
                            className="btn-soft"
                            onClick={() => handleRespondRequest(req.id, 'declined')}
                          >
                            <X size={14} /> Decline
                          </button>
                        </div>
                      )}

                      {req.status === 'pending' && req.direction === 'outgoing' && (
                        <span className="contact-locked">
                          <Lock size={12} /> Pending approval
                        </span>
                      )}

                      {req.status === 'accepted' && req.other_profile && (
                        <div className="contact-unlocked">
                          <div className="contact-unlocked-title">
                            <Unlock size={13} /> Accepted! Contact Details:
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
                        <span className="contact-locked">Declined</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'profile' && currentUser && (
            <div className="profile-container">
              <div className="profile-banner">
                <div
                  className="profile-avatar-lg"
                  style={{ background: currentUser.avatar_color }}
                >
                  {initials(currentUser.name)}
                </div>
              </div>

              <div>
                <div className="buddy-name" style={{ fontSize: 22, marginBottom: 4 }}>
                  <span>{currentUser.name}</span>
                  <span className="campus-badge">{currentUser.college}</span>
                </div>
                <div className="buddy-major" style={{ fontSize: 13.5, marginBottom: 16 }}>
                  {currentUser.major}
                </div>

                <div className="profile-cards">
                  <div className="buddy-card">
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
                      Study Biodata &amp; Character
                    </div>
                    <p className="buddy-desc" style={{ marginBottom: 0 }}>
                      {currentUser.description}
                    </p>
                  </div>

                  <div className="buddy-card">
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
                        <Lock size={14} color="#2563eb" /> Private Contact Info
                      </div>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                        Only revealed to buddies after a friend request is accepted.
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

                <button
                  className="btn-primary"
                  style={{ width: '100%', justifyContent: 'center', padding: '12px 18px' }}
                  onClick={() => setShowBiodataModal(true)}
                >
                  <Sparkles size={15} /> Create New Student Biodata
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
              <Home size={20} />
              <span>Buddies</span>
            </button>

            <button
              className={`nav-btn ${activeTab === 'news' ? 'active' : ''}`}
              onClick={() => setActiveTab('news')}
            >
              <Compass size={20} />
              <span>News</span>
            </button>

            <button
              className={`nav-btn ${activeTab === 'requests' ? 'active' : ''}`}
              onClick={() => setActiveTab('requests')}
            >
              <Bell size={20} />
              {pendingIncomingCount > 0 && (
                <span className="nav-badge">{pendingIncomingCount}</span>
              )}
              <span>Requests</span>
            </button>

            <button
              className={`nav-btn ${activeTab === 'profile' ? 'active' : ''}`}
              onClick={() => setActiveTab('profile')}
            >
              <User size={20} />
              <span>Profile</span>
            </button>
          </div>
        </nav>

        {/* Biodata Input Modal */}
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
                <h2 style={{ fontSize: 18, fontWeight: 800 }}>Your Study Buddy Biodata</h2>
                <button
                  onClick={() => setShowBiodataModal(false)}
                  style={{
                    background: 'var(--bg-soft)',
                    border: 'none',
                    borderRadius: 999,
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {formError && <div className="error-banner">{formError}</div>}

              <form onSubmit={handleCreateBiodata}>
                <div className="form-group">
                  <label className="form-label" htmlFor="biodata-name">
                    Name
                  </label>
                  <input
                    id="biodata-name"
                    className="form-control"
                    type="text"
                    required
                    placeholder="e.g. Sarah Wijaya"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="biodata-college">
                    What College You Go To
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
                    <option value="">-- Select one of the 5 campuses --</option>
                    {colleges.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="biodata-major">
                    What Major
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
                      {formCollege ? '-- Select your major --' : '-- Pick a college first --'}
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
                    Description (Subjects &amp; Character)
                  </label>
                  <p className="form-hint">
                    Please include: <strong>(1)</strong> subjects you are good at,{' '}
                    <strong>(2)</strong> subjects you need teaching in, and{' '}
                    <strong>(3)</strong> your character as a whole so it&apos;s easier to
                    match!
                  </p>
                  <textarea
                    id="biodata-desc"
                    className="form-control"
                    rows={4}
                    required
                    placeholder="Good at: ...&#10;Need teaching: ...&#10;Character: ..."
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="biodata-wa">
                    WhatsApp Number (Private)
                  </label>
                  <input
                    id="biodata-wa"
                    className="form-control"
                    type="text"
                    placeholder="e.g. +62 812-3456-7890"
                    value={formWhatsapp}
                    onChange={(e) => setFormWhatsapp(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="biodata-ig">
                    Instagram Tag (Private)
                  </label>
                  <input
                    id="biodata-ig"
                    className="form-control"
                    type="text"
                    placeholder="e.g. @sarah.itb"
                    value={formInstagram}
                    onChange={(e) => setFormInstagram(e.target.value)}
                  />
                  <p className="form-hint" style={{ marginTop: 6 }}>
                    <Lock size={11} style={{ verticalAlign: 'middle' }} /> Your WhatsApp /
                    IG only shows after a friend request is sent and accepted.
                  </p>
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={submitting}
                  style={{ width: '100%', justifyContent: 'center', padding: '12px 18px' }}
                >
                  {submitting ? 'Saving Biodata...' : 'Save & Join Ruang Antara'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
