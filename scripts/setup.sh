#!/bin/bash

# NSFW AI Companion Chatbot - Setup Script
# This script sets up the development environment

set -e

echo "╔════════════════════════════════════════════════════════════╗"
echo "║   NSFW AI Companion Chatbot - Setup                       ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Check prerequisites
echo "Checking prerequisites..."

if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+"
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed. Please install npm"
    exit 1
fi

echo "✓ Node.js $(node --version)"
echo "✓ npm $(npm --version)"
echo ""

# Setup backend
echo "Setting up backend..."
cd backend

if [ ! -f ".env" ]; then
    echo "Creating .env file..."
    cp .env.example .env
    echo "✓ Created backend/.env"
fi

echo "Installing backend dependencies..."
npm install

echo "✓ Backend setup complete"
cd ..
echo ""

# Setup frontend
echo "Setting up frontend..."
cd frontend

if [ ! -f ".env" ]; then
    echo "Creating .env file..."
    cp .env.example .env
    echo "✓ Created frontend/.env"
fi

echo "Installing frontend dependencies..."
npm install

echo "✓ Frontend setup complete"
cd ..
echo ""

# Create data directory
echo "Creating data directory..."
mkdir -p backend/data
echo "✓ Data directory created"
echo ""

echo "╔════════════════════════════════════════════════════════════╗"
echo "║   Setup Complete!                                         ║"
echo "╠════════════════════════════════════════════════════════════╣"
echo "║                                                            ║"
echo "║   Next steps:                                              ║"
echo "║                                                            ║"
echo "║   1. Install Ollama from https://ollama.ai                ║"
echo "║   2. Run: ollama serve                                    ║"
echo "║   3. In another terminal: ollama pull dolphin-mixtral     ║"
echo "║   4. Run: npm run dev (in backend directory)              ║"
echo "║   5. Run: npm run dev (in frontend directory)             ║"
echo "║   6. Open http://localhost:3000 in your browser           ║"
echo "║                                                            ║"
echo "║   Or use Docker Compose:                                  ║"
echo "║   docker-compose up -d                                    ║"
echo "║                                                            ║"
echo "╚════════════════════════════════════════════════════════════╝"
