const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config();

// --- CONFIG ---
const HA_URL = process.env.HA_URL || "http://localhost:8123";
const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const HA_TOKEN = process.env.HA_TOKEN;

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

// Load configurations
let ROOMS_CONFIG;
let MOODS_CONFIG;

try {
    const configPath = path.join(__dirname, 'rooms.json');
    ROOMS_CONFIG = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    
    const moodsPath = path.join(__dirname, 'moods.json');
    MOODS_CONFIG = JSON.parse(fs.readFileSync(moodsPath, 'utf8'));
} catch (error) {
    console.error('Error loading configuration files:', error.message);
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
    HEADERS,
    ROOMS_CONFIG,
    MOODS_CONFIG
};
