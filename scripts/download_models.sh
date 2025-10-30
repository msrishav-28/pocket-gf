#!/bin/bash

# Download Ollama Models
# This script pulls recommended models for the chatbot

set -e

echo "╔════════════════════════════════════════════════════════════╗"
echo "║   Downloading Ollama Models                               ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Check if Ollama is running
echo "Checking if Ollama is running..."
if ! curl -s http://localhost:11434/api/tags > /dev/null; then
    echo "❌ Ollama is not running!"
    echo "Please start Ollama first: ollama serve"
    exit 1
fi

echo "✓ Ollama is running"
echo ""

# Download models
echo "Downloading models..."
echo ""

echo "1. Downloading Dolphin-Mixtral (recommended)..."
ollama pull dolphin-mixtral
echo "✓ Dolphin-Mixtral downloaded"
echo ""

echo "2. Downloading Mistral (lightweight alternative)..."
ollama pull mistral
echo "✓ Mistral downloaded"
echo ""

echo "3. Downloading Neural Chat (fast)..."
ollama pull neural-chat
echo "✓ Neural Chat downloaded"
echo ""

echo "╔════════════════════════════════════════════════════════════╗"
echo "║   Downloads Complete!                                     ║"
echo "╠════════════════════════════════════════════════════════════╣"
echo "║                                                            ║"
echo "║   Available models:                                        ║"
echo "║   - dolphin-mixtral (recommended, ~26GB)                  ║"
echo "║   - mistral (~5GB)                                        ║"
echo "║   - neural-chat (~4GB)                                    ║"
echo "║                                                            ║"
echo "║   Set default model in backend/.env:                      ║"
echo "║   OLLAMA_MODEL=dolphin-mixtral                            ║"
echo "║                                                            ║"
echo "╚════════════════════════════════════════════════════════════╝"
