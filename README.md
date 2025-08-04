# AI Lights Controller

An intelligent room-based lighting system with a modern web interface that uses AI (Ollama) to make smart lighting decisions based on time, weather, temperature, and room-specific context. Features comprehensive room management, individual light control, and real-time configuration editing.

## Features

### 🌐 **Web Interface**
- **Modern Glass-morphism Design**: Beautiful, responsive web interface
- **Real-time Control**: Live room status and instant light control
- **Individual Light Control**: Click any light circle for precise color/brightness control
- **Modal Interfaces**: Intuitive dialogs for settings and light management
- **Mobile Responsive**: Works seamlessly on desktop and mobile devices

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
- **Web-based Settings**: Edit all configuration through intuitive interface
- **Room Preferences**: Override default behavior for specific rooms
- **Weather Mapping**: Configure mood responses to weather conditions
- **Time-based Rules**: Set different moods for different times of day
- **Persistent Storage**: All changes saved immediately to JSON files

### 🔗 **Home Assistant Integration**
- **Full API Integration**: Complete integration with Home Assistant entities
- **Auto-Discovery**: Automatically discover and import rooms from HA
- **Entity Management**: Add/remove lights and sensors through web interface
- **Real-time Status**: Live updates from Home Assistant state changes

## Quick Start

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Configure Environment**:
   ```bash
   # Copy the environment template
   cp env.template .env
   
   # Edit .env with your actual values
   # Set your Home Assistant URL and long-lived access token
   # Configure Ollama server URL if not running locally
   ```

3. **Start the Web Server**:
   ```bash
   npm run web
   ```

4. **Open Web Interface**:
   - Navigate to `http://localhost:3000`
   - Use the visual interface to configure rooms and control lights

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

1. **Room Management**: View all rooms with live status indicators
2. **Individual Light Control**: Click any light to control color and brightness
3. **Global Actions**: Use buttons to turn all lights on/off or set moods
4. **Configuration**: Click "AI Settings" to configure rooms, moods, and AI behavior
5. **Room Setup**: Use "Configure Rooms" to add/edit rooms and discover entities

### Command Line Interface
For automation and scripting, use the CLI:

```bash
# Control a specific room
node ai.js -r "Living Room"

# Control all rooms
node ai.js

# Set a specific mood for a room
node ai.js -r "Bedroom" -m "sleep"

# Generate random color palette for a room
node ai.js -r "Living Room" -p
```

## Configuration

### Room Configuration (`rooms.json`)
```json
{
  "Living Room": {
    "lights": ["light.living_room_1", "light.living_room_2"],
    "sensors": ["sensor.living_room_temperature"],
    "preferences": {
      "weather_mood_mapping": {
        "sunny": "energetic",
        "rainy": "cozy"
      }
    }
  }
}
```

### Mood Definitions (`moods.json`)
Comprehensive mood system with 13 predefined moods:
- **Morning**: bright, energizing (6500K, 80% brightness)
- **Evening**: warm, relaxing (2700K, 60% brightness)
- **Sleep**: dim, red-tinted (1800K, 10% brightness)
- **Work**: focused, daylight (5500K, 85% brightness)
- **Romantic**: warm, intimate (2200K, 25% brightness)
- **Party**: vibrant, colorful (dynamic colors)
- **Cozy**: soft, amber (2500K, 45% brightness)
- **Reading**: clear, comfortable (4000K, 70% brightness)
- **Relax**: gentle, calming (3000K, 50% brightness)
- **Energetic**: bright, cool (6000K, 90% brightness)
- **Focus**: crisp, alert (5000K, 75% brightness)
- **Calm**: serene, balanced (3500K, 55% brightness)
- **Midnight**: deep, rich purples/blues/reds (20% brightness)

## API Endpoints

The web server provides a comprehensive REST API:

### Room Control
- `GET /api/rooms` - Get all rooms with status
- `POST /api/room/:roomName` - Control specific room
- `POST /api/mood/:roomName` - Set mood for room
- `POST /api/random-colors/:roomName` - Generate random color palette

### Global Control
- `POST /api/all-lights/on` - Turn all lights on
- `POST /api/all-lights/off` - Turn all lights off

### Individual Light Control
- `GET /api/light/:entityId` - Get light status
- `POST /api/light/:entityId` - Control individual light

### Configuration Management
- `GET /api/settings` - Get all configuration
- `POST /api/settings` - Update configuration
- `GET /api/discover-entities` - Discover HA entities
- `GET /api/rooms-config` - Get room configuration
- `POST /api/rooms-config` - Update room configuration

## Dependencies

- **Node.js**: Runtime environment
- **Express**: Web framework for API and static files
- **Axios**: HTTP client for API requests
- **Home Assistant**: Smart home platform with REST API
- **Ollama**: Local AI service with language models

## Home Assistant Setup

1. **Generate Long-lived Access Token**:
   - Go to Profile → Long-lived Access Tokens
   - Create new token and copy to `config.js`

2. **Entity Discovery**:
   - Use the web interface "Discover Entities" button
   - Automatically imports rooms and associated entities
   - Supports both lights and sensors

## AI Configuration

The system uses Ollama with fallback models:
1. **Primary**: `phi3:mini` (fastest, most efficient)
2. **Fallback**: `llama3.2:1b` (backup option)

Configure AI behavior through the web interface:
- Timeout settings for optimal performance
- Model selection and fallback options
- Context and reasoning parameters

## Advanced Features

### Holiday Detection
- Automatic Canadian holiday detection
- Disables work_hours rules on holidays and weekends
- Configurable through room preferences

### Weather Integration
- Weather-to-mood mapping
- Temperature-based brightness adjustments
- Seasonal lighting preferences

### Color Theory
- Harmonious color palette generation
- RGB to XY color space conversion for Hue lights
- Complementary and analogous color schemes

### Enhanced Logging
- Detailed AI decision explanations
- Variable tracking for debugging
- Real-time status monitoring

## Troubleshooting

### Common Issues

1. **AI Timeout Errors**:
   - Check Ollama service status
   - Adjust timeout settings in web interface
   - Verify model availability

2. **Home Assistant Connection**:
   - Verify HA_URL and token in config.js
   - Check network connectivity
   - Ensure token has necessary permissions

3. **Entity Not Found**:
   - Use entity discovery to refresh available entities
   - Check entity_id spelling in configuration
   - Verify entities exist in Home Assistant

4. **Color Rendering Issues**:
   - Some lights may not support full color range
   - Brightness automatically adjusts for dark colors
   - RGB to XY conversion handles Hue light compatibility

### Performance Optimization

- Use `phi3:mini` model for fastest AI responses
- Enable background mode for long-running operations
- Configure appropriate timeouts for your setup
- Use individual light control for precise adjustments

## Contributing

This project welcomes contributions! Areas for enhancement:
- Additional mood definitions
- Enhanced color algorithms
- Mobile app development
- Voice assistant integration
- Advanced scheduling features

## License

MIT License - feel free to modify and distribute as needed.
