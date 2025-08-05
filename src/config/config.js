const fs = require('fs');
const path = require('path');
const ConfigurationManager = require('./ConfigurationManager');

// Load environment variables
require('dotenv').config();

// --- CONFIG ---
const HA_URL = process.env.HA_URL || "http://localhost:8123";
const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const HA_TOKEN = process.env.HA_TOKEN;
const PORT = process.env.PORT || 3000;

// Validate required environment variables
if (!HA_TOKEN) {
    console.error('❌ Error: HA_TOKEN environment variable is required');
    console.error('Please create a .env file with your Home Assistant long-lived access token');
    process.exit(1);
}

if (!HA_URL) {
    console.error('❌ Error: HA_URL environment variable is required');
    console.error('Please set HA_URL in your .env file to your Home Assistant URL');
    process.exit(1);
}

// Initialize configuration manager
const configManager = new ConfigurationManager();

// Migrate from old config if needed
// configManager.migrateFromOldConfig();

// Load configurations from data directory
let ROOMS_CONFIG;
let MOODS_CONFIG;
let SETTINGS_CONFIG;

try {
    ROOMS_CONFIG = configManager.getRoomsConfig();
    MOODS_CONFIG = configManager.getMoodsConfig();
    SETTINGS_CONFIG = configManager.getSettings();
    
    console.log('✅ Configuration loaded successfully');
    console.log(`📁 Data directory: ${path.join(__dirname, '../../data')}`);
} catch (error) {
    console.error('❌ Error loading configuration files:', error.message);
    process.exit(1);
}

const HEADERS = {
    "Authorization": `Bearer ${HA_TOKEN}`,
    "Content-Type": "application/json"
};

module.exports = {
    HA_URL,
    OLLAMA_URL,
    HA_TOKEN,
    PORT,
    HEADERS,
    ROOMS_CONFIG,
    MOODS_CONFIG,
    SETTINGS_CONFIG,
    configManager  // Export the manager for direct access
};
