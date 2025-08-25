const express = require('express');
const router = express.Router();
const lightingFunctions = require('../../src/utils/lighting-functions');

// Get all rooms and their status
router.get('/', async (req, res) => {
    try {
        const webSocketService = req.app.locals.webSocketService;
        const roomsService = req.app.locals.roomsService;
        const roomsWithStatus = {};
        
        for (const [roomKey, roomConfig] of Object.entries(roomsService.getAllRooms())) {
            const lightStates = [];
            
            // Get current light states - prefer WebSocket cache, fallback to direct API
            for (const lightEntity of roomConfig.lights || []) {
                try {
                    let state;
                    
                    // Try to get state from WebSocket cache first
                    const cachedState = webSocketService.getEntityState(lightEntity);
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

// Set mood for a room
router.post('/:roomKey/mood', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { mood } = req.body;
        const roomsService = req.app.locals.roomsService;
        const { MOODS_CONFIG } = require('../../src/config/config');
        
        const roomConfig = roomsService.getRoom(roomKey);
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
router.post('/:roomKey/random-colors', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const roomsService = req.app.locals.roomsService;
        
        const roomConfig = roomsService.getRoom(roomKey);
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
router.post('/:roomKey/ai-process', async (req, res) => {
    console.log(`🤖 AI Processing request for room: ${req.params.roomKey}`);
    
    try {
        const { roomKey } = req.params;
        const roomsService = req.app.locals.roomsService;
        const configManager = req.app.locals.configManager;
        
        const roomConfig = roomsService.getRoom(roomKey);
        if (!roomConfig) {
            console.log(`❌ Room not found: ${roomKey}`);
            return res.status(404).json({ error: 'Room not found' });
        }
        
        console.log(`📍 Room found: ${roomConfig.name}`);
        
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
router.get('/:roomKey/detect-mood', async (req, res) => {
    try {
        const { roomKey } = req.params;
        console.log(`🔍 Frontend requesting mood detection for room: ${roomKey}`);
        
        const roomsService = req.app.locals.roomsService;
        const { MOODS_CONFIG } = require('../../src/config/config');
        
        const roomConfig = roomsService.getRoom(roomKey);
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

// Add new room
router.post('/', async (req, res) => {
    try {
        const { key, name, lights, sensors } = req.body;
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        
        if (roomsService.getRoom(key)) {
            return res.status(400).json({ error: 'Room already exists' });
        }
        
        const roomData = {
            name: name,
            lights: lights || [],
            sensors: sensors || {}
        };
        
        roomsService.addRoom(key, roomData);
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        console.log(`🏠 Added new room: ${name} (${key})`);
        res.json({ success: true, message: 'Room added successfully' });
    } catch (error) {
        console.error('❌ Add room error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Delete room
router.delete('/:roomKey', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        
        const roomName = roomsService.deleteRoom(roomKey);
        if (!roomName) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        console.log(`🗑️ Deleted room: ${roomName} (${roomKey})`);
        res.json({ success: true, message: 'Room deleted successfully' });
    } catch (error) {
        console.error('❌ Delete room error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Update room name
router.put('/:roomKey/name', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { name } = req.body;
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        
        if (!roomsService.updateRoomName(roomKey, name)) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        console.log(`✏️ Renamed room ${roomKey} to: ${name}`);
        res.json({ success: true, message: 'Room name updated successfully' });
    } catch (error) {
        console.error('❌ Update room name error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Update room camera
router.put('/:roomKey/camera', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { camera } = req.body;
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        
        if (!roomsService.updateRoomCamera(roomKey, camera)) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        if (camera) {
            console.log(`📷 Set camera for room ${roomKey}: ${camera}`);
        } else {
            console.log(`📷 Removed camera for room ${roomKey}`);
        }
        
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        res.json({ success: true, message: 'Room camera updated successfully' });
    } catch (error) {
        console.error('❌ Update room camera error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Add light to room
router.post('/:roomKey/lights', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { entity } = req.body;
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        
        const result = roomsService.addLightToRoom(roomKey, entity);
        if (result === false) {
            if (!roomsService.getRoom(roomKey)) {
                return res.status(404).json({ error: 'Room not found' });
            } else {
                return res.status(400).json({ error: 'Light already exists in room' });
            }
        }
        
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        console.log(`💡 Added light ${entity} to room ${roomKey}`);
        res.json({ success: true, message: 'Light added to room successfully' });
    } catch (error) {
        console.error('❌ Add light error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Remove light from room
router.delete('/:roomKey/lights/:entity', async (req, res) => {
    try {
        const { roomKey, entity } = req.params;
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        
        if (!roomsService.removeLightFromRoom(roomKey, entity)) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        console.log(`🗑️ Removed light ${entity} from room ${roomKey}`);
        res.json({ success: true, message: 'Light removed from room successfully' });
    } catch (error) {
        console.error('❌ Remove light error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Add sensor to room
router.post('/:roomKey/sensors', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { sensorType, entity } = req.body;
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        
        if (!roomsService.addSensorToRoom(roomKey, sensorType, entity)) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        console.log(`🌡️ Added ${sensorType} sensor ${entity} to room ${roomKey}`);
        res.json({ success: true, message: 'Sensor added to room successfully' });
    } catch (error) {
        console.error('❌ Add sensor error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Remove sensor from room
router.delete('/:roomKey/sensors/:sensorType', async (req, res) => {
    try {
        const { roomKey, sensorType } = req.params;
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        
        if (!roomsService.removeSensorFromRoom(roomKey, sensorType)) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        console.log(`🗑️ Removed ${sensorType} sensor from room ${roomKey}`);
        res.json({ success: true, message: 'Sensor removed from room successfully' });
    } catch (error) {
        console.error('❌ Remove sensor error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Add fan management routes
router.post('/:roomKey/fans', async (req, res) => {
    const { roomKey } = req.params;
    const { entity } = req.body;
    const roomsService = req.app.locals.roomsService;
    if (!roomsService.addFanToRoom(roomKey, entity)) {
        return res.status(404).json({ error: 'Room not found' });
    }
    res.json({ success: true });
});

router.delete('/:roomKey/fans/:entity', async (req, res) => {
    const { roomKey, entity } = req.params;
    const roomsService = req.app.locals.roomsService;
    if (!roomsService.removeFanFromRoom(roomKey, entity)) {
        return res.status(404).json({ error: 'Room not found' });
    }
    res.json({ success: true });
});

module.exports = router;
