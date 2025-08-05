const fs = require('fs');
const path = require('path');

class ConfigurationManager {
    constructor() {
        this.dataDir = path.join(__dirname, '../../data');
        this.defaultsDir = path.join(__dirname, 'defaults');
        this.roomsFile = path.join(this.dataDir, 'rooms.json');
        this.moodsFile = path.join(this.dataDir, 'moods.json');
        this.settingsFile = path.join(this.dataDir, 'settings.json');
        
        // Ensure data directory exists
        this.ensureDataDirectory();
        
        // Initialize configurations
        this.initializeConfigurations();
    }

    ensureDataDirectory() {
        if (!fs.existsSync(this.dataDir)) {
            fs.mkdirSync(this.dataDir, { recursive: true });
            console.log('📁 Created data directory:', this.dataDir);
        }
    }

    initializeConfigurations() {
        // Initialize rooms.json if it doesn't exist
        if (!fs.existsSync(this.roomsFile)) {
            this.copyFromTemplate('rooms.template.json', 'rooms.json');
        }

        // Initialize moods.json if it doesn't exist
        if (!fs.existsSync(this.moodsFile)) {
            this.copyFromTemplate('moods.template.json', 'moods.json');
        }

        // Initialize settings.json if it doesn't exist
        if (!fs.existsSync(this.settingsFile)) {
            this.createDefaultSettings();
        }
        
        // Migrate global_sensors from rooms.json to settings.json if needed
        this.migrateGlobalSensors();
    }
    
    migrateGlobalSensors() {
        try {
            const roomsData = this.getRoomsConfig();
            const settingsData = this.getSettings();
            
            // Always migrate from rooms.json to settings.json if rooms.json has global_sensors
            // This ensures we use the actual configured values instead of defaults
            if (roomsData.global_sensors) {
                console.log('🔄 Migrating global_sensors from rooms.json to settings.json');
                console.log('� From rooms.json:', roomsData.global_sensors);
                console.log('📥 To settings.json (current):', settingsData.global_sensors);
                
                settingsData.global_sensors = roomsData.global_sensors;
                this.saveSettings(settingsData);
                
                // Remove global_sensors from rooms.json to eliminate duplication
                delete roomsData.global_sensors;
                this.saveRoomsConfig(roomsData);
                
                console.log('✅ Migration completed: global_sensors moved to settings.json');
                console.log('💾 New settings.json global_sensors:', settingsData.global_sensors);
            }
        } catch (error) {
            console.warn('⚠️ Error during global_sensors migration:', error.message);
        }
    }

    copyFromTemplate(templateName, targetName) {
        const templatePath = path.join(this.defaultsDir, templateName);
        const targetPath = path.join(this.dataDir, targetName);
        
        if (fs.existsSync(templatePath)) {
            fs.copyFileSync(templatePath, targetPath);
            console.log(`📋 Initialized ${targetName} from template`);
        } else {
            console.warn(`⚠️ Template ${templateName} not found`);
        }
    }

    createDefaultSettings() {
        const defaultSettings = {
            version: "1.0.0",
            created: new Date().toISOString(),
            global_sensors: {
                weather: "weather.home",
                holidays: "calendar.holidays"
            },
            weather_to_mood: {
                sunny: "bright",
                clear: "energetic", 
                partlycloudy: "mellow",
                cloudy: "cozy",
                overcast: "dim",
                rainy: "vibe",
                drizzle: "calm",
                fog: "mysterious",
                snow: "cozy",
                windy: "energetic",
                stormy: "dramatic"
            },
            time_to_mood: {
                morning: "energetic",
                afternoon: "bright",
                evening: "warm",
                night: "dim",
                late_night: "midnight"
            },
            room_mood_preferences: {},
            ui_preferences: {
                theme: "default",
                defaultView: "rooms",
                showAdvancedControls: false
            },
            ai_preferences: {
                model: "llama2",
                temperature: 0.7,
                enabled: true
            }
        };

        this.saveSettings(defaultSettings);
        console.log('⚙️ Created default settings.json');
    }

    // Rooms configuration
    getRoomsConfig() {
        try {
            const data = fs.readFileSync(this.roomsFile, 'utf8');
            return JSON.parse(data);
        } catch (error) {
            console.error('❌ Error reading rooms config:', error.message);
            // Fallback to template
            return this.getTemplate('rooms.template.json');
        }
    }

    saveRoomsConfig(config) {
        try {
            // Add metadata
            config._metadata = {
                lastModified: new Date().toISOString(),
                version: "1.0.0"
            };
            
            fs.writeFileSync(this.roomsFile, JSON.stringify(config, null, 2));
            console.log('💾 Saved rooms configuration');
            return true;
        } catch (error) {
            console.error('❌ Error saving rooms config:', error.message);
            return false;
        }
    }

    // Moods configuration
    getMoodsConfig() {
        try {
            const data = fs.readFileSync(this.moodsFile, 'utf8');
            return JSON.parse(data);
        } catch (error) {
            console.error('❌ Error reading moods config:', error.message);
            // Fallback to template
            return this.getTemplate('moods.template.json');
        }
    }

    saveMoodsConfig(config) {
        try {
            // Add metadata
            config._metadata = {
                lastModified: new Date().toISOString(),
                version: "1.0.0"
            };
            
            fs.writeFileSync(this.moodsFile, JSON.stringify(config, null, 2));
            console.log('💾 Saved moods configuration');
            return true;
        } catch (error) {
            console.error('❌ Error saving moods config:', error.message);
            return false;
        }
    }

    // Settings management
    getSettings() {
        try {
            const data = fs.readFileSync(this.settingsFile, 'utf8');
            return JSON.parse(data);
        } catch (error) {
            console.error('❌ Error reading settings:', error.message);
            this.createDefaultSettings();
            return this.getSettings();
        }
    }

    saveSettings(settings) {
        try {
            settings._metadata = {
                lastModified: new Date().toISOString(),
                version: "1.0.0"
            };
            
            fs.writeFileSync(this.settingsFile, JSON.stringify(settings, null, 2));
            console.log('💾 Saved settings');
            return true;
        } catch (error) {
            console.error('❌ Error saving settings:', error.message);
            return false;
        }
    }

    updateSettings(updates) {
        const currentSettings = this.getSettings();
        const newSettings = { ...currentSettings, ...updates };
        return this.saveSettings(newSettings);
    }

    // Template management
    getTemplate(templateName) {
        try {
            const templatePath = path.join(this.defaultsDir, templateName);
            const data = fs.readFileSync(templatePath, 'utf8');
            return JSON.parse(data);
        } catch (error) {
            console.error(`❌ Error reading template ${templateName}:`, error.message);
            return {};
        }
    }

    // Room management
    addRoom(roomKey, roomData) {
        const config = this.getRoomsConfig();
        config.rooms[roomKey] = roomData;
        return this.saveRoomsConfig(config);
    }

    removeRoom(roomKey) {
        const config = this.getRoomsConfig();
        if (config.rooms[roomKey]) {
            delete config.rooms[roomKey];
            return this.saveRoomsConfig(config);
        }
        return false;
    }

    updateRoom(roomKey, roomData) {
        const config = this.getRoomsConfig();
        if (config.rooms[roomKey]) {
            config.rooms[roomKey] = { ...config.rooms[roomKey], ...roomData };
            return this.saveRoomsConfig(config);
        }
        return false;
    }

    // Entity management
    addLightToRoom(roomKey, lightEntity) {
        const config = this.getRoomsConfig();
        if (config.rooms[roomKey]) {
            if (!config.rooms[roomKey].lights.includes(lightEntity)) {
                config.rooms[roomKey].lights.push(lightEntity);
                return this.saveRoomsConfig(config);
            }
        }
        return false;
    }

    removeLightFromRoom(roomKey, lightEntity) {
        const config = this.getRoomsConfig();
        if (config.rooms[roomKey]) {
            const index = config.rooms[roomKey].lights.indexOf(lightEntity);
            if (index > -1) {
                config.rooms[roomKey].lights.splice(index, 1);
                return this.saveRoomsConfig(config);
            }
        }
        return false;
    }

    // Backup and restore
    createBackup() {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupDir = path.join(this.dataDir, 'backups');
        
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }

        try {
            const backupFile = path.join(backupDir, `backup-${timestamp}.json`);
            const backup = {
                timestamp,
                rooms: this.getRoomsConfig(),
                moods: this.getMoodsConfig(),
                settings: this.getSettings()
            };

            fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2));
            console.log('💾 Created backup:', backupFile);
            return backupFile;
        } catch (error) {
            console.error('❌ Error creating backup:', error.message);
            return null;
        }
    }

    restoreFromBackup(backupFile) {
        try {
            const data = fs.readFileSync(backupFile, 'utf8');
            const backup = JSON.parse(data);

            this.saveRoomsConfig(backup.rooms);
            this.saveMoodsConfig(backup.moods);
            this.saveSettings(backup.settings);

            console.log('🔄 Restored from backup:', backupFile);
            return true;
        } catch (error) {
            console.error('❌ Error restoring backup:', error.message);
            return false;
        }
    }

    // Health check
    validateConfiguration() {
        const issues = [];

        // Check if data files exist and are readable
        if (!fs.existsSync(this.roomsFile)) {
            issues.push('Missing rooms.json');
        }
        if (!fs.existsSync(this.moodsFile)) {
            issues.push('Missing moods.json');
        }
        if (!fs.existsSync(this.settingsFile)) {
            issues.push('Missing settings.json');
        }

        // Try to parse JSON files
        try {
            this.getRoomsConfig();
        } catch (error) {
            issues.push('Invalid rooms.json format');
        }

        try {
            this.getMoodsConfig();
        } catch (error) {
            issues.push('Invalid moods.json format');
        }

        try {
            this.getSettings();
        } catch (error) {
            issues.push('Invalid settings.json format');
        }

        return {
            valid: issues.length === 0,
            issues
        };
    }

    // Data migration
    // migrateFromOldConfig() {
    //     const oldRoomsPath = path.join(__dirname, 'rooms.json');
    //     const oldMoodsPath = path.join(__dirname, 'moods.json');
    //
    //     let migrated = false;
    //
    //     if (fs.existsSync(oldRoomsPath) && !fs.existsSync(this.roomsFile)) {
    //         fs.copyFileSync(oldRoomsPath, this.roomsFile);
    //         console.log('🔄 Migrated rooms.json to data directory');
    //         migrated = true;
    //     }
    //
    //     if (fs.existsSync(oldMoodsPath) && !fs.existsSync(this.moodsFile)) {
    //         fs.copyFileSync(oldMoodsPath, this.moodsFile);
    //         console.log('🔄 Migrated moods.json to data directory');
    //         migrated = true;
    //     }
    //
    //     return migrated;
    // }
}

module.exports = ConfigurationManager;
