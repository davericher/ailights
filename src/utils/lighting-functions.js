const axios = require('axios');
const { HA_URL, HEADERS, ROOMS_CONFIG, MOODS_CONFIG, SETTINGS_CONFIG, OLLAMA_URL } = require('../config/config');

// --- UTILITY FUNCTIONS ---
async function getState(entityId) {
    try {
        // Try to import WebSocket service (may not be available in all contexts)
        let haWebSocket = null;
        try {
            haWebSocket = require('./websocket-service');
        } catch (error) {
            // WebSocket service not available, fall back to direct API
        }
        
        // Try to get from WebSocket cache first
        if (haWebSocket && haWebSocket.getEntityState) {
            const cachedState = haWebSocket.getEntityState(entityId);
            if (cachedState) {
                return cachedState;
            }
        }
        
        // Fallback to direct API call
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

async function setLightMood(lightEntity, mood, lightIndex, totalLights) {
    try {
        if (mood === 'off') {
            const response = await axios.post(
                `${HA_URL}/api/services/light/turn_off`,
                { entity_id: lightEntity },
                { headers: HEADERS }
            );
            return { entity: lightEntity, success: true, action: 'off' };
        }
        
        const moodConfig = MOODS_CONFIG.moods[mood];
        if (!moodConfig) {
            throw new Error(`Unknown mood: ${mood}`);
        }
        
        const colorIndex = lightIndex % moodConfig.colors.length;
        const hexColor = moodConfig.colors[colorIndex];
        const rgb = hexToRgb(hexColor);
        
        const minBrightness = moodConfig.brightness_range[0];
        const maxBrightness = moodConfig.brightness_range[1];
        const brightness = Math.floor(Math.random() * (maxBrightness - minBrightness + 1)) + minBrightness;
        
        const lightData = {
            entity_id: lightEntity,
            brightness_pct: brightness,
            transition: moodConfig.transition_time || 3
        };
        
        if (rgb && hexColor !== '#FFFFFF' && hexColor !== '#F8F8FF' && hexColor !== '#FFFAFA') {
            lightData.rgb_color = [rgb.r, rgb.g, rgb.b];
        } else {
            const minTemp = moodConfig.color_temp_range[0];
            const maxTemp = moodConfig.color_temp_range[1];
            const colorTemp = Math.floor(Math.random() * (maxTemp - minTemp + 1)) + minTemp;
            lightData.color_temp = Math.round(1000000 / colorTemp);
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
        return { entity: lightEntity, success: false, error: error.message };
    }
}

async function controlLightsMood(lightEntities, mood) {
    const results = [];
    
    for (let i = 0; i < lightEntities.length; i++) {
        const result = await setLightMood(lightEntities[i], mood, i, lightEntities.length);
        results.push(result);
        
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
    
    // Check if it's weekend
    if (day === 0 || day === 6) {
        return false;
    }
    
    // Check if it's a holiday
    try {
        const holidayState = await getState(ROOMS_CONFIG.global_sensors.holidays);
        const isHoliday = holidayState.state === 'on';
        
        if (isHoliday) {
            return false;
        }
    } catch (error) {
        // Continue with normal logic if holiday calendar is unavailable
    }
    
    return day >= 1 && day <= 5 && hour >= 9 && hour <= 17;
}

async function determineMood(roomKey, weatherState, timeOfDay) {
    const roomPrefs = SETTINGS_CONFIG?.room_mood_preferences?.[roomKey] || {};
    const isWork = await isWorkHours();
    
    if (isWork && roomPrefs.work_hours) {
        if (roomPrefs.override_weather && roomPrefs.override_weather[weatherState]) {
            return roomPrefs.override_weather[weatherState];
        }
        return roomPrefs.work_hours;
    }
    
    if (roomPrefs[timeOfDay]) {
        return roomPrefs[timeOfDay];
    }
    
    if (roomPrefs.override_weather && roomPrefs.override_weather[weatherState]) {
        return roomPrefs.override_weather[weatherState];
    }
    
    if (roomPrefs.default) {
        return roomPrefs.default;
    }
    
    if (SETTINGS_CONFIG?.weather_to_mood?.[weatherState]) {
        return SETTINGS_CONFIG.weather_to_mood[weatherState];
    }
    
    if (SETTINGS_CONFIG?.time_to_mood?.[timeOfDay]) {
        return SETTINGS_CONFIG.time_to_mood[timeOfDay];
    }
    
    return 'cozy';
}

// Random color functions
function generateRandomColor() {
    const hue = Math.floor(Math.random() * 360);
    const saturation = Math.floor(Math.random() * 40) + 60;
    const lightness = Math.floor(Math.random() * 30) + 40;
    return hslToHex(hue, saturation, lightness);
}

function hslToHex(h, s, l) {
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
    const rgb = hexToRgb(baseColor);
    if (!rgb) return [baseColor];
    
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const baseHue = hsl.h;
    const baseSat = hsl.s;
    const baseLightness = hsl.l;
    
    const palette = [baseColor];
    
    const variations = [
        { hueShift: 30, satShift: 0, lightShift: 0 },
        { hueShift: -30, satShift: 0, lightShift: 0 },
        { hueShift: 180, satShift: 0, lightShift: 0 },
        { hueShift: 0, satShift: -20, lightShift: 15 },
        { hueShift: 0, satShift: 10, lightShift: -15 },
        { hueShift: 60, satShift: -10, lightShift: 10 },
        { hueShift: -60, satShift: -10, lightShift: -10 }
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

async function setRandomColorPalette(roomKey) {
    const roomConfig = ROOMS_CONFIG.rooms[roomKey];
    if (!roomConfig || !roomConfig.lights || roomConfig.lights.length === 0) {
        throw new Error('Room not found or has no lights');
    }
    
    const baseColor = generateRandomColor();
    const palette = generateColorPalette(baseColor, roomConfig.lights.length);
    
    const results = [];
    
    for (let i = 0; i < roomConfig.lights.length; i++) {
        const lightEntity = roomConfig.lights[i];
        const color = palette[i % palette.length];
        const rgb = hexToRgb(color);
        
        const brightness = Math.floor(Math.random() * 41) + 40;
        
        try {
            const lightData = {
                entity_id: lightEntity,
                brightness_pct: brightness,
                rgb_color: [rgb.r, rgb.g, rgb.b],
                transition: 3
            };
            
            await axios.post(
                `${HA_URL}/api/services/light/turn_on`,
                lightData,
                { headers: HEADERS }
            );
            
            results.push({ entity: lightEntity, success: true, color: color });
            
            if (i < roomConfig.lights.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 200));
            }
            
        } catch (error) {
            results.push({ entity: lightEntity, success: false, error: error.message });
        }
    }
    
    return {
        baseColor: baseColor,
        palette: palette,
        results: results
    };
}

async function turnOnLight(entityId, options = {}) {
    try {
        const data = { entity_id: entityId };
        
        // Add optional parameters
        if (options.brightness !== undefined) {
            data.brightness = options.brightness;
        }
        if (options.rgb_color) {
            data.rgb_color = options.rgb_color;
        }
        if (options.color_temp !== undefined) {
            data.color_temp = options.color_temp;
        }
        if (options.effect) {
            data.effect = options.effect;
        }
        
        const response = await axios.post(
            `${HA_URL}/api/services/light/turn_on`,
            data,
            { headers: HEADERS }
        );
        
        return { 
            success: true, 
            entity: entityId,
            state: 'on',
            options: options
        };
    } catch (error) {
        throw new Error(`Failed to turn on light ${entityId}: ${error.message}`);
    }
}

async function turnOffLight(entityId) {
    try {
        const response = await axios.post(
            `${HA_URL}/api/services/light/turn_off`,
            { entity_id: entityId },
            { headers: HEADERS }
        );
        
        return { 
            success: true, 
            entity: entityId,
            state: 'off'
        };
    } catch (error) {
        throw new Error(`Failed to turn off light ${entityId}: ${error.message}`);
    }
}

async function turnOnAllLights() {
    try {
        // Get all light entities from rooms config
        const allLights = [];
        Object.values(ROOMS_CONFIG.rooms).forEach(room => {
            if (room.lights) {
                allLights.push(...room.lights);
            }
        });
        
        if (allLights.length === 0) {
            return { success: true, message: 'No lights configured' };
        }
        
        const response = await axios.post(
            `${HA_URL}/api/services/light/turn_on`,
            { entity_id: allLights },
            { headers: HEADERS }
        );
        
        return { 
            success: true, 
            message: `Turned on ${allLights.length} lights`,
            entities: allLights
        };
    } catch (error) {
        throw new Error(`Failed to turn on all lights: ${error.message}`);
    }
}

async function turnOffAllLights() {
    try {
        // Get all light entities from rooms config
        const allLights = [];
        Object.values(ROOMS_CONFIG.rooms).forEach(room => {
            if (room.lights) {
                allLights.push(...room.lights);
            }
        });
        
        if (allLights.length === 0) {
            return { success: true, message: 'No lights configured' };
        }
        
        const response = await axios.post(
            `${HA_URL}/api/services/light/turn_off`,
            { entity_id: allLights },
            { headers: HEADERS }
        );
        
        return { 
            success: true, 
            message: `Turned off ${allLights.length} lights`,
            entities: allLights
        };
    } catch (error) {
        throw new Error(`Failed to turn off all lights: ${error.message}`);
    }
}

module.exports = {
    getState,
    turnOnLight,
    turnOffLight,
    turnOnAllLights,
    turnOffAllLights,
    controlLightsMood,
    setRandomColorPalette,
    determineMood,
    isWorkHours,
    getTimeOfDay,
    hexToRgb,
    generateRandomColor,
    generateColorPalette
};
