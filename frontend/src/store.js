import { create } from 'zustand';

// Generate UUID v4
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

export const useStore = create((set, get) => ({
  // User state
  userId: localStorage.getItem('userId') || generateUUID(),
  ageVerified: localStorage.getItem('ageVerified') === 'true',
  
  // Conversation state
  conversations: [],
  currentConversationId: null,
  messages: [],
  isLoading: false,
  error: null,
  
  // UI state
  sidebarOpen: true,
  showSettings: false,
  
  // Preferences
  personality: localStorage.getItem('personality') || 'girlfriend',
  contentIntensity: parseInt(localStorage.getItem('contentIntensity') || '3'),
  
  // Actions
  setUserId: (userId) => {
    localStorage.setItem('userId', userId);
    set({ userId });
  },
  
  setAgeVerified: (verified) => {
    localStorage.setItem('ageVerified', verified);
    set({ ageVerified: verified });
  },
  
  setPersonality: (personality) => {
    localStorage.setItem('personality', personality);
    set({ personality });
  },
  
  setContentIntensity: (intensity) => {
    localStorage.setItem('contentIntensity', intensity);
    set({ contentIntensity: intensity });
  },
  
  setCurrentConversation: (conversationId) => {
    set({ currentConversationId: conversationId });
  },
  
  setMessages: (messages) => {
    set({ messages });
  },
  
  addMessage: (role, content) => {
    const message = {
      id: generateUUID(),
      role,
      content,
      timestamp: new Date(),
    };
    set((state) => ({
      messages: [...state.messages, message],
    }));
    return message;
  },
  
  setLoading: (loading) => {
    set({ isLoading: loading });
  },
  
  setError: (error) => {
    set({ error });
  },
  
  clearError: () => {
    set({ error: null });
  },
  
  toggleSidebar: () => {
    set((state) => ({
      sidebarOpen: !state.sidebarOpen,
    }));
  },
  
  toggleSettings: () => {
    set((state) => ({
      showSettings: !state.showSettings,
    }));
  },
  
  setConversations: (conversations) => {
    set({ conversations });
  },
  
  addConversation: (conversation) => {
    set((state) => ({
      conversations: [conversation, ...state.conversations],
    }));
  },
  
  removeConversation: (conversationId) => {
    set((state) => ({
      conversations: state.conversations.filter((c) => c.id !== conversationId),
    }));
  },
}));

export default useStore;
