// Autocomplete Input Component
const AutocompleteInput = {
    props: {
        modelValue: String,
        placeholder: String,
        entities: {
            type: Array,
            default: () => []
        },
        disabled: {
            type: Boolean,
            default: false
        },
        loading: {
            type: Boolean,
            default: false
        }
    },
    emits: ['update:modelValue', 'select'],
    setup(props, { emit }) {
        const { ref, computed, watch, onMounted, onUnmounted } = Vue;

        const inputRef = ref(null);
        const showSuggestions = ref(false);
        const selectedIndex = ref(-1);
        const inputId = ref(`autocomplete-${Math.random().toString(36).substr(2, 9)}`);

        const filteredEntities = computed(() => {
            if (!props.modelValue || props.modelValue.length < 1) {
                return [];
            }
            const entities = props.entities || [];
            if (entities.length === 0) {
                return [];
            }
            const query = props.modelValue.toLowerCase();
            const filtered = entities.filter(entity => 
                (entity.entity_id && entity.entity_id.toLowerCase().includes(query)) ||
                (entity.name && entity.name.toLowerCase().includes(query)) ||
                (entity.friendly_name && entity.friendly_name.toLowerCase().includes(query))
            );
            return filtered.slice(0, 10);
        });

        watch(filteredEntities, (newEntities) => {
            const hasInput = props.modelValue && props.modelValue.length > 0;
            const isExactMatch = newEntities.some(e => e.entity_id === props.modelValue);
            showSuggestions.value = hasInput && newEntities.length > 0 && !isExactMatch;
            selectedIndex.value = -1;
        });

        const handleInput = (event) => {
            emit('update:modelValue', event.target.value);
        };

        const selectSuggestion = (entity) => {
            if (!entity) return;
            emit('update:modelValue', entity.entity_id);
            emit('select', entity);
            hideSuggestions();
        };

        const hideSuggestions = () => {
            showSuggestions.value = false;
            selectedIndex.value = -1;
        };

        const handleKeydown = (event) => {
            if (!showSuggestions.value || filteredEntities.value.length === 0) {
                return;
            }

            switch (event.key) {
                case 'ArrowDown':
                    event.preventDefault();
                    selectedIndex.value = Math.min(selectedIndex.value + 1, filteredEntities.value.length - 1);
                    break;
                case 'ArrowUp':
                    event.preventDefault();
                    selectedIndex.value = Math.max(selectedIndex.value - 1, -1);
                    break;
                case 'Enter':
                    event.preventDefault();
                    if (selectedIndex.value >= 0) {
                        selectSuggestion(filteredEntities.value[selectedIndex.value]);
                    }
                    break;
                case 'Escape':
                case 'Tab':
                    hideSuggestions();
                    break;
            }
        };

        const handleClickOutside = (event) => {
            if (inputRef.value && !inputRef.value.contains(event.target)) {
                hideSuggestions();
            }
        };

        const getDisplayName = (entity) => {
            if (entity.friendly_name && entity.friendly_name !== entity.entity_id) {
                return entity.friendly_name;
            }
            if (entity.name && entity.name !== entity.entity_id) {
                return entity.name;
            }
            return entity.entity_id.replace(/^(light|sensor|binary_sensor|weather|switch|calendar)\./, '').replace(/_/g, ' ');
        };

        onMounted(() => {
            document.addEventListener('click', handleClickOutside);
        });

        onUnmounted(() => {
            document.removeEventListener('click', handleClickOutside);
        });

        return {
            inputRef,
            inputId,
            filteredEntities,
            showSuggestions,
            selectedIndex,
            handleInput,
            handleKeydown,
            selectSuggestion,
            getDisplayName
        };
    },
    template: `
        <div class="autocomplete-container" ref="inputRef">
            <input 
                :id="inputId"
                type="text" 
                :value="modelValue"
                :placeholder="placeholder"
                :disabled="disabled"
                class="autocomplete-input"
                @input="handleInput"
                @keydown="handleKeydown"
                autocomplete="off" />
            
            <div 
                v-if="showSuggestions && filteredEntities.length > 0" 
                class="autocomplete-suggestions show">
                <div 
                    v-for="(entity, index) in filteredEntities" 
                    :key="entity.entity_id"
                    class="autocomplete-item"
                    :class="{ selected: index === selectedIndex }"
                    @mousedown.prevent="selectSuggestion(entity)">
                    <div class="entity-id">{{ entity.entity_id }}</div>
                    <div class="autocomplete-meta">{{ getDisplayName(entity) }}</div>
                </div>
            </div>
        </div>
    `
};
