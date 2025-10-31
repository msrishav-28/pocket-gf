# Tech Stack Documentation

Complete technology stack for the NSFW AI Companion Chatbot.

## Overview

```
┌─────────────────────────────────────────────────────────┐
│                    FRONTEND (React 18)                  │
├─────────────────────────────────────────────────────────┤
│  UI Layer:           Chakra UI + Emotion                │
│  State Management:   Zustand                            │
│  Data Fetching:      Axios + TanStack Query             │
│  Data Persistence:   localStorage → IndexedDB (Dexie)   │
│  PWA:                Vite PWA Plugin                     │
│  Build:              Vite                               │
│  Language:           TypeScript                         │
├─────────────────────────────────────────────────────────┤
│                    BACKEND (Optional)                   │
├─────────────────────────────────────────────────────────┤
│  Framework:          Express.js                         │
│  LLM Integration:    Ollama Client                       │
│  Database:           SQLite                             │
│  Cache:              Redis (optional)                   │
├─────────────────────────────────────────────────────────┤
│                    LLM PROVIDERS                        │
├─────────────────────────────────────────────────────────┤
│  Primary:            Mistral API (Free)                 │
│  Fallback:           Ollama (Local/Docker)              │
└─────────────────────────────────────────────────────────┘
```

## Frontend Stack

### Core Framework
- **React 18.2.0**
  - Component-based architecture
  - Virtual DOM for performance
  - Excellent PWA support
  - Massive ecosystem

### UI Component Library
- **Chakra UI 2.8.2**
  - Pre-built accessible components
  - Built-in dark mode support
  - Responsive design with simple syntax
  - Great for chat interfaces
  - Emotion-based styling

### Styling
- **Emotion** (via Chakra UI)
  - CSS-in-JS solution
  - Dynamic styling capabilities
  - Scoped styles prevent conflicts
  - Excellent performance

### Animation
- **Framer Motion** (via Chakra UI)
  - Smooth animations for UI elements
  - Gesture support
  - Performance optimized

### State Management
- **Zustand 4.4.1**
  - Minimal boilerplate
  - Simple API
  - Lightweight (1KB)
  - Perfect for conversation state
  - Easy to extend

### Data Fetching
- **Axios 1.6.2**
  - HTTP client for API calls
  - Better error handling than fetch
  - Request/response interceptors
  - Request cancellation

- **TanStack Query 5.28.0**
  - Automatic caching
  - Built-in loading/error states
  - Request deduplication
  - Optimistic updates
  - Perfect for streaming responses

### Data Persistence
- **localStorage** (MVP)
  - Browser-built-in
  - Zero setup
  - Perfect for conversation history
  - Works offline automatically

- **Dexie.js 3.2.4** (Production)
  - IndexedDB wrapper
  - Handles large datasets
  - Structured queries
  - Better performance for 100+ messages

### Chat-Specific Libraries
- **react-markdown 9.0.1**
  - Render AI responses with formatting
  - Support for code blocks
  - Lightweight and customizable

- **react-textarea-autosize 8.5.3**
  - Auto-expanding input box
  - Better UX than fixed-height textarea
  - Tiny library (2KB)

### Icons
- **lucide-react 0.292.0**
  - Beautiful, consistent icons
  - Tree-shakeable
  - Perfect for UI elements

### Utilities
- **clsx 2.0.0**
  - Conditional className management
  - Works great with Chakra UI
  - Tiny library

- **date-fns 2.30.0**
  - Date formatting and manipulation
  - Modular approach
  - Great for timestamps

### Build & Development
- **Vite 5.0.0**
  - Lightning-fast dev server
  - Optimized production builds
  - Native ES modules
  - Great HMR (Hot Module Replacement)

- **Vite PWA Plugin 0.17.0**
  - Automatic service worker generation
  - Zero-config PWA setup
  - Perfect for offline support

### Language & Type Safety
- **TypeScript 5.3.3**
  - Type checking
  - Better IDE support
  - Catch bugs early
  - Safer refactoring

- **@types/react** and **@types/react-dom**
  - Type definitions for React

### Code Quality
- **ESLint 8.54.0**
  - Code linting
  - Catch common mistakes
  - eslint-plugin-react for React-specific rules
  - eslint-plugin-react-hooks for hooks best practices

- **Prettier 3.1.0**
  - Code formatting
  - Consistent style
  - Zero-config setup

## Backend Stack (Optional)

### Framework
- **Express.js**
  - Lightweight web framework
  - Perfect for REST APIs
  - WebSocket support via express-ws

### LLM Integration
- **Ollama Client**
  - Local LLM serving
  - REST API integration
  - Streaming support

### Database
- **SQLite**
  - Lightweight database
  - Perfect for single-instance deployments
  - No server needed
  - Easy backups

### Caching
- **Redis** (Optional)
  - Session management
  - Conversation caching
  - Performance optimization

## LLM Providers

### Primary: Mistral API
- **Completely free**
- No credit card required
- Uncensored models
- Fast responses
- Auto-scaling

### Fallback: Ollama
- **Local LLM serving**
- Full control
- No internet needed
- Offline capability
- No rate limits

## Deployment

### Frontend
- **Vercel** (Recommended)
  - Unlimited static hosting
  - Free serverless functions
  - Auto-deploy from GitHub
  - Perfect for PWAs

- **Netlify**
  - 100GB bandwidth/month free
  - Serverless functions
  - One-click deploy

### Backend (Optional)
- **DigitalOcean**
  - Affordable VPS
  - Docker support
  - Easy scaling

- **Render**
  - Free tier available
  - Auto-deploy from GitHub
  - PostgreSQL included

## Development Workflow

### Local Development
```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Type checking
npm run type-check

# Linting
npm run lint

# Build for production
npm run build

# Preview production build
npm run preview
```

### Project Structure
```
frontend/
├── src/
│   ├── components/          # React components
│   │   ├── Chat/
│   │   ├── Settings/
│   │   └── Layout/
│   ├── services/            # API clients
│   │   ├── api.ts
│   │   └── db.ts
│   ├── hooks/               # Custom React hooks
│   │   ├── useChat.ts
│   │   └── useSettings.ts
│   ├── types/               # TypeScript types
│   │   ├── chat.ts
│   │   └── api.ts
│   ├── store/               # Zustand stores
│   │   ├── chatStore.ts
│   │   └── settingsStore.ts
│   ├── theme/               # Chakra UI theme
│   │   └── theme.ts
│   ├── App.tsx
│   └── main.tsx
├── public/
│   ├── manifest.json        # PWA manifest
│   └── sw.js                # Service worker
├── vite.config.ts
├── tsconfig.json
└── package.json
```

## Key Dependencies Explained

### Why Chakra UI?
- **Accessibility**: WCAG compliant components
- **Dark Mode**: Built-in, automatic
- **Responsive**: Simple array/object syntax
- **Customizable**: Theme configuration
- **Developer Experience**: Great documentation
- **Performance**: Optimized components

### Why Zustand?
- **Simple**: Minimal boilerplate
- **Lightweight**: Only 1KB
- **Flexible**: Works with TypeScript
- **Scalable**: Easy to add stores
- **DevTools**: Browser extension support

### Why TanStack Query?
- **Caching**: Automatic response caching
- **Deduplication**: Save API calls
- **Streaming**: Perfect for real-time responses
- **Offline**: Works with IndexedDB
- **DevTools**: Excellent debugging

### Why Dexie.js?
- **IndexedDB Wrapper**: Simpler API
- **Structured Queries**: Like SQL
- **Performance**: Handles large datasets
- **Offline**: Perfect for PWA
- **Sync**: Can sync with server

## Performance Optimizations

### Bundle Size
- Tree-shaking removes unused code
- Code splitting for routes
- Lazy loading for components
- Minification in production

### Runtime Performance
- Virtual DOM (React)
- Memoization for expensive components
- Debouncing for search/filter
- Pagination for large lists

### Network Performance
- Request deduplication (TanStack Query)
- Response caching
- Compression (gzip)
- CDN delivery (Vercel/Netlify)

### Storage Performance
- localStorage for small data
- IndexedDB for large datasets
- Compression for stored data
- Cleanup of old conversations

## Security

### Frontend Security
- **XSS Prevention**: React escapes by default
- **CSRF Protection**: SameSite cookies
- **CSP Headers**: Content Security Policy
- **Secure Storage**: Never store sensitive data in localStorage

### API Security
- **HTTPS**: Always use HTTPS
- **CORS**: Proper CORS configuration
- **Rate Limiting**: Prevent abuse
- **Input Validation**: Validate all inputs

### Data Privacy
- **Local-First**: Data stays on device
- **Encryption**: Optional encryption for stored data
- **No Tracking**: No analytics by default
- **User Control**: Users control their data

## Monitoring & Debugging

### Development
- **React DevTools**: Component inspection
- **Redux DevTools**: Zustand debugging
- **TanStack Query DevTools**: Query inspection
- **Network Tab**: API call monitoring

### Production
- **Error Tracking**: Sentry integration (optional)
- **Performance Monitoring**: Web Vitals
- **Analytics**: Privacy-respecting analytics
- **Logging**: Structured logging

## Future Enhancements

### Potential Additions
- **Voice Input**: Web Speech API
- **Image Generation**: Integration with image APIs
- **Multi-User**: Authentication system
- **Real-time Sync**: WebSocket for multi-device
- **Plugins**: Plugin system for extensibility

### Migration Path
- **Chakra UI → Tailwind**: Easy with CSS modules
- **Zustand → Redux**: If needed for complexity
- **IndexedDB → PostgreSQL**: For multi-user
- **Vite → Next.js**: If SSR needed

## Resources

### Documentation
- [React Docs](https://react.dev)
- [Chakra UI Docs](https://chakra-ui.com)
- [Zustand Docs](https://github.com/pmndrs/zustand)
- [TanStack Query Docs](https://tanstack.com/query)
- [Vite Docs](https://vitejs.dev)
- [TypeScript Docs](https://www.typescriptlang.org)

### Learning Resources
- React: https://react.dev/learn
- Chakra UI: https://chakra-ui.com/getting-started
- TypeScript: https://www.typescriptlang.org/docs
- Zustand: https://github.com/pmndrs/zustand

## Comparison with Alternatives

### vs Vue 3
- React has larger ecosystem
- React has more job market demand
- Vue has simpler syntax
- Vue has smaller bundle size

### vs Angular
- React is lighter weight
- React has faster learning curve
- Angular has more batteries included
- Angular is more opinionated

### vs Svelte
- React has larger community
- React has more libraries
- Svelte has smaller bundle size
- Svelte has simpler syntax

## Conclusion

This tech stack is optimized for:
- ✅ **Fast Development**: Chakra UI + React
- ✅ **Scalability**: Zustand + TanStack Query
- ✅ **Type Safety**: TypeScript
- ✅ **Performance**: Vite + PWA
- ✅ **Maintainability**: Clean architecture
- ✅ **Future Growth**: Easy to extend

Perfect for building a modular, scalable NSFW AI girlfriend chatbot!

---

**Version**: 2.0.0  
**Last Updated**: 2024-01-31  
**Status**: Production Ready
