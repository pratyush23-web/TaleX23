import { io } from 'socket.io-client'

const DEFAULT_SOCKET_URL = import.meta.env.DEV ? '' : 'http://localhost:5000'
export const SOCKET_BASE_URL = (
  import.meta.env.VITE_SOCKET_URL ||
  import.meta.env.VITE_API_URL ||
  DEFAULT_SOCKET_URL
).replace(/\/$/, '')

export function createSocketConnection(token) {
  return io(SOCKET_BASE_URL || undefined, {
    auth: { token },
    transports: ['polling', 'websocket'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
  })
}
