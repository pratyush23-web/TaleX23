import { useEffect, useRef, useState } from 'react'
import { useNavigation } from '../../context/NavigationContext.jsx'
import { useSocket } from '../../context/useSocket.js'
import './NotificationBell.css'

function BellIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}

function NotificationBell({ onNavigate }) {
  const { navigate } = useNavigation()
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useSocket()
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef(null)

  useEffect(() => {
    if (!open) return

    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false)
      }
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handleMarkAllRead = () => {
    markAllAsRead()
  }

  const handleItemClick = (item) => {
    if (!item.read) {
      markAsRead(item.id)
    }
    setOpen(false)
    if (onNavigate) onNavigate()
    if (item.route) {
      navigate(item.route)
    }
  }

  return (
    <div className="notif-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className={`notif-bell-btn${open ? ' open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={
          unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
        }
        aria-expanded={open}
      >
        <BellIcon />
        {unreadCount > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown" role="dialog" aria-label="Notifications">
          <div className="notif-dropdown-head">
            <span className="notif-dropdown-title">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notif-mark-all"
                onClick={handleMarkAllRead}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="notif-list">
            {notifications.length > 0 ? (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`notif-item${!item.read ? ' unread' : ''}`}
                  onClick={() => handleItemClick(item)}
                >
                  <span className="notif-item-emoji" aria-hidden="true">
                    {item.emoji || '🔔'}
                  </span>
                  <div className="notif-item-body">
                    <span className="notif-item-title">{item.title}</span>
                    <span className="notif-item-msg">{item.message}</span>
                    <span className="notif-item-time">{item.timeAgo}</span>
                  </div>
                  {!item.read && <span className="notif-unread-dot" aria-label="Unread" />}
                </button>
              ))
            ) : (
              <div className="notif-empty">You&rsquo;re all caught up!</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default NotificationBell
