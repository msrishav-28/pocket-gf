import React, { useState, useRef, useEffect } from 'react';
import { Send, Loader, Zap, Heart, Lightbulb, Laugh } from 'lucide-react';
import clsx from 'clsx';

const QUICK_PROMPTS = [
  { icon: Heart, label: 'Flirt', text: 'Say something flirty to me 😊' },
  { icon: Laugh, label: 'Cheer', text: 'Cheer me up! 😄' },
  { icon: Lightbulb, label: 'Secret', text: 'Tell me a secret 🤫' },
  { icon: Zap, label: 'Spicy', text: 'Be playful and flirty 😉' },
];

export function ChatInput({ onSend, isLoading = false, disabled = false }) {
  const [message, setMessage] = useState('');
  const [showQuickPrompts, setShowQuickPrompts] = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px';
    }
  }, [message]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (message.trim() && !isLoading && !disabled) {
      onSend(message);
      setMessage('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleQuickPrompt = (promptText) => {
    setMessage(promptText);
    setShowQuickPrompts(false);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
      }
    }, 0);
  };

  return (
    <div className="space-y-2">
      {/* Quick Prompts */}
      {showQuickPrompts && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-4">
          {QUICK_PROMPTS.map((prompt) => {
            const Icon = prompt.icon;
            return (
              <button
                key={prompt.label}
                onClick={() => handleQuickPrompt(prompt.text)}
                disabled={isLoading || disabled}
                className={clsx(
                  'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium',
                  'transition-colors duration-200',
                  'bg-primary-100 text-primary-700 hover:bg-primary-200',
                  'disabled:opacity-50 disabled:cursor-not-allowed'
                )}
              >
                <Icon size={16} />
                <span>{prompt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2 items-end px-4">
        <textarea
        ref={textareaRef}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type your message... (Shift+Enter for new line)"
        disabled={isLoading || disabled}
        className={clsx(
          'flex-1 px-4 py-2 border border-gray-300 rounded-lg resize-none',
          'focus:outline-none focus:ring-2 focus:ring-primary-500',
          'disabled:bg-gray-100 disabled:cursor-not-allowed',
          'max-h-32'
        )}
        rows="1"
      />
      <button
        type="submit"
        disabled={isLoading || disabled || !message.trim()}
        className={clsx(
          'px-4 py-2 rounded-lg font-medium flex items-center gap-2',
          'transition-colors duration-200',
          {
            'bg-primary-600 text-white hover:bg-primary-700': !isLoading && !disabled,
            'bg-gray-300 text-gray-500 cursor-not-allowed': isLoading || disabled,
          }
        )}
      >
        {isLoading ? (
          <>
            <Loader size={18} className="animate-spin" />
            <span className="hidden sm:inline">Sending...</span>
          </>
        ) : (
          <>
            <Send size={18} />
            <span className="hidden sm:inline">Send</span>
          </>
        )}
      </button>
      <button
        type="button"
        onClick={() => setShowQuickPrompts(!showQuickPrompts)}
        disabled={isLoading || disabled}
        className={clsx(
          'px-3 py-2 rounded-lg font-medium',
          'transition-colors duration-200',
          'bg-gray-200 text-gray-700 hover:bg-gray-300',
          'disabled:opacity-50 disabled:cursor-not-allowed'
        )}
        title="Quick prompts"
      >
        ✨
      </button>
    </form>
    </div>
  );
}

export default ChatInput;
