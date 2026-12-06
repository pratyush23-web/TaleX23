import { useCallback, useEffect, useMemo, useState } from 'react'
import { StarRating } from '../components/common/TeacherCard.jsx'
import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import {
  acceptConnectionRequest,
  cancelSentConnectionRequest,
  fetchAcceptedConnections,
  fetchReceivedRequests,
  fetchSentRequests,
  rejectConnectionRequest,
  removeConnection,
} from '../services/api.js'
import './Connections.css'

function dedupeByPartner(list) {
  const seen = new Set()
  return (list || []).filter((item) => {
    const partnerId = String(item?.partner?.id || item?.partner?._id || '')
    if (!partnerId || seen.has(partnerId)) return false
    seen.add(partnerId)
    return true
  })
}

function filterListByQuery(list, searchQuery) {
  const q = searchQuery.trim().toLowerCase()
  if (!q) return list
  return list.filter((item) => {
    const p = item.partner || {}
    return [
      p.name,
      p.username,
      p.collegeOrOrganization,
      p.locationText,
      item.skillToLearn,
      item.skillToTeach,
      p.teaches,
      p.wants,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q)
  })
}

function Connections() {
  const { navigate } = useNavigation()
  const { token } = useAuth()

  const [activeTab, setActiveTab] = useState('received')
  const [searchQuery, setSearchQuery] = useState('')
  const [receivedRequests, setReceivedRequests] = useState([])
  const [sentRequests, setSentRequests] = useState([])
  const [myConnections, setMyConnections] = useState([])
  const [selectedProfile, setSelectedProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busyIds, setBusyIds] = useState([])
  const [toast, setToast] = useState('')

  const loadAll = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const [recRes, sentRes, connRes] = await Promise.all([
        fetchReceivedRequests({}, token),
        fetchSentRequests({}, token),
        fetchAcceptedConnections(token),
      ])
      setReceivedRequests(dedupeByPartner(recRes?.data?.requests))
      setSentRequests(dedupeByPartner(sentRes?.data?.requests))
      setMyConnections(dedupeByPartner(connRes?.data?.connections))
    } catch (err) {
      setToast(err?.message || 'Unable to load connections.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleAcceptRequest = async (req) => {
    if (busyIds.includes(req.id)) return
    setBusyIds((prev) => [...prev, req.id])
    try {
      await acceptConnectionRequest(req.id, token)
      setToast(`Accepted ${req.partner?.name || 'user'}! Moved to My Connections.`)
      await loadAll()
    } catch (err) {
      setToast(err?.message || 'Failed to accept request.')
    } finally {
      setBusyIds((prev) => prev.filter((id) => id !== req.id))
    }
  }

  const handleRejectRequest = async (req) => {
    if (busyIds.includes(req.id)) return
    setBusyIds((prev) => [...prev, req.id])
    try {
      await rejectConnectionRequest(req.id, token)
      setToast(`Declined request from ${req.partner?.name || 'user'}.`)
      await loadAll()
    } catch (err) {
      setToast(err?.message || 'Failed to reject request.')
    } finally {
      setBusyIds((prev) => prev.filter((id) => id !== req.id))
    }
  }

  const handleDismissOrRemove = async (connId, label = 'Removed') => {
    if (busyIds.includes(connId)) return
    setBusyIds((prev) => [...prev, connId])
    try {
      await removeConnection(connId, token)
      setToast(label)
      await loadAll()
    } catch (err) {
      setToast(err?.message || 'Unable to remove connection.')
    } finally {
      setBusyIds((prev) => prev.filter((id) => id !== connId))
    }
  }

  const handleCancelSentRequest = async (req) => {
    if (busyIds.includes(req.id)) return
    setBusyIds((prev) => [...prev, req.id])
    try {
      await cancelSentConnectionRequest(req.id, token)
      setToast(`Cancelled request to ${req.partner?.name || 'user'}.`)
      await loadAll()
    } catch (err) {
      setToast(err?.message || 'Failed to cancel request.')
    } finally {
      setBusyIds((prev) => prev.filter((id) => id !== req.id))
    }
  }

  const filteredReceived = useMemo(
    () => filterListByQuery(receivedRequests, searchQuery),
    [receivedRequests, searchQuery]
  )
  const filteredSent = useMemo(
    () => filterListByQuery(sentRequests, searchQuery),
    [sentRequests, searchQuery]
  )
  const filteredConnections = useMemo(
    () => filterListByQuery(myConnections, searchQuery),
    [myConnections, searchQuery]
  )

  const pendingReceivedCount = receivedRequests.filter(
    (r) => r.status === 'pending'
  ).length

  return (
    <div className="connections-page">
      <Navbar />

      <main className="connections-main">
        {/* Header Card */}
        <section className="conn-header-card">
          <div>
            <span className="section-eyebrow">Skill Network</span>
            <h1 className="conn-title">Connections &amp; Requests</h1>
            <p className="conn-sub">
              Manage incoming requests, track sent swaps, and message accepted peers.
            </p>
          </div>
          <div className="conn-controls">
            <button
              type="button"
              className="conn-btn-primary"
              onClick={() => navigate('/explore')}
            >
              🔍 Find More Peers
            </button>
          </div>
        </section>

        {toast && (
          <div className="conn-toast" role="status">
            <span>✓ {toast}</span>
            <button
              type="button"
              onClick={() => setToast('')}
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        )}

        {/* Tabs & Search */}
        <div className="conn-toolbar">
          <div className="conn-tabs" role="tablist" aria-label="Connection categories">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'received'}
              className={`conn-tab-btn${activeTab === 'received' ? ' active' : ''}`}
              onClick={() => setActiveTab('received')}
            >
              📥 Received Requests
              <span className="conn-tab-count">{pendingReceivedCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sent'}
              className={`conn-tab-btn${activeTab === 'sent' ? ' active' : ''}`}
              onClick={() => setActiveTab('sent')}
            >
              📤 Sent Requests
              <span className="conn-tab-count">{sentRequests.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'connections'}
              className={`conn-tab-btn${activeTab === 'connections' ? ' active' : ''}`}
              onClick={() => setActiveTab('connections')}
            >
              🤝 My Connections
              <span className="conn-tab-count">{myConnections.length}</span>
            </button>
          </div>

          <input
            type="text"
            className="conn-search-input"
            placeholder="Filter by name, institution, or skill..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Filter connections"
          />
        </div>

        {loading ? (
          <div className="conn-empty">
            <div className="conn-empty-emoji">⏳</div>
            <h2>Loading your network...</h2>
          </div>
        ) : (
          <>
            {/* ── RECEIVED REQUESTS TAB ──────────────────────── */}
            {activeTab === 'received' &&
              (filteredReceived.length > 0 ? (
                <div className="conn-grid">
                  {filteredReceived.map((req) => {
                    const p = req.partner || {}
                    return (
                      <article key={req.id} className="conn-card">
                        <div className="conn-card-top">
                          <button
                            type="button"
                            className="conn-user-btn"
                            onClick={() => setSelectedProfile(p)}
                          >
                            <div
                              className="conn-avatar"
                              style={{ background: p.gradient }}
                            >
                              {p.initials}
                            </div>
                            <div>
                              <div className="conn-name-row">
                                <span className="conn-name">{p.name || p.username}</span>
                                {p.verified && <span className="conn-verified">✓</span>}
                              </div>
                              <div className="conn-inst">
                                🎓 {p.collegeOrOrganization || 'TaleX Member'}
                                {p.locationText ? ` · ${p.locationText}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="conn-badges-col">
                            <span
                              className={`status-pill ${
                                req.status === 'rejected'
                                  ? 'status-rejected'
                                  : 'status-pending'
                              }`}
                            >
                              {req.status === 'rejected' ? '✕ Rejected' : '⏳ Pending'}
                            </span>
                          </div>
                        </div>

                        <div className="conn-swap-box">
                          <div className="conn-swap-line">
                            <span className="conn-swap-tag tag-teaches">🎓 Teaches</span>
                            <strong>{req.skillToTeach || p.teaches || 'Skill Swap'}</strong>
                          </div>
                          <div className="conn-swap-line">
                            <span className="conn-swap-tag tag-wants">🔍 Wants</span>
                            <strong>{req.skillToLearn || p.wants || 'Skill Swap'}</strong>
                          </div>
                        </div>

                        {req.message && (
                          <p className="conn-msg">&ldquo;{req.message}&rdquo;</p>
                        )}

                        <div className="conn-meta-row">
                          <span>{req.learningOption || '1-on-1 Video Call'}</span>
                          <span>Received {req.timeAgo}</span>
                        </div>

                        <div className="conn-actions">
                          {req.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                className="conn-btn-accept"
                                disabled={busyIds.includes(req.id)}
                                onClick={() => handleAcceptRequest(req)}
                              >
                                ✓ Accept
                              </button>
                              <button
                                type="button"
                                className="conn-btn-reject"
                                disabled={busyIds.includes(req.id)}
                                onClick={() => handleRejectRequest(req)}
                              >
                                ✕ Reject
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="conn-btn-reject"
                              onClick={() =>
                                handleDismissOrRemove(req.id, 'Dismissed rejected request.')
                              }
                            >
                              Remove
                            </button>
                          )}
                          <button
                            type="button"
                            className="conn-btn-profile"
                            onClick={() => navigate('/profile', { id: p.id || p._id })}
                          >
                            View Profile
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="conn-empty">
                  <div className="conn-empty-emoji">📥</div>
                  <h2>No received requests</h2>
                  <p>Incoming skill-exchange requests from peers will appear here.</p>
                </div>
              ))}

            {/* ── SENT REQUESTS TAB ──────────────────────────── */}
            {activeTab === 'sent' &&
              (filteredSent.length > 0 ? (
                <div className="conn-grid">
                  {filteredSent.map((req) => {
                    const p = req.partner || {}
                    return (
                      <article key={req.id} className="conn-card">
                        <div className="conn-card-top">
                          <button
                            type="button"
                            className="conn-user-btn"
                            onClick={() => setSelectedProfile(p)}
                          >
                            <div
                              className="conn-avatar"
                              style={{ background: p.gradient }}
                            >
                              {p.initials}
                            </div>
                            <div>
                              <div className="conn-name-row">
                                <span className="conn-name">{p.name || p.username}</span>
                                {p.verified && <span className="conn-verified">✓</span>}
                              </div>
                              <div className="conn-inst">
                                🎓 {p.collegeOrOrganization || 'TaleX Member'}
                                {p.locationText ? ` · ${p.locationText}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="conn-badges-col">
                            <span
                              className={`status-pill ${
                                req.status === 'accepted'
                                  ? 'status-accepted'
                                  : req.status === 'rejected'
                                    ? 'status-rejected'
                                    : 'status-pending'
                              }`}
                            >
                              {req.status === 'accepted' && '✓ Accepted'}
                              {req.status === 'rejected' && '✕ Rejected'}
                              {req.status === 'pending' && '⏳ Pending'}
                            </span>
                          </div>
                        </div>

                        <div className="conn-swap-box">
                          <div className="conn-swap-line">
                            <span className="conn-swap-tag tag-teaches">
                              🎓 Learning from them
                            </span>
                            <strong>{req.skillToLearn || p.teaches || 'Skill Swap'}</strong>
                          </div>
                          <div className="conn-swap-line">
                            <span className="conn-swap-tag tag-wants">
                              🔄 Offering in return
                            </span>
                            <strong>{req.skillToTeach || p.wants || 'Skill Swap'}</strong>
                          </div>
                        </div>

                        {req.message && (
                          <p className="conn-msg">&ldquo;{req.message}&rdquo;</p>
                        )}

                        <div className="conn-meta-row">
                          <span>{req.learningOption || '1-on-1 Video Call'}</span>
                          <span>Sent {req.timeAgo}</span>
                        </div>

                        <div className="conn-actions">
                          {req.status === 'pending' && (
                            <button
                              type="button"
                              className="conn-btn-reject"
                              disabled={busyIds.includes(req.id)}
                              onClick={() => handleCancelSentRequest(req)}
                            >
                              Cancel Request
                            </button>
                          )}
                          <button
                            type="button"
                            className="conn-btn-profile"
                            onClick={() => navigate('/profile', { id: p.id || p._id })}
                          >
                            View Profile
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="conn-empty">
                  <div className="conn-empty-emoji">📤</div>
                  <h2>No sent requests</h2>
                  <p>Explore skills on TaleX to send your first skill-exchange request!</p>
                </div>
              ))}

            {/* ── MY CONNECTIONS TAB ─────────────────────────── */}
            {activeTab === 'connections' &&
              (filteredConnections.length > 0 ? (
                <div className="conn-grid">
                  {filteredConnections.map((conn) => {
                    const p = conn.partner || {}
                    return (
                      <article key={conn.id} className="conn-card">
                        <div className="conn-card-top">
                          <button
                            type="button"
                            className="conn-user-btn"
                            onClick={() => setSelectedProfile(p)}
                          >
                            <div
                              className="conn-avatar"
                              style={{ background: p.gradient }}
                            >
                              {p.initials}
                            </div>
                            <div>
                              <div className="conn-name-row">
                                <span className="conn-name">{p.name || p.username}</span>
                                {p.verified && <span className="conn-verified">✓</span>}
                              </div>
                              <div className="conn-inst">
                                🎓 {p.collegeOrOrganization || 'TaleX Member'}
                                {p.locationText ? ` · ${p.locationText}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="conn-badges-col">
                            <span className="status-pill status-accepted">🤝 Connected</span>
                          </div>
                        </div>

                        <div className="conn-swap-box">
                          <div className="conn-swap-line">
                            <span className="conn-swap-tag tag-teaches">🎓 Teaches</span>
                            <strong>{p.teaches || conn.skillToLearn || 'Skill Swap'}</strong>
                          </div>
                          <div className="conn-swap-line">
                            <span className="conn-swap-tag tag-wants">🔍 Learning</span>
                            <strong>{p.wants || conn.skillToTeach || 'Skill Swap'}</strong>
                          </div>
                        </div>

                        <div className="conn-meta-row">
                          <span>Connected {conn.timeAgo}</span>
                          <span>⭐ {p.ratingValue || 0} ({p.reviewsCount || 0})</span>
                        </div>

                        <div className="conn-actions">
                          <button
                            type="button"
                            className="conn-btn-primary"
                            onClick={() =>
                              navigate('/sessions', { partner: p.id || p._id })
                            }
                          >
                            📅 Schedule Session
                          </button>
                          <button
                            type="button"
                            className="conn-btn-profile"
                            onClick={() =>
                              navigate('/messages', { partner: p.id || p._id })
                            }
                          >
                            💬 Message
                          </button>
                          <button
                            type="button"
                            className="conn-btn-profile"
                            onClick={() => navigate('/profile', { id: p.id || p._id })}
                          >
                            Profile
                          </button>
                          <button
                            type="button"
                            className="conn-btn-reject"
                            disabled={busyIds.includes(conn.id)}
                            onClick={() =>
                              handleDismissOrRemove(
                                conn.id,
                                `Removed connection with ${p.name || 'user'}.`
                              )
                            }
                          >
                            Remove
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="conn-empty">
                  <div className="conn-empty-emoji">🤝</div>
                  <h2>No connections yet</h2>
                  <p>
                    Accept incoming requests or explore compatible peers to start chatting
                    and scheduling sessions.
                  </p>
                </div>
              ))}
          </>
        )}
      </main>

      {/* Profile Preview Modal */}
      {selectedProfile && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedProfile.name} profile`}
          onClick={() => setSelectedProfile(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="conn-user-btn">
                <div
                  className="conn-avatar"
                  style={{ background: selectedProfile.gradient }}
                >
                  {selectedProfile.initials}
                </div>
                <div>
                  <div className="conn-name-row">
                    <span className="conn-name">{selectedProfile.name}</span>
                    {selectedProfile.verified && <span className="conn-verified">✓</span>}
                  </div>
                  <div className="conn-inst">
                    @{selectedProfile.username} · 🎓{' '}
                    {selectedProfile.collegeOrOrganization || 'TaleX Member'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={() => setSelectedProfile(null)}
                aria-label="Close profile modal"
              >
                ✕
              </button>
            </div>

            <div className="conn-meta-row">
              <StarRating rating={selectedProfile.ratingValue ?? 0} />
              <span>
                📍 {selectedProfile.locationText || 'Online'} · (
                {selectedProfile.reviewsCount ?? 0} reviews)
              </span>
            </div>

            <p className="modal-bio">{selectedProfile.bio || 'No bio added yet.'}</p>

            <div className="conn-swap-box">
              <div className="conn-swap-line">
                <span className="conn-swap-tag tag-teaches">🎓 Teaches</span>
                <strong>{selectedProfile.teaches || '—'}</strong>
              </div>
              <div className="conn-swap-line">
                <span className="conn-swap-tag tag-wants">🔍 Wants to Learn</span>
                <strong>{selectedProfile.wants || '—'}</strong>
              </div>
            </div>

            <div className="conn-actions">
              <button
                type="button"
                className="conn-btn-primary"
                onClick={() => {
                  const id = selectedProfile.id || selectedProfile._id
                  setSelectedProfile(null)
                  navigate('/profile', { id })
                }}
              >
                Open Full Profile →
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  )
}

export default Connections
