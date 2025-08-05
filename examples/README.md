# Example Configurations

This directory contains example configurations for different Home Assistant setups.

## Current Configuration System

AI Lights Controller now uses a web-based configuration system. Settings are stored in `data/settings.json` and managed through the web interface at http://localhost:3000.

## Configuration Structure

The application uses the following configuration format in `data/settings.json`:

```json
{
  "global_sensors": {
    "weather": "weather.entity_name",
    "temperature": "sensor.temperature",
    "humidity": "sensor.humidity",
    "motion": "binary_sensor.motion",
    "occupancy": "binary_sensor.occupancy"
  },
  "weather_to_mood": {
    "sunny": "bright",
    "cloudy": "natural",
    "rainy": "cozy"
  },
  "time_to_mood": {
    "morning": "energetic",
    "afternoon": "natural",
    "evening": "warm",
    "night": "dim"
  },
  "moods": {
    "bright": {
      "name": "Bright",
      "description": "Full brightness for productivity",
      "brightness": 255,
      "color_temp": 4000
    }
  },
  "rooms": {
    "room_key": {
      "name": "Room Name",
      "lights": ["light.entity_1", "light.entity_2"],
      "sensors": {
        "temperature": "sensor.room_temperature",
        "motion": "binary_sensor.room_motion"
      }
    }
  }
}
```

## Getting Started

1. **Start the Application**: Use Docker or npm start
2. **Open Settings**: Click the gear icon in the web interface
3. **Configure Entities**: Use the Settings modal to configure your Home Assistant entities
4. **Test Configuration**: Verify WebSocket connection shows your entities

## Configuration Tips

- **Entity Discovery**: The web interface will show available entities from your Home Assistant
- **Validation**: Settings are validated when saved through the web interface
- **Backup**: Settings are automatically saved to `data/settings.json`
- **Testing**: Use the browser console to monitor WebSocket connections and API responses

## Legacy Files

Example files in this directory are for reference only. The application now uses the web-based configuration system.
