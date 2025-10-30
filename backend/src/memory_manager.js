import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * In-memory conversation manager for active sessions
 */
export class ConversationMemory {
  constructor(userId, maxContextLength = 4096, personality = '') {
    this.userId = userId;
    this.messages = [];
    this.maxContextLength = maxContextLength;
    this.personality = personality;
    this.createdAt = new Date();
    this.lastUpdated = new Date();
  }

  /**
   * Add a message to the conversation
   */
  addMessage(role, content) {
    this.messages.push({
      role,
      content,
      timestamp: new Date(),
    });
    this.lastUpdated = new Date();
    this._trimContext();
  }

  /**
   * Get all messages formatted for API
   */
  getFormattedMessages() {
    const systemPrompt = {
      role: 'system',
      content: this.personality,
    };
    return [systemPrompt, ...this.messages];
  }

  /**
   * Get recent messages only (for context window)
   */
  getRecentMessages(count = 20) {
    return this.messages.slice(-count);
  }

  /**
   * Trim context to stay within token limit
   * Simple heuristic: keep last 20 messages
   */
  _trimContext() {
    if (this.messages.length > 20) {
      this.messages = this.messages.slice(-20);
    }
  }

  /**
   * Clear conversation history
   */
  clear() {
    this.messages = [];
    this.lastUpdated = new Date();
  }

  /**
   * Get conversation summary
   */
  getSummary() {
    return {
      userId: this.userId,
      messageCount: this.messages.length,
      createdAt: this.createdAt,
      lastUpdated: this.lastUpdated,
      personality: this.personality,
    };
  }
}

/**
 * Persistent conversation storage using SQLite
 */
export class ConversationDatabase {
  constructor(dbPath = './data/conversations.db') {
    this.dbPath = dbPath;
    this.db = new Database(dbPath);
    this._initializeSchema();
  }

  /**
   * Initialize database schema
   */
  _initializeSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT,
        personality TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        is_archived INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id)
      );

      CREATE TABLE IF NOT EXISTS user_preferences (
        user_id TEXT PRIMARY KEY,
        personality_type TEXT DEFAULT 'girlfriend',
        custom_personality TEXT,
        content_intensity INTEGER DEFAULT 3,
        age_verified INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);
      CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
    `);
  }

  /**
   * Save a conversation
   */
  saveConversation(conversationId, userId, messages, personality, title = null) {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO conversations (id, user_id, title, personality, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);

    stmt.run(conversationId, userId, title, personality);

    // Save messages
    const msgStmt = this.db.prepare(`
      INSERT OR REPLACE INTO messages (id, conversation_id, role, content, timestamp)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const msg of messages) {
      const msgId = `${conversationId}-${Date.now()}-${Math.random()}`;
      msgStmt.run(
        msgId,
        conversationId,
        msg.role,
        msg.content,
        msg.timestamp || new Date().toISOString()
      );
    }
  }

  /**
   * Load a conversation
   */
  loadConversation(conversationId) {
    const convStmt = this.db.prepare(`
      SELECT * FROM conversations WHERE id = ?
    `);
    const conversation = convStmt.get(conversationId);

    if (!conversation) {
      return null;
    }

    const msgStmt = this.db.prepare(`
      SELECT role, content, timestamp FROM messages 
      WHERE conversation_id = ? 
      ORDER BY timestamp ASC
    `);
    const messages = msgStmt.all(conversationId);

    return {
      ...conversation,
      messages,
    };
  }

  /**
   * Get all conversations for a user
   */
  getUserConversations(userId, limit = 50) {
    const stmt = this.db.prepare(`
      SELECT id, title, personality, created_at, updated_at, is_archived
      FROM conversations
      WHERE user_id = ? AND is_archived = 0
      ORDER BY updated_at DESC
      LIMIT ?
    `);

    return stmt.all(userId, limit);
  }

  /**
   * Delete a conversation
   */
  deleteConversation(conversationId) {
    this.db.prepare('DELETE FROM messages WHERE conversation_id = ?').run(conversationId);
    this.db.prepare('DELETE FROM conversations WHERE id = ?').run(conversationId);
  }

  /**
   * Archive a conversation
   */
  archiveConversation(conversationId) {
    this.db.prepare(`
      UPDATE conversations SET is_archived = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(conversationId);
  }

  /**
   * Save user preferences
   */
  saveUserPreferences(userId, preferences) {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO user_preferences 
      (user_id, personality_type, custom_personality, content_intensity, age_verified, updated_at)
      VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);

    stmt.run(
      userId,
      preferences.personality_type || 'girlfriend',
      preferences.custom_personality || null,
      preferences.content_intensity || 3,
      preferences.age_verified ? 1 : 0
    );
  }

  /**
   * Get user preferences
   */
  getUserPreferences(userId) {
    const stmt = this.db.prepare(`
      SELECT * FROM user_preferences WHERE user_id = ?
    `);

    return stmt.get(userId) || {
      user_id: userId,
      personality_type: 'girlfriend',
      custom_personality: null,
      content_intensity: 3,
      age_verified: 0,
    };
  }

  /**
   * Close database connection
   */
  close() {
    this.db.close();
  }
}

export default ConversationMemory;
