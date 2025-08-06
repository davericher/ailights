const express = require('express');
const router = express.Router();

// Get camera image/stream
router.get('/:entityId/image', async (req, res) => {
    try {
        const { entityId } = req.params;
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        
        // Proxy the camera image from Home Assistant
        const imageUrl = `${HA_URL}/api/camera_proxy/${entityId}`;
        
        const response = await fetch(imageUrl, {
            headers: {
                'Authorization': `Bearer ${HA_TOKEN}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        // Get the content type from the response
        const contentType = response.headers.get('content-type') || 'image/jpeg';
        
        // Set appropriate headers
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        
        // Stream the image data
        const buffer = await response.arrayBuffer();
        res.send(Buffer.from(buffer));
    } catch (error) {
        res.status(500).json({ 
            error: error.message,
            entity_id: req.params.entityId
        });
    }
});

// Get camera stream URL
router.get('/:entityId/stream', async (req, res) => {
    try {
        const { entityId } = req.params;
        const { HA_URL, HA_TOKEN } = require('../../src/config/config');
        const lightingFunctions = require('../../src/utils/lighting-functions');
        
        // Get camera entity state to check for stream URL
        const entityState = await lightingFunctions.getState(entityId);
        
        if (entityState.state === 'unavailable') {
            return res.status(404).json({ 
                error: `Camera ${entityId} is unavailable`
            });
        }
        
        const streamUrl = entityState.attributes?.entity_picture;
        
        if (!streamUrl) {
            return res.status(404).json({ 
                error: `No stream URL available for camera ${entityId}`
            });
        }
        
        // Return the stream URL (relative to Home Assistant)
        res.json({
            entity_id: entityId,
            stream_url: `${HA_URL}${streamUrl}`,
            proxy_url: `/api/camera/${entityId}/image`,
            entity_picture: streamUrl
        });
    } catch (error) {
        res.status(500).json({ 
            error: error.message,
            entity_id: req.params.entityId
        });
    }
});

module.exports = router;
