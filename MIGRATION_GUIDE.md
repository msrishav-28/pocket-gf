# Migration Guide: Tailwind → Chakra UI

Upgrade your frontend to use the optimal tech stack with Chakra UI, TypeScript, and TanStack Query.

## Overview

This guide helps you migrate from:
- ❌ Tailwind CSS → ✅ Chakra UI
- ❌ JavaScript → ✅ TypeScript
- ❌ Axios only → ✅ Axios + TanStack Query
- ❌ localStorage only → ✅ localStorage + IndexedDB (Dexie)

## Step 1: Update Dependencies

### Install New Packages

```bash
cd frontend
npm install @chakra-ui/react @emotion/react @emotion/styled framer-motion
npm install @tanstack/react-query
npm install react-markdown react-textarea-autosize
npm install dexie
npm install typescript @types/react @types/react-dom
npm install @vite-pwa/plugin
npm install prettier eslint-plugin-react-hooks
```

### Remove Old Packages

```bash
npm uninstall tailwindcss postcss autoprefixer
```

## Step 2: Update Configuration Files

### Create tsconfig.json

See `frontend/tsconfig.json` in the repository.

### Update vite.config.js → vite.config.ts

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'NSFW AI Companion',
        short_name: 'AI Girlfriend',
        description: 'Your personal AI companion',
        theme_color: '#9333ea',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': '/src',
      '@components': '/src/components',
      '@services': '/src/services',
      '@hooks': '/src/hooks',
      '@types': '/src/types'
    }
  }
})
```

### Create .prettierrc

```json
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": true,
  "printWidth": 100,
  "tabWidth": 2
}
```

## Step 3: Create New Directory Structure

```bash
# Create new directories
mkdir -p src/hooks
mkdir -p src/types
mkdir -p src/store
mkdir -p src/theme

# Move existing files
mv src/services/api.js src/services/api.ts
mv src/store.js src/store/chatStore.ts
```

## Step 4: Create Chakra UI Theme

**src/theme/theme.ts**

```typescript
import { extendTheme } from '@chakra-ui/react'

const theme = extendTheme({
  colors: {
    primary: {
      50: '#faf5ff',
      100: '#f3e8ff',
      200: '#e9d5ff',
      300: '#d8b4fe',
      400: '#c084fc',
      500: '#a855f7',
      600: '#9333ea',
      700: '#7e22ce',
      800: '#6b21a8',
      900: '#581c87',
    },
  },
  config: {
    initialColorMode: 'light',
    useSystemColorMode: true,
  },
})

export default theme
```

## Step 5: Update Main Entry Point

**src/main.tsx**

```typescript
import React from 'react'
import ReactDOM from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import App from './App'
import theme from './theme/theme'

const queryClient = new QueryClient()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ChakraProvider theme={theme}>
        <App />
      </ChakraProvider>
    </QueryClientProvider>
  </React.StrictMode>,
)
```

## Step 6: Create TypeScript Types

**src/types/chat.ts**

```typescript
export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

export interface Conversation {
  id: string
  userId: string
  title: string
  personality: string
  messages: Message[]
  createdAt: Date
  updatedAt: Date
}

export type Personality = 'girlfriend' | 'companion' | 'mentor' | 'playful' | 'romantic'

export interface UserPreferences {
  userId: string
  personality: Personality
  contentIntensity: number
  nsfw: boolean
  darkMode: boolean
}
```

**src/types/api.ts**

```typescript
export interface ApiResponse<T> {
  data: T
  status: number
  message?: string
}

export interface ChatRequest {
  conversationId: string
  userId: string
  message: string
  personality: string
}

export interface ChatResponse {
  message: string
  timestamp: string
}
```

## Step 7: Create Custom Hooks

**src/hooks/useChat.ts**

```typescript
import { useQuery, useMutation } from '@tanstack/react-query'
import * as api from '@services/api'
import { Message, Conversation } from '@types/chat'

export function useChat(conversationId: string) {
  return useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: () => api.getConversation(conversationId),
  })
}

export function useSendMessage() {
  return useMutation({
    mutationFn: (data: any) => api.sendMessage(data),
  })
}

export function useConversations(userId: string) {
  return useQuery({
    queryKey: ['conversations', userId],
    queryFn: () => api.getUserConversations(userId),
  })
}
```

**src/hooks/useSettings.ts**

```typescript
import { useQuery, useMutation } from '@tanstack/react-query'
import * as api from '@services/api'

export function useUserPreferences(userId: string) {
  return useQuery({
    queryKey: ['preferences', userId],
    queryFn: () => api.getUserPreferences(userId),
  })
}

export function useUpdatePreferences() {
  return useMutation({
    mutationFn: (data: any) => api.updateUserPreferences(data.userId, data.preferences),
  })
}
```

## Step 8: Migrate Components to Chakra UI

**Example: ChatMessage.tsx**

```typescript
import { Box, Text, HStack, Avatar } from '@chakra-ui/react'
import { Message } from '@types/chat'

interface ChatMessageProps {
  message: Message
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user'

  return (
    <HStack
      justify={isUser ? 'flex-end' : 'flex-start'}
      mb={4}
      align="flex-end"
    >
      {!isUser && <Avatar size="sm" name="Emma" />}
      
      <Box
        maxW="70%"
        bg={isUser ? 'primary.600' : 'gray.100'}
        color={isUser ? 'white' : 'gray.900'}
        px={4}
        py={2}
        borderRadius="lg"
      >
        <Text fontSize="sm">{message.content}</Text>
        <Text fontSize="xs" opacity={0.7} mt={1}>
          {new Date(message.timestamp).toLocaleTimeString()}
        </Text>
      </Box>

      {isUser && <Avatar size="sm" name="You" />}
    </HStack>
  )
}
```

## Step 9: Update API Client

**src/services/api.ts**

```typescript
import axios from 'axios'
import { ChatRequest, ChatResponse } from '@types/api'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const MISTRAL_API_KEY = import.meta.env.VITE_MISTRAL_API_KEY
const USE_MISTRAL = import.meta.env.VITE_USE_MISTRAL === 'true'

const client = axios.create({
  baseURL: API_BASE,
  timeout: 120000,
})

export async function sendMessage(
  conversationId: string,
  userId: string,
  message: string,
  personality: string
): Promise<ChatResponse> {
  if (USE_MISTRAL && MISTRAL_API_KEY) {
    return sendMistralMessage(message, personality)
  }

  const response = await client.post<ChatResponse>('/api/chat', {
    conversationId,
    userId,
    message,
    personality,
  })
  return response.data
}

async function sendMistralMessage(
  message: string,
  personality: string
): Promise<ChatResponse> {
  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${MISTRAL_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'mistral-large-latest',
      messages: [
        {
          role: 'system',
          content: buildSystemPrompt(personality),
        },
        {
          role: 'user',
          content: message,
        },
      ],
    }),
  })

  if (!response.ok) {
    throw new Error('Mistral API error')
  }

  const data = await response.json()
  return {
    message: data.choices[0].message.content,
    timestamp: new Date().toISOString(),
  }
}

function buildSystemPrompt(personality: string): string {
  const prompts: Record<string, string> = {
    girlfriend: 'You are a caring, affectionate AI girlfriend...',
    companion: 'You are a friendly, engaging AI companion...',
    mentor: 'You are a wise, supportive AI mentor...',
    playful: 'You are a playful, flirty AI companion...',
    romantic: 'You are a romantic, passionate AI companion...',
  }
  return prompts[personality] || prompts.girlfriend
}

export async function getConversation(conversationId: string) {
  const response = await client.get(`/api/conversations/${conversationId}`)
  return response.data
}

export async function getUserConversations(userId: string) {
  const response = await client.get(`/api/users/${userId}/conversations`)
  return response.data
}

export async function getUserPreferences(userId: string) {
  const response = await client.get(`/api/users/${userId}/preferences`)
  return response.data
}

export async function updateUserPreferences(userId: string, preferences: any) {
  const response = await client.post(`/api/users/${userId}/preferences`, preferences)
  return response.data
}
```

## Step 10: Create Zustand Store (TypeScript)

**src/store/chatStore.ts**

```typescript
import { create } from 'zustand'
import { Message, Conversation, Personality } from '@types/chat'

interface ChatStore {
  userId: string
  conversations: Conversation[]
  currentConversationId: string | null
  messages: Message[]
  personality: Personality
  contentIntensity: number
  nsfw: boolean
  darkMode: boolean
  isLoading: boolean
  error: string | null

  // Actions
  setUserId: (userId: string) => void
  setConversations: (conversations: Conversation[]) => void
  setCurrentConversation: (id: string | null) => void
  setMessages: (messages: Message[]) => void
  addMessage: (role: 'user' | 'assistant', content: string) => void
  setPersonality: (personality: Personality) => void
  setContentIntensity: (intensity: number) => void
  setNsfw: (nsfw: boolean) => void
  setDarkMode: (darkMode: boolean) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
}

export const useChatStore = create<ChatStore>((set) => ({
  userId: localStorage.getItem('userId') || generateUUID(),
  conversations: [],
  currentConversationId: null,
  messages: [],
  personality: 'girlfriend',
  contentIntensity: 3,
  nsfw: false,
  darkMode: localStorage.getItem('darkMode') === 'true',
  isLoading: false,
  error: null,

  setUserId: (userId) => {
    localStorage.setItem('userId', userId)
    set({ userId })
  },
  setConversations: (conversations) => set({ conversations }),
  setCurrentConversation: (id) => set({ currentConversationId: id }),
  setMessages: (messages) => set({ messages }),
  addMessage: (role, content) =>
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: generateUUID(),
          role,
          content,
          timestamp: new Date(),
        },
      ],
    })),
  setPersonality: (personality) => {
    localStorage.setItem('personality', personality)
    set({ personality })
  },
  setContentIntensity: (contentIntensity) => {
    localStorage.setItem('contentIntensity', contentIntensity.toString())
    set({ contentIntensity })
  },
  setNsfw: (nsfw) => set({ nsfw }),
  setDarkMode: (darkMode) => {
    localStorage.setItem('darkMode', darkMode.toString())
    set({ darkMode })
  },
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
}))

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}
```

## Step 11: Update package.json Scripts

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "lint": "eslint src --ext .ts,.tsx",
    "format": "prettier --write src",
    "type-check": "tsc --noEmit"
  }
}
```

## Step 12: Remove Old Files

```bash
# Remove old Tailwind files
rm src/App.css
rm frontend/tailwind.config.js
rm frontend/postcss.config.js

# Rename JavaScript files to TypeScript
mv src/App.jsx src/App.tsx
mv src/main.jsx src/main.tsx
```

## Step 13: Update index.html

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#9333ea" />
    <meta name="description" content="Your personal AI companion" />
    <title>NSFW AI Companion</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

## Step 14: Install Dependencies

```bash
npm install
npm run type-check
npm run lint
npm run dev
```

## Migration Checklist

- [ ] Update package.json with new dependencies
- [ ] Create tsconfig.json and tsconfig.node.json
- [ ] Create Chakra UI theme
- [ ] Update vite.config.ts
- [ ] Create TypeScript types
- [ ] Create custom hooks
- [ ] Migrate components to Chakra UI
- [ ] Update API client with types
- [ ] Create Zustand store with types
- [ ] Update main.tsx with providers
- [ ] Remove old Tailwind files
- [ ] Rename .jsx files to .tsx
- [ ] Run type-check and fix errors
- [ ] Test all features
- [ ] Update documentation

## Common Migration Issues

### Issue: "Cannot find module '@chakra-ui/react'"
**Solution**: Run `npm install` again

### Issue: TypeScript errors in components
**Solution**: Add proper type annotations and import types

### Issue: Chakra UI styles not applying
**Solution**: Make sure ChakraProvider wraps your app in main.tsx

### Issue: Dark mode not working
**Solution**: Check localStorage and theme configuration

## Performance Improvements

After migration, you'll see:
- ✅ Better type safety with TypeScript
- ✅ Faster development with Chakra UI
- ✅ Better caching with TanStack Query
- ✅ Improved DX with custom hooks
- ✅ Better PWA support with Vite PWA

## Next Steps

1. Complete the migration
2. Test all features thoroughly
3. Run `npm run build` to verify production build
4. Deploy to Vercel/Netlify
5. Monitor performance with Lighthouse

---

**Migration Version**: 2.0.0  
**Estimated Time**: 2-4 hours  
**Difficulty**: Medium
