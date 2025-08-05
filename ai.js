const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Load configuration
const config = require('./src/config/config');
const { HA_URL, HEADERS, ROOMS_CONFIG, MOODS_CONFIG, SETTINGS_CONFIG, OLLAMA_URL } = config;

const GLOBAL_SENSORS = ROOMS_CONFIG.global_sensors;
const ROOMS = ROOMS_CONFIG.rooms;

// --- COMMAND LINE PARSING ---
function parseArguments() {
    const args = process.argv.slice(2);
    const options = {
        rooms: [],
        showHelp: false,
        listRooms: false,
        discoverRoom: null,
        listHaRooms: false,
        autoAddRoom: null,
        testAI: false,
        listMoods: false,
        setMood: null,
        moodRoom: null,
        randomColor: false,
        randomColorRoom: null
    };
    
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        
        if (arg === '--help' || arg === '-h') {
            options.showHelp = true;
        } else if (arg === '--list' || arg === '-l') {
            options.listRooms = true;
        } else if (arg === '--discover' || arg === '-d') {
            if (i + 1 < args.length) {
                options.discoverRoom = args[++i];
            }
        } else if (arg === '--add-room' || arg === '-a') {
            if (i + 1 < args.length) {
                options.autoAddRoom = args[++i];
            }
        } else if (arg === '--test-ai') {
            options.testAI = true;
        } else if (arg === '--list-moods') {
            options.listMoods = true;
        } else if (arg === '--mood' || arg === '-m') {
            if (i + 1 < args.length) {
                options.setMood = args[++i];
            }
        } else if (arg === '--mood-room') {
            if (i + 1 < args.length) {
                options.moodRoom = args[++i];
            }
        } else if (arg === '--random-color' || arg === '-rc') {
            options.randomColor = true;
        } else if (arg === '--random-room') {
            if (i + 1 < args.length) {
                options.randomColorRoom = args[++i];
            }
        } else if (arg === '--ha-rooms') {
            options.listHaRooms = true;
        } else if (arg === '--room' || arg === '-r') {
            if (i + 1 < args.length) {
                options.rooms.push(args[++i]);
            }
        } else if (!arg.startsWith('-')) {
            // Treat non-flag arguments as room names
            options.rooms.push(arg);
        }
    }
    
    return options;
}

function showHelp() {
    console.log(`
AI Lights Controller - Room-based System with Mood Lighting

Usage: node ai.js [options] [room_names...]

Options:
  -h, --help                Show this help message
  -l, --list                List all configured rooms
  -r, --room <room_name>    Process specific room(s)
  -d, --discover <ha_room>  Discover entities from Home Assistant room
  -a, --add-room <ha_room>  Auto-add Home Assistant room to configuration
      --ha-rooms            List all Home Assistant rooms/areas
      --test-ai             Test AI connectivity with simple prompt
      --list-moods          Show all available moods and mappings
  -m, --mood <mood_name>    Set specific mood for room (use with --mood-room)
      --mood-room <room>    Specify room for mood setting
  -rc, --random-color       Generate random color palette for room
      --random-room <room>  Specify room for random color palette

Examples:
  node ai.js                          # Process all rooms with AI decisions
  node ai.js office                   # Process only the office
  node ai.js office living_room       # Process office and living room
  node ai.js -r bedroom -r kitchen    # Process bedroom and kitchen
  node ai.js --list                   # Show all configured rooms
  node ai.js --ha-rooms               # Show all Home Assistant rooms
  node ai.js --discover "Daves Office"    # Preview entities from HA room
  node ai.js --add-room "Kitchen"     # Auto-add HA room to configuration
  node ai.js --test-ai                # Test AI connection
  node ai.js --list-moods             # Show all available moods
  node ai.js --mood vibe --mood-room daves_office  # Set vibe mood in office
  node ai.js -m bright --mood-room office          # Set bright mood in office
  node ai.js --random-color --random-room living_room  # Random color palette
  node ai.js -rc --random-room daves_office        # Random colors in office

Mood System:
  The system automatically maps weather and time to moods:
  - Sunny/Clear → Energize/Bright
  - Cloudy → Mellow/Cozy  
  - Rainy → Vibe/Calm
  - Work hours → Focus mood
  - Evening → Cozy mood
  
Room Configuration:
  Edit rooms.json to add/modify rooms, lights, and sensors.
  Edit moods.json to customize moods, colors, and mappings.
  Use --discover to preview or --add-room to automatically import from Home Assistant.
`);
}

function listRooms() {
    console.log('\n=== Configured Rooms ===');
    for (const [roomKey, roomConfig] of Object.entries(ROOMS)) {
        const lightCount = roomConfig.lights ? roomConfig.lights.length : 0;
        const sensorCount = roomConfig.sensors ? Object.keys(roomConfig.sensors).length : 0;
        const status = lightCount > 0 ? '✓' : '○';
        
        console.log(`${status} ${roomKey} (${roomConfig.name})`);
        console.log(`    Lights: ${lightCount} configured`);
        console.log(`    Sensors: ${sensorCount} configured`);
        if (roomConfig.rules?.description) {
            console.log(`    Description: ${roomConfig.rules.description}`);
        }
        console.log('');
    }
    console.log('Legend: ✓ = Has lights configured, ○ = No lights configured\n');
}

// --- HOME ASSISTANT DISCOVERY ---
async function getAllHAEntities() {
    try {
        const response = await axios.get(`${HA_URL}/api/states`, { headers: HEADERS });
        return response.data;
    } catch (error) {
        throw new Error(`Failed to get Home Assistant entities: ${error.message}`);
    }
}

async function getHAConfig() {
    try {
        const response = await axios.get(`${HA_URL}/api/config`, { headers: HEADERS });
        return response.data;
    } catch (error) {
        throw new Error(`Failed to get Home Assistant config: ${error.message}`);
    }
}

async function listHARooms() {
    try {
        console.log('\n=== Home Assistant Rooms/Areas ===');
        
        // Get all entities to find areas
        const entities = await getAllHAEntities();
        const areas = new Set();
        
        // Extract areas from entity attributes
        entities.forEach(entity => {
            if (entity.attributes && entity.attributes.area_id) {
                areas.add(entity.attributes.area_id);
            }
            if (entity.attributes && entity.attributes.friendly_name) {
                // Try to extract room from friendly name patterns like "Living Room Light"
                const friendlyName = entity.attributes.friendly_name;
                const roomMatches = friendlyName.match(/^([A-Za-z\s]+?)\s+(Light|Switch|Sensor|Temperature)/i);
                if (roomMatches) {
                    areas.add(roomMatches[1].trim());
                }
            }
        });
        
        // Also try to get areas from registry (if available)
        try {
            const areaResponse = await axios.get(`${HA_URL}/api/config/area_registry`, { headers: HEADERS });
            areaResponse.data.forEach(area => {
                areas.add(area.name);
            });
        } catch (e) {
            // Area registry might not be accessible, continue with entity-based discovery
        }
        
        const sortedAreas = Array.from(areas).sort();
        
        if (sortedAreas.length === 0) {
            console.log('No rooms/areas found. Make sure entities have area assignments or room names in friendly_name.');
            return;
        }
        
        sortedAreas.forEach((area, index) => {
            console.log(`${index + 1}. "${area}"`);
        });
        
        console.log(`\nFound ${sortedAreas.length} rooms/areas.`);
        console.log('Use --discover "Room Name" to import entities from a specific room.\n');
        
    } catch (error) {
        console.error(`Error listing Home Assistant rooms: ${error.message}`);
    }
}

async function discoverRoomEntities(roomName) {
    try {
        console.log(`\n=== Discovering entities for "${roomName}" ===`);
        
        const entities = await getAllHAEntities();
        const roomEntities = {
            lights: [],
            sensors: {},
            switches: [],
            other: []
        };
        
        // Find entities that belong to this room
        entities.forEach(entity => {
            const entityId = entity.entity_id;
            const friendlyName = entity.attributes?.friendly_name || '';
            const areaId = entity.attributes?.area_id || '';
            
            // Check if entity belongs to this room
            const belongsToRoom = 
                areaId.toLowerCase() === roomName.toLowerCase() ||
                friendlyName.toLowerCase().includes(roomName.toLowerCase()) ||
                entityId.toLowerCase().includes(roomName.toLowerCase().replace(/\s+/g, '_'));
            
            if (!belongsToRoom) return;
            
            // Categorize entity
            if (entityId.startsWith('light.')) {
                roomEntities.lights.push(entityId);
            } else if (entityId.startsWith('switch.')) {
                roomEntities.switches.push(entityId);
            } else if (entityId.startsWith('sensor.')) {
                // Categorize sensors by type
                const deviceClass = entity.attributes?.device_class || '';
                const unitOfMeasurement = entity.attributes?.unit_of_measurement || '';
                
                if (deviceClass === 'temperature' || unitOfMeasurement === '°C' || unitOfMeasurement === '°F') {
                    roomEntities.sensors.temperature = entityId;
                } else if (deviceClass === 'humidity' || unitOfMeasurement === '%') {
                    roomEntities.sensors.humidity = entityId;
                } else if (deviceClass === 'illuminance' || friendlyName.toLowerCase().includes('light') || friendlyName.toLowerCase().includes('brightness')) {
                    roomEntities.sensors.brightness = entityId;
                } else {
                    // Store other sensors with their friendly name as key
                    const sensorKey = friendlyName.toLowerCase().replace(/[^a-z0-9]/g, '_') || 'unknown_sensor';
                    roomEntities.sensors[sensorKey] = entityId;
                }
            } else if (entityId.startsWith('binary_sensor.')) {
                const deviceClass = entity.attributes?.device_class || '';
                if (deviceClass === 'motion' || deviceClass === 'occupancy') {
                    roomEntities.sensors.motion = entityId;
                } else {
                    roomEntities.other.push(entityId);
                }
            } else {
                roomEntities.other.push(entityId);
            }
        });
        
        // Display results
        console.log(`\nFound entities for "${roomName}":`);
        console.log(`Lights: ${roomEntities.lights.length}`);
        roomEntities.lights.forEach(light => console.log(`  - ${light}`));
        
        console.log(`\nSensors: ${Object.keys(roomEntities.sensors).length}`);
        Object.entries(roomEntities.sensors).forEach(([type, entityId]) => 
            console.log(`  - ${type}: ${entityId}`)
        );
        
        if (roomEntities.switches.length > 0) {
            console.log(`\nSwitches: ${roomEntities.switches.length}`);
            roomEntities.switches.forEach(sw => console.log(`  - ${sw}`));
        }
        
        if (roomEntities.other.length > 0) {
            console.log(`\nOther entities: ${roomEntities.other.length}`);
            roomEntities.other.forEach(ent => console.log(`  - ${ent}`));
        }
        
        // Generate room configuration
        const roomKey = roomName.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const roomConfig = {
            name: roomName,
            lights: roomEntities.lights,
            sensors: roomEntities.sensors,
            rules: {
                description: `Auto-discovered room: ${roomName}`,
                priority: "general"
            }
        };
        
        // Show suggested configuration
        console.log(`\n=== Suggested rooms.json configuration ===`);
        console.log(`"${roomKey}": ${JSON.stringify(roomConfig, null, 2)}`);
        
        // Offer to add to configuration
        console.log(`\nTo add this room to your configuration:`);
        console.log(`1. Copy the JSON above`);
        console.log(`2. Add it to the "rooms" section in rooms.json`);
        console.log(`3. Adjust lights/sensors as needed`);
        console.log(`4. Run: node ai.js ${roomKey}`);
        
        return roomConfig;
        
    } catch (error) {
        console.error(`Error discovering room entities: ${error.message}`);
    }
}

async function autoAddRoom(roomName) {
    try {
        console.log(`\n=== Auto-adding "${roomName}" to configuration ===`);
        
        // Discover the room
        const roomConfig = await discoverRoomEntities(roomName);
        if (!roomConfig) {
            console.log('Failed to discover room entities.');
            return false;
        }
        
        // Read current configuration
        const configPath = path.join(__dirname, 'data','rooms.json');
        const currentConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        
        // Generate room key
        const roomKey = roomName.toLowerCase().replace(/[^a-z0-9]/g, '_');
        
        // Check if room already exists
        if (currentConfig.rooms[roomKey]) {
            console.log(`\nRoom "${roomKey}" already exists in configuration.`);
            console.log('Use --discover to see the suggested configuration.');
            return false;
        }
        
        // Add the new room
        currentConfig.rooms[roomKey] = roomConfig;
        
        // Write back to file
        fs.writeFileSync(configPath, JSON.stringify(currentConfig, null, 2));
        
        console.log(`\n✅ Successfully added "${roomName}" as "${roomKey}" to rooms.json`);
        console.log(`📋 Lights configured: ${roomConfig.lights.length}`);
        console.log(`🔍 Sensors configured: ${Object.keys(roomConfig.sensors).length}`);
        console.log(`\nYou can now run: node ai.js ${roomKey}`);
        
        return true;
        
    } catch (error) {
        console.error(`Error auto-adding room: ${error.message}`);
        return false;
    }
}

// --- UTILITY FUNCTIONS ---
async function getState(entityId) {
    try {
        const response = await axios.get(`${HA_URL}/api/states/${entityId}`, { headers: HEADERS });
        return response.data;
    } catch (error) {
        throw new Error(`Failed to get state for ${entityId}: ${error.message}`);
    }
}

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

function rgbToXy(r, g, b) {
    // Convert RGB to XY color space for Philips Hue compatibility
    // Normalize RGB values to 0-1
    r = r / 255;
    g = g / 255;
    b = b / 255;
    
    // Apply gamma correction
    r = r > 0.04045 ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
    g = g > 0.04045 ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
    b = b > 0.04045 ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;
    
    // Convert to XYZ color space using sRGB matrix
    const X = r * 0.649926 + g * 0.103455 + b * 0.197109;
    const Y = r * 0.234327 + g * 0.743075 + b * 0.022598;
    const Z = r * 0.0000000 + g * 0.053077 + b * 1.035763;
    
    // Convert to xy
    const totalXYZ = X + Y + Z;
    if (totalXYZ === 0) {
        return [0.3127, 0.3290]; // Default white point
    }
    
    const x = X / totalXYZ;
    const y = Y / totalXYZ;
    
    return [Number(x.toFixed(4)), Number(y.toFixed(4))];
}

function rgbToHs(r, g, b) {
    // Convert RGB to Hue-Saturation for Home Assistant
    r = r / 255;
    g = g / 255;
    b = b / 255;
    
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const diff = max - min;
    
    let h = 0;
    let s = 0;
    
    if (diff !== 0) {
        s = max === 0 ? 0 : diff / max;
        
        switch (max) {
            case r: h = (g - b) / diff + (g < b ? 6 : 0); break;
            case g: h = (b - r) / diff + 2; break;
            case b: h = (r - g) / diff + 4; break;
        }
        h /= 6;
    }
    
    return [Math.round(h * 360), Math.round(s * 100)];
}

function generateRandomColor() {
    // Generate a random base hue (0-360)
    const hue = Math.floor(Math.random() * 360);
    
    // Use medium to high saturation for vibrant colors
    const saturation = Math.floor(Math.random() * 40) + 60; // 60-100%
    
    // Use medium lightness for good visibility
    const lightness = Math.floor(Math.random() * 30) + 40; // 40-70%
    
    return hslToHex(hue, saturation, lightness);
}

function hslToHex(h, s, l) {
    // Convert HSL to RGB, then to hex
    s /= 100;
    l /= 100;
    
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    
    let r = 0, g = 0, b = 0;
    
    if (0 <= h && h < 60) {
        r = c; g = x; b = 0;
    } else if (60 <= h && h < 120) {
        r = x; g = c; b = 0;
    } else if (120 <= h && h < 180) {
        r = 0; g = c; b = x;
    } else if (180 <= h && h < 240) {
        r = 0; g = x; b = c;
    } else if (240 <= h && h < 300) {
        r = x; g = 0; b = c;
    } else if (300 <= h && h < 360) {
        r = c; g = 0; b = x;
    }
    
    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);
    
    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
}

function generateColorPalette(baseColor, count = 6) {
    // Extract RGB from base color
    const rgb = hexToRgb(baseColor);
    if (!rgb) return [baseColor];
    
    // Convert to HSL for easier manipulation
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const baseHue = hsl.h;
    const baseSat = hsl.s;
    const baseLightness = hsl.l;
    
    const palette = [baseColor]; // Start with base color
    
    // Generate complementary and analogous colors
    const variations = [
        { hueShift: 30, satShift: 0, lightShift: 0 },      // Analogous 1
        { hueShift: -30, satShift: 0, lightShift: 0 },     // Analogous 2
        { hueShift: 180, satShift: 0, lightShift: 0 },     // Complementary
        { hueShift: 0, satShift: -20, lightShift: 15 },    // Lighter, less saturated
        { hueShift: 0, satShift: 10, lightShift: -15 },    // Darker, more saturated
        { hueShift: 60, satShift: -10, lightShift: 10 },   // Triadic light
        { hueShift: -60, satShift: -10, lightShift: -10 }  // Triadic dark
    ];
    
    for (let i = 0; i < count - 1 && i < variations.length; i++) {
        const variation = variations[i];
        
        let newHue = (baseHue + variation.hueShift) % 360;
        if (newHue < 0) newHue += 360;
        
        let newSat = Math.max(20, Math.min(100, baseSat + variation.satShift));
        let newLight = Math.max(20, Math.min(80, baseLightness + variation.lightShift));
        
        const newColor = hslToHex(newHue, newSat, newLight);
        palette.push(newColor);
    }
    
    return palette;
}

function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    
    return { h: h * 360, s: s * 100, l: l * 100 };
}

async function setLightMood(lightEntity, mood, lightIndex, totalLights) {
    try {
        if (mood === 'off') {
            // Simple off command
            const response = await axios.post(
                `${HA_URL}/api/services/light/turn_off`,
                { entity_id: lightEntity },
                { headers: HEADERS }
            );
            console.log(`${lightEntity}: turned off`);
            return { entity: lightEntity, success: true, action: 'off' };
        }
        
        const moodConfig = MOODS_CONFIG.moods[mood];
        if (!moodConfig) {
            throw new Error(`Unknown mood: ${mood}`);
        }
        
        // Select color for this light (distribute colors across lights)
        const colorIndex = lightIndex % moodConfig.colors.length;
        const hexColor = moodConfig.colors[colorIndex];
        const rgb = hexToRgb(hexColor);
        
        // Random brightness within range
        const minBrightness = moodConfig.brightness_range[0];
        const maxBrightness = moodConfig.brightness_range[1];
        const brightness = Math.floor(Math.random() * (maxBrightness - minBrightness + 1)) + minBrightness;
        
        // Build light command
        const lightData = {
            entity_id: lightEntity,
            brightness_pct: brightness,
            transition: moodConfig.transition_time || 3
        };
        
        // For colored moods, set color in RGB format
        if (rgb && hexColor !== '#FFFFFF' && hexColor !== '#F8F8FF' && hexColor !== '#FFFAFA') {
            // Use RGB color - most widely supported and tested working
            lightData.rgb_color = [rgb.r, rgb.g, rgb.b];
            
            console.log(`${lightEntity}: ${mood} mood - ${hexColor} RGB[${rgb.r},${rgb.g},${rgb.b}] at ${brightness}%`);
        } else {
            // For white/neutral colors, use color temperature
            const minTemp = moodConfig.color_temp_range[0];
            const maxTemp = moodConfig.color_temp_range[1];
            const colorTemp = Math.floor(Math.random() * (maxTemp - minTemp + 1)) + minTemp;
            lightData.color_temp = Math.round(1000000 / colorTemp); // Convert K to mireds
            
            console.log(`${lightEntity}: ${mood} mood - ${hexColor} (${colorTemp}K) at ${brightness}%`);
        }
        
        const response = await axios.post(
            `${HA_URL}/api/services/light/turn_on`,
            lightData,
            { headers: HEADERS }
        );
        
        return { 
            entity: lightEntity, 
            success: true, 
            mood: mood,
            color: hexColor,
            brightness: brightness,
            status: response.status
        };
        
    } catch (error) {
        console.error(`Failed to set mood for ${lightEntity}: ${error.message}`);
        if (error.response && error.response.data) {
            console.error(`HTTP ${error.response.status}: ${JSON.stringify(error.response.data)}`);
        }
        return { entity: lightEntity, success: false, error: error.message };
    }
}

async function controlLightsMood(lightEntities, mood) {
    console.log(`Setting mood "${mood}" for ${lightEntities.length} lights...`);
    const results = [];
    
    for (let i = 0; i < lightEntities.length; i++) {
        const result = await setLightMood(lightEntities[i], mood, i, lightEntities.length);
        results.push(result);
        
        // Small delay between lights for smooth transitions
        if (i < lightEntities.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 200));
        }
    }
    
    return results;
}

function getTimeOfDay() {
    const hour = new Date().getHours();
    
    if (hour >= 6 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 22) return 'evening';
    if (hour >= 22 || hour < 2) return 'night';
    return 'late_night';
}

async function isWorkHours() {
    const now = new Date();
    const hour = now.getHours();
    const day = now.getDay();
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    
    // Check if it's weekend (Saturday = 6, Sunday = 0)
    if (day === 0 || day === 6) {
        console.log(`   📅 ${dayNames[day]} (Weekend) - Not work hours`);
        return false;
    }
    
    // Check if it's a holiday
    try {
        const holidayState = await getState(GLOBAL_SENSORS.holidays);
        const isHoliday = holidayState.state === 'on';
        
        if (isHoliday) {
            const holidayName = holidayState.attributes?.message || 'Holiday';
            console.log(`   🎉 ${holidayName} (Canadian Holiday) - Not work hours`);
            return false;
        }
        
        console.log(`   📅 ${dayNames[day]} (Not a holiday)`);
    } catch (error) {
        console.warn(`   ⚠️  Could not check holiday calendar: ${error.message}`);
        console.log(`   📅 ${dayNames[day]} (Holiday check failed, assuming workday)`);
        // Continue with normal logic if holiday calendar is unavailable
    }
    
    // Monday-Friday, 9 AM - 5 PM (and not a holiday)
    const isWorkTime = day >= 1 && day <= 5 && hour >= 9 && hour <= 17;
    
    if (!isWorkTime && day >= 1 && day <= 5) {
        console.log(`   🕐 ${hour}:00 on ${dayNames[day]} - Outside work hours (9 AM - 5 PM)`);
    }
    
    return isWorkTime;
}

async function determineMood(roomKey, weatherState, timeOfDay) {
    const roomPrefs = SETTINGS_CONFIG?.room_mood_preferences?.[roomKey] || {};
    const isWork = await isWorkHours();
    
    console.log(`\n🧠 Mood Decision Variables:`);
    console.log(`   Room: ${roomKey}`);
    console.log(`   Weather: ${weatherState}`);
    console.log(`   Time of Day: ${timeOfDay}`);
    console.log(`   Work Hours: ${isWork ? 'Yes' : 'No'}`);
    console.log(`   Room Preferences: ${Object.keys(roomPrefs).length > 0 ? 'Yes' : 'None'}`);
    
    // Check for work hours override
    if (isWork && roomPrefs.work_hours) {
        // Check for weather override during work hours
        if (roomPrefs.override_weather && roomPrefs.override_weather[weatherState]) {
            console.log(`   ✅ Decision: Work hours + weather override (${weatherState} → ${roomPrefs.override_weather[weatherState]})`);
            return roomPrefs.override_weather[weatherState];
        }
        console.log(`   ✅ Decision: Work hours preference (${roomPrefs.work_hours})`);
        return roomPrefs.work_hours;
    }
    
    // Check for time-specific preference
    if (roomPrefs[timeOfDay]) {
        console.log(`   ✅ Decision: Room time preference (${timeOfDay} → ${roomPrefs[timeOfDay]})`);
        return roomPrefs[timeOfDay];
    }
    
    // Check for weather override
    if (roomPrefs.override_weather && roomPrefs.override_weather[weatherState]) {
        console.log(`   ✅ Decision: Room weather override (${weatherState} → ${roomPrefs.override_weather[weatherState]})`);
        return roomPrefs.override_weather[weatherState];
    }
    
    // Check for room default
    if (roomPrefs.default) {
        console.log(`   ✅ Decision: Room default (${roomPrefs.default})`);
        return roomPrefs.default;
    }
    
    // Fall back to global weather mapping
    if (MOODS_CONFIG.weather_to_mood[weatherState]) {
        console.log(`   ✅ Decision: Global weather mapping (${weatherState} → ${MOODS_CONFIG.weather_to_mood[weatherState]})`);
        return MOODS_CONFIG.weather_to_mood[weatherState];
    }
    
    // Fall back to time-based mood
    if (MOODS_CONFIG.time_to_mood[timeOfDay]) {
        console.log(`   ✅ Decision: Global time mapping (${timeOfDay} → ${MOODS_CONFIG.time_to_mood[timeOfDay]})`);
        return MOODS_CONFIG.time_to_mood[timeOfDay];
    }
    
    // Ultimate fallback
    console.log(`   ✅ Decision: Ultimate fallback (cozy)`);
    return 'cozy';
}

async function controlLights(lightEntities, state) { 
    const action = state === "on" ? "turn_on" : "turn_off";
    const results = [];
    
    for (const lightEntity of lightEntities) {
        try {
            const response = await axios.post(
                `${HA_URL}/api/services/light/${action}`,
                { entity_id: lightEntity },
                { headers: HEADERS }
            );
            results.push({ entity: lightEntity, success: true, status: response.status });
            console.log(`${lightEntity} set to: ${state} (HTTP ${response.status})`);
        } catch (error) {
            results.push({ entity: lightEntity, success: false, error: error.message });
            console.error(`Failed to control ${lightEntity}: ${error.message}`);
        }
    }
    return results;
}

async function gatherRoomContext(roomConfig) {
    const context = {
        room: roomConfig.name,
        lights: [],
        sensors: {}
    };
    
    // Get light states
    for (const lightEntity of roomConfig.lights) {
        try {
            const lightState = await getState(lightEntity);
            context.lights.push({
                entity: lightEntity,
                state: lightState.state,
                brightness: lightState.attributes?.brightness || null
            });
        } catch (error) {
            console.warn(`Warning: Could not get state for light ${lightEntity}: ${error.message}`);
        }
    }
    
    // Get sensor states
    for (const [sensorType, sensorEntity] of Object.entries(roomConfig.sensors)) {
        try {
            const sensorState = await getState(sensorEntity);
            context.sensors[sensorType] = {
                entity: sensorEntity,
                state: sensorState.state,
                unit: sensorState.attributes?.unit_of_measurement || '',
                attributes: sensorState.attributes
            };
        } catch (error) {
            console.warn(`Warning: Could not get state for ${sensorType} sensor ${sensorEntity}: ${error.message}`);
        }
    }
    
    return context;
}

async function processRoom(roomKey, roomConfig) {
    console.log(`\n--- Processing ${roomConfig.name} ---`);
    
    // Skip rooms with no lights configured
    if (!roomConfig.lights || roomConfig.lights.length === 0) {
        console.log(`Skipping ${roomConfig.name} - no lights configured`);
        return;
    }
    
    try {
        // Gather room context
        const roomContext = await gatherRoomContext(roomConfig);
        
        // Get global context (time, weather)
        const timeNow = new Date().toLocaleTimeString('en-US', { 
            hour: 'numeric', 
            minute: '2-digit', 
            hour12: true 
        });
        
        const weather = await getState(GLOBAL_SENSORS.weather);
        
        // Build simpler context summary for AI
        const lightCount = roomContext.lights.length;
        const lightsOn = roomContext.lights.filter(light => light.state === 'on').length;
        const lightsOff = lightCount - lightsOn;
        
        let sensorsStatus = Object.entries(roomContext.sensors).map(([type, sensor]) =>
            `${type}: ${sensor.state} ${sensor.unit}`
        ).join(', ');
        
        // Show context being used for AI decision
        console.log(`\n📊 Context for AI Decision:`);
        console.log(`   Current Time: ${timeNow}`);
        console.log(`   Weather: ${weather.state}`);
        console.log(`   Lights: ${lightsOn}/${lightCount} currently on`);
        if (sensorsStatus) {
            console.log(`   Sensors: ${sensorsStatus}`);
        }
        
        // Create even simpler prompt
        const prompt = `Time: ${timeNow}. Weather: ${weather.state}. Should lights be on or off? Answer only: on OR off`;

        // Ask AI for decision with retries
        const rawAnswer = await askAI(prompt);
        
        // Parse the response more intelligently
        let lightDecision = 'off'; // default
        if (rawAnswer.includes('on') && !rawAnswer.includes('off')) {
            lightDecision = 'on';
        } else if (rawAnswer.includes('off')) {
            lightDecision = 'off';
        } else if (rawAnswer === 'on' || rawAnswer === 'off') {
            lightDecision = rawAnswer;
        }
        
        console.log(`\n🤖 AI Response: "${rawAnswer}" → Decision: ${lightDecision.toUpperCase()}`);

        // Control lights based on decision
        if (lightDecision === "on") {
            // Determine mood for the room
            const timeOfDay = getTimeOfDay();
            const mood = await determineMood(roomKey, weather.state, timeOfDay);
            
            console.log(`\n🎨 Final Mood: ${mood} (${MOODS_CONFIG.moods[mood]?.name})`);
            await controlLightsMood(roomConfig.lights, mood);
        } else {
            // Turn lights off
            console.log('\n💡 Turning lights off');
            await controlLightsMood(roomConfig.lights, 'off');
        }
        
    } catch (error) {
        console.error(`\n❌ Error processing ${roomConfig.name}: ${error.message}`);
        
        // Emergency fallback with mood
        const hour = new Date().getHours();
        const shouldBeOn = (hour >= 18 || hour <= 7);
        
        console.log(`\n🚨 Emergency Fallback:`);
        console.log(`   Current Hour: ${hour}`);
        console.log(`   Should be on: ${shouldBeOn ? 'Yes' : 'No'} (evening/night logic)`);
        
        if (shouldBeOn) {
            const timeOfDay = getTimeOfDay();
            const mood = await determineMood(roomKey, 'clear', timeOfDay); // Use 'clear' as default weather
            console.log(`\n🎨 Emergency Mood: ${mood} (based on time: ${timeOfDay})`);
            await controlLightsMood(roomConfig.lights, mood);
        } else {
            console.log(`\n💡 Emergency: Turning lights off (based on time)`);
            await controlLightsMood(roomConfig.lights, 'off');
        }
    }
}

async function askAI(prompt, retries = 2) {
    // Try lighter models first, fallback to mistral
    const models = ['phi3:mini', 'llama3.2:1b', 'mistral'];
    
    for (const model of models) {
        for (let attempt = 1; attempt <= retries; attempt++) {
            try {
                console.log(`AI request: ${model} (attempt ${attempt}/${retries})...`);
                
                const response = await axios.post(
                    `${OLLAMA_URL}/api/generate`,
                    {
                        model: model,
                        prompt: prompt,
                        stream: false,
                        options: {
                            num_predict: 5, // Very short response
                            temperature: 0.1,
                            top_p: 0.9
                        }
                    },
                    {
                        timeout: 10000, // Shorter timeout for lighter models
                        headers: { 'Content-Type': 'application/json' }
                    }
                );
                
                const answer = response.data.response.trim().toLowerCase().replace(/[^a-z]/g, '');
                console.log(`✅ ${model} responded: "${answer}"`);
                return answer;
                
            } catch (error) {
                console.log(`${model} attempt ${attempt} failed: ${error.message}`);
                
                if (attempt === retries) {
                    console.log(`Trying next model...`);
                    break; // Try next model
                }
                
                // Wait a bit before retrying same model
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
    }
    
    // If all models fail, throw the last error
    throw new Error('All AI models failed to respond');
}

async function testAI() {
    console.log('\n=== Testing AI Connection ===');
    
    try {
        console.log('Testing simple prompt...');
        const answer = await askAI('Respond with only: on');
        console.log(`✅ AI Response: "${answer}"`);
        
        if (answer === 'on' || answer === 'off') {
            console.log('✅ AI is responding correctly');
        } else {
            console.log('⚠️ AI response is not "on" or "off"');
        }
        
    } catch (error) {
        console.log(`❌ AI Test Failed: ${error.message}`);
        
        if (error.code === 'ECONNABORTED') {
            console.log('💡 Suggestion: Ollama might be overloaded. Try restarting Ollama service.');
        } else if (error.code === 'ECONNREFUSED') {
            console.log(`💡 Suggestion: Check if Ollama is running on ${OLLAMA_URL}`);
        }
    }
}

function listMoods() {
    console.log('\n=== Available Moods ===');
    
    Object.entries(MOODS_CONFIG.moods).forEach(([moodKey, mood]) => {
        if (moodKey === 'off') return; // Skip off
        
        console.log(`\n🎨 ${mood.name} (${moodKey})`);
        console.log(`   ${mood.description}`);
        
        if (mood.colors) {
            console.log(`   Colors: ${mood.colors.join(', ')}`);
        }
        
        if (mood.brightness_range) {
            console.log(`   Brightness: ${mood.brightness_range[0]}-${mood.brightness_range[1]}%`);
        }
        
        if (mood.transition_time) {
            console.log(`   Transition: ${mood.transition_time}s`);
        }
    });
    
    console.log('\n=== Weather to Mood Mapping ===');
    Object.entries(MOODS_CONFIG.weather_to_mood).forEach(([weather, mood]) => {
        console.log(`☁️  ${weather} → ${mood} (${MOODS_CONFIG.moods[mood]?.name})`);
    });
    
    console.log('\n=== Time to Mood Mapping ===');
    Object.entries(MOODS_CONFIG.time_to_mood).forEach(([time, mood]) => {
        console.log(`🕐 ${time} → ${mood} (${MOODS_CONFIG.moods[mood]?.name})`);
    });
}

async function setRandomColorPalette(roomName) {
    console.log(`\n=== Setting Random Color Palette ===`);
    
    // Find the room
    const roomEntry = Object.entries(ROOMS).find(([key, config]) => 
        key === roomName || config.name.toLowerCase() === roomName.toLowerCase()
    );
    
    if (!roomEntry) {
        console.error(`Room '${roomName}' not found`);
        return;
    }
    
    const [roomKey, roomConfig] = roomEntry;
    
    if (!roomConfig.lights || roomConfig.lights.length === 0) {
        console.error(`Room '${roomConfig.name}' has no lights configured`);
        return;
    }
    
    try {
        // Generate a random base color
        const baseColor = generateRandomColor();
        console.log(`🎨 Generated base color: ${baseColor}`);
        
        // Generate a palette from the base color
        const palette = generateColorPalette(baseColor, roomConfig.lights.length);
        console.log(`🌈 Color palette: ${palette.join(', ')}`);
        
        console.log(`\nApplying random color palette to ${roomConfig.name}...`);
        
        const results = [];
        
        for (let i = 0; i < roomConfig.lights.length; i++) {
            const lightEntity = roomConfig.lights[i];
            const color = palette[i % palette.length];
            const rgb = hexToRgb(color);
            
            // Random brightness between 40-80% for good visibility
            const brightness = Math.floor(Math.random() * 41) + 40; // 40-80%
            
            try {
                const lightData = {
                    entity_id: lightEntity,
                    brightness_pct: brightness,
                    rgb_color: [rgb.r, rgb.g, rgb.b],
                    transition: 3
                };
                
                const response = await axios.post(
                    `${HA_URL}/api/services/light/turn_on`,
                    lightData,
                    { headers: HEADERS }
                );
                
                results.push({ entity: lightEntity, success: true });
                console.log(`${lightEntity}: ${color} RGB[${rgb.r},${rgb.g},${rgb.b}] at ${brightness}%`);
                
                // Small delay between lights for smooth effect
                if (i < roomConfig.lights.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 200));
                }
                
            } catch (error) {
                console.error(`Failed to set color for ${lightEntity}: ${error.message}`);
                results.push({ entity: lightEntity, success: false, error: error.message });
            }
        }
        
        const successful = results.filter(r => r.success).length;
        console.log(`\n✅ Successfully applied random colors to ${successful}/${results.length} lights`);
        
    } catch (error) {
        console.error(`Error setting random colors: ${error.message}`);
    }
}

async function setManualMood(roomName, moodName) {
    console.log(`\n=== Setting Manual Mood: ${moodName} ===`);
    
    // Find the room
    const roomEntry = Object.entries(ROOMS).find(([key, config]) => 
        key === roomName || config.name.toLowerCase() === roomName.toLowerCase()
    );
    
    if (!roomEntry) {
        console.error(`Room '${roomName}' not found`);
        return;
    }
    
    const [roomKey, roomConfig] = roomEntry;
    
    // Validate mood
    if (!MOODS_CONFIG.moods[moodName]) {
        console.error(`Mood '${moodName}' not found`);
        console.log('Available moods:', Object.keys(MOODS_CONFIG.moods).join(', '));
        return;
    }
    
    if (!roomConfig.lights || roomConfig.lights.length === 0) {
        console.error(`Room '${roomConfig.name}' has no lights configured`);
        return;
    }
    
    try {
        console.log(`Setting ${roomConfig.name} to ${moodName} mood...`);
        const results = await controlLightsMood(roomConfig.lights, moodName);
        
        const successful = results.filter(r => r.success).length;
        console.log(`✅ Successfully set mood for ${successful}/${results.length} lights`);
        
    } catch (error) {
        console.error(`Error setting mood: ${error.message}`);
    }
}

// --- MAIN FUNCTION ---
async function main() {
    const options = parseArguments();
    
    // Handle help and discovery options
    if (options.showHelp) {
        showHelp();
        return;
    }
    
    if (options.listRooms) {
        listRooms();
        return;
    }
    
    if (options.listHaRooms) {
        await listHARooms();
        return;
    }
    
    if (options.discoverRoom) {
        await discoverRoomEntities(options.discoverRoom);
        return;
    }
    
    if (options.autoAddRoom) {
        await autoAddRoom(options.autoAddRoom);
        return;
    }
    
    if (options.testAI) {
        await testAI();
        return;
    }
    
    if (options.listMoods) {
        listMoods();
        return;
    }
    
    if (options.setMood && options.moodRoom) {
        await setManualMood(options.moodRoom, options.setMood);
        return;
    }
    
    if (options.randomColor && options.randomColorRoom) {
        await setRandomColorPalette(options.randomColorRoom);
        return;
    }
    
    if (options.setMood && !options.moodRoom) {
        console.error('Error: --mood requires --mood-room to specify which room');
        console.log('Example: node ai.js --mood vibe --mood-room daves_office');
        return;
    }
    
    if (options.randomColor && !options.randomColorRoom) {
        console.error('Error: --random-color requires --random-room to specify which room');
        console.log('Example: node ai.js --random-color --random-room living_room');
        return;
    }
    
    try {
        console.log("=== AI Lights Controller - Room-based System ===");
        
        // Determine which rooms to process
        let roomsToProcess;
        if (options.rooms.length > 0) {
            // Process specific rooms
            roomsToProcess = options.rooms.map(roomName => {
                // Allow both room key and room name
                const roomEntry = Object.entries(ROOMS).find(([key, config]) => 
                    key === roomName || config.name.toLowerCase() === roomName.toLowerCase()
                );
                
                if (!roomEntry) {
                    console.warn(`Warning: Room '${roomName}' not found in configuration`);
                    return null;
                }
                
                return roomEntry;
            }).filter(Boolean);
        } else {
            // Process all rooms
            roomsToProcess = Object.entries(ROOMS);
        }
        
        if (roomsToProcess.length === 0) {
            console.log("No valid rooms to process.");
            return;
        }
        
        // Process each room
        for (const [roomKey, roomConfig] of roomsToProcess) {
            await processRoom(roomKey, roomConfig);
        }
        
        console.log("\n=== Processing Complete ===");
        
    } catch (error) {
        console.error(`Fatal error: ${error.message}`);
        if (error.code === 'ECONNABORTED') {
            console.error('Request timed out - Ollama might be busy or unresponsive');
        } else if (error.code === 'ECONNREFUSED') {
            console.error('Connection refused - check if Ollama is running');
        } else if (error.response) {
            console.error(`HTTP Error: ${error.response.status} - ${error.response.statusText}`);
            console.error('Response data:', error.response.data);
        }
        process.exit(1);
    }
}

// Run the main function
main();
