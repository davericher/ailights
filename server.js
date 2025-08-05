const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');
const axios = require('axios');

// Load configuration
const { HA_URL, HEADERS, ROOMS_CONFIG, MOODS_CONFIG, SETTINGS_CONFIG, OLLAMA_URL } = require('./src/config/config');
const ConfigurationManager = require('./src/config/ConfigurationManager');
const lightingFunctions = require('./src/utils/lighting-functions');
const haWebSocket = require('./src/services/websocket-service');

// Initialize configuration manager
const configManager = new ConfigurationManager();

// Helper function to get global sensors from settings
const getGlobalSensors = () => {
    try {
        const settings = configManager.getSettings();
        return settings.global_sensors || {};
    } catch (error) {
        console.error('❌ Error getting global sensors:', error);
        return {};
    }
};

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
        fs.writeFileSync('./data/rooms.json', JSON.stringify(ROOMS_CONFIG, null, 2));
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

// Get available camera entities
app.get('/api/entities/cameras', async (req, res) => {
    try {
        // Get camera entities from Home Assistant
        const response = await fetch(`${HA_URL}/api/states`, { headers: HEADERS });
        
        if (!response.ok) {
            throw new Error(`Failed to fetch entities: ${response.status}`);
        }
        
        const entities = await response.json();
        const cameras = entities
            .filter(entity => entity.entity_id.startsWith('camera.'))
            .map(entity => ({
                entity_id: entity.entity_id,
                name: entity.attributes?.friendly_name || entity.entity_id,
                state: entity.state
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
        
        res.json(cameras);
    } catch (error) {
        console.error('❌ Get camera entities error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get camera image
app.get('/api/camera/:entityId/image', async (req, res) => {
    try {
        const { entityId } = req.params;
        
        // Get camera image from Home Assistant
        const imageResponse = await fetch(`${HA_URL}/api/camera_proxy/${entityId}`, { 
            headers: HEADERS 
        });
        
        if (!imageResponse.ok) {
            throw new Error(`Failed to fetch camera image: ${imageResponse.status}`);
        }
        
        // Forward the image response
        res.setHeader('Content-Type', imageResponse.headers.get('content-type') || 'image/jpeg');
        res.setHeader('Cache-Control', 'no-cache');
        
        const imageBuffer = await imageResponse.arrayBuffer();
        res.send(Buffer.from(imageBuffer));
        
    } catch (error) {
        console.error('❌ Get camera image error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get available moods
app.get('/api/moods', (req, res) => {
    res.json(MOODS_CONFIG.moods);
});

// Get full mood configuration (including mappings)
app.get('/api/moods/config', (req, res) => {
    res.json({
        moods: MOODS_CONFIG.moods,
        weather_to_mood: MOODS_CONFIG.weather_to_mood,
        time_to_mood: MOODS_CONFIG.time_to_mood,
        room_mood_preferences: SETTINGS_CONFIG?.room_mood_preferences || {}
    });
});

// Get single mood by key
app.get('/api/moods/:moodKey', (req, res) => {
    try {
        const { moodKey } = req.params;
        const mood = MOODS_CONFIG.moods[moodKey];
        
        if (!mood) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        res.json({
            key: moodKey,
            ...mood
        });
    } catch (error) {
        console.error('❌ Get mood error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Create a new mood
app.post('/api/moods', async (req, res) => {
    try {
        // Handle direct mood data format (with key included)
        const moodData = req.body;
        const moodKey = moodData.key;
        
        if (!moodKey || !moodData) {
            return res.status(400).json({ error: 'Missing mood key or data' });
        }
        
        if (MOODS_CONFIG.moods[moodKey]) {
            return res.status(409).json({ error: 'Mood already exists' });
        }
        
        // Validate mood data structure
        if (!moodData.name || !moodData.description) {
            return res.status(400).json({ error: 'Mood must have name and description' });
        }
        
        MOODS_CONFIG.moods[moodKey] = moodData;
        
        // Save to file using ConfigurationManager
        const configManager = require('./src/config/config').configManager;
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        
        console.log(`🎨 Created new mood: ${moodData.name} (${moodKey})`);
        res.json({ success: true, message: 'Mood created successfully', moodKey });
    } catch (error) {
        console.error('❌ Create mood error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Update an existing mood
app.put('/api/moods/:moodKey', async (req, res) => {
    try {
        const { moodKey } = req.params;
        // Handle both nested moodData and direct body formats
        const moodData = req.body.moodData || req.body;
        
        if (!MOODS_CONFIG.moods[moodKey]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        // Validate mood data structure
        if (!moodData || !moodData.name || !moodData.description) {
            return res.status(400).json({ error: 'Mood must have name and description' });
        }
        
        MOODS_CONFIG.moods[moodKey] = moodData;
        
        // Save to file using ConfigurationManager
        const configManager = require('./src/config/config').configManager;
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        
        console.log(`🎨 Updated mood: ${moodData.name} (${moodKey})`);
        res.json({ success: true, message: 'Mood updated successfully' });
    } catch (error) {
        console.error('❌ Update mood error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Delete a mood
app.delete('/api/moods/:moodKey', async (req, res) => {
    try {
        const { moodKey } = req.params;
        
        if (!MOODS_CONFIG.moods[moodKey]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        if (moodKey === 'off' || moodKey === 'bright') {
            return res.status(400).json({ error: 'Cannot delete system required moods (off, bright)' });
        }
        
        const moodName = MOODS_CONFIG.moods[moodKey].name;
        delete MOODS_CONFIG.moods[moodKey];
        
        // Remove mood from mappings
        Object.keys(MOODS_CONFIG.weather_to_mood).forEach(weather => {
            if (MOODS_CONFIG.weather_to_mood[weather] === moodKey) {
                delete MOODS_CONFIG.weather_to_mood[weather];
            }
        });
        
        Object.keys(MOODS_CONFIG.time_to_mood).forEach(time => {
            if (MOODS_CONFIG.time_to_mood[time] === moodKey) {
                delete MOODS_CONFIG.time_to_mood[time];
            }
        });
        
        // Remove from room preferences
        const settings = configManager.getSettings();
        Object.keys(settings.room_mood_preferences || {}).forEach(roomKey => {
            const prefs = settings.room_mood_preferences[roomKey];
            Object.keys(prefs).forEach(prefKey => {
                if (prefs[prefKey] === moodKey) {
                    delete prefs[prefKey];
                }
                if (prefs.override_weather) {
                    Object.keys(prefs.override_weather).forEach(weather => {
                        if (prefs.override_weather[weather] === moodKey) {
                            delete prefs.override_weather[weather];
                        }
                    });
                }
            });
        });
        
        // Save updated settings
        configManager.saveSettings(settings);
        
        // Save to file using ConfigurationManager
        const configManager = require('./src/config/config').configManager;
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        
        console.log(`🗑️ Deleted mood: ${moodName} (${moodKey})`);
        res.json({ success: true, message: 'Mood deleted successfully' });
    } catch (error) {
        console.error('❌ Delete mood error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Duplicate a mood
app.post('/api/moods/:moodKey/duplicate', async (req, res) => {
    try {
        const { moodKey } = req.params;
        const { newMoodKey, newName } = req.body;
        
        if (!MOODS_CONFIG.moods[moodKey]) {
            return res.status(404).json({ error: 'Source mood not found' });
        }
        
        if (MOODS_CONFIG.moods[newMoodKey]) {
            return res.status(409).json({ error: 'Target mood key already exists' });
        }
        
        // Create duplicate with new name
        const originalMood = MOODS_CONFIG.moods[moodKey];
        const duplicatedMood = {
            ...originalMood,
            name: newName || `${originalMood.name} Copy`,
            description: `Copy of ${originalMood.description}`
        };
        
        MOODS_CONFIG.moods[newMoodKey] = duplicatedMood;
        
        // Save to file using ConfigurationManager
        const configManager = require('./src/config/config').configManager;
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        
        console.log(`📋 Duplicated mood: ${originalMood.name} → ${duplicatedMood.name} (${newMoodKey})`);
        res.json({ success: true, message: 'Mood duplicated successfully', moodKey: newMoodKey });
    } catch (error) {
        console.error('❌ Duplicate mood error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Preview a mood on specific lights (temporary application)
app.post('/api/moods/:moodKey/preview', async (req, res) => {
    try {
        const { moodKey } = req.params;
        const { lights, duration = 5 } = req.body; // duration in seconds
        
        const mood = MOODS_CONFIG.moods[moodKey];
        if (!mood) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        if (!lights || lights.length === 0) {
            return res.status(400).json({ error: 'No lights specified for preview' });
        }
        
        // Store original states
        const originalStates = {};
        for (const lightEntity of lights) {
            try {
                const state = await lightingFunctions.getState(lightEntity);
                originalStates[lightEntity] = {
                    state: state.state,
                    brightness: state.attributes?.brightness,
                    rgb_color: state.attributes?.rgb_color,
                    color_temp: state.attributes?.color_temp
                };
            } catch (error) {
                console.warn(`Could not get original state for ${lightEntity}:`, error.message);
            }
        }
        
        // Apply mood
        const results = await lightingFunctions.controlLightsMood(lights, moodKey);
        
        // Schedule restoration
        setTimeout(async () => {
            try {
                for (const lightEntity of lights) {
                    const originalState = originalStates[lightEntity];
                    if (originalState) {
                        if (originalState.state === 'off') {
                            await lightingFunctions.turnOffLight(lightEntity);
                        } else {
                            const restoreData = { entity_id: lightEntity };
                            if (originalState.brightness) restoreData.brightness = originalState.brightness;
                            if (originalState.rgb_color) restoreData.rgb_color = originalState.rgb_color;
                            if (originalState.color_temp) restoreData.color_temp = originalState.color_temp;
                            
                            await axios.post(`${HA_URL}/api/services/light/turn_on`, restoreData, { headers: HEADERS });
                        }
                    }
                }
                console.log(`🔄 Restored original states after ${duration}s preview of ${mood.name}`);
            } catch (error) {
                console.error('❌ Error restoring lights after preview:', error);
            }
        }, duration * 1000);
        
        res.json({ 
            success: true, 
            message: `Previewing ${mood.name} for ${duration} seconds`,
            results,
            originalStates: Object.keys(originalStates)
        });
    } catch (error) {
        console.error('❌ Preview mood error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Export moods configuration
app.get('/api/moods/export', (req, res) => {
    const exportData = {
        moods: MOODS_CONFIG.moods,
        weather_to_mood: MOODS_CONFIG.weather_to_mood,
        time_to_mood: MOODS_CONFIG.time_to_mood,
        exported_at: new Date().toISOString(),
        version: "1.0"
    };
    
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="moods-export.json"');
    res.json(exportData);
});

// Import moods configuration
app.post('/api/moods/import', async (req, res) => {
    try {
        const { importData, options = {} } = req.body;
        
        if (!importData || !importData.moods) {
            return res.status(400).json({ error: 'Invalid import data format' });
        }
        
        const { 
            overwriteExisting = false, 
            importMappings = true,
            selectedMoods = null // null means import all
        } = options;
        
        let imported = 0;
        let skipped = 0;
        let errors = [];
        
        // Import moods
        const moodsToImport = selectedMoods ? 
            Object.fromEntries(Object.entries(importData.moods).filter(([key]) => selectedMoods.includes(key))) :
            importData.moods;
            
        for (const [moodKey, moodData] of Object.entries(moodsToImport)) {
            try {
                if (MOODS_CONFIG.moods[moodKey] && !overwriteExisting) {
                    skipped++;
                    continue;
                }
                
                // Validate mood data
                if (!moodData.name || !moodData.description) {
                    errors.push(`${moodKey}: Missing required fields`);
                    continue;
                }
                
                MOODS_CONFIG.moods[moodKey] = moodData;
                imported++;
            } catch (error) {
                errors.push(`${moodKey}: ${error.message}`);
            }
        }
        
        // Import mappings if requested
        if (importMappings) {
            if (importData.weather_to_mood) {
                MOODS_CONFIG.weather_to_mood = { 
                    ...MOODS_CONFIG.weather_to_mood, 
                    ...importData.weather_to_mood 
                };
            }
            if (importData.time_to_mood) {
                MOODS_CONFIG.time_to_mood = { 
                    ...MOODS_CONFIG.time_to_mood, 
                    ...importData.time_to_mood 
                };
            }
        }
        
        // Save to file using ConfigurationManager
        const configManager = require('./src/config/config').configManager;
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        
        console.log(`📥 Imported ${imported} moods, skipped ${skipped}, errors: ${errors.length}`);
        res.json({ 
            success: true, 
            imported, 
            skipped, 
            errors,
            message: `Successfully imported ${imported} moods` 
        });
    } catch (error) {
        console.error('❌ Import moods error:', error);
        res.status(500).json({ error: error.message });
    }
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
        const globalSensors = getGlobalSensors();
        const weather = await lightingFunctions.getState(globalSensors.weather);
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

// Detect current mood of a room based on light states
app.get('/api/rooms/:roomKey/detect-mood', async (req, res) => {
    try {
        const { roomKey } = req.params;
        console.log(`🔍 Frontend requesting mood detection for room: ${roomKey}`);
        
        const roomConfig = ROOMS_CONFIG.rooms[roomKey];
        if (!roomConfig) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        if (!roomConfig.lights || roomConfig.lights.length === 0) {
            return res.json({ detected_mood: null, reason: 'No lights configured' });
        }
        
        // Get current light states
        const lightStates = [];
        for (const lightEntity of roomConfig.lights) {
            try {
                const state = await lightingFunctions.getState(lightEntity);
                if (state.state === 'on') {
                    lightStates.push({
                        entity: lightEntity,
                        brightness: state.attributes?.brightness || 255,
                        brightness_pct: Math.round(((state.attributes?.brightness || 255) / 255) * 100),
                        rgb_color: state.attributes?.rgb_color,
                        color_temp: state.attributes?.color_temp
                    });
                }
            } catch (error) {
                console.warn(`Could not get state for ${lightEntity}:`, error.message);
            }
        }
        
        if (lightStates.length === 0) {
            return res.json({ detected_mood: 'off', reason: 'All lights are off' });
        }
        
        // Calculate average brightness
        const avgBrightness = lightStates.reduce((sum, light) => sum + light.brightness_pct, 0) / lightStates.length;
        
        // Analyze color patterns
        const coloredLights = lightStates.filter(light => light.rgb_color);
        const whiteOrTempLights = lightStates.filter(light => !light.rgb_color);
        
        // Score each mood against current state
        const moodScores = {};
        
        for (const [moodKey, mood] of Object.entries(MOODS_CONFIG.moods)) {
            if (moodKey === 'off') continue;
            
            let score = 0;
            let factors = [];
            
            // Brightness matching (0-40 points)
            const [minBright, maxBright] = mood.brightness_range || [0, 100];
            if (avgBrightness >= minBright && avgBrightness <= maxBright) {
                const centerBright = (minBright + maxBright) / 2;
                const brightnessDiff = Math.abs(avgBrightness - centerBright);
                const brightnessScore = Math.max(0, 40 - (brightnessDiff / 2));
                score += brightnessScore;
                factors.push(`brightness: ${Math.round(brightnessScore)}pts (${avgBrightness}% vs ${minBright}-${maxBright}%)`);
            }
            
            // Color matching (0-60 points)
            if (mood.colors && mood.colors.length > 0) {
                if (coloredLights.length > 0) {
                    let colorMatchScore = 0;
                    let matchingColors = 0;
                    
                    for (const light of coloredLights) {
                        const [r, g, b] = light.rgb_color;
                        const lightHex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
                        
                        // Check if this light's color is in the mood's color palette
                        const isWhiteish = mood.colors.some(color => 
                            ['#FFFFFF', '#F8F8FF', '#FFFAFA', '#FFF'].includes(color.toUpperCase())
                        );
                        
                        if (!isWhiteish) {
                            for (const moodColor of mood.colors) {
                                const colorSimilarity = calculateColorSimilarity(lightHex, moodColor.toUpperCase());
                                if (colorSimilarity > 0.7) { // 70% similarity threshold
                                    matchingColors++;
                                    colorMatchScore += colorSimilarity * 15;
                                    break;
                                }
                            }
                        }
                    }
                    
                    if (matchingColors > 0) {
                        score += Math.min(60, colorMatchScore);
                        factors.push(`color: ${Math.round(Math.min(60, colorMatchScore))}pts (${matchingColors}/${coloredLights.length} lights match)`);
                    }
                } else {
                    // No colored lights, check if mood is white/temperature based
                    const isWhiteMood = mood.colors.some(color => 
                        ['#FFFFFF', '#F8F8FF', '#FFFAFA'].includes(color.toUpperCase())
                    );
                    if (isWhiteMood && whiteOrTempLights.length > 0) {
                        score += 30;
                        factors.push(`color: 30pts (white mood matches white lights)`);
                    }
                }
            }
            
            moodScores[moodKey] = { score, factors, mood: mood.name };
        }
        
        // Find best matching mood
        const bestMatch = Object.entries(moodScores).reduce((best, [key, data]) => {
            return data.score > best.score ? { key, ...data } : best;
        }, { key: null, score: 0 });
        
        const detectedMood = bestMatch.score > 30 ? bestMatch.key : null; // Minimum threshold
        
        res.json({
            detected_mood: detectedMood,
            confidence: Math.round(bestMatch.score),
            reason: detectedMood ? `Best match with ${Math.round(bestMatch.score)}% confidence` : 'No clear mood pattern detected',
            analysis: {
                avg_brightness: Math.round(avgBrightness),
                lights_on: lightStates.length,
                colored_lights: coloredLights.length,
                white_lights: whiteOrTempLights.length,
                factors: bestMatch.factors || []
            },
            all_scores: Object.fromEntries(
                Object.entries(moodScores).map(([key, data]) => [key, Math.round(data.score)])
            )
        });
        
    } catch (error) {
        console.error('Error detecting mood:', error);
        res.status(500).json({ error: error.message });
    }
});

// Helper function to calculate color similarity
function calculateColorSimilarity(color1, color2) {
    const hex1 = color1.replace('#', '');
    const hex2 = color2.replace('#', '');
    
    const r1 = parseInt(hex1.substring(0, 2), 16);
    const g1 = parseInt(hex1.substring(2, 4), 16);
    const b1 = parseInt(hex1.substring(4, 6), 16);
    
    const r2 = parseInt(hex2.substring(0, 2), 16);
    const g2 = parseInt(hex2.substring(2, 4), 16);
    const b2 = parseInt(hex2.substring(4, 6), 16);
    
    // Calculate Euclidean distance in RGB space
    const distance = Math.sqrt(
        Math.pow(r1 - r2, 2) + 
        Math.pow(g1 - g2, 2) + 
        Math.pow(b1 - b2, 2)
    );
    
    // Convert to similarity (0-1, where 1 is identical)
    const maxDistance = Math.sqrt(3 * Math.pow(255, 2));
    return 1 - (distance / maxDistance);
}

// Get system status
app.get('/api/status', async (req, res) => {
    try {
        const globalSensors = getGlobalSensors();
        const weather = await lightingFunctions.getState(globalSensors.weather);
        const holidays = await lightingFunctions.getState(globalSensors.holidays);
        const timeOfDay = lightingFunctions.getTimeOfDay();
        const workHours = await lightingFunctions.isWorkHours();
        
        // Get temperature if available
        let temperature = null;
        try {
            if (globalSensors.temperature) {
                const tempData = await lightingFunctions.getState(globalSensors.temperature);
                temperature = tempData.state ? parseFloat(tempData.state).toFixed(1) : null;
            }
        } catch (error) {
            console.log('Temperature data not available:', error.message);
        }
        
        // Get current time in 12-hour format
        // Use TZ environment variable if set, otherwise use system default
        const now = new Date();
        const timeZone = process.env.TZ || undefined; // Let system determine if no TZ set
        const currentTime = now.toLocaleTimeString('en-US', { 
            hour: 'numeric', 
            minute: '2-digit',
            hour12: true,
            ...(timeZone && { timeZone })
        });
        
        // Count connected clients
        const connectedClients = io.engine.clientsCount || 0;
        const healthStatus = haWebSocket.getHealthStatus();
        const haConnected = healthStatus.connected;
        const totalConnections = connectedClients + (haConnected ? 1 : 0);
        
        res.json({
            weather: weather.state,
            temperature: temperature,
            holiday: holidays.state === 'on' ? holidays.attributes?.message || 'Holiday' : null,
            time_of_day: timeOfDay,
            current_time: currentTime,
            work_hours: workHours,
            connected_clients: connectedClients,
            ha_connected: haConnected,
            total_connections: totalConnections,
            entities_tracked: healthStatus.totalEntities,
            entities_available: healthStatus.availableEntities,
            entities_unavailable: healthStatus.unavailableEntities?.length || 0,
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
        // Get settings from ConfigurationManager (this reads from settings.json)
        const settings = configManager.getSettings();
        
        // Return the complete settings including UI and AI preferences
        const responseSettings = {
            global_sensors: settings.global_sensors || {},
            weather_to_mood: settings.weather_to_mood || {},
            time_to_mood: settings.time_to_mood || {},
            room_mood_preferences: settings.room_mood_preferences || {},
            ui_preferences: settings.ui_preferences || {
                theme: 'default'
            },
            ai_preferences: settings.ai_preferences || {
                model: 'llama2',
                temperature: 0.7,
                enabled: true
            }
        };
        
        res.json(responseSettings);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get available AI models from Ollama
app.get('/api/ai/models', async (req, res) => {
    try {
        console.log(`🤖 Fetching available models from Ollama at ${OLLAMA_URL}`);
        
        const response = await axios.get(`${OLLAMA_URL}/api/tags`, {
            timeout: 5000 // 5 second timeout
        });
        
        if (response.data && response.data.models) {
            const models = response.data.models.map(model => ({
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

// Save settings
app.post('/api/settings', async (req, res) => {
    try {
        const newSettings = req.body;
        
        // Get current settings
        const currentSettings = configManager.getSettings();
        
        // Update global sensors in settings.json
        if (newSettings.global_sensors) {
            currentSettings.global_sensors = {
                ...currentSettings.global_sensors,
                ...newSettings.global_sensors
            };
        }
        
        // Update weather to mood mappings in settings.json
        if (newSettings.weather_to_mood) {
            currentSettings.weather_to_mood = {
                ...currentSettings.weather_to_mood,
                ...newSettings.weather_to_mood
            };
        }

        // Update time to mood mappings in settings.json
        if (newSettings.time_to_mood) {
            currentSettings.time_to_mood = {
                ...currentSettings.time_to_mood,
                ...newSettings.time_to_mood
            };
        }

        // Update room mood preferences in settings.json
        if (newSettings.room_mood_preferences) {
            currentSettings.room_mood_preferences = {
                ...currentSettings.room_mood_preferences,
                ...newSettings.room_mood_preferences
            };
        }
        
        // Update UI preferences in settings.json
        if (newSettings.ui_preferences) {
            currentSettings.ui_preferences = {
                ...currentSettings.ui_preferences,
                ...newSettings.ui_preferences
            };
        }
        
        // Update AI preferences in settings.json
        if (newSettings.ai_preferences) {
            currentSettings.ai_preferences = {
                ...currentSettings.ai_preferences,
                ...newSettings.ai_preferences
            };
        }
        
        // Save everything to settings.json
        configManager.saveSettings(currentSettings);
        
        console.log('💾 Settings saved to settings.json');
        res.json({ success: true, message: 'Settings saved successfully' });
    } catch (error) {
        console.error('❌ Settings save error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Save global entity settings
app.put('/api/settings/global', async (req, res) => {
    try {
        const globalSettings = req.body;
        
        // Get current settings from settings.json
        const currentSettings = configManager.getSettings();
        
        // Update global_sensors in settings
        if (!currentSettings.global_sensors) {
            currentSettings.global_sensors = {};
        }
        
        // Map the frontend global settings to the backend format
        if (globalSettings.weatherEntity) {
            currentSettings.global_sensors.weather = globalSettings.weatherEntity;
        }
        if (globalSettings.holidayEntity) {
            // Store as 'holidays' (plural) to match existing data structure
            currentSettings.global_sensors.holidays = globalSettings.holidayEntity;
        }
        if (globalSettings.temperatureEntity) {
            currentSettings.global_sensors.temperature = globalSettings.temperatureEntity;
        }
        if (globalSettings.humidityEntity) {
            currentSettings.global_sensors.humidity = globalSettings.humidityEntity;
        }
        if (globalSettings.motionEntity) {
            currentSettings.global_sensors.motion = globalSettings.motionEntity;
        }
        if (globalSettings.occupancyEntity) {
            currentSettings.global_sensors.occupancy = globalSettings.occupancyEntity;
        }
        
        // Save the updated settings to settings.json only
        configManager.saveSettings(currentSettings);
        
        // Update ROOMS_CONFIG in memory for any code that still references it
        // but don't save it to rooms.json anymore
        if (!ROOMS_CONFIG.global_sensors) ROOMS_CONFIG.global_sensors = {};
        ROOMS_CONFIG.global_sensors = { ...currentSettings.global_sensors };
        
        console.log('✅ Global settings saved to settings.json:', globalSettings);
        console.log('✅ Updated global_sensors:', currentSettings.global_sensors);
        res.json({ success: true, message: 'Global settings saved successfully' });
    } catch (error) {
        console.error('❌ Global settings save error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Save preferences (UI and AI settings)
app.post('/api/settings/preferences', async (req, res) => {
    try {
        const { ui_preferences, ai_preferences } = req.body;
        
        // Get current settings from settings.json
        const currentSettings = configManager.getSettings();
        
        // Update UI preferences if provided
        if (ui_preferences) {
            currentSettings.ui_preferences = {
                ...currentSettings.ui_preferences,
                ...ui_preferences
            };
        }
        
        // Update AI preferences if provided
        if (ai_preferences) {
            currentSettings.ai_preferences = {
                ...currentSettings.ai_preferences,
                ...ai_preferences
            };
        }
        
        // Save the updated settings
        configManager.saveSettings(currentSettings);
        
        console.log('✅ Preferences saved:', { ui_preferences, ai_preferences });
        res.json({ success: true, message: 'Preferences saved successfully' });
    } catch (error) {
        console.error('❌ Preferences save error:', error);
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
        
        // Reset room mood preferences in settings instead of moods config
        const settings = configManager.getSettings();
        settings.room_mood_preferences = {};
        configManager.saveSettings(settings);
        
        fs.writeFileSync('./data/moods.json', JSON.stringify(MOODS_CONFIG, null, 2));
        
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

// Update room camera
app.put('/api/rooms/:roomKey/camera', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { camera } = req.body;
        
        if (!ROOMS_CONFIG.rooms[roomKey]) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        if (camera) {
            ROOMS_CONFIG.rooms[roomKey].camera = camera;
            console.log(`📷 Set camera for room ${roomKey}: ${camera}`);
        } else {
            delete ROOMS_CONFIG.rooms[roomKey].camera;
            console.log(`📷 Removed camera for room ${roomKey}`);
        }
        
        saveRoomsAndRefreshSubscriptions();
        
        res.json({ success: true, message: 'Room camera updated successfully' });
    } catch (error) {
        console.error('❌ Update room camera error:', error);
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
            all: allEntities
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
