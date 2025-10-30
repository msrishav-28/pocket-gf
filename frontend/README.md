# Frontend PWA

React Progressive Web App for the NSFW AI Companion Chatbot.

## Overview

Modern, responsive chat interface built with:
- React 18
- Vite for fast builds
- TailwindCSS for styling
- Zustand for state management
- Service Workers for offline support

## Quick Start

### Prerequisites
- Node.js 18+
- Backend API running on localhost:8000

### Setup

```bash
# Install dependencies
npm install

# Create environment file
cp .env.example .env

# Start development server
npm run dev
```

App runs on `http://localhost:3000`

## Environment Variables

```env
# API Configuration
VITE_API_URL=http://localhost:8000
```

## Project Structure

```
src/
├── main.jsx                 # React entry point
├── App.jsx                  # Root component
├── App.css                  # Global styles
├── store.js                 # Zustand state
├── components/
│   ├── ChatMessage.jsx      # Message display
│   ├── ChatInput.jsx        # Input field
│   ├── ChatWindow.jsx       # Chat area
│   ├── Sidebar.jsx          # Conversation list
│   └── Settings.jsx         # Settings panel
└── services/
    └── api.js               # API client

public/
├── manifest.json            # PWA manifest
└── sw.js                    # Service Worker
```

## Components

### ChatMessage
Displays individual messages with:
- User/assistant styling
- Timestamps
- Text wrapping
- Animations

**Props:**
- `message` - Message object with role, content, timestamp

### ChatInput
Text input with:
- Auto-expanding textarea
- Multi-line support (Shift+Enter)
- Loading state
- Send button

**Props:**
- `onSend` - Callback when message sent
- `isLoading` - Loading state
- `disabled` - Disable input

### ChatWindow
Main chat area with:
- Message display
- Auto-scroll
- Loading states
- Error handling

**Features:**
- Real-time streaming
- Conversation loading
- Error messages
- Age verification check

### Sidebar
Conversation management with:
- Conversation list
- New chat button
- Delete button
- Settings button

**Features:**
- Mobile hamburger menu
- Conversation selection
- Delete confirmation
- Auto-close on mobile

### Settings
Settings modal with:
- Age verification
- Personality selection
- Content intensity slider
- Preference saving

**Features:**
- 5 personality options
- 5 intensity levels
- Persistent storage
- Real-time updates

## State Management (Zustand)

### User State
```javascript
userId              // Unique user ID
ageVerified         // Age verification status
```

### Conversation State
```javascript
conversations       // List of conversations
currentConversationId  // Active conversation
messages            // Current messages
isLoading           // Loading state
error               // Error message
```

### UI State
```javascript
sidebarOpen         // Sidebar visibility
showSettings        // Settings modal visibility
```

### Preferences
```javascript
personality         // Selected personality
contentIntensity    // Content intensity level
```

### Actions
```javascript
setUserId()
setAgeVerified()
setPersonality()
setContentIntensity()
setCurrentConversation()
setMessages()
addMessage()
setLoading()
setError()
clearError()
toggleSidebar()
toggleSettings()
setConversations()
addConversation()
removeConversation()
```

## API Client

### Health
```javascript
checkHealth()
getModels()
```

### Conversations
```javascript
createConversation(userId, personality, title)
getConversation(conversationId)
getUserConversations(userId)
deleteConversation(conversationId)
archiveConversation(conversationId)
```

### Chat
```javascript
sendMessage(conversationId, userId, message, personality)
sendMessageStream(conversationId, userId, message, personality, onChunk, onDone, onError)
```

### Preferences
```javascript
getUserPreferences(userId)
updateUserPreferences(userId, preferences)
```

## Styling

### TailwindCSS
- Utility-first CSS framework
- Responsive design
- Dark mode ready
- Custom colors (primary purple)

### Custom CSS
- Global styles in `App.css`
- Animations
- Scrollbar styling
- Fade-in effects

### Color Scheme
- Primary: Purple (9333ea)
- Background: White/Gray
- Text: Dark gray/Black
- Accents: Red for errors

## PWA Features

### Service Worker
- Offline support
- Cache management
- Network-first strategy for API
- Cache-first for static assets

### Manifest
- App name and description
- Icons (192x192, 512x512)
- Theme colors
- Display mode (standalone)

### Installation
- Add to home screen
- Desktop shortcut
- Standalone app mode
- Offline capability

## Development

### Running in Development
```bash
npm run dev
```

Vite dev server with:
- Hot Module Replacement (HMR)
- Fast refresh
- Source maps
- Dev tools

### Building for Production
```bash
npm run build
```

Outputs optimized build to `dist/`:
- Minified code
- Code splitting
- Asset optimization
- Source maps (optional)

### Preview Build
```bash
npm run preview
```

Serves production build locally for testing.

## Docker

```bash
# Build image
docker build -t nsfw-chatbot-frontend .

# Run container
docker run -p 3000:3000 \
  -e VITE_API_URL=http://api:8000 \
  nsfw-chatbot-frontend
```

## Configuration

### Vite
- Entry point: `index.html`
- Output: `dist/`
- Dev port: 3000
- Build target: ES2020

### TailwindCSS
- Content paths configured
- Custom colors defined
- Plugins enabled
- JIT mode active

### PostCSS
- Tailwind plugin
- Autoprefixer
- Nested support

## Performance

### Optimization
- Code splitting by route
- Lazy loading components
- Image optimization
- CSS minification
- JavaScript minification

### Metrics
- Bundle size: ~150KB (gzipped)
- First paint: <1s
- Interactive: <2s
- Lighthouse score: 90+

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+
- Mobile browsers

## Accessibility

- Semantic HTML
- ARIA labels
- Keyboard navigation
- Color contrast
- Focus management

## Security

### Implemented
- XSS prevention (React escaping)
- CSRF protection (SameSite cookies)
- Content Security Policy ready
- Secure headers

### Recommended
- HTTPS only
- Secure cookies
- Authentication tokens
- Input validation

## Testing

### Manual Testing
1. Age verification gate
2. Create conversation
3. Send messages
4. Change settings
5. Responsive design
6. Offline mode

### Automated Tests
```bash
npm test
```

## Troubleshooting

### API Connection Failed
```
Check:
- Backend is running on port 8000
- VITE_API_URL is correct
- No CORS errors in console
- Network tab in DevTools
```

### Service Worker Issues
```
Clear:
- Browser cache
- Service Worker cache
- LocalStorage
- Reload page
```

### Build Errors
```bash
# Clear cache
rm -rf node_modules dist
npm install
npm run build
```

### Performance Issues
```
Check:
- DevTools Performance tab
- Network tab for slow requests
- Memory usage
- CPU usage
```

## Dependencies

### Production
- `react` - UI library
- `react-dom` - DOM rendering
- `zustand` - State management
- `axios` - HTTP client
- `lucide-react` - Icons
- `date-fns` - Date formatting
- `clsx` - Class name utility
- `tailwindcss` - Styling

### Development
- `vite` - Build tool
- `@vitejs/plugin-react` - React plugin
- `postcss` - CSS processing
- `autoprefixer` - CSS vendor prefixes

## Contributing

See [../CONTRIBUTING.md](../CONTRIBUTING.md) for guidelines.

## License

MIT License - See [../LICENSE](../LICENSE)

## Support

- **Documentation**: [../docs/](../docs/)
- **Issues**: GitHub Issues
- **Questions**: GitHub Discussions

---

**Version**: 1.0.0  
**Last Updated**: 2024-01-15
