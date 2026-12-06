import { useNavigation } from '../../context/NavigationContext.jsx'
import './TeacherCard.css'

export function StarRating({ rating = 0 }) {
  const numericRating = Number(rating) || 0
  return (
    <div className="stars" aria-label={`Rating: ${numericRating} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={i <= Math.floor(numericRating) ? 'star filled' : 'star'}
          aria-hidden="true"
        >
          ★
        </span>
      ))}
      <span className="rating-num">{numericRating > 0 ? numericRating.toFixed(1) : 'New'}</span>
    </div>
  )
}

function TeacherCard({
  teacher,
  matchScore = null,
  explanation = '',
  connection = null,
  onConnect = null,
  onAccept = null,
  onMessage = null,
  isBusy = false,
}) {
  const { navigate } = useNavigation()

  const userId = teacher.id || teacher._id
  const effectiveConnection = connection ?? teacher.connection ?? null
  const connStatus = effectiveConnection?.status || ''
  const connDirection = effectiveConnection?.direction || ''
  const name = teacher.name || teacher.username || 'TaleX Peer'
  const initials = teacher.initials || name.slice(0, 2).toUpperCase()
  const gradient = teacher.gradient || 'linear-gradient(135deg, #8B5CF6, #3B82F6)'
  const location =
    teacher.locationText ||
    teacher.location?.city ||
    teacher.location?.formatted ||
    'Online'
  const verified = Boolean(teacher.verified)
  const teaches =
    teacher.teaches || teacher.teachingSkills?.[0]?.name || 'Skill Sharing'
  const teachesEmoji =
    teacher.teachesEmoji || teacher.teachingSkills?.[0]?.emoji || '🎓'
  const wants =
    teacher.wants || teacher.learningSkills?.[0]?.name || 'Open to Learn'
  const wantsEmoji =
    teacher.wantsEmoji || teacher.learningSkills?.[0]?.emoji || '🔍'
  const rating = teacher.ratingValue ?? teacher.rating?.average ?? 0
  const reviews = teacher.reviewsCount ?? teacher.rating?.count ?? 0
  const tags = (
    teacher.tags ||
    teacher.skillsTeach ||
    (teacher.teachingSkills || []).map((s) => s.name)
  ).slice(0, 4)

  const openProfile = () => {
    navigate('/profile', { id: userId })
  }

  return (
    <article
      className="teacher-card"
      onClick={openProfile}
      role="link"
      tabIndex={0}
      aria-label={`View ${name}'s profile`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          openProfile()
        }
      }}
    >
      {matchScore && <span className="tc-match-badge">✨ {matchScore}</span>}

      {/* Header */}
      <div className="tc-header">
        <div
          className="tc-avatar"
          style={teacher.profileImage ? undefined : { background: gradient }}
        >
          {teacher.profileImage ? (
            <img src={teacher.profileImage} alt={name} className="tc-avatar-img" />
          ) : (
            initials
          )}
        </div>
        <div className="tc-meta">
          <div className="tc-name-row">
            <span className="tc-name">{name}</span>
            {verified && (
              <span className="tc-verified" title="Verified user" aria-label="Verified">
                ✓
              </span>
            )}
          </div>
          <div className="tc-location">
            📍 {location}
            {teacher.collegeOrOrganization ? ` · ${teacher.collegeOrOrganization}` : ''}
          </div>
          <StarRating rating={rating} />
          <span className="tc-reviews">({reviews} reviews)</span>
        </div>
      </div>

      {/* Exchange block */}
      <div className="tc-exchange">
        <div className="tc-skill-block">
          <span className="tc-label tc-label-teaches">🎓 Teaches</span>
          <span className="tc-skill">
            {teachesEmoji} {teaches}
          </span>
        </div>
        <div className="tc-swap-icon" aria-hidden="true">
          ⇅
        </div>
        <div className="tc-skill-block">
          <span className="tc-label tc-label-wants">🔍 Wants to Learn</span>
          <span className="tc-skill">
            {wantsEmoji} {wants}
          </span>
        </div>
      </div>

      {explanation && <p className="tc-match-reason">{explanation}</p>}

      {/* Tags */}
      {tags.length > 0 && (
        <div className="tc-tags">
          {tags.map((tag) => (
            <span key={tag} className="tc-tag">
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* CTA */}
      {onConnect ? (
        <div className="tc-actions">
          {connStatus === 'accepted' ? (
            <button
              type="button"
              className="tc-btn tc-btn-connected"
              onClick={(e) => {
                e.stopPropagation()
                if (onMessage) {
                  onMessage(teacher)
                } else {
                  navigate('/messages', { partner: userId })
                }
              }}
            >
              🤝 Connected
            </button>
          ) : connStatus === 'pending' && connDirection === 'sent' ? (
            <button
              type="button"
              className="tc-btn tc-btn-sent"
              disabled
              onClick={(e) => e.stopPropagation()}
            >
              ⏳ Request Sent
            </button>
          ) : connStatus === 'pending' && connDirection === 'received' ? (
            <button
              type="button"
              className="tc-btn tc-btn-accept"
              disabled={isBusy}
              onClick={(e) => {
                e.stopPropagation()
                if (onAccept) {
                  onAccept(teacher, effectiveConnection)
                } else {
                  navigate('/connections')
                }
              }}
            >
              {isBusy ? 'Accepting...' : '✓ Accept Request'}
            </button>
          ) : (
            <button
              type="button"
              className="tc-btn"
              disabled={isBusy}
              onClick={(e) => {
                e.stopPropagation()
                onConnect(teacher)
              }}
            >
              {isBusy ? 'Sending...' : '🤝 Connect'}
            </button>
          )}
          <button
            type="button"
            className="tc-btn-secondary"
            onClick={(e) => {
              e.stopPropagation()
              openProfile()
            }}
          >
            Profile
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="tc-btn"
          onClick={(e) => {
            e.stopPropagation()
            openProfile()
          }}
        >
          View Profile &amp; Exchange
        </button>
      )}
    </article>
  )
}

export default TeacherCard
