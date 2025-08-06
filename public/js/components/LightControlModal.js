// Individual Light Control Modal Component
const LightControlModal = {
    props: {
        entity: String,
        name: String,
        roomKey: String,
        visible: Boolean
    },
    emits: ['close', 'debug'],
    setup(props, { emit }) {
        const { ref, watch, onMounted } = Vue;

        const brightness = ref(100);
        const color = ref('#ffffff');
        const isOn = ref(true);
        const loading = ref(false);

        // Load current light state when modal opens
        watch(() => props.visible, async (newVisible) => {
            if (newVisible && props.entity) {
                await loadLightState();
            }
        });

        const loadLightState = async () => {
            try {
                loading.value = true;
                const response = await fetch(`/api/lights/${props.entity}/state`);
                if (response.ok) {
                    const state = await response.json();
                    isOn.value = state.state === 'on';
                    
                    // Load brightness from attributes
                    if (state.attributes?.brightness) {
                        brightness.value = Math.round((state.attributes.brightness / 255) * 100);
                    } else {
                        brightness.value = 100;
                    }
                    
                    // Load color from attributes.rgb_color (not state.color!)
                    if (state.attributes?.rgb_color) {
                        const [r, g, b] = state.attributes.rgb_color;
                        color.value = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
                        emit('debug', `Loaded light color: rgb(${r}, ${g}, ${b}) = ${color.value}`);
                    } else {
                        // Default to white if no color is set
                        color.value = '#ffffff';
                        emit('debug', 'No rgb_color found, defaulting to white');
                    }
                }
            } catch (error) {
                emit('debug', `Failed to load light state: ${error.message}`);
            } finally {
                loading.value = false;
            }
        };

        const updateBrightnessDisplay = (value) => {
            brightness.value = value;
        };

        const applyLightSettings = async () => {
            try {
                loading.value = true;
                emit('debug', `Applying settings to ${props.entity}: brightness=${brightness.value}%, color=${color.value}`);

                const response = await fetch(`/api/lights/${props.entity}/control`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        state: isOn.value ? 'on' : 'off',
                        brightness: isOn.value ? Math.round((brightness.value / 100) * 255) : undefined,
                        rgb_color: isOn.value ? hexToRgb(color.value) : undefined
                    })
                });

                if (response.ok) {
                    if (window.showNotification) {
                        window.showNotification(`${props.name} settings applied`, 'success');
                    }
                    emit('close');
                } else {
                    throw new Error(`Failed to apply settings: ${response.status}`);
                }
            } catch (error) {
                emit('debug', `Failed to apply light settings: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Failed to update ${props.name}`, 'error');
                }
            } finally {
                loading.value = false;
            }
        };

        const toggleLight = async () => {
            try {
                loading.value = true;
                const newState = !isOn.value;
                emit('debug', `Toggling ${props.entity} to ${newState ? 'on' : 'off'}`);

                const response = await fetch(`/api/lights/${props.entity}/control`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        state: newState ? 'on' : 'off'
                    })
                });

                if (response.ok) {
                    isOn.value = newState;
                    if (window.showNotification) {
                        window.showNotification(`${props.name} turned ${newState ? 'on' : 'off'}`, 'success');
                    }
                } else {
                    throw new Error(`Failed to toggle light: ${response.status}`);
                }
            } catch (error) {
                emit('debug', `Failed to toggle light: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Failed to toggle ${props.name}`, 'error');
                }
            } finally {
                loading.value = false;
            }
        };

        const hexToRgb = (hex) => {
            const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
            return result ? [
                parseInt(result[1], 16),
                parseInt(result[2], 16),
                parseInt(result[3], 16)
            ] : [255, 255, 255];
        };

        const close = () => {
            emit('close');
        };

        return {
            brightness,
            color,
            isOn,
            loading,
            updateBrightnessDisplay,
            applyLightSettings,
            toggleLight,
            close
        };
    },
    template: `
        <div v-if="visible" class="modal-overlay" @click="close">
            <div class="light-control-modal" @click.stop>
                <div class="modal-header">
                    <h3>💡 {{ name }}</h3>
                    <button class="close-btn" @click="close">×</button>
                </div>
                
                <div class="modal-content">
                    <div v-if="loading" class="loading-spinner">
                        <div class="spinner"></div>
                        <p>Loading...</p>
                    </div>
                    
                    <div v-else class="light-controls">
                        <div class="control-group">
                            <label class="control-label">Power</label>
                            <button 
                                class="btn toggle-btn"
                                :class="{ on: isOn, off: !isOn }"
                                @click="toggleLight">
                                {{ isOn ? '🔆 ON' : '🌙 OFF' }}
                            </button>
                        </div>
                        
                        <div v-if="isOn" class="control-group">
                            <label class="control-label">
                                Brightness
                                <span class="brightness-value">{{ brightness }}%</span>
                            </label>
                            <input 
                                type="range" 
                                class="brightness-slider" 
                                min="1" 
                                max="100" 
                                v-model="brightness"
                                @input="updateBrightnessDisplay(brightness)">
                        </div>
                        
                        <div v-if="isOn" class="control-group">
                            <label class="control-label">Color</label>
                            <input 
                                type="color" 
                                class="color-picker" 
                                v-model="color">
                        </div>
                    </div>
                </div>
                
                <div class="modal-footer">
                    <button class="btn secondary" @click="close">Cancel</button>
                    <button 
                        class="btn primary" 
                        @click="applyLightSettings"
                        :disabled="loading">
                        {{ loading ? 'Applying...' : 'Apply' }}
                    </button>
                </div>
            </div>
        </div>
    `
};
