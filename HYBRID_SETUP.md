# Hybrid Setup: Mistral Primary + Ollama Fallback

Perfect setup for your use case: **Mistral as primary, Ollama as backup**.

## Overview

```
┌─────────────────────────────────────┐
│  Your App (Frontend)                │
└──────────────┬──────────────────────┘
               │
        ┌──────▼──────┐
        │ Mistral API │ ← PRIMARY (Free, always try first)
        │ (Free tier) │
        └─────────────┘
               │
        ┌──────▼──────────────┐
        │ If Mistral fails... │
        └──────┬──────────────┘
               │
        ┌──────▼──────────────┐
        │  Ollama Backend     │ ← FALLBACK (Optional)
        │  (Local/Docker)     │
        └─────────────────────┘
```

## Benefits

✅ **Primary: Mistral API**
- Completely free
- No server management
- Auto-scaling
- 99.9% uptime
- Uncensored models

✅ **Fallback: Ollama**
- Local control
- No internet needed
- Full customization
- Offline capability
- No rate limits

## Setup (5 minutes)

### Step 1: Get Mistral API Key

1. Go to https://console.mistral.ai
2. Sign up (no credit card required)
3. Create API key
4. Copy the key

### Step 2: Configure Frontend

Edit `frontend/.env`:

```env
# Mistral API (Primary)
VITE_MISTRAL_API_KEY=your_key_here
VITE_USE_MISTRAL=true

# Ollama (Fallback - optional)
VITE_API_URL=http://localhost:8000
```

### Step 3: Deploy

```bash
# Option A: Deploy to Vercel/Netlify (Recommended)
vercel
# or
netlify deploy

# Option B: Run locally
cd frontend
npm install
npm run dev
```

### Step 4: Optional - Set Up Ollama Fallback

If you want the fallback to work:

```bash
# Start Docker services
docker-compose up -d

# Or run Ollama locally
ollama serve
```

## How It Works

### Normal Flow (Mistral Available)
```
User sends message
    ↓
Check: VITE_USE_MISTRAL=true? YES
    ↓
Call Mistral API
    ↓
Get response ✅
    ↓
Display to user
```

### Fallback Flow (Mistral Down/Error)
```
User sends message
    ↓
Check: VITE_USE_MISTRAL=true? YES
    ↓
Try Mistral API
    ↓
Error! ❌
    ↓
Fall back to Ollama
    ↓
Call backend API
    ↓
Get response ✅
    ↓
Display to user
```

## Configuration Options

### Option 1: Mistral Only (Recommended)
```env
VITE_MISTRAL_API_KEY=your_key
VITE_USE_MISTRAL=true
# Don't set VITE_API_URL or leave it empty
```
- **Cost**: $0/month
- **Setup**: 5 minutes
- **Best for**: Production, public deployment

### Option 2: Mistral Primary + Ollama Fallback (Current)
```env
VITE_MISTRAL_API_KEY=your_key
VITE_USE_MISTRAL=true
VITE_API_URL=http://localhost:8000
```
- **Cost**: $0/month (Mistral) + optional Ollama
- **Setup**: 15 minutes
- **Best for**: Reliability, redundancy

### Option 3: Ollama Only
```env
VITE_USE_MISTRAL=false
VITE_API_URL=http://localhost:8000
```
- **Cost**: $0-50/month
- **Setup**: 30 minutes
- **Best for**: Full control, offline

## Deployment Strategies

### Strategy 1: Mistral Only (Simplest)
```bash
# 1. Get API key
# 2. Deploy to Vercel/Netlify
# 3. Add environment variable: VITE_MISTRAL_API_KEY
# 4. Done! No backend needed
```

### Strategy 2: Mistral + Local Ollama (Development)
```bash
# 1. Get API key
# 2. Run locally: npm run dev
# 3. Start Ollama: ollama serve
# 4. Start backend: npm run dev (in backend folder)
# 5. Both available for testing
```

### Strategy 3: Mistral + Docker Ollama (Production Backup)
```bash
# 1. Get API key
# 2. Deploy frontend to Vercel/Netlify
# 3. Deploy backend to VPS with Docker
# 4. Mistral is primary, Docker Ollama is fallback
```

## Cost Breakdown

### Mistral Primary Setup
```
Frontend (Vercel):     $0
Mistral API:           $0
Domain (optional):     $10-15/year
─────────────────────────
Total: $0/month
```

### Mistral + Ollama Fallback
```
Frontend (Vercel):     $0
Mistral API:           $0
Ollama Docker (VPS):   $10-20/month
Domain (optional):     $10-15/year
─────────────────────────
Total: $10-20/month
```

## Monitoring & Debugging

### Check Which Provider Is Being Used

Open browser DevTools (F12) → Console:

```javascript
// Check configuration
console.log('Using Mistral:', import.meta.env.VITE_USE_MISTRAL);
console.log('API URL:', import.meta.env.VITE_API_URL);
```

### Test Mistral Connection

```javascript
// In browser console
fetch('https://api.mistral.ai/v1/chat/completions', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer YOUR_KEY',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model: 'mistral-large-latest',
    messages: [{role: 'user', content: 'Hi'}]
  })
}).then(r => r.json()).then(console.log);
```

### Test Ollama Connection

```javascript
// In browser console
fetch('http://localhost:8000/health')
  .then(r => r.json())
  .then(console.log);
```

## Troubleshooting

### Mistral Not Working
- Check API key is correct
- Verify `VITE_USE_MISTRAL=true`
- Check browser console for errors
- Verify internet connection

### Fallback Not Working
- Check Ollama is running
- Verify `VITE_API_URL` is correct
- Check backend is accessible
- Look for errors in browser console

### Both Down
- Check internet connection
- Verify API key
- Restart services
- Check error messages

## Switching Providers

### Switch to Mistral Only
```env
VITE_MISTRAL_API_KEY=your_key
VITE_USE_MISTRAL=true
# Remove or comment out VITE_API_URL
```

### Switch to Ollama Only
```env
VITE_USE_MISTRAL=false
VITE_API_URL=http://localhost:8000
```

### Back to Hybrid
```env
VITE_MISTRAL_API_KEY=your_key
VITE_USE_MISTRAL=true
VITE_API_URL=http://localhost:8000
```

## Performance Comparison

| Metric | Mistral | Ollama |
|--------|---------|--------|
| First response | 1-2s | 2-5s |
| Full response | 5-10s | 10-30s |
| Latency | <100ms | Variable |
| Uptime | 99.9% | Depends |
| Cost | $0 | $0-50 |

## Best Practices

### For Production
1. Use Mistral as primary
2. Optional: Add Ollama as fallback
3. Monitor both services
4. Have error handling

### For Development
1. Use Mistral for testing
2. Use Ollama for debugging
3. Test both providers
4. Compare responses

### For Cost Optimization
1. Start with Mistral only ($0)
2. Add Ollama if needed ($10-20)
3. Monitor usage
4. Scale as needed

## Advanced: Custom Fallback Logic

You can modify `frontend/src/services/api.js` to customize fallback behavior:

```javascript
export async function sendMessage(conversationId, userId, message, personality) {
  try {
    if (USE_MISTRAL && MISTRAL_API_KEY) {
      return await sendMistralMessage(message, personality);
    }
  } catch (error) {
    console.warn('Mistral failed, trying Ollama:', error);
    // Automatically try Ollama
  }
  
  // Fall back to Ollama
  return await client.post('/api/chat', {
    conversationId,
    userId,
    message,
    personality,
  });
}
```

## FAQ

**Q: Will it automatically switch if Mistral fails?**  
A: Yes, the code catches errors and falls back to Ollama.

**Q: Do I need to run Ollama for Mistral to work?**  
A: No, Ollama is optional. Mistral works standalone.

**Q: Can I disable the fallback?**  
A: Yes, just set `VITE_USE_MISTRAL=true` and don't set `VITE_API_URL`.

**Q: Which is faster?**  
A: Mistral is faster (professional CDN vs local GPU).

**Q: Which is cheaper?**  
A: Mistral is free, Ollama requires server costs.

**Q: Can I use both simultaneously?**  
A: Not simultaneously, but fallback is automatic.

**Q: How do I know which is being used?**  
A: Check browser console logs or DevTools Network tab.

## Next Steps

1. **Get Mistral API key** - https://console.mistral.ai
2. **Configure .env** - Add your key
3. **Deploy** - Push to Vercel/Netlify
4. **Optional: Set up Ollama** - For fallback
5. **Monitor** - Check which provider is used

## Support

- **Mistral Docs**: https://docs.mistral.ai
- **Ollama Docs**: https://ollama.ai
- **Project Docs**: See [INDEX.md](INDEX.md)

---

**You're all set for hybrid deployment with Mistral as primary!** 🚀

This gives you the best of both worlds:
- Free, reliable Mistral API as your main provider
- Optional local Ollama as a backup
- Zero lock-in, maximum flexibility
