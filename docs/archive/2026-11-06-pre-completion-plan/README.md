# Pocket GF Backend

Pocket GF is an AI companion API that connects to Ollama, streams chat responses over WebSockets, and persists conversations in SQLite.

## Features

- REST endpoints for health checks, models, conversations, chat, and preferences
- WebSocket streaming for chat responses
- Ollama integration
- SQLite conversation persistence
- Configurable personality prompts and content intensity

## Getting Started

### Prerequisites

- Node.js 18+
- npm
- Ollama

### Run the API

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

In another terminal, start Ollama and download the configured model:

```bash
ollama serve
ollama pull dolphin-mixtral
```

The API listens on `http://localhost:8000` by default. Check `GET /health` to verify its status.

## Documentation

- [Getting Started](GETTING_STARTED.md)
- [API Reference](docs/API.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Backend Details](backend/README.md)
- [Contributing](CONTRIBUTING.md)

## License

This project is licensed under the MIT License.
