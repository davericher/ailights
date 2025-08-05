// Camera Modal Component
const CameraModal = {
    props: {
        visible: {
            type: Boolean,
            default: false
        },
        cameraEntity: {
            type: String,
            default: ''
        },
        roomName: {
            type: String,
            default: ''
        }
    },
    emits: ['close', 'debug'],
    setup(props, { emit }) {
        const { ref, computed, watch, onMounted, onUnmounted } = Vue;

        const imageUrl = computed(() => {
            if (!props.cameraEntity) return '';
            return `/api/camera/${props.cameraEntity}/image`;
        });

        const refreshInterval = ref(null);

        // Auto-refresh camera image every 2 seconds when modal is open
        const startAutoRefresh = () => {
            if (refreshInterval.value) {
                clearInterval(refreshInterval.value);
            }
            
            if (props.visible && props.cameraEntity) {
                refreshInterval.value = setInterval(() => {
                    // Force refresh by adding timestamp to URL
                    const img = document.querySelector('.camera-live-image');
                    if (img) {
                        const baseUrl = `/api/camera/${props.cameraEntity}/image`;
                        img.src = `${baseUrl}?t=${Date.now()}`;
                    }
                }, 2000);
            }
        };

        const stopAutoRefresh = () => {
            if (refreshInterval.value) {
                clearInterval(refreshInterval.value);
                refreshInterval.value = null;
            }
        };

        // Watch for visibility changes
        watch(() => props.visible, (newVisible) => {
            if (newVisible) {
                startAutoRefresh();
            } else {
                stopAutoRefresh();
            }
        });

        // Cleanup on unmount
        onUnmounted(() => {
            stopAutoRefresh();
        });

        const handleClose = () => {
            emit('close');
            emit('debug', `Camera modal closed for ${props.cameraEntity}`);
        };

        const handleImageError = (event) => {
            console.error(`Failed to load camera image: ${props.cameraEntity}`);
            emit('debug', `Failed to load camera image: ${props.cameraEntity}`);
        };

        const refreshImage = () => {
            const img = document.querySelector('.camera-live-image');
            if (img) {
                const baseUrl = `/api/camera/${props.cameraEntity}/image`;
                img.src = `${baseUrl}?t=${Date.now()}`;
                emit('debug', `Manually refreshed camera image: ${props.cameraEntity}`);
            }
        };

        return {
            imageUrl,
            handleClose,
            handleImageError,
            refreshImage
        };
    },
    template: `
        <div v-if="visible" class="modal-overlay" @click.self="handleClose">
            <div class="camera-modal">
                <div class="modal-header">
                    <h3>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="vertical-align: middle; margin-right: 8px;">
                            <path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.65 0-3 1.35-3 3s1.35 3 3 3 3-1.35 3-3-1.35-3-3-3z"/>
                        </svg>
                        {{ roomName }} Camera
                    </h3>
                    <div class="camera-controls">
                        <button class="btn-compact" @click="refreshImage" title="Refresh Image">
                            🔄
                        </button>
                        <button class="modal-close" @click="handleClose">×</button>
                    </div>
                </div>
                
                <div class="camera-content">
                    <div v-if="!cameraEntity" class="camera-error">
                        <p>No camera configured for this room</p>
                    </div>
                    
                    <div v-else class="camera-container">
                        <img 
                            :src="imageUrl + '?t=' + Date.now()"
                            :alt="roomName + ' Camera'"
                            class="camera-live-image"
                            @error="handleImageError"
                            @load="$emit('debug', 'Camera image loaded: ' + cameraEntity)">
                        
                        <div class="camera-info">
                            <span class="camera-entity">{{ cameraEntity }}</span>
                            <span class="camera-status">🔴 LIVE</span>
                        </div>
                    </div>
                </div>
                
                <div class="modal-footer">
                    <p class="camera-note">
                        📡 Auto-refreshes every 2 seconds • Click outside or × to close
                    </p>
                </div>
            </div>
        </div>
    `
};
