# Installation Guide

## Prerequisites

### Required

- **Docker Desktop** (recommended) OR **Node.js 18+** - Container runtime or JavaScript runtime
- **Home Assistant** - Smart home platform with WebSocket API enabled
- **Network Access** - AI Lights Controller must be able to reach your Home Assistant instance

### Recommended

- **Ollama** - Local AI service for intelligent lighting decisions
- **WLED/Philips Hue Lights** - For full color control features

## Installation Methods

### Method 1: Docker Installation (Recommended)

Docker provides the easiest and most consistent installation experience.

#### 1. Clone the Repository

```bash
git clone https://github.com/daverigby/ai-lights-controller.git
cd ai-lights-controller
```

#### 2. Environment Setup

```bash
# Copy environment template
cp env.template .env
```

Edit `.env` with your settings:

```bash
# Home Assistant Configuration
HA_URL=http://your-home-assistant-ip:8123
HA_TOKEN=your-long-lived-access-token

# AI Service Configuration  
OLLAMA_URL=http://localhost:11434

# Server Configuration
PORT=3000
```

#### 3. Docker Compose Deployment

```bash
# Build and start the application
docker-compose up -d --build

# Or use npm scripts
npm run docker:build
npm run docker:run
```

#### 4. Verify Installation

Visit http://localhost:3000 to access the web interface.

### Method 2: Docker Only (Manual)

```bash
# Build image
docker build -t ai-lights-controller .

# Run container
docker run -d \
  --name ai-lights-controller \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  --env-file .env \
  ai-lights-controller
```

### Method 3: Local Development Installation

For development or systems without Docker:

#### 1. Clone Repository

```bash
git clone https://github.com/daverigby/ai-lights-controller.git
cd ai-lights-controller
```

#### 2. Install Dependencies

```bash
npm install
```

#### 3. Environment Setup

```bash
# Copy and edit environment file
cp env.template .env
# Edit .env with your settings
```

#### 4. Start Application

```bash
npm start
```

### Method 3: Home Assistant Add-on (Coming Soon)

Integration as a Home Assistant add-on is planned for future releases.

## Configuration

### Application Configuration

The application stores its configuration in `data/settings.json`. You can configure:

- **Global Settings**: Weather sensors, time ranges, motion sensors
- **Moods**: Custom lighting scenes with colors and brightness
- **Rooms**: Light groupings and their configurations
- **Automation**: Weather-to-mood and time-to-mood mappings

Configuration is managed through the web interface at http://localhost:3000.

### Home Assistant Setup

#### 1. Create Long-Lived Access Token

1. Go to your Home Assistant profile
2. Scroll to "Long-Lived Access Tokens"
3. Click "Create Token"
4. Name it "AI Lights Controller"
5. Copy the token to your `.env` file

#### 2. Enable WebSocket API

WebSocket API is enabled by default in Home Assistant. Ensure your instance is accessible from the AI Lights Controller.

#### 3. Configure Light Entities

Use the web interface Settings modal to configure your rooms and lights. The system will discover available entities from your Home Assistant instance.

### Ollama Setup (Optional but Recommended)

#### 1. Install Ollama

Visit [ollama.ai](https://ollama.ai) and follow installation instructions for your platform.

#### 2. Install Models

```bash
# Install recommended model
ollama pull llama2

# Or use the provided script
./scripts/install-models.sh
```

#### 3. Verify Installation

```bash
curl http://localhost:11434/api/version
```

## Network Configuration

### Firewall Rules

Open these ports if running on a separate machine:

- **3000** - AI Lights Controller web interface
- **11434** - Ollama API (if using AI features)

### Home Assistant Network

Ensure AI Lights Controller can reach Home Assistant:

```bash
# Test connectivity
curl http://your-home-assistant:8123/api/
```

## Verification

### 1. Test Docker Installation

```bash
# Check container status
docker ps

# Check container logs
docker logs ai-lights-controller

# Test API endpoints
curl http://localhost:3000/api/moods
curl http://localhost:3000/api/settings
```

### 2. Test Web Interface

Open http://localhost:3000 in your browser. You should see:

- Status bar with weather, time, work hours
- Room cards with light controls
- Real-time WebSocket connection status
- Settings modal accessible via gear icon

### 3. Test WebSocket Connection

Check the browser console for WebSocket connection messages:
```
Connected to server
WebSocket connection established
```

### 4. Test Settings Configuration

1. Click the gear icon to open Settings
2. Navigate through tabs: Automation, Moods, Rooms, Global
3. Verify that dropdowns populate with your Home Assistant entities
4. Test saving and reloading settings

## Troubleshooting

### Common Issues

#### "Connection to Home Assistant failed"

1. Check HA_URL in `.env` file
2. Verify Home Assistant is running and accessible
3. Test with: `curl http://your-ha-url/api/`

#### "WebSocket authentication failed"

1. Check HA_TOKEN in `.env` file
2. Verify token is valid in HA → Profile → Long-Lived Access Tokens
3. Ensure token has sufficient permissions

#### "No lights found"

1. Check `src/config/rooms.json` light entity names
2. Verify entities exist in HA → Developer Tools → States
3. Ensure entities start with `light.`

#### "AI service unavailable"

1. Check if Ollama is running: `curl http://localhost:11434/api/version`
2. Install models: `ollama pull llama2`
3. Check OLLAMA_URL in `.env` file

#### "Port 3000 already in use"

1. Change PORT in `.env` file
2. Or stop the conflicting service
3. Use `netstat -tulpn | grep 3000` to identify conflicts

### Log Debugging

Enable detailed logging:

```bash
DEBUG=* npm start
```

Check logs in:
- Console output
- `logs/` directory (if configured)
- Docker logs: `docker logs ai-lights-controller`

### Network Debugging

Test connectivity:

```bash
# Test Home Assistant API
curl -H "Authorization: Bearer YOUR_TOKEN" http://your-ha:8123/api/states

# Test WebSocket
wscat -c ws://your-ha:8123/api/websocket

# Test Ollama
curl http://localhost:11434/api/version
```

## Performance Optimization

### WebSocket Efficiency

The system monitors only necessary entities (~30 out of 1890 typical) for 98.5% efficiency improvement.

### Memory Usage

- Typical usage: 50-100MB RAM
- Docker overhead: +20-30MB
- Ollama models: 2-8GB depending on model

### Network Bandwidth

- WebSocket: <1KB/s typical
- REST API: Minimal unless heavily used
- Real-time updates: ~100 bytes per light state change

## Security Considerations

### Network Security

- Run on trusted networks only
- Use HTTPS in production
- Firewall unnecessary ports

### Token Security

- Store tokens in `.env` files only
- Never commit tokens to version control
- Rotate tokens periodically

### Docker Security

- Container runs as non-root user
- Minimal base image (Alpine Linux)
- Read-only configuration mounts

## Next Steps

1. **Customize Rooms** - Edit `src/config/rooms.json` for your setup
2. **Explore Moods** - Try different lighting moods in the web interface
3. **Set up Automation** - Use the API to integrate with other systems
4. **Join Community** - Report issues and contribute improvements

## Getting Help

- **Issues**: [GitHub Issues](https://github.com/daverigby/ai-lights-controller/issues)
- **Documentation**: [Project Wiki](https://github.com/daverigby/ai-lights-controller/wiki)
- **API Reference**: [docs/API.md](./API.md)
