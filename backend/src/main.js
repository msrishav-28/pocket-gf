import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';
import expressWs from 'express-ws';
import path from 'path';
import { fileURLToPath } from 'url';

import { OllamaClient } from './ollama_client.js';
import { ConversationMemory, ConversationDatabase } from './memory_manager.js';
import { buildSystemPrompt, loadPersonality } from './personality.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const PORT = process.env.API_PORT || 8000;
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'dolphin-mixtral';
const NODE_ENV = process.env.NODE_ENV || 'development';

// Initialize Express app
const app = express();
expressWs(app);

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Initialize services
const ollama = new OllamaClient(OLLAMA_BASE_URL);
const db = new ConversationDatabase('./data/conversations.db');

// In-memory conversation cache
const conversations = new Map();

// Logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ============================================================================
// HEALTH CHECK ENDPOINTS
// ============================================================================

app.get('/health', async (req, res) => {
  try {
    const ollamaHealthy = await ollama.isHealthy();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      ollama: ollamaHealthy ? 'connected' : 'disconnected',
      environment: NODE_ENV,
    });
  } catch (error) {
    res.status(503).json({
      status: 'error',
      message: error.message,
    });
  }
});

app.get('/api/health', async (req, res) => {
  try {
    const ollamaHealthy = await ollama.isHealthy();
    if (!ollamaHealthy) {
      return res.status(503).json({
        status: 'error',
        message: 'Ollama service unavailable',
      });
    }
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'error',
      message: error.message,
    });
  }
});

// ============================================================================
// OLLAMA ENDPOINTS
// ============================================================================

app.get('/api/models', async (req, res) => {
  try {
    const models = await ollama.listModels();
    res.json({
      models,
      default: OLLAMA_MODEL,
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch models',
      message: error.message,
    });
  }
});

// ============================================================================
// CONVERSATION ENDPOINTS
// ============================================================================

/**
 * Create a new conversation
 */
app.post('/api/conversations', (req, res) => {
  try {
    const { userId, personality = 'girlfriend', title } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const conversationId = uuidv4();
    const systemPrompt = buildSystemPrompt(loadPersonality(personality));

    const memory = new ConversationMemory(userId, 4096, systemPrompt);
    conversations.set(conversationId, memory);

    // Save to database
    db.saveConversation(conversationId, userId, [], systemPrompt, title);

    res.status(201).json({
      conversationId,
      userId,
      personality,
      createdAt: memory.createdAt,
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to create conversation',
      message: error.message,
    });
  }
});

/**
 * Get conversation history
 */
app.get('/api/conversations/:conversationId', (req, res) => {
  try {
    const { conversationId } = req.params;

    let memory = conversations.get(conversationId);
    if (!memory) {
      const loaded = db.loadConversation(conversationId);
      if (!loaded) {
        return res.status(404).json({ error: 'Conversation not found' });
      }
      memory = new ConversationMemory(loaded.user_id, 4096, loaded.personality);
      memory.messages = loaded.messages;
      conversations.set(conversationId, memory);
    }

    res.json({
      conversationId,
      messages: memory.messages,
      summary: memory.getSummary(),
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch conversation',
      message: error.message,
    });
  }
});

/**
 * Get all conversations for a user
 */
app.get('/api/users/:userId/conversations', (req, res) => {
  try {
    const { userId } = req.params;
    const conversations = db.getUserConversations(userId);
    res.json({ conversations });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch conversations',
      message: error.message,
    });
  }
});

/**
 * Delete a conversation
 */
app.delete('/api/conversations/:conversationId', (req, res) => {
  try {
    const { conversationId } = req.params;
    conversations.delete(conversationId);
    db.deleteConversation(conversationId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to delete conversation',
      message: error.message,
    });
  }
});

/**
 * Archive a conversation
 */
app.post('/api/conversations/:conversationId/archive', (req, res) => {
  try {
    const { conversationId } = req.params;
    db.archiveConversation(conversationId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to archive conversation',
      message: error.message,
    });
  }
});

// ============================================================================
// CHAT ENDPOINTS
// ============================================================================

/**
 * Send a chat message (non-streaming)
 */
app.post('/api/chat', async (req, res) => {
  try {
    const { conversationId, userId, message, personality = 'girlfriend' } = req.body;

    if (!conversationId || !userId || !message) {
      return res.status(400).json({
        error: 'conversationId, userId, and message are required',
      });
    }

    // Get or create conversation memory
    let memory = conversations.get(conversationId);
    if (!memory) {
      const loaded = db.loadConversation(conversationId);
      if (!loaded) {
        memory = new ConversationMemory(
          userId,
          4096,
          buildSystemPrompt(loadPersonality(personality))
        );
      } else {
        memory = new ConversationMemory(loaded.user_id, 4096, loaded.personality);
        memory.messages = loaded.messages;
      }
      conversations.set(conversationId, memory);
    }

    // Add user message
    memory.addMessage('user', message);

    // Get formatted messages for API
    const messages = memory.getFormattedMessages();

    // Get response from Ollama
    const response = await ollama.chat(OLLAMA_MODEL, messages, false);
    const assistantReply = response.message.content;

    // Add assistant message to memory
    memory.addMessage('assistant', assistantReply);

    // Save to database
    db.saveConversation(conversationId, userId, memory.messages, memory.personality);

    res.json({
      conversationId,
      message: assistantReply,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({
      error: 'Failed to process chat message',
      message: error.message,
    });
  }
});

// ============================================================================
// WEBSOCKET ENDPOINTS
// ============================================================================

/**
 * WebSocket endpoint for streaming chat
 */
app.ws('/ws/chat', async (ws, req) => {
  console.log('WebSocket client connected');

  ws.on('message', async (msg) => {
    try {
      const data = JSON.parse(msg);
      const { conversationId, userId, message, personality = 'girlfriend' } = data;

      if (!conversationId || !userId || !message) {
        ws.send(
          JSON.stringify({
            type: 'error',
            error: 'conversationId, userId, and message are required',
          })
        );
        return;
      }

      // Get or create conversation memory
      let memory = conversations.get(conversationId);
      if (!memory) {
        const loaded = db.loadConversation(conversationId);
        if (!loaded) {
          memory = new ConversationMemory(
            userId,
            4096,
            buildSystemPrompt(loadPersonality(personality))
          );
        } else {
          memory = new ConversationMemory(loaded.user_id, 4096, loaded.personality);
          memory.messages = loaded.messages;
        }
        conversations.set(conversationId, memory);
      }

      // Add user message
      memory.addMessage('user', message);

      // Send user message confirmation
      ws.send(
        JSON.stringify({
          type: 'user_message',
          message,
          timestamp: new Date().toISOString(),
        })
      );

      // Get formatted messages
      const messages = memory.getFormattedMessages();

      // Stream response from Ollama
      let fullResponse = '';
      for await (const chunk of ollama.streamChat(OLLAMA_MODEL, messages)) {
        if (chunk.message && chunk.message.content) {
          fullResponse += chunk.message.content;
          ws.send(
            JSON.stringify({
              type: 'chunk',
              content: chunk.message.content,
              done: chunk.done || false,
            })
          );
        }
      }

      // Add assistant message to memory
      memory.addMessage('assistant', fullResponse);

      // Save to database
      db.saveConversation(conversationId, userId, memory.messages, memory.personality);

      // Send completion signal
      ws.send(
        JSON.stringify({
          type: 'done',
          message: fullResponse,
          timestamp: new Date().toISOString(),
        })
      );
    } catch (error) {
      console.error('WebSocket error:', error);
      ws.send(
        JSON.stringify({
          type: 'error',
          error: error.message,
        })
      );
    }
  });

  ws.on('close', () => {
    console.log('WebSocket client disconnected');
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

// ============================================================================
// USER PREFERENCES ENDPOINTS
// ============================================================================

/**
 * Get user preferences
 */
app.get('/api/users/:userId/preferences', (req, res) => {
  try {
    const { userId } = req.params;
    const preferences = db.getUserPreferences(userId);
    res.json(preferences);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch preferences',
      message: error.message,
    });
  }
});

/**
 * Update user preferences
 */
app.post('/api/users/:userId/preferences', (req, res) => {
  try {
    const { userId } = req.params;
    const preferences = req.body;

    db.saveUserPreferences(userId, preferences);

    res.json({
      success: true,
      preferences: db.getUserPreferences(userId),
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to update preferences',
      message: error.message,
    });
  }
});

// ============================================================================
// ERROR HANDLING
// ============================================================================

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: NODE_ENV === 'development' ? err.message : 'An error occurred',
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    path: req.path,
  });
});

// ============================================================================
// SERVER STARTUP
// ============================================================================

const server = app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║   NSFW AI Companion Chatbot - Backend Server              ║
╠════════════════════════════════════════════════════════════╣
║   Server running on: http://localhost:${PORT}
║   Environment: ${NODE_ENV}
║   Ollama URL: ${OLLAMA_BASE_URL}
║   Model: ${OLLAMA_MODEL}
╚════════════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    db.close();
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  server.close(() => {
    db.close();
    process.exit(0);
  });
});

export default app;
