#!/usr/bin/env node

/**
 * WebSocket Test Script
 * Tests the Home Assistant WebSocket integration independently
 */

const haWebSocket = require('../src/services/websocket-service');

console.log('🧪 Testing Home Assistant WebSocket Integration...\n');

// Test connection
haWebSocket.on('authenticated', () => {
    console.log('✅ WebSocket authenticated successfully');
    
    // Load initial states
    haWebSocket.getAllStates();
    
    // Test health status after a short delay
    setTimeout(() => {
        const health = haWebSocket.getHealthStatus();
        console.log('\n📊 Health Status:', health);
        
        // Show monitored entities
        const monitored = haWebSocket.getMonitoredEntities();
        console.log(`\n📡 Monitoring ${monitored.length} entities:`);
        monitored.forEach(entity => console.log(`  - ${entity}`));
        
        // Show some sample states
        const lightStates = haWebSocket.getLightStates();
        const sensorStates = haWebSocket.getSensorStates();
        
        console.log(`\n💡 Found ${lightStates.size} light states`);
        console.log(`🔍 Found ${sensorStates.size} sensor states`);
        
        if (lightStates.size > 0) {
            console.log('\n💡 Sample light states:');
            let count = 0;
            for (const [entityId, state] of lightStates) {
                if (count >= 3) break;
                console.log(`  ${entityId}: ${state.state} (brightness: ${state.attributes?.brightness || 'N/A'})`);
                count++;
            }
        }
        
        if (sensorStates.size > 0) {
            console.log('\n🔍 Sample sensor states:');
            let count = 0;
            for (const [entityId, state] of sensorStates) {
                if (count >= 3) break;
                const unit = state.attributes?.unit_of_measurement || '';
                console.log(`  ${entityId}: ${state.state} ${unit}`);
                count++;
            }
        }
        
        // Test completed
        console.log('\n✅ WebSocket test completed successfully!');
        console.log('Press Ctrl+C to exit and continue testing...');
    }, 3000);
});

haWebSocket.on('state_changed', (data) => {
    console.log(`🔄 State change: ${data.entity_id} = ${data.new_state.state}`);
});

haWebSocket.on('auth_failed', () => {
    console.error('❌ Authentication failed - check your HA_TOKEN');
    process.exit(1);
});

haWebSocket.on('max_reconnects_reached', () => {
    console.error('❌ Max reconnection attempts reached - check your HA_URL and network');
    process.exit(1);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down WebSocket test...');
    haWebSocket.disconnect();
    process.exit(0);
});

// Start the test
console.log('🔌 Connecting to Home Assistant WebSocket...');
haWebSocket.connect();
