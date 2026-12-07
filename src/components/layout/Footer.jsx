import { useNavigation } from '../../context/NavigationContext.jsx'
import './Footer.css'

const platformLinks = [
  { label: 'Explore Skills', path: '/explore', isFeatured: true },
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Connections', path: '/connections' },
  { label: 'Leaderboard', path: '/explore', params: { mode: 'all' } },
]

const LEFT_HEMISPHERE_ROWS = [
  [
    { label: 'REACT', query: 'React', variant: 'pill-pine serif', tip: '150+ peers sharing' },
  ],
  [
    { label: 'PYTHON', query: 'Python', variant: 'pine-bold', tip: '140+ peers sharing' },
    { label: 'UI/UX DESIGN', query: 'UI Design', variant: 'pill-soft', tip: '110+ peers sharing' },
  ],
  [
    { label: 'DATA SCIENCE', query: 'Data Science', variant: 'pine-serif', tip: '95+ peers sharing' },
    { label: 'AI & ML', query: 'AI', variant: 'pill-pine', tip: '120+ peers sharing' },
  ],
  [
    { label: 'WEB DEV', query: 'Web Development', variant: 'pill-soft', tip: '160+ peers sharing' },
    { label: 'DSA', query: 'DSA', variant: 'pine-serif', tip: '130+ peers sharing' },
    { label: 'FINANCE', query: 'Finance', variant: 'pine-muted', tip: '70+ peers sharing' },
  ],
  [
    { label: 'SQL', query: 'SQL', variant: 'pill-pine', tip: '90+ peers sharing' },
    { label: 'PRODUCT MANAGEMENT', query: 'Product Management', variant: 'pine-sm', tip: '65+ peers sharing' },
  ],
  [
    { label: 'CLOUD', query: 'Cloud', variant: 'pine-sm', tip: '75+ peers sharing' },
    { label: 'SEO', query: 'SEO', variant: 'pill-soft', tip: '60+ peers sharing' },
    { label: 'PUBLIC SPEAKING', query: 'Public Speaking', variant: 'pine-sm', tip: '85+ peers sharing' },
  ],
  [
    { label: 'JAVASCRIPT', query: 'JavaScript', variant: 'pill-soft', tip: '155+ peers sharing' },
    { label: 'COPYWRITING', query: 'Copywriting', variant: 'pine-serif', tip: '55+ peers sharing' },
  ],
  [
    { label: 'CYBERSECURITY', query: 'Cybersecurity', variant: 'pine-sm', tip: '50+ peers sharing' },
    { label: 'BLOCKCHAIN', query: 'Blockchain', variant: 'pine-muted', tip: '45+ peers sharing' },
  ],
  [
    { label: 'MARKETING', query: 'Marketing', variant: 'pine-serif', tip: '80+ peers sharing' },
    { label: 'GROWTH HACKING', query: 'Growth', variant: 'pine-sm', tip: '40+ peers sharing' },
  ],
  [
    { label: 'ALGORITHMS', query: 'Algorithms', variant: 'pill-soft', tip: '100+ peers sharing' },
  ],
]

const RIGHT_HEMISPHERE_ROWS = [
  [
    { label: 'GUITAR', query: 'Guitar', variant: 'pill-amber serif', tip: '150+ peers sharing' },
    { label: 'YOGA', query: 'Yoga', variant: 'charcoal-sm', tip: '85+ peers sharing' },
  ],
  [
    { label: 'PHOTOGRAPHY', query: 'Photography', variant: 'amber-bold', tip: '125+ peers sharing' },
    { label: 'SPANISH', query: 'Spanish', variant: 'pill-warm', tip: '115+ peers sharing' },
  ],
  [
    { label: 'PIANO', query: 'Piano', variant: 'pill-amber', tip: '105+ peers sharing' },
    { label: 'GRAPHIC DESIGN', query: 'Graphic Design', variant: 'charcoal-sm', tip: '95+ peers sharing' },
  ],
  [
    { label: 'ILLUSTRATION', query: 'Illustration', variant: 'pill-warm serif', tip: '75+ peers sharing' },
    { label: 'FRENCH', query: 'French', variant: 'amber-sm', tip: '70+ peers sharing' },
  ],
  [
    { label: 'FILMMAKING', query: 'Filmmaking', variant: 'pill-warm', tip: '65+ peers sharing' },
    { label: 'SINGING', query: 'Singing', variant: 'charcoal-sm', tip: '90+ peers sharing' },
    { label: 'COOKING', query: 'Cooking', variant: 'amber-serif', tip: '130+ peers sharing' },
  ],
  [
    { label: 'CREATIVE WRITING', query: 'Creative Writing', variant: 'pill-amber', tip: '80+ peers sharing' },
    { label: 'DANCE', query: 'Dance', variant: 'charcoal-serif', tip: '60+ peers sharing' },
  ],
  [
    { label: 'WATERCOLOR', query: 'Watercolor', variant: 'amber-sm', tip: '50+ peers sharing' },
    { label: 'POTTERY', query: 'Pottery', variant: 'pill-warm', tip: '40+ peers sharing' },
    { label: 'ACTING', query: 'Acting', variant: 'charcoal-bold', tip: '55+ peers sharing' },
  ],
  [
    { label: 'GERMAN', query: 'German', variant: 'charcoal-sm', tip: '60+ peers sharing' },
    { label: 'PODCASTING', query: 'Podcasting', variant: 'pill-warm', tip: '48+ peers sharing' },
    { label: 'CALLIGRAPHY', query: 'Calligraphy', variant: 'amber-sm', tip: '35+ peers sharing' },
  ],
  [
    { label: 'MUSIC PRODUCTION', query: 'Music', variant: 'pill-amber', tip: '95+ peers sharing' },
    { label: 'STORYTELLING', query: 'Storytelling', variant: 'charcoal-bold', tip: '65+ peers sharing' },
  ],
  [
    { label: 'MEDITATION', query: 'Meditation', variant: 'pill-warm', tip: '75+ peers sharing' },
  ],
]

/* ── Social icon SVGs ──────────────────────────────────── */
function TwitterIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.713 5.823zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  )
}

function InstagramIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function LinkedInIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844a9.59 9.59 0 012.504.337c1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
    </svg>
  )
}

const socials = [
  { icon: <TwitterIcon />, label: 'Twitter / X', href: 'https://x.com' },
  { icon: <InstagramIcon />, label: 'Instagram', href: 'https://instagram.com' },
  { icon: <LinkedInIcon />, label: 'LinkedIn', href: 'https://linkedin.com' },
  { icon: <GitHubIcon />, label: 'GitHub', href: 'https://github.com/pratyush23-web/TaleX23' },
]

/* ── Skill Brain Background SVG Silhouette & Neural Threads ── */
function SkillBrainBackdropSvg() {
  return (
    <svg
      className="skill-brain-svg"
      viewBox="0 0 560 320"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Left Hemisphere Dashed Contour */}
      <path
        d="M274 26 C236 16, 186 24, 152 52 C112 84, 72 114, 52 156 C34 194, 46 242, 86 268 C126 294, 212 302, 266 286 C272 284, 274 278, 274 268 Z"
        stroke="#E6E0D4"
        strokeWidth="1.6"
        strokeDasharray="5 5"
      />
      {/* Right Hemisphere Dashed Contour */}
      <path
        d="M286 26 C324 16, 374 24, 408 52 C448 84, 488 114, 508 156 C526 194, 514 242, 474 268 C434 294, 348 302, 294 286 C288 284, 286 278, 286 268 Z"
        stroke="#E6E0D4"
        strokeWidth="1.6"
        strokeDasharray="5 5"
      />

      {/* Central Corpus Callosum Divider */}
      <line
        x1="280"
        y1="20"
        x2="280"
        y2="296"
        stroke="#E6E0D4"
        strokeWidth="1.5"
        strokeDasharray="3 4"
      />

      {/* Subtle Neural Interconnect Threads */}
      <path
        d="M170 68 C210 92, 224 128, 274 140 M102 154 C160 156, 208 182, 272 196 M116 238 C178 228, 228 242, 272 252"
        stroke="#E6E0D4"
        strokeWidth="1"
        strokeOpacity="0.85"
      />
      <path
        d="M390 68 C350 92, 336 128, 286 140 M458 154 C400 156, 352 182, 288 196 M444 238 C382 228, 332 242, 288 252"
        stroke="#E6E0D4"
        strokeWidth="1"
        strokeOpacity="0.85"
      />

      {/* Delicate Synaptic Node Dots */}
      <circle cx="280" cy="78" r="2.5" fill="#114B46" fillOpacity="0.35" />
      <circle cx="280" cy="154" r="3" fill="#D98A2B" fillOpacity="0.55" />
      <circle cx="280" cy="232" r="2.5" fill="#114B46" fillOpacity="0.35" />
      <circle cx="152" cy="52" r="2" fill="#114B46" fillOpacity="0.3" />
      <circle cx="408" cy="52" r="2" fill="#D98A2B" fillOpacity="0.4" />
      <circle cx="52" cy="156" r="2" fill="#114B46" fillOpacity="0.3" />
      <circle cx="508" cy="156" r="2" fill="#D98A2B" fillOpacity="0.4" />
    </svg>
  )
}

/* ── Component ─────────────────────────────────────────── */
function Footer() {
  const { pathname, navigate } = useNavigation()

  const handlePlatformClick = (e, item) => {
    e.preventDefault()
    navigate(item.path, item.params || null)
  }

  const handleSkillClick = (e, skillQuery) => {
    e.preventDefault()
    navigate('/explore', { search: skillQuery })
  }

  return (
    <footer className="footer">
      <div className="footer-inner">
        {/* Column 1: Brand & Socials (4 cols) */}
        <div className="footer-brand">
          <a
            href="/"
            className="footer-logo"
            onClick={(e) => {
              e.preventDefault()
              navigate('/')
            }}
          >
            <span className="footer-logo-tale">Tale</span>
            <span className="footer-logo-x">X</span>
          </a>
          <p className="footer-tagline">
            Where skills become currency. Share what you know, learn what you love —
            no money needed.
          </p>
          <div className="footer-socials">
            {socials.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                className="social-btn"
                aria-label={s.label}
              >
                {s.icon}
              </a>
            ))}
          </div>
        </div>

        {/* Column 2: Platform Navigation (2 cols) */}
        <nav className="footer-col" aria-label="Platform links">
          <h4 className="footer-col-title">PLATFORM</h4>
          <ul className="footer-platform-list">
            {platformLinks.map((item) => {
              const isActive =
                item.isFeatured || pathname === item.path
              return (
                <li key={item.label}>
                  <a
                    href={item.path}
                    className={`footer-link${isActive ? ' is-highlighted' : ''}`}
                    onClick={(e) => handlePlatformClick(e, item)}
                  >
                    <span>{item.label}</span>
                    <span className="footer-link-dot" aria-hidden="true" />
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Column 3: Interactive Skill Brain Tag Cloud (6 cols) */}
        <div className="footer-brain-col">
          <h4 className="footer-brain-eyebrow">
            EXPLORE BY MINDSET <span aria-hidden="true">•</span> SKILL BRAIN
          </h4>

          <div className="skill-brain-shell">
            <SkillBrainBackdropSvg />

            <div className="skill-brain-grid" role="navigation" aria-label="Skill Brain tag cloud">
              {/* Left Hemisphere: Analytical & Tech */}
              <div className="brain-hemisphere brain-left" aria-label="Analytical and tech skills">
                {LEFT_HEMISPHERE_ROWS.map((row, rIdx) => (
                  <div key={`left-${rIdx}`} className="brain-row brain-row-left">
                    {row.map((tag) => (
                      <a
                        key={tag.label}
                        href={`/explore?search=${encodeURIComponent(tag.query)}`}
                        className={`brain-tag ${tag.variant}`}
                        data-tooltip={tag.tip}
                        title={`${tag.query} — ${tag.tip}`}
                        onClick={(e) => handleSkillClick(e, tag.query)}
                      >
                        {tag.label}
                      </a>
                    ))}
                  </div>
                ))}
              </div>

              {/* Right Hemisphere: Creative, Arts & Lifestyle */}
              <div className="brain-hemisphere brain-right" aria-label="Creative and lifestyle skills">
                {RIGHT_HEMISPHERE_ROWS.map((row, rIdx) => (
                  <div key={`right-${rIdx}`} className="brain-row brain-row-right">
                    {row.map((tag) => (
                      <a
                        key={tag.label}
                        href={`/explore?search=${encodeURIComponent(tag.query)}`}
                        className={`brain-tag ${tag.variant}`}
                        data-tooltip={tag.tip}
                        title={`${tag.query} — ${tag.tip}`}
                        onClick={(e) => handleSkillClick(e, tag.query)}
                      >
                        {tag.label}
                      </a>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Base Bar */}
      <div className="footer-bottom">
        <p>© 2026 TaleX. All rights reserved.</p>
        <p>Made with ❤️ for learners everywhere.</p>
      </div>
    </footer>
  )
}

export default Footer
