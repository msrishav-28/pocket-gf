# Getting Started

This guide will help you set up and run the NSFW AI Companion Chatbot.

## Prerequisites

- Docker and Docker Compose (for containerized setup)
- Node.js 18+ (for frontend development)
- Python 3.10+ (for backend development)
- Git

## Installation

### Option 1: Docker Compose (Recommended)

The fastest way to get started is using Docker Compose, which sets up all services automatically.

```bash
# Clone the repository
git clone https://github.com/msrishav-28/nsfw-ai-companion-chatbot.git
cd nsfw-ai-companion-chatbot

# Start all services
docker-compose up -d

# Wait for services to initialize (approximately 2-3 minutes)
# Then access the application at http://localhost:3000
```

Services will be available at:
- Frontend: http://localhost:3000
- API: http://localhost:8000
- Ollama: http://localhost:11434

### Option 2: Local Development

For development without Docker, follow these steps:

#### Backend Setup

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
python src/main.py
```

The API will be available at http://localhost:8000

#### Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The frontend will be available at http://localhost:3000

#### Ollama Setup

Install Ollama from https://ollama.ai and start the service:

```bash
ollama serve
```

### Option 3: Mistral API (Serverless)

For a completely serverless setup without running Ollama:

1. Get a free API key from https://console.mistral.ai
2. Configure the frontend environment:

```bash
cd frontend
cat > .env << EOF
VITE_MISTRAL_API_KEY=your_api_key_here
VITE_USE_MISTRAL=true
VITE_API_URL=http://localhost:8000
EOF
npm install
npm run dev
```

## Configuration

### Environment Variables

Create `.env` files in the backend and frontend directories:

**backend/.env**
```
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=dolphin-mixtral
API_PORT=8000
NODE_ENV=development
```

**frontend/.env**
```
VITE_API_URL=http://localhost:8000
VITE_MISTRAL_API_KEY=
VITE_USE_MISTRAL=false
```

## First Run

1. Open http://localhost:3000 in your browser
2. Complete the age verification (18+ required)
3. Select a personality preset or create a custom one
4. Adjust content intensity level (1-5)
5. Start chatting

## Troubleshooting

### Services Won't Start

If Docker services fail to start:

```bash
# Check logs
docker-compose logs

# Restart services
docker-compose restart

# Full reset
docker-compose down
docker-compose up -d
```

### Frontend Shows Blank Page

Clear browser cache and reload:
- Press Ctrl+Shift+Delete (Windows/Linux) or Cmd+Shift+Delete (Mac)
- Select "All time" and clear cache
- Reload the page

### API Connection Error

Verify the API is running:

```bash
curl http://localhost:8000/api/health
```

If the API is not responding, check the backend logs:

```bash
docker-compose logs backend
```

### Ollama Model Not Found

Download the required model:

```bash
ollama pull dolphin-mixtral
```

## Next Steps

- Read the [Architecture Documentation](docs/ARCHITECTURE.md) to understand the system design
- Check the [API Documentation](docs/API.md) for available endpoints
- Review [Deployment Guide](docs/DEPLOYMENT.md) for production setup
- See [Contributing Guidelines](CONTRIBUTING.md) to contribute to the project

## Support

For issues or questions:
1. Check the documentation in the `docs/` directory
2. Review existing GitHub issues
3. Open a new GitHub issue with detailed information

## Additional Resources

- [Architecture Documentation](docs/ARCHITECTURE.md) - System design and components
- [API Documentation](docs/API.md) - REST API reference
- [Deployment Guide](docs/DEPLOYMENT.md) - Production deployment
- [Contributing Guidelines](CONTRIBUTING.md) - Development guidelines
- [Changelog](CHANGELOG.md) - Version history
