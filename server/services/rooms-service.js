const fs = require('fs');
const { ROOMS_CONFIG } = require('../../src/config/config');

class RoomsService {
    constructor() {
        this.roomsConfig = ROOMS_CONFIG;
    }

    saveRoomsAndRefreshSubscriptions(webSocketService) {
        try {
            fs.writeFileSync('./data/rooms.json', JSON.stringify(this.roomsConfig, null, 2));
            console.log('💾 Rooms configuration saved');
            
            // Refresh monitored entities in WebSocket service
            if (webSocketService) {
                const hasChanges = webSocketService.refreshMonitoredEntities();
                if (hasChanges) {
                    console.log('🔄 WebSocket subscriptions refreshed');
                }
            }
            
            return true;
        } catch (error) {
            console.error('❌ Error saving rooms configuration:', error);
            return false;
        }
    }

    getAllRooms() {
        return this.roomsConfig.rooms;
    }

    getRoom(roomKey) {
        return this.roomsConfig.rooms[roomKey];
    }

    addRoom(roomKey, roomData) {
        this.roomsConfig.rooms[roomKey] = roomData;
        return this.roomsConfig.rooms[roomKey];
    }

    deleteRoom(roomKey) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        const roomName = this.roomsConfig.rooms[roomKey].name;
        delete this.roomsConfig.rooms[roomKey];
        return roomName;
    }

    updateRoomName(roomKey, name) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        this.roomsConfig.rooms[roomKey].name = name;
        return true;
    }

    updateRoomCamera(roomKey, camera) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        if (camera) {
            this.roomsConfig.rooms[roomKey].camera = camera;
        } else {
            delete this.roomsConfig.rooms[roomKey].camera;
        }
        return true;
    }

    addLightToRoom(roomKey, entity) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        this.roomsConfig.rooms[roomKey].lights = this.roomsConfig.rooms[roomKey].lights || [];
        
        if (this.roomsConfig.rooms[roomKey].lights.includes(entity)) {
            return false; // Already exists
        }
        
        this.roomsConfig.rooms[roomKey].lights.push(entity);
        return true;
    }

    removeLightFromRoom(roomKey, entity) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        this.roomsConfig.rooms[roomKey].lights = this.roomsConfig.rooms[roomKey].lights || [];
        this.roomsConfig.rooms[roomKey].lights = this.roomsConfig.rooms[roomKey].lights.filter(l => l !== entity);
        return true;
    }

    addSensorToRoom(roomKey, sensorType, entity) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        this.roomsConfig.rooms[roomKey].sensors = this.roomsConfig.rooms[roomKey].sensors || {};
        this.roomsConfig.rooms[roomKey].sensors[sensorType] = entity;
        return true;
    }

    removeSensorFromRoom(roomKey, sensorType) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        this.roomsConfig.rooms[roomKey].sensors = this.roomsConfig.rooms[roomKey].sensors || {};
        delete this.roomsConfig.rooms[roomKey].sensors[sensorType];
        return true;
    }

    // Add fan management methods
    addFanToRoom(roomKey, entity) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        this.roomsConfig.rooms[roomKey].fans = this.roomsConfig.rooms[roomKey].fans || [];
        if (this.roomsConfig.rooms[roomKey].fans.includes(entity)) {
            return false;
        }
        this.roomsConfig.rooms[roomKey].fans.push(entity);
        return true;
    }

    removeFanFromRoom(roomKey, entity) {
        if (!this.roomsConfig.rooms[roomKey]) {
            return false;
        }
        this.roomsConfig.rooms[roomKey].fans = this.roomsConfig.rooms[roomKey].fans || [];
        this.roomsConfig.rooms[roomKey].fans = this.roomsConfig.rooms[roomKey].fans.filter(f => f !== entity);
        return true;
    }
}

module.exports = RoomsService;
