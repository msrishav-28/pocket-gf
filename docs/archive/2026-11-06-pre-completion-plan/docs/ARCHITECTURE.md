# System Architecture

This repository describes a single-owner private installation. A fork may be
used by another person, but each installation has its own data and owner; the
project is not a shared hosted service.

## Overview

Pocket GF consists of an Express API, an Ollama model service, and SQLite persistence.

```
┌──────────────────────────────────┐
│       API Service (Express)      │
│  - REST and WebSocket endpoints  │
│  - Conversation and preference   │
│    management                    │
└────────────────┬─────────────────┘
                 │ HTTP
┌────────────────▼─────────────────┐
│        Model Service (Ollama)    │
│  - Model listing and inference   │
│  - Private local deployment │
└──────────────────────────────────┘
```

The API persists conversations, messages, and user preferences in SQLite.

## API Service

The Express service provides health and model checks, conversation management, chat requests, and user preference endpoints. WebSocket connections support streaming chat responses. Route details and request examples are in the [API reference](API.md).

Core modules:

- `backend/src/main.js`: HTTP and WebSocket server and API routes
- `backend/src/ollama_client.js`: Ollama requests, model listing, and streaming
- `backend/src/memory_manager.js`: conversation memory and SQLite persistence
- `backend/src/personality.js`: personality presets and system prompt construction

## Model Service

Ollama serves the configured language model. Its address and model are controlled by `OLLAMA_BASE_URL` and `OLLAMA_MODEL`.

## Data Flow

1. An API consumer submits a message over HTTP or WebSocket.
2. The API adds the user message to conversation memory.
3. The API builds the model request with the selected system prompt.
4. The API sends the request to Ollama.
5. Ollama returns a response, which may be streamed.
6. The API returns the response and persists the conversation.

## Persistence

SQLite stores conversations, messages, and user preferences. The service also maintains an in-memory cache for active conversation state. See `backend/src/memory_manager.js` for the implementation.

## Privacy and Security

- Conversation data is stored by the API on its configured host.
- The API communicates with Ollama using the configured service URL.
- Configure deployment network access, CORS, authentication, and encryption according to the environment.
- Treat the configured owner identity as application data only; it is not
  authentication. A private instance still needs an owner session and
  authorization before it is exposed beyond localhost.

## Deployment

For local development, run the API on `http://localhost:8000` and Ollama on `http://localhost:11434`. Docker Compose is configured to run Ollama, Redis, and the API. See the [deployment guide](DEPLOYMENT.md) for deployment details.

## Deployment boundary

This project is intended for one owner on one private installation. Keep the
API, database, Ollama, and Redis services on the local machine or a private
network owned by that installation. Do not treat this repository as a hosted
multi-user service. Use additional infrastructure only when a fork owner has
an explicit personal need for it.
