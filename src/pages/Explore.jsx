import { useEffect, useState } from 'react'
import TeacherCard from '../components/common/TeacherCard.jsx'
import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import { CATEGORIES } from '../data/categoriesData.js'
import {
  acceptConnectionRequest,
  exploreUsers,
  fetchMatches,
  sendConnectionRequest,
} from '../services/api.js'
import './Explore.css'

function SearchIcon() {
  return (
    <svg
      className="explore-search-icon"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  )
}

function Explore() {
  const { searchParams, navigate } = useNavigation()
  const { user, token, isAuthenticated } = useAuth()

  const query = searchParams.get('q') || searchParams.get('search') || ''
  const selectedCategory = searchParams.get('category') || 'All'

  const [viewMode, setViewMode] = useState(() => (isAuthenticated ? 'matches' : 'all'))
  const [locationPref, setLocationPref] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [connectionOverrides, setConnectionOverrides] = useState({})
  const [busyUserIds, setBusyUserIds] = useState([])
  const [toast, setToast] = useState('')

  const updateUrlParams = (nextQuery, nextCategory, options = {}) => {
    navigate(
      '/explore',
      {
        q: nextQuery,
        category: nextCategory && nextCategory !== 'All' ? nextCategory : '',
      },
      { preserveScroll: true, ...options }
    )
  }

  const handleSearchChange = (e) => {
    updateUrlParams(e.target.value, selectedCategory, { replace: true })
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    updateUrlParams(query, selectedCategory)
  }

  const handleCategoryClick = (catName) => {
    updateUrlParams(query, catName)
  }

  const handleClearFilters = () => {
    setLocationPref('')
    navigate('/explore', null, { preserveScroll: true })
  }

  const handleConnectPeer = async (teacher) => {
    const partnerId = String(teacher.id || teacher._id || '')
    if (!partnerId) return
    if (!isAuthenticated || !token) {
      navigate('/login', { redirect: '/explore' })
      return
    }
    if (busyUserIds.includes(partnerId)) return

    setBusyUserIds((prev) => [...prev, partnerId])
    try {
      const skillToLearn = teacher.teachingSkills?.[0]?.name || teacher.teaches || ''
      const skillToTeach = user?.teachingSkills?.[0]?.name || user?.teaches || ''
      const res = await sendConnectionRequest(
        {
          receiverId: partnerId,
          requestType: 'Skill Exchange',
          skillToLearn,
          skillToTeach,
        },
        token
      )
      const created = res?.data?.connection
      setConnectionOverrides((prev) => ({
        ...prev,
        [partnerId]: {
          id: created?.id || '',
          status: created?.status || 'pending',
          direction: 'sent',
        },
      }))
      setToast(`Connection request sent to ${teacher.name || teacher.username}!`)
    } catch (err) {
      const existing = err?.data?.errors?.[0]?.existingConnection
      if (err?.status === 409) {
        setConnectionOverrides((prev) => ({
          ...prev,
          [partnerId]: existing || {
            status: 'pending',
            direction: 'sent',
          },
        }))
        setToast(err?.message || 'Connection request already exists.')
      } else {
        setToast(err?.message || 'Could not send connection request.')
      }
    } finally {
      setBusyUserIds((prev) => prev.filter((id) => id !== partnerId))
    }
  }

  const handleAcceptPeer = async (teacher, existingConn) => {
    const partnerId = String(teacher.id || teacher._id || '')
    const connId = existingConn?.id
    if (!partnerId || !connId) {
      navigate('/connections')
      return
    }
    if (busyUserIds.includes(partnerId)) return

    setBusyUserIds((prev) => [...prev, partnerId])
    try {
      await acceptConnectionRequest(connId, token)
      setConnectionOverrides((prev) => ({
        ...prev,
        [partnerId]: {
          id: connId,
          status: 'accepted',
          direction: 'received',
        },
      }))
      setToast(`Accepted ${teacher.name || teacher.username}! You can now chat & schedule.`)
    } catch (err) {
      setToast(err?.message || 'Could not accept connection request.')
    } finally {
      setBusyUserIds((prev) => prev.filter((id) => id !== partnerId))
    }
  }

  const activeMode = isAuthenticated ? viewMode : 'all'

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        if (activeMode === 'matches' && token) {
          const res = await fetchMatches(
            {
              skill: query.trim(),
              category: selectedCategory !== 'All' ? selectedCategory : '',
              location: locationPref.trim(),
              limit: 30,
            },
            token
          )
          if (!cancelled) {
            const matches = (res?.data?.matches || []).map((m) => ({
              teacher: m.user,
              matchScore: m.matchScore,
              explanation: m.explanation,
            }))
            setResults(matches)
          }
        } else {
          const res = await exploreUsers(
            {
              q: query.trim(),
              category: selectedCategory !== 'All' ? selectedCategory : '',
              location: locationPref.trim(),
              limit: 30,
            },
            token
          )
          if (!cancelled) {
            const peers = (res?.data?.users || []).map((u) => ({
              teacher: u,
              matchScore: null,
              explanation: '',
            }))
            setResults(peers)
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load peers from server.')
          setResults([])
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }, 180)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [activeMode, query, selectedCategory, locationPref, token])

  const hasActiveFilters =
    query.trim() !== '' || selectedCategory !== 'All' || locationPref.trim() !== ''

  return (
    <div className="explore-page">
      <Navbar />

      <main className="explore-main">
        {/* Header / Search & Filters */}
        <section className="explore-hero">
          <div className="section-container">
            <button
              type="button"
              className="back-home-btn"
              onClick={() => navigate('/')}
            >
              ← Back to Home
            </button>

            <div className="explore-header">
              <span className="section-eyebrow">Skill Discovery &amp; Matching</span>
              <h1 className="explore-title">Explore Skills &amp; Compatible Peers</h1>
              <p className="explore-sub">
                {isAuthenticated
                  ? 'Ranked by our 50/15/15/10/10 compatibility engine — remote online swaps stay highly ranked.'
                  : 'Browse real TaleX mentors and learners, or sign up to unlock personalized compatibility scores.'}
              </p>
            </div>

            {isAuthenticated && (
              <div className="explore-mode-row">
                <div className="explore-categories" role="tablist" aria-label="Explore mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeMode === 'matches'}
                    className={`filter-pill${activeMode === 'matches' ? ' active' : ''}`}
                    onClick={() => setViewMode('matches')}
                  >
                    ✨ Best Matches for You
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeMode === 'all'}
                    className={`filter-pill${activeMode === 'all' ? ' active' : ''}`}
                    onClick={() => setViewMode('all')}
                  >
                    🌐 All Peers
                  </button>
                </div>
              </div>
            )}

            {/* Search bar + Optional city filter */}
            <form className="explore-search-form" onSubmit={handleSearchSubmit} role="search">
              <div className="explore-search-wrap">
                <SearchIcon />
                <input
                  type="text"
                  className="explore-search-input"
                  placeholder="Search by skill, topic, institution, or name (e.g. React, Python, Piano)..."
                  value={query}
                  onChange={handleSearchChange}
                  aria-label="Search skills on Explore page"
                />
                {query && (
                  <button
                    type="button"
                    className="explore-clear-input"
                    onClick={() => updateUrlParams('', selectedCategory)}
                    aria-label="Clear search text"
                  >
                    ✕
                  </button>
                )}
              </div>

              {isAuthenticated && (
                <div className="explore-location-wrap">
                  <span className="explore-location-pin" aria-hidden="true">
                    📍
                  </span>
                  <input
                    type="text"
                    className="explore-location-input"
                    placeholder="City (optional)"
                    value={locationPref}
                    onChange={(e) => setLocationPref(e.target.value)}
                    aria-label="Filter by city preference"
                  />
                  {locationPref && (
                    <button
                      type="button"
                      className="explore-clear-input"
                      onClick={() => setLocationPref('')}
                      aria-label="Clear city preference"
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}

              <button type="submit" className="explore-search-btn">
                Search
              </button>
            </form>

            {/* Category Filter Pills */}
            <div className="explore-categories" role="tablist" aria-label="Filter by category">
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === 'All'}
                className={`filter-pill${selectedCategory === 'All' ? ' active' : ''}`}
                onClick={() => handleCategoryClick('All')}
              >
                ✨ All Skills
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory.toLowerCase() === cat.name.toLowerCase()}
                  className={`filter-pill${
                    selectedCategory.toLowerCase() === cat.name.toLowerCase()
                      ? ' active'
                      : ''
                  }`}
                  onClick={() => handleCategoryClick(cat.name)}
                >
                  <span aria-hidden="true">{cat.emoji}</span> {cat.name}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Results Section */}
        <section className="explore-results-section">
          <div className="section-container">
            <div className="explore-results-bar">
              <p className="results-count">
                {loading ? (
                  'Searching live peers...'
                ) : (
                  <>
                    Showing <strong>{results.length}</strong>{' '}
                    {results.length === 1 ? 'peer' : 'peers'}
                    {activeMode === 'matches' && ' ranked by compatibility'}
                    {selectedCategory !== 'All' && (
                      <span>
                        {' '}
                        in <span className="active-filter-chip">{selectedCategory}</span>
                      </span>
                    )}
                    {query.trim() && (
                      <span>
                        {' '}
                        for &ldquo;<span className="active-filter-query">{query.trim()}</span>
                        &rdquo;
                      </span>
                    )}
                  </>
                )}
              </p>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="clear-filters-btn"
                  onClick={handleClearFilters}
                >
                  Clear all filters
                </button>
              )}
            </div>

            {toast && (
              <div className="explore-toast" role="status">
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

            {error ? (
              <div className="explore-empty">
                <div className="empty-emoji" aria-hidden="true">
                  ⚠️
                </div>
                <h2>Could not fetch peers</h2>
                <p>{error}</p>
              </div>
            ) : loading ? (
              <div className="explore-empty">
                <div className="empty-emoji" aria-hidden="true">
                  ⏳
                </div>
                <h2>Finding compatible skill partners...</h2>
              </div>
            ) : results.length > 0 ? (
              <div className="explore-grid">
                {results.map((item) => {
                  const peerId = String(item.teacher.id || item.teacher._id || '')
                  return (
                    <TeacherCard
                      key={peerId}
                      teacher={item.teacher}
                      matchScore={item.matchScore}
                      explanation={item.explanation}
                      connection={connectionOverrides[peerId] ?? item.teacher.connection ?? null}
                      onConnect={handleConnectPeer}
                      onAccept={handleAcceptPeer}
                      onMessage={(t) => navigate('/messages', { partner: t.id || t._id })}
                      isBusy={busyUserIds.includes(peerId)}
                    />
                  )
                })}
              </div>
            ) : (
              <div className="explore-empty">
                <div className="empty-emoji" aria-hidden="true">
                  🔍
                </div>
                <h2>No matching peers found</h2>
                <p>
                  {activeMode === 'matches'
                    ? 'Make sure your teaching and learning skills are set in Profile & Skills, or switch to All Peers to browse everyone.'
                    : 'Try another skill keyword or reset your filters to browse all registered TaleX peers.'}
                </p>
                <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="reset-empty-btn"
                      onClick={handleClearFilters}
                    >
                      Show All Skills
                    </button>
                  )}
                  {isAuthenticated && activeMode === 'matches' && (
                    <button
                      type="button"
                      className="reset-empty-btn"
                      onClick={() => setViewMode('all')}
                    >
                      Browse All Peers
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default Explore
