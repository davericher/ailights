const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');
const axios = require('axios');

// Load configuration
const { HA_URL, HEADERS, ROOMS_CONFIG, MOODS_CONFIG } = require('./src/config/config');
const lightingFunctions = require('./src/utils/lighting-functions');
const haWebSocket = require('./src/services/websocket-service');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Helper function to save rooms.json and refresh WebSocket subscriptions
function saveRoomsAndRefreshSubscriptions() {
    try {
        fs.writeFileSync('./rooms.json', JSON.stringify(ROOMS_CONFIG, null, 2));
        console.log('💾 Rooms configuration saved');
        
        // Refresh monitored entities in WebSocket service
        const hasChanges = haWebSocket.refreshMonitoredEntities();
        if (hasChanges) {
            console.log('🔄 WebSocket subscriptions refreshed');
        }
        
        return true;
    } catch (error) {
        console.error('❌ Error saving rooms configuration:', error);
        return false;
    }
}

const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize WebSocket connection to Home Assistant
console.log('🚀 Starting Home Assistant WebSocket connection...');
haWebSocket.connect();

// WebSocket event handlers
haWebSocket.on('authenticated', () => {
    console.log('✅ Home Assistant WebSocket authenticated successfully');
    // Note: getAllStates() is called automatically by the websocket service
    // Broadcast health update to connected clients
    io.emit('websocket_health', haWebSocket.getHealthStatus());
});

haWebSocket.on('state_changed', (data) => {
    // Broadcast state changes to any connected clients if needed
    // This could be used for Server-Sent Events or WebSocket to frontend
    console.log(`🔄 Entity ${data.entity_id} changed: ${data.old_state?.state} → ${data.new_state.state}`);
    
    // Broadcast real-time updates to all connected frontend clients
    io.emit('entity_state_changed', {
        entity_id: data.entity_id,
        new_state: data.new_state,
        old_state: data.old_state,
        timestamp: new Date().toISOString()
    });
});

haWebSocket.on('monitored_entities_updated', (updateInfo) => {
    console.log(`📡 Monitored entities updated: +${updateInfo.added.length} -${updateInfo.removed.length} (Total: ${updateInfo.total})`);
    
    // Broadcast the entity update to all connected clients
    io.emit('entities_updated', updateInfo);
});

haWebSocket.on('auth_failed', () => {
    console.error('❌ Home Assistant WebSocket authentication failed');
});

haWebSocket.on('max_reconnects_reached', () => {
    console.error('❌ Home Assistant WebSocket max reconnection attempts reached');
});

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log(`🔌 Frontend client connected: ${socket.id}`);
    
    // Send initial data to newly connected client
    socket.emit('websocket_health', haWebSocket.getHealthStatus());
    socket.emit('rooms_data', Object.fromEntries(haWebSocket.getAllEntityStates()));
    
    // Handle client requests for real-time data
    socket.on('request_room_states', () => {
        socket.emit('rooms_data', Object.fromEntries(haWebSocket.getAllEntityStates()));
    });
    
    socket.on('request_websocket_health', () => {
        socket.emit('websocket_health', haWebSocket.getHealthStatus());
    });
    
    socket.on('disconnect', () => {
        console.log(`🔌 Frontend client disconnected: ${socket.id}`);
    });
});

haWebSocket.on('states_loaded', () => {
    io.emit('websocket_health', haWebSocket.getHealthStatus());
    io.emit('rooms_data', Object.fromEntries(haWebSocket.getAllEntityStates()));
});

// WebSocket Health API endpoint
app.get('/api/websocket/health', (req, res) => {
    const health = haWebSocket.getHealthStatus();
    res.json(health);
});

// Real-time entity states API endpoint
app.get('/api/websocket/states', (req, res) => {
    const { type } = req.query;
    let states;
    
    switch (type) {
        case 'lights':
            states = Object.fromEntries(haWebSocket.getLightStates());
            break;
        case 'sensors':
            states = Object.fromEntries(haWebSocket.getSensorStates());
            break;
        default:
            states = Object.fromEntries(haWebSocket.getAllEntityStates());
    }
    
    res.json(states);
});

// Get specific entity state from WebSocket cache
app.get('/api/websocket/entity/:entityId', (req, res) => {
    const { entityId } = req.params;
    const state = haWebSocket.getEntityState(entityId);
    
    if (state) {
        res.json(state);
    } else {
        res.status(404).json({ error: 'Entity not found or not cached' });
    }
});

// API Routes

// Get all rooms and their status
app.get('/api/rooms', async (req, res) => {
    try {
        const roomsWithStatus = {};
        
        for (const [roomKey, roomConfig] of Object.entries(ROOMS_CONFIG.rooms)) {
            const lightStates = [];
            
            // Get current light states - prefer WebSocket cache, fallback to direct API
            for (const lightEntity of roomConfig.lights || []) {
                try {
                    let state;
                    
                    // Try to get state from WebSocket cache first
                    const cachedState = haWebSocket.getEntityState(lightEntity);
                    if (cachedState) {
                        state = cachedState;
                    } else {
                        // Fallback to direct API call
                        state = await lightingFunctions.getState(lightEntity);
                    }
                    
                    lightStates.push({
                        entity: lightEntity,
                        state: state.state,
                        brightness: state.attributes?.brightness,
                        color: state.attributes?.rgb_color || null,
                        cached: !!cachedState
                    });
                } catch (error) {
                    lightStates.push({
                        entity: lightEntity,
                        state: 'unavailable',
                        error: error.message,
                        cached: false
                    });
                }
            }
            
            roomsWithStatus[roomKey] = {
                ...roomConfig,
                lights_status: lightStates,
                light_count: roomConfig.lights?.length || 0,
                lights_on: lightStates.filter(l => l.state === 'on').length
            };
        }
        
        res.json(roomsWithStatus);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get available moods
app.get('/api/moods', (req, res) => {
    res.json(MOODS_CONFIG.moods);
});

// Set mood for a room
app.post('/api/rooms/:roomKey/mood', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { mood } = req.body;
        
        const roomConfig = ROOMS_CONFIG.rooms[roomKey];
        if (!roomConfig) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(400).json({ error: 'Invalid mood' });
        }
        
        const results = await lightingFunctions.controlLightsMood(roomConfig.lights, mood);
        
        res.json({
            success: true,
            room: roomConfig.name,
            mood: mood,
            results: results
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Set random color palette for a room
app.post('/api/rooms/:roomKey/random-colors', async (req, res) => {
    try {
        const { roomKey } = req.params;
        
        const roomConfig = ROOMS_CONFIG.rooms[roomKey];
        if (!roomConfig) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        const result = await lightingFunctions.setRandomColorPalette(roomKey);
        
        res.json({
            success: true,
            room: roomConfig.name,
            baseColor: result.baseColor,
            palette: result.palette,
            results: result.results
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// AI process a room - determine mood and apply
app.post('/api/rooms/:roomKey/ai-process', async (req, res) => {
    console.log(`🤖 AI Processing request for room: ${req.params.roomKey}`);
    
    try {
        const { roomKey } = req.params;
        
        const roomConfig = ROOMS_CONFIG.rooms[roomKey];
        if (!roomConfig) {
            console.log(`❌ Room not found: ${roomKey}`);
            return res.status(404).json({ error: 'Room not found' });
        }
        
        console.log(`📍 Room found: ${roomConfig.name}`);
        
        // Get current conditions
        const weather = await lightingFunctions.getState(ROOMS_CONFIG.global_sensors.weather);
        const timeOfDay = lightingFunctions.getTimeOfDay();
        const isWork = await lightingFunctions.isWorkHours();
        
        console.log(`🌤️  Current conditions:`);
        console.log(`   Weather: ${weather.state}`);
        console.log(`   Time of day: ${timeOfDay}`);
        console.log(`   Work hours: ${isWork}`);
        
        // Determine mood using AI
        console.log(`🧠 Calling determineMood for room: ${roomKey}`);
        const selectedMood = await lightingFunctions.determineMood(roomKey, weather.state, timeOfDay);
        console.log(`🎯 AI determined mood: ${selectedMood}`);
        
        // Create detailed response with reasoning
        const factors = {
            weather: weather.state,
            timeOfDay: timeOfDay,
            workHours: isWork,
            room: roomKey
        };
        
        const reason = `${timeOfDay} time, ${weather.state} weather${isWork ? ', work hours' : ''}`;
        
        const determinedMood = {
            mood: selectedMood,
            reason: reason,
            factors: factors
        };
        
        console.log(`🎯 Enhanced mood decision:`, determinedMood);
        
        // Apply the determined mood
        console.log(`💡 Applying mood "${determinedMood.mood}" to ${roomConfig.lights.length} lights`);
        const results = await lightingFunctions.controlLightsMood(roomConfig.lights, determinedMood.mood);
        console.log(`✅ Light control results:`, results);
        
        const response = {
            success: true,
            room: roomConfig.name,
            mood: determinedMood.mood,
            reason: determinedMood.reason,
            factors: determinedMood.factors,
            results: results
        };
        
        console.log(`📤 Sending response:`, response);
        res.json(response);
    } catch (error) {
        console.error(`💥 AI Processing error:`, error);
        res.status(500).json({ error: error.message });
    }
});

// Get system status
app.get('/api/status', async (req, res) => {
    try {
        const weather = await lightingFunctions.getState(ROOMS_CONFIG.global_sensors.weather);
        const holidays = await lightingFunctions.getState(ROOMS_CONFIG.global_sensors.holidays);
        const timeOfDay = lightingFunctions.getTimeOfDay();
        const workHours = await lightingFunctions.isWorkHours();
        
        res.json({
            weather: weather.state,
            holiday: holidays.state === 'on' ? holidays.attributes?.message || 'Holiday' : null,
            time_of_day: timeOfDay,
            work_hours: workHours,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Turn all lights on/off
app.post('/api/lights/:action', async (req, res) => {
    try {
        const { action } = req.params;
        
        if (action !== 'on' && action !== 'off') {
            return res.status(400).json({ error: 'Action must be "on" or "off"' });
        }
        
        const results = [];
        
        for (const [roomKey, roomConfig] of Object.entries(ROOMS_CONFIG.rooms)) {
            if (roomConfig.lights && roomConfig.lights.length > 0) {
                const roomResults = await lightingFunctions.controlLightsMood(roomConfig.lights, action === 'on' ? 'bright' : 'off');
                results.push({
                    room: roomConfig.name,
                    results: roomResults
                });
            }
        }
        
        res.json({
            success: true,
            action: action,
            results: results
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Individual light control endpoints
// Get individual light state
app.get('/api/lights/:entity/state', async (req, res) => {
    try {
        const { entity } = req.params;
        
        // Try to get state from WebSocket cache first
        const cachedState = haWebSocket.getEntityState(entity);
        if (cachedState) {
            res.json({ ...cachedState, cached: true });
        } else {
            // Fallback to direct API call
            const state = await lightingFunctions.getState(entity);
            res.json({ ...state, cached: false });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Control individual light
app.post('/api/lights/:entity/control', async (req, res) => {
    try {
        const { entity } = req.params;
        const { state, brightness, rgb_color } = req.body;
        
        const data = { entity_id: entity };
        
        if (state === 'on') {
            if (brightness !== undefined) {
                data.brightness = brightness;
            }
            if (rgb_color) {
                data.rgb_color = rgb_color;
            }
        }
        
        const endpoint = state === 'on' ? 'turn_on' : 'turn_off';
        const response = await axios.post(`${HA_URL}/api/services/light/${endpoint}`, data, { headers: HEADERS });
        
        res.json({ 
            success: true, 
            entity: entity,
            state: state,
            settings: { brightness, rgb_color }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Toggle individual light
app.post('/api/lights/:entity/toggle', async (req, res) => {
    try {
        const { entity } = req.params;
        
        const response = await axios.post(`${HA_URL}/api/services/light/toggle`, 
            { entity_id: entity }, 
            { headers: HEADERS }
        );
        
        res.json({ 
            success: true, 
            entity: entity,
            action: 'toggle'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Settings management endpoints
// Get current settings
app.get('/api/settings', (req, res) => {
    try {
        const settings = {
            global_sensors: ROOMS_CONFIG.global_sensors,
            weather_to_mood: MOODS_CONFIG.weather_to_mood,
            time_to_mood: MOODS_CONFIG.time_to_mood,
            room_mood_preferences: MOODS_CONFIG.room_mood_preferences || {}
        };
        res.json(settings);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Save settings
app.post('/api/settings', async (req, res) => {
    try {
        const newSettings = req.body;
        
        // Update rooms.json with global sensors
        if (newSettings.global_sensors) {
            ROOMS_CONFIG.global_sensors = {
                ...ROOMS_CONFIG.global_sensors,
                ...newSettings.global_sensors
            };
            
            saveRoomsAndRefreshSubscriptions();
        }
        
        // Update moods.json with mappings and preferences
        if (newSettings.weather_to_mood) {
            MOODS_CONFIG.weather_to_mood = {
                ...MOODS_CONFIG.weather_to_mood,
                ...newSettings.weather_to_mood
            };
        }
        
        if (newSettings.time_to_mood) {
            MOODS_CONFIG.time_to_mood = {
                ...MOODS_CONFIG.time_to_mood,
                ...newSettings.time_to_mood
            };
        }
        
        if (newSettings.room_mood_preferences) {
            MOODS_CONFIG.room_mood_preferences = {
                ...MOODS_CONFIG.room_mood_preferences,
                ...newSettings.room_mood_preferences
            };
        }
        
        fs.writeFileSync('./moods.json', JSON.stringify(MOODS_CONFIG, null, 2));
        
        console.log('🔧 Settings updated successfully');
        res.json({ success: true, message: 'Settings saved successfully' });
    } catch (error) {
        console.error('❌ Settings save error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Reset settings to defaults
app.post('/api/settings/reset', async (req, res) => {
    try {
        // Create default settings
        const defaultWeatherToMood = {
            "sunny": "energize",
            "clear": "bright",
            "partlycloudy": "mellow",
            "cloudy": "cozy",
            "overcast": "focus",
            "rainy": "vibe",
            "drizzle": "calm",
            "fog": "mystery",
            "snow": "winter",
            "windy": "dynamic",
            "stormy": "dramatic"
        };
        
        const defaultTimeToMood = {
            "morning": "energize",
            "afternoon": "bright",
            "evening": "cozy",
            "night": "calm",
            "late_night": "mystery"
        };
        
        // Reset to defaults
        MOODS_CONFIG.weather_to_mood = defaultWeatherToMood;
        MOODS_CONFIG.time_to_mood = defaultTimeToMood;
        MOODS_CONFIG.room_mood_preferences = {};
        
        fs.writeFileSync('./moods.json', JSON.stringify(MOODS_CONFIG, null, 2));
        
        console.log('🔄 Settings reset to defaults');
        res.json({ success: true, message: 'Settings reset to defaults' });
    } catch (error) {
        console.error('❌ Settings reset error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Room configuration management endpoints
// Add new room
app.post('/api/rooms', async (req, res) => {
    try {
        const { roomKey, roomData } = req.body;
        
        if (ROOMS_CONFIG.rooms[roomKey]) {
            return res.status(400).json({ error: 'Room already exists' });
        }
        
        ROOMS_CONFIG.rooms[roomKey] = roomData;
        saveRoomsAndRefreshSubscriptions();
        
        console.log(`🏠 Added new room: ${roomData.name} (${roomKey})`);
        res.json({ success: true, message: 'Room added successfully' });
    } catch (error) {
        console.error('❌ Add room error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Delete room
app.delete('/api/rooms/:roomKey', async (req, res) => {
    try {
        const { roomKey } = req.params;
        
        if (!ROOMS_CONFIG.rooms[roomKey]) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        const roomName = ROOMS_CONFIG.rooms[roomKey].name;
        delete ROOMS_CONFIG.rooms[roomKey];
        saveRoomsAndRefreshSubscriptions();
        
        console.log(`🗑️ Deleted room: ${roomName} (${roomKey})`);
        res.json({ success: true, message: 'Room deleted successfully' });
    } catch (error) {
        console.error('❌ Delete room error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Update room name
app.put('/api/rooms/:roomKey/name', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { name } = req.body;
        
        if (!ROOMS_CONFIG.rooms[roomKey]) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        ROOMS_CONFIG.rooms[roomKey].name = name;
        saveRoomsAndRefreshSubscriptions();
        
        console.log(`✏️ Renamed room ${roomKey} to: ${name}`);
        res.json({ success: true, message: 'Room name updated successfully' });
    } catch (error) {
        console.error('❌ Update room name error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Add light to room
app.post('/api/rooms/:roomKey/lights', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { entity } = req.body;
        
        if (!ROOMS_CONFIG.rooms[roomKey]) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        ROOMS_CONFIG.rooms[roomKey].lights = ROOMS_CONFIG.rooms[roomKey].lights || [];
        
        if (ROOMS_CONFIG.rooms[roomKey].lights.includes(entity)) {
            return res.status(400).json({ error: 'Light already exists in room' });
        }
        
        ROOMS_CONFIG.rooms[roomKey].lights.push(entity);
        saveRoomsAndRefreshSubscriptions();
        
        console.log(`💡 Added light ${entity} to room ${roomKey}`);
        res.json({ success: true, message: 'Light added to room successfully' });
    } catch (error) {
        console.error('❌ Add light error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Remove light from room
app.delete('/api/rooms/:roomKey/lights/:entity', async (req, res) => {
    try {
        const { roomKey, entity } = req.params;
        
        if (!ROOMS_CONFIG.rooms[roomKey]) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        ROOMS_CONFIG.rooms[roomKey].lights = ROOMS_CONFIG.rooms[roomKey].lights || [];
        ROOMS_CONFIG.rooms[roomKey].lights = ROOMS_CONFIG.rooms[roomKey].lights.filter(l => l !== entity);
        
        saveRoomsAndRefreshSubscriptions();
        
        console.log(`🗑️ Removed light ${entity} from room ${roomKey}`);
        res.json({ success: true, message: 'Light removed from room successfully' });
    } catch (error) {
        console.error('❌ Remove light error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Add sensor to room
app.post('/api/rooms/:roomKey/sensors', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { sensorType, entity } = req.body;
        
        if (!ROOMS_CONFIG.rooms[roomKey]) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        ROOMS_CONFIG.rooms[roomKey].sensors = ROOMS_CONFIG.rooms[roomKey].sensors || {};
        ROOMS_CONFIG.rooms[roomKey].sensors[sensorType] = entity;
        
        saveRoomsAndRefreshSubscriptions();
        
        console.log(`🌡️ Added ${sensorType} sensor ${entity} to room ${roomKey}`);
        res.json({ success: true, message: 'Sensor added to room successfully' });
    } catch (error) {
        console.error('❌ Add sensor error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Remove sensor from room
app.delete('/api/rooms/:roomKey/sensors/:sensorType', async (req, res) => {
    try {
        const { roomKey, sensorType } = req.params;
        
        if (!ROOMS_CONFIG.rooms[roomKey]) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        ROOMS_CONFIG.rooms[roomKey].sensors = ROOMS_CONFIG.rooms[roomKey].sensors || {};
        delete ROOMS_CONFIG.rooms[roomKey].sensors[sensorType];
        
        saveRoomsAndRefreshSubscriptions();
        
        console.log(`🗑️ Removed ${sensorType} sensor from room ${roomKey}`);
        res.json({ success: true, message: 'Sensor removed from room successfully' });
    } catch (error) {
        console.error('❌ Remove sensor error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Discover entities from Home Assistant
app.get('/api/discover-entities', async (req, res) => {
    try {
        const response = await axios.get(`${HA_URL}/api/states`, { headers: HEADERS });
        const entities = response.data;
        
        const lights = entities
            .filter(entity => entity.entity_id.startsWith('light.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state
            }));
            
        const sensors = entities
            .filter(entity => entity.entity_id.startsWith('sensor.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                unit: entity.attributes.unit_of_measurement
            }));
        
        console.log(`🔍 Discovered ${lights.length} lights and ${sensors.length} sensors`);
        res.json({ 
            success: true, 
            lights: lights,
            sensors: sensors
        });
    } catch (error) {
        console.error('❌ Entity discovery error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Serve the main HTML file
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Graceful shutdown handling
process.on('SIGINT', () => {
    console.log('🛑 Received SIGINT, shutting down gracefully...');
    haWebSocket.disconnect();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('🛑 Received SIGTERM, shutting down gracefully...');
    haWebSocket.disconnect();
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
