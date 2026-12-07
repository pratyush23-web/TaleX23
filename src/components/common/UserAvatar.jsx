import { useState } from 'react'
import './UserAvatar.css'

function deriveInitials(user) {
  if (user?.initials) return user.initials
  const source = (user?.name || user?.username || user?.email || 'TX').trim()
  const parts = source.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

/**
 * Shared circular avatar renderer that displays `profileImage` whenever available
 * and falls back cleanly to initials + gradient on missing or broken URLs.
 */
function UserAvatar({
  user = null,
  className = '',
  fallback = 'TX',
  alt = '',
}) {
  const [failedSrc, setFailedSrc] = useState(null)
  const imageSrc = user?.profileImage || ''
  const showImage = Boolean(imageSrc && failedSrc !== imageSrc)
  const gradient =
    user?.gradient || 'linear-gradient(135deg, #8B5CF6, #3B82F6)'
  const initials = user ? deriveInitials(user) : fallback
  const imageAlt = alt || user?.name || user?.username || 'User avatar'

  return (
    <div
      className={`tx-avatar-frame ${className}`.trim()}
      style={showImage ? undefined : { background: gradient }}
    >
      {showImage ? (
        <img
          src={imageSrc}
          alt={imageAlt}
          className="tx-avatar-img"
          onError={() => setFailedSrc(imageSrc)}
        />
      ) : (
        initials
      )}
    </div>
  )
}

export default UserAvatar
