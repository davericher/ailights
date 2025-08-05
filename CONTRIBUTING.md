# Contributing to AI Lights Controller

Thank you for your interest in contributing to AI Lights Controller! This document provides guidelines and information for contributors.

## 🎯 Project Vision

AI Lights Controller aims to provide intelligent, context-aware lighting automation for Home Assistant users, leveraging AI to create dynamic lighting experiences based on weather, time, and user preferences.

## 🚀 Getting Started

### Prerequisites

- **Docker Desktop** (recommended for easiest setup)
- **OR** Node.js 18 or higher (for local development)
- Home Assistant instance with WebSocket API access
- Ollama installed locally (for AI features)

### Development Setup

#### Option 1: Docker Development (Recommended)

1. **Fork and Clone**
   ```bash
   git clone https://github.com/yourusername/ai-lights-controller.git
   cd ai-lights-controller
   ```

2. **Environment Configuration**
   ```bash
   cp env.template .env
   # Edit .env with your Home Assistant details
   ```

3. **Docker Development**
   ```bash
   # Build and run with Docker Compose
   docker-compose -f docker-compose.dev.yml up --build

   # Or use npm scripts
   npm run docker:build
   npm run docker:dev
   ```

#### Option 2: Local Development

1. **Fork and Clone**
   ```bash
   git clone https://github.com/yourusername/ai-lights-controller.git
   cd ai-lights-controller
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   ```bash
   cp env.template .env
   # Edit .env with your Home Assistant details
   ```

4. **Start Development Server**
   ```bash
   npm start
   ```

### Docker vs Local Development

**Docker Development Advantages:**
- Consistent environment across all systems
- Automatic dependency management
- Isolated from host system
- Production-like environment

**Local Development Advantages:**
- Faster hot-reload cycles
- Direct access to debugging tools
- Native performance

## 📝 Code Style Guidelines

### JavaScript Style
- Use ES6+ features where appropriate
- Follow camelCase naming convention
- Add JSDoc comments for functions
- Use async/await for asynchronous operations
- Keep functions focused and single-purpose

### File Organization
```
src/
├── config/          # Configuration files and schemas
├── services/        # External service integrations
├── utils/           # Utility functions and helpers
└── tests/           # Test files
```

### Commit Messages
Follow the conventional commits format:
```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`

Examples:
- `feat: add weather-based mood automation`
- `fix(websocket): handle connection timeouts gracefully`
- `docs: update API documentation`

## 🧪 Testing

### Running Tests

#### Docker Environment
```bash
# Run tests in Docker container
docker-compose -f docker-compose.dev.yml exec app npm test

# Or run specific test suites
docker-compose -f docker-compose.dev.yml exec app npm run test:websocket
docker-compose -f docker-compose.dev.yml exec app npm run test:lighting
```

#### Local Environment
```bash
npm test                    # Run all tests
npm run test:websocket     # Test WebSocket integration
npm run test:lighting      # Test lighting functions
```

### Development Testing
```bash
# Quick API endpoint testing
curl http://localhost:3000/api/moods
curl http://localhost:3000/api/settings

# Check container health
docker-compose -f docker-compose.dev.yml ps
```

### Writing Tests
- Place test files in the `tests/` directory
- Use descriptive test names
- Test both success and error cases
- Mock external dependencies (Home Assistant, Ollama)

## 🐛 Bug Reports

When reporting bugs, please include:

1. **Environment Details**
   - Node.js version
   - Operating system
   - Home Assistant version

2. **Steps to Reproduce**
   - Clear, numbered steps
   - Expected vs actual behavior

3. **Logs and Error Messages**
   - Server logs
   - Browser console errors
   - Network requests (if relevant)

4. **Configuration** (sanitized)
   - Room setup
   - Mood configurations
   - Entity types involved

## ✨ Feature Requests

For new features, please:

1. **Check Existing Issues** - Avoid duplicates
2. **Provide Context** - Explain the use case
3. **Consider Scope** - Keep requests focused
4. **Mockups/Examples** - Visual aids help!

## 🔧 Development Areas

### High Priority
- **Mobile Responsiveness** - Improve mobile UI/UX
- **Performance** - Optimize WebSocket efficiency
- **Documentation** - API docs and user guides
- **Testing** - Increase test coverage

### Medium Priority
- **Integrations** - Additional smart home platforms
- **AI Models** - Support for different AI providers
- **Themes** - Customizable UI themes
- **Accessibility** - WCAG compliance

### Advanced Features
- **Voice Control** - Integration with voice assistants
- **Machine Learning** - Predictive lighting patterns
- **Scheduling** - Advanced time-based automation
- **Analytics** - Usage statistics and insights

## 📚 Architecture Overview

### Deployment Options

#### Docker Deployment (Production)
```
Docker Container
├── Multi-stage build (Alpine Linux)
├── Non-root user security
├── Health checks
└── Volume mounts for data persistence
```

#### Development Environment
```
Docker Compose Development
├── Live code reload (volume mounts)
├── Debug port exposure
├── Environment variable injection
└── Container networking
```

### Core Components

1. **Server (server.js)**
   - Express web server (port 3000)
   - Socket.IO real-time communication
   - REST API endpoints (/api/moods, /api/settings)
   - Static file serving

2. **WebSocket Service**
   - Home Assistant real-time integration
   - Entity state monitoring
   - Efficient filtering (monitors ~30 of 1890 entities)

3. **Vue.js Frontend**
   - Component-based architecture
   - Reactive state management
   - Real-time updates via Socket.IO
   - Responsive design

4. **Configuration System**
   - Environment-based config (.env)
   - JSON-based room/mood definitions (data/settings.json)
   - Runtime settings management

### Data Flow
```
Vue.js Frontend ↔ Socket.IO ↔ Express Server ↔ WebSocket Service ↔ Home Assistant
                                    ↕
                               AI Service (Ollama)
                                    ↕
                              File System (settings.json)
```

### Docker Architecture
```
Host System
├── Docker Container (ai-lights-controller)
│   ├── Node.js Application (port 3000)
│   ├── Static Files (public/)
│   └── Data Volume (data/)
├── Volume Mounts (development)
└── Environment Variables
```

## 🔒 Security Guidelines

- **Never commit sensitive data** (.env files, tokens)
- **Validate all inputs** - Sanitize user data
- **Use environment variables** - For all configuration
- **Audit dependencies** - Keep packages updated

## 📖 Documentation Standards

### Code Documentation
- JSDoc for all public functions
- Inline comments for complex logic
- README updates for new features

### API Documentation
- Document all endpoints
- Include request/response examples
- Note authentication requirements

## 🎉 Recognition

Contributors will be recognized in:
- README.md contributor section
- Release notes for significant contributions
- Special mentions for major features

## ❓ Getting Help

- **Discord**: [Join our community](#) (coming soon)
- **Issues**: Use GitHub issues for questions
- **Discussions**: Use GitHub discussions for general topics

## 📜 Code of Conduct

Be respectful, inclusive, and professional. We're building something amazing together!

---

Happy coding! 🚀✨
