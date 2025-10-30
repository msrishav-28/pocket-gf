# System Architecture

## Overview

The NSFW AI Companion Chatbot follows a modular three-tier architecture designed for flexibility, scalability, and privacy.

```
┌─────────────────────────────────────────────────────────────┐
│                    Frontend (PWA)                           │
│  React + Vite + TailwindCSS + Zustand                       │
│  - Chat UI with real-time streaming                         │
│  - Offline capability via Service Workers                   │
│  - Progressive enhancement                                  │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTP/WebSocket
┌──────────────────────▼──────────────────────────────────────┐
│              API Layer (Express.js)                         │
│  - Conversation memory management                           │
│  - Personality system                                       │
│  - User session handling                                    │
│  - Context injection                                        │
└──────────────────────┬──────────────────────────────────────┘
                       │ REST API
┌──────────────────────▼──────────────────────────────────────┐
│         LLM Backend (Ollama)                                │
│  - Dolphin-Mixtral / MythoMax                               │
│  - Uncensored model serving                                 │
│  - Local or remote deployment                              │
└─────────────────────────────────────────────────────────────┘
```

## Component Details

### 1. Frontend (PWA)

**Technology Stack:**
- React 18 for UI components
- Vite for fast builds
- TailwindCSS for styling
- Zustand for state management
- Lucide React for icons
- Axios for HTTP requests

**Key Features:**
- Responsive design (desktop, tablet, mobile)
- Real-time message streaming via WebSocket
- Offline capability with Service Workers
- Progressive Web App (installable)
- Age verification gate
- Settings panel for personality & content intensity

**File Structure:**
```
frontend/
├── src/
│   ├── components/
│   │   ├── ChatMessage.jsx      # Message display
│   │   ├── ChatInput.jsx        # Input field
│   │   ├── ChatWindow.jsx       # Main chat area
│   │   ├── Sidebar.jsx          # Conversation list
│   │   └── Settings.jsx         # User preferences
│   ├── services/
│   │   └── api.js               # API client
│   ├── store.js                 # Zustand store
│   ├── App.jsx                  # Root component
│   └── main.jsx                 # Entry point
└── public/
    ├── manifest.json            # PWA manifest
    └── sw.js                    # Service Worker
```

### 2. API Layer (Express.js)

**Technology Stack:**
- Express.js for HTTP server
- WebSocket support via express-ws
- SQLite for persistent storage
- Redis for session management (optional)
- Axios for Ollama communication

**Key Endpoints:**

#### Health & Status
- `GET /health` - Basic health check
- `GET /api/health` - Detailed health with Ollama status
- `GET /api/models` - List available models

#### Conversations
- `POST /api/conversations` - Create new conversation
- `GET /api/conversations/:id` - Get conversation history
- `GET /api/users/:userId/conversations` - List user's conversations
- `DELETE /api/conversations/:id` - Delete conversation
- `POST /api/conversations/:id/archive` - Archive conversation

#### Chat
- `POST /api/chat` - Send message (non-streaming)
- `WS /ws/chat` - WebSocket for streaming responses

#### User Preferences
- `GET /api/users/:userId/preferences` - Get user settings
- `POST /api/users/:userId/preferences` - Update settings

**Database Schema:**

```sql
-- Conversations table
CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT,
  personality TEXT,
  created_at DATETIME,
  updated_at DATETIME,
  is_archived INTEGER
);

-- Messages table
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  role TEXT,           -- 'user' or 'assistant'
  content TEXT,
  timestamp DATETIME,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id)
);

-- User preferences table
CREATE TABLE user_preferences (
  user_id TEXT PRIMARY KEY,
  personality_type TEXT,
  custom_personality TEXT,
  content_intensity INTEGER,
  age_verified INTEGER,
  created_at DATETIME,
  updated_at DATETIME
);
```

### 3. LLM Backend (Ollama)

**Supported Models:**
- Dolphin-Mixtral (recommended for NSFW)
- MythoMax
- Custom models via Modelfile

**Configuration:**
- Base URL: `http://ollama:11434` (Docker) or `http://localhost:11434` (local)
- Model selection: Configurable via `OLLAMA_MODEL` env var
- Streaming: Supported for real-time responses

## Data Flow

### Chat Message Flow

```
1. User sends message in frontend
   ↓
2. Frontend adds message to local state
   ↓
3. Frontend sends to API via HTTP/WebSocket
   ↓
4. API adds user message to conversation memory
   ↓
5. API formats messages with system prompt
   ↓
6. API sends to Ollama
   ↓
7. Ollama streams response chunks
   ↓
8. API streams chunks back to frontend
   ↓
9. Frontend displays chunks in real-time
   ↓
10. API saves full conversation to database
```

### Conversation Memory Management

```
In-Memory Cache (Active Sessions)
├── Conversation ID → ConversationMemory
│   ├── messages: []
│   ├── personality: "system prompt"
│   └── metadata: {userId, createdAt, etc}
└── Auto-trim to last 20 messages for context window

Persistent Storage (SQLite)
├── conversations table
├── messages table
└── user_preferences table
```

## Security Considerations

### Privacy
- **Local-First**: All conversations stored on user's device or controlled server
- **No Third-Party APIs**: Direct Ollama communication only
- **Encryption**: Recommended for production deployments
- **Age Verification**: Client-side gate before NSFW access

### Content Control
- **Intensity Levels**: 5-tier system (1=mild, 5=extreme)
- **Personality Presets**: Predefined safe personas
- **Custom Prompts**: User-defined system prompts
- **Content Filtering**: Optional per-user settings

### Data Protection
- **User Sessions**: Isolated by userId
- **Conversation Isolation**: Each conversation is independent
- **No Analytics**: No tracking or telemetry
- **Graceful Shutdown**: Proper cleanup on server stop

## Deployment Scenarios

### Local Development
```
All services on localhost:
- Frontend: http://localhost:3000
- API: http://localhost:8000
- Ollama: http://localhost:11434
```

### Docker Compose (Recommended)
```
docker-compose up -d
- Frontend: http://localhost:3000
- API: http://localhost:8000
- Ollama: http://localhost:11434
```

### Hybrid Cloud Deployment
```
- Frontend: Vercel/Netlify (free)
- API: VPS ($5-10/month)
- Ollama: Vast.ai GPU ($0.10-0.30/hour)
```

## Performance Considerations

### Frontend
- Vite for fast HMR during development
- Code splitting for optimized builds
- Service Worker caching for offline support
- Lazy loading of components

### API
- Connection pooling for database
- In-memory conversation cache
- Streaming responses for real-time feel
- Graceful error handling

### LLM
- Model quantization for faster inference
- Batch processing support
- Context window optimization
- Memory-efficient streaming

## Scaling Strategy

### Horizontal Scaling
1. **Frontend**: Deploy to CDN (Vercel, Netlify)
2. **API**: Load balance multiple instances
3. **Database**: Replicate SQLite or migrate to PostgreSQL
4. **Ollama**: Dedicated GPU instances

### Vertical Scaling
1. Increase model size (13B → 70B parameters)
2. Use better hardware (GPU with more VRAM)
3. Optimize context window
4. Implement caching layer (Redis)

## Monitoring & Logging

### Health Checks
- API health endpoint every 30 seconds
- Ollama connectivity verification
- Database connection validation

### Logging
- Structured logs with timestamps
- Error tracking and reporting
- Request/response logging (development)
- Performance metrics

## Future Enhancements

- [ ] Multi-user support with authentication
- [ ] Cloud sync for conversation history
- [ ] Voice input/output
- [ ] Image generation integration
- [ ] Custom model fine-tuning
- [ ] Advanced analytics (privacy-preserving)
- [ ] Mobile app (React Native)
- [ ] Plugin system for extensibility
