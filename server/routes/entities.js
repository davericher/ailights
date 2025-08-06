const express = require('express');
const router = express.Router();

// Get all available entities from Home Assistant
router.get('/', async (req, res) => {
    try {
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        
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
        
        // Filter and categorize entities
        const categorized = {
            lights: [],
            sensors: [],
            cameras: [],
            switches: [],
            climate: [],
            other: []
        };
        
        entities.forEach(entity => {
            const domain = entity.entity_id.split('.')[0];
            const entityInfo = {
                entity_id: entity.entity_id,
                friendly_name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                domain: domain,
                last_changed: entity.last_changed,
                attributes: entity.attributes
            };
            
            switch (domain) {
                case 'light':
                    categorized.lights.push(entityInfo);
                    break;
                case 'sensor':
                case 'binary_sensor':
                    categorized.sensors.push(entityInfo);
                    break;
                case 'camera':
                    categorized.cameras.push(entityInfo);
                    break;
                case 'switch':
                    categorized.switches.push(entityInfo);
                    break;
                case 'climate':
                    categorized.climate.push(entityInfo);
                    break;
                default:
                    categorized.other.push(entityInfo);
            }
        });
        
        // Sort each category by friendly name
        Object.keys(categorized).forEach(category => {
            categorized[category].sort((a, b) => 
                (a.friendly_name || a.entity_id).localeCompare(b.friendly_name || b.entity_id)
            );
        });
        
        res.json({
            total: entities.length,
            categories: categorized,
            counts: {
                lights: categorized.lights.length,
                sensors: categorized.sensors.length,
                cameras: categorized.cameras.length,
                switches: categorized.switches.length,
                climate: categorized.climate.length,
                other: categorized.other.length
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get entities by domain/type
router.get('/domain/:domain', async (req, res) => {
    try {
        const { domain } = req.params;
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        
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
        
        // Filter by domain
        const domainEntities = entities
            .filter(entity => entity.entity_id.startsWith(`${domain}.`))
            .map(entity => ({
                entity_id: entity.entity_id,
                friendly_name: entity.attributes.friendly_name || entity.entity_id,
                state: entity.state,
                domain: domain,
                last_changed: entity.last_changed,
                attributes: entity.attributes
            }))
            .sort((a, b) => 
                (a.friendly_name || a.entity_id).localeCompare(b.friendly_name || b.entity_id)
            );
        
        res.json({
            domain: domain,
            count: domainEntities.length,
            entities: domainEntities
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Search entities by name or ID
router.get('/search', async (req, res) => {
    try {
        const { q, domain, limit = 50 } = req.query;
        
        if (!q) {
            return res.status(400).json({ error: 'Query parameter "q" is required' });
        }
        
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        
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
        const searchTerm = q.toLowerCase();
        
        // Filter and search
        let filteredEntities = entities.filter(entity => {
            const matchesQuery = 
                entity.entity_id.toLowerCase().includes(searchTerm) ||
                (entity.attributes.friendly_name && 
                 entity.attributes.friendly_name.toLowerCase().includes(searchTerm));
            
            const matchesDomain = !domain || entity.entity_id.startsWith(`${domain}.`);
            
            return matchesQuery && matchesDomain;
        });
        
        // Limit results
        filteredEntities = filteredEntities.slice(0, parseInt(limit));
        
        const results = filteredEntities.map(entity => ({
            entity_id: entity.entity_id,
            friendly_name: entity.attributes.friendly_name || entity.entity_id,
            state: entity.state,
            domain: entity.entity_id.split('.')[0],
            last_changed: entity.last_changed,
            attributes: entity.attributes
        }));
        
        res.json({
            query: q,
            domain: domain || 'all',
            limit: parseInt(limit),
            count: results.length,
            total_matches: entities.filter(entity => {
                const matchesQuery = 
                    entity.entity_id.toLowerCase().includes(searchTerm) ||
                    (entity.attributes.friendly_name && 
                     entity.attributes.friendly_name.toLowerCase().includes(searchTerm));
                const matchesDomain = !domain || entity.entity_id.startsWith(`${domain}.`);
                return matchesQuery && matchesDomain;
            }).length,
            entities: results
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all cameras with current states
router.get('/cameras', async (req, res) => {
    try {
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        const webSocketService = req.app.locals.webSocketService;
        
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
        
        const cameras = entities
            .filter(entity => entity.entity_id.startsWith('camera.'))
            .map(entity => {
                // Check if we have cached state from WebSocket
                const cachedState = webSocketService.getEntityState(entity.entity_id);
                const useCache = !!cachedState;
                const currentState = cachedState || entity;
                
                return {
                    entity_id: entity.entity_id,
                    friendly_name: currentState.attributes?.friendly_name || entity.entity_id,
                    state: currentState.state,
                    entity_picture: currentState.attributes?.entity_picture,
                    supported_features: currentState.attributes?.supported_features,
                    cached: useCache,
                    last_changed: currentState.last_changed
                };
            })
            .sort((a, b) => 
                (a.friendly_name || a.entity_id).localeCompare(b.friendly_name || b.entity_id)
            );
        
        res.json({
            count: cameras.length,
            cameras_available: cameras.filter(c => c.state !== 'unavailable').length,
            cameras_unavailable: cameras.filter(c => c.state === 'unavailable').length,
            cameras: cameras
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get specific entity details
router.get('/:entityId', async (req, res) => {
    try {
        const { entityId } = req.params;
        const webSocketService = req.app.locals.webSocketService;
        const lightingFunctions = require('../../src/utils/lighting-functions');
        
        // Try to get from WebSocket cache first
        let entityState = webSocketService.getEntityState(entityId);
        let fromCache = true;
        
        if (!entityState) {
            // Fallback to direct API call
            try {
                entityState = await lightingFunctions.getState(entityId);
                fromCache = false;
            } catch (error) {
                return res.status(404).json({ error: `Entity ${entityId} not found` });
            }
        }
        
        const entityDetails = {
            entity_id: entityId,
            friendly_name: entityState.attributes?.friendly_name || entityId,
            state: entityState.state,
            domain: entityId.split('.')[0],
            last_changed: entityState.last_changed,
            last_updated: entityState.last_updated,
            attributes: entityState.attributes,
            from_cache: fromCache
        };
        
        // Add domain-specific information
        const domain = entityId.split('.')[0];
        
        if (domain === 'light') {
            entityDetails.light_info = {
                brightness: entityState.attributes?.brightness,
                color_mode: entityState.attributes?.color_mode,
                rgb_color: entityState.attributes?.rgb_color,
                color_temp: entityState.attributes?.color_temp,
                effect: entityState.attributes?.effect,
                supported_features: entityState.attributes?.supported_features,
                effect_list: entityState.attributes?.effect_list
            };
        } else if (domain === 'sensor') {
            entityDetails.sensor_info = {
                unit_of_measurement: entityState.attributes?.unit_of_measurement,
                device_class: entityState.attributes?.device_class,
                state_class: entityState.attributes?.state_class
            };
        } else if (domain === 'camera') {
            entityDetails.camera_info = {
                entity_picture: entityState.attributes?.entity_picture,
                supported_features: entityState.attributes?.supported_features
            };
        }
        
        res.json(entityDetails);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get entity history (if available)
router.get('/:entityId/history', async (req, res) => {
    try {
        const { entityId } = req.params;
        const { start_time, end_time } = req.query;
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        
        // Default to last 24 hours if no time range specified
        const endTime = end_time ? new Date(end_time) : new Date();
        const startTime = start_time ? new Date(start_time) : new Date(endTime.getTime() - 24 * 60 * 60 * 1000);
        
        const historyUrl = `${HA_URL}/api/history/period/${startTime.toISOString()}?filter_entity_id=${entityId}&end_time=${endTime.toISOString()}`;
        
        const response = await fetch(historyUrl, {
            headers: {
                'Authorization': `Bearer ${HA_TOKEN}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const history = await response.json();
        
        res.json({
            entity_id: entityId,
            start_time: startTime.toISOString(),
            end_time: endTime.toISOString(),
            history: history[0] || []
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all lights with current states
router.get('/lights/all', async (req, res) => {
    try {
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        const webSocketService = req.app.locals.webSocketService;
        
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
            .map(entity => {
                // Check if we have cached state from WebSocket
                const cachedState = webSocketService.getEntityState(entity.entity_id);
                const useCache = !!cachedState;
                const currentState = cachedState || entity;
                
                return {
                    entity_id: entity.entity_id,
                    friendly_name: currentState.attributes?.friendly_name || entity.entity_id,
                    state: currentState.state,
                    brightness: currentState.attributes?.brightness,
                    brightness_pct: currentState.attributes?.brightness ? 
                        Math.round((currentState.attributes.brightness / 255) * 100) : null,
                    rgb_color: currentState.attributes?.rgb_color,
                    color_temp: currentState.attributes?.color_temp,
                    effect: currentState.attributes?.effect,
                    cached: useCache,
                    last_changed: currentState.last_changed
                };
            })
            .sort((a, b) => 
                (a.friendly_name || a.entity_id).localeCompare(b.friendly_name || b.entity_id)
            );
        
        res.json({
            count: lights.length,
            lights_on: lights.filter(l => l.state === 'on').length,
            lights_off: lights.filter(l => l.state === 'off').length,
            lights_unavailable: lights.filter(l => l.state === 'unavailable').length,
            lights: lights
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Validate entity existence
router.post('/validate', async (req, res) => {
    try {
        const { entities } = req.body;
        
        if (!Array.isArray(entities) || entities.length === 0) {
            return res.status(400).json({ error: 'entities must be a non-empty array' });
        }
        
        const lightingFunctions = require('../../src/utils/lighting-functions');
        const webSocketService = req.app.locals.webSocketService;
        
        const validationResults = {};
        
        for (const entityId of entities) {
            try {
                // Try WebSocket cache first
                let state = webSocketService.getEntityState(entityId);
                let fromCache = true;
                
                if (!state) {
                    // Fallback to direct API call
                    state = await lightingFunctions.getState(entityId);
                    fromCache = false;
                }
                
                validationResults[entityId] = {
                    exists: true,
                    available: state.state !== 'unavailable',
                    state: state.state,
                    domain: entityId.split('.')[0],
                    friendly_name: state.attributes?.friendly_name || entityId,
                    from_cache: fromCache
                };
            } catch (error) {
                validationResults[entityId] = {
                    exists: false,
                    available: false,
                    error: error.message,
                    from_cache: false
                };
            }
        }
        
        const summary = {
            total: entities.length,
            valid: Object.values(validationResults).filter(r => r.exists).length,
            available: Object.values(validationResults).filter(r => r.available).length,
            from_cache: Object.values(validationResults).filter(r => r.from_cache).length
        };
        
        res.json({
            summary: summary,
            results: validationResults
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
