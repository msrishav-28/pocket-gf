# Getting Started

This guide covers running the API service with Ollama.

## Prerequisites

- Node.js 18+
- npm
- Ollama installed locally

## Set Up Ollama

Start the Ollama service and download the configured model:

```bash
ollama serve
ollama pull dolphin-mixtral
```

## Set Up and Run the API

From the repository root:

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

The API listens on `http://localhost:8000` by default. Check `GET /health` to verify the API and Ollama connection.

## Configuration

The API reads its configuration from `backend/.env`. Common settings include:

```env
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=dolphin-mixtral
API_PORT=8000
NODE_ENV=development
```

## Troubleshooting

### API health check fails

Check that the API is running, then inspect the terminal where it was started:

```bash
curl http://localhost:8000/health
```

### Ollama is unavailable

Confirm that Ollama is running and that the configured model is installed:

```bash
ollama serve
ollama list
```

## Next Steps

- Read the [API Reference](docs/API.md) for available endpoints.
- Review [Architecture](docs/ARCHITECTURE.md) for the service overview.
- See the [Deployment Guide](docs/DEPLOYMENT.md) for deployment guidance.
- See [Contributing](CONTRIBUTING.md) for development guidelines.
