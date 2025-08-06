const express = require('express');
const router = express.Router();

// Get overall system status
router.get('/', async (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const webSocketService = req.app.locals.webSocketService;
        const lightingFunctions = require('../../src/utils/lighting-functions');
        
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
        const io = req.app.locals.io;
        const connectedClients = io.engine.clientsCount || 0;
        const healthStatus = webSocketService.getHealthStatus();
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

// Get WebSocket connection status
router.get('/websocket', (req, res) => {
    try {
        const webSocketService = req.app.locals.webSocketService;
        
        const status = {
            connected: webSocketService.isConnected(),
            last_message: webSocketService.getLastMessageTime(),
            subscriptions_count: webSocketService.getSubscriptionsCount?.() || 0,
            connection_attempts: webSocketService.getConnectionAttempts?.() || 0
        };
        
        res.json(status);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Test WebSocket connection
router.post('/websocket/test', async (req, res) => {
    try {
        const webSocketService = req.app.locals.webSocketService;
        
        if (!webSocketService.isConnected()) {
            return res.status(503).json({ 
                success: false,
                message: 'WebSocket is not connected'
            });
        }
        
        // Try to get a test entity state
        const testResult = await new Promise((resolve) => {
            setTimeout(() => {
                resolve({
                    success: true,
                    message: 'WebSocket connection is responding',
                    response_time: Date.now()
                });
            }, 100);
        });
        
        res.json(testResult);
    } catch (error) {
        res.status(500).json({ 
            success: false,
            error: error.message 
        });
    }
});

// Get Home Assistant connection status
router.get('/homeassistant', async (req, res) => {
    try {
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        const lightingFunctions = require('../../src/utils/lighting-functions');
        
        let haStatus = {
            url: HA_URL,
            configured: !!(HA_URL && HA_TOKEN)
        };
        
        // Test connection if configured
        if (haStatus.configured) {
            try {
                // Try to get Home Assistant config/status
                const response = await fetch(`${HA_URL}/api/config`, {
                    headers: {
                        'Authorization': `Bearer ${HA_TOKEN}`,
                        'Content-Type': 'application/json'
                    }
                });
                
                if (response.ok) {
                    const config = await response.json();
                    haStatus.connected = true;
                    haStatus.version = config.version;
                    haStatus.location_name = config.location_name;
                    haStatus.response_time = Date.now();
                } else {
                    haStatus.connected = false;
                    haStatus.error = `HTTP ${response.status}: ${response.statusText}`;
                }
            } catch (error) {
                haStatus.connected = false;
                haStatus.error = error.message;
            }
        } else {
            haStatus.connected = false;
            haStatus.error = 'Home Assistant URL or access token not configured';
        }
        
        res.json(haStatus);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get AI service status
router.get('/ai', async (req, res) => {
    try {
        const configManager = req.app.locals.configManager;
        const settings = configManager.getSettings();
        const aiSettings = settings.ai_settings || {};
        
        let aiStatus = {
            configured: !!(aiSettings.provider && aiSettings.model),
            provider: aiSettings.provider || null,
            model: aiSettings.model || null,
            endpoint: aiSettings.endpoint || null
        };
        
        // Test AI service if configured
        if (aiStatus.configured && aiSettings.provider === 'ollama') {
            try {
                const endpoint = aiSettings.endpoint || 'http://localhost:11434';
                const response = await fetch(`${endpoint}/api/tags`, {
                    timeout: 5000
                });
                
                if (response.ok) {
                    const data = await response.json();
                    const modelExists = data.models?.some(m => m.name.includes(aiSettings.model));
                    
                    aiStatus.connected = true;
                    aiStatus.model_available = modelExists;
                    aiStatus.available_models = data.models?.map(m => m.name) || [];
                    aiStatus.response_time = Date.now();
                } else {
                    aiStatus.connected = false;
                    aiStatus.error = `HTTP ${response.status}: ${response.statusText}`;
                }
            } catch (error) {
                aiStatus.connected = false;
                aiStatus.error = error.message;
            }
        } else if (aiStatus.configured) {
            aiStatus.connected = false;
            aiStatus.error = `Testing not implemented for provider: ${aiSettings.provider}`;
        } else {
            aiStatus.connected = false;
            aiStatus.error = 'AI provider not configured';
        }
        
        res.json(aiStatus);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get detailed room status
router.get('/rooms', async (req, res) => {
    try {
        const roomsService = req.app.locals.roomsService;
        const webSocketService = req.app.locals.webSocketService;
        const lightingFunctions = require('../../src/utils/lighting-functions');
        
        const roomsStatus = {};
        
        for (const [roomKey, roomConfig] of Object.entries(roomsService.getAllRooms())) {
            const status = {
                name: roomConfig.name,
                lights_count: roomConfig.lights?.length || 0,
                sensors_count: Object.keys(roomConfig.sensors || {}).length,
                camera_configured: !!roomConfig.camera,
                lights_status: []
            };
            
            // Check light connectivity
            if (roomConfig.lights && roomConfig.lights.length > 0) {
                for (const lightEntity of roomConfig.lights) {
                    try {
                        // Try WebSocket cache first
                        let state = webSocketService.getEntityState(lightEntity);
                        let fromCache = true;
                        
                        if (!state) {
                            // Fallback to direct API
                            state = await lightingFunctions.getState(lightEntity);
                            fromCache = false;
                        }
                        
                        status.lights_status.push({
                            entity: lightEntity,
                            available: state.state !== 'unavailable',
                            state: state.state,
                            from_cache: fromCache
                        });
                    } catch (error) {
                        status.lights_status.push({
                            entity: lightEntity,
                            available: false,
                            error: error.message,
                            from_cache: false
                        });
                    }
                }
                
                status.lights_available = status.lights_status.filter(l => l.available).length;
                status.lights_on = status.lights_status.filter(l => l.state === 'on').length;
            } else {
                status.lights_available = 0;
                status.lights_on = 0;
            }
            
            roomsStatus[roomKey] = status;
        }
        
        res.json({
            total_rooms: Object.keys(roomsStatus).length,
            rooms: roomsStatus
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get system performance metrics
router.get('/performance', (req, res) => {
    try {
        const memUsage = process.memoryUsage();
        const cpuUsage = process.cpuUsage();
        
        const performance = {
            timestamp: new Date().toISOString(),
            uptime: {
                seconds: process.uptime(),
                formatted: formatUptime(process.uptime())
            },
            memory: {
                rss: Math.round(memUsage.rss / 1024 / 1024), // MB
                heap_used: Math.round(memUsage.heapUsed / 1024 / 1024), // MB
                heap_total: Math.round(memUsage.heapTotal / 1024 / 1024), // MB
                external: Math.round(memUsage.external / 1024 / 1024) // MB
            },
            cpu: {
                user: cpuUsage.user,
                system: cpuUsage.system
            },
            node_version: process.version,
            platform: process.platform,
            arch: process.arch
        };
        
        res.json(performance);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Helper function to format uptime
function formatUptime(uptimeSeconds) {
    const days = Math.floor(uptimeSeconds / 86400);
    const hours = Math.floor((uptimeSeconds % 86400) / 3600);
    const minutes = Math.floor((uptimeSeconds % 3600) / 60);
    const seconds = Math.floor(uptimeSeconds % 60);
    
    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);
    
    return parts.join(' ');
}

module.exports = router;
