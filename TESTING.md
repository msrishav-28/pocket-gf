# Testing Guide

Comprehensive testing procedures for the NSFW AI Companion Chatbot.

## Test Environment Setup

### Prerequisites
- All services running (Ollama, Backend, Frontend)
- Test data initialized
- Browser dev tools available

### Quick Setup
```bash
# Terminal 1: Ollama
ollama serve

# Terminal 2: Backend
cd backend && npm run dev

# Terminal 3: Frontend
cd frontend && npm run dev

# Terminal 4: Tests (this guide)
```

---

## Manual Testing

### 1. Initial Setup & Age Verification

**Test Case: Age Gate**
1. Open http://localhost:3000
2. Should see age verification modal
3. Click "I Confirm I'm 18+"
4. Should proceed to main app
5. Age verification should be saved in localStorage

**Expected Result:** ✅ Age gate displays and saves preference

---

### 2. Conversation Management

**Test Case: Create Conversation**
1. Click "New Chat" button
2. Sidebar should show new conversation
3. Chat window should be empty
4. Should be able to type in input field

**Expected Result:** ✅ New conversation created and displayed

**Test Case: Switch Conversations**
1. Create 2-3 conversations
2. Click between them in sidebar
3. Messages should change for each conversation
4. Current conversation should be highlighted

**Expected Result:** ✅ Conversations switch correctly with message history

**Test Case: Delete Conversation**
1. Hover over conversation in sidebar
2. Click delete icon
3. Confirm deletion
4. Conversation should be removed from list

**Expected Result:** ✅ Conversation deleted successfully

**Test Case: Archive Conversation**
1. Right-click on conversation (if implemented)
2. Or use archive button
3. Conversation should move to archived section

**Expected Result:** ✅ Conversation archived

---

### 3. Chat Functionality

**Test Case: Send Message**
1. Type a simple message: "Hello"
2. Press Enter or click Send
3. Message should appear in chat
4. API should respond with assistant message
5. Response should stream in real-time

**Expected Result:** ✅ Message sent and response received

**Test Case: Multi-line Input**
1. Type message with Shift+Enter for new lines
2. Message should preserve line breaks
3. Send message
4. Formatting should be maintained

**Expected Result:** ✅ Multi-line messages work correctly

**Test Case: Long Messages**
1. Send a very long message (>1000 characters)
2. Message should wrap correctly
3. Response should handle long context

**Expected Result:** ✅ Long messages handled properly

**Test Case: Special Characters**
1. Send message with emojis: "Hello 👋 How are you? 😊"
2. Send message with special chars: "What's @#$%?"
3. Messages should display correctly

**Expected Result:** ✅ Special characters rendered correctly

**Test Case: Rapid Messages**
1. Send 5 messages quickly
2. All should queue and process
3. No messages should be lost

**Expected Result:** ✅ Message queue works correctly

---

### 4. Settings & Preferences

**Test Case: Change Personality**
1. Click Settings
2. Select different personality (e.g., "Romantic")
3. Close settings
4. Send message
5. Response should reflect new personality

**Expected Result:** ✅ Personality changes affect responses

**Test Case: Content Intensity**
1. Click Settings
2. Change content intensity to Level 1
3. Send message asking for adult content
4. Response should be mild
5. Change to Level 5
6. Response should be more explicit

**Expected Result:** ✅ Content intensity affects responses

**Test Case: Preferences Persist**
1. Change personality and intensity
2. Refresh page
3. Settings should be preserved
4. New conversation should use saved settings

**Expected Result:** ✅ Preferences saved in localStorage

---

### 5. UI/UX Testing

**Test Case: Responsive Design**
1. Open on desktop (1920x1080)
2. Sidebar should be visible
3. Chat should take up main area
4. Resize to tablet (768x1024)
5. Sidebar should collapse/hamburger menu
6. Resize to mobile (375x667)
7. Everything should be readable and usable

**Expected Result:** ✅ Responsive design works on all sizes

**Test Case: Sidebar Toggle (Mobile)**
1. On mobile, click hamburger menu
2. Sidebar should slide in
3. Click outside sidebar
4. Sidebar should close
5. Click conversation
6. Sidebar should auto-close

**Expected Result:** ✅ Mobile sidebar works smoothly

**Test Case: Loading States**
1. Send message
2. Should see loading indicator
3. Input should be disabled
4. Send button should show "Sending..."
5. After response, should return to normal

**Expected Result:** ✅ Loading states display correctly

**Test Case: Error Handling**
1. Stop backend server
2. Try to send message
3. Should show error message
4. Should not crash app
5. Restart backend
6. Should recover and work again

**Expected Result:** ✅ Errors handled gracefully

---

### 6. API Testing

**Test Case: Health Check**
```bash
curl http://localhost:8000/health
```
Expected: `{"status":"ok","ollama":"connected"}`

**Test Case: Create Conversation**
```bash
curl -X POST http://localhost:8000/api/conversations \
  -H "Content-Type: application/json" \
  -d '{"userId":"test-user","personality":"girlfriend"}'
```
Expected: Returns conversationId

**Test Case: Send Message**
```bash
curl -X POST http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "conversationId":"conv-id",
    "userId":"test-user",
    "message":"Hello!",
    "personality":"girlfriend"
  }'
```
Expected: Returns assistant response

**Test Case: WebSocket Connection**
```bash
# Using wscat or similar
wscat -c ws://localhost:8000/ws/chat

# Send message
{"conversationId":"conv-id","userId":"test-user","message":"Hi!","personality":"girlfriend"}

# Should receive chunks and done message
```
Expected: Streaming response chunks

---

### 7. Performance Testing

**Test Case: Response Time**
1. Send simple message
2. Measure time to first response chunk
3. Should be <5 seconds
4. Full response should complete <30 seconds

**Expected Result:** ✅ Response times acceptable

**Test Case: Memory Usage**
1. Open browser DevTools
2. Check memory before chat
3. Send 10 messages
4. Memory should not grow excessively
5. Should not exceed 200MB

**Expected Result:** ✅ Memory usage reasonable

**Test Case: Large Conversation**
1. Send 50+ messages
2. Scroll through history
3. Should not lag
4. All messages should be visible
5. Sidebar should remain responsive

**Expected Result:** ✅ Large conversations handled well

---

### 8. Offline Testing

**Test Case: Service Worker Installation**
1. Open DevTools → Application
2. Check Service Workers
3. Should show registered SW
4. Should show cache storage

**Expected Result:** ✅ Service Worker registered

**Test Case: Offline Functionality**
1. Open app normally
2. DevTools → Network → Offline
3. Chat history should still be visible
4. Try to send message
5. Should show error or queue message

**Expected Result:** ✅ Offline mode works

**Test Case: Online Recovery**
1. Go offline
2. Go back online
3. App should reconnect
4. Should be able to chat again

**Expected Result:** ✅ Online recovery works

---

### 9. Browser Compatibility

Test on:
- [ ] Chrome 90+
- [ ] Firefox 88+
- [ ] Safari 14+
- [ ] Edge 90+
- [ ] Chrome Mobile
- [ ] Safari Mobile

**Test Checklist:**
- [ ] Chat works
- [ ] Settings work
- [ ] Responsive design works
- [ ] No console errors
- [ ] No visual glitches

---

### 10. Security Testing

**Test Case: Age Gate Bypass**
1. Open DevTools Console
2. Try to set `ageVerified = false` in localStorage
3. Refresh page
4. Should show age gate again
5. Cannot bypass with localStorage manipulation

**Expected Result:** ✅ Age gate cannot be bypassed

**Test Case: XSS Prevention**
1. Send message with HTML: `<script>alert('xss')</script>`
2. Should display as text, not execute
3. Check DevTools for errors

**Expected Result:** ✅ No XSS vulnerabilities

**Test Case: CORS**
1. Open DevTools Network tab
2. Check CORS headers on API requests
3. Should have appropriate CORS headers
4. Should not allow unauthorized origins

**Expected Result:** ✅ CORS configured correctly

---

## Automated Testing (Future)

### Backend Tests
```bash
cd backend
npm test
```

### Frontend Tests
```bash
cd frontend
npm test
```

### E2E Tests (Playwright)
```bash
npm run test:e2e
```

---

## Test Data

### Sample Messages for Testing

**Simple:**
- "Hello"
- "How are you?"
- "What's your name?"

**Complex:**
- "Tell me a story about a mysterious island with ancient ruins"
- "Explain quantum computing in simple terms"
- "What are your thoughts on philosophy?"

**Edge Cases:**
- "" (empty)
- "   " (spaces only)
- Very long message (>5000 chars)
- Message with special characters: `!@#$%^&*()`
- Message with emojis: `😀😃😄😁😆`
- Message with URLs: `https://example.com`

---

## Troubleshooting Test Issues

### Issue: API not responding
```bash
# Check if backend is running
curl http://localhost:8000/health

# Check logs
docker-compose logs backend
```

### Issue: Ollama connection fails
```bash
# Check if Ollama is running
curl http://localhost:11434/api/tags

# Check Ollama logs
docker-compose logs ollama
```

### Issue: Frontend not loading
```bash
# Check if frontend is running
curl http://localhost:3000

# Check browser console for errors
# DevTools → Console tab
```

### Issue: WebSocket connection fails
```bash
# Check WebSocket support
curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" \
  http://localhost:8000/ws/chat
```

---

## Test Report Template

```markdown
## Test Report - [Date]

### Environment
- OS: [Windows/Mac/Linux]
- Browser: [Chrome/Firefox/Safari]
- Backend: [Running/Version]
- Frontend: [Running/Version]
- Ollama: [Running/Model]

### Test Results
- [ ] Age verification: PASS/FAIL
- [ ] Create conversation: PASS/FAIL
- [ ] Send message: PASS/FAIL
- [ ] Settings: PASS/FAIL
- [ ] Responsive design: PASS/FAIL
- [ ] Error handling: PASS/FAIL
- [ ] Performance: PASS/FAIL
- [ ] Offline mode: PASS/FAIL

### Issues Found
1. [Issue description]
2. [Issue description]

### Notes
[Any additional notes]
```

---

## Continuous Testing

### Pre-commit Checks
```bash
# Run linter
npm run lint

# Run tests
npm test

# Build check
npm run build
```

### Pre-deployment Checks
- [ ] All tests passing
- [ ] No console errors
- [ ] Performance acceptable
- [ ] Security review complete
- [ ] Documentation updated

---

## Performance Benchmarks

| Metric | Target | Actual |
|--------|--------|--------|
| Page Load | <3s | - |
| First Message | <5s | - |
| Response Time | <30s | - |
| Memory (idle) | <50MB | - |
| Memory (active) | <200MB | - |
| Bundle Size | <500KB | - |

---

## Known Issues & Workarounds

### Issue: Slow responses
**Workaround:** Use smaller model (Mistral instead of Dolphin-Mixtral)

### Issue: High memory usage
**Workaround:** Reduce context window or restart service

### Issue: WebSocket disconnects
**Workaround:** Implement reconnection logic (already in code)

---

## Testing Checklist

Before release:
- [ ] All manual tests passing
- [ ] No console errors
- [ ] Performance acceptable
- [ ] Security review complete
- [ ] Browser compatibility verified
- [ ] Offline mode working
- [ ] Error handling tested
- [ ] Documentation updated
- [ ] Changelog updated
- [ ] Version bumped

---

For more information, see:
- [CONTRIBUTING.md](CONTRIBUTING.md) - Development guidelines
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) - System design
- [docs/API.md](docs/API.md) - API documentation
