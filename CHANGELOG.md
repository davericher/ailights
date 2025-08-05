# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- 🐳 **Docker Support**
  - Multi-stage Docker builds for production deployment
  - Development Docker Compose configuration with live reloading
  - Health checks and container monitoring
  - Volume mounting for persistent data and development
  - Non-root user security in containers

- ⚙️ **Enhanced Settings Interface** 
  - Comprehensive modal-based settings with tabbed organization
  - Automation tab for weather-to-mood and time-to-mood mapping configuration
  - Moods tab displaying all available lighting moods with descriptions
  - Rooms tab for complete room and entity management
  - Global tab for system-wide sensor configuration
  - Consolidated save functionality eliminating confusing dual save buttons

- 📊 **Improved Configuration Management**
  - Migrated to JSON-based configuration storage in `data/` directory
  - Separation of settings into logical files (rooms.json, moods.json, settings.json)
  - Global sensor configuration for temperature, humidity, motion, and occupancy
  - Enhanced data validation and error handling

- 🛠️ **Development Experience Improvements**
  - Enhanced debugging infrastructure with multi-parameter logging
  - Comprehensive package.json scripts for all operations
  - Docker development workflow with easy restart/rebuild cycles
  - Real-time container logs for debugging

### Fixed
- Settings persistence issues when reopening settings dialog
- Mood dropdown population in automation tab
- Data loading timing issues in Vue.js components
- Props passing between parent and child components
- Server port conflicts through Docker containerization

### Changed
- Unified save button functionality in settings modal
- Improved Vue.js component lifecycle management
- Enhanced error handling and user feedback
- Updated documentation to reflect Docker deployment options

## [1.0.0] - 2025-08-04

### Added
- 🏠 **Smart Home Integration**
  - Home Assistant WebSocket integration with 98.5% efficiency optimization
  - Real-time entity state monitoring (filtering 30 monitored vs 1890 total entities)
  - Automatic light discovery and room mapping
  - WebSocket connection health monitoring and auto-reconnection

- 🤖 **AI-Powered Automation**
  - Integration with Ollama for intelligent lighting decisions
  - Context-aware mood selection based on weather, time, and user preferences
  - 13 predefined lighting moods with comprehensive descriptions
  - Fallback model support (phi3:mini primary, llama3.2:1b backup)

- 🌐 **Web Application**
  - Modern glass-morphism UI design with responsive layout
  - Real-time updates via Socket.IO bidirectional communication
  - Individual light control with precise color and brightness adjustment
  - Room-based lighting management with visual status indicators

- ⚡ **Real-Time Features**
  - WebSocket connection status monitoring with health indicators
  - Live entity state updates from Home Assistant
  - Instant mood application with user feedback
  - Real-time configuration changes across all clients

- 🎨 **Advanced Lighting Control**
  - RGB color control for compatible lights with XY conversion for Hue
  - Brightness adjustment with automatic scaling for dark colors
  - Random harmonious color palette generation
  - 13 mood-based lighting scenes with transition timing

- ⚙️ **Configuration Management**
  - Web-based settings interface with intuitive modal design
  - Dynamic room configuration and entity management
  - Weather-to-mood and time-to-mood mapping configuration
  - Holiday detection and weekend rule handling

- 🔒 **Security & Environment**
  - Environment variable configuration with template system
  - Secure credential management for Home Assistant tokens
  - Comprehensive .gitignore preventing credential leaks
  - Docker security with non-root user execution

- 📱 **User Experience**
  - Responsive design optimized for mobile and desktop
  - Toast notification system for user feedback
  - Loading states and comprehensive error handling
  - Visual indicators for unavailable lights and connection status

- 🛠️ **Developer Experience**
  - CLI interface for direct room and light control
  - Modular architecture with separation of concerns
  - Comprehensive error handling and logging
  - Development-friendly setup scripts and documentation

### Technical Details
- **Backend**: Node.js with Express and Socket.IO for real-time communication
- **Frontend**: Vanilla JavaScript with Vue.js 3 Composition API
- **Integration**: Home Assistant WebSocket API with efficient entity filtering
- **AI**: Ollama local AI integration with timeout handling
- **Real-time**: Socket.IO for bidirectional client-server communication
- **Deployment**: Docker support with multi-stage builds and development mode

### Configuration Structure
- `data/rooms.json` - Room definitions, lights, and sensor assignments
- `data/moods.json` - Comprehensive lighting mood configurations and mappings
- `data/settings.json` - Global sensors and system-wide settings
- `.env` - Environment variables (secure template provided)

### Available Scripts
- `npm start` - Production server startup
- `npm run dev` - Development server with debugging
- `npm run cli` - Command-line interface for automation
- `npm run setup` - Environment initialization from template
- `npm run docker:build` - Build Docker production image
- `npm run docker:run` - Run with Docker Compose
- `npm run list` - List available rooms and moods
- `npm run ha-rooms` - Import rooms from Home Assistant

---

### Legend
- 🏠 Smart Home Features
- 🤖 AI & Automation  
- 🌐 Web Interface
- ⚡ Real-Time Features
- 🎨 Lighting Control
- ⚙️ Configuration
- 🔒 Security
- 📱 User Experience
- 🛠️ Developer Tools
- 🐳 Docker & Deployment
- 📊 Data Management
