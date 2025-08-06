const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

// Load configuration
const { HA_URL, HEADERS, ROOMS_CONFIG, MOODS_CONFIG, SETTINGS_CONFIG, OLLAMA_URL } = require('../src/config/config');
const ConfigurationManager = require('../src/config/ConfigurationManager');

// Services
const WebSocketService = require('./services/websocket-service');
const RoomsService = require('./services/rooms-service');

// Routes
const roomsRoutes = require('./routes/rooms');
const moodsRoutes = require('./routes/moods');
const lightsRoutes = require('./routes/lights');
const settingsRoutes = require('./routes/settings');
const statusRoutes = require('./routes/status');
const entitiesRoutes = require('./routes/entities');
const websocketRoutes = require('./routes/websocket');
const cameraRoutes = require('./routes/camera');

// Initialize configuration manager
const configManager = new ConfigurationManager();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Initialize services
const webSocketService = new WebSocketService();
const roomsService = new RoomsService();

// Make services available to routes
app.locals.webSocketService = webSocketService;
app.locals.roomsService = roomsService;
app.locals.configManager = configManager;
app.locals.io = io;

// Initialize WebSocket connection to Home Assistant
console.log('🚀 Starting Home Assistant WebSocket connection...');
webSocketService.connect();

// WebSocket event handlers
webSocketService.on('authenticated', () => {
    console.log('✅ Home Assistant WebSocket authenticated successfully');
    // Broadcast health update to connected clients
    io.emit('websocket_health', webSocketService.getHealthStatus());
});

webSocketService.on('state_changed', (data) => {
    console.log(`🔄 Entity ${data.entity_id} changed: ${data.old_state?.state} → ${data.new_state.state}`);
    
    // Broadcast real-time updates to all connected frontend clients
    io.emit('entity_state_changed', {
        entity_id: data.entity_id,
        new_state: data.new_state,
        old_state: data.old_state,
        timestamp: new Date().toISOString()
    });
});

webSocketService.on('monitored_entities_updated', (updateInfo) => {
    console.log(`📡 Monitored entities updated: +${updateInfo.added.length} -${updateInfo.removed.length} (Total: ${updateInfo.total})`);
    io.emit('entities_updated', updateInfo);
});

webSocketService.on('auth_failed', () => {
    console.error('❌ Home Assistant WebSocket authentication failed');
});

webSocketService.on('max_reconnects_reached', () => {
    console.error('❌ Home Assistant WebSocket max reconnection attempts reached');
});

webSocketService.on('states_loaded', () => {
    io.emit('websocket_health', webSocketService.getHealthStatus());
    io.emit('rooms_data', Object.fromEntries(webSocketService.getAllEntityStates()));
});

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log(`🔌 Frontend client connected: ${socket.id}`);
    
    // Send initial data to newly connected client
    socket.emit('websocket_health', webSocketService.getHealthStatus());
    socket.emit('rooms_data', Object.fromEntries(webSocketService.getAllEntityStates()));
    
    // Handle client requests for real-time data
    socket.on('request_room_states', () => {
        socket.emit('rooms_data', Object.fromEntries(webSocketService.getAllEntityStates()));
    });
    
    socket.on('request_websocket_health', () => {
        socket.emit('websocket_health', webSocketService.getHealthStatus());
    });
    
    socket.on('disconnect', () => {
        console.log(`🔌 Frontend client disconnected: ${socket.id}`);
    });
});

// API Routes
app.use('/api/rooms', roomsRoutes);
app.use('/api/moods', moodsRoutes);
app.use('/api/lights', lightsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/status', statusRoutes);
app.use('/api/entities', entitiesRoutes);
app.use('/api/websocket', websocketRoutes);
app.use('/api/camera', cameraRoutes);

// Backward compatibility endpoint for entity discovery (frontend expects this at root API level)
app.get('/api/discover-entities', async (req, res) => {
    try {
        const { HA_URL, HA_TOKEN } = require('../src/config/config');
        
        const response = await fetch(`${HA_URL}/api/states`, {
            headers: {
                'Authorization': `Bearer ${HA_TOKEN}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const entities = await response.json();
        
        const lights = entities
            .filter(entity => entity.entity_id.startsWith('light.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes.friendly_name || entity.entity_id,
                friendly_name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                type: 'light'
            }));
            
        const sensors = entities
            .filter(entity => entity.entity_id.startsWith('sensor.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes.friendly_name || entity.entity_id,
                friendly_name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                unit: entity.attributes.unit_of_measurement,
                device_class: entity.attributes.device_class,
                type: 'sensor'
            }));

        const weather = entities
            .filter(entity => entity.entity_id.startsWith('weather.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes.friendly_name || entity.entity_id,
                friendly_name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                type: 'weather'
            }));

        const calendars = entities
            .filter(entity => entity.entity_id.startsWith('calendar.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes.friendly_name || entity.entity_id,
                friendly_name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                type: 'calendar'
            }));

        const binary_sensors = entities
            .filter(entity => entity.entity_id.startsWith('binary_sensor.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes.friendly_name || entity.entity_id,
                friendly_name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                device_class: entity.attributes.device_class,
                type: 'binary_sensor'
            }));

        const cameras = entities
            .filter(entity => entity.entity_id.startsWith('camera.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes.friendly_name || entity.entity_id,
                friendly_name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                type: 'camera'
            }));

        // Additional categorizations for frontend
        const temperature = sensors.filter(s => 
            s.device_class === 'temperature' || 
            s.unit === '°C' || s.unit === '°F' ||
            s.entity_id.includes('temperature')
        );
        
        const humidity = sensors.filter(s => 
            s.device_class === 'humidity' || 
            s.unit === '%' ||
            s.entity_id.includes('humidity')
        );
        
        const motion = binary_sensors.filter(s => 
            s.device_class === 'motion' ||
            s.entity_id.includes('motion')
        );

        // Combine all entities for convenience
        const allEntities = [...lights, ...sensors, ...weather, ...calendars, ...binary_sensors, ...cameras];
        
        console.log(`🔍 Discovered ${lights.length} lights, ${sensors.length} sensors, ${weather.length} weather, ${calendars.length} calendars, ${binary_sensors.length} binary_sensors, ${cameras.length} cameras`);
        
        res.json({ 
            success: true, 
            lights: lights,
            sensors: sensors,
            weather: weather,
            calendars: calendars,
            binary_sensors: binary_sensors,
            cameras: cameras,
            temperature: temperature,
            humidity: humidity,
            motion: motion,
            all: allEntities
        });
    } catch (error) {
        console.error('❌ Entity discovery error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get available AI models from Ollama (frontend compatibility)
app.get('/api/ai/models', async (req, res) => {
    try {
        const { OLLAMA_URL } = require('../src/config/config');
        console.log(`🤖 Fetching available models from Ollama at ${OLLAMA_URL}`);
        
        const response = await fetch(`${OLLAMA_URL}/api/tags`, {
            signal: AbortSignal.timeout(5000) // 5 second timeout
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        
        if (data && data.models) {
            const models = data.models.map(model => ({
                name: model.name,
                display_name: model.name,
                size: model.size,
                modified_at: model.modified_at
            }));
            
            console.log(`✅ Found ${models.length} available models:`, models.map(m => m.name));
            res.json({
                success: true,
                models: models,
                count: models.length
            });
        } else {
            console.log('⚠️ No models found in Ollama response');
            res.json({
                success: true,
                models: [],
                count: 0
            });
        }
        
    } catch (error) {
        console.error('❌ Error fetching models from Ollama:', error.message);
        
        // Provide fallback models if Ollama is unavailable
        const fallbackModels = [
            { name: 'phi3:mini', display_name: 'Phi 3 Mini (Recommended)' },
            { name: 'llama3.2:1b', display_name: 'Llama 3.2 1B' },
            { name: 'llama2', display_name: 'Llama 2' },
            { name: 'mistral', display_name: 'Mistral' }
        ];
        
        res.json({
            success: false,
            error: error.message,
            models: fallbackModels,
            count: fallbackModels.length,
            fallback: true
        });
    }
});

// Serve the main HTML file
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Graceful shutdown handling
process.on('SIGINT', () => {
    console.log('🛑 Received SIGINT, shutting down gracefully...');
    webSocketService.disconnect();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('🛑 Received SIGTERM, shutting down gracefully...');
    webSocketService.disconnect();
    process.exit(0);
});

server.listen(PORT, () => {
    console.log(`🌐 AI Lights Web App running on http://localhost:${PORT}`);
    console.log(`🏠 Managing ${Object.keys(ROOMS_CONFIG.rooms).length} rooms`);
    console.log(`🎨 ${Object.keys(MOODS_CONFIG.moods).length} moods available`);
    console.log(`💡 Total lights: ${Object.values(ROOMS_CONFIG.rooms).reduce((sum, room) => sum + (room.lights?.length || 0), 0)}`);
    console.log(`🔌 WebSocket connection to Home Assistant will be established...`);
    console.log(`🔗 Socket.IO server ready for real-time frontend connections`);
});

module.exports = app;
