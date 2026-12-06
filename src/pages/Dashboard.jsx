import { useCallback, useEffect, useMemo, useState } from 'react'
import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import {
  acceptConnectionRequest,
  addUserSkill,
  completeSessionApi,
  fetchConversations,
  fetchMatches,
  fetchReceivedRequests,
  fetchSessions,
  rejectConnectionRequest,
  removeUserSkill,
  sendConnectionRequest,
  updateUserSkill,
} from '../services/api.js'
import './Dashboard.css'

const NAV_TABS = [
  { id: 'overview', label: 'Overview', icon: '🏠' },
  { id: 'skills', label: 'My Skills', icon: '🎯' },
  { id: 'sessions', label: 'Sessions', icon: '📅' },
  { id: 'messages', label: 'Messages', icon: '💬' },
]

function Dashboard() {
  const { navigate } = useNavigation()
  const { user, token, setAuthSession } = useAuth()

  const [activeTab, setActiveTab] = useState('overview')
  const [sessions, setSessions] = useState([])
  const [requests, setRequests] = useState([])
  const [matches, setMatches] = useState([])
  const [threads, setThreads] = useState([])
  const [sentMatchIds, setSentMatchIds] = useState([])
  const [sendingMatchIds, setSendingMatchIds] = useState([])
  const [sessionFilter, setSessionFilter] = useState('all')
  const [newSkillType, setNewSkillType] = useState('learn')
  const [newSkillName, setNewSkillName] = useState('')
  const [newSkillLevel, setNewSkillLevel] = useState('Intermediate')
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')

  const learningSkills = useMemo(() => user?.learningSkills || [], [user])
  const teachingSkills = useMemo(() => user?.teachingSkills || [], [user])

  const loadDashboardData = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const [sessRes, reqRes, matchRes, convRes] = await Promise.all([
        fetchSessions({}, token),
        fetchReceivedRequests({ status: 'pending' }, token),
        fetchMatches({ limit: 4 }, token),
        fetchConversations(token),
      ])
      setSessions(sessRes?.data?.sessions || [])
      setRequests(reqRes?.data?.requests || [])
      setMatches(matchRes?.data?.matches || [])
      setThreads(convRes?.data?.conversations || [])
    } catch (err) {
      setToast(err?.message || 'Some dashboard items could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  const upcomingSessions = useMemo(
    () => sessions.filter((s) => s.status === 'scheduled' || s.status === 'pending'),
    [sessions]
  )
  const completedCount = useMemo(
    () => sessions.filter((s) => s.status === 'completed').length,
    [sessions]
  )
  const totalLearningHours = useMemo(
    () => learningSkills.reduce((sum, s) => sum + (s.hoursLogged || 0), 0),
    [learningSkills]
  )
  const unreadThreadsCount = useMemo(
    () => threads.filter((t) => (t.unreadCount || 0) > 0).length,
    [threads]
  )

  const handleBoostProgress = async (skill) => {
    try {
      const nextProgress = Math.min(100, (skill.progress || 0) + 10)
      const nextHours = (skill.hoursLogged || 0) + 1
      const res = await updateUserSkill(
        'learning',
        skill._id,
        { progress: nextProgress, hoursLogged: nextHours },
        token
      )
      if (res?.data?.user) {
        setAuthSession(token, res.data.user)
      }
      setToast(`Logged +1 learning hour for ${skill.name}!`)
    } catch (err) {
      setToast(err?.message || 'Could not update skill progress.')
    }
  }

  const handleRemoveSkill = async (type, skillEntryId, name) => {
    try {
      const res = await removeUserSkill(type, skillEntryId, token)
      if (res?.data?.user) {
        setAuthSession(token, res.data.user)
      }
      setToast(`Removed "${name}" from your ${type} skills.`)
    } catch (err) {
      setToast(err?.message || 'Could not remove skill.')
    }
  }

  const handleAddSkill = async (e) => {
    e.preventDefault()
    const trimmed = newSkillName.trim()
    if (!trimmed) return

    try {
      const target = newSkillType === 'learn' ? 'learning' : 'teaching'
      const res = await addUserSkill(
        target,
        { name: trimmed, level: newSkillLevel },
        token
      )
      if (res?.data?.user) {
        setAuthSession(token, res.data.user)
      }
      setNewSkillName('')
      setToast(`Added "${trimmed}" (${newSkillLevel}) to your ${target} skills!`)
    } catch (err) {
      setToast(err?.message || 'Could not add skill.')
    }
  }

  const handleCompleteSession = async (session) => {
    try {
      await completeSessionApi(session.id, token)
      setToast(`Marked "${session.skill}" as completed!`)
      await loadDashboardData()
    } catch (err) {
      setToast(err?.message || 'Could not mark session completed.')
    }
  }

  const handleRequestAction = async (req, accepted) => {
    try {
      if (accepted) {
        await acceptConnectionRequest(req.id, token)
        setToast(`Accepted connection request from ${req.partner?.name || 'peer'}!`)
      } else {
        await rejectConnectionRequest(req.id, token)
        setToast(`Declined request from ${req.partner?.name || 'peer'}.`)
      }
      await loadDashboardData()
    } catch (err) {
      setToast(err?.message || 'Could not process connection request.')
    }
  }

  const handleSendMatchRequest = async (match) => {
    const partner = match.user
    const partnerId = String(partner.id || partner._id || '')
    if (!partnerId || sentMatchIds.includes(partnerId) || sendingMatchIds.includes(partnerId)) {
      return
    }

    setSendingMatchIds((prev) => [...prev, partnerId])
    try {
      const skillToLearn =
        match.matchedSkills?.youLearn?.[0]?.offeredSkill || partner.teaches || ''
      const skillToTeach =
        match.matchedSkills?.youTeach?.[0]?.offeredSkill || user?.teaches || ''

      await sendConnectionRequest(
        {
          receiverId: partnerId,
          skillToLearn,
          skillToTeach,
          message: `Hi ${partner.name || partner.username}, we're a ${match.matchScore}! Would love to exchange skills.`,
        },
        token
      )
      setSentMatchIds((prev) => [...prev, partnerId])
      setToast(`Skill-exchange request sent to ${partner.name || partner.username}!`)
    } catch (err) {
      if (err?.status === 409) {
        setSentMatchIds((prev) => (prev.includes(partnerId) ? prev : [...prev, partnerId]))
        setToast(err?.message || 'Connection request already exists.')
        await loadDashboardData()
      } else {
        setToast(err?.message || 'Could not send request.')
      }
    } finally {
      setSendingMatchIds((prev) => prev.filter((id) => id !== partnerId))
    }
  }

  const filteredSessions = useMemo(() => {
    if (sessionFilter === 'all') return sessions
    if (sessionFilter === 'upcoming') {
      return sessions.filter((s) => s.status === 'scheduled' || s.status === 'pending')
    }
    return sessions.filter((s) => s.status === sessionFilter)
  }, [sessions, sessionFilter])

  const getTabBadge = (tabId) => {
    if (tabId === 'skills') return learningSkills.length + teachingSkills.length
    if (tabId === 'sessions') return upcomingSessions.length
    if (tabId === 'messages') return unreadThreadsCount > 0 ? unreadThreadsCount : null
    return null
  }

  const displayName = user?.name || user?.username || 'TaleX Member'
  const initials = user?.initials || displayName.slice(0, 2).toUpperCase()
  const gradient = user?.gradient || 'linear-gradient(135deg, #8B5CF6, #3B82F6)'

  return (
    <div className="dashboard-page">
      <Navbar />

      <div className="dashboard-shell">
        {/* Sidebar Navigation */}
        <aside className="dash-sidebar" aria-label="Dashboard navigation">
          <div className="sidebar-profile-mini">
            <div className="sidebar-avatar" style={{ background: gradient }}>
              {initials}
            </div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">{displayName}</div>
              <div className="sidebar-user-handle">
                {user?.username ? `@${user.username}` : user?.email}
              </div>
            </div>
          </div>

          <nav className="sidebar-nav">
            {NAV_TABS.map((tab) => {
              const badge = getTabBadge(tab.id)
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`sidebar-nav-btn${activeTab === tab.id ? ' active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <span className="sidebar-nav-left">
                    <span aria-hidden="true">{tab.icon}</span>
                    <span>{tab.label}</span>
                  </span>
                  {badge !== null && <span className="sidebar-badge">{badge}</span>}
                </button>
              )
            })}
          </nav>

          <button
            type="button"
            className="sidebar-explore-cta"
            onClick={() => navigate('/explore')}
          >
            🔍 Discover Skill Partners
          </button>
        </aside>

        {/* Main Content */}
        <main className="dash-main">
          {toast && (
            <div className="dash-toast" role="status">
              <span>✓ {toast}</span>
              <button
                type="button"
                className="dash-toast-close"
                onClick={() => setToast('')}
                aria-label="Dismiss notification"
              >
                ✕
              </button>
            </div>
          )}

          {/* Welcome Section */}
          <section className="welcome-card" aria-label="User welcome">
            <div className="welcome-left">
              <div className="welcome-avatar" style={{ background: gradient }}>
                {initials}
              </div>
              <div className="welcome-info">
                <span className="welcome-eyebrow">
                  ⭐ {user?.rating?.average ? `${user.rating.average} Avg Rating` : 'Ready to Swap Skills'}
                </span>
                <h1 className="welcome-title">Welcome back, {displayName}!</h1>
                <p className="welcome-meta">
                  {user?.username ? `@${user.username} · ` : ''}
                  {user?.collegeOrOrganization || 'Complete your profile to boost matches'}
                </p>
              </div>
            </div>

            <div className="welcome-actions">
              <button
                type="button"
                className="dash-btn-secondary"
                onClick={() => navigate('/profile-setup')}
              >
                Edit Profile
              </button>
              <button
                type="button"
                className="dash-btn-primary"
                onClick={() => navigate('/explore')}
              >
                Find Skill Partners →
              </button>
            </div>
          </section>

          {/* Summary Cards */}
          <section className="summary-grid" aria-label="Dashboard summary">
            <div className="summary-card summary-blue">
              <div className="summary-top">
                <span className="summary-icon" aria-hidden="true">
                  📚
                </span>
                <span className="summary-trend">Active</span>
              </div>
              <div className="summary-value">{learningSkills.length}</div>
              <div className="summary-label">Skills Learning</div>
            </div>

            <div className="summary-card summary-purple">
              <div className="summary-top">
                <span className="summary-icon" aria-hidden="true">
                  🎓
                </span>
                <span className="summary-trend">
                  {user?.rating?.average ? `${user.rating.average} ★` : 'New'}
                </span>
              </div>
              <div className="summary-value">{teachingSkills.length}</div>
              <div className="summary-label">Skills Teaching</div>
            </div>

            <div className="summary-card summary-green">
              <div className="summary-top">
                <span className="summary-icon" aria-hidden="true">
                  ✅
                </span>
                <span className="summary-trend">{upcomingSessions.length} upcoming</span>
              </div>
              <div className="summary-value">{completedCount}</div>
              <div className="summary-label">Completed Sessions</div>
            </div>

            <div className="summary-card summary-orange">
              <div className="summary-top">
                <span className="summary-icon" aria-hidden="true">
                  ⏱️
                </span>
                <span className="summary-trend">Logged</span>
              </div>
              <div className="summary-value">{totalLearningHours}h</div>
              <div className="summary-label">Learning Hours</div>
            </div>
          </section>

          {/* ── OVERVIEW TAB ───────────────────────────────── */}
          {activeTab === 'overview' && (
            <>
              <div className="dash-grid-2">
                {/* Learning Goals Progress */}
                <section className="dash-panel">
                  <div className="panel-header">
                    <h2 className="panel-title">📈 Learning Goals</h2>
                    <button
                      type="button"
                      className="panel-link-btn"
                      onClick={() => setActiveTab('skills')}
                    >
                      Manage →
                    </button>
                  </div>

                  <div className="progress-list">
                    {learningSkills.length === 0 ? (
                      <p className="empty-muted">
                        Add skills you want to learn in the My Skills tab to unlock matches.
                      </p>
                    ) : (
                      learningSkills.map((skill) => (
                        <div key={skill._id || skill.name} className="progress-item">
                          <div className="progress-item-top">
                            <span className="progress-skill-name">
                              {skill.emoji || '🔍'} {skill.name} ({skill.level})
                            </span>
                            <span className="progress-pct">{skill.progress || 0}%</span>
                          </div>
                          <div className="progress-bar-track">
                            <div
                              className="progress-bar-fill fill-blue"
                              style={{ width: `${skill.progress || 0}%` }}
                            />
                          </div>
                          <div className="progress-item-bottom">
                            <span>{skill.hoursLogged || 0}h logged</span>
                            <button
                              type="button"
                              className="progress-boost-btn"
                              onClick={() => handleBoostProgress(skill)}
                              disabled={(skill.progress || 0) >= 100}
                            >
                              {(skill.progress || 0) >= 100 ? 'Completed ✓' : '+ Log 1h'}
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                {/* Upcoming Sessions */}
                <section className="dash-panel">
                  <div className="panel-header">
                    <h2 className="panel-title">📅 Upcoming Sessions</h2>
                    <button
                      type="button"
                      className="panel-link-btn"
                      onClick={() => navigate('/sessions')}
                    >
                      Manage Sessions →
                    </button>
                  </div>

                  <div className="sessions-list">
                    {loading ? (
                      <p className="empty-muted">Loading sessions...</p>
                    ) : upcomingSessions.length === 0 ? (
                      <p className="empty-muted">
                        No upcoming sessions scheduled. Connect with a peer to book one!
                      </p>
                    ) : (
                      upcomingSessions.map((sess) => (
                        <div key={sess.id} className="session-item">
                          <div className="session-left">
                            <div
                              className="session-avatar"
                              style={{ background: sess.partner?.gradient }}
                            >
                              {sess.partner?.initials || 'TX'}
                            </div>
                            <div className="session-info">
                              <div className="session-title">
                                {sess.skillEmoji || '📅'} {sess.skill}
                              </div>
                              <div className="session-meta">
                                <span
                                  className={`session-type-pill ${
                                    sess.role === 'Learning'
                                      ? 'type-learning'
                                      : 'type-teaching'
                                  }`}
                                >
                                  {sess.role}
                                </span>
                                {sess.date} · {sess.time}
                              </div>
                            </div>
                          </div>

                          <div className="session-actions">
                            {sess.meetingLink && (
                              <a
                                href={sess.meetingLink}
                                target="_blank"
                                rel="noreferrer"
                                className="mini-btn-primary"
                              >
                                Join Link
                              </a>
                            )}
                            <button
                              type="button"
                              className="mini-btn-outline"
                              onClick={() => handleCompleteSession(sess)}
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>

              <div className="dash-grid-2">
                {/* Pending Connection Requests */}
                <section className="dash-panel">
                  <div className="panel-header">
                    <h2 className="panel-title">
                      🤝 Pending Requests ({requests.length})
                    </h2>
                    <button
                      type="button"
                      className="panel-link-btn"
                      onClick={() => navigate('/connections')}
                    >
                      All Connections →
                    </button>
                  </div>

                  <div className="requests-list">
                    {requests.length === 0 ? (
                      <p className="empty-muted">
                        No pending requests right now. Check out your recommended matches!
                      </p>
                    ) : (
                      requests.map((req) => (
                        <div key={req.id} className="request-item">
                          <div className="request-top">
                            <div className="request-user">
                              <div
                                className="session-avatar"
                                style={{ background: req.partner?.gradient }}
                              >
                                {req.partner?.initials || 'TX'}
                              </div>
                              <div>
                                <div className="request-name">
                                  {req.partner?.name || req.partner?.username}
                                </div>
                                <div className="request-inst">
                                  {req.partner?.collegeOrOrganization || 'TaleX Peer'}
                                </div>
                              </div>
                            </div>
                            <span className="request-time">{req.timeAgo}</span>
                          </div>

                          <div className="request-swap-line">
                            Teaches <strong>{req.skillToTeach || req.partner?.teaches}</strong>{' '}
                            · Wants <strong>{req.skillToLearn || req.partner?.wants}</strong>
                          </div>

                          {req.message && (
                            <p className="request-msg">&ldquo;{req.message}&rdquo;</p>
                          )}

                          <div className="request-actions">
                            <button
                              type="button"
                              className="req-accept-btn"
                              onClick={() => handleRequestAction(req, true)}
                            >
                              ✓ Accept
                            </button>
                            <button
                              type="button"
                              className="req-decline-btn"
                              onClick={() => handleRequestAction(req, false)}
                            >
                              ✕ Decline
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                {/* Recommended Skill-Exchange Matches */}
                <section className="dash-panel">
                  <div className="panel-header">
                    <h2 className="panel-title">✨ Recommended Matches</h2>
                    <button
                      type="button"
                      className="panel-link-btn"
                      onClick={() => navigate('/explore')}
                    >
                      Explore All →
                    </button>
                  </div>

                  <div className="matches-list">
                    {matches.length === 0 ? (
                      <p className="empty-muted">
                        No new matches yet. Add more skills in My Skills or browse Explore!
                      </p>
                    ) : (
                      matches.map((match) => {
                        const partner = match.user
                        const partnerId = String(partner.id || partner._id || '')
                        const isSent = sentMatchIds.includes(partnerId)
                        const isSending = sendingMatchIds.includes(partnerId)
                        return (
                          <div key={partnerId} className="match-item">
                            <div className="session-left">
                              <div
                                className="session-avatar"
                                style={{ background: partner.gradient }}
                              >
                                {partner.initials}
                              </div>
                              <div className="session-info">
                                <div className="session-title">
                                  {partner.name || partner.username}
                                  <span className="match-score">{match.matchScore}</span>
                                </div>
                                <div className="session-meta">
                                  {partner.teaches || 'Skills'} ↔ {partner.wants || 'Learning'}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              className={`match-swap-btn${isSent ? ' sent' : ''}`}
                              disabled={isSent || isSending}
                              onClick={() => handleSendMatchRequest(match)}
                            >
                              {isSending ? 'Sending...' : isSent ? 'Request Sent ✓' : '🤝 Connect'}
                            </button>
                          </div>
                        )
                      })
                    )}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ── MY SKILLS TAB ──────────────────────────────── */}
          {activeTab === 'skills' && (
            <section className="dash-panel">
              <div className="panel-header">
                <h2 className="panel-title">🎯 My Learning &amp; Teaching Skills</h2>
              </div>

              <form className="add-skill-bar" onSubmit={handleAddSkill}>
                <select
                  className="add-skill-select"
                  value={newSkillType}
                  onChange={(e) => setNewSkillType(e.target.value)}
                  aria-label="Skill type"
                >
                  <option value="learn">Want to Learn</option>
                  <option value="teach">Can Teach</option>
                </select>
                <input
                  type="text"
                  className="add-skill-input"
                  placeholder="Add a skill (e.g. TypeScript, French, Piano)..."
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  aria-label="New skill name"
                />
                <select
                  className="add-skill-select"
                  value={newSkillLevel}
                  onChange={(e) => setNewSkillLevel(e.target.value)}
                  aria-label="Experience level"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
                <button type="submit" className="dash-btn-primary">
                  + Add Skill
                </button>
              </form>

              <h3 className="panel-title">📚 Skills I&rsquo;m Learning</h3>
              <div className="progress-list">
                {learningSkills.map((skill) => (
                  <div key={skill._id || skill.name} className="progress-item">
                    <div className="progress-item-top">
                      <span className="progress-skill-name">
                        {skill.emoji || '🔍'} {skill.name} · {skill.level}
                      </span>
                      <span className="progress-pct">{skill.progress || 0}%</span>
                    </div>
                    <div className="progress-bar-track">
                      <div
                        className="progress-bar-fill fill-blue"
                        style={{ width: `${skill.progress || 0}%` }}
                      />
                    </div>
                    <div className="progress-item-bottom">
                      <span>{skill.hoursLogged || 0}h logged</span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="progress-boost-btn"
                          onClick={() => handleBoostProgress(skill)}
                          disabled={(skill.progress || 0) >= 100}
                        >
                          {(skill.progress || 0) >= 100 ? 'Completed ✓' : '+ Log 1h'}
                        </button>
                        <button
                          type="button"
                          className="mini-btn-outline"
                          onClick={() =>
                            handleRemoveSkill('learning', skill._id, skill.name)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <h3 className="panel-title">🎓 Skills I&rsquo;m Teaching</h3>
              <div className="teaching-cards-grid">
                {teachingSkills.map((skill) => (
                  <div key={skill._id || skill.name} className="teaching-skill-card">
                    <div className="teaching-skill-top">
                      <span className="teaching-skill-title">
                        {skill.emoji || '🎓'} {skill.name}
                      </span>
                      <span className="status-completed-badge">{skill.level}</span>
                    </div>
                    <div className="teaching-skill-stats">
                      {skill.sessionsTaught || 0} sessions taught
                    </div>
                    <button
                      type="button"
                      className="mini-btn-outline"
                      onClick={() => handleRemoveSkill('teaching', skill._id, skill.name)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── SESSIONS TAB ───────────────────────────────── */}
          {activeTab === 'sessions' && (
            <section className="dash-panel">
              <div className="panel-header">
                <h2 className="panel-title">📅 Skill Exchange Sessions</h2>
                <div className="filter-tabs-row">
                  {['all', 'upcoming', 'completed'].map((filterKey) => (
                    <button
                      key={filterKey}
                      type="button"
                      className={`dash-filter-tab${sessionFilter === filterKey ? ' active' : ''}`}
                      onClick={() => setSessionFilter(filterKey)}
                    >
                      {filterKey.charAt(0).toUpperCase() + filterKey.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sessions-list">
                {filteredSessions.length === 0 ? (
                  <p className="empty-muted">
                    No sessions here yet. Go to the Sessions page to schedule one!
                  </p>
                ) : (
                  filteredSessions.map((sess) => (
                    <div key={sess.id} className="session-item">
                      <div className="session-left">
                        <div
                          className="session-avatar"
                          style={{ background: sess.partner?.gradient }}
                        >
                          {sess.partner?.initials || 'TX'}
                        </div>
                        <div className="session-info">
                          <div className="session-title">
                            {sess.skillEmoji || '📅'} {sess.skill}
                          </div>
                          <div className="session-meta">
                            <span
                              className={`session-type-pill ${
                                sess.role === 'Learning'
                                  ? 'type-learning'
                                  : 'type-teaching'
                              }`}
                            >
                              {sess.role}
                            </span>
                            With {sess.partner?.name || 'Partner'} · {sess.date} · {sess.time}
                          </div>
                        </div>
                      </div>

                      <div className="session-actions">
                        {sess.status === 'completed' ? (
                          <span className="status-completed-badge">✓ Completed</span>
                        ) : sess.status === 'cancelled' ? (
                          <span className="status-completed-badge">Cancelled</span>
                        ) : (
                          <button
                            type="button"
                            className="mini-btn-outline"
                            onClick={() => navigate('/sessions')}
                          >
                            Open in Sessions →
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* ── MESSAGES TAB ───────────────────────────────── */}
          {activeTab === 'messages' && (
            <section className="dash-panel">
              <div className="panel-header">
                <h2 className="panel-title">💬 Connected Conversations</h2>
                <button
                  type="button"
                  className="panel-link-btn"
                  onClick={() => navigate('/messages')}
                >
                  Open Full Chat →
                </button>
              </div>

              <div className="sessions-list">
                {threads.length === 0 ? (
                  <p className="empty-muted">
                    No active conversations yet. Accept a connection request to start chatting!
                  </p>
                ) : (
                  threads.map((t) => (
                    <div key={t.id} className="session-item">
                      <div className="session-left">
                        <div
                          className="session-avatar"
                          style={{ background: t.partner?.gradient }}
                        >
                          {t.partner?.initials || 'TX'}
                        </div>
                        <div className="session-info">
                          <div className="session-title">
                            {t.partner?.name || t.partner?.username}
                            {t.unreadCount > 0 && (
                              <span className="match-score">
                                {t.unreadCount} unread
                              </span>
                            )}
                          </div>
                          <div className="session-meta">
                            {t.lastMessage?.text || t.skillTopic || 'Start chatting'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="mini-btn-primary"
                        onClick={() =>
                          navigate('/messages', {
                            partner: t.partner?.id || t.partner?._id,
                          })
                        }
                      >
                        Open Chat
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </main>
      </div>

      <Footer />
    </div>
  )
}

export default Dashboard
