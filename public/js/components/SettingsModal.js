// Settings Modal Component
const SettingsModal = {
    props: {
        show: {
            type: Boolean,
            default: false
        },
        moods: {
            type: Object,
            default: () => ({})
        },
        currentSettings: {
            type: Object,
            default: () => ({})
        },
        rooms: {
            type: Object,
            default: () => ({})
        }
    },
    emits: ['debug', 'close', 'refresh-rooms'],
    setup(props, { emit }) {
        const { ref, reactive, onMounted, watch, computed } = Vue;

        const isLoading = ref(false);
        const activeTab = ref('automation');

        const weatherMoods = reactive({});
        const timeMoods = reactive({});
        const availableEntities = ref([]);
        const globalSettings = reactive({
            weatherEntity: '',
            holidayEntity: '',
            temperatureEntity: '',
            humidityEntity: '',
            motionEntity: '',
            occupancyEntity: ''
        });
        
        // UI and AI Preferences
        const uiPreferences = reactive({
            theme: 'default'
        });
        
        const aiPreferences = reactive({
            model: 'llama2',
            temperature: 0.7,
            enabled: true
        });
        const availableAiModels = ref([]);
        const isLoadingAiModels = ref(false);
        const newRoomName = ref('');
        const editingRoom = ref(null);
        const newEntityInputs = reactive({});
        const isLoadingEntities = ref(false);
        const isLoadingPreferences = ref(false); // Flag to prevent watcher during loading
        const preferencesLoaded = ref(false); // Track if preferences have been loaded this session

        // Watch for theme changes and apply immediately (but not during loading)
        watch(() => uiPreferences.theme, (newTheme) => {
            if (!isLoadingPreferences.value) {
                applyTheme(newTheme);
            }
        });

        const applyTheme = (theme) => {
            document.body.setAttribute('data-theme', theme);
            emit('debug', `Applied theme: ${theme}`);
            
            // Save theme preference immediately when changed - use toRaw to get plain objects
            const preferences = { 
                ui_preferences: {
                    theme: uiPreferences.theme
                },
                ai_preferences: {
                    model: aiPreferences.model,
                    temperature: aiPreferences.temperature,
                    enabled: aiPreferences.enabled
                }
            };
            
            fetch('/api/settings/preferences', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(preferences)
            }).then(response => {
                if (response.ok) {
                    emit('debug', `Theme preference saved: ${theme}`);
                } else {
                    emit('debug', `Failed to save theme preference: ${response.status}`);
                }
            }).catch(error => {
                console.error('Error saving theme preference:', error);
                emit('debug', `Error saving theme preference: ${error.message}`);
            });
        };

        const weatherConditions = [
            { key: 'sunny', icon: '☀️', label: 'Sunny' },
            { key: 'clear', icon: '🌞', label: 'Clear' },
            { key: 'partlycloudy', icon: '⛅', label: 'Partly Cloudy' },
            { key: 'cloudy', icon: '☁️', label: 'Cloudy' },
            { key: 'overcast', icon: '☁️', label: 'Overcast' },
            { key: 'rainy', icon: '🌧️', label: 'Rainy' },
            { key: 'drizzle', icon: '🌦️', label: 'Drizzle' },
            { key: 'fog', icon: '🌫️', label: 'Fog' },
            { key: 'snow', icon: '❄️', label: 'Snow' },
            { key: 'windy', icon: '💨', label: 'Windy' },
            { key: 'stormy', icon: '⛈️', label: 'Stormy' }
        ];

        const timeSlots = [
            { key: 'morning', icon: '🌅', label: 'Morning' },
            { key: 'afternoon', icon: '☀️', label: 'Afternoon' },
            { key: 'evening', icon: '🌇', label: 'Evening' },
            { key: 'night', icon: '🌙', label: 'Night' },
            { key: 'late_night', icon: '🌃', label: 'Late Night' }
        ];

        // Computed properties for filtered entities
        const lightEntities = computed(() => availableEntities.value.filter(e => e.type === 'light'));
        const sensorEntities = computed(() => availableEntities.value.filter(e => e.type === 'sensor'));
        const weatherEntities = computed(() => availableEntities.value.filter(e => e.type === 'weather'));
        const temperatureEntities = computed(() => availableEntities.value.filter(e => e.type === 'sensor' && e.device_class === 'temperature'));
        const humidityEntities = computed(() => availableEntities.value.filter(e => e.type === 'sensor' && e.device_class === 'humidity'));
        const motionEntities = computed(() => availableEntities.value.filter(e => e.type === 'binary_sensor' && e.device_class === 'motion'));
        const occupancyEntities = computed(() => availableEntities.value.filter(e => e.type === 'binary_sensor' && (e.device_class === 'occupancy' || e.device_class === 'motion')));
        const holidayEntities = computed(() => availableEntities.value.filter(e => e.type === 'calendar'));
        const cameraEntities = computed(() => availableEntities.value.filter(e => e.type === 'camera'));
        const fanEntities = computed(() => availableEntities.value.filter(e => e.type === 'switch'));

        const initializeState = async () => {
            emit('debug', '=== SettingsModal: initializeState() CALLED ===');
            emit('debug', `SettingsModal: Props at initialization - moods: ${Object.keys(props.moods || {}).length} keys, currentSettings: ${Object.keys(props.currentSettings || {}).length} keys`);
            emit('debug', `SettingsModal: currentSettings content:`, props.currentSettings);
            
            isLoading.value = true;
            emit('debug', 'SettingsModal: Initializing settings modal state');
            emit('debug', 'SettingsModal: Current settings received:', props.currentSettings);
            emit('debug', 'SettingsModal: Moods prop received:', props.moods);
            emit('debug', 'SettingsModal: Moods prop keys:', Object.keys(props.moods || {}));

            try {
                // Vue-friendly reactive object updates - use Object.assign to maintain reactivity
                emit('debug', 'SettingsModal: Starting reactive data initialization');
                
                // Initialize weather mappings from current settings
                const newWeatherMoods = {};
                if (props.currentSettings && props.currentSettings.weather_to_mood) {
                    emit('debug', 'SettingsModal: Found weather_to_mood in currentSettings:', props.currentSettings.weather_to_mood);
                    weatherConditions.forEach(weather => {
                        const moodValue = props.currentSettings.weather_to_mood[weather.key] || '';
                        newWeatherMoods[weather.key] = moodValue;
                        emit('debug', `SettingsModal: Setting weather mood ${weather.key} = ${moodValue}`);
                    });
                } else {
                    emit('debug', 'SettingsModal: No weather_to_mood found, initializing empty values');
                    weatherConditions.forEach(weather => {
                        newWeatherMoods[weather.key] = '';
                    });
                }
                
                // Update reactive object while maintaining reactivity
                Object.assign(weatherMoods, newWeatherMoods);

                // Initialize time mappings from current settings
                const newTimeMoods = {};
                if (props.currentSettings && props.currentSettings.time_to_mood) {
                    emit('debug', 'SettingsModal: Found time_to_mood in currentSettings:', props.currentSettings.time_to_mood);
                    timeSlots.forEach(time => {
                        const moodValue = props.currentSettings.time_to_mood[time.key] || '';
                        newTimeMoods[time.key] = moodValue;
                        emit('debug', `SettingsModal: Setting time mood ${time.key} = ${moodValue}`);
                    });
                } else {
                    emit('debug', 'SettingsModal: No time_to_mood found, initializing empty values');
                    timeSlots.forEach(time => {
                        newTimeMoods[time.key] = '';
                    });
                }
                
                // Update reactive object while maintaining reactivity
                Object.assign(timeMoods, newTimeMoods);

                // Load UI and AI preferences first
                await loadPreferences();
                
                // Load available AI models from Ollama (after preferences are loaded so we know current model)
                if (availableAiModels.value.length === 0) {
                    await loadAvailableAiModels();
                }
                
                // Pre-load entities if they haven't been loaded yet
                if (availableEntities.value.length === 0) {
                    await loadAvailableEntities();
                }

                emit('debug', 'SettingsModal: Settings state initialized successfully');
                emit('debug', 'SettingsModal: Final weatherMoods reactive object:', JSON.stringify(weatherMoods));
                emit('debug', 'SettingsModal: Final timeMoods reactive object:', JSON.stringify(timeMoods));
                emit('debug', 'SettingsModal: Final globalSettings:', globalSettings);
                
                // Additional debugging for Vue reactivity
                emit('debug', 'SettingsModal: weatherMoods individual values:');
                weatherConditions.forEach(weather => {
                    emit('debug', `  ${weather.key}: "${weatherMoods[weather.key]}"`);
                });
                emit('debug', 'SettingsModal: timeMoods individual values:');
                timeSlots.forEach(time => {
                    emit('debug', `  ${time.key}: "${timeMoods[time.key]}"`);
                });
            } catch (error) {
                emit('debug', `ERROR in SettingsModal initialization: ${error.message}`);
            } finally {
                isLoading.value = false;
            }
        };

        const hide = () => {
            preferencesLoaded.value = false; // Reset flag so preferences load fresh next time
            emit('close');
            emit('debug', 'SettingsModal: Closing settings modal');
        };

        // Watch for when modal is shown to load/initialize everything
        watch(() => props.show, async (isVisible, oldValue) => {
            emit('debug', `SettingsModal: Show prop changed from ${oldValue} to ${isVisible}`);
            if (isVisible) {
                emit('debug', 'SettingsModal: Modal is now visible, calling initializeState()');
                await initializeState();
            }
        }, { immediate: true }); // Add immediate: true to run on mount

        // Watch for changes in moods and settings props to re-initialize if needed
        watch([() => props.moods, () => props.currentSettings], async ([newMoods, newSettings], [oldMoods, oldSettings]) => {
            emit('debug', `SettingsModal: Props changed - moods: ${Object.keys(newMoods || {}).length} keys, settings: ${Object.keys(newSettings || {}).length} keys`);
            emit('debug', `SettingsModal: Modal visible: ${props.show}, has weather_to_mood: ${!!(newSettings && newSettings.weather_to_mood)}`);
            
            if (props.show && (newMoods && Object.keys(newMoods).length > 0) && (newSettings && Object.keys(newSettings).length > 0)) {
                // Only reload preferences if they haven't been loaded yet this session
                if (!preferencesLoaded.value) {
                    emit('debug', 'SettingsModal: Props updated and modal is visible, initializing for first time...');
                    await initializeState();
                } else {
                    emit('debug', 'SettingsModal: Props updated but preferences already loaded, skipping preference reload to preserve user changes');
                    // Still need to reload moods/automation data but NOT preferences to preserve user theme changes
                    if (newSettings && newSettings.weather_to_mood) {
                        weatherConditions.forEach(weather => {
                            const moodValue = newSettings.weather_to_mood[weather.key] || '';
                            weatherMoods[weather.key] = moodValue;
                        });
                    }
                    if (newSettings && newSettings.time_to_mood) {
                        timeSlots.forEach(time => {
                            const moodValue = newSettings.time_to_mood[time.key] || '';
                            timeMoods[time.key] = moodValue;
                        });
                    }
                    loadGlobalSettings(); // Load global settings but skip preferences
                    emit('debug', 'SettingsModal: Updated automation/global data without touching preferences');
                }
            }
        }, { immediate: true, deep: true });

        const showTab = async (tabName) => {
            activeTab.value = tabName;
            emit('debug', `SettingsModal: Switched to tab ${tabName}`);
            
            // Enhanced debugging for automation tab
            if (tabName === 'automation') {
                emit('debug', 'SettingsModal: AUTOMATION TAB DEBUGGING:');
                emit('debug', `  Props.moods type: ${typeof props.moods}, keys: ${Object.keys(props.moods || {})}`);
                emit('debug', `  Props.currentSettings type: ${typeof props.currentSettings}, keys: ${Object.keys(props.currentSettings || {})}`);
                emit('debug', `  WeatherMoods reactive object:`, JSON.stringify(weatherMoods));
                emit('debug', `  TimeMoods reactive object:`, JSON.stringify(timeMoods));
                
                // Log individual weather mood values being passed to dropdowns
                weatherConditions.forEach(weather => {
                    emit('debug', `  Weather ${weather.key}: value="${weatherMoods[weather.key]}", exists in moods: ${props.moods && weatherMoods[weather.key] && props.moods[weatherMoods[weather.key]] ? 'YES' : 'NO'}`);
                });
                
                // Log individual time mood values being passed to dropdowns
                timeSlots.forEach(time => {
                    emit('debug', `  Time ${time.key}: value="${timeMoods[time.key]}", exists in moods: ${props.moods && timeMoods[time.key] && props.moods[timeMoods[time.key]] ? 'YES' : 'NO'}`);
                });
            }
            
            // Load available entities when switching to rooms tab
            if (tabName === 'rooms') {
                loadAvailableEntities();
                
                // Initialize input fields for each room
                Object.keys(props.rooms).forEach(roomKey => {
                    if (!newEntityInputs[`${roomKey}_lights`]) {
                        newEntityInputs[`${roomKey}_lights`] = '';
                    }
                    if (!newEntityInputs[`${roomKey}_fans`]) {
                        newEntityInputs[`${roomKey}_fans`] = '';
                    }
                    if (!newEntityInputs[`${roomKey}_sensor`]) {
                        newEntityInputs[`${roomKey}_sensor`] = '';
                    }
                    if (!newEntityInputs[`${roomKey}_sensorType`]) {
                        newEntityInputs[`${roomKey}_sensorType`] = 'temperature';
                    }
                });
            }
            
            // Load global settings and entities when switching to global tab
            if (tabName === 'global') {
                emit('debug', 'SettingsModal: Loading global settings and entities for Global tab');
                loadGlobalSettings();
                if (availableEntities.value.length === 0) {
                    emit('debug', 'SettingsModal: No entities loaded, loading them now');
                    loadAvailableEntities();
                }
                emit('debug', `SettingsModal: Current availableEntities count: ${availableEntities.value.length}`);
                emit('debug', `SettingsModal: Current globalSettings:`, globalSettings);
            }
            
            // Load current preferences when switching to preferences tab
            if (tabName === 'preferences') {
                emit('debug', 'SettingsModal: Loading preferences for Preferences tab');
                await loadPreferences(); // This will read the current DOM theme and update the dropdown
                // Also ensure AI models are loaded and current model is available
                if (availableAiModels.value.length === 0) {
                    await loadAvailableAiModels();
                } else {
                    // Models already loaded, but ensure current model is in the dropdown
                    await ensureCurrentModelAvailable();
                }
            }
        };

        const handleWeatherMoodChange = (weather, mood) => {
            weatherMoods[weather] = mood;
            emit('debug', `SettingsModal: Weather mood changed ${weather} -> ${mood}`);
            // TODO: Auto-save to backend
        };

        const handleTimeMoodChange = (time, mood) => {
            timeMoods[time] = mood;
            emit('debug', `SettingsModal: Time mood changed ${time} -> ${mood}`);
            // TODO: Auto-save to backend
        };

        // Room Management Methods
        const loadAvailableEntities = async () => {
            if (availableEntities.value.length > 0) {
                return; // Already loaded
            }

            try {
                isLoadingEntities.value = true;
                emit('debug', 'SettingsModal: Discovering entities from Home Assistant...');
                
                const response = await fetch('/api/discover-entities');
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
                }
                
                const result = await response.json();
                
                if (result.success) {
                    // Combine all entity types into one array for autocomplete
                    availableEntities.value = [
                        ...result.lights.map(light => ({ ...light, type: 'light' })),
                        ...result.sensors.map(sensor => ({ ...sensor, type: 'sensor' })),
                        ...result.weather.map(weather => ({ ...weather, type: 'weather' })),
                        ...result.calendars.map(calendar => ({ ...calendar, type: 'calendar' })),
                        ...(result.temperature || []).map(temp => ({ ...temp, type: 'temperature' })),
                        ...(result.humidity || []).map(humidity => ({ ...humidity, type: 'humidity' })),
                        ...(result.motion || []).map(motion => ({ ...motion, type: 'motion' })),
                        ...(result.binary_sensors || []).map(binary => ({ ...binary, type: 'binary_sensor' })),
                        ...(result.cameras || []).map(camera => ({ ...camera, type: 'camera' })),
                        ...(result.switches || []).map(switches => ({ ...switches, type: 'switch' }))

                    ];
                    
                    emit('debug', `SettingsModal: Loaded ${result.lights.length} lights, ${result.sensors.length} sensors, ${result.weather.length} weather, ${result.calendars.length} calendars, ${(result.temperature || []).length} temperature, ${(result.humidity || []).length} humidity, ${(result.motion || []).length} motion, ${(result.binary_sensors || []).length} binary_sensors, ${(result.cameras || []).length} cameras`);
                    
                    if (window.showNotification) {
                        window.showNotification(`Found ${result.lights.length} lights, ${result.sensors.length} sensors, ${result.weather.length} weather, ${result.calendars.length} calendars, ${(result.cameras || []).length} cameras, and ${(result.temperature || []).length + (result.humidity || []).length + (result.motion || []).length + (result.binary_sensors || []).length} additional entities! Autocomplete is now active.`, 'success');
                    }
                } else {
                    throw new Error(result.error || 'Failed to discover entities');
                }
            } catch (error) {
                emit('debug', `ERROR discovering entities: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error discovering entities: ${error.message}`, 'error');
                }
            } finally {
                isLoadingEntities.value = false;
            }
        };

        const loadGlobalSettings = () => {
            try {
                emit('debug', `SettingsModal: loadGlobalSettings called`);
                emit('debug', `SettingsModal: props.currentSettings:`, props.currentSettings);
                
                // Initialize global settings from current settings
                if (props.currentSettings && props.currentSettings.global_sensors) {
                    const gs = props.currentSettings.global_sensors;
                    emit('debug', `SettingsModal: Found global_sensors:`, gs);
                    
                    // Trim whitespace and handle empty values
                    globalSettings.weatherEntity = (gs.weather || '').trim();
                    globalSettings.holidayEntity = (gs.holidays || gs.holiday || '').trim(); // Check both plural and singular
                    globalSettings.temperatureEntity = (gs.temperature || '').trim();
                    globalSettings.humidityEntity = (gs.humidity || '').trim();
                    globalSettings.motionEntity = (gs.motion || '').trim();
                    globalSettings.occupancyEntity = (gs.occupancy || '').trim();
                } else {
                    emit('debug', `SettingsModal: No global_sensors found in currentSettings, resetting to default.`);
                    // Set defaults if no global sensors configured
                    globalSettings.weatherEntity = '';
                    globalSettings.holidayEntity = '';
                    globalSettings.temperatureEntity = '';
                    globalSettings.humidityEntity = '';
                    globalSettings.motionEntity = '';
                    globalSettings.occupancyEntity = '';
                }
                emit('debug', 'SettingsModal: Loaded global settings from current configuration');
                emit('debug', `SettingsModal: Final globalSettings after load:`, {
                    weather: globalSettings.weatherEntity,
                    holiday: globalSettings.holidayEntity,
                    temperature: globalSettings.temperatureEntity,
                    humidity: globalSettings.humidityEntity,
                    motion: globalSettings.motionEntity,
                    occupancy: globalSettings.occupancyEntity
                });
            } catch (error) {
                emit('debug', `ERROR loading global settings: ${error.message}`);
            }
        };

        const loadPreferences = async () => {
            try {
                emit('debug', `SettingsModal: loadPreferences called`);
                isLoadingPreferences.value = true; // Disable watcher during loading
                
                // Get current theme from the DOM (most accurate source)
                const currentDOMTheme = document.body.getAttribute('data-theme') || 'default';
                emit('debug', `SettingsModal: Current DOM theme: ${currentDOMTheme}`);
                
                // Load UI preferences
                if (props.currentSettings && props.currentSettings.ui_preferences) {
                    const ui = props.currentSettings.ui_preferences;
                    const settingsTheme = ui.theme || 'default';
                    
                    // Use the DOM theme as the source of truth (it reflects what user sees)
                    uiPreferences.theme = currentDOMTheme;
                    emit('debug', `SettingsModal: Loaded UI preferences - settings say: ${settingsTheme}, DOM shows: ${currentDOMTheme}, using: ${uiPreferences.theme}`);
                } else {
                    // Set theme from DOM or default
                    emit('debug', `SettingsModal: No UI preferences found, using DOM theme: ${currentDOMTheme}`);
                    uiPreferences.theme = currentDOMTheme;
                }
                
                // Load AI preferences
                if (props.currentSettings && props.currentSettings.ai_preferences) {
                    const ai = props.currentSettings.ai_preferences;
                    aiPreferences.model = ai.model || 'llama2';
                    aiPreferences.temperature = ai.temperature || 0.7;
                    aiPreferences.enabled = ai.enabled !== undefined ? ai.enabled : true;
                    emit('debug', `SettingsModal: Loaded AI preferences:`, ai);
                } else {
                    // Set defaults if no preferences found
                    emit('debug', `SettingsModal: No AI preferences found, setting defaults`);
                    aiPreferences.model = 'llama2';
                    aiPreferences.temperature = 0.7;
                    aiPreferences.enabled = true;
                }
                
                preferencesLoaded.value = true; // Mark preferences as loaded
                emit('debug', 'SettingsModal: Preferences loaded successfully');
                emit('debug', `SettingsModal: Final UI preferences:`, {
                    theme: uiPreferences.theme
                });
                
                // Ensure current model is available in dropdown now that preferences are loaded
                if (availableAiModels.value.length > 0) {
                    await ensureCurrentModelAvailable();
                }
                
                isLoadingPreferences.value = false; // Re-enable watcher
            } catch (error) {
                emit('debug', `ERROR loading preferences: ${error.message}`);
                isLoadingPreferences.value = false; // Re-enable watcher on error
            }
        };

        const addNewRoom = async () => {
            if (!newRoomName.value.trim()) {
                if (window.showNotification) {
                    window.showNotification('Please enter a room name', 'error');
                }
                return;
            }

            const roomKey = newRoomName.value.toLowerCase().replace(/[^a-z0-9]/g, '_');
            
            if (props.rooms[roomKey]) {
                if (window.showNotification) {
                    window.showNotification('Room already exists!', 'error');
                }
                return;
            }

            try {
                const response = await fetch('/api/rooms', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        key: roomKey,
                        name: newRoomName.value.trim(),
                        lights: [],
                        sensors: {}
                    })
                });

                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification(`Room "${newRoomName.value}" created successfully!`, 'success');
                    }
                    newRoomName.value = '';
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Created new room ${roomKey}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to create room: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error creating room: ${error.message}`, 'error');
                }
                emit('debug', `ERROR creating room: ${error.message}`);
            }
        };

        const editRoomName = async (roomKey) => {
            const currentName = props.rooms[roomKey]?.name;
            const newName = prompt('Enter new room name:', currentName);
            
            if (!newName || newName === currentName) return;
            
            try {
                const response = await fetch(`/api/rooms/${roomKey}/name`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: newName })
                });
                
                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification(`Room renamed to "${newName}"!`, 'success');
                    }
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Renamed room ${roomKey} to ${newName}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to rename room: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error renaming room: ${error.message}`, 'error');
                }
                emit('debug', `ERROR renaming room: ${error.message}`);
            }
        };

        const deleteRoom = async (roomKey) => {
            const roomName = props.rooms[roomKey]?.name;
            if (!confirm(`Are you sure you want to delete room "${roomName}"? This action cannot be undone.`)) {
                return;
            }

            try {
                const response = await fetch(`/api/rooms/${roomKey}`, {
                    method: 'DELETE'
                });
                
                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification(`Room "${roomName}" deleted successfully!`, 'success');
                    }
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Deleted room ${roomKey}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to delete room: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error deleting room: ${error.message}`, 'error');
                }
                emit('debug', `ERROR deleting room: ${error.message}`);
            }
        };

        const addEntityToRoom = async (roomKey, entityType, entity) => {
            if (!entity || !entity.trim()) {
                if (window.showNotification) {
                    window.showNotification('Please enter an entity name', 'error');
                }
                return;
            }

            entity = entity.trim();
            const expectedPrefix = entityType === 'lights' ? 'light.' : 'sensor.';
            
            if (!entity.startsWith(expectedPrefix)) {
                if (window.showNotification) {
                    window.showNotification(`Entity must start with "${expectedPrefix}"`, 'error');
                }
                return;
            }

            try {
                const response = await fetch(`/api/rooms/${roomKey}/${entityType}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ entity: entity })
                });
                
                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification(`${entityType === 'lights' ? 'Light' : 'Entity'} added successfully!`, 'success');
                    }
                    // Clear the input
                    if (newEntityInputs[`${roomKey}_${entityType}`]) {
                        newEntityInputs[`${roomKey}_${entityType}`] = '';
                    }
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Added ${entity} to room ${roomKey}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to add ${entityType}: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error adding ${entityType}: ${error.message}`, 'error');
                }
                emit('debug', `ERROR adding ${entityType}: ${error.message}`);
            }
        };

        const removeEntityFromRoom = async (roomKey, entityType, entity) => {
            try {
                const response = await fetch(`/api/rooms/${roomKey}/${entityType}/${encodeURIComponent(entity)}`, {
                    method: 'DELETE'
                });
                
                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification(`${entityType === 'lights' ? 'Light' : 'Entity'} removed successfully!`, 'success');
                    }
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Removed ${entity} from room ${roomKey}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to remove ${entityType}: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error removing ${entityType}: ${error.message}`, 'error');
                }
                emit('debug', `ERROR removing ${entityType}: ${error.message}`);
            }
        };

        const addSensorToRoom = async (roomKey, sensorType, entity) => {
            if (!entity || !entity.trim()) {
                if (window.showNotification) {
                    window.showNotification('Please enter a sensor entity name', 'error');
                }
                return;
            }

            entity = entity.trim();
            
            if (!entity.startsWith('sensor.')) {
                if (window.showNotification) {
                    window.showNotification('Entity must start with "sensor."', 'error');
                }
                return;
            }

            try {
                const response = await fetch(`/api/rooms/${roomKey}/sensors`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        sensorType: sensorType,
                        entity: entity 
                    })
                });
                
                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification(`${sensorType} sensor added successfully!`, 'success');
                    }
                    // Clear the input
                    if (newEntityInputs[`${roomKey}_sensor`]) {
                        newEntityInputs[`${roomKey}_sensor`] = '';
                    }
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Added ${sensorType} sensor ${entity} to room ${roomKey}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to add sensor: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error adding sensor: ${error.message}`, 'error');
                }
                emit('debug', `ERROR adding sensor: ${error.message}`);
            }
        };

        const removeSensorFromRoom = async (roomKey, sensorType) => {
            try {
                const response = await fetch(`/api/rooms/${roomKey}/sensors/${sensorType}`, {
                    method: 'DELETE'
                });
                
                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification(`${sensorType} sensor removed successfully!`, 'success');
                    }
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Removed ${sensorType} sensor from room ${roomKey}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to remove sensor: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error removing sensor: ${error.message}`, 'error');
                }
                emit('debug', `ERROR removing sensor: ${error.message}`);
            }
        };

        const setCameraForRoom = async (roomKey, entity) => {
            if (!entity || !entity.trim()) {
                if (window.showNotification) {
                    window.showNotification('Please enter a camera entity name', 'error');
                }
                return;
            }

            entity = entity.trim();
            
            if (!entity.startsWith('camera.')) {
                if (window.showNotification) {
                    window.showNotification('Entity must start with "camera."', 'error');
                }
                return;
            }

            try {
                const response = await fetch(`/api/rooms/${roomKey}/camera`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ camera: entity })
                });
                
                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification('Camera set successfully!', 'success');
                    }
                    // Clear the input
                    if (newEntityInputs[`${roomKey}_camera`]) {
                        newEntityInputs[`${roomKey}_camera`] = '';
                    }
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Set camera ${entity} for room ${roomKey}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to set camera: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error setting camera: ${error.message}`, 'error');
                }
                emit('debug', `ERROR setting camera: ${error.message}`);
            }
        };

        const removeCameraFromRoom = async (roomKey) => {
            try {
                const response = await fetch(`/api/rooms/${roomKey}/camera`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ camera: null })
                });
                
                const result = await response.json();
                
                if (result.success) {
                    if (window.showNotification) {
                        window.showNotification('Camera removed successfully!', 'success');
                    }
                    emit('refresh-rooms');
                    emit('debug', `SettingsModal: Removed camera from room ${roomKey}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to remove camera: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error removing camera: ${error.message}`, 'error');
                }
                emit('debug', `ERROR removing camera: ${error.message}`);
            }
        };

        // Add fan management functionality
        const addFanToRoom = async (roomKey, fanEntity) => {
            if (!fanEntity.startsWith('switch.')) {
                window.showNotification('Entity must start with "fan."', 'error');
                return;
            }
            await fetch(`/api/rooms/${roomKey}/fans`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ entity: fanEntity })
            });
            emit('refresh-rooms');
        };

        const removeFanFromRoom = async (roomKey, fanEntity) => {
            await fetch(`/api/rooms/${roomKey}/fans/${encodeURIComponent(fanEntity)}`, {
                method: 'DELETE'
            });
            emit('refresh-rooms');
        };

        const saveAllSettings = async () => {
            try {
                emit('debug', 'SettingsModal: Saving all settings...');
                emit('debug', `SettingsModal: Current UI preferences before save:`, {
                    theme: uiPreferences.theme,
                    defaultView: uiPreferences.defaultView,
                    showAdvancedControls: uiPreferences.showAdvancedControls
                });

                // Store the current theme before save to prevent overwrite
                const currentTheme = uiPreferences.theme;

                // Get the latest settings from the server to avoid using stale props
                const currentSettingsResponse = await fetch('/api/settings');
                if (!currentSettingsResponse.ok) {
                    throw new Error(`Failed to get current settings: ${currentSettingsResponse.statusText}`);
                }
                const latestSettings = await currentSettingsResponse.json();
                emit('debug', `SettingsModal: Got latest settings, theme is:`, latestSettings.ui_preferences?.theme);

                // 1. Save automation (weather/time) settings INCLUDING current preferences
                const automationSettings = {
                    ...latestSettings, // Use latest settings instead of stale props
                    weather_to_mood: { ...weatherMoods },
                    time_to_mood: { ...timeMoods },
                    ui_preferences: {
                        theme: currentTheme // Use the current theme, not the one from server
                    },
                    ai_preferences: {
                        model: aiPreferences.model,
                        temperature: aiPreferences.temperature,
                        enabled: aiPreferences.enabled
                    }
                };

                emit('debug', `SettingsModal: Saving automation settings with preferences:`, automationSettings.ui_preferences);

                const settingsResponse = await fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(automationSettings)
                });

                if (!settingsResponse.ok) {
                    throw new Error(`Failed to save automation settings: ${settingsResponse.statusText}`);
                }

                // 2. Save global sensor settings
                const globalSettingsPayload = {
                    weatherEntity: globalSettings.weatherEntity,
                    holidayEntity: globalSettings.holidayEntity,
                    temperatureEntity: globalSettings.temperatureEntity,
                    humidityEntity: globalSettings.humidityEntity,
                    motionEntity: globalSettings.motionEntity,
                    occupancyEntity: globalSettings.occupancyEntity
                };

                const globalResponse = await fetch('/api/settings/global', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(globalSettingsPayload)
                });

                if (!globalResponse.ok) {
                    const result = await globalResponse.json();
                    throw new Error(`Failed to save global settings: ${result.error || globalResponse.statusText}`);
                }

                if (window.showNotification) {
                    window.showNotification('All settings saved successfully!', 'success');
                }
                emit('debug', 'SettingsModal: All settings saved successfully');
                emit('debug', `SettingsModal: Theme should remain: ${currentTheme}`);
                
                // Ensure theme is still applied after save
                document.body.setAttribute('data-theme', currentTheme);
                
                // Wait a moment for settings to be written before triggering refresh
                setTimeout(() => {
                    emit('refresh-rooms'); // Crucial for parent to refetch and pass updated props
                }, 100);
                
                hide(); // Close modal on successful save

            } catch (error) {
                if (window.showNotification) {
                    window.showNotification(`Error saving settings: ${error.message}`, 'error');
                }
                emit('debug', `ERROR saving settings: ${error.message}`);
            }
        };

        const loadAvailableAiModels = async () => {
            try {
                isLoadingAiModels.value = true;
                emit('debug', 'SettingsModal: Loading available AI models...');
                
                const response = await fetch('/api/ai/models');
                const result = await response.json();
                
                if (result.success) {
                    availableAiModels.value = result.models;
                    emit('debug', `SettingsModal: Loaded ${result.count} AI models:`, result.models.map(m => m.name));
                    
                    if (result.fallback) {
                        emit('debug', 'SettingsModal: Using fallback models - Ollama may be unavailable');
                    }
                } else {
                    // Use fallback models if API fails
                    availableAiModels.value = result.models || [];
                    emit('debug', `SettingsModal: Failed to load models, using fallback: ${result.error}`);
                }
                
                // Ensure current model from settings is available in the dropdown
                await ensureCurrentModelAvailable();
                
            } catch (error) {
                emit('debug', `ERROR loading AI models: ${error.message}`);
                // Provide basic fallback models
                availableAiModels.value = [
                    { name: 'phi3:mini', display_name: 'Phi 3 Mini (Recommended)' },
                    { name: 'llama3.2:1b', display_name: 'Llama 3.2 1B' },
                    { name: 'llama2', display_name: 'Llama 2' }
                ];
                
                // Ensure current model from settings is available in the dropdown
                await ensureCurrentModelAvailable();
            } finally {
                isLoadingAiModels.value = false;
            }
        };

        const ensureCurrentModelAvailable = async () => {
            try {
                // Get the current model from AI preferences (which should be loaded by now)
                const currentModel = aiPreferences.model || props.currentSettings?.ai_preferences?.model || 'llama2';
                emit('debug', `SettingsModal: Ensuring current model "${currentModel}" is available in dropdown`);
                
                // Check if current model is in the available models list
                const modelExists = availableAiModels.value.some(model => model.name === currentModel);
                
                if (!modelExists && currentModel) {
                    // Add the current model as an option (it might be a valid model that's not currently available)
                    emit('debug', `SettingsModal: Current model "${currentModel}" not found in available models, adding it`);
                    availableAiModels.value.unshift({
                        name: currentModel,
                        display_name: `${currentModel} (Current - may be unavailable)`
                    });
                }
                
                emit('debug', `SettingsModal: Final available models:`, availableAiModels.value.map(m => m.name));
                emit('debug', `SettingsModal: Current aiPreferences.model set to: "${aiPreferences.model}"`);
            } catch (error) {
                emit('debug', `ERROR ensuring current model available: ${error.message}`);
            }
        };

        // Expose methods for parent component
        return {
            isLoading,
            activeTab,
            weatherMoods,
            timeMoods,
            uiPreferences,
            aiPreferences,
            availableAiModels,
            isLoadingAiModels,
            weatherConditions,
            timeSlots,
            availableEntities,
            isLoadingEntities,
            globalSettings,
            newRoomName,
            editingRoom,
            newEntityInputs,
            hide,
            showTab,
            handleWeatherMoodChange,
            handleTimeMoodChange,
            loadAvailableEntities,
            loadGlobalSettings,
            addNewRoom,
            editRoomName,
            deleteRoom,
            addEntityToRoom,
            removeEntityFromRoom,
            addSensorToRoom,
            removeSensorFromRoom,
            setCameraForRoom,
            removeCameraFromRoom,
            addFanToRoom,
            removeFanFromRoom,
            loadAvailableAiModels,
            ensureCurrentModelAvailable,
            saveSettings: saveAllSettings, // Main save button now uses this
            // Computed entity lists
            lightEntities,
            sensorEntities,
            weatherEntities,
            temperatureEntities,
            humidityEntities,
            motionEntities,
            occupancyEntities,
            holidayEntities,
            cameraEntities,
            fanEntities
        };
    },
    template: `
        <div class="modal-overlay" @click="hide">
            <div class="modal" @click.stop>
                <div class="modal-header">
                    <h2>⚙️ Settings</h2>
                    <button class="modal-close" @click="hide">×</button>
                </div>

                <div class="settings-tabs">
                    <button 
                        class="settings-tab"
                        :class="{ active: activeTab === 'automation' }"
                        @click="showTab('automation')">
                        🤖 Automation
                    </button>
                    <button 
                        class="settings-tab"
                        :class="{ active: activeTab === 'moods' }"
                        @click="showTab('moods')">
                        🎨 Moods
                    </button>
                    <button 
                        class="settings-tab"
                        :class="{ active: activeTab === 'rooms' }"
                        @click="showTab('rooms')">
                        🏠 Rooms
                    </button>
                    <button 
                        class="settings-tab"
                        :class="{ active: activeTab === 'global' }"
                        @click="showTab('global')">
                        🌍 Global
                    </button>
                    <button 
                        class="settings-tab"
                        :class="{ active: activeTab === 'preferences' }"
                        @click="showTab('preferences')">
                        ⚙️ Preferences
                    </button>
                </div>

                <div class="settings-content">
                    <!-- Automation Tab -->
                    <div v-if="activeTab === 'automation'" class="settings-section active">
                        <div v-if="isLoading" class="loading-state">
                            <p>Loading automation settings...</p>
                        </div>
                        
                        <div v-else>
                            <!-- Weather to Mood Mappings -->
                            <div class="setting-group">
                                <h3>🌤️ Weather to Mood Mappings</h3>
                                <div class="weather-mood-grid">
                                    <div 
                                        v-for="weather in weatherConditions" 
                                        :key="weather.key"
                                        class="setting-item">
                                        <div class="setting-label">{{ weather.icon }} {{ weather.label }}:</div>
                                        <div class="setting-control">
                                            <moods-dropdown
                                                v-model="weatherMoods[weather.key]"
                                                :moods="moods"
                                                placeholder="Select mood..."
                                                :include-off="false"
                                                @change="handleWeatherMoodChange(weather.key, $event)"
                                                @debug="$emit('debug', $event)">
                                            </moods-dropdown>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- Time to Mood Mappings -->
                            <div class="setting-group">
                                <h3>🕐 Time to Mood Mappings</h3>
                                <div class="time-mood-grid">
                                    <div 
                                        v-for="time in timeSlots" 
                                        :key="time.key"
                                        class="setting-item">
                                        <div class="setting-label">{{ time.icon }} {{ time.label }}:</div>
                                        <div class="setting-control">
                                            <moods-dropdown
                                                v-model="timeMoods[time.key]"
                                                :moods="moods"
                                                placeholder="Select mood..."
                                                :include-off="false"
                                                @change="handleTimeMoodChange(time.key, $event)"
                                                @debug="$emit('debug', $event)">
                                            </moods-dropdown>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Moods Tab -->
                    <div v-if="activeTab === 'moods'" class="settings-section active">
                        <mood-manager 
                            :moods="moods"
                            :rooms="rooms"
                            @debug="handleDebug"
                            @refresh-moods="$emit('refresh-moods')">
                        </mood-manager>
                    </div>

                    <!-- Rooms Tab -->
                    <div v-if="activeTab === 'rooms'" class="settings-section active">
                        <h4>🏗️ Room Configuration</h4>
                        <p class="settings-description">Add, edit, or remove rooms and their associated lights and sensors</p>
                        
                        <!-- Add New Room -->
                        <div class="add-room-section">
                            <h5>➕ Add New Room</h5>
                            <div class="add-room-form">
                                <input 
                                    type="text" 
                                    v-model="newRoomName"
                                    placeholder="Enter room name..."
                                    class="room-name-input"
                                    @keyup.enter="addNewRoom">
                                <button class="btn primary" @click="addNewRoom">Add Room</button>
                            </div>
                        </div>

                        <!-- Room Configuration Grid -->
                        <div class="room-config-grid">
                            <div 
                                v-for="(room, roomKey) in rooms" 
                                :key="roomKey"
                                class="room-config-card">
                                
                                <div class="room-config-header">
                                    <h5>{{ room.name }}</h5>
                                    <div class="room-config-actions">
                                        <button class="btn small" @click="editRoomName(roomKey)">✏️ Edit Name</button>
                                        <button class="btn small danger" @click="deleteRoom(roomKey)">🗑️ Delete</button>
                                    </div>
                                </div>
                                
                                <div class="room-config-content">
                                    <!-- Lights Section -->
                                    <div class="config-section">
                                        <h6>💡 Lights ({{ (room.lights || []).length }})</h6>
                                        <div class="entity-list">
                                            <div 
                                                v-for="light in (room.lights || [])" 
                                                :key="light"
                                                class="entity-item">
                                                <span class="entity-name">{{ light }}</span>
                                                <button 
                                                    class="entity-remove" 
                                                    @click="removeEntityFromRoom(roomKey, 'lights', light)">
                                                    Remove
                                                </button>
                                            </div>
                                            <div v-if="!(room.lights || []).length" class="no-entities">
                                                No lights configured
                                            </div>
                                        </div>
                                        
                                        <div class="add-entity-section">
                                            <div class="add-entity-form">
                                                <autocomplete-input
                                                    v-model="newEntityInputs[roomKey + '_lights']"
                                                    :entities="lightEntities"
                                                    placeholder="Select a light entity..."
                                                    :loading="isLoadingEntities"
                                                    @select="(entity) => addEntityToRoom(roomKey, 'lights', entity.entity_id)"
                                                    @keyup.enter="addEntityToRoom(roomKey, 'lights', newEntityInputs[roomKey + '_lights'])"
                                                />
                                                <button 
                                                    class="btn success small" 
                                                    @click="addEntityToRoom(roomKey, 'lights', newEntityInputs[roomKey + '_lights'])">
                                                    Add Light
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <!-- Sensors Section -->
                                    <div class="config-section">
                                        <h6>🌡️ Sensors ({{ Object.keys(room.sensors || {}).length }})</h6>
                                        <div class="entity-list">
                                            <div 
                                                v-for="(entity, sensorType) in (room.sensors || {})" 
                                                :key="sensorType"
                                                class="entity-item">
                                                <span class="entity-name">{{ sensorType }}: {{ entity }}</span>
                                                <button 
                                                    class="entity-remove" 
                                                    @click="removeSensorFromRoom(roomKey, sensorType)">
                                                    Remove
                                                </button>
                                            </div>
                                            <div v-if="!Object.keys(room.sensors || {}).length" class="no-entities">
                                                No sensors configured
                                            </div>
                                        </div>
                                        
                                        <div class="add-entity-section">
                                            <div class="add-sensor-form">
                                                <select v-model="newEntityInputs[roomKey + '_sensorType']" class="sensor-type-select">
                                                    <option value="temperature">Temperature</option>
                                                    <option value="humidity">Humidity</option>
                                                    <option value="motion">Motion</option>
                                                    <option value="occupancy">Occupancy</option>
                                                    <option value="brightness">Brightness</option>
                                                </select>
                                                <autocomplete-input
                                                    v-model="newEntityInputs[roomKey + '_sensor']"
                                                    :entities="sensorEntities"
                                                    placeholder="Select a sensor entity..."
                                                    :loading="isLoadingEntities"
                                                    @select="(entity) => addSensorToRoom(roomKey, newEntityInputs[roomKey + '_sensorType'] || 'temperature', entity.entity_id)"
                                                    @keyup.enter="addSensorToRoom(roomKey, newEntityInputs[roomKey + '_sensorType'] || 'temperature', newEntityInputs[roomKey + '_sensor'])"
                                                />
                                                <button 
                                                    class="btn success small" 
                                                    @click="addSensorToRoom(roomKey, newEntityInputs[roomKey + '_sensorType'] || 'temperature', newEntityInputs[roomKey + '_sensor'])">
                                                    Add Sensor
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <!-- Camera Section -->
                                    <div class="config-section">
                                        <h6>📷 Camera {{ room.camera ? '(1)' : '(0)' }}</h6>
                                        <div class="entity-list">
                                            <div v-if="room.camera" class="entity-item">
                                                <span class="entity-name">{{ room.camera }}</span>
                                                <button 
                                                    class="entity-remove" 
                                                    @click="removeCameraFromRoom(roomKey)">
                                                    Remove
                                                </button>
                                            </div>
                                            <div v-if="!room.camera" class="no-entities">
                                                No camera configured
                                            </div>
                                        </div>
                                        
                                        <div v-if="!room.camera" class="add-entity-section">
                                            <div class="add-entity-form">
                                                <autocomplete-input
                                                    v-model="newEntityInputs[roomKey + '_camera']"
                                                    :entities="cameraEntities"
                                                    placeholder="Select a camera entity..."
                                                    :loading="isLoadingEntities"
                                                    @select="(entity) => setCameraForRoom(roomKey, entity.entity_id)"
                                                    @keyup.enter="setCameraForRoom(roomKey, newEntityInputs[roomKey + '_camera'])"
                                                />
                                                <button 
                                                    class="btn success small" 
                                                    @click="setCameraForRoom(roomKey, newEntityInputs[roomKey + '_camera'])">
                                                    Set Camera
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <!-- Fans Section -->
                                    <div class="config-section">
                                        <h6>🌀 Fans ({{ (room.fans || []).length }})</h6>
                                        <div class="entity-list">
                                            <div 
                                                v-for="fan in (room.fans || [])" 
                                                :key="fan"
                                                class="entity-item">
                                                <span class="entity-name">{{ fan }}</span>
                                                <button 
                                                    class="entity-remove" 
                                                    @click="removeFanFromRoom(roomKey, fan)">
                                                    Remove
                                                </button>
                                            </div>
                                            <div v-if="!(room.fans || []).length" class="no-entities">
                                                No fans configured
                                            </div>
                                        </div>
                                        
                                        <div class="add-entity-section">
                                            <div class="add-entity-form">
                                                <autocomplete-input
                                                    v-model="newEntityInputs[roomKey + '_fans']"
                                                    :entities="fanEntities"
                                                    placeholder="Select a fan entity..."
                                                    :loading="isLoadingEntities"
                                                    @select="(entity) => addFanToRoom(roomKey, entity.entity_id)"
                                                    @keyup.enter="addFanToRoom(roomKey, newEntityInputs[roomKey + '_fans'])"
                                                />
                                                <button 
                                                    class="btn success small" 
                                                    @click="addFanToRoom(roomKey, newEntityInputs[roomKey + '_fans'])">
                                                    Add Fan
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Global Settings Tab -->
                    <div v-if="activeTab === 'global'" class="settings-section active">
                        <h4>🌍 Global Entity Configuration</h4>
                        <p class="settings-description">Configure global entities for weather, holidays, and environmental sensors</p>
                        
                        <div v-if="isLoadingEntities" class="loading-state">
                            <p>Loading available entities...</p>
                        </div>
                        
                        <div v-else class="global-settings-grid">
                            <!-- Weather Settings -->
                            <div class="global-settings-section">
                                <h5>🌤️ Weather & Environmental</h5>
                                
                                <div class="global-setting-item">
                                    <label>Weather Entity:</label>
                                    <autocomplete-input
                                        v-model="globalSettings.weatherEntity"
                                        :entities="weatherEntities"
                                        placeholder="Select weather entity..."
                                        :loading="isLoadingEntities"
                                        @select="(entity) => globalSettings.weatherEntity = entity.entity_id"
                                        @debug="(msg) => emit('debug', 'AutocompleteInput (Weather): ' + msg)"
                                    />
                                </div>
                                
                                <div class="global-setting-item">
                                    <label>Temperature Entity:</label>
                                    <autocomplete-input
                                        v-model="globalSettings.temperatureEntity"
                                        :entities="temperatureEntities"
                                        placeholder="Select temperature sensor..."
                                        :loading="isLoadingEntities"
                                        @select="(entity) => globalSettings.temperatureEntity = entity.entity_id"
                                        @debug="(msg) => emit('debug', 'AutocompleteInput (Temperature): ' + msg)"
                                    />
                                </div>
                                
                                <div class="global-setting-item">
                                    <label>Humidity Entity:</label>
                                    <autocomplete-input
                                        v-model="globalSettings.humidityEntity"
                                        :entities="humidityEntities"
                                        placeholder="Select humidity sensor..."
                                        :loading="isLoadingEntities"
                                        @select="(entity) => globalSettings.humidityEntity = entity.entity_id"
                                        @debug="(msg) => emit('debug', 'AutocompleteInput (Humidity): ' + msg)"
                                    />
                                </div>
                            </div>
                            
                            <!-- Motion & Occupancy Settings -->
                            <div class="global-settings-section">
                                <h5>🚶 Motion & Occupancy</h5>
                                
                                <div class="global-setting-item">
                                    <label>Motion Entity:</label>
                                    <autocomplete-input
                                        v-model="globalSettings.motionEntity"
                                        :entities="motionEntities"
                                        placeholder="Select motion sensor..."
                                        :loading="isLoadingEntities"
                                        @select="(entity) => globalSettings.motionEntity = entity.entity_id"
                                        @debug="(msg) => emit('debug', 'AutocompleteInput (Motion): ' + msg)"
                                    />
                                </div>
                                
                                <div class="global-setting-item">
                                    <label>Occupancy Entity:</label>
                                    <autocomplete-input
                                        v-model="globalSettings.occupancyEntity"
                                        :entities="occupancyEntities"
                                        placeholder="Select occupancy sensor..."
                                        :loading="isLoadingEntities"
                                        @select="(entity) => globalSettings.occupancyEntity = entity.entity_id"
                                        @debug="(msg) => emit('debug', 'AutocompleteInput (Occupancy): ' + msg)"
                                    />
                                </div>
                            </div>
                            
                            <!-- Holiday Settings -->
                            <div class="global-settings-section">
                                <h5>🎉 Holiday & Special Events</h5>
                                
                                <div class="global-setting-item">
                                    <label>Holiday Entity:</label>
                                    <autocomplete-input
                                        v-model="globalSettings.holidayEntity"
                                        :entities="holidayEntities"
                                        placeholder="Select holiday entity..."
                                        :loading="isLoadingEntities"
                                        @select="(entity) => globalSettings.holidayEntity = entity.entity_id"
                                        @debug="(msg) => emit('debug', 'AutocompleteInput (Holiday): ' + msg)"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Preferences Tab -->
                    <div v-if="activeTab === 'preferences'" class="settings-section active">
                        <h3>User Preferences</h3>
                        
                        <!-- UI Preferences -->
                        <div class="preferences-section">
                            <h4>🎨 User Interface</h4>
                            
                            <div class="preference-item">
                                <label for="theme-select">Theme:</label>
                                <select id="theme-select" v-model="uiPreferences.theme" class="form-control">
                                    <option value="default">Default</option>
                                    <option value="dark">Dark</option>
                                    <option value="light">Light</option>
                                </select>
                            </div>
                        </div>
                        
                        <!-- AI Preferences -->
                        <div class="preferences-section">
                            <h4>🤖 AI Assistant</h4>
                            
                            <div class="preference-item">
                                <label class="checkbox-label">
                                    <input type="checkbox" v-model="aiPreferences.enabled">
                                    <span class="checkmark"></span>
                                    Enable AI Features
                                </label>
                            </div>
                            
                            <div class="preference-item">
                                <label for="ai-model-select">AI Model:</label>
                                <div style="display: flex; align-items: center; gap: 8px;">
                                    <select id="ai-model-select" v-model="aiPreferences.model" class="form-control" :disabled="!aiPreferences.enabled || isLoadingAiModels" style="flex: 1;">
                                        <option v-if="isLoadingAiModels" value="">Loading models...</option>
                                        <option v-else-if="availableAiModels.length === 0" value="">No models available</option>
                                        <option 
                                            v-else
                                            v-for="model in availableAiModels" 
                                            :key="model.name" 
                                            :value="model.name">
                                            {{ model.display_name || model.name }}
                                        </option>
                                    </select>
                                    <button 
                                        type="button" 
                                        @click="loadAvailableAiModels" 
                                        :disabled="isLoadingAiModels"
                                        class="btn btn-small"
                                        title="Refresh AI models">
                                        🔄
                                    </button>
                                </div>
                                <small v-if="isLoadingAiModels" class="text-muted">Fetching available models from Ollama...</small>
                                <small v-else-if="availableAiModels.length === 0" class="text-muted">Ollama may be unavailable - click refresh to try again</small>
                                <small v-else class="text-muted">{{ availableAiModels.length }} model(s) available</small>
                            </div>
                            
                            <div class="preference-item">
                                <label for="ai-temperature">AI Temperature ({{ aiPreferences.temperature }}):</label>
                                <input 
                                    id="ai-temperature"
                                    type="range" 
                                    v-model.number="aiPreferences.temperature" 
                                    min="0" 
                                    max="2" 
                                    step="0.1" 
                                    class="range-input"
                                    :disabled="!aiPreferences.enabled"
                                >
                                <div class="range-labels">
                                    <span>Focused (0)</span>
                                    <span>Balanced (1)</span>
                                    <span>Creative (2)</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="modal-footer">
                    <button class="btn secondary" @click="hide">Cancel</button>
                    <button class="btn primary" @click="saveSettings">💾 Save All Settings</button>
                </div>
            </div>
        </div>
    `
};
