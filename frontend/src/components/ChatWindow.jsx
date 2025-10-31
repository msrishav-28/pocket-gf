import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader, Pause, Play, Copy, Download, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import useStore from '../store';
import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import * as api from '../services/api';

function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

export function ChatWindow() {
  const {
    userId,
    currentConversationId,
    messages,
    isLoading,
    error,
    personality,
    contentIntensity,
    ageVerified,
    setMessages,
    addMessage,
    setLoading,
    setError,
    clearError,
  } = useStore();

  const [streamingMessage, setStreamingMessage] = useState('');
  const [isPaused, setIsPaused] = useState(false);
  const [showActions, setShowActions] = useState(null);
  const messagesEndRef = useRef(null);
  const streamingRef = useRef(null);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Load conversation messages when conversation changes
  useEffect(() => {
    if (currentConversationId) {
      loadMessages();
    }
  }, [currentConversationId]);

  // Scroll to bottom when messages change
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadMessages = async () => {
    try {
      setLoadingMessages(true);
      const data = await api.getConversation(currentConversationId);
      setMessages(data.messages || []);
    } catch (err) {
      console.error('Failed to load messages:', err);
      setError('Failed to load conversation');
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleSendMessage = async (message) => {
    if (!ageVerified) {
      setError('Please verify your age in settings to continue');
      return;
    }

    try {
      setLoading(true);
      clearError();

      // Add user message to UI
      addMessage('user', message);

      // Send message and stream response
      let fullResponse = '';

      await api.sendMessageStream(
        currentConversationId,
        userId,
        message,
        personality,
        (chunk) => {
          fullResponse += chunk;
          // Update the last message (assistant's response) as it streams
          setMessages([
            ...messages,
            { id: generateUUID(), role: 'user', content: message, timestamp: new Date() },
            {
              id: generateUUID(),
              role: 'assistant',
              content: fullResponse,
              timestamp: new Date(),
            },
          ]);
        },
        (finalMessage) => {
          // Message complete
          addMessage('assistant', finalMessage);
        },
        (err) => {
          setError(`Failed to get response: ${err}`);
        }
      );
    } catch (err) {
      console.error('Failed to send message:', err);
      setError('Failed to send message. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!currentConversationId) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-primary-50 to-primary-100">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Welcome</h2>
          <p className="text-gray-600 mb-4">Start a new conversation to begin chatting</p>
          <p className="text-sm text-gray-500">
            Select a conversation from the sidebar or create a new one
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-white">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loadingMessages ? (
          <div className="flex items-center justify-center h-full">
            <Loader className="animate-spin text-primary-600" size={32} />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500">
            <p>Start the conversation!</p>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <ChatMessage key={msg.id} message={msg} />
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Error message */}
      {error && (
        <div className="mx-4 mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded flex items-center gap-2">
          <AlertCircle size={18} />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {/* Input area */}
      <div className="p-4 border-t bg-gray-50">
        <ChatInput onSend={handleSendMessage} isLoading={isLoading} disabled={!ageVerified} />
        {!ageVerified && (
          <p className="text-xs text-red-600 mt-2">
            Please verify your age in settings to send messages
          </p>
        )}
      </div>
    </div>
  );
}

export default ChatWindow;
