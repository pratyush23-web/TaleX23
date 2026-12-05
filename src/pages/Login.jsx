import { useState } from 'react'
import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import './Auth.css'

function EyeIcon({ visible }) {
  if (visible) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    )
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function Login() {
  const { searchParams, navigate } = useNavigation()
  const { login, user } = useAuth()
  const redirectTarget = searchParams.get('redirect') || ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [loginSuccess, setLoginSuccess] = useState(false)

  const validate = () => {
    const nextErrors = {}
    if (!email.trim()) {
      nextErrors.email = 'Email is required.'
    } else if (!EMAIL_REGEX.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.'
    }

    if (!password) {
      nextErrors.password = 'Password is required.'
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.'
    }

    return nextErrors
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const validationErrors = validate()
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      setLoginSuccess(false)
      setSubmitError('')
      return
    }
    setErrors({})
    setSubmitError('')
    setSubmitting(true)

    try {
      await login({
        email: email.trim(),
        password,
      })
      if (redirectTarget && redirectTarget.startsWith('/')) {
        navigate(redirectTarget, null, { replace: true })
        return
      }
      setLoginSuccess(true)
    } catch (err) {
      setLoginSuccess(false)
      setSubmitError(err?.message || 'Unable to log in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <Navbar />

      <main className="auth-main">
        <div className="auth-wrapper">
          <button
            type="button"
            className="auth-back-link"
            onClick={() => navigate('/')}
          >
            ← Back to Home
          </button>

          <div className="auth-card">
            <div className="auth-card-header">
              <span className="auth-badge">Welcome Back</span>
              <h1 className="auth-title">Log in to TaleX</h1>
              <p className="auth-subtitle">
                Continue sharing skills and connecting with learners worldwide.
              </p>
            </div>

            {loginSuccess && (
              <div className="auth-success-banner" role="status">
                <span>✓ Signed in as <strong>{user?.email || email.trim()}</strong>.</span>
                <div className="auth-success-actions">
                  <button
                    type="button"
                    className="auth-success-btn"
                    onClick={() => navigate('/dashboard')}
                  >
                    Go to Dashboard →
                  </button>
                  <button
                    type="button"
                    className="auth-success-btn"
                    onClick={() => navigate('/explore')}
                  >
                    Explore Skills
                  </button>
                </div>
              </div>
            )}

            {submitError && (
              <div className="auth-error-banner" role="alert">
                {submitError}
              </div>
            )}

            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              {/* Email */}
              <div className="form-group">
                <label htmlFor="login-email" className="form-label">Email</label>
                <input
                  id="login-email"
                  type="email"
                  className={`form-input${errors.email ? ' has-error' : ''}`}
                  placeholder="you@university.edu"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (errors.email) setErrors(prev => ({ ...prev, email: '' }))
                  }}
                  autoComplete="email"
                />
                {errors.email && <span className="form-error">{errors.email}</span>}
              </div>

              {/* Password */}
              <div className="form-group">
                <label htmlFor="login-password" className="form-label">Password</label>
                <div className="input-wrap">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    className={`form-input form-input-password${errors.password ? ' has-error' : ''}`}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (errors.password) setErrors(prev => ({ ...prev, password: '' }))
                    }}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(s => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <EyeIcon visible={showPassword} />
                  </button>
                </div>
                {errors.password && <span className="form-error">{errors.password}</span>}
              </div>

              <button type="submit" className="auth-submit-btn" disabled={submitting}>
                {submitting ? 'Logging in...' : 'Log In'}
              </button>
            </form>

            <div className="auth-switch">
              New to TaleX?
              <button
                type="button"
                className="auth-switch-btn"
                onClick={() => navigate('/signup')}
              >
                Create an account
              </button>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default Login
