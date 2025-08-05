// Main Vue.js Application
const { createApp, ref, reactive, computed, onMounted, onUnmounted, nextTick } = Vue;

// Global state management
const globalState = reactive({
    rooms: {},
    moods: {},
    currentSettings: {},
    socket: null,
    isConnected: false,
    debugMode: false
});

// Main App Component
const App = {
    setup() {
        const rooms = ref({});
        const moods = ref({});
        const currentSettings = ref({});
        const status = ref({
            weather: '',
            timeOfDay: '',
            workHours: '',
            holiday: ''
        });
        const socket = ref(null);
        const isConnected = ref(false);
        const websocketStatus = ref('Loading...');
        const websocketColor = ref('#999999');
        const debugMode = ref(false);
        const debugMessages = ref([]);
        const showSettingsModal = ref(false);

        // Helper functions
        const toTitleCase = (str) => {
            if (!str) return '';
            return str.toLowerCase().split(' ').map(word => 
                word.charAt(0).toUpperCase() + word.slice(1)
            ).join(' ');
        };

        const getWeatherIcon = (weather) => {
            const iconMap = {
                'clear': '☀️',
                'sunny': '☀️',
                'partlycloudy': '⛅',
                'cloudy': '☁️',
                'overcast': '☁️',
                'fog': '🌫️',
                'rainy': '🌧️',
                'snowy': '🌨️',
                'windy': '💨',
                'lightning': '⛈️',
                'exceptional': '🌪️'
            };
            return iconMap[weather?.toLowerCase()] || '🌤️';
        };

        const formatWeatherText = (weather) => {
            const formatMap = {
                'partlycloudy': 'Partly Cloudy',
                'clear': 'Clear',
                'cloudy': 'Cloudy',
                'overcast': 'Overcast',
                'fog': 'Foggy',
                'rainy': 'Rainy',
                'snowy': 'Snowy',
                'windy': 'Windy',
                'lightning': 'Stormy',
                'exceptional': 'Severe Weather'
            };
            return formatMap[weather?.toLowerCase()] || toTitleCase(weather || '');
        };

        // Debug helper
        const debugLog = (...args) => {
            console.log(...args);
            if (debugMode.value) {
                const message = args.map(arg => 
                    typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
                ).join(' ');
                debugMessages.value.push(message);
                // Keep only last 20 messages
                if (debugMessages.value.length > 20) {
                    debugMessages.value.shift();
                }
            }
        };

        const clearDebug = () => {
            debugMessages.value = [];
        };

        const toggleDebug = () => {
            debugMode.value = !debugMode.value;
            if (!debugMode.value) {
                debugMessages.value = [];
            }
        };

        const openSettings = async () => {
            debugLog('App: Opening settings modal');
            
            // Test API endpoints manually
            try {
                debugLog('App: Testing /api/moods endpoint...');
                const moodsResponse = await fetch('/api/moods');
                const moodsData = await moodsResponse.json();
                debugLog('App: Direct moods API call result:', Object.keys(moodsData || {}).length, 'moods');
                
                debugLog('App: Testing /api/settings endpoint...');
                const settingsResponse = await fetch('/api/settings');
                const settingsData = await settingsResponse.json();
                debugLog('App: Direct settings API call result:', Object.keys(settingsData || {}).length, 'keys');
            } catch (error) {
                debugLog('App: ERROR in direct API calls:', error.message);
            }
            
            // Ensure moods and settings are loaded before opening modal
            if (!moods.value || Object.keys(moods.value).length === 0) {
                debugLog('App: Moods not loaded, loading now...');
                try {
                    await loadMoods();
                    debugLog('App: Moods loaded successfully');
                } catch (error) {
                    debugLog('App: ERROR loading moods:', error.message);
                }
            }
            
            if (!currentSettings.value || Object.keys(currentSettings.value).length === 0) {
                debugLog('App: Settings not loaded, loading now...');
                try {
                    await loadSettings();
                    debugLog('App: Settings loaded successfully');
                } catch (error) {
                    debugLog('App: ERROR loading settings:', error.message);
                }
            }
            
            debugLog('App: moods.value type:', typeof moods.value);
            debugLog('App: moods.value is null/undefined:', moods.value == null);
            debugLog('App: moods.value keys:', Object.keys(moods.value || {}));
            debugLog('App: moods.value length:', Object.keys(moods.value || {}).length);
            debugLog('App: First mood sample:', Object.keys(moods.value || {})[0], moods.value ? moods.value[Object.keys(moods.value || {})[0]] : 'N/A');
            debugLog('App: Current settings data keys:', Object.keys(currentSettings.value || {}));
            
            showSettingsModal.value = true;
        };

        const closeSettings = async () => {
            showSettingsModal.value = false;
            // Reload settings to get any updates
            await loadSettings();
        };

        // Socket.IO initialization
        const initSocket = () => {
            socket.value = io();
            
            socket.value.on('connect', () => {
                debugLog('🔌 Connected to server');
                isConnected.value = true;
                showNotification('Connected to server', 'success');
            });
            
            socket.value.on('disconnect', () => {
                debugLog('❌ Disconnected from server');
                isConnected.value = false;
                showNotification('Disconnected from server', 'error');
            });
            
            socket.value.on('entity_state_changed', (data) => {
                debugLog('🔄 Entity state changed: ' + JSON.stringify(data));
                // Update UI for specific entity if it's visible
                updateEntityInUI(data);
            });
            
            socket.value.on('entities_updated', (updateInfo) => {
                debugLog('🔄 Monitored entities updated: ' + JSON.stringify(updateInfo));
                showNotification(`Entities updated: +${updateInfo.added.length} -${updateInfo.removed.length}`, 'info');
            });
            
            socket.value.on('websocket_status', (statusData) => {
                debugLog('📡 WebSocket status: ' + JSON.stringify(statusData));
                updateWebSocketStatus(statusData);
            });

            globalState.socket = socket.value;
        };

        // Update WebSocket status display
        const updateWebSocketStatus = (health) => {
            if (health.connected) {
                websocketStatus.value = `Connected (${health.availableEntities}/${health.totalEntities} entities)`;
                websocketColor.value = '#4CAF50';
            } else if (health.error) {
                websocketStatus.value = 'Error';
                websocketColor.value = '#f44336';
            } else {
                websocketStatus.value = `Disconnected (${health.connectionAttempts || 0} attempts)`;
                websocketColor.value = '#f44336';
            }
        };

        // Update entity in UI based on state change
        const updateEntityInUI = (stateChange) => {
            const { entity_id, new_state } = stateChange;
            
            // Find and update room entities
            Object.keys(rooms.value).forEach(roomName => {
                const room = rooms.value[roomName];
                
                // Update main entities object
                if (room.entities && room.entities[entity_id]) {
                    room.entities[entity_id] = new_state;
                    debugLog(`Updated ${entity_id} in room ${roomName}: ${new_state.state}`);
                }
                
                // Update lights_status array for light dots
                if (room.lights_status) {
                    const lightIndex = room.lights_status.findIndex(light => light.entity === entity_id);
                    if (lightIndex !== -1) {
                        // Update the light with new state and color information
                        room.lights_status[lightIndex] = {
                            ...room.lights_status[lightIndex],
                            state: new_state.state,
                            brightness: new_state.attributes?.brightness || room.lights_status[lightIndex].brightness,
                            color: new_state.attributes?.rgb_color || room.lights_status[lightIndex].color
                        };
                        
                        // Update room statistics
                        room.lights_on = room.lights_status.filter(light => light.state === 'on').length;
                        
                        debugLog(`Updated light ${entity_id} in room ${roomName} lights_status: ${new_state.state}`);
                    }
                }
            });
        };

        // Notification system
        const showNotification = (message, type = 'info') => {
            // Simple notification implementation
            console.log(`${type.toUpperCase()}: ${message}`);
            debugLog(`NOTIFICATION [${type}]: ${message}`);
            
            // Use global notification system if available
            if (typeof window !== 'undefined' && window.showNotification) {
                window.showNotification(message, type);
            }
        };

        // API Methods
        const loadMoods = async () => {
            try {
                debugLog('loadMoods: Starting API call to /api/moods');
                const response = await fetch('/api/moods');
                
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
                }
                
                const moodsData = await response.json();
                debugLog(`loadMoods: Received ${Object.keys(moodsData || {}).length} moods from API`);
                
                if (!moodsData || typeof moodsData !== 'object' || Object.keys(moodsData).length === 0) {
                    throw new Error('Invalid moods data received');
                }
                
                moods.value = moodsData;
                globalState.moods = moodsData;
                debugLog(`loadMoods: Successfully loaded ${Object.keys(moods.value).length} moods`);
                
            } catch (error) {
                debugLog(`ERROR in loadMoods: ${error.message}`);
                throw error;
            }
        };

        const loadRooms = async () => {
            try {
                debugLog('loadRooms: Starting API call to /api/rooms');
                const response = await fetch('/api/rooms');
                const roomsData = await response.json();
                rooms.value = roomsData;
                globalState.rooms = roomsData;
                debugLog(`loadRooms: Successfully loaded ${Object.keys(roomsData).length} rooms`);
            } catch (error) {
                debugLog(`ERROR in loadRooms: ${error.message}`);
                throw error;
            }
        };

        const loadSettings = async () => {
            try {
                debugLog('loadSettings: Starting API call to /api/settings');
                const response = await fetch('/api/settings');
                if (!response.ok) {
                    throw new Error(`Failed to load settings: ${response.status}`);
                }
                const settingsData = await response.json();
                currentSettings.value = settingsData;
                globalState.currentSettings = settingsData;
                debugLog('loadSettings: Settings loaded successfully');
                debugLog(`loadSettings: Settings keys: ${Object.keys(settingsData || {}).join(', ')}`);
            } catch (error) {
                debugLog(`ERROR in loadSettings: ${error.message}`);
                throw error;
            }
        };

        // Load system status
        const loadStatus = async () => {
            try {
                const response = await fetch('/api/status');
                const statusData = await response.json();
                
                // Format status data
                const weatherIcon = getWeatherIcon(statusData.weather);
                const weatherText = formatWeatherText(statusData.weather);
                status.value.weather = `${weatherIcon} ${weatherText}`;
                status.value.timeOfDay = toTitleCase(statusData.time_of_day);
                status.value.workHours = statusData.work_hours ? 'Yes' : 'No';
                status.value.holiday = statusData.holiday ? toTitleCase(statusData.holiday) : 'None';
                
                debugLog('loadStatus: Status loaded successfully');
            } catch (error) {
                debugLog(`ERROR in loadStatus: ${error.message}`);
                console.error('Failed to load status:', error);
            }
        };

        // Load WebSocket status
        const loadWebSocketStatus = async () => {
            try {
                const response = await fetch('/api/websocket/health');
                const health = await response.json();
                updateWebSocketStatus(health);
            } catch (error) {
                debugLog(`ERROR in loadWebSocketStatus: ${error.message}`);
                updateWebSocketStatus({ connected: false, error: true });
            }
        };

        // Global controls
        const globalLights = async (action) => {
            try {
                debugLog(`globalLights: Executing ${action} for all rooms`);
                const response = await fetch(`/api/lights/${action}`, {
                    method: 'POST'
                });
                
                if (!response.ok) {
                    throw new Error(`Failed to ${action} lights: ${response.status}`);
                }
                
                const result = await response.json();
                debugLog(`globalLights: Successfully executed ${action} for all rooms`);
                showNotification(`All lights turned ${action}`, 'success');
                
                // Refresh rooms to get updated states
                await loadRooms();
            } catch (error) {
                debugLog(`ERROR in globalLights: ${error.message}`);
                showNotification(`Failed to ${action} all lights`, 'error');
            }
        };

        const handleSettingsRefresh = async () => {
            // Reload both rooms and settings when settings modal requests refresh
            await loadRooms();
            await loadSettings();
        };

        const refreshAll = async () => {
            try {
                debugLog('refreshAll: Refreshing all data');
                await Promise.all([
                    loadRooms(),
                    loadStatus(),
                    loadWebSocketStatus()
                ]);
                debugLog('refreshAll: All data refreshed successfully');
                showNotification('Data refreshed', 'success');
            } catch (error) {
                debugLog(`ERROR in refreshAll: ${error.message}`);
                showNotification('Failed to refresh data', 'error');
            }
        };

        // Initialize the application
        const init = async () => {
            try {
                debugLog('App: Initializing application');
                await loadMoods();
                await loadRooms();
                await loadSettings();
                await loadStatus();
                await loadWebSocketStatus();
                
                // Initialize Socket.IO
                initSocket();
                
                // Set up periodic updates
                setInterval(loadStatus, 60000); // Every minute
                setInterval(loadWebSocketStatus, 30000); // Every 30 seconds
                
                debugLog('App: Initialization completed successfully');
            } catch (error) {
                debugLog(`ERROR in init: ${error.message}`);
                console.error('Failed to initialize application:', error);
            }
        };

        // Cleanup on unmount
        onUnmounted(() => {
            if (socket.value) {
                socket.value.disconnect();
            }
        });

        // Initialize on mount
        onMounted(() => {
            init();
        });

        return {
            rooms,
            moods,
            currentSettings,
            status,
            socket,
            isConnected,
            websocketStatus,
            websocketColor,
            debugMode,
            debugMessages,
            showSettingsModal,
            debugLog,
            clearDebug,
            toggleDebug,
            openSettings,
            closeSettings,
            handleSettingsRefresh,
            loadMoods,
            loadRooms,
            loadSettings,
            loadStatus,
            loadWebSocketStatus,
            globalLights,
            refreshAll,
            init
        };
    },
    template: `
        <div id="app">
            <notification-system></notification-system>
            
            <div class="container">
                <div class="header">
                    <h1>🏠 AI Lights Controller</h1>
                    <p>Intelligent lighting management for your smart home</p>
                    <div class="header-controls">
                        <button class="btn settings-button" @click="openSettings">⚙️ Settings</button>
                        <button class="btn debug-button" @click="toggleDebug" :class="{ active: debugMode }">🐛 Debug</button>
                    </div>
                </div>

                <!-- Status Bar -->
                <div class="status-bar">
                    <div class="status-item">
                        <h3>🌤️ Weather</h3>
                        <div class="value" v-html="status.weather || 'Loading...'"></div>
                    </div>
                    <div class="status-item">
                        <h3>🕐 Time of Day</h3>
                        <div class="value">{{ status.timeOfDay || 'Loading...' }}</div>
                    </div>
                    <div class="status-item">
                        <h3>💼 Work Hours</h3>
                        <div class="value">{{ status.workHours || 'Loading...' }}</div>
                    </div>
                    <div class="status-item">
                        <h3>🎉 Holiday</h3>
                        <div class="value">{{ status.holiday || 'Loading...' }}</div>
                    </div>
                    <div class="status-item">
                        <h3>📡 WebSocket</h3>
                        <div class="value" :style="{ color: websocketColor }">{{ websocketStatus }}</div>
                    </div>
                </div>

                <!-- Global Controls -->
                <div class="global-controls">
                    <button class="btn success" @click="globalLights('on')">🌟 All Lights ON</button>
                    <button class="btn primary" @click="globalLights('off')">🌙 All Lights OFF</button>
                    <button class="btn" @click="refreshAll">🔄 Refresh</button>
                </div>

                <debug-panel 
                    v-if="debugMode" 
                    :messages="debugMessages" 
                    @clear="clearDebug">
                </debug-panel>

                <room-grid 
                    :rooms="rooms" 
                    :moods="moods"
                    @debug="debugLog"
                    @refresh-rooms="loadRooms">
                </room-grid>

                <settings-modal 
                    v-if="showSettingsModal"
                    :show="showSettingsModal"
                    :moods="moods"
                    :rooms="rooms"
                    :current-settings="currentSettings"
                    @close="closeSettings"
                    @refresh-rooms="handleSettingsRefresh"
                    @debug="debugLog">
                </settings-modal>
            </div>
        </div>
    `
};
