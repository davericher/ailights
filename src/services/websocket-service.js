const WebSocket = require('ws');
const EventEmitter = require('events');
const { HA_URL, HA_TOKEN } = require('../config/config');

class HomeAssistantWebSocket extends EventEmitter {
    constructor() {
        super();
        this.ws = null;
        this.messageId = 1;
        this.authenticated = false;
        this.entityStates = new Map();
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 10;
        this.reconnectDelay = 5000;
        this.pingInterval = null;
        this.monitoredEntitySet = null;
    }

    connect() {
        const wsUrl = HA_URL.replace('http://', 'ws://').replace('https://', 'wss://') + '/api/websocket';
        console.log(`🔌 Connecting to Home Assistant WebSocket: ${wsUrl}`);
        
        this.ws = new WebSocket(wsUrl);
        
        this.ws.on('open', () => {
            console.log('✅ WebSocket connection established');
            this.reconnectAttempts = 0;
        });
        
        this.ws.on('message', (data) => {
            try {
                const message = JSON.parse(data);
                this.handleMessage(message);
            } catch (error) {
                console.error('❌ Error parsing WebSocket message:', error);
            }
        });
        
        this.ws.on('close', (code, reason) => {
            console.log(`🔌 WebSocket connection closed: ${code} - ${reason}`);
            this.authenticated = false;
            this.clearPingInterval();
            this.scheduleReconnect();
        });
        
        this.ws.on('error', (error) => {
            console.error('❌ WebSocket error:', error);
        });
    }

    handleMessage(message) {
        switch (message.type) {
            case 'auth_required':
                this.authenticate();
                break;
            case 'auth_ok':
                console.log('✅ Authentication successful');
                this.authenticated = true;
                this.emit('authenticated');
                this.startPing();
                this.subscribeToStateChanges();
                break;
            case 'auth_invalid':
                console.error('❌ Authentication failed');
                this.emit('auth_failed');
                break;
            case 'result':
                this.handleResult(message);
                break;
            case 'event':
                this.handleEvent(message);
                break;
            case 'pong':
                break;
            default:
                break;
        }
    }

    authenticate() {
        this.send({ type: 'auth', access_token: HA_TOKEN });
    }

    handleResult(message) {
        if (message.success && message.result && Array.isArray(message.result)) {
            const monitoredEntities = this.getMonitoredEntities();
            const monitoredSet = new Set(monitoredEntities);
            
            let storedCount = 0;
            message.result.forEach(state => {
                if (monitoredSet.has(state.entity_id)) {
                    this.entityStates.set(state.entity_id, state);
                    storedCount++;
                }
            });
            
            console.log(`📊 Filtered and stored ${storedCount} monitored entities (from ${message.result.length} total)`);
            this.emit('states_loaded', this.entityStates);
        }
    }

    handleEvent(message) {
        if (message.event && message.event.event_type === 'state_changed') {
            const eventData = message.event.data;
            const entityId = eventData.entity_id;
            const newState = eventData.new_state;
            const oldState = eventData.old_state;
            
            if (!this.isMonitoredEntity(entityId)) {
                return;
            }
            
            if (newState) {
                this.entityStates.set(entityId, newState);
                this.emit('state_changed', {
                    entity_id: entityId,
                    new_state: newState,
                    old_state: oldState
                });
                
                const oldValue = oldState?.state;
                const newValue = newState.state;
                if (oldValue !== newValue) {
                    console.log(`🔄 ${entityId}: ${oldValue} → ${newValue}`);
                }
            }
        }
    }

    subscribeToStateChanges() {
        const monitoredEntities = this.getMonitoredEntities();
        console.log(`📡 Subscribing to state changes (filtering to ${monitoredEntities.length} monitored entities)`);
        
        this.monitoredEntitySet = new Set(monitoredEntities);
        
        this.send({
            id: this.messageId++,
            type: 'subscribe_events',
            event_type: 'state_changed'
        });
        
        this.getAllStates();
        console.log('⚡ Filter active: Only monitoring', monitoredEntities.slice(0, 3).join(', ') + (monitoredEntities.length > 3 ? ` + ${monitoredEntities.length - 3} more` : ''));
    }

    getAllStates() {
        this.send({
            id: this.messageId++,
            type: 'get_states'
        });
    }

    getMonitoredEntities() {
        try {
            // Use data directory instead of config directory
            const roomsPath = require.resolve('../../data/rooms.json');
            delete require.cache[roomsPath];
            const { rooms, global_sensors } = require('../../data/rooms.json');
            const entities = new Set();
            
            if (global_sensors) {
                Object.values(global_sensors).forEach(entityId => {
                    if (entityId) entities.add(entityId);
                });
            }
            
            Object.values(rooms).forEach(room => {
                if (room.lights) {
                    room.lights.forEach(light => entities.add(light));
                }
                if (room.sensors) {
                    if (Array.isArray(room.sensors)) {
                        room.sensors.forEach(sensor => entities.add(sensor));
                    } else if (typeof room.sensors === 'object') {
                        Object.values(room.sensors).forEach(sensor => {
                            if (sensor) entities.add(sensor);
                        });
                    }
                }
                if (room.camera) {
                    entities.add(room.camera);
                }
            });
            
            return Array.from(entities);
        } catch (error) {
            console.error('❌ Error loading monitored entities:', error);
            return [];
        }
    }

    refreshMonitoredEntities() {
        const newMonitoredEntities = this.getMonitoredEntities();
        const oldMonitoredSet = this.monitoredEntitySet || new Set();
        const newMonitoredSet = new Set(newMonitoredEntities);
        
        // Check if there are any changes
        const added = newMonitoredEntities.filter(entity => !oldMonitoredSet.has(entity));
        const removed = Array.from(oldMonitoredSet).filter(entity => !newMonitoredSet.has(entity));
        
        if (added.length > 0 || removed.length > 0) {
            console.log(`🔄 Monitored entities updated:`);
            if (added.length > 0) {
                console.log(`  ➕ Added: ${added.join(', ')}`);
            }
            if (removed.length > 0) {
                console.log(`  ➖ Removed: ${removed.join(', ')}`);
                // Remove states for entities we're no longer monitoring
                removed.forEach(entityId => {
                    this.entityStates.delete(entityId);
                });
            }
            
            // Update the monitored set
            this.monitoredEntitySet = newMonitoredSet;
            
            // Get states for newly added entities
            if (added.length > 0 && this.authenticated) {
                this.getAllStates();
            }
            
            // Emit update event
            this.emit('monitored_entities_updated', {
                added,
                removed,
                total: newMonitoredEntities.length
            });
            
            return true; // Changes detected
        }
        
        return false; // No changes
    }

    isMonitoredEntity(entityId) {
        return this.monitoredEntitySet ? this.monitoredEntitySet.has(entityId) : false;
    }

    send(message) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(message));
        }
    }

    startPing() {
        this.pingInterval = setInterval(() => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                this.send({ id: this.messageId++, type: 'ping' });
            }
        }, 30000);
    }

    clearPingInterval() {
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }
    }

    scheduleReconnect() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
            
            console.log(`🔄 Reconnecting in ${delay/1000}s (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
            
            setTimeout(() => {
                if (!this.authenticated) {
                    this.connect();
                }
            }, delay);
        } else {
            console.error('❌ Max reconnection attempts reached');
            this.emit('max_reconnects_reached');
        }
    }

    disconnect() {
        this.clearPingInterval();
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        this.authenticated = false;
        this.entityStates.clear();
    }

    getEntityState(entityId) {
        return this.entityStates.get(entityId);
    }

    getAllEntityStates() {
        return this.entityStates;
    }

    getLightStates() {
        const lightStates = new Map();
        for (const [entityId, state] of this.entityStates) {
            if (entityId.startsWith('light.')) {
                lightStates.set(entityId, state);
            }
        }
        return lightStates;
    }

    getSensorStates() {
        const sensorStates = new Map();
        for (const [entityId, state] of this.entityStates) {
            if (entityId.startsWith('sensor.') || entityId.startsWith('binary_sensor.') || 
                entityId.startsWith('weather.') || entityId.startsWith('calendar.')) {
                sensorStates.set(entityId, state);
            }
        }
        return sensorStates;
    }

    getHealthStatus() {
        const monitoredEntities = this.getMonitoredEntities();
        const availableEntities = monitoredEntities.filter(entityId => this.entityStates.has(entityId));
        
        return {
            connected: this.authenticated,
            totalEntities: monitoredEntities.length,
            availableEntities: availableEntities.length,
            unavailableEntities: monitoredEntities.filter(entityId => !this.entityStates.has(entityId)),
            connectionAttempts: this.reconnectAttempts,
            filteredSubscription: true,
            efficiency: `${availableEntities.length} monitored vs ~1890 total HA entities`
        };
    }
}

module.exports = new HomeAssistantWebSocket();
