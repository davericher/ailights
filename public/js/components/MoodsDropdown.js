// Reusable MoodsDropdown Component
const MoodsDropdown = {
    props: {
        moods: {
            type: Object,
            default: () => ({})
        },
        modelValue: {
            type: String,
            default: ''
        },
        placeholder: {
            type: String,
            default: 'Select mood...'
        },
        includeOff: {
            type: Boolean,
            default: true
        },
        disabled: {
            type: Boolean,
            default: false
        },
        className: {
            type: String,
            default: ''
        }
    },
    emits: ['update:modelValue', 'change', 'debug'],
    setup(props, { emit }) {
        const { computed } = Vue;

        const moodOptions = computed(() => {
            if (!props.moods || typeof props.moods !== 'object') {
                emit('debug', `MoodsDropdown: Invalid moods prop - type: ${typeof props.moods}, value: ${props.moods}`);
                return [];
            }

            let moodEntries = Object.entries(props.moods);
            
            // Filter out 'off' if not included
            if (!props.includeOff) {
                moodEntries = moodEntries.filter(([key]) => key !== 'off');
            }

            const options = moodEntries.map(([key, mood]) => ({
                value: key,
                label: mood && mood.name ? mood.name : `[${key}]`
            }));
            
            emit('debug', `MoodsDropdown: Generated ${options.length} mood options from ${moodEntries.length} entries`);
            emit('debug', `MoodsDropdown: Current modelValue: "${props.modelValue}"`);
            emit('debug', `MoodsDropdown: Available options: ${options.map(o => o.value).join(', ')}`);
            
            return options;
        });

        const handleChange = (event) => {
            const newValue = event.target.value;
            emit('update:modelValue', newValue);
            emit('change', newValue);
            emit('debug', `MoodsDropdown: Value changed to ${newValue}`);
        };

        return {
            moodOptions,
            handleChange
        };
    },
    template: `
        <select 
            :value="modelValue"
            @change="handleChange"
            :disabled="disabled"
            :class="className"
            :style="modelValue ? 'border: 2px solid green;' : 'border: 1px solid rgba(255,255,255,0.1);'">
            <option value="">{{ placeholder }}</option>
            <option 
                v-for="option in moodOptions" 
                :key="option.value" 
                :value="option.value"
                :selected="option.value === modelValue">
                {{ option.label }}
            </option>
        </select>
    `
};
