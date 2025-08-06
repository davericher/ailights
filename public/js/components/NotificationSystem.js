// Notification System Component
const NotificationSystem = {
    setup() {
        const { ref, reactive } = Vue;

        const notifications = ref([]);
        let notificationId = 0;

        const showNotification = (message, type = 'success', duration = 4000) => {
            const notification = {
                id: ++notificationId,
                message,
                type,
                visible: true
            };

            // Add new notifications at the beginning for bottom-right positioning
            notifications.value.unshift(notification);

            // Auto-hide after duration
            setTimeout(() => {
                removeNotification(notification.id);
            }, duration);

            return notification.id;
        };

        const removeNotification = (id) => {
            const index = notifications.value.findIndex(n => n.id === id);
            if (index > -1) {
                notifications.value.splice(index, 1);
            }
        };

        // Expose showNotification globally
        if (typeof window !== 'undefined') {
            window.showNotification = showNotification;
        }

        return {
            notifications,
            removeNotification
        };
    },
    template: `
        <div class="notification-container">
            <transition-group name="notification" tag="div">
                <div 
                    v-for="notification in notifications"
                    :key="notification.id"
                    class="notification"
                    :class="notification.type"
                    @click="removeNotification(notification.id)">
                    {{ notification.message }}
                    <button class="notification-close" @click.stop="removeNotification(notification.id)">×</button>
                </div>
            </transition-group>
        </div>
    `
};
