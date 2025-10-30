import React from 'react';
import { formatDistanceToNow } from 'date-fns';
import clsx from 'clsx';

export function ChatMessage({ message }) {
  const isUser = message.role === 'user';

  return (
    <div
      className={clsx('flex mb-4 animate-fade-in', {
        'justify-end': isUser,
        'justify-start': !isUser,
      })}
    >
      <div
        className={clsx('max-w-xs lg:max-w-md xl:max-w-lg px-4 py-2 rounded-lg', {
          'bg-primary-600 text-white rounded-br-none': isUser,
          'bg-gray-200 text-gray-900 rounded-bl-none': !isUser,
        })}
      >
        <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
        <p
          className={clsx('text-xs mt-1 opacity-70', {
            'text-right': isUser,
          })}
        >
          {formatDistanceToNow(new Date(message.timestamp), { addSuffix: true })}
        </p>
      </div>
    </div>
  );
}

export default ChatMessage;
