import { useEffect, useState } from 'react'
import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import { createCatalogSkill, fetchSkillsCatalog } from '../services/api.js'
import './Auth.css'
import './ProfileSetup.css'

const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced']
const DAYS_OPTIONS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const TIME_SLOT_OPTIONS = ['Morning', 'Afternoon', 'Evening', 'Weekend']
const USERNAME_REGEX = /^[a-zA-Z0-9_.]{3,24}$/

function normalizeSkillList(list = [], defaultLevel = 'Intermediate') {
  return list
    .map((item) => {
      if (typeof item === 'string') {
        return { name: item, category: 'General', level: defaultLevel }
      }
      if (item && item.name) {
        return {
          name: item.name,
          category: item.category || 'General',
          level: item.level || defaultLevel,
        }
      }
      return null
    })
    .filter(Boolean)
}

function SkillSelector({
  title,
  variant,
  selectedSkills,
  allOptions,
  onToggleSkill,
  onLevelChange,
  onAddCustomSkill,
  error,
}) {
  const [customInput, setCustomInput] = useState('')

  const handleAdd = async () => {
    const trimmed = customInput.trim()
    if (!trimmed) return
    await onAddCustomSkill(trimmed)
    setCustomInput('')
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleAdd()
    }
  }

  const isSelected = (skillName) =>
    selectedSkills.some((s) => s.name.toLowerCase() === skillName.toLowerCase())

  return (
    <div className={`skill-section${error ? ' has-error' : ''}`}>
      <div className="skill-section-head">
        <span className="skill-section-title">{title}</span>
        <span className={`skill-count-badge skill-count-${variant}`}>
          {selectedSkills.length} selected
        </span>
      </div>

      <div className="skill-tags-pool">
        {allOptions.map((skillName) => {
          const active = isSelected(skillName)
          return (
            <button
              key={skillName}
              type="button"
              className={`skill-tag-pill${active ? ` selected-${variant}` : ''}`}
              onClick={() => onToggleSkill(skillName)}
              aria-pressed={active}
            >
              <span>{active ? '✓' : '+'}</span>
              <span>{skillName}</span>
            </button>
          )
        })}
      </div>

      {selectedSkills.length > 0 && (
        <div className="skill-level-list">
          {selectedSkills.map((item) => (
            <div key={item.name} className="skill-level-row">
              <span className="skill-level-name">{item.name}</span>
              <select
                className="skill-level-select"
                value={item.level}
                onChange={(e) => onLevelChange(item.name, e.target.value)}
                aria-label={`Experience level for ${item.name}`}
              >
                {SKILL_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      <div className="custom-skill-row">
        <input
          type="text"
          className="custom-skill-input"
          placeholder="Add a custom skill (e.g. Blender, French, TypeScript)..."
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={`Add custom skill for ${title}`}
        />
        <button type="button" className="custom-skill-add-btn" onClick={handleAdd}>
          + Add
        </button>
      </div>

      {error && <span className="form-error">{error}</span>}
    </div>
  )
}

function ProfileSetup() {
  const { searchParams, navigate } = useNavigation()
  const { user, token, isAuthenticated, updateProfile } = useAuth()
  const signupEmail = searchParams.get('email') || user?.email || ''

  const initialTeach = normalizeSkillList(user?.teachingSkills, 'Intermediate')
  const initialLearn = normalizeSkillList(user?.learningSkills, 'Beginner')

  const [fullName, setFullName] = useState(() => user?.name || '')
  const [username, setUsername] = useState(() => user?.username || '')
  const [institution, setInstitution] = useState(
    () => user?.collegeOrOrganization || user?.institution || ''
  )
  const [city, setCity] = useState(() => user?.location?.city || '')
  const [country, setCountry] = useState(() => user?.location?.country || '')
  const [profileImage, setProfileImage] = useState(() => user?.profileImage || '')
  const [bio, setBio] = useState(() => user?.bio || '')
  const [interestsText, setInterestsText] = useState(() =>
    (user?.interests || []).join(', ')
  )
  const [availDays, setAvailDays] = useState(() => user?.availability?.days || [])
  const [availSlots, setAvailSlots] = useState(
    () => user?.availability?.timeSlots || []
  )
  const [skillCatalog, setSkillCatalog] = useState([])
  const [teachSkills, setTeachSkills] = useState(initialTeach)
  const [learnSkills, setLearnSkills] = useState(initialLearn)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [completed, setCompleted] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchSkillsCatalog()
      .then((res) => {
        if (cancelled) return
        const catalogNames = (res?.data?.skills || []).map((s) => s.name)
        const existingNames = [...initialTeach, ...initialLearn].map((s) => s.name)
        setSkillCatalog(Array.from(new Set([...catalogNames, ...existingNames])))
      })
      .catch(() => {
        const existingNames = [...initialTeach, ...initialLearn].map((s) => s.name)
        setSkillCatalog(existingNames)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggleSkillInList = (list, setList, skillName, defaultLevel, errorKey) => {
    const exists = list.some((s) => s.name.toLowerCase() === skillName.toLowerCase())
    if (exists) {
      setList(list.filter((s) => s.name.toLowerCase() !== skillName.toLowerCase()))
    } else {
      setList([...list, { name: skillName, category: 'General', level: defaultLevel }])
      if (errors[errorKey]) {
        setErrors((prev) => ({ ...prev, [errorKey]: '' }))
      }
    }
  }

  const updateSkillLevel = (setList, skillName, level) => {
    setList((prev) =>
      prev.map((s) =>
        s.name.toLowerCase() === skillName.toLowerCase() ? { ...s, level } : s
      )
    )
  }

  const addCustomToPoolAndSelect = async (
    list,
    setList,
    rawSkill,
    defaultLevel,
    errorKey
  ) => {
    const existingInPool = skillCatalog.find(
      (s) => s.toLowerCase() === rawSkill.toLowerCase()
    )
    let canonical = existingInPool || rawSkill

    if (!existingInPool) {
      if (token) {
        try {
          const res = await createCatalogSkill({ name: rawSkill }, token)
          canonical = res?.data?.skill?.name || rawSkill
        } catch {
          // Will still be created automatically during profile save
        }
      }
      setSkillCatalog((prev) =>
        prev.some((s) => s.toLowerCase() === canonical.toLowerCase())
          ? prev
          : [...prev, canonical]
      )
    }

    const alreadySelected = list.some(
      (s) => s.name.toLowerCase() === canonical.toLowerCase()
    )
    if (!alreadySelected) {
      setList((prev) => [
        ...prev,
        { name: canonical, category: 'General', level: defaultLevel },
      ])
      if (errors[errorKey]) {
        setErrors((prev) => ({ ...prev, [errorKey]: '' }))
      }
    }
  }

  const toggleAvailabilityItem = (list, setList, value) => {
    setList((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    )
  }

  const validate = () => {
    const nextErrors = {}
    const trimmedName = fullName.trim()
    const trimmedUsername = username.trim()
    const trimmedInstitution = institution.trim()

    if (!trimmedName) {
      nextErrors.name = 'Full name is required.'
    }

    if (!trimmedUsername) {
      nextErrors.username = 'Username is required.'
    } else if (!USERNAME_REGEX.test(trimmedUsername)) {
      nextErrors.username = 'Use 3–24 characters (letters, numbers, _ or .).'
    }

    if (!trimmedInstitution) {
      nextErrors.institution = 'College or organization is required.'
    } else if (trimmedInstitution.length < 2) {
      nextErrors.institution = 'Please enter a valid college or organization name.'
    }

    if (teachSkills.length === 0) {
      nextErrors.teachSkills = 'Select or add at least one skill you can teach.'
    }

    if (learnSkills.length === 0) {
      nextErrors.learnSkills = 'Select or add at least one skill you want to learn.'
    }

    return nextErrors
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const validationErrors = validate()
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      setSubmitError('')
      return
    }
    if (!isAuthenticated) {
      setSubmitError('Please create an account or log in before saving your profile.')
      return
    }

    setErrors({})
    setSubmitError('')
    setSubmitting(true)

    try {
      const interests = interestsText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)

      await updateProfile({
        name: fullName.trim(),
        username: username.trim(),
        collegeOrOrganization: institution.trim(),
        bio: bio.trim(),
        profileImage: profileImage.trim(),
        location: {
          city: city.trim(),
          country: country.trim(),
          formatted: [city.trim(), country.trim()].filter(Boolean).join(', '),
        },
        availability: {
          days: availDays,
          timeSlots: availSlots,
        },
        interests,
        teachingSkills: teachSkills,
        learningSkills: learnSkills,
      })
      setCompleted(true)
    } catch (err) {
      setSubmitError(err?.message || 'Could not save your profile. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <Navbar />

      <main className="auth-main">
        <div className="auth-wrapper auth-wrapper-wide">
          <button
            type="button"
            className="auth-back-link"
            onClick={() => navigate('/dashboard')}
          >
            ← Back to Dashboard
          </button>

          <div className="auth-card">
            {completed ? (
              <div className="setup-complete-card">
                <div className="setup-complete-emoji" aria-hidden="true">
                  🎉
                </div>
                <div>
                  <span className="auth-badge">Profile Saved</span>
                  <h1 className="auth-title">Welcome to TaleX, @{username.trim()}!</h1>
                  <p className="auth-subtitle">
                    Your skill-exchange profile is live and visible to compatible peers.
                  </p>
                </div>

                <div className="setup-summary-box">
                  {signupEmail && (
                    <div className="summary-row">
                      <span className="summary-label">Account Email</span>
                      <span className="summary-value">{signupEmail}</span>
                    </div>
                  )}
                  <div className="summary-row">
                    <span className="summary-label">Name &amp; College / Organization</span>
                    <span className="summary-value">
                      {fullName.trim()} · {institution.trim()}
                    </span>
                  </div>
                  {(city.trim() || country.trim()) && (
                    <div className="summary-row">
                      <span className="summary-label">Location</span>
                      <span className="summary-value">
                        {[city.trim(), country.trim()].filter(Boolean).join(', ')}
                      </span>
                    </div>
                  )}
                  <div className="summary-row">
                    <span className="summary-label">🎓 Skills You Can Teach</span>
                    <div className="skill-tags-pool">
                      {teachSkills.map((skill) => (
                        <span key={skill.name} className="skill-tag-pill selected-teach">
                          {skill.name} ({skill.level})
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="summary-row">
                    <span className="summary-label">🔍 Skills You Want to Learn</span>
                    <div className="skill-tags-pool">
                      {learnSkills.map((skill) => (
                        <span key={skill.name} className="skill-tag-pill selected-learn">
                          {skill.name} ({skill.level})
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="setup-complete-actions">
                  <button
                    type="button"
                    className="setup-secondary-btn"
                    onClick={() => navigate('/profile', { id: user?.id || user?._id })}
                  >
                    View My Public Profile
                  </button>
                  <button
                    type="button"
                    className="auth-submit-btn"
                    onClick={() => navigate('/explore')}
                  >
                    Find Compatible Matches →
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="setup-progress" aria-hidden="true">
                  <span className="progress-step done" />
                  <span className="progress-step active" />
                </div>

                <div className="auth-card-header">
                  <span className="auth-badge">Profile &amp; Skills</span>
                  <h1 className="auth-title">Set up your TaleX profile</h1>
                  <p className="auth-subtitle">
                    {signupEmail
                      ? `Updating profile for ${signupEmail}. Share what you teach, want to learn, and when you're free.`
                      : 'Tell peers what you teach, what you want to learn, and your availability.'}
                  </p>
                </div>

                {submitError && (
                  <div className="auth-error-banner" role="alert">
                    {submitError}
                  </div>
                )}

                <form className="auth-form" onSubmit={handleSubmit} noValidate>
                  <div className="setup-row">
                    <div className="form-group">
                      <label htmlFor="setup-fullname" className="form-label">
                        Full Name
                      </label>
                      <input
                        id="setup-fullname"
                        type="text"
                        className={`form-input${errors.name ? ' has-error' : ''}`}
                        placeholder="e.g. Maya Lin"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value)
                          if (errors.name) setErrors((prev) => ({ ...prev, name: '' }))
                        }}
                      />
                      {errors.name && <span className="form-error">{errors.name}</span>}
                    </div>

                    <div className="form-group">
                      <label htmlFor="setup-username" className="form-label">
                        Username
                      </label>
                      <input
                        id="setup-username"
                        type="text"
                        className={`form-input${errors.username ? ' has-error' : ''}`}
                        placeholder="e.g. maya_lin"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value)
                          if (errors.username)
                            setErrors((prev) => ({ ...prev, username: '' }))
                        }}
                      />
                      {errors.username && (
                        <span className="form-error">{errors.username}</span>
                      )}
                    </div>
                  </div>

                  <div className="setup-row">
                    <div className="form-group">
                      <label htmlFor="setup-institution" className="form-label">
                        College / Organization
                      </label>
                      <input
                        id="setup-institution"
                        type="text"
                        className={`form-input${errors.institution ? ' has-error' : ''}`}
                        placeholder="e.g. IIT Bombay or Acme Corp"
                        value={institution}
                        onChange={(e) => {
                          setInstitution(e.target.value)
                          if (errors.institution)
                            setErrors((prev) => ({ ...prev, institution: '' }))
                        }}
                      />
                      {errors.institution && (
                        <span className="form-error">{errors.institution}</span>
                      )}
                    </div>

                    <div className="form-group">
                      <label htmlFor="setup-image" className="form-label">
                        Profile Image URL (Optional)
                      </label>
                      <input
                        id="setup-image"
                        type="url"
                        className="form-input"
                        placeholder="https://..."
                        value={profileImage}
                        onChange={(e) => setProfileImage(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="setup-row">
                    <div className="form-group">
                      <label htmlFor="setup-city" className="form-label">
                        City (Preference for local matches)
                      </label>
                      <input
                        id="setup-city"
                        type="text"
                        className="form-input"
                        placeholder="e.g. Mumbai, Bengaluru, San Francisco"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="setup-country" className="form-label">
                        Country
                      </label>
                      <input
                        id="setup-country"
                        type="text"
                        className="form-input"
                        placeholder="e.g. India, USA"
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="setup-bio" className="form-label">
                      Bio
                    </label>
                    <textarea
                      id="setup-bio"
                      className="form-input"
                      rows={3}
                      placeholder="Introduce yourself and share what kind of skill exchange you're looking for..."
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="setup-interests" className="form-label">
                      Common Interests (Comma-separated, optional)
                    </label>
                    <input
                      id="setup-interests"
                      type="text"
                      className="form-input"
                      placeholder="e.g. Open Source, Music, Startups, Photography"
                      value={interestsText}
                      onChange={(e) => setInterestsText(e.target.value)}
                    />
                  </div>

                  {/* Availability */}
                  <div className="skill-section">
                    <div className="skill-section-head">
                      <span className="skill-section-title">🕒 Availability</span>
                      <span className="skill-count-badge skill-count-teach">
                        {availDays.length} days · {availSlots.length} slots
                      </span>
                    </div>

                    <div className="availability-group">
                      <div className="skill-tags-pool">
                        {DAYS_OPTIONS.map((day) => {
                          const active = availDays.includes(day)
                          return (
                            <button
                              key={day}
                              type="button"
                              className={`skill-tag-pill${active ? ' selected-teach' : ''}`}
                              onClick={() =>
                                toggleAvailabilityItem(availDays, setAvailDays, day)
                              }
                            >
                              {day}
                            </button>
                          )
                        })}
                      </div>

                      <div className="skill-tags-pool">
                        {TIME_SLOT_OPTIONS.map((slot) => {
                          const active = availSlots.includes(slot)
                          return (
                            <button
                              key={slot}
                              type="button"
                              className={`skill-tag-pill${active ? ' selected-learn' : ''}`}
                              onClick={() =>
                                toggleAvailabilityItem(availSlots, setAvailSlots, slot)
                              }
                            >
                              {slot}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Skills They Can Teach */}
                  <SkillSelector
                    title="🎓 Skills You Can Teach"
                    variant="teach"
                    selectedSkills={teachSkills}
                    allOptions={skillCatalog}
                    onToggleSkill={(skillName) =>
                      toggleSkillInList(
                        teachSkills,
                        setTeachSkills,
                        skillName,
                        'Intermediate',
                        'teachSkills'
                      )
                    }
                    onLevelChange={(skillName, level) =>
                      updateSkillLevel(setTeachSkills, skillName, level)
                    }
                    onAddCustomSkill={(skillName) =>
                      addCustomToPoolAndSelect(
                        teachSkills,
                        setTeachSkills,
                        skillName,
                        'Intermediate',
                        'teachSkills'
                      )
                    }
                    error={errors.teachSkills}
                  />

                  {/* Skills They Want to Learn */}
                  <SkillSelector
                    title="🔍 Skills You Want to Learn"
                    variant="learn"
                    selectedSkills={learnSkills}
                    allOptions={skillCatalog}
                    onToggleSkill={(skillName) =>
                      toggleSkillInList(
                        learnSkills,
                        setLearnSkills,
                        skillName,
                        'Beginner',
                        'learnSkills'
                      )
                    }
                    onLevelChange={(skillName, level) =>
                      updateSkillLevel(setLearnSkills, skillName, level)
                    }
                    onAddCustomSkill={(skillName) =>
                      addCustomToPoolAndSelect(
                        learnSkills,
                        setLearnSkills,
                        skillName,
                        'Beginner',
                        'learnSkills'
                      )
                    }
                    error={errors.learnSkills}
                  />

                  <button type="submit" className="auth-submit-btn" disabled={submitting}>
                    {submitting ? 'Saving Profile...' : 'Save Profile & Skills'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default ProfileSetup
