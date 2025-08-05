// Room Card Component
const RoomCard = {
    props: {
        roomKey: String,
        room: Object,
        moods: Object
    },
    emits: ['debug', 'mood-change', 'brightness-change', 'open-light-control', 'refresh-rooms'],
    setup(props, { emit }) {
        const { ref, computed, watch } = Vue;

        const selectedMood = ref('');
        const userBrightness = ref(0);
        const isUserAdjusting = ref(false);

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

        return {
            selectedMood,
            userBrightness,
            displayBrightness,
            averageBrightness,
            handleMoodChange,
            handleBrightnessInput,
            handleBrightnessChange,
            setMood,
            randomColors,
            aiProcess,
            openLightControl,
            cameraImageUrl,
            dominantColor,
            cardBackgroundStyle
        };
    },
    template: `
        <div class="room-card" :style="cardBackgroundStyle">
            <div class="room-card-overlay">
                <div class="room-header">
                    <div class="room-title">{{ room.name }}</div>
                    <div class="room-status">{{ room.lights_on }}/{{ room.light_count }} lights on</div>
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
                        v-model="selectedMood"
                        :moods="moods"
                        placeholder="Select a mood..."
                        :include-off="true"
                        @change="handleMoodChange"
                        @debug="$emit('debug', $event)">
                    </moods-dropdown>
                </div>
                
                <div class="room-controls">
                    <button class="btn small success" @click="setMood('bright')">💡 Bright</button>
                    <button class="btn small primary" @click="setMood('off')">🌙 Off</button>
                    <button class="btn small" @click="randomColors">🎨 Random</button>
                    <button class="btn small" @click="aiProcess">🤖 AI</button>
                </div>
            </div>
        </div>
    `
};
