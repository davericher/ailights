const haWebSocket = require('../../src/services/websocket-service');

class WebSocketService {
    constructor() {
        // Delegate to the existing websocket service
        this.haWebSocket = haWebSocket;
    }

    connect() {
        return this.haWebSocket.connect();
    }

    disconnect() {
        return this.haWebSocket.disconnect();
    }

    on(event, callback) {
        return this.haWebSocket.on(event, callback);
    }

    // Connection status methods
    isConnected() {
        return this.haWebSocket.authenticated;
    }

    isAuthenticated() {
        return this.haWebSocket.authenticated;
    }

    // Data access methods
    getHealthStatus() {
        return this.haWebSocket.getHealthStatus();
    }

    getAllEntityStates() {
        return this.haWebSocket.getAllEntityStates();
    }

    getLightStates() {
        return this.haWebSocket.getLightStates();
    }

    getSensorStates() {
        return this.haWebSocket.getSensorStates();
    }

    getEntityState(entityId) {
        return this.haWebSocket.getEntityState(entityId);
    }

    // Additional helper methods for routes
    getEntitiesCount() {
        return this.haWebSocket.entityStates ? this.haWebSocket.entityStates.size : 0;
    }

    getLastMessageTime() {
        // This could be enhanced if needed, for now return null
        return null;
    }

    hasActiveSubscriptions() {
        return this.haWebSocket.authenticated && this.haWebSocket.monitoredEntitySet && this.haWebSocket.monitoredEntitySet.size > 0;
    }

    getSubscriptionsCount() {
        return this.haWebSocket.monitoredEntitySet ? this.haWebSocket.monitoredEntitySet.size : 0;
    }

    getConnectionAttempts() {
        return this.haWebSocket.reconnectAttempts || 0;
    }

    refreshMonitoredEntities() {
        return this.haWebSocket.refreshMonitoredEntities();
    }
}

module.exports = WebSocketService;
