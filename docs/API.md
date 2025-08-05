# API Documentation

## Overview

AI Lights Controller provides both REST API endpoints and WebSocket real-time communication for controlling Home Assistant lights with AI intelligence.

## Base URL

### Local Development
```
http://localhost:3000/api
```

### Docker Container
```
http://localhost:3000/api
```

**Note:** When running in Docker, the application is accessible on the same port (3000) as the host system. The internal container port is mapped to the host port through Docker port forwarding.

## Authentication

Currently, authentication is handled through Home Assistant tokens configured in environment variables. The API itself doesn't require additional authentication when running locally.

## REST API Endpoints

### System Status

#### GET `/api/status`

Get current system status including weather, time, and work hours.

**Response:**
```json
{
  "weather": "sunny",
  "time_of_day": "afternoon", 
  "work_hours": true,
  "holiday": null
}
```

#### GET `/api/websocket/health`

Get WebSocket connection health status.

**Response:**
```json
{
  "connected": true,
  "availableEntities": 29,
  "totalEntities": 1890,
  "connectionAttempts": 1,
  "lastConnected": "2025-08-04T15:30:00.000Z"
}
```

### Lighting Control

#### GET `/api/rooms`

Get all rooms with their current light status.

**Response:**
```json
{
  "daves_office": {
    "name": "Daves Office",
    "light_count": 9,
    "lights_on": 3,
    "lights_status": [
      {
        "entity": "light.daves_desk_light",
        "state": "on",
        "color": [255, 200, 100]
      }
    ]
  }
}
```

#### GET `/api/moods`

Get all available lighting moods.

**Response:**
```json
{
  "bright": {
    "name": "Bright",
    "description": "Full brightness for productivity",
    "brightness": 255,
    "color_temp": 4000
  }
}
```

#### POST `/api/rooms/{roomKey}/mood`

Set a mood for a specific room.

**Request Body:**
```json
{
  "mood": "cozy"
}
```

**Response:**
```json
{
  "success": true,
  "room": "Daves Office",
  "mood": "cozy",
  "lightsAffected": 9
}
```

#### POST `/api/rooms/{roomKey}/ai-process`

Let AI choose the best mood for a room.

**Response:**
```json
{
  "success": true,
  "room": "Daves Office", 
  "mood": "focus",
  "reason": "It's work hours and the weather is bright"
}
```

#### POST `/api/rooms/{roomKey}/random-colors`

Apply random colors to all lights in a room.

**Response:**
```json
{
  "success": true,
  "room": "Living Room",
  "colorsApplied": 11
}
```

#### POST `/api/lights/on`

Turn on all lights in all rooms.

**Response:**
```json
{
  "success": true,
  "totalLights": 24,
  "lightsAffected": 24
}
```

#### POST `/api/lights/off`

Turn off all lights in all rooms.

**Response:**
```json
{
  "success": true,
  "totalLights": 24,
  "lightsAffected": 24
}
```

### Configuration Management

#### GET `/api/settings`

Get current application settings.

**Response:**
```json
{
  "global_sensors": {
    "weather": "weather.greater_sudbury",
    "holidays": "calendar.holidays_in_canada"
  },
  "weather_to_mood": {
    "sunny": "bright",
    "rainy": "cozy"
  },
  "time_to_mood": {
    "morning": "energetic",
    "evening": "warm"
  }
}
```

#### POST `/api/rooms`

Create a new room.

**Request Body:**
```json
{
  "roomKey": "new_room",
  "roomData": {
    "name": "New Room",
    "lights": [],
    "sensors": {}
  }
}
```

#### DELETE `/api/rooms/{roomKey}`

Delete a room.

**Response:**
```json
{
  "success": true,
  "room": "New Room"
}
```

## WebSocket Events

### Client to Server

#### `join_room`
Join a room for real-time updates.

```javascript
socket.emit('join_room', 'daves_office');
```

### Server to Client

#### `connect`
Connection established.

#### `disconnect` 
Connection lost.

#### `entity_state_changed`
Real-time entity state updates.

```javascript
{
  "entity_id": "light.daves_desk_light",
  "new_state": {
    "state": "on",
    "attributes": {
      "brightness": 255,
      "rgb_color": [255, 200, 100]
    }
  },
  "old_state": {
    "state": "off"
  }
}
```

#### `entities_updated`
Monitored entities list updated.

```javascript
{
  "added": ["light.new_light"],
  "removed": ["light.old_light"]
}
```

#### `websocket_status`
WebSocket connection status updates.

```javascript
{
  "connected": true,
  "availableEntities": 29,
  "totalEntities": 1890
}
```

## Error Handling

### Error Response Format

```json
{
  "success": false,
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": {}
}
```

### Common Error Codes

- `ROOM_NOT_FOUND` - Specified room doesn't exist
- `MOOD_NOT_FOUND` - Specified mood doesn't exist  
- `HA_CONNECTION_ERROR` - Home Assistant connection failed
- `AI_SERVICE_ERROR` - Ollama AI service unavailable
- `VALIDATION_ERROR` - Invalid request parameters

## Rate Limiting

Currently no rate limiting is implemented. Recommended for production:
- API endpoints: 100 requests/minute per IP
- WebSocket connections: 10 connections per IP

## Examples

### JavaScript/Node.js

```javascript
// Get room status
const response = await fetch('http://localhost:3000/api/rooms');
const rooms = await response.json();

// Set mood
await fetch('http://localhost:3000/api/rooms/daves_office/mood', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ mood: 'cozy' })
});

// WebSocket connection
const socket = io('http://localhost:3000');
socket.on('entity_state_changed', (data) => {
  console.log('Light state changed:', data);
});
```

### Python

```python
import requests

# Get room status
response = requests.get('http://localhost:3000/api/rooms')
rooms = response.json()

# Set mood
requests.post('http://localhost:3000/api/rooms/daves_office/mood', 
              json={'mood': 'cozy'})
```

### cURL

```bash
# Get room status
curl http://localhost:3000/api/rooms

# Set mood
curl -X POST http://localhost:3000/api/rooms/daves_office/mood \
  -H "Content-Type: application/json" \
  -d '{"mood": "cozy"}'
```
