import { useState } from 'react'
import { useNavigation } from '../context/NavigationContext.jsx'
import './Hero.css'

/* ── Data ──────────────────────────────────────────────── */
const trendingSkills = ['React', 'Piano', 'Spanish', 'Photography', 'Python', 'Guitar', 'UI Design', 'Yoga']

const stats = [
  { number: '12K+', label: 'Skills Listed'    },
  { number: '48K+', label: 'Active Learners'  },
  { number: '4.9',  label: 'Avg. Rating'      },
  { number: '120+', label: 'Categories'       },
]

/* ── Search icon ───────────────────────────────────────── */
function SearchIcon() {
  return (
    <svg className="search-icon" width="20" height="20" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  )
}

/* ── Component ─────────────────────────────────────────── */
function Hero() {
  const [query, setQuery] = useState('')
  const { navigate } = useNavigation()

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    navigate('/explore', { q: query })
  }

  const handleTrendingClick = (skill) => {
    navigate('/explore', { q: skill })
  }

  return (
    <section className="hero">
      <div className="hero-container">

        {/* ── Left: content ──────────────────────────── */}
        <div className="hero-content">

          {/* Badge */}
          <div className="hero-badge">
            <span className="badge-dot" aria-hidden="true" />
            🔄 Skill Exchange Platform
          </div>

          {/* Headline */}
          <h1 className="hero-heading">
            Share Skills.{' '}
            <span className="accent-blue">Gain Knowledge.</span>
            <br />
            Grow <span className="accent-purple">Together.</span>
          </h1>

          {/* Subheading */}
          <p className="hero-sub">
            TaleX connects curious minds — teach what you love, learn what you need,
            all through the art of meaningful skill exchange. No money needed.
          </p>

          {/* Search bar */}
          <form className="hero-search" role="search" onSubmit={handleSearchSubmit}>
            <div className="search-wrap">
              <SearchIcon />
              <input
                type="text"
                placeholder="What skill do you want to learn?"
                value={query}
                onChange={e => setQuery(e.target.value)}
                className="search-input"
                aria-label="Search skills"
              />
            </div>
            <button className="search-btn" type="submit">
              Find Skills
            </button>
          </form>

          {/* Trending tags */}
          <div className="trending">
            <span className="trending-label">Trending:</span>
            <div className="trending-tags">
              {trendingSkills.map(skill => (
                <button
                  key={skill}
                  type="button"
                  className="trending-tag"
                  onClick={() => handleTrendingClick(skill)}
                >
                  {skill}
                </button>
              ))}
            </div>
          </div>

          {/* Stats */}
          <div className="hero-stats">
            {stats.map(s => (
              <div key={s.label} className="stat">
                <span className="stat-number">{s.number}</span>
                <span className="stat-label">{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Right: reserved empty space for future visual ── */}
        <div className="hero-visual" aria-hidden="true" />
      </div>
    </section>
  )
}

export default Hero
