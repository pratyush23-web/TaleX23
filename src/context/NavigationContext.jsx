import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const NavigationContext = createContext(null)

function getLocationState() {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  }
}

/**
 * NavigationProvider – lightweight client-side routing synced with History API.
 * Supports '/', '/explore', and URL query parameters (?q=...&category=...).
 */
export function NavigationProvider({ children }) {
  const [location, setLocation] = useState(getLocationState)

  useEffect(() => {
    const handlePopState = () => setLocation(getLocationState())
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigate = useCallback((to, paramsObj, options = {}) => {
    let url = to
    if (paramsObj) {
      const params = new URLSearchParams()
      Object.entries(paramsObj).forEach(([key, value]) => {
        if (value && String(value).trim()) {
          params.set(key, String(value).trim())
        }
      })
      const qs = params.toString()
      if (qs) url = `${to}?${qs}`
    }

    const currentUrl = window.location.pathname + window.location.search
    if (currentUrl !== url) {
      if (options.replace) {
        window.history.replaceState({}, '', url)
      } else {
        window.history.pushState({}, '', url)
      }
    }
    setLocation(getLocationState())
    if (!options.preserveScroll) {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [])

  const searchParams = new URLSearchParams(location.search)

  return (
    <NavigationContext.Provider value={{ pathname: location.pathname, searchParams, navigate }}>
      {children}
    </NavigationContext.Provider>
  )
}

export function useNavigation() {
  const ctx = useContext(NavigationContext)
  if (!ctx) throw new Error('useNavigation must be used within <NavigationProvider>')
  return ctx
}
