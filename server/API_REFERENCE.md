# TaleX Backend API & Socket.IO Reference

Base URL (Local): `http://localhost:5000`

All JSON responses follow a consistent envelope:

**Success:**
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

**Error:**
```json
{
  "success": false,
  "message": "Descriptive error message"
}
```

Protected routes require header:
`Authorization: Bearer <JWT_TOKEN>`

---

## 1. Health

| Method | Endpoint | Auth | Description | Status Codes |
|---|---|---|---|---|
| `GET` | `/` | Public | Service metadata | `200` |
| `GET` | `/api/health` | Public | Server health check | `200` |

---

## 2. Authentication (`/api/auth`)

| Method | Endpoint | Auth | Request Body | Response `data` | Status Codes |
|---|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ email, password, name?, username?, institution?, bio?, location?, teachingSkills?, learningSkills?, interests?, availability? }` | `{ user, token }` | `201`, `400`, `409` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `{ user, token }` | `200`, `400`, `401` |
| `POST` | `/api/auth/logout` | Bearer | `{}` | `{}` | `200`, `401` |
| `GET` | `/api/auth/me` | Bearer | — | `{ user }` | `200`, `401` |

---

## 3. User Profiles & Skills (`/api/users`, `/api/skills`)

| Method | Endpoint | Auth | Request Body / Query | Response `data` | Status Codes |
|---|---|---|---|---|---|
| `GET` | `/api/users/explore` | Optional | Query: `?q=&category=&location=&page=1&limit=20` | `{ users, pagination }` | `200` |
| `GET` | `/api/users/me` | Bearer | — | `{ user }` | `200`, `401` |
| `POST` / `PUT` | `/api/users/profile` | Bearer | `{ name?, username?, bio?, collegeOrOrganization?, institution?, location?, profileImage?, interests?, learningOptions?, availability?, teachingSkills?, learningSkills? }` | `{ user }` | `200`, `400`, `409` |
| `PATCH` | `/api/users/profile-image` | Bearer | `{ profileImage }` | `{ user }` | `200`, `400` |
| `PATCH` | `/api/users/location` | Bearer | `{ city?, state?, country?, formatted?, coordinates?: { lat, lng } }` | `{ user }` | `200`, `400` |
| `PATCH` | `/api/users/availability` | Bearer | `{ days?, timeSlots?, timezone? }` | `{ user }` | `200`, `400` |
| `POST` | `/api/users/skills/teaching` | Bearer | `{ name, category?, level?: "Beginner"\|"Intermediate"\|"Advanced", emoji? }` | `{ user }` | `201`, `400`, `409` |
| `POST` | `/api/users/skills/learning` | Bearer | `{ name, category?, level?, emoji?, progress?, hoursLogged? }` | `{ user }` | `201`, `400`, `409` |
| `PATCH` | `/api/users/skills/:type/:skillEntryId` | Bearer | Params: `type` = `teaching`\|`learning`; Body: `{ level?, progress?, hoursLogged? }` | `{ user }` | `200`, `400`, `404` |
| `DELETE` | `/api/users/skills/:type/:skillEntryId` | Bearer | Params: `type` = `teaching`\|`learning` | `{ user }` | `200`, `400`, `404` |
| `GET` | `/api/users/blocked` | Bearer | — | `{ blockedUsers }` | `200` |
| `POST` | `/api/users/:id/block` | Bearer | Param: target user `id` | `{ blockedUserId }` | `200`, `400`, `404` |
| `DELETE` | `/api/users/:id/block` | Bearer | Param: target user `id` | `{ unblockedUserId }` | `200`, `400` |
| `POST` | `/api/users/:id/report` | Bearer | `{ reason, details? }` | `{ report }` | `201`, `400`, `404` |
| `GET` | `/api/users/:id` | Optional | Param: Mongo `_id` or `username` | `{ user, reviews, completedSessionsCount, connection, isBlocked }` | `200`, `404` |
| `GET` | `/api/skills` | Public | Query: `?category=&q=` | `{ skills, count }` | `200` |
| `POST` | `/api/skills` | Bearer | `{ name, category?, aliases?, emoji? }` | `{ skill }` | `201`, `400` |

---

## 4. Weighted Skill Matching Engine (`/api/matches`)

Weights: **Skill Compatibility (50%)**, **Experience Compatibility (15%)**, **Availability (15%)**, **Location Proximity (10%, non-blocking preference)**, **Common Interests (10%)**.

| Method | Endpoint | Auth | Query / Params | Response `data` | Status Codes |
|---|---|---|---|---|---|
| `GET` | `/api/matches` | Bearer | Query: `?limit=20&minScore=0&skill=&category=&location=` | `{ matches: [{ user, compatibilityScore, matchScore, isMutualMatch, matchedSkills, breakdown, explanation }], count }` | `200`, `401` |
| `GET` | `/api/matches/:userId` | Bearer | Param: `userId` | `{ user, compatibilityScore, matchScore, isMutualMatch, matchedSkills, breakdown, explanation }` | `200`, `400`, `404` |

---

## 5. Connections (`/api/connections`)

| Method | Endpoint | Auth | Request Body / Params | Response `data` | Status Codes |
|---|---|---|---|---|---|
| `POST` | `/api/connections/request` | Bearer | `{ receiverId? \| receiverUsername?, requestType?, skillToLearn?, skillToTeach?, learningOption?, message? }` | `{ connection }` | `201`, `400`, `404`, `409` |
| `GET` | `/api/connections/received` | Bearer | Query: `?status=pending\|rejected\|accepted` | `{ requests, count }` | `200` |
| `GET` | `/api/connections/sent` | Bearer | Query: `?status=pending\|rejected\|accepted` | `{ requests, count }` | `200` |
| `GET` | `/api/connections` | Bearer | — | `{ connections, count }` | `200` |
| `PATCH` | `/api/connections/:id/accept` | Bearer | Param: connection `id` (receiver only) | `{ connection }` | `200`, `400`, `403`, `404` |
| `PATCH` | `/api/connections/:id/reject` | Bearer | Param: connection `id` (receiver only) | `{ connection }` | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/connections/:id/cancel` | Bearer | Param: connection `id` (sender only, pending only) | `{ id }` | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/connections/:id` | Bearer | Param: connection `id` (participant only) | `{ id }` | `200`, `403`, `404` |

---

## 6. Private Chat & Messages (`/api/messages` + Socket.IO)

Restricted strictly to **accepted connections**.

### REST Endpoints
| Method | Endpoint | Auth | Request Body / Params | Response `data` | Status Codes |
|---|---|---|---|---|---|
| `GET` | `/api/messages/conversations` | Bearer | — | `{ conversations, count }` | `200` |
| `POST` | `/api/messages/conversations` | Bearer | `{ partnerId }` | `{ conversation }` | `200`, `400`, `403` |
| `GET` | `/api/messages/:conversationId` | Bearer | Query: `?limit=50&before=<ISO>` | `{ conversationId, messages, count }` | `200`, `403`, `404` |
| `POST` | `/api/messages/:conversationId` | Bearer | `{ message }` | `{ message }` | `201`, `400`, `403`, `404` |
| `PATCH` | `/api/messages/:conversationId/read` | Bearer | — | `{ conversationId, modifiedCount }` | `200`, `403`, `404` |

### Socket.IO Events (`auth: { token }`)
- **Client → Server:**
  - `conversation:join` `{ conversationId }` (ack: `{ success, conversationId }` or `{ success: false, message }`)
  - `conversation:leave` `{ conversationId }`
  - `message:send` `{ conversationId, message }` (ack: `{ success, data: { message } }`)
  - `message:read` `{ conversationId }` (ack: `{ success, data: { modifiedCount } }`)
  - `typing:start` / `typing:stop` `{ conversationId }`
- **Server → Client:**
  - `message:new` (persisted message payload)
  - `message:read_receipt` `{ conversationId, readerId, readAt }`
  - `notification:new` (real-time notification object)
  - `user:status` `{ userId, isOnline, lastSeenAt? }`
  - `users:online` `{ userIds }`

---

## 7. Learning Sessions (`/api/sessions`)

| Method | Endpoint | Auth | Request Body / Query | Response `data` | Status Codes |
|---|---|---|---|---|---|
| `POST` | `/api/sessions` | Bearer | `{ teacherId?, learnerId?, partnerId?, role?, skill, date: "YYYY-MM-DD", time: "HH:MM", duration?, meetingLink?, format?, note?, requireConfirmation? }` | `{ session }` | `201`, `400`, `403`, `404` |
| `GET` | `/api/sessions` | Bearer | Query: `?status=pending\|scheduled\|completed\|cancelled` | `{ sessions, count }` | `200` |
| `GET` | `/api/sessions/upcoming` | Bearer | — | `{ sessions, count }` | `200` |
| `GET` | `/api/sessions/past` | Bearer | — | `{ sessions, count }` | `200` |
| `PATCH` | `/api/sessions/:id` | Bearer | `{ date?, time?, duration?, meetingLink?, note?, title?, format? }` | `{ session }` | `200`, `400`, `403`, `404` |
| `PATCH` | `/api/sessions/:id/confirm` | Bearer | — | `{ session }` | `200`, `400`, `403`, `404` |
| `PATCH` | `/api/sessions/:id/complete` | Bearer | — | `{ session }` | `200`, `400`, `403`, `404` |
| `PATCH` | `/api/sessions/:id/cancel` | Bearer | — | `{ session }` | `200`, `400`, `403`, `404` |

---

## 8. Ratings & Reviews (`/api/reviews`)

| Method | Endpoint | Auth | Request Body / Params | Response `data` | Status Codes |
|---|---|---|---|---|---|
| `POST` | `/api/reviews` | Bearer | `{ sessionId, rating: 1..5, comment?, skill? }` (completed session participants only, 1 review per session per reviewer) | `{ review, receiverRating: { average, count } }` | `201`, `400`, `403`, `404`, `409` |
| `GET` | `/api/reviews/user/:userId` | Public | Param: `userId` | `{ rating, reviews, count }` | `200`, `400`, `404` |
| `GET` | `/api/reviews/session/:sessionId` | Bearer | Param: `sessionId` (participants only) | `{ reviews, count }` | `200`, `400`, `403`, `404` |

---

## 9. Notifications (`/api/notifications`)

| Method | Endpoint | Auth | Query / Params | Response `data` | Status Codes |
|---|---|---|---|---|---|
| `GET` | `/api/notifications` | Bearer | Query: `?unreadOnly=true&limit=30` | `{ notifications, unreadCount }` | `200` |
| `PATCH` | `/api/notifications/:id/read` | Bearer | Param: notification `id` | `{ notification }` | `200`, `400`, `403`, `404` |
| `PATCH` | `/api/notifications/read-all` | Bearer | — | `{ modifiedCount }` | `200` |
