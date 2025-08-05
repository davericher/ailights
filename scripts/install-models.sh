#!/bin/bash
# Ollama Model Setup for AI Lights
# Run this on your Unraid server or in the Ollama container

echo "=== AI Lights - Ollama Model Setup ==="

# Check current models
echo "Current models:"
ollama list

echo ""
echo "Installing lightweight models for AI Lights..."

# Install phi3:mini (3.8GB - much lighter than Mistral)
echo "Installing phi3:mini (3.8GB, very fast)..."
ollama pull phi3:mini

# Install llama3.2:1b (1.3GB - fastest option)
echo "Installing llama3.2:1b (1.3GB, fastest)..."
ollama pull llama3.2:1b

echo ""
echo "✅ Installation complete!"
echo ""
echo "Recommended for AI Lights:"
echo "1. phi3:mini - Good balance of speed and accuracy"
echo "2. llama3.2:1b - Fastest, minimal VRAM usage"
echo "3. mistral - Most accurate but slow (your current model)"
echo ""
echo "The AI Lights system will now try models in this order:"
echo "phi3:mini → llama3.2:1b → mistral"
