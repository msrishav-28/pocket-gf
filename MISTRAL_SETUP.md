# Mistral API Setup (Completely Free, No Server Required)

Use Mistral API for a completely free, serverless NSFW AI chatbot with zero infrastructure costs.

## Why Mistral API?

✅ **Completely Free**
- No credit card required
- Generous free tier
- No hidden costs

✅ **Uncensored Models**
- Mistral Large 2 - Handles NSFW naturally
- Mistral Nemo - Fast and capable
- No content filtering

✅ **Zero Server Management**
- No Docker needed
- No GPU rental
- No deployment complexity
- Just frontend + API calls

✅ **Instant Deployment**
- Deploy to Vercel/Netlify in 2 minutes
- Auto-scaling included
- Global CDN

## Quick Start (5 minutes)

### Step 1: Get Free API Key
1. Go to https://console.mistral.ai
2. Sign up (no credit card required)
3. Create new API key
4. Copy the key

### Step 2: Configure Frontend
Create `frontend/.env`:
```
VITE_API_URL=http://localhost:8000
VITE_MISTRAL_API_KEY=your_mistral_api_key_here
VITE_USE_MISTRAL=true
```

### Step 3: Run Frontend Only
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000

### Step 4: Start Chatting
- Verify age (18+)
- Create conversation
- Send message
- Enjoy!

## Architecture

```
┌─────────────────────────────┐
│  Frontend (React PWA)       │
│  - Vercel/Netlify (FREE)    │
│  - Chat UI                  │
│  - localStorage history     │
└──────────────┬──────────────┘
               │ Direct API calls
               │ (no backend needed)
┌──────────────▼──────────────┐
│  Mistral API                │
│  - mistral-large-latest     │
│  - FREE tier                │
│  - Uncensored               │
└─────────────────────────────┘
```

## Implementation

### Update API Client

Edit `frontend/src/services/api.js`:

```javascript
const MISTRAL_API_KEY = import.meta.env.VITE_MISTRAL_API_KEY;
const USE_MISTRAL = import.meta.env.VITE_USE_MISTRAL === 'true';

export async function sendMessage(conversationId, userId, message, personality = 'girlfriend') {
  if (USE_MISTRAL) {
    return sendMistralMessage(message, personality);
  }
  // Fall back to backend API
  return sendBackendMessage(conversationId, userId, message, personality);
}

async function sendMistralMessage(message, personality) {
  try {
    const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MISTRAL_API_KEY}`
      },
      body: JSON.stringify({
        model: 'mistral-large-latest',
        messages: [
          {
            role: 'system',
            content: buildSystemPrompt(personality)
          },
          {
            role: 'user',
            content: message
          }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`Mistral API error: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      message: data.choices[0].message.content,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    console.error('Mistral API error:', error);
    throw error;
  }
}

export async function sendMessageStream(
  conversationId,
  userId,
  message,
  personality = 'girlfriend',
  onChunk = null,
  onDone = null,
  onError = null
) {
  if (USE_MISTRAL) {
    return sendMistralStream(message, personality, onChunk, onDone, onError);
  }
  // Fall back to backend WebSocket
  return sendBackendStream(conversationId, userId, message, personality, onChunk, onDone, onError);
}

async function sendMistralStream(message, personality, onChunk, onDone, onError) {
  try {
    const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MISTRAL_API_KEY}`
      },
      body: JSON.stringify({
        model: 'mistral-large-latest',
        messages: [
          {
            role: 'system',
            content: buildSystemPrompt(personality)
          },
          {
            role: 'user',
            content: message
          }
        ],
        stream: true
      })
    });

    if (!response.ok) {
      throw new Error(`Mistral API error: ${response.statusText}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullMessage = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const json = JSON.parse(line.slice(6));
            const content = json.choices[0]?.delta?.content || '';
            if (content) {
              fullMessage += content;
              if (onChunk) onChunk(content);
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }
    }

    if (onDone) onDone(fullMessage);
  } catch (error) {
    console.error('Mistral stream error:', error);
    if (onError) onError(error.message);
  }
}
```

## Deployment to Vercel (2 minutes)

### Step 1: Push to GitHub
```bash
git add .
git commit -m "Add Mistral API support"
git push origin main
```

### Step 2: Deploy to Vercel
1. Go to https://vercel.com
2. Click "New Project"
3. Import your GitHub repository
4. Add environment variable:
   - Name: `VITE_MISTRAL_API_KEY`
   - Value: Your Mistral API key
5. Click "Deploy"

Done! Your app is live at `your-project.vercel.app`

## Deployment to Netlify (2 minutes)

### Step 1: Push to GitHub
```bash
git add .
git commit -m "Add Mistral API support"
git push origin main
```

### Step 2: Deploy to Netlify
1. Go to https://netlify.com
2. Click "Add new site" → "Import an existing project"
3. Select GitHub repository
4. Set build command: `cd frontend && npm run build`
5. Set publish directory: `frontend/dist`
6. Add environment variable:
   - Name: `VITE_MISTRAL_API_KEY`
   - Value: Your Mistral API key
7. Click "Deploy"

Done! Your app is live at `your-site.netlify.app`

## Cost Breakdown

| Component | Cost |
|-----------|------|
| Frontend hosting (Vercel/Netlify) | $0 |
| Mistral API (free tier) | $0 |
| Domain (optional) | $10-15/year |
| **Total** | **$0/month** |

## Mistral API Models

### Recommended for NSFW
- **mistral-large-latest** - Best for NSFW, most capable
- **mistral-medium-latest** - Good balance
- **mistral-small-latest** - Fast, lightweight

### Free Tier Limits
- Sufficient for personal use
- Rate limited but generous
- No credit card required

## Comparison: Mistral vs Ollama

| Feature | Mistral API | Ollama |
|---------|------------|--------|
| Cost | $0 | $0 (but GPU costs) |
| Setup time | 5 min | 30 min |
| Server needed | No | Yes |
| Maintenance | None | Required |
| Scaling | Automatic | Manual |
| NSFW support | Excellent | Excellent |
| Performance | Fast | Depends on GPU |
| Downtime risk | Minimal | Possible |

## Hybrid Approach

You can use **both** Mistral API and Ollama:

```javascript
// Use Mistral for free tier
if (USE_MISTRAL) {
  return sendMistralMessage(...);
}

// Fall back to local Ollama if available
if (OLLAMA_AVAILABLE) {
  return sendOllamaMessage(...);
}

// Error if neither available
throw new Error('No LLM provider configured');
```

This gives you:
- Free option (Mistral)
- Local option (Ollama)
- Automatic fallback

## Troubleshooting

### API Key Not Working
- Verify key at https://console.mistral.ai
- Check environment variable is set
- Ensure no extra spaces in key

### Rate Limited
- Free tier has generous limits
- Wait a few minutes
- Consider upgrading to paid tier

### CORS Errors
- Mistral API supports CORS
- Check browser console for details
- Verify API key is correct

### Streaming Not Working
- Check browser supports fetch streaming
- Verify response format
- Check for network errors

## Environment Variables

### For Mistral API
```env
VITE_MISTRAL_API_KEY=your_key_here
VITE_USE_MISTRAL=true
```

### For Ollama (Optional)
```env
VITE_API_URL=http://localhost:8000
VITE_USE_MISTRAL=false
```

## Next Steps

1. **Get API Key** - https://console.mistral.ai
2. **Configure Frontend** - Add to `.env`
3. **Test Locally** - `npm run dev`
4. **Deploy** - Push to Vercel/Netlify
5. **Share** - Your app is now live!

## Support

- **Mistral Docs**: https://docs.mistral.ai
- **Vercel Docs**: https://vercel.com/docs
- **Netlify Docs**: https://docs.netlify.com

## Key Benefits

✅ **Zero Cost** - No servers, no GPU rental  
✅ **Zero Maintenance** - No DevOps needed  
✅ **Zero Downtime** - Professional infrastructure  
✅ **Instant Scaling** - Handles traffic automatically  
✅ **Instant Deployment** - 2-minute setup  
✅ **Uncensored** - Mistral models don't refuse NSFW  

**This is the fastest, cheapest, easiest way to deploy your AI girlfriend chatbot.**

---

**Ready to deploy? Start at Step 1 above!**
