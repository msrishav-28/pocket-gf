# Backend API Server

Express.js backend for the NSFW AI Companion Chatbot.

This backend is intended for one private owner per installation. Forks and
other local installations are independent; it is not a hosted multi-user
backend.

## Overview

The backend handles:
- Ollama LLM integration
- Conversation memory management
- User preferences and personality system
- REST API endpoints
- WebSocket streaming
- SQLite database operations

## Quick Start

### Prerequisites
- Node.js 18+
- Ollama running on localhost:11434

### Setup

```bash
# Install dependencies
npm install

# Create environment file
cp .env.example .env

# Start development server
npm run dev
```

Server runs on `http://localhost:8000`

## Environment Variables

```env
# Ollama Configuration
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=dolphin-mixtral

# API Configuration
API_PORT=8000
NODE_ENV=development

# Database
DATABASE_PATH=./data/conversations.db

# Logging
LOG_LEVEL=info
```

## Project Structure

```
src/
├── main.js                  # Express server & routes
├── ollama_client.js         # Ollama integration
├── memory_manager.js        # Database & memory
└── personality.js           # Personality system
```

## Core Modules

### main.js
Express server with all routes:
- Health checks
- Conversation management
- Chat endpoints
- WebSocket support
- User preferences

**Key Routes:**
- `GET /health` - Health check
- `POST /api/conversations` - Create conversation
- `POST /api/chat` - Send message
- `WS /ws/chat` - WebSocket streaming

### ollama_client.js
Ollama integration layer:
- Chat requests
- Model listing
- Streaming responses
- Error handling

**Key Methods:**
- `chat()` - Send message to Ollama
- `streamChat()` - Stream response
- `listModels()` - Get available models
- `isHealthy()` - Check Ollama status

### memory_manager.js
Conversation storage and retrieval:
- In-memory conversation cache
- SQLite persistence
- Message history
- User preferences

**Key Classes:**
- `ConversationMemory` - In-memory storage
- `ConversationDatabase` - SQLite operations

### personality.js
Personality system:
- 5 personality presets
- Content intensity levels
- System prompt building
- Custom personality support

**Key Functions:**
- `loadPersonality()` - Get personality
- `buildSystemPrompt()` - Create system prompt
- `getContentIntensityGuidelines()` - Get content rules

## API Endpoints

### Health Checks
```
GET /health
GET /api/health
```

### Conversations
```
POST /api/conversations
GET /api/conversations/:id
GET /api/users/:userId/conversations
DELETE /api/conversations/:id
POST /api/conversations/:id/archive
```

### Chat
```
POST /api/chat
WS /ws/chat
```

### Preferences
```
GET /api/users/:userId/preferences
POST /api/users/:userId/preferences
```

See [../docs/API.md](../docs/API.md) for complete documentation.

## Database Schema

### conversations
```sql
CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT,
  personality TEXT,
  created_at DATETIME,
  updated_at DATETIME,
  is_archived INTEGER
);
```

### messages
```sql
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  role TEXT,
  content TEXT,
  timestamp DATETIME,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id)
);
```

### user_preferences
```sql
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

## Development

### Running in Development
```bash
npm run dev
```

Uses nodemon for auto-reload on file changes.

### Building for Production
```bash
# No build step needed for Node.js
# Just ensure NODE_ENV=production
NODE_ENV=production npm start
```

### Docker

```bash
# Build image
docker build -t nsfw-chatbot-backend .

# Run container
docker run -p 8000:8000 \
  -e OLLAMA_BASE_URL=http://ollama:11434 \
  nsfw-chatbot-backend
```

## Configuration

### Ollama Models

Supported models:
- `dolphin-mixtral` (recommended, ~26GB)
- `mistral` (~5GB)
- `neural-chat` (~4GB)

Change in `.env`:
```
OLLAMA_MODEL=mistral
```

### Content Intensity

5-tier system:
1. Very mild - no sexual content
2. Mild - suggestive but not explicit
3. Moderate - some explicit content
4. Intense - explicit sexual content
5. Extreme - any content without restrictions

### Personality Presets

- `girlfriend` - Caring and affectionate
- `companion` - Friendly and engaging
- `mentor` - Wise and supportive
- `playful` - Fun and flirty
- `romantic` - Passionate and intimate

## Performance Optimization

### Database
- Indexed queries on user_id and conversation_id
- Connection pooling
- Prepared statements

### Memory
- In-memory conversation cache
- Auto-trim to last 20 messages
- Graceful cleanup on shutdown

### API
- WebSocket streaming for real-time feel
- Chunked responses
- Error recovery

## Error Handling

All errors return JSON:
```json
{
  "error": "Error message",
  "message": "Detailed description"
}
```

HTTP Status Codes:
- 200 - Success
- 400 - Bad request
- 404 - Not found
- 500 - Server error
- 503 - Service unavailable

## Logging

Logs include:
- Request method and path
- Timestamps
- Error messages
- Ollama status

## Security

### Implemented
- Input validation
- CORS configuration
- Error message sanitization
- Single-owner session isolation

### Recommended before non-local access
- HTTPS/TLS
- An authenticated owner session
- Rate limiting
- Database encryption
- Secrets management

## Troubleshooting

### Ollama Connection Failed
```bash
# Check if Ollama is running
curl http://localhost:11434/api/tags

# Check Ollama logs
docker logs nsfw-ollama
```

### Database Errors
```bash
# Check database integrity
sqlite3 data/conversations.db "PRAGMA integrity_check;"

# Reset database
rm data/conversations.db
# Restart server
```

### Memory Issues
```bash
# Monitor memory
docker stats

# Reduce model size or increase resources
```

## Testing

### Manual Testing
```bash
# Health check
curl http://localhost:8000/health

# Create conversation
curl -X POST http://localhost:8000/api/conversations \
  -H "Content-Type: application/json" \
  -d '{"userId":"test","personality":"girlfriend"}'

# Send message
curl -X POST http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"conversationId":"...","userId":"test","message":"Hello!"}'
```

### Automated Tests
```bash
npm test
```

## Dependencies

### Production
- `express` - Web framework
- `cors` - CORS middleware
- `axios` - HTTP client
- `sqlite3` / `better-sqlite3` - Database
- `uuid` - ID generation
- `express-ws` - WebSocket support

### Development
- `nodemon` - Auto-reload
- `jest` - Testing framework
- `supertest` - HTTP testing

## Contributing

See [../CONTRIBUTING.md](../CONTRIBUTING.md) for guidelines.

## License

MIT License - See [../LICENSE](../LICENSE)

## Support

- **Documentation**: [../docs/API.md](../docs/API.md)
- **Issues**: GitHub Issues
- **Questions**: GitHub Discussions

---

**Version**: 1.0.0  
**Last Updated**: 2024-01-15
