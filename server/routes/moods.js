const express = require('express');
const router = express.Router();
const lightingFunctions = require('../../src/utils/lighting-functions');

// Get all moods
router.get('/', (req, res) => {
    try {
        const { MOODS_CONFIG } = require('../../src/config/config');
        res.json(MOODS_CONFIG.moods);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get specific mood details
router.get('/:mood', (req, res) => {
    try {
        const { mood } = req.params;
        const { MOODS_CONFIG } = require('../../src/config/config');
        
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        res.json({
            key: mood,
            ...MOODS_CONFIG.moods[mood]
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Apply mood to specific lights
router.post('/:mood/apply', async (req, res) => {
    try {
        const { mood } = req.params;
        const { entities } = req.body;
        const { MOODS_CONFIG } = require('../../src/config/config');
        
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        if (!Array.isArray(entities) || entities.length === 0) {
            return res.status(400).json({ error: 'entities must be a non-empty array' });
        }
        
        const results = await lightingFunctions.controlLightsMood(entities, mood);
        
        res.json({
            success: true,
            mood: mood,
            mood_name: MOODS_CONFIG.moods[mood].name,
            entities: entities,
            results: results
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Apply mood to all lights
router.post('/:mood/apply-all', async (req, res) => {
    try {
        const { mood } = req.params;
        const { MOODS_CONFIG } = require('../../src/config/config');
        const roomsService = req.app.locals.roomsService;
        
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        // Get all lights from all rooms
        const allLights = [];
        for (const roomConfig of Object.values(roomsService.getAllRooms())) {
            if (roomConfig.lights) {
                allLights.push(...roomConfig.lights);
            }
        }
        
        if (allLights.length === 0) {
            return res.status(400).json({ error: 'No lights configured in any room' });
        }
        
        const results = await lightingFunctions.controlLightsMood(allLights, mood);
        
        res.json({
            success: true,
            mood: mood,
            mood_name: MOODS_CONFIG.moods[mood].name,
            lights_affected: allLights.length,
            results: results
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get mood preferences for a room
router.get('/preferences/:roomKey', (req, res) => {
    try {
        const { roomKey } = req.params;
        const configManager = req.app.locals.configManager;
        
        const settings = configManager.getSettings();
        const roomPreferences = settings.room_mood_preferences?.[roomKey] || {};
        
        res.json({
            room: roomKey,
            preferences: roomPreferences,
            available_factors: ['time_of_day', 'weather', 'work_hours', 'season']
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Set mood preferences for a room
router.put('/preferences/:roomKey', async (req, res) => {
    try {
        const { roomKey } = req.params;
        const { preferences } = req.body;
        const configManager = req.app.locals.configManager;
        const roomsService = req.app.locals.roomsService;
        
        // Validate room exists
        if (!roomsService.getRoom(roomKey)) {
            return res.status(404).json({ error: 'Room not found' });
        }
        
        // Validate preferences structure
        if (typeof preferences !== 'object') {
            return res.status(400).json({ error: 'preferences must be an object' });
        }
        
        const settings = configManager.getSettings();
        if (!settings.room_mood_preferences) {
            settings.room_mood_preferences = {};
        }
        
        settings.room_mood_preferences[roomKey] = preferences;
        configManager.saveSettings(settings);
        
        console.log(`🎯 Updated mood preferences for room ${roomKey}:`, preferences);
        
        res.json({
            success: true,
            room: roomKey,
            preferences: preferences,
            message: 'Mood preferences updated successfully'
        });
    } catch (error) {
        console.error('❌ Set mood preferences error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get all room mood preferences
router.get('/preferences', (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const settings = configManager.getSettings();
        
        res.json({
            room_mood_preferences: settings.room_mood_preferences || {},
            available_factors: ['time_of_day', 'weather', 'work_hours', 'season']
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Preview mood colors and settings
router.get('/:mood/preview', (req, res) => {
    try {
        const { mood } = req.params;
        const { MOODS_CONFIG } = require('../../src/config/config');
        
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        const moodConfig = MOODS_CONFIG.moods[mood];
        
        // Calculate color preview data
        const preview = {
            key: mood,
            name: moodConfig.name,
            description: moodConfig.description || '',
            colors: moodConfig.colors || [],
            brightness_range: moodConfig.brightness_range || [50, 100],
            color_temperature: moodConfig.color_temperature || null,
            transition_time: moodConfig.transition_time || 2000,
            effects: moodConfig.effects || null
        };
        
        // Add additional preview information
        if (moodConfig.colors && moodConfig.colors.length > 0) {
            preview.primary_color = moodConfig.colors[0];
            preview.color_count = moodConfig.colors.length;
        }
        
        if (moodConfig.brightness_range) {
            const [min, max] = moodConfig.brightness_range;
            preview.brightness_info = {
                min_percent: min,
                max_percent: max,
                average_percent: Math.round((min + max) / 2)
            };
        }
        
        res.json(preview);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Test mood on specific lights (temporary application)
router.post('/:mood/test', async (req, res) => {
    try {
        const { mood } = req.params;
        const { entities, duration = 10 } = req.body;
        const { MOODS_CONFIG } = require('../../src/config/config');
        
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        
        if (!Array.isArray(entities) || entities.length === 0) {
            return res.status(400).json({ error: 'entities must be a non-empty array' });
        }
        
        // Store current states
        const originalStates = {};
        for (const entity of entities) {
            try {
                const state = await lightingFunctions.getState(entity);
                originalStates[entity] = {
                    state: state.state,
                    brightness: state.attributes?.brightness,
                    rgb_color: state.attributes?.rgb_color,
                    color_temp: state.attributes?.color_temp
                };
            } catch (error) {
                console.warn(`Could not store state for ${entity}:`, error.message);
            }
        }
        
        // Apply test mood
        console.log(`🧪 Testing mood "${mood}" on ${entities.length} lights for ${duration} seconds`);
        const results = await lightingFunctions.controlLightsMood(entities, mood);
        
        // Schedule restoration after duration
        setTimeout(async () => {
            console.log(`🔄 Restoring original states after mood test`);
            for (const [entity, originalState] of Object.entries(originalStates)) {
                try {
                    if (originalState.state === 'off') {
                        await lightingFunctions.turnOffLight(entity);
                    } else {
                        const options = {};
                        if (originalState.brightness) options.brightness = originalState.brightness;
                        if (originalState.rgb_color) options.rgb_color = originalState.rgb_color;
                        if (originalState.color_temp) options.color_temp = originalState.color_temp;
                        
                        await lightingFunctions.turnOnLight(entity, options);
                    }
                } catch (error) {
                    console.error(`Failed to restore ${entity}:`, error.message);
                }
            }
        }, duration * 1000);
        
        res.json({
            success: true,
            mood: mood,
            mood_name: MOODS_CONFIG.moods[mood].name,
            entities: entities,
            test_duration: duration,
            results: results,
            message: `Mood applied for ${duration} seconds, then will be restored`
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;

// --- MISSING MOOD MANAGEMENT ROUTES ---

// Create a new mood
router.post('/', async (req, res) => {
    try {
        const moodData = req.body;
        const { MOODS_CONFIG } = require('../../src/config/config');
        const configManager = req.app.locals.configManager;
        const moodKey = moodData.key;

        if (!moodKey || !moodData) {
            return res.status(400).json({ error: 'Missing mood key or data' });
        }
        if (MOODS_CONFIG.moods[moodKey]) {
            return res.status(409).json({ error: 'Mood already exists' });
        }
        if (!moodData.name || !moodData.description) {
            return res.status(400).json({ error: 'Mood must have name and description' });
        }
        MOODS_CONFIG.moods[moodKey] = moodData;
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        res.json({ success: true, message: 'Mood created successfully', moodKey });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update an existing mood
router.put('/:mood', async (req, res) => {
    try {
        const { mood } = req.params;
        const moodData = req.body.moodData || req.body;
        const { MOODS_CONFIG } = require('../../src/config/config');
        const configManager = req.app.locals.configManager;
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        if (!moodData || !moodData.name || !moodData.description) {
            return res.status(400).json({ error: 'Mood must have name and description' });
        }
        MOODS_CONFIG.moods[mood] = moodData;
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        res.json({ success: true, message: 'Mood updated successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete a mood
router.delete('/:mood', async (req, res) => {
    try {
        const { mood } = req.params;
        const { MOODS_CONFIG } = require('../../src/config/config');
        const configManager = req.app.locals.configManager;
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(404).json({ error: 'Mood not found' });
        }
        if (mood === 'off' || mood === 'bright') {
            return res.status(400).json({ error: 'Cannot delete system required moods (off, bright)' });
        }
        delete MOODS_CONFIG.moods[mood];
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        res.json({ success: true, message: 'Mood deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Duplicate a mood
router.post('/:mood/duplicate', async (req, res) => {
    try {
        const { mood } = req.params;
        const { newMoodKey, newName } = req.body;
        const { MOODS_CONFIG } = require('../../src/config/config');
        const configManager = req.app.locals.configManager;
        if (!MOODS_CONFIG.moods[mood]) {
            return res.status(404).json({ error: 'Source mood not found' });
        }
        if (MOODS_CONFIG.moods[newMoodKey]) {
            return res.status(409).json({ error: 'Target mood key already exists' });
        }
        const originalMood = MOODS_CONFIG.moods[mood];
        const duplicatedMood = {
            ...originalMood,
            name: newName || `${originalMood.name} Copy`,
            description: `Copy of ${originalMood.description}`
        };
        MOODS_CONFIG.moods[newMoodKey] = duplicatedMood;
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        res.json({ success: true, message: 'Mood duplicated successfully', moodKey: newMoodKey });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Export moods configuration
router.get('/export', (req, res) => {
    try {
        const { MOODS_CONFIG } = require('../../src/config/config');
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
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Import moods configuration
router.post('/import', async (req, res) => {
    try {
        const { importData, options = {} } = req.body;
        const { MOODS_CONFIG } = require('../../src/config/config');
        const configManager = req.app.locals.configManager;
        if (!importData || !importData.moods) {
            return res.status(400).json({ error: 'Invalid import data format' });
        }
        const {
            overwriteExisting = false,
            importMappings = true,
            selectedMoods = null
        } = options;
        let imported = 0;
        let skipped = 0;
        let errors = [];
        const moodsToImport = selectedMoods ?
            Object.fromEntries(Object.entries(importData.moods).filter(([key]) => selectedMoods.includes(key))) :
            importData.moods;
        for (const [moodKey, moodData] of Object.entries(moodsToImport)) {
            try {
                if (MOODS_CONFIG.moods[moodKey] && !overwriteExisting) {
                    skipped++;
                    continue;
                }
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
        await configManager.saveMoodsConfig(MOODS_CONFIG);
        res.json({
            success: true,
            imported,
            skipped,
            errors,
            message: `Successfully imported ${imported} moods`
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});
