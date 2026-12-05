import { useCallback, useEffect, useMemo, useState } from 'react'
import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import {
  cancelSessionApi,
  completeSessionApi,
  confirmSessionApi,
  fetchAcceptedConnections,
  fetchSessionReviews,
  fetchSessions,
  scheduleSessionApi,
  submitReviewApi,
  updateSessionApi,
} from '../services/api.js'
import './Sessions.css'

const DURATION_OPTIONS = ['30 minutes', '1 hour', '2 hours']

function formatSessionTime(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return timeStr || ''
  const [hStr, mStr] = timeStr.split(':')
  const h = Number(hStr)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${mStr} ${suffix}`
}

function Sessions() {
  const { searchParams, navigate } = useNavigation()
  const { user, token } = useAuth()
  const preselectedPartnerParam = searchParams.get('partner') || ''
  const currentUserId = String(user?.id || user?._id || '')
  const todayIso = new Date().toISOString().split('T')[0]

  const [partners, setPartners] = useState([])
  const [sessions, setSessions] = useState([])
  const [reviewedSessionIds, setReviewedSessionIds] = useState([])
  const [activeTab, setActiveTab] = useState('upcoming')
  const [showScheduleForm, setShowScheduleForm] = useState(true)
  const [loading, setLoading] = useState(true)

  // Schedule form state
  const [partnerId, setPartnerId] = useState('')
  const [sessionRole, setSessionRole] = useState('learning') // 'learning' | 'teaching'
  const [selectedSkill, setSelectedSkill] = useState('')
  const [customSkill, setCustomSkill] = useState('')
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('18:00')
  const [duration, setDuration] = useState('1 hour')
  const [meetingLink, setMeetingLink] = useState('')
  const [note, setNote] = useState('')
  const [formErrors, setFormErrors] = useState({})
  const [toast, setToast] = useState('')

  // Reschedule state
  const [rescheduleId, setRescheduleId] = useState(null)
  const [rescheduleDate, setRescheduleDate] = useState('')
  const [rescheduleTime, setRescheduleTime] = useState('')
  const [rescheduleDuration, setRescheduleDuration] = useState('1 hour')
  const [rescheduleMeetingLink, setRescheduleMeetingLink] = useState('')
  const [rescheduleError, setRescheduleError] = useState('')

  // Review modal state
  const [reviewTargetSession, setReviewTargetSession] = useState(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [submittingReview, setSubmittingReview] = useState(false)

  const loadData = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const [connRes, sessRes] = await Promise.all([
        fetchAcceptedConnections(token),
        fetchSessions({}, token),
      ])

      const acceptedPartners = (connRes?.data?.connections || [])
        .map((c) => c.partner)
        .filter(Boolean)

      setPartners(acceptedPartners)

      const sessList = sessRes?.data?.sessions || []
      setSessions(sessList)

      // Check which completed sessions the current user already reviewed
      const completedList = sessList.filter((s) => s.status === 'completed')
      if (completedList.length > 0) {
        const revChecks = await Promise.all(
          completedList.map((s) =>
            fetchSessionReviews(s.id, token)
              .then((r) => ({
                sessionId: s.id,
                alreadyReviewed: (r?.data?.reviews || []).some(
                  (rev) => String(rev.reviewer?._id || rev.reviewer) === currentUserId
                ),
              }))
              .catch(() => ({ sessionId: s.id, alreadyReviewed: false }))
          )
        )
        setReviewedSessionIds(
          revChecks.filter((r) => r.alreadyReviewed).map((r) => r.sessionId)
        )
      } else {
        setReviewedSessionIds([])
      }

      if (acceptedPartners.length > 0) {
        const matchedPartner =
          acceptedPartners.find(
            (p) =>
              String(p.id || p._id) === preselectedPartnerParam ||
              p.username === preselectedPartnerParam
          ) || acceptedPartners[0]

        const nextPid = String(matchedPartner.id || matchedPartner._id)
        setPartnerId((prev) => prev || nextPid)
      }
    } catch (err) {
      setToast(err?.message || 'Unable to load sessions.')
    } finally {
      setLoading(false)
    }
  }, [token, preselectedPartnerParam, currentUserId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const selectedPartner = useMemo(
    () => partners.find((p) => String(p.id || p._id) === partnerId) || partners[0] || null,
    [partners, partnerId]
  )

  const availableSkills = useMemo(() => {
    if (sessionRole === 'teaching') {
      return (user?.teachingSkills || []).map((s) => s.name)
    }
    const partnerSkills = (selectedPartner?.teachingSkills || []).map((s) => s.name)
    const myLearnSkills = (user?.learningSkills || []).map((s) => s.name)
    return Array.from(new Set([...partnerSkills, ...myLearnSkills]))
  }, [sessionRole, selectedPartner, user])

  useEffect(() => {
    if (availableSkills.length > 0 && !availableSkills.includes(selectedSkill) && selectedSkill !== '__custom__') {
      setSelectedSkill(availableSkills[0])
    } else if (availableSkills.length === 0 && !selectedSkill) {
      setSelectedSkill('__custom__')
    }
  }, [availableSkills, selectedSkill])

  const handleScheduleSubmit = async (e) => {
    e.preventDefault()
    const nextErrors = {}
    const finalSkill =
      selectedSkill === '__custom__' ? customSkill.trim() : selectedSkill

    if (!selectedPartner) {
      nextErrors.partner = 'Please connect with a peer before scheduling.'
    }
    if (!finalSkill) {
      nextErrors.skill = 'Please select or enter the skill for this session.'
    }
    if (!date) {
      nextErrors.date = 'Please select a session date.'
    } else if (date < todayIso) {
      nextErrors.date = 'Please choose today or a future date.'
    }
    if (!startTime) {
      nextErrors.startTime = 'Please select a start time.'
    }
    if (meetingLink.trim()) {
      try {
        const parsed = new URL(meetingLink.trim())
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          nextErrors.meetingLink = 'Meeting link must start with http:// or https://'
        }
      } catch {
        nextErrors.meetingLink = 'Please enter a valid meeting URL (e.g. https://meet.google.com/...)'
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors)
      return
    }

    try {
      await scheduleSessionApi(
        {
          partnerId: selectedPartner.id || selectedPartner._id,
          role: sessionRole,
          skill: finalSkill,
          date,
          time: startTime,
          duration,
          meetingLink: meetingLink.trim(),
          note: note.trim(),
          requireConfirmation: true,
        },
        token
      )
      setFormErrors({})
      setNote('')
      setMeetingLink('')
      setCustomSkill('')
      setActiveTab('pending')
      setToast(
        `Session request sent to ${selectedPartner.name} for ${date} at ${formatSessionTime(startTime)}!`
      )
      await loadData()
    } catch (err) {
      setFormErrors({ submit: err?.message || 'Could not schedule session.' })
    }
  }

  const handleConfirmPending = async (sess) => {
    try {
      await confirmSessionApi(sess.id, token)
      setToast(`Confirmed "${sess.skill}" — moved to Upcoming!`)
      setActiveTab('upcoming')
      await loadData()
    } catch (err) {
      setToast(err?.message || 'Could not confirm session.')
    }
  }

  const handleMarkCompleted = async (sess) => {
    try {
      await completeSessionApi(sess.id, token)
      setToast(`Marked "${sess.skill}" as completed! You can now leave a review.`)
      setActiveTab('completed')
      await loadData()
    } catch (err) {
      setToast(err?.message || 'Could not complete session.')
    }
  }

  const handleCancelSession = async (sess) => {
    try {
      await cancelSessionApi(sess.id, token)
      setToast(`Cancelled session "${sess.skill}".`)
      await loadData()
    } catch (err) {
      setToast(err?.message || 'Could not cancel session.')
    }
  }

  const openReschedule = (sess) => {
    setRescheduleId(sess.id)
    setRescheduleDate(sess.date)
    setRescheduleTime(sess.time)
    setRescheduleDuration(sess.durationLabel || '1 hour')
    setRescheduleMeetingLink(sess.meetingLink || '')
    setRescheduleError('')
  }

  const handleSaveReschedule = async (sessionId) => {
    if (!rescheduleDate || !rescheduleTime) {
      setRescheduleError('Please select both a new date and start time.')
      return
    }
    if (rescheduleDate < todayIso) {
      setRescheduleError('Rescheduled date cannot be in the past.')
      return
    }

    try {
      await updateSessionApi(
        sessionId,
        {
          date: rescheduleDate,
          time: rescheduleTime,
          duration: rescheduleDuration,
          meetingLink: rescheduleMeetingLink.trim(),
        },
        token
      )
      setRescheduleId(null)
      setRescheduleError('')
      setToast('Session updated successfully!')
      await loadData()
    } catch (err) {
      setRescheduleError(err?.message || 'Failed to update session.')
    }
  }

  const handleOpenReviewModal = (sess) => {
    setReviewTargetSession(sess)
    setReviewRating(5)
    setReviewComment('')
    setReviewError('')
  }

  const handleSubmitReview = async (e) => {
    e.preventDefault()
    if (!reviewTargetSession) return
    setReviewError('')
    setSubmittingReview(true)
    try {
      await submitReviewApi(
        {
          sessionId: reviewTargetSession.id,
          rating: reviewRating,
          comment: reviewComment.trim(),
          skill: reviewTargetSession.skill,
        },
        token
      )
      setReviewedSessionIds((prev) => [...prev, reviewTargetSession.id])
      setToast(
        `Review submitted for ${reviewTargetSession.partner?.name || 'your partner'}!`
      )
      setReviewTargetSession(null)
    } catch (err) {
      setReviewError(err?.message || 'Failed to submit review.')
    } finally {
      setSubmittingReview(false)
    }
  }

  const upcomingSessions = useMemo(
    () => sessions.filter((s) => s.status === 'scheduled'),
    [sessions]
  )
  const pendingSessions = useMemo(
    () => sessions.filter((s) => s.status === 'pending'),
    [sessions]
  )
  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed'),
    [sessions]
  )

  const displayedSessions =
    activeTab === 'upcoming'
      ? upcomingSessions
      : activeTab === 'pending'
        ? pendingSessions
        : completedSessions

  return (
    <div className="sessions-page">
      <Navbar />

      <main className="sessions-main">
        {/* Header */}
        <section className="sessions-header-card">
          <div>
            <span className="section-eyebrow">Skill Sessions</span>
            <h1 className="sessions-title">Schedule &amp; Manage Sessions</h1>
            <p className="sessions-sub">
              Book 1-on-1 sessions with your accepted connections, share Google Meet links,
              and exchange post-session reviews.
            </p>
          </div>

          <button
            type="button"
            className="schedule-toggle-btn"
            onClick={() => setShowScheduleForm((s) => !s)}
          >
            {showScheduleForm ? 'Hide Schedule Form' : '+ Schedule New Session'}
          </button>
        </section>

        {toast && (
          <div className="sessions-toast" role="status">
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

        {/* Schedule a Session Form */}
        {showScheduleForm && (
          <section className="schedule-form-card" aria-label="Schedule a session form">
            <div className="schedule-form-head">
              <h2 className="schedule-form-title">📅 Schedule a Learning Session</h2>
              <button
                type="button"
                className="schedule-form-close"
                onClick={() => setShowScheduleForm(false)}
                aria-label="Collapse schedule form"
              >
                ✕
              </button>
            </div>

            {partners.length === 0 ? (
              <div className="sessions-empty">
                <p>
                  You need at least one accepted connection before scheduling a session.
                </p>
                <button
                  type="button"
                  className="schedule-submit-btn"
                  onClick={() => navigate('/explore')}
                >
                  Find Peers on Explore →
                </button>
              </div>
            ) : (
              <form
                className="schedule-form-grid"
                onSubmit={handleScheduleSubmit}
                noValidate
              >
                <div className="schedule-field">
                  <label htmlFor="sched-partner" className="schedule-label">
                    Accepted Connection
                  </label>
                  <select
                    id="sched-partner"
                    className="schedule-select"
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                  >
                    {partners.map((p) => {
                      const pid = String(p.id || p._id)
                      return (
                        <option key={pid} value={pid}>
                          {p.name || p.username}
                          {p.collegeOrOrganization ? ` — ${p.collegeOrOrganization}` : ''}
                        </option>
                      )
                    })}
                  </select>
                </div>

                <div className="schedule-field">
                  <label htmlFor="sched-role" className="schedule-label">
                    Your Role
                  </label>
                  <select
                    id="sched-role"
                    className="schedule-select"
                    value={sessionRole}
                    onChange={(e) => setSessionRole(e.target.value)}
                  >
                    <option value="learning">Learning from {selectedPartner?.name}</option>
                    <option value="teaching">Teaching {selectedPartner?.name}</option>
                  </select>
                </div>

                <div className="schedule-field">
                  <label htmlFor="sched-skill" className="schedule-label">
                    Skill
                  </label>
                  <select
                    id="sched-skill"
                    className="schedule-select"
                    value={selectedSkill}
                    onChange={(e) => {
                      setSelectedSkill(e.target.value)
                      if (formErrors.skill) setFormErrors((p) => ({ ...p, skill: '' }))
                    }}
                  >
                    {availableSkills.map((sk) => (
                      <option key={sk} value={sk}>
                        {sk}
                      </option>
                    ))}
                    <option value="__custom__">Other (Enter skill)</option>
                  </select>
                  {formErrors.skill && (
                    <span className="schedule-error">{formErrors.skill}</span>
                  )}
                </div>

                <div className="schedule-field">
                  <label htmlFor="sched-link" className="schedule-label">
                    External Meeting Link (Google Meet / Zoom)
                  </label>
                  <input
                    id="sched-link"
                    type="url"
                    className="schedule-input"
                    placeholder="https://meet.google.com/abc-defg-hij"
                    value={meetingLink}
                    onChange={(e) => {
                      setMeetingLink(e.target.value)
                      if (formErrors.meetingLink)
                        setFormErrors((p) => ({ ...p, meetingLink: '' }))
                    }}
                  />
                  {formErrors.meetingLink && (
                    <span className="schedule-error">{formErrors.meetingLink}</span>
                  )}
                </div>

                {selectedSkill === '__custom__' && (
                  <div className="schedule-field schedule-field-full">
                    <label htmlFor="sched-custom-skill" className="schedule-label">
                      Skill Name
                    </label>
                    <input
                      id="sched-custom-skill"
                      type="text"
                      className="schedule-input"
                      placeholder="Enter skill from your exchange..."
                      value={customSkill}
                      onChange={(e) => setCustomSkill(e.target.value)}
                    />
                  </div>
                )}

                <div className="schedule-field">
                  <label htmlFor="sched-date" className="schedule-label">
                    Session Date
                  </label>
                  <input
                    id="sched-date"
                    type="date"
                    className="schedule-input"
                    min={todayIso}
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value)
                      if (formErrors.date) setFormErrors((p) => ({ ...p, date: '' }))
                    }}
                  />
                  {formErrors.date && (
                    <span className="schedule-error">{formErrors.date}</span>
                  )}
                </div>

                <div className="schedule-field">
                  <label htmlFor="sched-time" className="schedule-label">
                    Start Time &amp; Duration
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <input
                      id="sched-time"
                      type="time"
                      className="schedule-input"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      aria-label="Start time"
                    />
                    <select
                      id="sched-duration"
                      className="schedule-select"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      aria-label="Session duration"
                    >
                      {DURATION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="schedule-field schedule-field-full">
                  <label htmlFor="sched-note" className="schedule-label">
                    Session Topics / Note (Optional)
                  </label>
                  <textarea
                    id="sched-note"
                    className="schedule-textarea"
                    placeholder={`Share topics or goals for your session with ${selectedPartner?.name}...`}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>

                {formErrors.submit && (
                  <div className="schedule-field schedule-field-full">
                    <span className="schedule-error">{formErrors.submit}</span>
                  </div>
                )}

                <div className="schedule-field-full schedule-form-footer">
                  <span className="schedule-partner-note">
                    🔄 Free peer-to-peer skill exchange · We recommend online video meetings
                    for initial sessions.
                  </span>
                  <div className="schedule-form-actions">
                    <button
                      type="button"
                      className="schedule-cancel-btn"
                      onClick={() => setShowScheduleForm(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="schedule-submit-btn">
                      Schedule Session
                    </button>
                  </div>
                </div>
              </form>
            )}
          </section>
        )}

        {/* Session Management Tabs */}
        <div className="sessions-tabs-row" role="tablist" aria-label="Session status tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'upcoming'}
            className={`sessions-tab-btn${activeTab === 'upcoming' ? ' active' : ''}`}
            onClick={() => setActiveTab('upcoming')}
          >
            📅 Upcoming
            <span className="sessions-tab-count">{upcomingSessions.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pending'}
            className={`sessions-tab-btn${activeTab === 'pending' ? ' active' : ''}`}
            onClick={() => setActiveTab('pending')}
          >
            ⏳ Pending
            <span className="sessions-tab-count">{pendingSessions.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'completed'}
            className={`sessions-tab-btn${activeTab === 'completed' ? ' active' : ''}`}
            onClick={() => setActiveTab('completed')}
          >
            ✅ Completed
            <span className="sessions-tab-count">{completedSessions.length}</span>
          </button>
        </div>

        {/* Session Cards */}
        {loading ? (
          <div className="sessions-empty">
            <div className="sessions-empty-emoji">⏳</div>
            <h2>Loading your sessions...</h2>
          </div>
        ) : displayedSessions.length > 0 ? (
          <div className="sessions-cards-grid">
            {displayedSessions.map((sess) => {
              const isRescheduling = rescheduleId === sess.id
              const alreadyReviewed = reviewedSessionIds.includes(sess.id)
              const p = sess.partner || {}

              return (
                <article key={sess.id} className="session-card">
                  <div className="session-card-top">
                    <div className="session-partner-info">
                      <div
                        className="session-card-avatar"
                        style={{ background: p.gradient }}
                      >
                        {p.initials || 'TX'}
                      </div>
                      <div>
                        <div className="session-partner-name">{p.name || p.username}</div>
                        <div className="session-partner-inst">
                          {sess.role} · 🎓 {p.collegeOrOrganization || 'TaleX Peer'}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`session-status-badge ${
                        sess.status === 'scheduled'
                          ? 'badge-upcoming'
                          : sess.status === 'pending'
                            ? 'badge-pending'
                            : 'badge-completed'
                      }`}
                    >
                      {sess.status === 'scheduled' && 'Upcoming'}
                      {sess.status === 'pending' && 'Pending'}
                      {sess.status === 'completed' && 'Completed'}
                    </span>
                  </div>

                  <div className="session-details-box">
                    <div className="session-skill-heading">
                      {sess.skillEmoji || '📅'} {sess.skill}
                    </div>
                    <div className="session-datetime-row">
                      <span>📆 {sess.date}</span>
                      <span>🕒 {formatSessionTime(sess.time)}</span>
                      <span>⏱️ {sess.durationLabel}</span>
                    </div>
                    {sess.meetingLink && (
                      <a
                        href={sess.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="session-meeting-link"
                      >
                        🔗 Join External Meeting Link ↗
                      </a>
                    )}
                    {sess.note && <p className="session-note-text">&ldquo;{sess.note}&rdquo;</p>}
                  </div>

                  {isRescheduling && (
                    <div className="reschedule-box">
                      <div className="reschedule-grid">
                        <input
                          type="date"
                          className="schedule-input"
                          min={todayIso}
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          aria-label="New session date"
                        />
                        <input
                          type="time"
                          className="schedule-input"
                          value={rescheduleTime}
                          onChange={(e) => setRescheduleTime(e.target.value)}
                          aria-label="New start time"
                        />
                        <select
                          className="schedule-select"
                          value={rescheduleDuration}
                          onChange={(e) => setRescheduleDuration(e.target.value)}
                          aria-label="New duration"
                        >
                          {DURATION_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="url"
                        className="schedule-input"
                        placeholder="Update meeting link (https://meet.google.com/...)"
                        value={rescheduleMeetingLink}
                        onChange={(e) => setRescheduleMeetingLink(e.target.value)}
                        aria-label="Meeting link"
                      />
                      {rescheduleError && (
                        <span className="schedule-error">{rescheduleError}</span>
                      )}
                      <div className="reschedule-actions">
                        <button
                          type="button"
                          className="sess-btn-reschedule"
                          onClick={() => setRescheduleId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="sess-btn-primary"
                          onClick={() => handleSaveReschedule(sess.id)}
                        >
                          Save Changes
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="session-card-actions">
                    {sess.status === 'scheduled' && (
                      <>
                        <button
                          type="button"
                          className="sess-btn-complete"
                          onClick={() => handleMarkCompleted(sess)}
                        >
                          ✓ Mark as Completed
                        </button>
                        <button
                          type="button"
                          className="sess-btn-reschedule"
                          onClick={() => openReschedule(sess)}
                        >
                          Reschedule / Link
                        </button>
                        <button
                          type="button"
                          className="sess-btn-cancel"
                          onClick={() => handleCancelSession(sess)}
                        >
                          Cancel
                        </button>
                      </>
                    )}

                    {sess.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          className="sess-btn-primary"
                          onClick={() => handleConfirmPending(sess)}
                        >
                          ✓ Confirm Session
                        </button>
                        <button
                          type="button"
                          className="sess-btn-reschedule"
                          onClick={() => openReschedule(sess)}
                        >
                          Reschedule / Link
                        </button>
                        <button
                          type="button"
                          className="sess-btn-cancel"
                          onClick={() => handleCancelSession(sess)}
                        >
                          Cancel
                        </button>
                      </>
                    )}

                    {sess.status === 'completed' && (
                      <>
                        {alreadyReviewed ? (
                          <span className="status-completed-badge">⭐ Reviewed ✓</span>
                        ) : (
                          <button
                            type="button"
                            className="sess-btn-primary"
                            onClick={() => handleOpenReviewModal(sess)}
                          >
                            ⭐ Leave Review
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="sessions-empty">
            <div className="sessions-empty-emoji" aria-hidden="true">
              📅
            </div>
            <h2>No {activeTab} sessions</h2>
            <p>
              {activeTab === 'upcoming'
                ? 'Confirm a pending session or schedule a new 1-on-1 session above.'
                : activeTab === 'pending'
                  ? 'No pending session confirmations right now.'
                  : 'Completed skill sessions will appear here so you can leave reviews.'}
            </p>
          </div>
        )}
      </main>

      {/* Post-Session Review Modal */}
      {reviewTargetSession && (
        <div
          className="review-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Submit session review"
          onClick={() => setReviewTargetSession(null)}
        >
          <form
            className="review-modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitReview}
          >
            <div className="schedule-form-head">
              <h2 className="schedule-form-title">
                ⭐ Review {reviewTargetSession.partner?.name || 'Partner'}
              </h2>
              <button
                type="button"
                className="schedule-form-close"
                onClick={() => setReviewTargetSession(null)}
              >
                ✕
              </button>
            </div>

            <p className="sessions-sub">
              Skill exchanged: <strong>{reviewTargetSession.skill}</strong>
            </p>

            <div className="schedule-field">
              <span className="schedule-label">Rating (1–5 Stars)</span>
              <div className="review-stars-picker">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className={`review-star-btn${star <= reviewRating ? ' active' : ''}`}
                    onClick={() => setReviewRating(star)}
                    aria-label={`${star} star${star > 1 ? 's' : ''}`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>

            <div className="schedule-field">
              <label htmlFor="review-comment" className="schedule-label">
                Written Feedback
              </label>
              <textarea
                id="review-comment"
                className="schedule-textarea"
                placeholder="Share how the session went..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />
            </div>

            {reviewError && <span className="schedule-error">{reviewError}</span>}

            <div className="schedule-form-actions">
              <button
                type="button"
                className="schedule-cancel-btn"
                onClick={() => setReviewTargetSession(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="schedule-submit-btn"
                disabled={submittingReview}
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        </div>
      )}

      <Footer />
    </div>
  )
}

export default Sessions
