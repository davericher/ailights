// Debug Panel Component
const DebugPanel = {
    props: {
        messages: {
            type: Array,
            default: () => []
        }
    },
    emits: ['clear'],
    setup(props, { emit }) {
        const { nextTick, ref, watch } = Vue;
        
        const debugContainer = ref(null);

        // Auto-scroll to bottom when new messages are added
        watch(() => props.messages.length, async () => {
            await nextTick();
            if (debugContainer.value) {
                debugContainer.value.scrollTop = debugContainer.value.scrollHeight;
            }
        });

        const clearMessages = () => {
            emit('clear');
        };

        return {
            debugContainer,
            clearMessages
        };
    },
    template: `
        <div class="debug-panel">
            <div class="debug-header">
                <h4>🐛 Debug Console</h4>
                <button class="btn small secondary" @click="clearMessages">Clear</button>
            </div>
            <div ref="debugContainer" class="debug-messages">
                <div 
                    v-for="(message, index) in messages" 
                    :key="index" 
                    class="debug-message"
                    :class="{ 
                        error: message.includes('ERROR'),
                        success: message.includes('Successfully') || message.includes('completed')
                    }">
                    {{ message }}
                </div>
                <div v-if="messages.length === 0" class="debug-empty">
                    No debug messages yet. Interact with the application to see debug output.
                </div>
            </div>
        </div>
    `
};
