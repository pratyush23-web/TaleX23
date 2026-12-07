import { useState } from 'react'
import { useNavigation } from '../context/NavigationContext.jsx'
import './Hero.css'

/* ── Data ──────────────────────────────────────────────── */
const trendingSkills = [
  'React',
  'Piano',
  'Spanish',
  'Photography',
  'Python',
  'Guitar',
  'UI Design',
  'Yoga',
]

/* ── Search icon ───────────────────────────────────────── */
function SearchIcon() {
  return (
    <svg
      className="search-icon"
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

/* ── Editorial Skill-Exchange Illustration ─────────────── */
function HeroExchangeVisual({ onSelectSkill, onExplore }) {
  const [swapped, setSwapped] = useState(false)

  return (
    <div className={`hero-visual${swapped ? ' is-swapped' : ''}`}>
      <div className="hero-visual-stage">
        {/* Inline Editorial Line-Art Graphic & Connecting Arc */}
        <svg
          className="hero-editorial-svg"
          viewBox="0 0 540 420"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Illustration of two peers exchanging React and Guitar skills"
        >
          <defs>
            <pattern
              id="heroEditorialDots"
              width="12"
              height="12"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="1.15" fill="#D98A2B" fillOpacity="0.28" />
            </pattern>
            <filter id="arcGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Off-kilter warm background shapes */}
          <g className="svg-float-slow">
            <rect
              x="44"
              y="150"
              width="178"
              height="204"
              rx="36"
              transform="rotate(-6 133 252)"
              fill="#F1ECE1"
              stroke="#E6E0D4"
              strokeWidth="1.5"
            />
            <path
              d="M66 198C88 152 162 146 202 184C236 216 232 294 188 328C144 362 78 346 58 298C42 260 48 234 66 198Z"
              fill="#D98A2B"
              fillOpacity="0.22"
            />
            <circle cx="94" cy="316" r="44" fill="url(#heroEditorialDots)" />
          </g>

          <g className="svg-float-alt">
            <rect
              x="312"
              y="148"
              width="184"
              height="206"
              rx="38"
              transform="rotate(5 404 251)"
              fill="#F1ECE1"
              stroke="#E6E0D4"
              strokeWidth="1.5"
            />
            <path
              d="M328 186C364 150 438 156 472 204C502 246 488 318 438 342C392 364 334 342 314 294C298 256 302 212 328 186Z"
              fill="#D98A2B"
              fillOpacity="0.18"
            />
            <circle cx="446" cy="206" r="42" fill="url(#heroEditorialDots)" />
          </g>

          {/* Curved Dashed Connecting Arc */}
          <path
            className="hero-arc-base"
            d="M142 152 C 185 52, 355 52, 398 152"
            stroke="#E6E0D4"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="7 7"
          />
          <path
            className="hero-arc-glow"
            d="M142 152 C 185 52, 355 52, 398 152"
            stroke="#D98A2B"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeDasharray="7 7"
            filter="url(#arcGlow)"
          />

          {/* Tiny dotted accents along the sweep */}
          <circle className="arc-dot" cx="142" cy="152" r="4" fill="#114B46" />
          <circle className="arc-dot" cx="198" cy="96" r="3" fill="#D98A2B" />
          <circle className="arc-dot" cx="342" cy="96" r="3" fill="#D98A2B" />
          <circle className="arc-dot" cx="398" cy="152" r="4" fill="#114B46" />

          {/* Left Figure: Young Man Teaching React (Editorial Ink Contours) */}
          <g className="hero-figure-left">
            {/* Shoulders & hoodie */}
            <path
              d="M78 334 C82 288, 102 266, 134 266 C168 266, 188 288, 192 334"
              fill="#FFFFFF"
              stroke="#114B46"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M114 268 C124 282, 146 282, 156 268"
              stroke="#114B46"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Neck */}
            <path
              d="M126 248 V267 M144 248 V267"
              stroke="#1C1917"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Head & Hair */}
            <path
              d="M111 214 C111 190, 159 190, 159 214 C159 238, 149 250, 135 250 C121 250, 111 238, 111 214 Z"
              fill="#FAF7F2"
              stroke="#1C1917"
              strokeWidth="2.3"
            />
            <path
              d="M109 210 C108 186, 132 176, 152 184 C164 188, 165 202, 160 212 C152 200, 136 198, 122 202 C116 204, 112 207, 109 210 Z"
              fill="#114B46"
              stroke="#114B46"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Glasses & Warm Expression */}
            <circle cx="125" cy="218" r="7.5" stroke="#1C1917" strokeWidth="1.9" fill="#FFFFFF" fillOpacity="0.55" />
            <circle cx="145" cy="218" r="7.5" stroke="#1C1917" strokeWidth="1.9" fill="#FFFFFF" fillOpacity="0.55" />
            <path d="M132.5 218 H137.5" stroke="#1C1917" strokeWidth="1.9" />
            <circle cx="125" cy="218" r="1.6" fill="#1C1917" />
            <circle cx="145" cy="218" r="1.6" fill="#1C1917" />
            <path
              d="M129 235 C133 239, 138 239, 142 235"
              stroke="#1C1917"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Open Laptop */}
            <path
              d="M90 302 L176 302 L188 342 L78 342 Z"
              fill="#FAF7F2"
              stroke="#114B46"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <rect
              x="98"
              y="286"
              width="74"
              height="48"
              rx="6"
              fill="#FFFFFF"
              stroke="#114B46"
              strokeWidth="2.3"
            />
            {/* Code brackets on laptop */}
            <path
              d="M124 304 L117 310 L124 316 M146 304 L153 310 L146 316 M138 302 L132 318"
              stroke="#D98A2B"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Right Figure: Young Woman Teaching Guitar (Editorial Ink Contours) */}
          <g className="hero-figure-right">
            {/* Flowing Hair Back Layer */}
            <path
              d="M372 192 C356 208, 354 244, 366 264 C374 244, 378 228, 382 214"
              fill="#114B46"
              stroke="#114B46"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M428 192 C446 210, 448 244, 434 266 C426 246, 422 228, 418 214"
              fill="#114B46"
              stroke="#114B46"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Torso / Sweater */}
            <path
              d="M348 336 C352 288, 372 266, 400 266 C428 266, 448 288, 452 336"
              fill="#FFFFFF"
              stroke="#114B46"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Neck */}
            <path
              d="M392 248 V266 M408 248 V266"
              stroke="#1C1917"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Head */}
            <path
              d="M376 212 C376 188, 424 188, 424 212 C424 236, 414 248, 400 248 C386 248, 376 236, 376 212 Z"
              fill="#FAF7F2"
              stroke="#1C1917"
              strokeWidth="2.3"
            />
            {/* Hair bangs */}
            <path
              d="M374 208 C378 182, 422 182, 426 208 C416 198, 404 196, 392 200 C384 202, 378 205, 374 208 Z"
              fill="#114B46"
              stroke="#114B46"
              strokeWidth="1.8"
            />
            {/* Eyes & Smile */}
            <circle cx="390" cy="216" r="1.8" fill="#1C1917" />
            <circle cx="410" cy="216" r="1.8" fill="#1C1917" />
            <path
              d="M393 232 C397 237, 403 237, 407 232"
              stroke="#1C1917"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Acoustic Guitar angled gracefully */}
            <g transform="rotate(-24 402 312)">
              {/* Neck */}
              <rect
                x="395"
                y="214"
                width="10"
                height="66"
                rx="3"
                fill="#FAF7F2"
                stroke="#114B46"
                strokeWidth="2.2"
              />
              {/* Headstock */}
              <rect
                x="393"
                y="202"
                width="14"
                height="13"
                rx="3"
                fill="#114B46"
              />
              {/* Guitar Body */}
              <path
                d="M400 272 C416 272, 426 284, 422 298 C419 306, 426 310, 430 322 C434 338, 420 352, 400 352 C380 352, 366 338, 370 322 C374 310, 381 306, 378 298 C374 284, 384 272, 400 272 Z"
                fill="#FAF7F2"
                stroke="#114B46"
                strokeWidth="2.4"
              />
              {/* Sound hole & warm amber rosette */}
              <circle
                cx="400"
                cy="306"
                r="11"
                fill="#FFFFFF"
                stroke="#D98A2B"
                strokeWidth="2.4"
              />
              <circle cx="400" cy="306" r="6" fill="#114B46" />
              {/* Bridge */}
              <line
                x1="388"
                y1="332"
                x2="412"
                y2="332"
                stroke="#114B46"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              {/* Strumming hand contour */}
              <circle
                cx="408"
                cy="318"
                r="5.5"
                fill="#FAF7F2"
                stroke="#1C1917"
                strokeWidth="2"
              />
            </g>
          </g>
        </svg>

        {/* Circular Interactive Swap Node at Arc Peak */}
        <button
          type="button"
          className="hero-swap-node"
          onClick={() => setSwapped((prev) => !prev)}
          aria-label="Animate skill swap connection"
          title="Swap skill highlight"
        >
          <span aria-hidden="true">⇄</span>
        </button>

        {/* Floating Skill Pill 1: Next to the man */}
        <button
          type="button"
          className="hero-float-pill hero-pill-react"
          onClick={() => onSelectSkill('React')}
        >
          <span className="hero-pill-dot" aria-hidden="true" />
          <span>{swapped ? 'Learns Guitar' : 'Teaches React'}</span>
        </button>

        {/* Floating Skill Pill 2: Next to the woman */}
        <button
          type="button"
          className="hero-float-pill hero-pill-guitar"
          onClick={() => onSelectSkill('Guitar')}
        >
          <span className="hero-pill-dot dot-amber" aria-hidden="true" />
          <span>{swapped ? 'Learns React' : 'Teaches Guitar'}</span>
        </button>

        {/* Bottom Floating Match Pill */}
        <button
          type="button"
          className="hero-float-pill hero-pill-match"
          onClick={onExplore}
        >
          <span>✨ Peer-to-Peer Match</span>
        </button>
      </div>
    </div>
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
        {/* ── Left Column: Editorial Copy, Search & Trending ── */}
        <div className="hero-content">
          <div className="hero-badge">
            <span className="badge-dot" aria-hidden="true" />
            Peer-to-Peer Skill Exchange
          </div>

          <h1 className="hero-heading">
            Share Skills.{' '}
            <span className="accent-blue">Gain Knowledge.</span>
            <br />
            Grow <span className="accent-purple">Together.</span>
          </h1>

          <p className="hero-sub">
            TaleX connects curious minds — teach what you love, learn what you need,
            all through the art of meaningful skill exchange. No money needed.
          </p>

          <form className="hero-search" role="search" onSubmit={handleSearchSubmit}>
            <div className="search-wrap">
              <SearchIcon />
              <input
                type="text"
                placeholder="What skill do you want to learn?"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="search-input"
                aria-label="Search skills"
              />
            </div>
            <button className="search-btn" type="submit">
              Find Skills
            </button>
          </form>

          <div className="trending">
            <span className="trending-label">Trending:</span>
            <div className="trending-tags">
              {trendingSkills.map((skill) => (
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
        </div>

        {/* ── Right Column: Interactive Editorial Line-Art Graphic ── */}
        <HeroExchangeVisual
          onSelectSkill={handleTrendingClick}
          onExplore={() => navigate('/explore')}
        />
      </div>
    </section>
  )
}

export default Hero
