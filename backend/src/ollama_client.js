import axios from 'axios';

export class OllamaClient {
  constructor(baseUrl = 'http://localhost:11434') {
    this.baseUrl = baseUrl;
    this.client = axios.create({
      baseURL: baseUrl,
      timeout: 120000, // 2 minute timeout for long responses
    });
  }

  /**
   * Check if Ollama service is available
   */
  async isHealthy() {
    try {
      const response = await this.client.get('/api/tags');
      return response.status === 200;
    } catch (error) {
      console.error('Ollama health check failed:', error.message);
      return false;
    }
  }

  /**
   * Get list of available models
   */
  async listModels() {
    try {
      const response = await this.client.get('/api/tags');
      return response.data.models || [];
    } catch (error) {
      console.error('Failed to list models:', error.message);
      return [];
    }
  }

  /**
   * Send a chat message to Ollama and get response
   * @param {string} model - Model name (e.g., 'dolphin-mixtral')
   * @param {Array} messages - Array of message objects {role, content}
   * @param {boolean} stream - Whether to stream response
   * @returns {Promise<Object>} Response object or stream
   */
  async chat(model, messages, stream = false) {
    try {
      const response = await this.client.post(
        '/api/chat',
        {
          model,
          messages,
          stream,
        },
        {
          responseType: stream ? 'stream' : 'json',
        }
      );

      if (stream) {
        return response.data;
      }

      return response.data;
    } catch (error) {
      console.error('Chat request failed:', error.message);
      throw error;
    }
  }

  /**
   * Stream chat response line by line
   * @param {string} model - Model name
   * @param {Array} messages - Message array
   * @param {Function} onChunk - Callback for each chunk
   */
  async *streamChat(model, messages) {
    try {
      const response = await this.client.post(
        '/api/chat',
        {
          model,
          messages,
          stream: true,
        },
        {
          responseType: 'stream',
        }
      );

      for await (const chunk of response.data) {
        const line = chunk.toString('utf-8').trim();
        if (line) {
          try {
            yield JSON.parse(line);
          } catch (e) {
            console.error('Failed to parse chunk:', e);
          }
        }
      }
    } catch (error) {
      console.error('Stream chat failed:', error.message);
      throw error;
    }
  }

  /**
   * Generate embeddings for text
   * @param {string} model - Model name
   * @param {string} text - Text to embed
   */
  async embed(model, text) {
    try {
      const response = await this.client.post('/api/embed', {
        model,
        input: text,
      });
      return response.data.embedding;
    } catch (error) {
      console.error('Embedding request failed:', error.message);
      throw error;
    }
  }

  /**
   * Pull a model from Ollama registry
   * @param {string} model - Model name to pull
   */
  async pullModel(model) {
    try {
      const response = await this.client.post(
        '/api/pull',
        { name: model },
        { responseType: 'stream' }
      );

      for await (const chunk of response.data) {
        const line = chunk.toString('utf-8').trim();
        if (line) {
          try {
            yield JSON.parse(line);
          } catch (e) {
            console.error('Failed to parse pull chunk:', e);
          }
        }
      }
    } catch (error) {
      console.error('Model pull failed:', error.message);
      throw error;
    }
  }
}

export default OllamaClient;
