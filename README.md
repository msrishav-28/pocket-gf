# NSFW AI Companion Chatbot

A modular, privacy-first AI chatbot with uncensored conversational capabilities. Built with a three-tier architecture: Ollama LLM backend, Express.js API layer, and React PWA frontend.

## Features

- 🔒 **Privacy-First**: All conversations stored locally or on your controlled server
- 🚀 **Modular Architecture**: Easily swap components (Ollama → cloud API, etc.)
- 💬 **Context-Aware Memory**: Maintains conversation history with personality consistency
- 🌐 **Progressive Web App**: Works offline, installable on desktop/mobile
- 🎭 **Personality Customization**: Define custom AI personas or use presets
- ⚡ **Streaming Responses**: Real-time message chunks via WebSocket
- 🔐 **Age Verification**: Built-in content gates for NSFW material
- 📱 **Multi-Device Sync**: Cloud sync for conversation continuity (optional)

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Node.js 18+ (for local development)
- Python 3.10+ (for local development)

### Setup

```bash
# Clone the repository
git clone https://github.com/yourusername/nsfw-ai-companion-chatbot.git
cd nsfw-ai-companion-chatbot

# Start all services
docker-compose up -d

# Frontend available at: http://localhost:3000
# API available at: http://localhost:8000
# Ollama available at: http://localhost:11434
```

### Local Development (without Docker)

```bash
# Terminal 1: Start Ollama
ollama serve

# Terminal 2: Start backend
cd backend
pip install -r requirements.txt
python src/main.py

# Terminal 3: Start frontend
cd frontend
npm install
npm run dev
```

## Project Structure

```
nsfw-ai-companion-chatbot/
├── README.md
├── LICENSE
├── .gitignore
├── docker-compose.yml
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   └── DEPLOYMENT.md
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── src/
│   │   ├── main.py
│   │   ├── ollama_client.py
│   │   ├── memory_manager.py
│   │   ├── personality.py
│   │   └── routes/
│   └── tests/
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── services/
│   │   ├── store/
│   │   └── App.jsx
│   └── vite.config.js
├── ollama/
│   ├── Modelfile
│   └── system_prompts/
└── scripts/
    ├── setup.sh
    └── download_models.sh
```

## Documentation

- **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** - System design and component overview
- **[API.md](docs/API.md)** - REST API endpoint documentation
- **[DEPLOYMENT.md](docs/DEPLOYMENT.md)** - Production deployment guide

## Technology Stack

- **LLM Backend**: Ollama + Dolphin-Mixtral or MythoMax
- **API Layer**: Express.js (Node.js)
- **Frontend**: React + Vite + TailwindCSS
- **State Management**: Zustand
- **Database**: SQLite (local) + Redis (sessions)
- **Containerization**: Docker Compose

## Configuration

### Environment Variables

Create `.env` files in backend and frontend directories:

**backend/.env**
```
OLLAMA_BASE_URL=http://localhost:11434
API_PORT=8000
NODE_ENV=development
```

**frontend/.env**
```
VITE_API_URL=http://localhost:8000
```

## Security & Privacy

- ✅ Local-first data storage
- ✅ Age verification gates
- ✅ Content intensity levels
- ✅ Encrypted conversation storage
- ✅ No third-party API calls

## Deployment

### Hybrid Approach (Recommended)

- **Frontend**: Vercel/Netlify (free tier)
- **API**: Cheap VPS ($5-10/month)
- **Ollama**: Vast.ai GPU instance ($0.10-0.30/hour)

See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for detailed instructions.

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see [LICENSE](LICENSE) file for details.

## Disclaimer

This project is intended for adult users (18+) only. Users are responsible for complying with local laws and regulations regarding AI-generated content. The creators assume no liability for misuse.

## Support

For issues, questions, or suggestions, please open an issue on GitHub.

---

**Built with ❤️ for privacy-conscious developers**
