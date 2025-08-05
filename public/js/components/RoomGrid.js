// Room Grid Component
const RoomGrid = {
    props: {
        rooms: {
            type: Object,
            default: () => ({})
        },
        moods: {
            type: Object,
            default: () => ({})
        }
    },
    emits: ['debug', 'refresh-rooms'],
    setup(props, { emit }) {
        const { computed, ref } = Vue;

        const lightControlModal = ref({
            visible: false,
            entity: '',
            name: '',
            roomKey: ''
        });

        const cameraModal = ref({
            visible: false,
            cameraEntity: '',
            roomName: ''
        });

        const filteredRooms = computed(() => {
            return Object.entries(props.rooms).filter(([key, room]) => room.light_count > 0);
        });

        const handleMoodChange = async (roomKey, mood) => {
            try {
                emit('debug', `RoomGrid: Setting mood ${mood} for room ${roomKey}`);
                const response = await fetch(`/api/rooms/${roomKey}/mood`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        mood: mood
                    })
                });

                if (!response.ok) {
                    throw new Error(`Failed to set mood: ${response.status}`);
                }

                const result = await response.json();
                if (window.showNotification && result.success) {
                    window.showNotification(`${result.room || roomKey} set to ${mood} mood`, 'success');
                }
                emit('debug', `RoomGrid: Successfully set mood ${mood} for room ${roomKey}`);
                
                // Emit event to parent to refresh room data
                emit('refresh-rooms');
                
            } catch (error) {
                emit('debug', `ERROR in RoomGrid mood change: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Failed to set mood for ${roomKey}`, 'error');
                }
                console.error('Failed to set mood:', error);
            }
        };

        const handleBrightnessChange = async (roomKey, brightness) => {
            try {
                emit('debug', `RoomGrid: Setting brightness ${brightness}% for room ${roomKey}`);
                
                // Get room data to access lights
                const room = props.rooms[roomKey];
                if (!room || !room.lights_status) {
                    throw new Error('Room or lights data not available');
                }

                // Handle turning lights off (0% brightness)
                if (brightness == 0) {
                    const lightsOn = room.lights_status.filter(light => light.state === 'on');
                    const promises = lightsOn.map(light => 
                        fetch(`/api/lights/${light.entity}/control`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ state: 'off' })
                        })
                    );
                    
                    await Promise.all(promises);
                    if (window.showNotification) {
                        window.showNotification(`${room.name} lights turned off`, 'success');
                    }
                    emit('debug', `RoomGrid: Successfully turned off lights in ${roomKey}`);
                    return;
                }

                // Convert percentage to brightness value (1-255)
                const brightnessValue = Math.max(1, Math.round((brightness / 100) * 255));

                // Get all lights in the room
                const allLights = room.lights_status || [];
                const lightsOn = allLights.filter(light => light.state === 'on');

                const promises = [];

                // Update brightness for lights that are already on
                lightsOn.forEach(light => {
                    promises.push(
                        fetch(`/api/lights/${light.entity}/control`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                state: 'on',
                                brightness: brightnessValue
                            })
                        })
                    );
                });

                // If no lights are on but brightness is being adjusted, turn on available lights
                if (lightsOn.length === 0 && brightnessValue > 0) {
                    allLights.filter(light => light.state === 'off' && light.state !== 'unavailable').forEach(light => {
                        promises.push(
                            fetch(`/api/lights/${light.entity}/control`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    state: 'on',
                                    brightness: brightnessValue
                                })
                            })
                        );
                    });
                }

                if (promises.length > 0) {
                    await Promise.all(promises);
                    if (window.showNotification) {
                        window.showNotification(`${room.name} brightness set to ${brightness}%`, 'success');
                    }
                } else {
                    if (window.showNotification) {
                        window.showNotification(`No lights available in ${room.name}`, 'warning');
                    }
                }

                emit('debug', `RoomGrid: Successfully set brightness ${brightness}% for room ${roomKey}`);
            } catch (error) {
                emit('debug', `ERROR in RoomGrid brightness change: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Failed to set brightness for ${roomKey}`, 'error');
                }
                console.error('Failed to set brightness:', error);
            }
        };

        const handleOpenLightControl = (entity, name, roomKey) => {
            lightControlModal.value = {
                visible: true,
                entity,
                name,
                roomKey
            };
            emit('debug', `RoomGrid: Opening light control for ${entity}`);
        };

        const closeLightControl = () => {
            lightControlModal.value.visible = false;
        };

        const handleOpenCamera = (cameraEntity, roomName) => {
            cameraModal.value = {
                visible: true,
                cameraEntity,
                roomName
            };
            emit('debug', `RoomGrid: Opening camera for ${roomName}: ${cameraEntity}`);
        };

        const closeCameraModal = () => {
            cameraModal.value.visible = false;
        };

        return {
            filteredRooms,
            lightControlModal,
            cameraModal,
            handleMoodChange,
            handleBrightnessChange,
            handleOpenLightControl,
            handleOpenCamera,
            closeLightControl,
            closeCameraModal
        };
    },
    template: `
        <div class="rooms-grid" id="roomsGrid">
            <room-card
                v-for="[roomKey, room] in filteredRooms"
                :key="roomKey"
                :room-key="roomKey"
                :room="room"
                :moods="moods"
                @mood-change="handleMoodChange"
                @brightness-change="handleBrightnessChange"
                @open-light-control="handleOpenLightControl"
                @open-camera="handleOpenCamera"
                @refresh-rooms="$emit('refresh-rooms')"
                @debug="$emit('debug', $event)">
            </room-card>
            
            <div v-if="filteredRooms.length === 0" class="no-rooms">
                <p>No rooms with lights found.</p>
                <p>Make sure your Home Assistant is configured and lights are available.</p>
            </div>

            <light-control-modal
                :visible="lightControlModal.visible"
                :entity="lightControlModal.entity"
                :name="lightControlModal.name"
                :room-key="lightControlModal.roomKey"
                @close="closeLightControl"
                @debug="$emit('debug', $event)">
            </light-control-modal>

            <camera-modal
                :visible="cameraModal.visible"
                :camera-entity="cameraModal.cameraEntity"
                :room-name="cameraModal.roomName"
                @close="closeCameraModal"
                @debug="$emit('debug', $event)">
            </camera-modal>
        </div>
    `
};
