import { useEffect } from 'react'
import { AuthProvider } from './context/AuthContext.jsx'
import { NavigationProvider, useNavigation } from './context/NavigationContext.jsx'
import { SocketProvider } from './context/SocketContext.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'
import { useAuth } from './context/useAuth.js'
import Connections from './pages/Connections.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Explore from './pages/Explore.jsx'
import Home from './pages/Home.jsx'
import Login from './pages/Login.jsx'
import Messages from './pages/Messages.jsx'
import ProfileSetup from './pages/ProfileSetup.jsx'
import Sessions from './pages/Sessions.jsx'
import Signup from './pages/Signup.jsx'
import UserProfile from './pages/UserProfile.jsx'

function ProtectedRoute({ children }) {
  const { isAuthenticated, isVerifying } = useAuth()
  const { pathname, navigate } = useNavigation()

  useEffect(() => {
    if (!isVerifying && !isAuthenticated) {
      navigate('/login', { redirect: pathname }, { replace: true })
    }
  }, [isAuthenticated, isVerifying, pathname, navigate])

  if (!isAuthenticated) {
    return null
  }

  return children
}

function AppRoutes() {
  const { pathname, searchParams } = useNavigation()

  if (pathname === '/explore') {
    return <Explore />
  }
  if (pathname === '/profile') {
    return <UserProfile key={searchParams.get('id') || 'default'} />
  }
  if (pathname === '/dashboard') {
    return (
      <ProtectedRoute>
        <Dashboard />
      </ProtectedRoute>
    )
  }
  if (pathname === '/connections') {
    return (
      <ProtectedRoute>
        <Connections />
      </ProtectedRoute>
    )
  }
  if (pathname === '/messages') {
    return (
      <ProtectedRoute>
        <Messages />
      </ProtectedRoute>
    )
  }
  if (pathname === '/sessions') {
    return (
      <ProtectedRoute>
        <Sessions key={searchParams.get('partner') || 'default'} />
      </ProtectedRoute>
    )
  }
  if (pathname === '/login') {
    return <Login />
  }
  if (pathname === '/signup') {
    return <Signup />
  }
  if (pathname === '/profile-setup') {
    return (
      <ProtectedRoute>
        <ProfileSetup />
      </ProtectedRoute>
    )
  }

  return <Home />
}

function App() {
  return (
    <ThemeProvider>
      <NavigationProvider>
        <AuthProvider>
          <SocketProvider>
            <AppRoutes />
          </SocketProvider>
        </AuthProvider>
      </NavigationProvider>
    </ThemeProvider>
  )
}

export default App
