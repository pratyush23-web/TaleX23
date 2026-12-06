import { useCallback, useEffect, useState } from 'react'
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  updateUserProfile,
} from '../services/api.js'
import { AuthContext } from './authContext.js'

const TOKEN_STORAGE_KEY = 'talex_token'
const USER_STORAGE_KEY = 'talex_user'

function readStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || null
  } catch {
    return null
  }
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function persistAuth(token, user) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
    }

    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    } else {
      localStorage.removeItem(USER_STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readStoredToken)
  const [user, setUser] = useState(() => (readStoredToken() ? readStoredUser() : null))
  const [isVerifying, setIsVerifying] = useState(() => Boolean(readStoredToken()))

  const clearSession = useCallback(() => {
    persistAuth(null, null)
    setToken(null)
    setUser(null)
  }, [])

  const setAuthSession = useCallback((nextToken, nextUser) => {
    persistAuth(nextToken, nextUser)
    setToken(nextToken)
    setUser(nextUser)
  }, [])

  useEffect(() => {
    const initialToken = readStoredToken()
    if (!initialToken) {
      return
    }

    let cancelled = false

    fetchCurrentUser(initialToken)
      .then((res) => {
        if (cancelled) return
        const freshUser = res?.data?.user || null
        if (freshUser) {
          persistAuth(initialToken, freshUser)
          setUser(freshUser)
        } else {
          clearSession()
        }
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          clearSession()
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsVerifying(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [clearSession])

  const register = useCallback(
    async (credentials) => {
      const res = await registerUser(credentials)
      const nextToken = res?.data?.token
      const nextUser = res?.data?.user
      if (!nextToken || !nextUser) {
        throw new Error('Invalid registration response from server')
      }
      setAuthSession(nextToken, nextUser)
      return res.data
    },
    [setAuthSession]
  )

  const login = useCallback(
    async (credentials) => {
      const res = await loginUser(credentials)
      const nextToken = res?.data?.token
      const nextUser = res?.data?.user
      if (!nextToken || !nextUser) {
        throw new Error('Invalid login response from server')
      }
      setAuthSession(nextToken, nextUser)
      return res.data
    },
    [setAuthSession]
  )

  const syncUser = useCallback(
    (nextUser) => {
      if (!nextUser) return
      if (token) {
        persistAuth(token, nextUser)
      }
      setUser(nextUser)
    },
    [token]
  )

  const updateProfile = useCallback(
    async (profileData) => {
      if (!token) {
        throw new Error('Please log in before updating your profile.')
      }
      const res = await updateUserProfile(profileData, token)
      const updatedUser = res?.data?.user
      if (updatedUser) {
        persistAuth(token, updatedUser)
        setUser(updatedUser)
      }
      return res.data
    },
    [token]
  )

  const logout = useCallback(async () => {
    const activeToken = token
    clearSession()
    if (activeToken) {
      try {
        await logoutUser(activeToken)
      } catch {
        // Ignore network/401 errors when clearing local session
      }
    }
  }, [token, clearSession])

  const isAuthenticated = Boolean(token && user)

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isVerifying,
        register,
        login,
        logout,
        updateProfile,
        syncUser,
        setAuthSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
