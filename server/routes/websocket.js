const express = require('express');
const router = express.Router();

// Get WebSocket health status
router.get('/health', (req, res) => {
    try {
        const webSocketService = req.app.locals.webSocketService;
        
        const healthStatus = {
            connected: webSocketService.isConnected(),
            authenticated: webSocketService.isAuthenticated?.() || false,
            last_message: webSocketService.getLastMessageTime?.() || null,
            entities_count: webSocketService.getEntitiesCount?.() || 0,
            subscriptions_active: webSocketService.hasActiveSubscriptions?.() || false
        };
        
        res.json(healthStatus);
    } catch (error) {
        res.status(500).json({ 
            error: error.message,
            connected: false,
            authenticated: false
        });
    }
});

// Get all cached entity states
router.get('/states', (req, res) => {
    try {
        const webSocketService = req.app.locals.webSocketService;
        
        const allStates = Object.fromEntries(webSocketService.getAllEntityStates());
        
        res.json({
            total_entities: Object.keys(allStates).length,
            states: allStates,
            last_updated: new Date().toISOString()
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get specific entity state from WebSocket cache
router.get('/entity/:entityId', (req, res) => {
    try {
        const { entityId } = req.params;
        const webSocketService = req.app.locals.webSocketService;
        
        const entityState = webSocketService.getEntityState(entityId);
        
        if (!entityState) {
            return res.status(404).json({ 
                error: `Entity ${entityId} not found in WebSocket cache`,
                entity_id: entityId,
                cached: false
            });
        }
        
        res.json({
            entity_id: entityId,
            state: entityState,
            cached: true,
            last_updated: entityState.last_updated || null
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
