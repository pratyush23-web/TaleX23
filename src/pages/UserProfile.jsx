import { useCallback, useEffect, useState } from 'react'
import { StarRating } from '../components/common/TeacherCard.jsx'
import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import {
  acceptConnectionRequest,
  blockUser,
  cancelSentConnectionRequest,
  fetchMatchWithUser,
  fetchUserById,
  reportUser,
  sendConnectionRequest,
  unblockUser,
} from '../services/api.js'
import './UserProfile.css'

const REPORT_REASONS = [
  'Spam or fake profile',
  'Harassment or inappropriate behavior',
  'Misrepresented skills',
  'No-show or ghosting',
  'Safety concern',
  'Other',
]

function UserProfile() {
  const { searchParams, navigate } = useNavigation()
  const { user: currentUser, token, isAuthenticated } = useAuth()
  const requestedId = searchParams.get('id') || currentUser?.id || currentUser?._id || ''

  const [profile, setProfile] = useState(null)
  const [reviews, setReviews] = useState([])
  const [completedSessionsCount, setCompletedSessionsCount] = useState(0)
  const [connection, setConnection] = useState(null)
  const [compatibility, setCompatibility] = useState(null)
  const [isBlocked, setIsBlocked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [skillToLearn, setSkillToLearn] = useState('')
  const [skillToTeach, setSkillToTeach] = useState('')
  const [learningOption, setLearningOption] = useState('1-on-1 Video Call')
  const [message, setMessage] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')

  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0])
  const [reportDetails, setReportDetails] = useState('')

  const loadProfile = useCallback(async () => {
    if (!requestedId) {
      setLoading(false)
      setLoadError('Select a user from Explore or log in to view your profile.')
      return
    }
    setLoading(true)
    setLoadError('')
    try {
      const res = await fetchUserById(requestedId, token)
      const fetchedUser = res?.data?.user
      setProfile(fetchedUser)
      setReviews(res?.data?.reviews || [])
      setCompletedSessionsCount(res?.data?.completedSessionsCount ?? 0)
      setConnection(res?.data?.connection || null)
      setIsBlocked(Boolean(res?.data?.isBlocked))

      const teachNames = (fetchedUser?.teachingSkills || []).map((s) => s.name)
      setSkillToLearn(teachNames[0] || '')
      setLearningOption(fetchedUser?.learningOptions?.[0] || '1-on-1 Video Call')

      const myTeachNames = (currentUser?.teachingSkills || []).map((s) => s.name)
      setSkillToTeach(myTeachNames[0] || '')

      if (
        token &&
        fetchedUser &&
        String(fetchedUser.id || fetchedUser._id) !==
          String(currentUser?.id || currentUser?._id)
      ) {
        try {
          const matchRes = await fetchMatchWithUser(
            fetchedUser.id || fetchedUser._id,
            token
          )
          setCompatibility(matchRes?.data || null)
        } catch {
          setCompatibility(null)
        }
      } else {
        setCompatibility(null)
      }
    } catch (err) {
      setLoadError(err?.message || 'Unable to load this user profile.')
    } finally {
      setLoading(false)
    }
  }, [requestedId, token, currentUser])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  const isOwnProfile = Boolean(
    profile &&
      currentUser &&
      String(profile.id || profile._id) === String(currentUser.id || currentUser._id)
  )

  const handleOpenRequestForm = () => {
    if (!isAuthenticated) {
      navigate('/login', { redirect: `/profile?id=${requestedId}` })
      return
    }
    setFormError('')
    setFormOpen(true)
  }

  const handleSubmitRequest = async (e) => {
    e.preventDefault()
    if (submitting) return
    if (!skillToLearn) {
      setFormError('Please select the skill you want to learn.')
      return
    }
    setFormError('')
    setSubmitting(true)
    try {
      const res = await sendConnectionRequest(
        {
          receiverId: profile.id || profile._id,
          requestType: 'Skill Exchange',
          skillToLearn,
          skillToTeach,
          learningOption,
          message: message.trim(),
        },
        token
      )
      const created = res?.data?.connection
      setConnection({
        id: created.id,
        status: created.status,
        direction: 'sent',
        skillToLearn: created.skillToLearn,
        skillToTeach: created.skillToTeach,
        learningOption: created.learningOption,
        message: created.message,
      })
      setFormOpen(false)
      setMessage('')
      setStatusMessage(`Connection request sent to ${profile.name}!`)
    } catch (err) {
      if (err?.status === 409) {
        const existing = err?.data?.errors?.[0]?.existingConnection
        if (existing) {
          setConnection((prev) => ({ ...(prev || {}), ...existing }))
        } else {
          await loadProfile()
        }
        setFormOpen(false)
        setStatusMessage(err?.message || 'A connection already exists with this user.')
      } else {
        setFormError(err?.message || 'Could not send connection request.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleAcceptIncoming = async () => {
    if (!connection?.id || actionBusy) return
    setActionBusy(true)
    try {
      await acceptConnectionRequest(connection.id, token)
      setConnection((prev) => (prev ? { ...prev, status: 'accepted' } : prev))
      setStatusMessage(
        `Accepted ${profile.name}! You can now message and schedule sessions.`
      )
    } catch (err) {
      setStatusMessage(err?.message || 'Could not accept connection request.')
    } finally {
      setActionBusy(false)
    }
  }

  const handleWithdrawRequest = async () => {
    if (!connection?.id || actionBusy) return
    setActionBusy(true)
    try {
      await cancelSentConnectionRequest(connection.id, token)
      setConnection(null)
      setStatusMessage('Connection request withdrawn.')
    } catch (err) {
      setStatusMessage(err?.message || 'Could not withdraw request.')
    } finally {
      setActionBusy(false)
    }
  }

  const handleToggleBlock = async () => {
    if (!isAuthenticated || !profile) return
    const targetId = profile.id || profile._id
    try {
      if (isBlocked) {
        await unblockUser(targetId, token)
        setIsBlocked(false)
        setStatusMessage(`Unblocked ${profile.name}.`)
      } else {
        await blockUser(targetId, token)
        setIsBlocked(true)
        setConnection(null)
        setStatusMessage(
          `Blocked ${profile.name}. They can no longer message or send you requests.`
        )
      }
    } catch (err) {
      setStatusMessage(err?.message || 'Unable to update block status.')
    }
  }

  const handleSubmitReport = async (e) => {
    e.preventDefault()
    if (!isAuthenticated || !profile) return
    try {
      await reportUser(
        profile.id || profile._id,
        { reason: reportReason, details: reportDetails.trim() },
        token
      )
      setReportOpen(false)
      setReportDetails('')
      setStatusMessage('Thank you. Your report has been submitted for safety review.')
    } catch (err) {
      setStatusMessage(err?.message || 'Failed to submit report.')
    }
  }

  const teachSkills = profile?.teachingSkills || []
  const learnSkills = profile?.learningSkills || []
  const myTeachOptions = (currentUser?.teachingSkills || []).map((s) => s.name)

  return (
    <div className="profile-page">
      <Navbar />

      <main className="profile-main">
        <div className="profile-top-nav">
          <button
            type="button"
            className="profile-back-btn"
            onClick={() => navigate('/explore')}
          >
            ← Back to Explore Skills
          </button>
          <button
            type="button"
            className="profile-back-btn"
            onClick={() => navigate('/dashboard')}
          >
            Dashboard
          </button>
        </div>

        {statusMessage && (
          <div className="request-confirmation-card" role="status">
            <span>✓ {statusMessage}</span>
          </div>
        )}

        {loading ? (
          <section className="profile-hero-card">
            <p className="profile-bio">Loading profile...</p>
          </section>
        ) : loadError || !profile ? (
          <section className="profile-hero-card">
            <div className="profile-info">
              <h1 className="profile-name">Profile unavailable</h1>
              <p className="profile-bio">{loadError}</p>
              <button
                type="button"
                className="profile-request-btn"
                onClick={() => navigate('/explore')}
              >
                Explore Real Peers →
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Hero Card */}
            <section className="profile-hero-card">
              <div className="profile-identity">
                <div
                  className="profile-avatar-lg"
                  style={profile.profileImage ? undefined : { background: profile.gradient }}
                >
                  {profile.profileImage ? (
                    <img
                      src={profile.profileImage}
                      alt={profile.name}
                      className="profile-avatar-img"
                    />
                  ) : (
                    profile.initials
                  )}
                </div>

                <div className="profile-info">
                  <div className="profile-name-line">
                    <h1 className="profile-name">{profile.name || profile.username}</h1>
                    {profile.verified && (
                      <span className="profile-verified-pill">✓ Verified Mentor</span>
                    )}
                    <span className="profile-verified-pill">
                      ✅ {completedSessionsCount} completed sessions
                    </span>
                  </div>

                  <div className="profile-handle-row">
                    {profile.username && (
                      <span className="profile-username">@{profile.username}</span>
                    )}
                    {profile.collegeOrOrganization && (
                      <span>🎓 {profile.collegeOrOrganization}</span>
                    )}
                    {profile.locationText && <span>📍 {profile.locationText}</span>}
                  </div>

                  <div className="profile-rating-row">
                    <StarRating rating={profile.rating?.average ?? 0} />
                    <span className="profile-reviews-count">
                      ({profile.rating?.count ?? 0} reviews)
                    </span>
                  </div>

                  <p className="profile-bio">
                    {profile.bio || 'No bio added yet.'}
                  </p>
                </div>
              </div>

              <div className="profile-cta-col">
                {isOwnProfile ? (
                  <button
                    type="button"
                    className="profile-request-btn"
                    onClick={() => navigate('/profile-setup')}
                  >
                    Edit Profile &amp; Skills
                  </button>
                ) : isBlocked ? (
                  <button
                    type="button"
                    className="cancel-request-btn"
                    onClick={handleToggleBlock}
                  >
                    Unblock User
                  </button>
                ) : connection?.status === 'accepted' ? (
                  <>
                    <button type="button" className="profile-connected-pill" disabled>
                      🤝 Connected
                    </button>
                    <button
                      type="button"
                      className="profile-request-btn"
                      onClick={() =>
                        navigate('/messages', {
                          partner: profile.id || profile._id,
                        })
                      }
                    >
                      💬 Message
                    </button>
                    <button
                      type="button"
                      className="profile-paid-btn"
                      onClick={() =>
                        navigate('/sessions', {
                          partner: profile.username || profile.id || profile._id,
                        })
                      }
                    >
                      📅 Schedule Session
                    </button>
                  </>
                ) : connection?.status === 'pending' ? (
                  connection.direction === 'sent' ? (
                    <>
                      <button type="button" className="pending-status-pill" disabled>
                        ⏳ Request Sent
                      </button>
                      <button
                        type="button"
                        className="cancel-request-btn"
                        disabled={actionBusy}
                        onClick={handleWithdrawRequest}
                      >
                        {actionBusy ? 'Withdrawing...' : 'Withdraw Request'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="profile-request-btn"
                        disabled={actionBusy}
                        onClick={handleAcceptIncoming}
                      >
                        {actionBusy ? 'Accepting...' : '✓ Accept Request'}
                      </button>
                      <button
                        type="button"
                        className="cancel-request-btn"
                        onClick={() => navigate('/connections')}
                      >
                        View in Connections →
                      </button>
                    </>
                  )
                ) : (
                  <button
                    type="button"
                    className="profile-request-btn"
                    onClick={handleOpenRequestForm}
                  >
                    🤝 Connect
                  </button>
                )}

                {!isOwnProfile && isAuthenticated && (
                  <div className="profile-safety-row">
                    {!isBlocked && (
                      <button
                        type="button"
                        className="profile-safety-btn"
                        onClick={handleToggleBlock}
                      >
                        🚫 Block
                      </button>
                    )}
                    <button
                      type="button"
                      className="profile-safety-btn"
                      onClick={() => setReportOpen((o) => !o)}
                    >
                      🚩 Report
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Compatibility Explanation Banner */}
            {compatibility && !isOwnProfile && (
              <section className="profile-match-banner">
                <strong>✨ {compatibility.matchScore}</strong>
                <span>{compatibility.explanation}</span>
              </section>
            )}

            {/* Report Modal/Form */}
            {reportOpen && !isOwnProfile && (
              <section className="exchange-form-card" aria-label="Report user form">
                <div className="exchange-form-header">
                  <h2 className="exchange-form-title">Report {profile.name}</h2>
                  <button
                    type="button"
                    className="form-close-btn"
                    onClick={() => setReportOpen(false)}
                  >
                    ✕
                  </button>
                </div>
                <form className="exchange-form-grid" onSubmit={handleSubmitReport}>
                  <div className="exchange-field exchange-field-full">
                    <label htmlFor="report-reason" className="exchange-label">
                      Reason
                    </label>
                    <select
                      id="report-reason"
                      className="exchange-select"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                    >
                      {REPORT_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="exchange-field exchange-field-full">
                    <label htmlFor="report-details" className="exchange-label">
                      Details (Optional)
                    </label>
                    <textarea
                      id="report-details"
                      className="exchange-textarea"
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Describe the concern..."
                    />
                  </div>
                  <div className="exchange-field-full exchange-form-actions">
                    <button
                      type="button"
                      className="exchange-cancel-btn"
                      onClick={() => setReportOpen(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="exchange-submit-btn">
                      Submit Report
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Skill Exchange Request Form */}
            {formOpen && !isOwnProfile && (
              <section
                className="exchange-form-card"
                aria-label="Skill exchange request form"
              >
                <div className="exchange-form-header">
                  <h2 className="exchange-form-title">
                    Send Skill Exchange Request to {profile.name}
                  </h2>
                  <button
                    type="button"
                    className="form-close-btn"
                    onClick={() => setFormOpen(false)}
                    aria-label="Close request form"
                  >
                    ✕
                  </button>
                </div>

                <form className="exchange-form-grid" onSubmit={handleSubmitRequest}>
                  <div className="exchange-field">
                    <label htmlFor="learn-select" className="exchange-label">
                      Skill You Want to Learn
                    </label>
                    <select
                      id="learn-select"
                      className="exchange-select"
                      value={skillToLearn}
                      onChange={(e) => setSkillToLearn(e.target.value)}
                    >
                      {teachSkills.map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name} ({s.level})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="exchange-field">
                    <label htmlFor="teach-select" className="exchange-label">
                      Skill You Can Teach in Return
                    </label>
                    {myTeachOptions.length > 0 ? (
                      <select
                        id="teach-select"
                        className="exchange-select"
                        value={skillToTeach}
                        onChange={(e) => setSkillToTeach(e.target.value)}
                      >
                        {myTeachOptions.map((skill) => (
                          <option key={skill} value={skill}>
                            {skill}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="teach-select"
                        type="text"
                        className="exchange-input"
                        placeholder="e.g. JavaScript, UI Design..."
                        value={skillToTeach}
                        onChange={(e) => setSkillToTeach(e.target.value)}
                      />
                    )}
                  </div>

                  <div className="exchange-field exchange-field-full">
                    <label htmlFor="format-select" className="exchange-label">
                      Preferred Session Format
                    </label>
                    <select
                      id="format-select"
                      className="exchange-select"
                      value={learningOption}
                      onChange={(e) => setLearningOption(e.target.value)}
                    >
                      {(profile.learningOptions || ['1-on-1 Video Call']).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="exchange-field exchange-field-full">
                    <label htmlFor="exchange-message" className="exchange-label">
                      Message (Optional)
                    </label>
                    <textarea
                      id="exchange-message"
                      className="exchange-textarea"
                      placeholder={`Introduce yourself to ${profile.name} and share your goals or availability...`}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>

                  {formError && (
                    <div className="exchange-field exchange-field-full">
                      <span className="exchange-error">{formError}</span>
                    </div>
                  )}

                  <div className="exchange-field-full exchange-form-actions">
                    <button
                      type="button"
                      className="exchange-cancel-btn"
                      onClick={() => setFormOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="exchange-submit-btn"
                      disabled={submitting}
                    >
                      {submitting ? 'Sending...' : 'Send Exchange Request'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Skills & Availability */}
            <section className="profile-details-grid">
              <div className="profile-section-card">
                <h2 className="profile-section-title">
                  🎓 Skills {profile.name} Teaches
                </h2>
                <div className="profile-pills-list">
                  {teachSkills.length > 0 ? (
                    teachSkills.map((s) => (
                      <span key={s.name} className="profile-skill-pill pill-teach">
                        {s.emoji || '🎓'} {s.name} · {s.level}
                      </span>
                    ))
                  ) : (
                    <span className="paid-note">No teaching skills listed yet.</span>
                  )}
                </div>

                <h2 className="profile-section-title">
                  🔍 Skills {profile.name} Wants to Learn
                </h2>
                <div className="profile-pills-list">
                  {learnSkills.length > 0 ? (
                    learnSkills.map((s) => (
                      <span key={s.name} className="profile-skill-pill pill-learn">
                        {s.emoji || '🔍'} {s.name} · {s.level}
                      </span>
                    ))
                  ) : (
                    <span className="paid-note">No learning goals listed yet.</span>
                  )}
                </div>
              </div>

              <div className="profile-section-card">
                <h2 className="profile-section-title">🕒 Availability &amp; Interests</h2>
                <div className="profile-pills-list">
                  {(profile.availability?.days || []).map((day) => (
                    <span key={day} className="profile-skill-pill pill-option">
                      📅 {day}
                    </span>
                  ))}
                  {(profile.availability?.timeSlots || []).map((slot) => (
                    <span key={slot} className="profile-skill-pill pill-option">
                      ⏰ {slot}
                    </span>
                  ))}
                  {(profile.interests || []).map((interest) => (
                    <span key={interest} className="profile-skill-pill pill-option">
                      ✨ {interest}
                    </span>
                  ))}
                </div>

                <p className="profile-safety-tip">
                  🛡️ <strong>Safety tip:</strong> For initial sessions, we recommend online
                  video meetings (Google Meet or Zoom) before considering any local meetup.
                </p>
              </div>
            </section>

            {/* Reviews Received */}
            <section className="profile-section-card">
              <h2 className="profile-section-title">
                ⭐ Peer Reviews ({reviews.length})
              </h2>
              {reviews.length > 0 ? (
                <div className="profile-reviews-list">
                  {reviews.map((rev) => (
                    <article key={rev._id} className="profile-review-card">
                      <div className="profile-review-head">
                        <span className="profile-review-author">
                          {rev.reviewer?.name || rev.reviewer?.username || 'TaleX Peer'}
                        </span>
                        <span className="profile-review-skill">{rev.skill}</span>
                        <StarRating rating={rev.rating} />
                      </div>
                      {rev.comment && (
                        <p className="profile-review-comment">&ldquo;{rev.comment}&rdquo;</p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="paid-note">
                  No reviews yet. Complete a learning session to exchange peer feedback!
                </p>
              )}
            </section>
          </>
        )}
      </main>

      <Footer />
    </div>
  )
}

export default UserProfile
