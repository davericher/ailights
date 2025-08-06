const express = require('express');
const router = express.Router();
const lightingFunctions = require('../../src/utils/lighting-functions');

// Turn all lights on
router.post('/all/on', async (req, res) => {
    try {
        const result = await lightingFunctions.turnOnAllLights();
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Turn all lights off
router.post('/all/off', async (req, res) => {
    try {
        const result = await lightingFunctions.turnOffAllLights();
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Control specific light (main endpoint that frontend uses)
router.post('/:entity/control', async (req, res) => {
    try {
        const { entity } = req.params;
        const { state, brightness, rgb_color } = req.body;
        
        let result;
        if (state === 'on') {
            const options = {};
            if (brightness !== undefined) options.brightness = brightness;
            if (rgb_color) options.rgb_color = rgb_color;
            
            result = await lightingFunctions.turnOnLight(entity, options);
        } else if (state === 'off') {
            result = await lightingFunctions.turnOffLight(entity);
        } else {
            return res.status(400).json({ error: 'Invalid state. Use "on" or "off"' });
        }
        
        // Return response format that matches original server.js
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

// Control specific light (alternative endpoint)
router.post('/:entity/state', async (req, res) => {
    try {
        const { entity } = req.params;
        const { state, brightness, color } = req.body;
        
        let result;
        if (state === 'on') {
            const options = {};
            if (brightness !== undefined) options.brightness = brightness;
            if (color) options.rgb_color = color;
            
            result = await lightingFunctions.turnOnLight(entity, options);
        } else if (state === 'off') {
            result = await lightingFunctions.turnOffLight(entity);
        } else {
            return res.status(400).json({ error: 'Invalid state. Use "on" or "off"' });
        }
        
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get light state
router.get('/:entity/state', async (req, res) => {
    try {
        const { entity } = req.params;
        const webSocketService = req.app.locals.webSocketService;
        
        // Try to get state from WebSocket cache first
        let state = webSocketService.getEntityState(entity);
        
        if (!state) {
            // Fallback to direct API call
            state = await lightingFunctions.getState(entity);
        }
        
        res.json({
            entity: entity,
            state: state.state,
            attributes: state.attributes,
            cached: !!webSocketService.getEntityState(entity)
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Set light brightness
router.post('/:entity/brightness', async (req, res) => {
    try {
        const { entity } = req.params;
        const { brightness } = req.body;
        
        if (brightness < 0 || brightness > 255) {
            return res.status(400).json({ error: 'Brightness must be between 0 and 255' });
        }
        
        const result = await lightingFunctions.turnOnLight(entity, { brightness });
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Set light color
router.post('/:entity/color', async (req, res) => {
    try {
        const { entity } = req.params;
        const { color } = req.body;
        
        // Validate color format (should be [r, g, b] array)
        if (!Array.isArray(color) || color.length !== 3 || 
            !color.every(c => Number.isInteger(c) && c >= 0 && c <= 255)) {
            return res.status(400).json({ 
                error: 'Color must be an array of three integers [r, g, b] between 0 and 255' 
            });
        }
        
        const result = await lightingFunctions.turnOnLight(entity, { rgb_color: color });
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Set light color temperature
router.post('/:entity/temperature', async (req, res) => {
    try {
        const { entity } = req.params;
        const { temperature } = req.body;
        
        // Color temperature is typically between 2000K (warm) and 6500K (cool)
        // Home Assistant uses mireds (micro reciprocal degrees)
        if (temperature < 153 || temperature > 500) {
            return res.status(400).json({ 
                error: 'Color temperature must be between 153 (6500K) and 500 (2000K) mireds' 
            });
        }
        
        const result = await lightingFunctions.turnOnLight(entity, { color_temp: temperature });
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Toggle light
router.post('/:entity/toggle', async (req, res) => {
    try {
        const { entity } = req.params;
        const webSocketService = req.app.locals.webSocketService;
        
        // Get current state
        let currentState = webSocketService.getEntityState(entity);
        if (!currentState) {
            currentState = await lightingFunctions.getState(entity);
        }
        
        let result;
        if (currentState.state === 'on') {
            result = await lightingFunctions.turnOffLight(entity);
        } else {
            result = await lightingFunctions.turnOnLight(entity);
        }
        
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Apply effect to light
router.post('/:entity/effect', async (req, res) => {
    try {
        const { entity } = req.params;
        const { effect, params } = req.body;
        
        const options = { effect };
        if (params) {
            Object.assign(options, params);
        }
        
        const result = await lightingFunctions.turnOnLight(entity, options);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get available effects for a light
router.get('/:entity/effects', async (req, res) => {
    try {
        const { entity } = req.params;
        const webSocketService = req.app.locals.webSocketService;
        
        // Get light state to check available effects
        let state = webSocketService.getEntityState(entity);
        if (!state) {
            state = await lightingFunctions.getState(entity);
        }
        
        const effects = state.attributes?.effect_list || [];
        
        res.json({
            entity: entity,
            effects: effects,
            current_effect: state.attributes?.effect || null
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Bulk light operations
router.post('/bulk', async (req, res) => {
    try {
        const { entities, operation, params } = req.body;
        
        if (!Array.isArray(entities) || entities.length === 0) {
            return res.status(400).json({ error: 'entities must be a non-empty array' });
        }
        
        const results = [];
        
        for (const entity of entities) {
            try {
                let result;
                switch (operation) {
                    case 'turn_on':
                        result = await lightingFunctions.turnOnLight(entity, params || {});
                        break;
                    case 'turn_off':
                        result = await lightingFunctions.turnOffLight(entity);
                        break;
                    case 'toggle':
                        const webSocketService = req.app.locals.webSocketService;
                        let currentState = webSocketService.getEntityState(entity);
                        if (!currentState) {
                            currentState = await lightingFunctions.getState(entity);
                        }
                        
                        if (currentState.state === 'on') {
                            result = await lightingFunctions.turnOffLight(entity);
                        } else {
                            result = await lightingFunctions.turnOnLight(entity, params || {});
                        }
                        break;
                    default:
                        result = { success: false, error: `Unknown operation: ${operation}` };
                }
                
                results.push({
                    entity: entity,
                    success: result.success !== false,
                    result: result
                });
            } catch (error) {
                results.push({
                    entity: entity,
                    success: false,
                    error: error.message
                });
            }
        }
        
        const successCount = results.filter(r => r.success).length;
        
        res.json({
            success: successCount === entities.length,
            total: entities.length,
            successful: successCount,
            failed: entities.length - successCount,
            results: results
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get multiple light states
router.post('/states', async (req, res) => {
    try {
        const { entities } = req.body;
        const webSocketService = req.app.locals.webSocketService;
        
        if (!Array.isArray(entities) || entities.length === 0) {
            return res.status(400).json({ error: 'entities must be a non-empty array' });
        }
        
        const states = {};
        
        for (const entity of entities) {
            try {
                // Try to get state from WebSocket cache first
                let state = webSocketService.getEntityState(entity);
                
                if (!state) {
                    // Fallback to direct API call
                    state = await lightingFunctions.getState(entity);
                }
                
                states[entity] = {
                    state: state.state,
                    attributes: state.attributes,
                    cached: !!webSocketService.getEntityState(entity)
                };
            } catch (error) {
                states[entity] = {
                    state: 'unavailable',
                    error: error.message,
                    cached: false
                };
            }
        }
        
        res.json({
            total: entities.length,
            states: states
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
