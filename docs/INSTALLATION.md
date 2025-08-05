# Installation Guide

## Prerequisites

### Required

- **Node.js 16+** - JavaScript runtime
- **Home Assistant** - Smart home platform with WebSocket API enabled
- **Network Access** - AI Lights Controller must be able to reach your Home Assistant instance

### Recommended

- **Ollama** - Local AI service for intelligent lighting decisions
- **Docker** - For containerized deployment
- **WLED/Philips Hue Lights** - For full color control features

## Installation Methods

### Method 1: Direct Installation (Recommended for Development)

#### 1. Clone the Repository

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
npm run setup
```

This creates a `.env` file from the template. Edit it with your settings:

```bash
# Home Assistant Configuration
HA_URL=http://your-home-assistant-ip:8123
HA_TOKEN=your-long-lived-access-token

# AI Service Configuration  
OLLAMA_URL=http://localhost:11434

# Server Configuration
PORT=3000
```

#### 4. Configure Rooms and Lights

Edit `src/config/rooms.json` to match your Home Assistant setup:

```json
{
  "global_sensors": {
    "weather": "weather.your_weather_entity",
    "holidays": "calendar.your_calendar_entity"
  },
  "rooms": {
    "living_room": {
      "name": "Living Room",
      "lights": [
        "light.your_light_1",
        "light.your_light_2"
      ]
    }
  }
}
```

#### 5. Install AI Models (Optional)

```bash
chmod +x scripts/install-models.sh
./scripts/install-models.sh
```

#### 6. Start the Application

```bash
# Web interface
npm start

# Command line interface
npm run cli -- --help
```

### Method 2: Docker Installation

#### 1. Using Docker Compose (Recommended)

```bash
git clone https://github.com/daverigby/ai-lights-controller.git
cd ai-lights-controller

# Copy and edit environment file
cp env.template .env
# Edit .env with your settings

# Start with Ollama included
docker-compose up -d
```

#### 2. Docker Only

```bash
# Build image
docker build -t ai-lights-controller .

# Run container
docker run -d \
  --name ai-lights-controller \
  -p 3000:3000 \
  -v $(pwd)/src/config:/app/src/config:ro \
  --env-file .env \
  ai-lights-controller
```

### Method 3: Home Assistant Add-on (Coming Soon)

Integration as a Home Assistant add-on is planned for future releases.

## Configuration

### Home Assistant Setup

#### 1. Create Long-Lived Access Token

1. Go to your Home Assistant profile
2. Scroll to "Long-Lived Access Tokens"
3. Click "Create Token"
4. Name it "AI Lights Controller"
5. Copy the token to your `.env` file

#### 2. Enable WebSocket API

WebSocket API is enabled by default in Home Assistant. Ensure your instance is accessible from the AI Lights Controller.

#### 3. Verify Light Entities

List your light entities in Home Assistant Developer Tools → States, and add them to `src/config/rooms.json`.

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

### 1. Test WebSocket Connection

```bash
npm run test:websocket
```

Expected output:
```
🧪 Testing Home Assistant WebSocket Integration...
✅ WebSocket connection successful
✅ Authentication successful  
✅ State subscriptions active
📊 Monitoring 29 of 1890 entities (98.5% efficiency)
```

### 2. Test Web Interface

Open http://localhost:3000 in your browser. You should see:

- Status bar with weather, time, work hours
- Room cards with light controls
- Real-time WebSocket status

### 3. Test CLI Interface

```bash
npm run cli -- --list
```

Should display your configured rooms and lights.

### 4. Test AI Integration

```bash
npm run cli -- daves_office
```

Should apply AI-chosen lighting based on current conditions.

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
