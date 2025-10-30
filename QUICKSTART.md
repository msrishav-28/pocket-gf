# Quick Start Guide

Get the NSFW AI Companion Chatbot running in minutes!

## Option 1: Docker Compose (Recommended)

**Fastest way to get started:**

```bash
# Clone repository
git clone https://github.com/yourusername/nsfw-ai-companion-chatbot.git
cd nsfw-ai-companion-chatbot

# Start all services
docker-compose up -d

# Wait for services to start (30-60 seconds)
sleep 30

# Open in browser
open http://localhost:3000
```

**That's it!** The application is now running:
- Frontend: http://localhost:3000
- API: http://localhost:8000
- Ollama: http://localhost:11434

**Stop services:**
```bash
docker-compose down
```

---

## Option 2: Local Development

**For development and customization:**

### Prerequisites
- Node.js 18+
- Ollama installed from https://ollama.ai

### Setup

```bash
# Clone repository
git clone https://github.com/yourusername/nsfw-ai-companion-chatbot.git
cd nsfw-ai-companion-chatbot

# Run setup script
bash scripts/setup.sh
```

### Start Services

**Terminal 1: Ollama**
```bash
ollama serve
```

**Terminal 2: Backend**
```bash
cd backend
npm run dev
```

**Terminal 3: Frontend**
```bash
cd frontend
npm run dev
```

**Terminal 4: Download Models (optional)**
```bash
bash scripts/download_models.sh
```

### Access Application
- Frontend: http://localhost:3000
- API: http://localhost:8000
- Ollama: http://localhost:11434

---

## First Time Setup

### 1. Age Verification
When you first open the app, you'll see an age verification gate. Click "I Confirm I'm 18+" to proceed.

### 2. Create a Conversation
Click "New Chat" in the sidebar to start a new conversation.

### 3. Customize Settings
Click "Settings" to:
- Choose AI personality (girlfriend, companion, mentor, playful, romantic)
- Adjust content intensity (1-5 scale)
- Verify age

### 4. Start Chatting
Type a message and press Enter to chat with the AI.

---

## Configuration

### Environment Variables

**Backend (.env)**
```
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=dolphin-mixtral
API_PORT=8000
NODE_ENV=development
```

**Frontend (.env)**
```
VITE_API_URL=http://localhost:8000
```

### Change Default Model

Edit `backend/.env`:
```
OLLAMA_MODEL=mistral
```

Available models:
- `dolphin-mixtral` (recommended, ~26GB)
- `mistral` (lightweight, ~5GB)
- `neural-chat` (fast, ~4GB)

---

## Troubleshooting

### "Cannot connect to Ollama"
- Make sure Ollama is running: `ollama serve`
- Check Ollama is accessible: `curl http://localhost:11434/api/tags`
- Verify `OLLAMA_BASE_URL` in backend/.env

### "Model not found"
- Pull a model: `ollama pull dolphin-mixtral`
- Check available models: `ollama list`
- Update `OLLAMA_MODEL` in backend/.env

### "Port already in use"
- Change ports in docker-compose.yml or .env
- Or kill existing process: `lsof -i :3000` then `kill -9 <PID>`

### "WebSocket connection failed"
- Check API is running on correct port
- Verify `VITE_API_URL` in frontend/.env
- Check browser console for errors

### "Database errors"
- Delete database: `rm backend/data/conversations.db`
- Restart API server
- Database will be recreated automatically

---

## Common Tasks

### View Logs

**Docker:**
```bash
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f ollama
```

**Local:**
- Backend: Check terminal where `npm run dev` is running
- Frontend: Check browser console (F12)
- Ollama: Check terminal where `ollama serve` is running

### Reset Application

```bash
# Docker
docker-compose down -v
docker-compose up -d

# Local
rm backend/data/conversations.db
# Restart services
```

### Update Dependencies

```bash
# Backend
cd backend
npm update

# Frontend
cd frontend
npm update
```

### Build for Production

```bash
# Frontend
cd frontend
npm run build
# Output in frontend/dist

# Backend
# Already production-ready, just run with NODE_ENV=production
```

---

## Next Steps

- Read [ARCHITECTURE.md](docs/ARCHITECTURE.md) for system design
- Check [API.md](docs/API.md) for API documentation
- See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for production setup
- Review [CONTRIBUTING.md](CONTRIBUTING.md) to contribute

---

## Performance Tips

### For Better Performance

1. **Use Dolphin-Mixtral** - Best for NSFW content
2. **Increase GPU VRAM** - If available
3. **Reduce context window** - Faster responses
4. **Use smaller model** - Mistral for speed
5. **Enable caching** - Reduce duplicate requests

### For Lower Resource Usage

1. **Use Mistral** - ~5GB vs 26GB
2. **Reduce message history** - Keep last 10 messages
3. **Disable streaming** - Faster initial response
4. **Use CPU quantization** - Slower but less VRAM

---

## Security Notes

- ✅ All conversations stored locally by default
- ✅ No data sent to third parties
- ✅ Age verification required
- ✅ Content intensity controls
- ⚠️ For production, enable HTTPS and authentication
- ⚠️ Secure your Ollama instance if exposed

---

## Getting Help

- **Issues**: https://github.com/yourusername/nsfw-ai-companion-chatbot/issues
- **Discussions**: https://github.com/yourusername/nsfw-ai-companion-chatbot/discussions
- **Documentation**: See `/docs` folder

---

## What's Next?

After getting started:

1. Explore different personalities in Settings
2. Try different content intensity levels
3. Check out the API documentation
4. Deploy to production (see DEPLOYMENT.md)
5. Contribute improvements (see CONTRIBUTING.md)

Enjoy! 🎉
