// Mood Manager Component
const MoodManager = {
    props: {
        moods: {
            type: Object,
            default: () => ({})
        },
        rooms: {
            type: Object,
            default: () => ({})
        }
    },
    emits: ['debug', 'refresh-moods'],
    setup(props, { emit }) {
        const { ref, reactive, computed, onMounted } = Vue;

        const isLoading = ref(false);
        const showMoodEditor = ref(false);
        const showImportExport = ref(false);
        const currentEditingMood = ref(null);
        const importExportMode = ref('import'); // 'import' or 'export'
        
        // Preview functionality
        const showPreviewModal = ref(false);
        const previewingMood = ref(null);
        const previewStatus = ref('idle'); // 'idle', 'loading', 'active', 'complete'
        const selectedRoomForPreview = ref('all');
        const previewDuration = ref(5);

        // Mood editor form data
        const moodForm = reactive({
            name: '',
            description: '',
            category: 'custom',
            minBrightness: 20,
            maxBrightness: 80,
            colors: ['#ff6b6b', '#4ecdc4']
        });

        // System moods that cannot be deleted
        const systemMoods = ['off', 'bright', 'energize', 'mellow', 'cozy', 'focus', 'vibe', 'calm', 'mystery', 'winter', 'dynamic', 'dramatic', 'midnight'];

        // Categories for mood classification
        const categories = [
            { value: 'custom', label: 'Custom' },
            { value: 'weather', label: 'Weather' },
            { value: 'time', label: 'Time of Day' },
            { value: 'activity', label: 'Activity' },
            { value: 'seasonal', label: 'Seasonal' }
        ];

        // Convert moods object to array for easier manipulation
        const moodsList = computed(() => {
            return Object.entries(props.moods || {}).map(([key, mood]) => ({
                key,
                name: mood.name || key,
                description: mood.description || '',
                colors: mood.colors || [],
                brightness_range: mood.brightness_range || [20, 80],
                category: mood.category || 'custom',
                isSystem: systemMoods.includes(key),
                transition_time: mood.transition_time || 3,
                color_temp_range: mood.color_temp_range || [2700, 6500]
            }));
        });

        // Filtered moods by category
        const filteredMoods = computed(() => {
            return moodsList.value; // For now, return all moods
        });

        // Available rooms for preview
        const availableRooms = computed(() => {
            const roomsList = [{ key: 'all', name: 'All Rooms' }];
            if (props.rooms) {
                Object.keys(props.rooms).forEach(roomName => {
                    const room = props.rooms[roomName];
                    if (room && room.lights && Object.keys(room.lights).length > 0) {
                        roomsList.push({ key: roomName, name: roomName });
                    }
                });
            }
            return roomsList;
        });

        const createNewMood = () => {
            emit('debug', 'MoodManager: Creating new mood');
            currentEditingMood.value = null;
            
            // Reset form
            Object.assign(moodForm, {
                name: '',
                description: '',
                category: 'custom',
                minBrightness: 20,
                maxBrightness: 80,
                colors: ['#ff6b6b', '#4ecdc4']
            });
            
            showMoodEditor.value = true;
        };

        const editMood = async (moodKey) => {
            emit('debug', `MoodManager: Editing mood ${moodKey}`);
            
            try {
                const response = await fetch(`/api/moods/${encodeURIComponent(moodKey)}`);
                if (!response.ok) throw new Error('Failed to load mood');
                
                const mood = await response.json();
                currentEditingMood.value = mood;
                
                // Populate form
                Object.assign(moodForm, {
                    name: mood.name || '',
                    description: mood.description || '',
                    category: mood.category || 'custom',
                    minBrightness: mood.brightness_range ? mood.brightness_range[0] : 20,
                    maxBrightness: mood.brightness_range ? mood.brightness_range[1] : 80,
                    colors: mood.colors || ['#ff6b6b', '#4ecdc4']
                });
                
                showMoodEditor.value = true;
            } catch (error) {
                emit('debug', `ERROR editing mood: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error loading mood: ${error.message}`, 'error');
                }
            }
        };

        const duplicateMood = async (moodKey) => {
            emit('debug', `MoodManager: Duplicating mood ${moodKey}`);
            
            try {
                const newMoodKey = `${moodKey}_copy_${Date.now()}`;
                const response = await fetch(`/api/moods/${encodeURIComponent(moodKey)}/duplicate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ newMoodKey })
                });
                
                if (!response.ok) throw new Error('Failed to duplicate mood');
                
                if (window.showNotification) {
                    window.showNotification('Mood duplicated successfully!', 'success');
                }
                emit('refresh-moods');
            } catch (error) {
                emit('debug', `ERROR duplicating mood: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error duplicating mood: ${error.message}`, 'error');
                }
            }
        };

        const deleteMood = async (moodKey, moodName) => {
            if (!confirm(`Are you sure you want to delete the mood "${moodName}"? This cannot be undone.`)) {
                return;
            }
            
            emit('debug', `MoodManager: Deleting mood ${moodKey}`);
            
            try {
                const response = await fetch(`/api/moods/${encodeURIComponent(moodKey)}`, {
                    method: 'DELETE'
                });
                
                if (!response.ok) throw new Error('Failed to delete mood');
                
                if (window.showNotification) {
                    window.showNotification('Mood deleted successfully!', 'success');
                }
                emit('refresh-moods');
            } catch (error) {
                emit('debug', `ERROR deleting mood: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error deleting mood: ${error.message}`, 'error');
                }
            }
        };

        const showPreviewDialog = (moodKey, moodName) => {
            previewMoodKey.value = moodKey;
            previewMoodName.value = moodName;
            selectedPreviewRoom.value = '';
            showPreviewModal.value = true;
            isPreviewRunning.value = false;
            previewProgress.value = 0;
        };

        const hidePreviewDialog = () => {
            showPreviewModal.value = false;
            previewMoodKey.value = '';
            previewMoodName.value = '';
            selectedPreviewRoom.value = '';
            isPreviewRunning.value = false;
            previewProgress.value = 0;
        };

        const startPreview = async () => {
            if (!previewMoodKey.value || isPreviewRunning.value) return;
            
            isPreviewRunning.value = true;
            previewProgress.value = 10;
            
            try {
                // Simulate progress updates
                const progressInterval = setInterval(() => {
                    if (previewProgress.value < 90) {
                        previewProgress.value += 20;
                    }
                }, 300);
                
                await previewMood(previewMoodKey.value, selectedPreviewRoom.value);
                
                clearInterval(progressInterval);
                previewProgress.value = 100;
                
                // Auto-close after success
                setTimeout(() => {
                    hidePreviewDialog();
                }, 1000);
                
            } catch (error) {
                console.error('Preview failed:', error);
                isPreviewRunning.value = false;
                previewProgress.value = 0;
            }
        };

        const previewMood = async (moodKey, moodName) => {
            emit('debug', `MoodManager: Previewing mood ${moodKey} in room ${selectedRoomForPreview.value}`);
            
            try {
                previewStatus.value = 'loading';
                
                // Get lights from selected room(s)
                let allLights = [];
                
                if (selectedRoomForPreview.value === 'all') {
                    // Get all lights from all rooms for preview
                    Object.keys(props.rooms).forEach(roomName => {
                        const room = props.rooms[roomName];
                        if (room && room.lights) {
                            Object.keys(room.lights).forEach(lightId => {
                                const light = room.lights[lightId];
                                if (light && light.reachable !== false) {
                                    allLights.push({
                                        id: lightId,
                                        ...light
                                    });
                                }
                            });
                        }
                    });
                } else {
                    // Get lights from selected room only
                    const selectedRoom = props.rooms[selectedRoomForPreview.value];
                    if (selectedRoom && selectedRoom.lights) {
                        Object.keys(selectedRoom.lights).forEach(lightId => {
                            const light = selectedRoom.lights[lightId];
                            if (light && light.reachable !== false) {
                                allLights.push({
                                    id: lightId,
                                    ...light
                                });
                            }
                        });
                    }
                }

                if (allLights.length === 0) {
                    previewStatus.value = 'idle';
                    if (window.showNotification) {
                        const roomText = selectedRoomForPreview.value === 'all' ? 'any room' : selectedRoomForPreview.value;
                        window.showNotification(`No reachable lights found in ${roomText}`, 'warning');
                    }
                    return;
                }

                const response = await fetch(`/api/moods/${encodeURIComponent(moodKey)}/preview`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ lights: allLights, duration: previewDuration.value })
                });

                if (!response.ok) throw new Error('Failed to preview mood');
                
                previewStatus.value = 'active';
                
                if (window.showNotification) {
                    const roomText = selectedRoomForPreview.value === 'all' ? 'all rooms' : selectedRoomForPreview.value;
                    window.showNotification(`Previewing "${moodName}" in ${roomText} for ${previewDuration.value} seconds`, 'info');
                }
                
                // Set timer to show completion
                setTimeout(() => {
                    previewStatus.value = 'complete';
                    setTimeout(() => {
                        previewStatus.value = 'idle';
                        showPreviewModal.value = false;
                    }, 1000);
                }, previewDuration.value * 1000);
                
            } catch (error) {
                previewStatus.value = 'idle';
                emit('debug', `ERROR previewing mood: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error previewing mood: ${error.message}`, 'error');
                }
            }
        };

        const saveMood = async () => {
            emit('debug', 'MoodManager: Saving mood');
            
            try {
                const moodData = {
                    name: moodForm.name,
                    description: moodForm.description,
                    category: moodForm.category,
                    brightness_range: [moodForm.minBrightness, moodForm.maxBrightness],
                    colors: moodForm.colors.filter(color => color), // Remove empty colors
                    transition_time: 3,
                    color_temp_range: [2700, 6500]
                };
                
                let url, method;
                
                if (currentEditingMood.value) {
                    // Updating existing mood
                    url = `/api/moods/${encodeURIComponent(currentEditingMood.value.key)}`;
                    method = 'PUT';
                } else {
                    // Creating new mood
                    const moodKey = moodForm.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
                    url = '/api/moods';
                    method = 'POST';
                    moodData.key = moodKey;
                }
                
                const response = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(moodData)
                });
                
                if (!response.ok) throw new Error('Failed to save mood');
                
                if (window.showNotification) {
                    window.showNotification(`Mood ${currentEditingMood.value ? 'updated' : 'created'} successfully!`, 'success');
                }
                
                closeMoodEditor();
                emit('refresh-moods');
            } catch (error) {
                emit('debug', `ERROR saving mood: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error saving mood: ${error.message}`, 'error');
                }
            }
        };

        const closeMoodEditor = () => {
            showMoodEditor.value = false;
            currentEditingMood.value = null;
        };

        const addColor = () => {
            moodForm.colors.push('#ffffff');
        };

        const removeColor = (index) => {
            if (moodForm.colors.length <= 2) {
                if (window.showNotification) {
                    window.showNotification('A mood must have at least 2 colors', 'warning');
                }
                return;
            }
            moodForm.colors.splice(index, 1);
        };

        const openImportExport = (mode) => {
            importExportMode.value = mode;
            showImportExport.value = true;
        };

        const closeImportExport = () => {
            showImportExport.value = false;
        };

        const exportMoods = async () => {
            emit('debug', 'MoodManager: Exporting moods');
            
            try {
                const response = await fetch('/api/moods/export');
                if (!response.ok) throw new Error('Failed to export moods');
                
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `moods-export-${new Date().toISOString().split('T')[0]}.json`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
                
                if (window.showNotification) {
                    window.showNotification('Moods exported successfully!', 'success');
                }
                closeImportExport();
            } catch (error) {
                emit('debug', `ERROR exporting moods: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error exporting moods: ${error.message}`, 'error');
                }
            }
        };

        const handleFileImport = async (event) => {
            const file = event.target.files[0];
            if (!file) return;
            
            emit('debug', 'MoodManager: Importing moods from file');
            
            try {
                const text = await file.text();
                const moodData = JSON.parse(text);
                
                const response = await fetch('/api/moods/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(moodData)
                });
                
                if (!response.ok) throw new Error('Failed to import moods');
                
                const result = await response.json();
                if (window.showNotification) {
                    window.showNotification(`Successfully imported ${result.imported} moods!`, 'success');
                }
                
                closeImportExport();
                emit('refresh-moods');
                
                // Reset file input
                event.target.value = '';
            } catch (error) {
                emit('debug', `ERROR importing moods: ${error.message}`);
                if (window.showNotification) {
                    window.showNotification(`Error importing moods: ${error.message}`, 'error');
                }
            }
        };

        return {
            isLoading,
            showMoodEditor,
            showImportExport,
            currentEditingMood,
            importExportMode,
            moodForm,
            categories,
            moodsList,
            filteredMoods,
            availableRooms,
            
            // Preview functionality
            showPreviewModal,
            previewingMood,
            previewStatus,
            selectedRoomForPreview,
            previewDuration,
            
            createNewMood,
            editMood,
            duplicateMood,
            deleteMood,
            showPreviewDialog,
            hidePreviewDialog,
            startPreview,
            previewMood,
            saveMood,
            closeMoodEditor,
            addColor,
            removeColor,
            openImportExport,
            closeImportExport,
            exportMoods,
            handleFileImport
        };
    },
    template: `
        <div class="mood-manager">
            <!-- Header -->
            <div class="mood-manager-header">
                <div>
                    <h4>🎨 Mood Management</h4>
                    <p class="settings-description">Create, edit, and manage lighting moods for your smart home</p>
                </div>
                <div class="mood-manager-actions">
                    <button class="btn primary" @click="createNewMood">✨ New Mood</button>
                    <button class="btn" @click="openImportExport('import')">📥 Import</button>
                    <button class="btn" @click="openImportExport('export')">📤 Export</button>
                </div>
            </div>

            <!-- Loading State -->
            <div v-if="isLoading" class="loading-state">
                <p>Loading moods...</p>
            </div>

            <!-- Mood Grid -->
            <div v-else class="mood-grid">
                <div 
                    v-for="mood in filteredMoods" 
                    :key="mood.key"
                    :class="['mood-card', mood.isSystem ? 'system-mood' : 'custom-mood']">
                    
                    <div class="mood-card-header">
                        <h3 class="mood-name">{{ mood.name }}</h3>
                        <div class="mood-actions">
                            <button 
                                class="mood-action-btn preview" 
                                @click="showPreviewDialog(mood.key, mood.name)"
                                title="Preview">
                                👁️
                            </button>
                            <button 
                                class="mood-action-btn edit" 
                                @click="editMood(mood.key)"
                                title="Edit">
                                ✏️
                            </button>
                            <button 
                                class="mood-action-btn duplicate" 
                                @click="duplicateMood(mood.key)"
                                title="Duplicate">
                                📋
                            </button>
                            <button 
                                v-if="!mood.isSystem"
                                class="mood-action-btn delete" 
                                @click="deleteMood(mood.key, mood.name)"
                                title="Delete">
                                🗑️
                            </button>
                        </div>
                    </div>
                    
                    <div class="mood-description">
                        {{ mood.description || 'No description' }}
                    </div>
                    
                    <div class="mood-properties">
                        <div class="mood-property">
                            <div class="mood-property-label">Brightness Range</div>
                            <div class="mood-property-value">
                                {{ mood.brightness_range[0] }}% - {{ mood.brightness_range[1] }}%
                            </div>
                        </div>
                        <div class="mood-property">
                            <div class="mood-property-label">Category</div>
                            <div class="mood-property-value">{{ mood.category || 'Custom' }}</div>
                        </div>
                    </div>
                    
                    <div class="mood-colors">
                        <div 
                            v-for="(color, index) in mood.colors.slice(0, 8)" 
                            :key="index"
                            class="mood-color-dot" 
                            :style="{ backgroundColor: color }"
                            :title="color">
                        </div>
                        <div 
                            v-if="mood.colors.length > 8"
                            class="mood-color-dot more-colors"
                            :title="\`+\${mood.colors.length - 8} more colors\`">
                            +{{ mood.colors.length - 8 }}
                        </div>
                    </div>
                    
                    <div class="mood-stats">
                        <span>{{ mood.isSystem ? '🏠 System' : '👤 Custom' }}</span>
                        <span>{{ mood.colors.length }} colors</span>
                    </div>
                </div>
            </div>

            <!-- Mood Editor Modal -->
            <div v-if="showMoodEditor" class="modal-overlay" @click="closeMoodEditor">
                <div class="mood-editor-modal" @click.stop>
                    <div class="mood-editor-header">
                        <h3>{{ currentEditingMood ? 'Edit Mood' : 'Create New Mood' }}</h3>
                        <button class="modal-close" @click="closeMoodEditor">×</button>
                    </div>
                    
                    <div class="mood-editor-form">
                        <div class="form-row">
                            <div class="form-group">
                                <label>Mood Name</label>
                                <input 
                                    type="text" 
                                    v-model="moodForm.name" 
                                    placeholder="Enter mood name" 
                                    required>
                            </div>
                            <div class="form-group">
                                <label>Category</label>
                                <select v-model="moodForm.category">
                                    <option 
                                        v-for="category in categories" 
                                        :key="category.value" 
                                        :value="category.value">
                                        {{ category.label }}
                                    </option>
                                </select>
                            </div>
                        </div>
                        
                        <div class="form-group full-width">
                            <label>Description</label>
                            <textarea 
                                v-model="moodForm.description" 
                                placeholder="Describe this mood and when to use it">
                            </textarea>
                        </div>
                        
                        <div class="form-row">
                            <div class="form-group">
                                <label>Minimum Brightness: {{ moodForm.minBrightness }}%</label>
                                <input 
                                    type="range" 
                                    v-model="moodForm.minBrightness" 
                                    min="0" 
                                    max="100"
                                    @input="moodForm.minBrightness = Math.min(moodForm.minBrightness, moodForm.maxBrightness - 1)">
                            </div>
                            <div class="form-group">
                                <label>Maximum Brightness: {{ moodForm.maxBrightness }}%</label>
                                <input 
                                    type="range" 
                                    v-model="moodForm.maxBrightness" 
                                    min="0" 
                                    max="100"
                                    @input="moodForm.maxBrightness = Math.max(moodForm.maxBrightness, moodForm.minBrightness + 1)">
                            </div>
                        </div>
                        
                        <div class="form-group full-width">
                            <label>Colors</label>
                            <div class="color-picker-group">
                                <div 
                                    v-for="(color, index) in moodForm.colors" 
                                    :key="index"
                                    class="color-picker-item">
                                    <input 
                                        type="color" 
                                        v-model="moodForm.colors[index]">
                                    <button 
                                        type="button" 
                                        class="color-remove" 
                                        @click="removeColor(index)"
                                        :disabled="moodForm.colors.length <= 2">
                                        ×
                                    </button>
                                </div>
                                <button 
                                    type="button" 
                                    class="add-color-btn" 
                                    @click="addColor">
                                    +
                                </button>
                            </div>
                        </div>
                    </div>
                    
                    <div class="mood-editor-actions">
                        <button class="btn secondary" @click="closeMoodEditor">Cancel</button>
                        <button class="btn primary" @click="saveMood">
                            {{ currentEditingMood ? 'Update' : 'Create' }} Mood
                        </button>
                    </div>
                </div>
            </div>

            <!-- Import/Export Modal -->
            <div v-if="showImportExport" class="modal-overlay" @click="closeImportExport">
                <div class="import-export-modal" @click.stop>
                    <div class="modal-header">
                        <h3>{{ importExportMode === 'import' ? '📥 Import' : '📤 Export' }} Moods</h3>
                        <button class="modal-close" @click="closeImportExport">×</button>
                    </div>
                    
                    <div class="import-export-content">
                        <div v-if="importExportMode === 'import'">
                            <h4>Import Moods</h4>
                            <p class="settings-description">
                                Select a JSON file containing mood configurations to import
                            </p>
                            <div class="file-drop-zone">
                                <input 
                                    type="file" 
                                    accept=".json" 
                                    @change="handleFileImport"
                                    style="display: none;"
                                    ref="fileInput">
                                <button 
                                    class="btn primary" 
                                    @click="$refs.fileInput.click()">
                                    📁 Select JSON File
                                </button>
                                <p style="margin-top: 10px; font-size: 0.9em; color: rgba(255,255,255,0.7);">
                                    Only JSON files are supported
                                </p>
                            </div>
                        </div>
                        
                        <div v-else>
                            <h4>Export Moods</h4>
                            <p class="settings-description">
                                Download all mood configurations as a JSON file for backup or sharing
                            </p>
                            <button class="btn primary" @click="exportMoods">
                                💾 Download All Moods
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Preview Modal -->
            <div v-if="showPreviewModal" class="modal-overlay" @click="hidePreviewDialog">
                <div class="preview-modal" @click.stop>
                    <div class="modal-header">
                        <h3>🎨 Preview "{{ previewMoodName }}"</h3>
                        <button class="modal-close" @click="hidePreviewDialog">×</button>
                    </div>
                    
                    <div class="preview-content">
                        <div class="form-group">
                            <label>Select Room to Preview</label>
                            <select v-model="selectedPreviewRoom" class="room-select">
                                <option value="">All Rooms</option>
                                <option 
                                    v-for="room in availableRooms" 
                                    :key="room.id" 
                                    :value="room.id">
                                    {{ room.name }}
                                </option>
                            </select>
                        </div>
                        
                        <div class="preview-actions">
                            <button 
                                class="btn primary" 
                                @click="startPreview"
                                :disabled="isPreviewRunning">
                                {{ isPreviewRunning ? '⏳ Previewing...' : '▶️ Start Preview' }}
                            </button>
                            <button 
                                class="btn secondary" 
                                @click="hidePreviewDialog">
                                Cancel
                            </button>
                        </div>
                        
                        <!-- Preview Status -->
                        <div v-if="isPreviewRunning" class="preview-status">
                            <div class="status-indicator">
                                <div class="status-spinner"></div>
                                <span>Applying mood to {{ selectedPreviewRoom ? rooms.find(r => r.id === selectedPreviewRoom)?.name : 'All Rooms' }}...</span>
                            </div>
                            <div class="progress-bar">
                                <div class="progress-fill" :style="{ width: previewProgress + '%' }"></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `
};
