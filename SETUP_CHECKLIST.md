# Setup Checklist

Complete checklist for getting the NSFW AI Companion Chatbot up and running.

## Pre-Setup

- [ ] You have Node.js 18+ installed
- [ ] You have Docker & Docker Compose installed (for Docker setup)
- [ ] You have Ollama installed (for local development)
- [ ] You have Git installed
- [ ] You have a code editor (VS Code, etc.)

## Option 1: Docker Compose (Recommended)

### Step 1: Clone Repository
- [ ] Clone the repository: `git clone https://github.com/yourusername/nsfw-ai-companion-chatbot.git`
- [ ] Navigate to directory: `cd nsfw-ai-companion-chatbot`

### Step 2: Start Services
- [ ] Run: `docker-compose up -d`
- [ ] Wait 30-60 seconds for services to start
- [ ] Check status: `docker-compose ps`

### Step 3: Verify Services
- [ ] API health: `curl http://localhost:8000/health`
- [ ] Ollama: `curl http://localhost:11434/api/tags`
- [ ] Frontend: Open http://localhost:3000

### Step 4: First Use
- [ ] Verify age (18+)
- [ ] Create new conversation
- [ ] Send test message
- [ ] Verify response

### Step 5: Customize (Optional)
- [ ] Edit `backend/.env` to change model
- [ ] Edit `frontend/.env` to change API URL
- [ ] Restart services: `docker-compose restart`

## Option 2: Local Development

### Step 1: Clone Repository
- [ ] Clone the repository
- [ ] Navigate to directory

### Step 2: Run Setup Script
- [ ] Run: `bash scripts/setup.sh`
- [ ] Verify all dependencies installed
- [ ] Check for errors

### Step 3: Start Ollama
- [ ] Open terminal
- [ ] Run: `ollama serve`
- [ ] Wait for startup message
- [ ] Verify: `curl http://localhost:11434/api/tags`

### Step 4: Start Backend
- [ ] Open new terminal
- [ ] Navigate to backend: `cd backend`
- [ ] Run: `npm run dev`
- [ ] Verify: `curl http://localhost:8000/health`

### Step 5: Start Frontend
- [ ] Open new terminal
- [ ] Navigate to frontend: `cd frontend`
- [ ] Run: `npm run dev`
- [ ] Open http://localhost:3000

### Step 6: Download Models (Optional)
- [ ] Open new terminal
- [ ] Run: `bash scripts/download_models.sh`
- [ ] Wait for models to download

### Step 7: First Use
- [ ] Verify age (18+)
- [ ] Create new conversation
- [ ] Send test message
- [ ] Verify response

## Post-Setup Verification

### Backend
- [ ] API responds to health check
- [ ] Ollama is connected
- [ ] Database file created
- [ ] No errors in logs

### Frontend
- [ ] Page loads without errors
- [ ] Age verification gate displays
- [ ] Can create conversation
- [ ] Can send messages
- [ ] Responses stream in real-time

### Integration
- [ ] Frontend connects to API
- [ ] Messages are saved
- [ ] Conversations persist
- [ ] Settings are saved

## Configuration

### Backend Configuration
- [ ] Copy `backend/.env.example` to `backend/.env`
- [ ] Set `OLLAMA_BASE_URL` (default: http://localhost:11434)
- [ ] Set `OLLAMA_MODEL` (default: dolphin-mixtral)
- [ ] Set `API_PORT` (default: 8000)
- [ ] Set `NODE_ENV` (development or production)

### Frontend Configuration
- [ ] Copy `frontend/.env.example` to `frontend/.env`
- [ ] Set `VITE_API_URL` (default: http://localhost:8000)

## Testing

### Manual Testing
- [ ] Age verification works
- [ ] Can create conversation
- [ ] Can send message
- [ ] Response appears
- [ ] Settings save
- [ ] Personality changes work
- [ ] Content intensity changes work
- [ ] Conversation history persists
- [ ] Can delete conversation
- [ ] Mobile responsive

### API Testing
- [ ] `GET /health` returns 200
- [ ] `POST /api/conversations` creates conversation
- [ ] `POST /api/chat` sends message
- [ ] `WS /ws/chat` streams response
- [ ] `GET /api/users/:userId/preferences` returns preferences

### Performance
- [ ] Page loads in <3 seconds
- [ ] First message response in <5 seconds
- [ ] No console errors
- [ ] No memory leaks
- [ ] Smooth animations

## Troubleshooting

### If API won't start
- [ ] Check port 8000 is available
- [ ] Check Node.js version (18+)
- [ ] Check dependencies installed: `npm install`
- [ ] Check logs for errors
- [ ] Try: `npm run dev`

### If Frontend won't load
- [ ] Check port 3000 is available
- [ ] Check dependencies installed: `npm install`
- [ ] Check `VITE_API_URL` in `.env`
- [ ] Check browser console for errors
- [ ] Try: `npm run dev`

### If Ollama won't connect
- [ ] Check Ollama is running: `ollama serve`
- [ ] Check port 11434 is available
- [ ] Check `OLLAMA_BASE_URL` in backend `.env`
- [ ] Verify: `curl http://localhost:11434/api/tags`
- [ ] Check Ollama logs

### If messages won't send
- [ ] Check API is running
- [ ] Check Ollama is running
- [ ] Check browser console for errors
- [ ] Check API logs for errors
- [ ] Try refreshing page

### If model not found
- [ ] List models: `ollama list`
- [ ] Pull model: `ollama pull dolphin-mixtral`
- [ ] Update `OLLAMA_MODEL` in backend `.env`
- [ ] Restart backend

## Deployment Preparation

### Before Deploying
- [ ] All tests passing
- [ ] No console errors
- [ ] Performance acceptable
- [ ] Security review complete
- [ ] Documentation updated

### Environment Setup
- [ ] Production `.env` files created
- [ ] Secrets configured
- [ ] Database backed up
- [ ] Logs configured
- [ ] Monitoring setup

### Security
- [ ] HTTPS enabled
- [ ] CORS configured
- [ ] Authentication setup
- [ ] Rate limiting enabled
- [ ] Input validation active

## Maintenance

### Regular Tasks
- [ ] Monitor disk usage
- [ ] Check error logs
- [ ] Update dependencies monthly
- [ ] Backup database weekly
- [ ] Review security patches

### Monitoring
- [ ] API health checks
- [ ] Ollama connectivity
- [ ] Database integrity
- [ ] Memory usage
- [ ] Error rates

## Documentation

### Read These First
- [ ] [README.md](README.md) - Overview
- [ ] [QUICKSTART.md](QUICKSTART.md) - Quick start
- [ ] [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) - Architecture

### Reference
- [ ] [docs/API.md](docs/API.md) - API documentation
- [ ] [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) - Deployment
- [ ] [CONTRIBUTING.md](CONTRIBUTING.md) - Contributing
- [ ] [TESTING.md](TESTING.md) - Testing

## Support

### If You Get Stuck
1. Check [QUICKSTART.md](QUICKSTART.md)
2. Check [TESTING.md](TESTING.md) for troubleshooting
3. Check [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
4. Search GitHub Issues
5. Create new issue with details

### Useful Commands

**Docker**
```bash
docker-compose up -d          # Start services
docker-compose down           # Stop services
docker-compose logs -f        # View logs
docker-compose ps             # Check status
```

**Backend**
```bash
npm install                   # Install dependencies
npm run dev                   # Development mode
npm test                      # Run tests
npm start                     # Production mode
```

**Frontend**
```bash
npm install                   # Install dependencies
npm run dev                   # Development mode
npm run build                 # Production build
npm run preview               # Preview build
```

**Ollama**
```bash
ollama serve                  # Start Ollama
ollama list                   # List models
ollama pull dolphin-mixtral   # Download model
```

## Success Criteria

You're ready to use the app when:
- [ ] Docker services running (or local services running)
- [ ] API responds to health check
- [ ] Frontend loads without errors
- [ ] Can verify age
- [ ] Can create conversation
- [ ] Can send message
- [ ] Response appears
- [ ] No console errors

## Next Steps

After successful setup:
1. Explore different personalities in Settings
2. Try different content intensity levels
3. Read [docs/API.md](docs/API.md) to understand API
4. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) to understand system
5. Consider deploying to production (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md))

## Checklist Summary

- [ ] Prerequisites installed
- [ ] Repository cloned
- [ ] Services started
- [ ] Services verified
- [ ] First use tested
- [ ] Configuration complete
- [ ] Manual tests passed
- [ ] API tests passed
- [ ] Performance acceptable
- [ ] Documentation read
- [ ] Ready to use!

---

**You're all set! Enjoy the NSFW AI Companion Chatbot! 🎉**

For help, see [INDEX.md](INDEX.md) for complete navigation guide.
