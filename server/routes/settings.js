const express = require('express');
const router = express.Router();

// Get all settings
router.get('/', (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const settings = configManager.getSettings();
        
        // Return the complete settings including UI and AI preferences in the expected format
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
            },
            work_hours: settings.work_hours || {
                enabled: false,
                start_time: '09:00',
                end_time: '17:00',
                work_days: [1, 2, 3, 4, 5]
            }
        };
        
        res.json(responseSettings);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update settings
router.put('/', async (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const webSocketService = req.app.locals.webSocketService;
        const roomsService = req.app.locals.roomsService;
        const newSettings = req.body;
        
        // Validate settings structure
        if (typeof newSettings !== 'object' || newSettings === null) {
            return res.status(400).json({ error: 'Settings must be a valid object' });
        }
        
        // Save the new settings
        configManager.saveSettings(newSettings);
        
        // If global sensors changed, refresh WebSocket subscriptions
        const hasGlobalSensors = newSettings.global_sensors && Object.keys(newSettings.global_sensors).length > 0;
        if (hasGlobalSensors) {
            console.log('🌐 Global sensors updated, refreshing WebSocket subscriptions');
            roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        }
        
        console.log('⚙️ Settings updated successfully');
        res.json({ 
            success: true, 
            message: 'Settings updated successfully',
            settings: newSettings
        });
    } catch (error) {
        console.error('❌ Update settings error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Update settings (POST for backward compatibility)
router.post('/', async (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const webSocketService = req.app.locals.webSocketService;
        const roomsService = req.app.locals.roomsService;
        const newSettings = req.body;
        
        // Validate settings structure
        if (typeof newSettings !== 'object' || newSettings === null) {
            return res.status(400).json({ error: 'Settings must be a valid object' });
        }
        
        // Save the new settings
        configManager.saveSettings(newSettings);
        
        // If global sensors changed, refresh WebSocket subscriptions
        const hasGlobalSensors = newSettings.global_sensors && Object.keys(newSettings.global_sensors).length > 0;
        if (hasGlobalSensors) {
            console.log('🌐 Global sensors updated, refreshing WebSocket subscriptions');
            roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        }
        
        console.log('⚙️ Settings updated successfully (POST)');
        res.json({ 
            success: true, 
            message: 'Settings updated successfully',
            settings: newSettings
        });
    } catch (error) {
        console.error('❌ Update settings error (POST):', error);
        res.status(500).json({ error: error.message });
    }
});

// Save global entity settings (frontend compatibility) - MOVED BEFORE /:key routes
router.put('/global', async (req, res) => {
    try {
        const globalSettings = req.body;
        const configManager = req.app.locals.configManager;
        const webSocketService = req.app.locals.webSocketService;
        const roomsService = req.app.locals.roomsService;
        
        console.log('🌐 Global settings PUT request received:', globalSettings);
        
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
        
        // Save the updated settings
        configManager.saveSettings(currentSettings);
        
        // Refresh WebSocket subscriptions with new global sensors
        console.log('🌐 Global sensors updated, refreshing WebSocket subscriptions');
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        console.log('✅ Global settings saved successfully, returning:', {
            success: true,
            message: 'Global settings saved successfully',
            global_sensors: currentSettings.global_sensors
        });
        
        res.json({ 
            success: true, 
            message: 'Global settings saved successfully',
            global_sensors: currentSettings.global_sensors
        });
    } catch (error) {
        console.error('❌ Save global settings error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Save preferences (UI and AI settings) (frontend compatibility) - MOVED BEFORE /:key routes
router.put('/preferences', async (req, res) => {
    try {
        const { ui_preferences, ai_preferences } = req.body;
        const configManager = req.app.locals.configManager;
        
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
        res.json({ 
            success: true, 
            message: 'Preferences saved successfully',
            ui_preferences: currentSettings.ui_preferences,
            ai_preferences: currentSettings.ai_preferences
        });
    } catch (error) {
        console.error('❌ Save preferences error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Save preferences (UI and AI settings) (frontend compatibility) - POST version
router.post('/preferences', async (req, res) => {
    try {
        const { ui_preferences, ai_preferences } = req.body;
        const configManager = req.app.locals.configManager;
        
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
        res.json({ 
            success: true, 
            message: 'Preferences saved successfully',
            ui_preferences: currentSettings.ui_preferences,
            ai_preferences: currentSettings.ai_preferences
        });
    } catch (error) {
        console.error('❌ Save preferences error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get specific setting
router.get('/:key', (req, res) => {
    try {
        const { key } = req.params;
        const configManager = req.app.locals.configManager;
        const settings = configManager.getSettings();
        
        if (!(key in settings)) {
            return res.status(404).json({ error: 'Setting not found' });
        }
        
        res.json({ 
            key: key,
            value: settings[key] 
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update specific setting by key (generic handler - MOVED AFTER specific routes)
router.put('/:key', async (req, res) => {
    try {
        const { key } = req.params;
        const value = req.body;
        const configManager = req.app.locals.configManager;
        const webSocketService = req.app.locals.webSocketService;
        const roomsService = req.app.locals.roomsService;
        
        console.log(`🔧 Generic /:key handler - Updating setting '${key}':`, value);
        
        const settings = configManager.getSettings();
        settings[key] = value;
        configManager.saveSettings(settings);
        
        // Handle special cases that require additional actions
        if (key === 'global_sensors') {
            console.log('🌐 Global sensors updated via /:key, refreshing WebSocket subscriptions');
            roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        }
        
        console.log(`⚙️ Setting '${key}' updated`);
        res.json({ 
            success: true, 
            message: `Setting '${key}' updated successfully`
        });
    } catch (error) {
        console.error(`❌ Update setting '${req.params.key}' error:`, error);
        res.status(500).json({ error: error.message });
    }
});

// Delete specific setting
router.delete('/:key', async (req, res) => {
    try {
        const { key } = req.params;
        const configManager = req.app.locals.configManager;
        const webSocketService = req.app.locals.webSocketService;
        const roomsService = req.app.locals.roomsService;
        
        const settings = configManager.getSettings();
        
        if (!(key in settings)) {
            return res.status(404).json({ error: 'Setting not found' });
        }
        
        delete settings[key];
        configManager.saveSettings(settings);
        
        // Handle special cases
        if (key === 'global_sensors') {
            console.log('🌐 Global sensors deleted, refreshing WebSocket subscriptions');
            roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        }
        
        console.log(`🗑️ Setting '${key}' deleted`);
        res.json({ 
            success: true, 
            message: `Setting '${key}' deleted successfully`
        });
    } catch (error) {
        console.error(`❌ Delete setting '${req.params.key}' error:`, error);
        res.status(500).json({ error: error.message });
    }
});

// Get global sensors configuration
router.get('/global-sensors/config', (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const settings = configManager.getSettings();
        
        res.json({
            global_sensors: settings.global_sensors || {},
            available_types: ['weather', 'outdoor_temperature', 'indoor_temperature', 'humidity', 'motion']
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update global sensors
router.put('/global-sensors/config', async (req, res) => {
    try {
        const { global_sensors } = req.body;
        const configManager = req.app.locals.configManager;
        const webSocketService = req.app.locals.webSocketService;
        const roomsService = req.app.locals.roomsService;
        
        const settings = configManager.getSettings();
        settings.global_sensors = global_sensors || {};
        configManager.saveSettings(settings);
        
        // Refresh WebSocket subscriptions with new sensors
        console.log('🌐 Global sensors configuration updated, refreshing subscriptions');
        roomsService.saveRoomsAndRefreshSubscriptions(webSocketService);
        
        res.json({ 
            success: true, 
            message: 'Global sensors configuration updated successfully',
            global_sensors: settings.global_sensors
        });
    } catch (error) {
        console.error('❌ Update global sensors error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get AI settings
router.get('/ai/config', (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const settings = configManager.getSettings();
        
        res.json({
            ai_settings: settings.ai_settings || {},
            available_providers: ['ollama', 'openai', 'anthropic'],
            default_models: {
                ollama: ['llama2', 'mistral', 'codellama'],
                openai: ['gpt-3.5-turbo', 'gpt-4'],
                anthropic: ['claude-3-sonnet', 'claude-3-haiku']
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update AI settings
router.put('/ai/config', async (req, res) => {
    try {
        const { ai_settings } = req.body;
        const configManager = req.app.locals.configManager;
        
        const settings = configManager.getSettings();
        settings.ai_settings = ai_settings || {};
        configManager.saveSettings(settings);
        
        console.log('🤖 AI settings updated:', settings.ai_settings);
        
        res.json({ 
            success: true, 
            message: 'AI settings updated successfully',
            ai_settings: settings.ai_settings
        });
    } catch (error) {
        console.error('❌ Update AI settings error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Test AI configuration
router.post('/ai/test', async (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const settings = configManager.getSettings();
        const aiSettings = settings.ai_settings || {};
        
        if (!aiSettings.provider || !aiSettings.model) {
            return res.status(400).json({ 
                error: 'AI provider and model must be configured'
            });
        }
        
        // Test AI connection based on provider
        let testResult = { success: false, message: 'Unknown provider' };
        
        if (aiSettings.provider === 'ollama') {
            try {
                const response = await fetch(`${aiSettings.endpoint || 'http://localhost:11434'}/api/tags`);
                const data = await response.json();
                
                const modelExists = data.models?.some(m => m.name.includes(aiSettings.model));
                
                testResult = {
                    success: modelExists,
                    message: modelExists 
                        ? `Successfully connected to Ollama. Model '${aiSettings.model}' is available.`
                        : `Connected to Ollama, but model '${aiSettings.model}' not found.`,
                    available_models: data.models?.map(m => m.name) || []
                };
            } catch (error) {
                testResult = {
                    success: false,
                    message: `Failed to connect to Ollama: ${error.message}`,
                    available_models: []
                };
            }
        }
        
        res.json({
            provider: aiSettings.provider,
            model: aiSettings.model,
            endpoint: aiSettings.endpoint,
            test_result: testResult
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get work hours configuration
router.get('/work-hours/config', (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const settings = configManager.getSettings();
        
        res.json({
            work_hours: settings.work_hours || {
                enabled: false,
                start_time: '09:00',
                end_time: '17:00',
                work_days: [1, 2, 3, 4, 5] // Monday to Friday
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update work hours configuration
router.put('/work-hours/config', async (req, res) => {
    try {
        const { work_hours } = req.body;
        const configManager = req.app.locals.configManager;
        
        // Validate work hours structure
        if (work_hours.enabled && (!work_hours.start_time || !work_hours.end_time)) {
            return res.status(400).json({ 
                error: 'start_time and end_time are required when work hours are enabled'
            });
        }
        
        const settings = configManager.getSettings();
        settings.work_hours = work_hours;
        configManager.saveSettings(settings);
        
        console.log('🕐 Work hours configuration updated:', settings.work_hours);
        
        res.json({ 
            success: true, 
            message: 'Work hours configuration updated successfully',
            work_hours: settings.work_hours
        });
    } catch (error) {
        console.error('❌ Update work hours error:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
