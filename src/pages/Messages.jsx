import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import { useSocket } from '../context/useSocket.js'
import {
  createOrGetConversation,
  fetchAcceptedConnections,
  fetchConversationMessages,
  fetchConversations,
  markConversationReadRest,
  sendMessageRest,
} from '../services/api.js'
import './Messages.css'

function SearchIcon() {
  return (
    <svg
      className="chat-search-icon"
      width="16"
      height="16"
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

function formatMsgTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function Messages() {
  const { searchParams, navigate } = useNavigation()
  const { user, token } = useAuth()
  const { socket, connected, onlineUserIds } = useSocket()

  const partnerParam = searchParams.get('partner') || ''
  const currentUserId = String(user?.id || user?._id || '')

  const [threads, setThreads] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [messagesByConv, setMessagesByConv] = useState({})
  const [searchQuery, setSearchQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [typingConvId, setTypingConvId] = useState(null)
  const [chatError, setChatError] = useState('')
  const messagesEndRef = useRef(null)
  const typingTimerRef = useRef(null)

  const loadThreads = useCallback(async () => {
    if (!token) return
    setLoading(true)
    setChatError('')
    try {
      const [convRes, connRes] = await Promise.all([
        fetchConversations(token),
        fetchAcceptedConnections(token),
      ])

      let list = convRes?.data?.conversations || []
      const accepted = connRes?.data?.connections || []

      const existingPartnerIds = new Set(
        list.map((c) => String(c.partner?.id || c.partner?._id || ''))
      )

      const missingConns = accepted.filter(
        (c) => c.partner && !existingPartnerIds.has(String(c.partner.id || c.partner._id))
      )

      if (missingConns.length > 0) {
        const createdList = await Promise.all(
          missingConns.map((c) =>
            createOrGetConversation(c.partner.id || c.partner._id, token)
              .then((r) => r?.data?.conversation)
              .catch(() => null)
          )
        )
        list = [...list, ...createdList.filter(Boolean)]
      }

      setThreads(list)

      if (partnerParam) {
        const targetThread = list.find(
          (t) =>
            String(t.partner?.id || t.partner?._id) === partnerParam ||
            t.partner?.username === partnerParam
        )
        if (targetThread) {
          setSelectedId(targetThread.id)
        }
      } else if (list.length > 0 && window.innerWidth > 900) {
        setSelectedId((prev) => prev || list[0].id)
      }
    } catch (err) {
      setChatError(err?.message || 'Unable to load conversations.')
    } finally {
      setLoading(false)
    }
  }, [token, partnerParam])

  useEffect(() => {
    loadThreads()
  }, [loadThreads])

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedId) || null,
    [threads, selectedId]
  )

  const activeMessages = useMemo(
    () => (selectedId ? messagesByConv[selectedId] || [] : []),
    [messagesByConv, selectedId]
  )

  const markRead = useCallback(
    async (convId) => {
      if (!convId || !token) return
      setThreads((prev) =>
        prev.map((t) => (t.id === convId ? { ...t, unreadCount: 0 } : t))
      )
      if (socket && socket.connected) {
        socket.emit('message:read', { conversationId: convId })
      } else {
        try {
          await markConversationReadRest(convId, token)
        } catch {
          // ignore transient error
        }
      }
    },
    [socket, token]
  )

  // Load message history and join room whenever selectedId or socket changes
  useEffect(() => {
    if (!selectedId || !token) return
    let cancelled = false

    const loadMessages = async () => {
      try {
        const res = await fetchConversationMessages(selectedId, {}, token)
        if (cancelled) return
        setMessagesByConv((prev) => ({
          ...prev,
          [selectedId]: res?.data?.messages || [],
        }))
        await markRead(selectedId)
      } catch (err) {
        if (!cancelled) {
          setChatError(err?.message || 'Unable to load conversation messages.')
        }
      }
    }

    loadMessages()

    const joinRoom = () => {
      if (socket && socket.connected) {
        socket.emit('conversation:join', { conversationId: selectedId })
      }
    }

    joinRoom()
    if (socket) {
      socket.on('connect', joinRoom)
    }

    // Fallback polling when Socket.IO is temporarily disconnected
    const pollInterval = !connected
      ? setInterval(() => {
          loadMessages()
        }, 4000)
      : null

    return () => {
      cancelled = true
      if (pollInterval) clearInterval(pollInterval)
      if (socket) {
        socket.off('connect', joinRoom)
        if (socket.connected) {
          socket.emit('conversation:leave', { conversationId: selectedId })
        }
      }
    }
  }, [selectedId, token, socket, connected, markRead])

  // Real-time Socket.IO message, read-receipt, and typing listeners
  useEffect(() => {
    if (!socket) return

    const onMessageNew = (msg) => {
      if (!msg?.conversationId) return
      const convId = String(msg.conversationId)

      setMessagesByConv((prev) => {
        const existing = prev[convId] || []
        if (existing.some((m) => m.id === msg.id)) return prev
        return { ...prev, [convId]: [...existing, msg] }
      })

      const isForMe = String(msg.sender) !== currentUserId
      const isOpen = convId === selectedId

      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== convId) return t
          return {
            ...t,
            unreadCount: isForMe && !isOpen ? (t.unreadCount || 0) + 1 : 0,
            lastMessage: {
              text: msg.message,
              sender: msg.sender,
              timestamp: msg.timestamp,
            },
          }
        })
      )

      if (isOpen && isForMe) {
        markRead(convId)
      }
    }

    const onReadReceipt = ({ conversationId, readAt }) => {
      if (!conversationId) return
      setMessagesByConv((prev) => {
        const list = prev[conversationId]
        if (!list) return prev
        return {
          ...prev,
          [conversationId]: list.map((m) =>
            String(m.sender) === currentUserId ? { ...m, read: true, readAt } : m
          ),
        }
      })
    }

    const onTypingStart = ({ conversationId, userId }) => {
      if (userId !== currentUserId) {
        setTypingConvId(conversationId)
      }
    }

    const onTypingStop = ({ conversationId, userId }) => {
      if (userId !== currentUserId) {
        setTypingConvId((prev) => (prev === conversationId ? null : prev))
      }
    }

    socket.on('message:new', onMessageNew)
    socket.on('message:read_receipt', onReadReceipt)
    socket.on('typing:start', onTypingStart)
    socket.on('typing:stop', onTypingStop)

    return () => {
      socket.off('message:new', onMessageNew)
      socket.off('message:read_receipt', onReadReceipt)
      socket.off('typing:start', onTypingStart)
      socket.off('typing:stop', onTypingStop)
    }
  }, [socket, currentUserId, selectedId, markRead])

  // Auto-scroll to latest message
  useEffect(() => {
    if (activeThread && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [activeThread, activeMessages.length])

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return threads
    return threads.filter((t) => {
      const p = t.partner || {}
      return [p.name, p.username, p.collegeOrOrganization, p.locationText, t.skillTopic]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [threads, searchQuery])

  const handleDraftChange = (e) => {
    setDraft(e.target.value)
    if (socket && socket.connected && selectedId) {
      socket.emit('typing:start', { conversationId: selectedId })
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current)
      typingTimerRef.current = setTimeout(() => {
        socket.emit('typing:stop', { conversationId: selectedId })
      }, 1200)
    }
  }

  const appendSavedMessage = (convId, msg) => {
    if (!msg) return
    setMessagesByConv((prev) => {
      const existing = prev[convId] || []
      if (existing.some((m) => m.id === msg.id)) return prev
      return { ...prev, [convId]: [...existing, msg] }
    })
    setThreads((prev) =>
      prev.map((t) =>
        t.id === convId
          ? {
              ...t,
              lastMessage: {
                text: msg.message,
                sender: msg.sender,
                timestamp: msg.timestamp,
              },
            }
          : t
      )
    )
  }

  const sendViaRestFallback = async (convId, text) => {
    const res = await sendMessageRest(convId, text, token)
    appendSavedMessage(convId, res?.data?.message)
  }

  const handleSendMessage = async (e) => {
    e.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || !selectedId || sending) return

    setDraft('')
    setChatError('')
    setSending(true)

    if (socket && socket.connected) {
      socket.emit('typing:stop', { conversationId: selectedId })
      let settled = false
      const timeoutId = setTimeout(async () => {
        if (settled) return
        settled = true
        try {
          await sendViaRestFallback(selectedId, trimmed)
        } catch (err) {
          setChatError(err?.message || 'Could not send message.')
          setDraft(trimmed)
        } finally {
          setSending(false)
        }
      }, 4000)

      socket.emit(
        'message:send',
        { conversationId: selectedId, message: trimmed },
        async (ack) => {
          if (settled) return
          settled = true
          clearTimeout(timeoutId)
          if (ack?.success && ack?.data?.message) {
            appendSavedMessage(selectedId, ack.data.message)
            setSending(false)
          } else {
            try {
              await sendViaRestFallback(selectedId, trimmed)
            } catch (err) {
              setChatError(ack?.message || err?.message || 'Could not send message.')
              setDraft(trimmed)
            } finally {
              setSending(false)
            }
          }
        }
      )
    } else {
      try {
        await sendViaRestFallback(selectedId, trimmed)
      } catch (err) {
        setChatError(err?.message || 'Could not send message.')
        setDraft(trimmed)
      } finally {
        setSending(false)
      }
    }
  }

  return (
    <div className="messages-page">
      <Navbar />

      <main className="messages-shell">
        <div className={`messages-container${activeThread ? ' has-active-chat' : ''}`}>
          {/* ── Chat Sidebar (Connected Users Only) ────────────── */}
          <aside className="chat-sidebar" aria-label="Connected users">
            <div className="chat-sidebar-head">
              <div className="chat-sidebar-title-row">
                <h1 className="chat-sidebar-title">Messages</h1>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="chat-status-pill">
                    {connected ? '🟢 Live' : '🟡 Syncing'}
                  </span>
                  <span className="chat-connected-badge">{threads.length} Connected</span>
                </div>
              </div>

              <div className="chat-search-wrap">
                <SearchIcon />
                <input
                  type="text"
                  className="chat-search-input"
                  placeholder="Search connected users..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search connected users"
                />
              </div>
            </div>

            <div className="chat-threads-scroll">
              {loading ? (
                <div className="sidebar-no-results">Loading conversations...</div>
              ) : filteredThreads.length > 0 ? (
                filteredThreads.map((thread) => {
                  const p = thread.partner || {}
                  const partnerId = String(p.id || p._id || '')
                  const isOnline = onlineUserIds.includes(partnerId) || p.isOnline
                  const isActive = thread.id === selectedId
                  const lastText = thread.lastMessage?.text || ''
                  const lastTime = formatMsgTime(thread.lastMessage?.timestamp)
                  const lastIsMe =
                    thread.lastMessage?.sender &&
                    String(thread.lastMessage.sender) === currentUserId

                  return (
                    <button
                      key={thread.id}
                      type="button"
                      className={`chat-thread-item${isActive ? ' active' : ''}`}
                      onClick={() => setSelectedId(thread.id)}
                    >
                      <div className="chat-avatar" style={{ background: p.gradient }}>
                        {p.initials}
                      </div>

                      <div className="chat-thread-meta">
                        <div className="chat-thread-top">
                          <span className="chat-thread-name">
                            {p.name || p.username}
                            {isOnline && (
                              <span
                                className="chat-online-dot"
                                title="Online"
                                aria-label="Online"
                              />
                            )}
                          </span>
                          {lastTime && <span className="chat-thread-time">{lastTime}</span>}
                        </div>

                        <span className="chat-thread-inst">
                          🎓 {p.collegeOrOrganization || 'TaleX Peer'}
                        </span>

                        <div className="chat-thread-bottom">
                          <span className="chat-thread-preview">
                            {lastText
                              ? `${lastIsMe ? 'You: ' : ''}${lastText}`
                              : 'Start a conversation'}
                          </span>
                          {thread.unreadCount > 0 && (
                            <span
                              className="chat-unread-badge"
                              aria-label={`${thread.unreadCount} unread messages`}
                            >
                              {thread.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })
              ) : (
                <div className="sidebar-no-results">
                  {threads.length === 0
                    ? 'Accept a connection request to start chatting privately.'
                    : `No connected users match "${searchQuery.trim()}".`}
                </div>
              )}
            </div>
          </aside>

          {/* ── Chat Window ────────────────────────────────────── */}
          <section className="chat-window" aria-label="Conversation window">
            {activeThread ? (
              <>
                <header className="chat-window-header">
                  <div className="chat-header-user">
                    <button
                      type="button"
                      className="chat-mobile-back"
                      onClick={() => setSelectedId(null)}
                    >
                      ← Back
                    </button>
                    <div
                      className="chat-avatar"
                      style={{ background: activeThread.partner?.gradient }}
                    >
                      {activeThread.partner?.initials}
                    </div>
                    <div>
                      <div className="chat-header-name">
                        {activeThread.partner?.name || activeThread.partner?.username}
                        {(onlineUserIds.includes(
                          String(activeThread.partner?.id || activeThread.partner?._id)
                        ) ||
                          activeThread.partner?.isOnline) && (
                          <span className="chat-online-dot" title="Online" />
                        )}
                      </div>
                      <div className="chat-header-inst">
                        🎓 {activeThread.partner?.collegeOrOrganization || 'TaleX Peer'}
                        {activeThread.partner?.locationText
                          ? ` · ${activeThread.partner.locationText}`
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="chat-header-pills">
                    <span className="chat-swap-pill">{activeThread.skillTopic}</span>
                    <button
                      type="button"
                      className="chat-swap-pill"
                      onClick={() =>
                        navigate('/sessions', {
                          partner:
                            activeThread.partner?.id || activeThread.partner?._id,
                        })
                      }
                    >
                      📅 Schedule Session
                    </button>
                  </div>
                </header>

                {chatError && (
                  <div className="chat-error-banner" role="alert">
                    ⚠️ {chatError}
                  </div>
                )}

                <div className="chat-history">
                  {activeMessages.length === 0 ? (
                    <div className="chat-window-empty">
                      <p className="chat-empty-sub">
                        Say hello to {activeThread.partner?.name} and coordinate your skill
                        exchange!
                      </p>
                    </div>
                  ) : (
                    activeMessages.map((msg) => {
                      const isMe = String(msg.sender) === currentUserId
                      return (
                        <div
                          key={msg.id}
                          className={`chat-msg-row ${isMe ? 'me' : 'partner'}`}
                        >
                          <div className="msg-bubble">{msg.message}</div>
                          <span className="msg-timestamp">
                            {formatMsgTime(msg.timestamp)}
                            {isMe && (msg.read ? ' · ✓✓ Read' : ' · ✓ Sent')}
                          </span>
                        </div>
                      )
                    })
                  )}
                  {typingConvId === activeThread.id && (
                    <div className="chat-typing-note">
                      {activeThread.partner?.name} is typing...
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form className="chat-compose-form" onSubmit={handleSendMessage}>
                  <input
                    type="text"
                    className="chat-compose-input"
                    placeholder={`Message ${activeThread.partner?.name || 'partner'}...`}
                    value={draft}
                    onChange={handleDraftChange}
                    aria-label={`Message ${activeThread.partner?.name || 'partner'}`}
                  />
                  <button
                    type="submit"
                    className="chat-send-btn"
                    disabled={!draft.trim() || sending}
                  >
                    {sending ? 'Sending...' : 'Send'}
                  </button>
                </form>
              </>
            ) : (
              <div className="chat-window-empty">
                <div className="chat-empty-icon" aria-hidden="true">
                  💬
                </div>
                <h2 className="chat-empty-title">Select a Conversation</h2>
                <p className="chat-empty-sub">
                  Choose any accepted connection from the sidebar to view your MongoDB chat
                  history and exchange real-time messages.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default Messages
