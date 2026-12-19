# API Documentation

This API belongs to one private installation and one owner. The `userId`
fields in the legacy routes identify records within that installation; they
do not provide shared multi-user accounts or authentication.

## Base URL

```
http://localhost:8000  (private local instance)
```

## Authentication

The current API uses a caller-supplied owner ID and is not authenticated.
That is acceptable only for local development. Before exposing a private
single-owner instance beyond localhost, add an owner session and enforce
authorization on every resource. This project does not target shared
multi-user accounts.

## Response Format

All responses are JSON with the following structure:

**Success:**
```json
{
  "data": { ... },
  "status": 200
}
```

**Error:**
```json
{
  "error": "Error message",
  "message": "Detailed error description"
}
```

---

## Endpoints

### Health & Status

#### Check API Health
```
GET /health
GET /api/health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00Z",
  "ollama": "connected",
  "environment": "production"
}
```

#### Get Available Models
```
GET /api/models
```

**Response:**
```json
{
  "models": [
    {
      "name": "dolphin-mixtral",
      "modified_at": "2024-01-15T10:00:00Z",
      "size": 26000000000,
      "digest": "..."
    }
  ],
  "default": "dolphin-mixtral"
}
```

---

## Conversations

### Create Conversation
```
POST /api/conversations
Content-Type: application/json

{
  "userId": "user-123",
  "personality": "girlfriend",
  "title": "My First Chat"
}
```

**Parameters:**
- `userId` (required): Unique user identifier
- `personality` (optional): One of `girlfriend`, `companion`, `mentor`, `playful`, `romantic`, or `custom`
- `title` (optional): Conversation title

**Response:**
```json
{
  "conversationId": "conv-uuid",
  "userId": "user-123",
  "personality": "girlfriend",
  "createdAt": "2024-01-15T10:30:00Z"
}
```

### Get Conversation
```
GET /api/conversations/{conversationId}
```

**Response:**
```json
{
  "conversationId": "conv-uuid",
  "messages": [
    {
      "role": "user",
      "content": "Hello!",
      "timestamp": "2024-01-15T10:30:00Z"
    },
    {
      "role": "assistant",
      "content": "Hi there! How can I help?",
      "timestamp": "2024-01-15T10:30:05Z"
    }
  ],
  "summary": {
    "userId": "user-123",
    "messageCount": 2,
    "createdAt": "2024-01-15T10:30:00Z",
    "lastUpdated": "2024-01-15T10:30:05Z",
    "personality": "girlfriend"
  }
}
```

### Get User Conversations
```
GET /api/users/{userId}/conversations
```

**Response:**
```json
{
  "conversations": [
    {
      "id": "conv-uuid-1",
      "title": "My First Chat",
      "personality": "girlfriend",
      "created_at": "2024-01-15T10:30:00Z",
      "updated_at": "2024-01-15T10:35:00Z",
      "is_archived": 0
    },
    {
      "id": "conv-uuid-2",
      "title": "Second Conversation",
      "personality": "romantic",
      "created_at": "2024-01-15T11:00:00Z",
      "updated_at": "2024-01-15T11:05:00Z",
      "is_archived": 0
    }
  ]
}
```

### Delete Conversation
```
DELETE /api/conversations/{conversationId}
```

**Response:**
```json
{
  "success": true
}
```

### Archive Conversation
```
POST /api/conversations/{conversationId}/archive
```

**Response:**
```json
{
  "success": true
}
```

---

## Chat

### Send Message (Non-Streaming)
```
POST /api/chat
Content-Type: application/json

{
  "conversationId": "conv-uuid",
  "userId": "user-123",
  "message": "How are you today?",
  "personality": "girlfriend"
}
```

**Parameters:**
- `conversationId` (required): Conversation ID
- `userId` (required): User ID
- `message` (required): User message
- `personality` (optional): Override personality for this message

**Response:**
```json
{
  "conversationId": "conv-uuid",
  "message": "I'm doing great! Thanks for asking. How about you?",
  "timestamp": "2024-01-15T10:30:05Z"
}
```

### Stream Chat (WebSocket)
```
WS /ws/chat
```

**Connection:**
```javascript
const ws = new WebSocket('ws://localhost:8000/ws/chat');

ws.onopen = () => {
  ws.send(JSON.stringify({
    conversationId: "conv-uuid",
    userId: "user-123",
    message: "Hello!",
    personality: "girlfriend"
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  // Handle different message types
};
```

**Message Types:**

**User Message Confirmation:**
```json
{
  "type": "user_message",
  "message": "Hello!",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

**Response Chunk:**
```json
{
  "type": "chunk",
  "content": "Hi there! ",
  "done": false
}
```

**Completion:**
```json
{
  "type": "done",
  "message": "Hi there! How are you doing today?",
  "timestamp": "2024-01-15T10:30:05Z"
}
```

**Error:**
```json
{
  "type": "error",
  "error": "Failed to process message"
}
```

---

## User Preferences

### Get User Preferences
```
GET /api/users/{userId}/preferences
```

**Response:**
```json
{
  "user_id": "user-123",
  "personality_type": "girlfriend",
  "custom_personality": null,
  "content_intensity": 3,
  "age_verified": 1,
  "created_at": "2024-01-15T10:00:00Z",
  "updated_at": "2024-01-15T10:30:00Z"
}
```

### Update User Preferences
```
POST /api/users/{userId}/preferences
Content-Type: application/json

{
  "personality_type": "romantic",
  "content_intensity": 4,
  "age_verified": 1
}
```

**Parameters:**
- `personality_type` (optional): Personality preset
- `custom_personality` (optional): Custom system prompt
- `content_intensity` (optional): 1-5 scale
- `age_verified` (optional): 0 or 1

**Response:**
```json
{
  "success": true,
  "preferences": {
    "user_id": "user-123",
    "personality_type": "romantic",
    "custom_personality": null,
    "content_intensity": 4,
    "age_verified": 1,
    "updated_at": "2024-01-15T10:30:00Z"
  }
}
```

---

## Error Handling

### Common Error Responses

**400 Bad Request:**
```json
{
  "error": "conversationId, userId, and message are required"
}
```

**404 Not Found:**
```json
{
  "error": "Conversation not found"
}
```

**500 Internal Server Error:**
```json
{
  "error": "Failed to process chat message",
  "message": "Detailed error description"
}
```

**503 Service Unavailable:**
```json
{
  "status": "error",
  "message": "Ollama service unavailable"
}
```

---

## Rate Limiting

Currently, no rate limiting is implemented. For production, implement:
- Per-user rate limits (e.g., 100 requests/minute)
- Per-IP rate limits
- Exponential backoff for retries

---

## Pagination

List endpoints support pagination:

```
GET /api/users/{userId}/conversations?limit=50&offset=0
```

**Parameters:**
- `limit` (optional): Number of results (default: 50, max: 100)
- `offset` (optional): Number of results to skip (default: 0)

---

## WebSocket Best Practices

1. **Reconnection**: Implement exponential backoff for reconnection attempts
2. **Heartbeat**: Send periodic pings to keep connection alive
3. **Error Recovery**: Gracefully handle connection drops
4. **Message Queuing**: Queue messages if connection is lost

**Example Reconnection:**
```javascript
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;
const BASE_RECONNECT_DELAY = 1000;

function connect() {
  ws = new WebSocket('ws://localhost:8000/ws/chat');
  
  ws.onopen = () => {
    reconnectAttempts = 0;
  };
  
  ws.onclose = () => {
    if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      const delay = BASE_RECONNECT_DELAY * Math.pow(2, reconnectAttempts);
      setTimeout(connect, delay);
      reconnectAttempts++;
    }
  };
}
```

---

## API Versioning

Current version: `v1`

Future versions will be available at:
- `/api/v2/...`
- `/api/v3/...`

---

## CORS Policy

The API allows requests from all origins by default. For production, configure CORS:

```javascript
app.use(cors({
  origin: ['https://example.com', 'https://app.example.com'],
  credentials: true,
  methods: ['GET', 'POST', 'DELETE', 'PUT']
}));
```

---

## Request/Response Examples

### Example: Complete Chat Flow

**1. Create Conversation**
```bash
curl -X POST http://localhost:8000/api/conversations \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-123",
    "personality": "girlfriend",
    "title": "First Chat"
  }'
```

**2. Send Message**
```bash
curl -X POST http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "conversationId": "conv-uuid",
    "userId": "user-123",
    "message": "Hello!",
    "personality": "girlfriend"
  }'
```

**3. Get Conversation**
```bash
curl http://localhost:8000/api/conversations/conv-uuid
```

**4. List Conversations**
```bash
curl http://localhost:8000/api/users/user-123/conversations
```

---

## SDK Examples

### JavaScript/Node.js

Use the REST and WebSocket examples above as a starting point for an API consumer.

### Python

```python
import requests
import json

BASE_URL = "http://localhost:8000"

# Create conversation
response = requests.post(
    f"{BASE_URL}/api/conversations",
    json={
        "userId": "user-123",
        "personality": "girlfriend"
    }
)
conv_id = response.json()["conversationId"]

# Send message
response = requests.post(
    f"{BASE_URL}/api/chat",
    json={
        "conversationId": conv_id,
        "userId": "user-123",
        "message": "Hello!"
    }
)
print(response.json()["message"])
```

### cURL

See examples above.
