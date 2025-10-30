import React, { useEffect, useState } from 'react';
import { Plus, Menu, X, Trash2, Settings } from 'lucide-react';
import clsx from 'clsx';
import useStore from '../store';
import * as api from '../services/api';

export function Sidebar() {
  const {
    userId,
    conversations,
    currentConversationId,
    sidebarOpen,
    toggleSidebar,
    toggleSettings,
    setCurrentConversation,
    setConversations,
    removeConversation,
  } = useStore();

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadConversations();
  }, [userId]);

  const loadConversations = async () => {
    try {
      setLoading(true);
      const convs = await api.getUserConversations(userId);
      setConversations(convs);
    } catch (error) {
      console.error('Failed to load conversations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleNewConversation = async () => {
    try {
      const conv = await api.createConversation(userId);
      setCurrentConversation(conv.conversationId);
      loadConversations();
    } catch (error) {
      console.error('Failed to create conversation:', error);
    }
  };

  const handleDeleteConversation = async (e, conversationId) => {
    e.stopPropagation();
    if (window.confirm('Delete this conversation?')) {
      try {
        await api.deleteConversation(conversationId);
        removeConversation(conversationId);
        if (currentConversationId === conversationId) {
          setCurrentConversation(null);
        }
      } catch (error) {
        console.error('Failed to delete conversation:', error);
      }
    }
  };

  return (
    <>
      {/* Mobile toggle */}
      <button
        onClick={toggleSidebar}
        className="fixed top-4 left-4 z-50 md:hidden p-2 hover:bg-gray-200 rounded-lg"
      >
        {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {/* Sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-30 md:hidden"
          onClick={toggleSidebar}
        />
      )}

      {/* Sidebar */}
      <aside
        className={clsx(
          'fixed md:relative top-0 left-0 h-screen w-64 bg-gray-900 text-white',
          'flex flex-col transition-transform duration-300 z-40',
          {
            'translate-x-0': sidebarOpen,
            '-translate-x-full md:translate-x-0': !sidebarOpen,
          }
        )}
      >
        {/* Header */}
        <div className="p-4 border-b border-gray-700">
          <h1 className="text-xl font-bold">AI Companion</h1>
          <p className="text-xs text-gray-400 mt-1">Private & Uncensored</p>
        </div>

        {/* New conversation button */}
        <button
          onClick={handleNewConversation}
          className={clsx(
            'm-4 px-4 py-2 bg-primary-600 hover:bg-primary-700 rounded-lg',
            'font-medium flex items-center gap-2 transition-colors'
          )}
        >
          <Plus size={18} />
          New Chat
        </button>

        {/* Conversations list */}
        <div className="flex-1 overflow-y-auto px-2">
          {loading ? (
            <div className="text-center text-gray-400 py-4">Loading...</div>
          ) : conversations.length === 0 ? (
            <div className="text-center text-gray-400 py-4 text-sm">
              No conversations yet. Start a new chat!
            </div>
          ) : (
            <div className="space-y-2">
              {conversations.map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => {
                    setCurrentConversation(conv.id);
                    if (window.innerWidth < 768) {
                      toggleSidebar();
                    }
                  }}
                  className={clsx(
                    'w-full text-left px-3 py-2 rounded-lg transition-colors',
                    'group flex items-center justify-between',
                    {
                      'bg-primary-600': currentConversationId === conv.id,
                      'hover:bg-gray-800': currentConversationId !== conv.id,
                    }
                  )}
                >
                  <span className="text-sm truncate flex-1">
                    {conv.title || 'Untitled Chat'}
                  </span>
                  <button
                    onClick={(e) => handleDeleteConversation(e, conv.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-600 rounded"
                  >
                    <Trash2 size={14} />
                  </button>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Settings button */}
        <div className="p-4 border-t border-gray-700">
          <button
            onClick={toggleSettings}
            className={clsx(
              'w-full px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg',
              'font-medium flex items-center gap-2 transition-colors'
            )}
          >
            <Settings size={18} />
            Settings
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
