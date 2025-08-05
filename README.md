# AI Lights Controller

An intelligent room-based lighting system with a modern web interface that uses AI (Ollama) to make smart lighting decisions based on time, weather, temperature, and room-specific context. Features comprehensive room management, individual light control, real-time configuration editing, and Docker support for easy deployment.

## Features

### 🌐 **Web Interface**
- **Modern Glass-morphism Design**: Beautiful, responsive web interface with real-time updates
- **Real-time Control**: Live room status and instant light control via WebSocket connections
- **Individual Light Control**: Click any light circle for precise color/brightness control
- **Settings Modal**: Comprehensive settings interface with tabbed organization
- **Mobile Responsive**: Works seamlessly on desktop and mobile devices
- **Debug Console**: Real-time debugging and system status monitoring

### 🏠 **Room Management**
- **Visual Room Cards**: See all rooms with live light status indicators
- **Dynamic Configuration**: Add, edit, and remove rooms through the web interface
- **Entity Discovery**: Auto-discover lights and sensors from Home Assistant
- **Autocomplete**: Smart suggestions when adding lights and sensors
- **Real-time Updates**: Changes persist immediately to configuration files

### 🤖 **AI Decision Making**
- **Intelligent Mood Selection**: Uses Ollama AI models for smart lighting decisions
- **Context Awareness**: Considers weather, time, holidays, and room-specific rules
- **Configurable Logic**: Customize AI behavior through web interface
- **Enhanced Logging**: Detailed decision explanations and reasoning

### 💡 **Lighting Control**
- **13 Predefined Moods**: From energizing morning light to cozy evening ambiance
- **Color Palette Generation**: Random harmonious color schemes
- **Individual Light Control**: Precise control over each light's color and brightness
- **Mood Mapping**: Weather-to-mood and time-to-mood intelligent mapping
- **Global Controls**: Turn all lights on/off with one click

### ⚙️ **Configuration Management**
- **Web-based Settings**: Edit all configuration through intuitive modal interface
- **Tabbed Organization**: Automation, Moods, Rooms, and Global settings
- **Room Preferences**: Override default behavior for specific rooms
- **Weather & Time Mapping**: Configure mood responses to conditions
- **Global Sensors**: Configure temperature, humidity, motion, and occupancy sensors
- **Persistent Storage**: All changes saved immediately to JSON files

### 🔗 **Home Assistant Integration**
- **WebSocket Connection**: Real-time bidirectional communication with Home Assistant
- **Full API Integration**: Complete integration with Home Assistant entities
- **Auto-Discovery**: Automatically discover and import rooms from HA
- **Entity Management**: Add/remove lights and sensors through web interface
- **Real-time Status**: Live updates from Home Assistant state changes

### 🐳 **Docker Support**
- **Production Ready**: Multi-stage Docker builds for optimal performance
- **Development Mode**: Docker Compose setup for easy development
- **Volume Mounting**: Persistent data and live code reloading
- **Health Checks**: Built-in container health monitoring
- **Isolated Environment**: Consistent deployment across different systems

## Quick Start

### Option 1: Docker (Recommended)

1. **Clone and Setup**:
   ```bash
   git clone <repository-url>
   cd ai-lights
   cp env.template .env
   # Edit .env with your Home Assistant URL and token
   ```

2. **Run with Docker**:
   ```bash
   # Production mode
   docker-compose up
   
   # Development mode (with live reloading)
   docker-compose -f docker-compose.dev.yml up
   ```

3. **Access**: Open `http://localhost:3000`

### Option 2: Node.js Direct

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Configure Environment**:
   ```bash
   npm run setup
   # Edit .env with your actual values
   ```

3. **Start the Server**:
   ```bash
   npm start
   ```

## Environment Configuration

Create a `.env` file in the project root with the following variables:

```env
# Home Assistant Configuration
HA_URL=http://your-home-assistant-ip:8123
HA_TOKEN=your_home_assistant_long_lived_access_token

# Ollama Configuration (for AI features)
OLLAMA_URL=http://your-ollama-server-ip:11434

# Server Configuration
PORT=3000
```

### Required Variables

- **`HA_URL`**: Your Home Assistant instance URL (e.g., `http://192.168.1.100:8123`)
- **`HA_TOKEN`**: Long-lived access token from Home Assistant

### Optional Variables

- **`OLLAMA_URL`**: Ollama server URL (defaults to `http://localhost:11434`)
- **`PORT`**: Web server port (defaults to `3000`)

## Available Scripts

```bash
# Core Operations
npm start                # Start production server
npm run dev             # Start development server
npm run cli             # Run CLI interface
npm run setup           # Create .env from template

# Docker Operations
npm run docker:build    # Build Docker image
npm run docker:run      # Run with Docker Compose

# Utility Scripts
npm run help            # Show CLI help
npm run list            # List available rooms
npm run ha-rooms        # Import rooms from Home Assistant
npm run moods           # List available moods
npm test                # Run WebSocket tests
```

## Docker Deployment

### Production Deployment

```bash
# Build and run production container
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Development Setup

```bash
# Run development container with live reloading
docker-compose -f docker-compose.dev.yml up

# Rebuild after major changes
docker-compose -f docker-compose.dev.yml down
docker-compose -f docker-compose.dev.yml build --no-cache
docker-compose -f docker-compose.dev.yml up
```

### Docker Features

- **Multi-stage builds** for optimized production images
- **Non-root user** for enhanced security
- **Health checks** for container monitoring
- **Volume mounts** for persistent data and development
- **Debug port** exposed in development mode (9229)
- **Automatic restarts** with `unless-stopped` policy

## Environment Configuration

Create a `.env` file in the project root with the following variables:

```env
# Home Assistant Configuration
HA_URL=http://your-home-assistant-ip:8123
HA_TOKEN=your_home_assistant_long_lived_access_token

# Ollama Configuration (for AI features)
OLLAMA_URL=http://your-ollama-server-ip:11434

# Server Configuration
PORT=3000
```

### Required Variables

- **`HA_URL`**: Your Home Assistant instance URL (e.g., `http://192.168.1.100:8123`)
- **`HA_TOKEN`**: Long-lived access token from Home Assistant

### Optional Variables

- **`OLLAMA_URL`**: Ollama server URL (defaults to `http://localhost:11434`)
- **`PORT`**: Web server port (defaults to `3000`)

### Security Notes

- The `.env` file contains sensitive information and is ignored by git
- Never commit your actual `.env` file to version control
- Use `env.template` as a reference for required variables
- Generate a new Home Assistant token if compromised

## First Time Setup

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd ai-lights
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Setup environment**:
   ```bash
   npm run setup
   # This creates .env from env.template
   # Edit .env with your actual Home Assistant URL and token
   ```

4. **Start the application**:
   ```bash
   npm run web
   ```

## Contributing and Committing

Before committing changes:

- ✅ Ensure `.env` is in `.gitignore` (already included)
- ✅ Never commit actual `.env` files
- ✅ Use `env.template` for documenting required variables
- ✅ Test that the application works with environment variables
- ✅ Update documentation if adding new environment variables

## Usage

### Web Interface (Recommended)
The web interface provides the most intuitive way to manage your lighting system:

1. **Main Dashboard**: View all rooms with live status indicators and individual light controls
2. **Room Control**: Click room cards to control all lights in a room or set specific moods
3. **Individual Light Control**: Click any light circle to adjust color and brightness precisely
4. **Global Actions**: Use header buttons for system-wide light control
5. **Settings Configuration**: Click the settings button to access the comprehensive settings modal with:
   - **Automation Tab**: Configure weather-to-mood and time-to-mood mappings
   - **Moods Tab**: View and understand all available lighting moods
   - **Rooms Tab**: Add, edit, and configure room settings and entity assignments
   - **Global Tab**: Configure system-wide sensors and global settings

### Command Line Interface
For automation and scripting, use the CLI:

```bash
# Control a specific room
npm run cli -- -r "Living Room"

# Control all rooms
npm run cli

# Set a specific mood for a room
npm run cli -- -r "Bedroom" -m "calm"

# Generate random color palette for a room
npm run cli -- -r "Living Room" -p

# List available rooms and moods
npm run list
npm run moods
```

## Configuration

### Data Files
All configuration is stored in JSON files in the `data/` directory:

- **`data/rooms.json`**: Room definitions, lights, and sensors
- **`data/moods.json`**: Mood definitions and mappings
- **`data/settings.json`**: Global settings and sensor configurations

### Room Configuration (`data/rooms.json`)
```json
{
  "Living Room": {
    "lights": ["light.living_room_1", "light.living_room_2"],
    "sensors": ["sensor.living_room_temperature"],
    "preferences": {
      "weather_mood_mapping": {
        "sunny": "energize",
        "rainy": "cozy"
      },
      "time_mood_mapping": {
        "morning": "bright",
        "evening": "calm"
      }
    }
  }
}
```

### Settings Configuration (`data/settings.json`)
```json
{
  "global_sensors": {
    "weather": "weather.home",
    "holidays": "calendar.holidays",
    "temperature": "sensor.main_temperature",
    "humidity": "sensor.main_humidity",
    "motion": "binary_sensor.main_motion",
    "occupancy": "binary_sensor.main_occupancy"
  },
  "weather_to_mood": {
    "sunny": "energize",
    "clear": "bright",
    "cloudy": "cozy",
    "rainy": "vibe"
  },
  "time_to_mood": {
    "morning": "energize",
    "afternoon": "bright",
    "evening": "cozy",
    "night": "calm"
  }
}
```

### Mood Definitions (`data/moods.json`)
Comprehensive mood system with 13 predefined moods:

- **off**: All lights off
- **bright**: Full brightness, clean white light (6500K, 90-100% brightness)
- **energize**: Vibrant morning energy with warm whites and blues (3500-5000K, 80-95%)
- **mellow**: Soft, gentle lighting (2700-3500K, 40-70%)
- **cozy**: Warm, intimate lighting (2200-3000K, 30-60%)
- **vibe**: Moody atmospheric lighting with deep colors (2000-2700K, 45-75%)
- **calm**: Peaceful, serene lighting (2200-3000K, 20-45%)
- **focus**: Balanced lighting for concentration (3500-4500K, 60-85%)
- **mystery**: Dark, atmospheric with deep purples and blues (2000-2500K, 35-65%)
- **winter**: Cool, crisp lighting (4000-6000K, 50-80%)
- **dynamic**: Varied, cycling lighting with multiple colors (2500-5000K, 40-80%)
- **dramatic**: High contrast, bold lighting (2000-4000K, 60-100%)
- **midnight**: Deep, rich colors for late night (1800-2400K, 40-70%)

## API Endpoints

The web server provides a comprehensive REST API and WebSocket connection:

### WebSocket Connection
- Real-time bidirectional communication on port 3000
- Live Home Assistant entity state updates
- Instant configuration changes and system status

### Room Control
- `GET /api/rooms` - Get all rooms with current status
- `POST /api/room/:roomName` - Control specific room
- `POST /api/mood/:roomName` - Set mood for room
- `POST /api/random-colors/:roomName` - Generate random color palette

### Global Control
- `POST /api/all-lights/on` - Turn all lights on
- `POST /api/all-lights/off` - Turn all lights off

### Individual Light Control
- `GET /api/light/:entityId` - Get light status
- `POST /api/light/:entityId` - Control individual light with color/brightness

### Configuration Management
- `GET /api/settings` - Get current settings configuration
- `POST /api/settings` - Update settings configuration
- `PUT /api/settings/global` - Update global sensor settings
- `GET /api/moods` - Get all available moods
- `GET /api/moods/config` - Get complete mood configuration including mappings

### Entity Discovery & Management  
- `GET /api/discover-entities` - Discover available Home Assistant entities
- `GET /api/rooms-config` - Get room configuration
- `POST /api/rooms-config` - Update room configuration

## System Requirements

### Minimum Requirements
- **Node.js**: v16.0.0 or higher
- **npm**: v8.0.0 or higher  
- **Home Assistant**: Any recent version with REST API enabled
- **Memory**: 256MB RAM minimum
- **Storage**: 100MB free space

### Recommended Setup
- **Node.js**: v18+ (LTS)
- **Docker**: For containerized deployment
- **Ollama**: For AI decision-making features
- **Memory**: 512MB+ RAM for optimal performance
- **Network**: Stable connection to Home Assistant instance

### Docker Requirements
- **Docker**: v20.10+ 
- **Docker Compose**: v2.0+
- **Available Ports**: 3000 (web interface), 9229 (debug in dev mode)

## Dependencies

### Core Dependencies
- **express**: ^4.21.2 - Web framework and API server
- **axios**: ^1.6.0 - HTTP client for Home Assistant API calls
- **ws**: ^8.18.3 - WebSocket connections to Home Assistant
- **socket.io**: ^4.8.1 - Real-time web client communication
- **dotenv**: ^17.2.1 - Environment variable management

### External Services
- **Home Assistant**: Smart home platform with REST API and WebSocket
- **Ollama**: Optional local AI service for intelligent mood selection

## Home Assistant Setup

### 1. Generate Long-lived Access Token
1. Go to your Home Assistant web interface
2. Navigate to **Profile** → **Security** → **Long-lived Access Tokens**
3. Click **"Create Token"**
4. Give it a name like "AI Lights Controller"
5. Copy the generated token to your `.env` file

### 2. Verify API Access
Ensure your Home Assistant instance allows API access:
- REST API is enabled by default
- WebSocket API is available on the same port
- Token has sufficient permissions for light control

### 3. Entity Discovery
The system can automatically discover your entities:
- Use the **"Discover Entities"** button in the web interface
- Automatically imports rooms and associated lights/sensors
- Supports both individual lights and light groups

## AI Configuration (Optional)

The system supports intelligent mood selection using Ollama:

### Ollama Setup
1. **Install Ollama**: Download from [ollama.ai](https://ollama.ai)
2. **Install Models**: 
   ```bash
   ollama pull phi3:mini      # Primary model (recommended)
   ollama pull llama3.2:1b    # Fallback model
   ```
3. **Configure URL**: Set `OLLAMA_URL` in your `.env` file

### AI Features
- **Smart Mood Selection**: Context-aware lighting decisions
- **Fallback Models**: Multiple model support for reliability  
- **Timeout Handling**: Graceful degradation if AI is unavailable
- **Decision Logging**: Detailed explanations for AI choices

**Note**: AI features are optional. The system works fully without Ollama using the configured mood mappings.

## Troubleshooting

### Common Issues

1. **Connection to Home Assistant Failed**:
   ```bash
   # Check your configuration
   - Verify HA_URL in .env file (include http:// or https://)
   - Confirm HA_TOKEN is valid and not expired
   - Test network connectivity to Home Assistant
   - Ensure Home Assistant API is accessible
   ```

2. **Docker Container Won't Start**:
   ```bash
   # Check Docker logs
   docker-compose logs -f
   
   # Common fixes:
   - Ensure .env file exists and has correct values
   - Check if port 3000 is already in use
   - Verify Docker has access to the project directory
   ```

3. **Settings Not Saving**:
   ```bash
   # Verify file permissions
   - Check that data/ directory is writable
   - Ensure JSON files are not corrupted
   - Look for write errors in browser console
   ```

4. **Moods Not Loading in Settings**:
   ```bash
   # Debug steps:
   - Check browser developer console for errors
   - Verify /api/moods endpoint responds correctly
   - Ensure data/moods.json file exists and is valid JSON
   - Restart the application/container
   ```

5. **AI Timeout Errors** (if using Ollama):
   ```bash
   # Ollama troubleshooting:
   - Check if Ollama service is running: ollama list
   - Verify OLLAMA_URL in .env file
   - Test model availability: ollama run phi3:mini
   - Adjust timeout settings in web interface
   ```

### Performance Optimization

- **Docker**: Use production Docker Compose for better performance
- **AI Models**: Use `phi3:mini` for fastest responses
- **WebSocket**: Reduce update frequency for slower networks
- **Browser**: Enable hardware acceleration for smoother animations

### Debug Mode

Enable detailed logging by:
1. Setting `NODE_ENV=development` in your environment
2. Using the debug console in the web interface
3. Checking browser developer tools for detailed logs
4. Monitoring Docker container logs for server-side debugging

## Development

### Local Development Setup

1. **Clone Repository**:
   ```bash
   git clone <repository-url>
   cd ai-lights-controller
   ```

2. **Environment Setup**:
   ```bash
   npm run setup
   # Edit .env with your values
   ```

3. **Development Mode**:
   ```bash
   # Option 1: Node.js directly
   npm run dev
   
   # Option 2: Docker development mode
   docker-compose -f docker-compose.dev.yml up
   ```

### Making Changes

- **Frontend**: Edit files in `public/` directory
- **Backend**: Modify `server.js` or files in `src/` directory  
- **Configuration**: Update templates in `src/config/defaults/`
- **Documentation**: Update relevant `.md` files

### Testing

```bash
# Test WebSocket connections
npm test

# Test CLI functionality
npm run cli -- --help

# Test Docker build
npm run docker:build
```

## Contributing

This project welcomes contributions! Key areas for enhancement:

- **UI/UX Improvements**: Enhanced mobile interface, new themes
- **Additional Moods**: New lighting presets and color schemes  
- **Smart Features**: Advanced scheduling, presence detection
- **Integrations**: Voice assistants, additional smart home platforms
- **Performance**: Optimization for larger installations
- **Documentation**: Examples, tutorials, troubleshooting guides

### Development Guidelines

1. Follow existing code style and patterns
2. Test changes with both Node.js and Docker setups
3. Update documentation for new features
4. Ensure backward compatibility with existing configurations
5. Add appropriate error handling and logging

## Security Notes

- **Environment Files**: Never commit `.env` files to version control
- **Access Tokens**: Rotate Home Assistant tokens periodically
- **Docker Security**: Container runs as non-root user by default
- **Network Access**: Limit access to trusted networks when possible
- **HTTPS**: Use HTTPS for Home Assistant connections when available

## License

MIT License - feel free to modify and distribute as needed. See LICENSE file for full details.
