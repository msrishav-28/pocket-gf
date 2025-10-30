import React, { useState, useRef, useEffect } from 'react';
import { Send, Loader } from 'lucide-react';
import clsx from 'clsx';

export function ChatInput({ onSend, isLoading = false, disabled = false }) {
  const [message, setMessage] = useState('');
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

  return (
    <form onSubmit={handleSubmit} className="flex gap-2 items-end">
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
    </form>
  );
}

export default ChatInput;
