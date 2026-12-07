import { useEffect, useRef, useState } from 'react'
import { useNavigation } from '../../context/NavigationContext.jsx'
import { useTheme } from '../../context/ThemeContext.jsx'
import { useAuth } from '../../context/useAuth.js'
import NotificationBell from '../common/NotificationBell.jsx'
import './Navbar.css'

/* ── Icon helpers ──────────────────────────────────────── */
function MoonIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  )
}

function getUserInitials(user) {
  if (user?.initials) return user.initials
  const source = (user?.name || user?.username || user?.email || 'TX').trim()
  const parts = source.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

/* ── Data ──────────────────────────────────────────────── */
const navLinks = [
  { label: 'Explore',     href: '#explore'     },
  { label: 'Dashboard',   href: '#dashboard'   },
  { label: 'Connections', href: '#connections' },
  { label: 'Messages',    href: '#messages'    },
  { label: 'Sessions',    href: '#sessions'    },
]

/* ── Component ─────────────────────────────────────────── */
function Navbar() {
  const { theme, toggleTheme } = useTheme()
  const { pathname, navigate } = useNavigation()
  const { user, isAuthenticated, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [failedImageUrl, setFailedImageUrl] = useState(null)
  const profileWrapperRef = useRef(null)

  const closeMenu = () => setMenuOpen(false)

  useEffect(() => {
    if (!profileMenuOpen) return

    const handleClickOutside = (e) => {
      if (profileWrapperRef.current && !profileWrapperRef.current.contains(e.target)) {
        setProfileMenuOpen(false)
      }
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [profileMenuOpen])

  const handleNavClick = (e, label) => {
    closeMenu()
    setProfileMenuOpen(false)
    if (label === 'Explore') {
      e.preventDefault()
      navigate('/explore')
    } else if (label === 'Dashboard') {
      e.preventDefault()
      navigate('/dashboard')
    } else if (label === 'Connections') {
      e.preventDefault()
      navigate('/connections')
    } else if (label === 'Messages') {
      e.preventDefault()
      navigate('/messages')
    } else if (label === 'Sessions') {
      e.preventDefault()
      navigate('/sessions')
    } else if (pathname !== '/') {
      e.preventDefault()
      navigate('/')
    }
  }

  const handleLogoClick = (e) => {
    e.preventDefault()
    closeMenu()
    setProfileMenuOpen(false)
    navigate('/')
  }

  const handleNavigateFromProfile = (route, paramsObj = null) => {
    setProfileMenuOpen(false)
    closeMenu()
    navigate(route, paramsObj)
  }

  const handleLogout = async () => {
    setProfileMenuOpen(false)
    closeMenu()
    await logout()
    navigate('/')
  }

  const displayName = user?.name || user?.username || 'TaleX User'
  const displaySub = user?.username ? `@${user.username}` : user?.email || ''
  const initials = getUserInitials(user)
  const avatarBg = user?.gradient || 'var(--brand-primary)'
  const showAvatarImage = Boolean(user?.profileImage && failedImageUrl !== user.profileImage)

  return (
    <nav className="navbar" role="navigation" aria-label="Main navigation">
      <div className="nav-inner">

        {/* Logo */}
        <a href="/" className="nav-logo" onClick={handleLogoClick}>
          <span className="logo-tale">Tale</span>
          <span className="logo-x">X</span>
        </a>

        {/* Desktop nav links */}
        <ul className="nav-links">
          {navLinks.map(({ label, href }) => {
            const isActive = pathname === `/${label.toLowerCase()}`
            return (
              <li key={label}>
                <a
                  href={href}
                  className={`nav-link${isActive ? ' active' : ''}`}
                  onClick={(e) => handleNavClick(e, label)}
                >
                  {label}
                </a>
              </li>
            )
          })}
        </ul>

        {/* Desktop right actions */}
        <div className="nav-actions">
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? <MoonIcon /> : <SunIcon />}
          </button>

          {isAuthenticated ? (
            <>
              <NotificationBell onNavigate={closeMenu} />
              <div className="nav-profile-wrapper" ref={profileWrapperRef}>
                <button
                  type="button"
                  className={`nav-avatar-btn${profileMenuOpen ? ' open' : ''}`}
                  style={showAvatarImage ? undefined : { background: avatarBg }}
                  onClick={() => setProfileMenuOpen(o => !o)}
                  aria-label="Open user profile menu"
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                >
                  {showAvatarImage ? (
                    <img
                      src={user.profileImage}
                      alt={displayName}
                      className="nav-avatar-img"
                      onError={() => setFailedImageUrl(user.profileImage)}
                    />
                  ) : (
                    <span className="nav-avatar-initials">{initials}</span>
                  )}
                </button>

                {profileMenuOpen && (
                  <div className="nav-profile-dropdown" role="menu" aria-label="User menu">
                    <div className="nav-profile-header">
                      <div
                        className="nav-profile-header-avatar"
                        style={showAvatarImage ? undefined : { background: avatarBg }}
                      >
                        {showAvatarImage ? (
                          <img
                            src={user.profileImage}
                            alt={displayName}
                            className="nav-avatar-img"
                          />
                        ) : (
                          <span>{initials}</span>
                        )}
                      </div>
                      <div className="nav-profile-meta">
                        <span className="nav-profile-name">{displayName}</span>
                        {displaySub && (
                          <span className="nav-profile-sub">{displaySub}</span>
                        )}
                      </div>
                    </div>

                    <div className="nav-profile-links">
                      <button
                        type="button"
                        role="menuitem"
                        className="nav-profile-item"
                        onClick={() => handleNavigateFromProfile('/dashboard')}
                      >
                        <span>🏠</span>
                        <span>Dashboard</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="nav-profile-item"
                        onClick={() =>
                          handleNavigateFromProfile('/profile', { id: user?.id || user?._id })
                        }
                      >
                        <span>👤</span>
                        <span>My Profile</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="nav-profile-item"
                        onClick={() => handleNavigateFromProfile('/profile-setup')}
                      >
                        <span>⚙️</span>
                        <span>Edit Profile &amp; Skills</span>
                      </button>
                    </div>

                    <div className="nav-profile-footer">
                      <button
                        type="button"
                        role="menuitem"
                        className="nav-profile-item nav-profile-logout"
                        onClick={handleLogout}
                      >
                        <span>🚪</span>
                        <span>Log Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <a
                href="/login"
                className="btn-ghost"
                onClick={(e) => {
                  e.preventDefault()
                  closeMenu()
                  navigate('/login')
                }}
              >
                Login
              </a>
              <a
                href="/signup"
                className="btn-primary-nav"
                onClick={(e) => {
                  e.preventDefault()
                  closeMenu()
                  navigate('/signup')
                }}
              >
                Sign Up
              </a>
            </>
          )}
        </div>

        {/* Hamburger (mobile) */}
        <button
          className={`hamburger${menuOpen ? ' open' : ''}`}
          onClick={() => setMenuOpen(o => !o)}
          aria-label="Toggle mobile menu"
          aria-expanded={menuOpen}
        >
          <span />
          <span />
          <span />
        </button>
      </div>

      {/* Mobile menu */}
      <div className={`mobile-menu${menuOpen ? ' open' : ''}`}>
        <ul>
          {navLinks.map(({ label, href }) => {
            const isActive = pathname === `/${label.toLowerCase()}`
            return (
              <li key={label}>
                <a
                  href={href}
                  className={isActive ? 'active' : undefined}
                  onClick={(e) => handleNavClick(e, label)}
                >
                  {label}
                </a>
              </li>
            )
          })}
        </ul>
        <div className="mobile-divider" />
        <div className="mobile-bottom">
          <button className="mobile-theme-toggle" onClick={toggleTheme}>
            {theme === 'light' ? <MoonIcon /> : <SunIcon />}
            {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
          </button>

          {isAuthenticated ? (
            <div className="mobile-user-panel">
              <div className="mobile-user-row">
                <div
                  className="nav-profile-header-avatar"
                  style={showAvatarImage ? undefined : { background: avatarBg }}
                >
                  {showAvatarImage ? (
                    <img
                      src={user.profileImage}
                      alt={displayName}
                      className="nav-avatar-img"
                    />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>
                <div className="nav-profile-meta">
                  <span className="nav-profile-name">{displayName}</span>
                  {displaySub && (
                    <span className="nav-profile-sub">{displaySub}</span>
                  )}
                </div>
              </div>

              <div className="mobile-auth">
                <button
                  type="button"
                  className="mobile-btn-ghost"
                  onClick={() => handleNavigateFromProfile('/dashboard')}
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  className="mobile-btn-ghost"
                  onClick={() => handleNavigateFromProfile('/profile-setup')}
                >
                  Profile
                </button>
                <button
                  type="button"
                  className="mobile-btn-logout"
                  onClick={handleLogout}
                >
                  Log Out
                </button>
              </div>
            </div>
          ) : (
            <div className="mobile-auth">
              <a
                href="/login"
                className="mobile-btn-ghost"
                onClick={(e) => {
                  e.preventDefault()
                  closeMenu()
                  navigate('/login')
                }}
              >
                Login
              </a>
              <a
                href="/signup"
                className="mobile-btn-primary"
                onClick={(e) => {
                  e.preventDefault()
                  closeMenu()
                  navigate('/signup')
                }}
              >
                Sign Up
              </a>
            </div>
          )}
        </div>
      </div>
    </nav>
  )
}

export default Navbar
