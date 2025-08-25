// Room Card Component
const RoomCard = {
    props: {
        roomKey: String,
        room: Object,
        moods: Object
    },
    emits: ['debug', 'mood-change', 'brightness-change', 'open-light-control', 'refresh-rooms', 'open-camera'],
    setup(props, { emit }) {
        const { ref, computed, watch, onMounted, onBeforeUnmount } = Vue;

        const selectedMood = ref('');
        const userBrightness = ref(0);
        const isUserAdjusting = ref(false);
        const manualMoodOverride = ref(false); // Track if mood was manually set
        const manualMoodTimeout = ref(null); // Timeout for manual override

        // Calculate average brightness from actual light states
        const averageBrightness = computed(() => {
            const lightsOn = props.room.lights_status?.filter(light => light.state === 'on') || [];
            if (lightsOn.length === 0) return 0;
            
            const totalBrightness = lightsOn.reduce((sum, light) => {
                return sum + (light.brightness || 255);
            }, 0);
            
            return Math.round((totalBrightness / lightsOn.length) / 255 * 100);
        });

        // Use average brightness unless user is actively adjusting
        const displayBrightness = computed(() => {
            return isUserAdjusting.value ? userBrightness.value : averageBrightness.value;
        });

        // Initialize user brightness with current average
        userBrightness.value = averageBrightness.value;

        // Detect current mood when component loads or room changes
        const detectCurrentMood = async () => {
            try {
                // Skip detection if mood was manually set recently
                if (manualMoodOverride.value) {
                    console.log(`Skipping mood detection for ${props.roomKey} - manual override active`);
                    return;
                }
                
                // Check if room data is available
                if (!props.room || !props.room.lights_status) {
                    console.log(`Room data not ready for ${props.roomKey}, skipping mood detection`);
                    return;
                }
                
                console.log(`Starting mood detection for ${props.roomKey}...`);
                emit('debug', `RoomCard: Starting mood detection for ${props.roomKey}`);
                
                const response = await fetch(`/api/rooms/${props.roomKey}/detect-mood`);
                console.log(`Mood detection response for ${props.roomKey}:`, response.status);
                
                if (response.ok) {
                    const result = await response.json();
                    console.log(`Mood detection result for ${props.roomKey}:`, result);
                    
                    if (result.detected_mood && result.confidence > 30) {
                        console.log(`✅ Detected mood "${result.detected_mood}" for ${props.roomKey} with ${result.confidence}% confidence`);
                        selectedMood.value = result.detected_mood;
                        console.log(`🎯 selectedMood.value is now: "${selectedMood.value}"`);
                        emit('debug', `RoomCard: Detected mood "${result.detected_mood}" for ${props.roomKey} (${result.confidence}% confidence)`);
                        
                        // Force a re-render by triggering a reactive update
                        setTimeout(() => {
                            console.log(`🔄 Verification: selectedMood.value = "${selectedMood.value}"`);
                        }, 100);
                    } else {
                        selectedMood.value = '';
                        emit('debug', `RoomCard: No clear mood detected for ${props.roomKey} (${result.reason})`);
                    }
                } else {
                    emit('debug', `RoomCard: Failed to detect mood for ${props.roomKey} - HTTP ${response.status}`);
                }
            } catch (error) {
                console.error(`Mood detection error for ${props.roomKey}:`, error);
                emit('debug', `RoomCard: Error detecting mood for ${props.roomKey}: ${error.message}`);
            }
        };

        // Detect mood on component mount and when room lights change
        onMounted(() => {
            console.log(`RoomCard mounted for ${props.roomKey}, starting mood detection...`);
            emit('debug', `RoomCard: Component mounted for ${props.roomKey}, starting mood detection`);
            detectCurrentMood();
        });

        // Cleanup timeouts when component is unmounted
        onBeforeUnmount(() => {
            if (manualMoodTimeout.value) {
                clearTimeout(manualMoodTimeout.value);
            }
            if (detectCurrentMood.timeoutId) {
                clearTimeout(detectCurrentMood.timeoutId);
            }
        });

        // Watch for changes in room lights and re-detect mood
        watch(() => [props.room.lights_on, props.room.lights_status], () => {
            // Skip if manual override is active
            if (manualMoodOverride.value) {
                return;
            }
            // Debounce the mood detection to avoid too many calls
            clearTimeout(detectCurrentMood.timeoutId);
            detectCurrentMood.timeoutId = setTimeout(detectCurrentMood, 1000);
        }, { deep: true });

        // Watch for room data to become available
        watch(() => props.room, (newRoom) => {
            if (newRoom && newRoom.lights_status && !manualMoodOverride.value) {
                console.log(`Room data available for ${props.roomKey}, triggering mood detection`);
                setTimeout(detectCurrentMood, 500);
            }
        }, { immediate: true, deep: true });

        // Watch for changes in averageBrightness and update userBrightness if not actively adjusting
        watch(averageBrightness, (newValue) => {
            if (!isUserAdjusting.value) {
                userBrightness.value = newValue;
            }
        });

        // Camera background functionality
        const cameraImageUrl = computed(() => {
            if (!props.room.camera) return null;
            return `/api/camera/${props.room.camera}/image`;
        });

        const dominantColor = computed(() => {
            const lightsOn = props.room.lights_status?.filter(light => light.state === 'on' && light.color) || [];
            if (lightsOn.length === 0) return null;
            
            // Calculate average color from all lights that are on and have color
            const colorSum = lightsOn.reduce((sum, light) => {
                const color = light.color || [255, 255, 255];
                return [
                    sum[0] + color[0],
                    sum[1] + color[1],
                    sum[2] + color[2]
                ];
            }, [0, 0, 0]);
            
            return [
                Math.round(colorSum[0] / lightsOn.length),
                Math.round(colorSum[1] / lightsOn.length),
                Math.round(colorSum[2] / lightsOn.length)
            ];
        });

        const cardBackgroundStyle = computed(() => {
            if (!cameraImageUrl.value) {
                // Default gradient background when no camera
                return {};
            }
            
            const baseStyle = {
                backgroundImage: `url(${cameraImageUrl.value})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat'
            };
            
            if (dominantColor.value) {
                // Add color overlay from dominant light color
                const [r, g, b] = dominantColor.value;
                const alpha = 0.3; // Adjust opacity of color overlay
                baseStyle.backgroundBlendMode = 'overlay';
                baseStyle.backgroundColor = `rgba(${r}, ${g}, ${b}, ${alpha})`;
            }
            
            return baseStyle;
        });

        const handleMoodChange = (newMood) => {
            selectedMood.value = newMood;
            emit('mood-change', props.roomKey, newMood);
            emit('debug', `RoomCard: Mood changed for ${props.roomKey} to ${newMood}`);
            
            // Set manual override to prevent automatic mood detection
            manualMoodOverride.value = true;
            
            // Clear any existing timeout
            if (manualMoodTimeout.value) {
                clearTimeout(manualMoodTimeout.value);
            }
            
            // Re-enable automatic mood detection after 30 seconds (instead of immediate re-detection)
            manualMoodTimeout.value = setTimeout(() => {
                manualMoodOverride.value = false;
                console.log(`Manual mood override cleared for ${props.roomKey} - automatic detection re-enabled`);
                // Optionally detect current mood after override expires
                setTimeout(detectCurrentMood, 1000);
            }, 30000); // 30 seconds
        };

        const handleBrightnessInput = (event) => {
            isUserAdjusting.value = true;
            userBrightness.value = parseInt(event.target.value);
        };

        const handleBrightnessChange = (event) => {
            const newBrightness = parseInt(event.target.value);
            userBrightness.value = newBrightness;
            isUserAdjusting.value = false; // Allow automatic updates again
            emit('brightness-change', props.roomKey, newBrightness);
            emit('debug', `RoomCard: Brightness changed for ${props.roomKey} to ${newBrightness}%`);
        };

        const setMood = (mood) => {
            handleMoodChange(mood);
        };

        const randomColors = async () => {
            try {
                emit('debug', `RoomCard: Random colors for ${props.roomKey}`);
                const response = await fetch(`/api/rooms/${props.roomKey}/random-colors`, {
                    method: 'POST'
                });

                if (!response.ok) {
                    throw new Error(`Failed to apply random colors: ${response.status}`);
                }

                const result = await response.json();
                if (window.showNotification) {
                    window.showNotification(`Random colors applied to ${result.room || props.roomKey}`, 'success');
                }
                emit('debug', `RoomCard: Successfully applied random colors to ${props.roomKey}`);
            } catch (error) {
                emit('debug', `ERROR in randomColors: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Failed to apply random colors to ${props.roomKey}`, 'error');
                }
            }
        };

        const aiProcess = async () => {
            try {
                // Skip AI process if manual override is active
                if (manualMoodOverride.value) {
                    console.log(`Skipping AI process for ${props.roomKey} - manual override active`);
                    if (window.showNotification) {
                        window.showNotification(`AI process skipped for ${props.roomKey} - manual mood override active`, 'info');
                    }
                    return;
                }
                
                emit('debug', `RoomCard: AI process for ${props.roomKey}`);
                const response = await fetch(`/api/rooms/${props.roomKey}/ai-process`, {
                    method: 'POST'
                });

                if (!response.ok) {
                    throw new Error(`Failed to run AI process: ${response.status}`);
                }

                const result = await response.json();
                console.log('AI Process Result:', result);
                
                if (result.success) {
                    // Show notification with the specific mood and reason
                    const reasonText = result.reason ? ` (${result.reason})` : '';
                    if (window.showNotification) {
                        window.showNotification(`🤖 AI chose "${result.mood}" mood for ${result.room}${reasonText}`, 'success');
                    }
                    
                    // Update the selected mood to reflect AI's choice
                    selectedMood.value = result.mood;
                    
                    // Set manual override to prevent automatic mood detection from overriding AI's choice
                    manualMoodOverride.value = true;
                    
                    // Clear any existing timeout
                    if (manualMoodTimeout.value) {
                        clearTimeout(manualMoodTimeout.value);
                    }
                    
                    // Re-enable automatic mood detection after 30 seconds (same as manual selection)
                    manualMoodTimeout.value = setTimeout(() => {
                        manualMoodOverride.value = false;
                        console.log(`AI mood override cleared for ${props.roomKey} - automatic detection re-enabled`);
                        // Optionally detect current mood after override expires
                        setTimeout(detectCurrentMood, 1000);
                    }, 30000); // 30 seconds
                    
                    // Emit the mood change to update the backend/parent components
                    emit('mood-change', props.roomKey, result.mood);
                    
                    // Emit refresh to update room data
                    emit('refresh-rooms');
                    
                    emit('debug', `RoomCard: AI selected mood "${result.mood}" for ${props.roomKey}${reasonText}`);
                } else {
                    if (window.showNotification) {
                        window.showNotification(`Failed to process room: ${result.error}`, 'error');
                    }
                    emit('debug', `ERROR in AI process: ${result.error}`);
                }
            } catch (error) {
                emit('debug', `ERROR in aiProcess: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error processing room: ${error.message}`, 'error');
                }
            }
        };

        const openLightControl = (entity, name) => {
            // Check if light is unavailable and show notification instead
            const light = props.room.lights_status?.find(l => l.entity === entity);
            if (light && light.state === 'unavailable') {
                if (window.showNotification) {
                    window.showNotification(`${name} is currently unavailable`, 'error');
                }
                emit('debug', `Cannot open light control for unavailable light: ${entity}`);
                return;
            }
            
            emit('debug', `RoomCard: Opening light control for ${entity}`);
            emit('open-light-control', entity, name, props.roomKey);
        };

        const openCamera = () => {
            if (props.room.camera) {
                emit('open-camera', props.room.camera, props.room.name);
                emit('debug', `RoomCard: Opening camera for ${props.roomKey}: ${props.room.camera}`);
            }
        };

        // Add fan toggle functionality
        const handleFanToggle = (fanEntity) => {
            const fan = props.room.fans_status?.find(f => f.entity === fanEntity);
            if (fan) {
                const newState = fan.state === 'on' ? 'off' : 'on';
                fetch(`/api/fans/${fanEntity}/control`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ state: newState })
                }).then(() => {
                    emit('refresh-rooms');
                });
            }
        };

        return {
            selectedMood,
            userBrightness,
            displayBrightness,
            averageBrightness,
            manualMoodOverride,
            handleMoodChange,
            handleBrightnessInput,
            handleBrightnessChange,
            setMood,
            randomColors,
            aiProcess,
            openLightControl,
            openCamera,
            cameraImageUrl,
            dominantColor,
            cardBackgroundStyle,
            detectCurrentMood,
            handleFanToggle
        };
    },
    template: `
        <div class="room-card" :style="cardBackgroundStyle">
            <div class="room-card-overlay">
                <div class="room-header">
                    <div class="room-title">{{ room.name }}</div>
                    <div class="room-status-section">
                        <div class="room-status">{{ room.lights_on }}/{{ room.light_count }} lights on</div>
                        <div v-if="room.camera" class="room-camera-icon" @click="openCamera" title="View Camera">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.65 0-3 1.35-3 3s1.35 3 3 3 3-1.35 3-3-1.35-3-3-3z"/>
                            </svg>
                        </div>
                    </div>
                </div>
                
                <div class="lights-preview">
                    <div 
                        v-for="light in room.lights_status" 
                        :key="light.entity"
                        class="light-dot"
                        :class="light.state"
                        :style="{ 
                            backgroundColor: light.state === 'unavailable' 
                                ? 'rgba(255,255,255,0.05)' 
                                : light.color 
                                    ? \`rgb(\${light.color.join(',')})\`
                                    : (light.state === 'on' ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.1)')
                        }"
                        :title="light.entity.replace(/^light\\./, '').replace(/_/g, ' ').replace(/\\b\\w/g, l => l.toUpperCase()) + (light.state === 'unavailable' ? ' (Unavailable)' : '')"
                        :data-entity="light.entity"
                        @click="light.state !== 'unavailable' && openLightControl(light.entity, light.entity.replace(/^light\\./, '').replace(/_/g, ' ').replace(/\\b\\w/g, l => l.toUpperCase()))">
                    </div>
                </div>
                
                <div class="brightness-control">
                    <div class="brightness-label">
                        <span>💡 Room Brightness</span>
                        <span class="brightness-value">{{ displayBrightness }}%</span>
                    </div>
                    <input 
                        type="range" 
                        class="brightness-slider" 
                        min="0" 
                        max="100" 
                        :value="displayBrightness"
                        @input="handleBrightnessInput"
                        @change="handleBrightnessChange">
                </div>
                
                <div class="mood-selector">
                    <moods-dropdown
                        :model-value="selectedMood"
                        :moods="moods"
                        placeholder="Select a mood..."
                        :include-off="true"
                        @update:model-value="handleMoodChange"
                        @debug="$emit('debug', $event)">
                    </moods-dropdown>
                    <span v-if="manualMoodOverride" class="manual-override-indicator" title="Manual mode - automatic mood detection disabled">🔒</span>
                </div>
                
                <div class="room-controls">
                    <button class="btn small success" @click="setMood('bright')" title="Bright">💡</button>
                    <button class="btn small primary" @click="setMood('off')" title="Off">🌙</button>
                    <button class="btn small" @click="randomColors" title="Random">🎨</button>
                    <button class="btn small" @click="aiProcess" title="AI">🤖</button>
                    <button class="btn small" @click="detectCurrentMood" style="background: orange;" title="Detect">🔍</button>
                </div>
            </div>
        </div>
    `
};
