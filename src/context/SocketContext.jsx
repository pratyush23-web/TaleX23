import { useCallback, useEffect, useState } from 'react'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/api.js'
import { createSocketConnection } from '../services/socket.js'
import { SocketContext } from './socketContext.js'
import { useAuth } from './useAuth.js'

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth()
  const [socket, setSocket] = useState(null)
  const [connected, setConnected] = useState(false)
  const [onlineUserIds, setOnlineUserIds] = useState([])
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)

  const refreshNotifications = useCallback(async () => {
    if (!token || !isAuthenticated) return
    try {
      const res = await fetchNotifications({ limit: 30 }, token)
      const list = res?.data?.notifications || []
      setNotifications(list)
      setUnreadCount(
        typeof res?.data?.unreadCount === 'number'
          ? res.data.unreadCount
          : list.filter((n) => !n.read).length
      )
    } catch {
      // Ignore transient fetch errors
    }
  }, [token, isAuthenticated])

  useEffect(() => {
    if (!token || !isAuthenticated) {
      return
    }

    let cancelled = false

    ;(async () => {
      try {
        const res = await fetchNotifications({ limit: 30 }, token)
        if (cancelled) return
        const list = res?.data?.notifications || []
        setNotifications(list)
        setUnreadCount(
          typeof res?.data?.unreadCount === 'number'
            ? res.data.unreadCount
            : list.filter((n) => !n.read).length
        )
      } catch {
        // Ignore transient fetch errors
      }
    })()

    const client = createSocketConnection(token)

    const onConnect = () => {
      setSocket(client)
      setConnected(true)
    }
    const onDisconnect = () => {
      setConnected(false)
    }
    const onOnlineList = ({ userIds }) => {
      if (Array.isArray(userIds)) setOnlineUserIds(userIds)
    }
    const onUserStatus = ({ userId, isOnline }) => {
      if (!userId) return
      setOnlineUserIds((prev) => {
        if (isOnline) {
          return prev.includes(userId) ? prev : [...prev, userId]
        }
        return prev.filter((id) => id !== userId)
      })
    }
    const onNotificationNew = (notif) => {
      if (!notif) return
      setNotifications((prev) => {
        const exists = prev.some((n) => n.id === notif.id)
        if (exists) return prev
        return [notif, ...prev]
      })
      setUnreadCount((c) => c + 1)
    }

    client.on('connect', onConnect)
    client.on('disconnect', onDisconnect)
    client.on('users:online', onOnlineList)
    client.on('user:status', onUserStatus)
    client.on('notification:new', onNotificationNew)

    return () => {
      cancelled = true
      client.off('connect', onConnect)
      client.off('disconnect', onDisconnect)
      client.off('users:online', onOnlineList)
      client.off('user:status', onUserStatus)
      client.off('notification:new', onNotificationNew)
      client.disconnect()
      setSocket(null)
      setConnected(false)
    }
  }, [token, isAuthenticated])

  const markAsRead = useCallback(
    async (notificationId) => {
      if (!token || !notificationId) return
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
      )
      setUnreadCount((prev) => Math.max(0, prev - 1))
      try {
        await markNotificationRead(notificationId, token)
      } catch {
        refreshNotifications()
      }
    },
    [token, refreshNotifications]
  )

  const markAllAsRead = useCallback(async () => {
    if (!token) return
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    try {
      await markAllNotificationsRead(token)
    } catch {
      refreshNotifications()
    }
  }, [token, refreshNotifications])

  return (
    <SocketContext.Provider
      value={{
        socket: isAuthenticated ? socket : null,
        connected: isAuthenticated ? connected : false,
        onlineUserIds: isAuthenticated ? onlineUserIds : [],
        notifications: isAuthenticated ? notifications : [],
        unreadCount: isAuthenticated ? unreadCount : 0,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </SocketContext.Provider>
  )
}
