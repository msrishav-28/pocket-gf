# Deployment Guide

## Local Development

### Prerequisites
- Node.js 18+
- Python 3.10+
- Docker & Docker Compose (optional)
- Ollama installed locally

### Setup

**1. Clone Repository**
```bash
git clone https://github.com/yourusername/nsfw-ai-companion-chatbot.git
cd nsfw-ai-companion-chatbot
```

**2. Backend Setup**
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

**3. Frontend Setup (new terminal)**
```bash
cd frontend
npm install
npm run dev
```

**4. Ollama Setup (new terminal)**
```bash
# Install Ollama from https://ollama.ai
ollama serve

# In another terminal, pull a model
ollama pull dolphin-mixtral
```

**5. Access Application**
- Frontend: http://localhost:3000
- API: http://localhost:8000
- Ollama: http://localhost:11434

---

## Docker Compose Deployment

### Quick Start

```bash
# Clone repository
git clone https://github.com/yourusername/nsfw-ai-companion-chatbot.git
cd nsfw-ai-companion-chatbot

# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Environment Configuration

Create `.env` files:

**backend/.env**
```
OLLAMA_BASE_URL=http://ollama:11434
OLLAMA_MODEL=dolphin-mixtral
REDIS_URL=redis://redis:6379
API_PORT=8000
NODE_ENV=production
DATABASE_PATH=./data/conversations.db
```

**frontend/.env**
```
VITE_API_URL=http://localhost:8000
```

### Verify Deployment

```bash
# Check service health
curl http://localhost:8000/health

# Check Ollama
curl http://localhost:11434/api/tags

# Access frontend
open http://localhost:3000
```

---

## Production Deployment

### Option 1: Hybrid Cloud (Recommended)

**Architecture:**
```
Frontend (Vercel/Netlify) → API (VPS) → Ollama (GPU Instance)
```

#### Step 1: Deploy Frontend to Vercel

```bash
# Install Vercel CLI
npm install -g vercel

# Deploy
cd frontend
vercel

# Configure environment
# VITE_API_URL=https://api.yourdomain.com
```

#### Step 2: Deploy API to VPS

**VPS Setup (Ubuntu 22.04):**

```bash
# SSH into VPS
ssh root@your-vps-ip

# Install dependencies
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Clone repository
git clone https://github.com/yourusername/nsfw-ai-companion-chatbot.git
cd nsfw-ai-companion-chatbot/backend

# Install dependencies
npm install --production

# Create .env
cat > .env << EOF
OLLAMA_BASE_URL=http://ollama-gpu-instance:11434
OLLAMA_MODEL=dolphin-mixtral
API_PORT=8000
NODE_ENV=production
DATABASE_PATH=/var/lib/nsfw-chatbot/conversations.db
EOF

# Create systemd service
sudo tee /etc/systemd/system/nsfw-chatbot.service > /dev/null << EOF
[Unit]
Description=NSFW AI Chatbot API
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/root/nsfw-ai-companion-chatbot/backend
ExecStart=/usr/bin/node src/main.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

# Enable and start service
sudo systemctl daemon-reload
sudo systemctl enable nsfw-chatbot
sudo systemctl start nsfw-chatbot
```

**Setup Nginx Reverse Proxy:**

```bash
# Install Nginx
sudo apt-get install -y nginx

# Create config
sudo tee /etc/nginx/sites-available/nsfw-chatbot > /dev/null << EOF
server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://localhost:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

# Enable site
sudo ln -s /etc/nginx/sites-available/nsfw-chatbot /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

**Setup SSL with Let's Encrypt:**

```bash
# Install Certbot
sudo apt-get install -y certbot python3-certbot-nginx

# Get certificate
sudo certbot certonly --nginx -d api.yourdomain.com

# Update Nginx config for HTTPS
sudo certbot --nginx -d api.yourdomain.com
```

#### Step 3: Deploy Ollama to GPU Instance

**Option A: Vast.ai**

1. Go to https://vast.ai
2. Create account and add payment method
3. Search for "ollama" or "llm" instances
4. Rent GPU instance
5. SSH into instance
6. Install Ollama and pull model

```bash
# On GPU instance
curl https://ollama.ai/install.sh | sh
ollama serve &
ollama pull dolphin-mixtral
```

**Option B: RunPod**

1. Go to https://runpod.io
2. Create account
3. Deploy Ollama template
4. Get public endpoint
5. Update API `.env` with endpoint

### Option 2: Full Docker Deployment

**Deploy to AWS ECS, Google Cloud Run, or DigitalOcean App Platform:**

```bash
# Build and push Docker images
docker build -t yourusername/nsfw-chatbot-backend ./backend
docker build -t yourusername/nsfw-chatbot-frontend ./frontend
docker push yourusername/nsfw-chatbot-backend
docker push yourusername/nsfw-chatbot-frontend

# Deploy using docker-compose on server
docker-compose -f docker-compose.prod.yml up -d
```

**docker-compose.prod.yml:**
```yaml
version: '3.8'

services:
  ollama:
    image: ollama/ollama:latest
    ports:
      - "11434:11434"
    volumes:
      - ollama-data:/root/.ollama
    restart: always

  backend:
    image: yourusername/nsfw-chatbot-backend:latest
    ports:
      - "8000:8000"
    environment:
      - OLLAMA_BASE_URL=http://ollama:11434
      - NODE_ENV=production
    depends_on:
      - ollama
    restart: always

  frontend:
    image: yourusername/nsfw-chatbot-frontend:latest
    ports:
      - "3000:3000"
    environment:
      - VITE_API_URL=https://api.yourdomain.com
    depends_on:
      - backend
    restart: always

volumes:
  ollama-data:
```

---

## Security Hardening

### 1. CORS Configuration

```javascript
// backend/src/main.js
app.use(cors({
  origin: ['https://yourdomain.com'],
  credentials: true,
  methods: ['GET', 'POST', 'DELETE'],
  maxAge: 3600
}));
```

### 2. Rate Limiting

```bash
npm install express-rate-limit
```

```javascript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});

app.use('/api/', limiter);
```

### 3. HTTPS/TLS

- Use Let's Encrypt for free SSL certificates
- Enforce HTTPS redirects
- Set HSTS headers

### 4. Database Encryption

```bash
# Encrypt SQLite database
npm install sqlcipher
```

### 5. Environment Variables

- Never commit `.env` files
- Use secrets management (AWS Secrets Manager, HashiCorp Vault)
- Rotate API keys regularly

### 6. Input Validation

```javascript
import { body, validationResult } from 'express-validator';

app.post('/api/chat', [
  body('conversationId').isUUID(),
  body('userId').isString().trim(),
  body('message').isString().trim().isLength({ min: 1, max: 5000 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  // Process request
});
```

---

## Monitoring & Logging

### Application Monitoring

```bash
npm install pm2 pm2-logrotate
pm2 start src/main.js --name "nsfw-chatbot"
pm2 save
pm2 startup
```

### Log Aggregation

```bash
# Using ELK Stack or similar
npm install winston winston-elasticsearch
```

### Performance Monitoring

```bash
npm install newrelic
```

---

## Backup & Recovery

### Database Backups

```bash
# Automated daily backup
0 2 * * * cp /var/lib/nsfw-chatbot/conversations.db /backups/conversations-$(date +\%Y\%m\%d).db
```

### Restore from Backup

```bash
cp /backups/conversations-20240115.db /var/lib/nsfw-chatbot/conversations.db
systemctl restart nsfw-chatbot
```

---

## Scaling Considerations

### Horizontal Scaling

1. **Load Balancer**: Use Nginx or AWS ALB
2. **API Instances**: Run multiple backend instances
3. **Database**: Migrate to PostgreSQL for multi-instance support
4. **Cache**: Add Redis for session management

### Vertical Scaling

1. Increase VPS resources (CPU, RAM)
2. Use larger GPU for Ollama
3. Optimize model quantization
4. Implement caching layers

---

## Troubleshooting

### Ollama Connection Issues

```bash
# Check if Ollama is running
curl http://ollama:11434/api/tags

# Check logs
docker logs nsfw-ollama
```

### Database Errors

```bash
# Check database integrity
sqlite3 conversations.db "PRAGMA integrity_check;"

# Reset database
rm conversations.db
# Restart API
```

### Memory Issues

```bash
# Monitor memory usage
docker stats

# Reduce model size or increase instance resources
```

### WebSocket Connection Issues

```bash
# Check WebSocket support
curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" \
  http://localhost:8000/ws/chat
```

---

## Maintenance

### Regular Tasks

- [ ] Monitor disk usage
- [ ] Check error logs
- [ ] Update dependencies monthly
- [ ] Backup database weekly
- [ ] Review security patches
- [ ] Test disaster recovery

### Update Procedure

```bash
# Pull latest code
git pull origin main

# Update dependencies
npm install

# Run tests
npm test

# Restart services
systemctl restart nsfw-chatbot
```

---

## Cost Estimation

### Monthly Costs (Hybrid Deployment)

| Component | Provider | Cost |
|-----------|----------|------|
| Frontend | Vercel | Free-$20 |
| API | DigitalOcean | $5-20 |
| Ollama GPU | Vast.ai | $50-150 |
| Domain | Namecheap | $1-10 |
| **Total** | | **$56-200** |

### Cost Optimization

- Use smaller models (7B vs 13B)
- Spot instances for GPU (Vast.ai, Lambda Labs)
- Cache responses when possible
- Implement request batching
