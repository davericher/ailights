# Timezone Configuration

The AI Lights application automatically detects and uses your system's timezone when running in Docker.

## Automatic Timezone Detection (Recommended)

Use the provided PowerShell script for automatic timezone detection:

```powershell
.\start-dev.ps1
```

This script will:
- Detect your Windows timezone
- Map it to the appropriate IANA timezone
- Start the container with the correct timezone setting

## Manual Timezone Configuration

If you prefer to manually specify the timezone, you can start the container with the `TZ` environment variable:

### North American Timezones
```bash
# Eastern Time (Toronto, New York, etc.)
docker run -d -p 3000:3000 -v "${PWD}:/app" -e TZ=America/Toronto --name ai-lights-dev ailights-ai-lights-dev

# Central Time (Chicago, Dallas, etc.)
docker run -d -p 3000:3000 -v "${PWD}:/app" -e TZ=America/Chicago --name ai-lights-dev ailights-ai-lights-dev

# Mountain Time (Denver, Calgary, etc.)
docker run -d -p 3000:3000 -v "${PWD}:/app" -e TZ=America/Denver --name ai-lights-dev ailights-ai-lights-dev

# Pacific Time (Los Angeles, Vancouver, etc.)
docker run -d -p 3000:3000 -v "${PWD}:/app" -e TZ=America/Los_Angeles --name ai-lights-dev ailights-ai-lights-dev
```

### Other Timezones
```bash
# UTC
docker run -d -p 3000:3000 -v "${PWD}:/app" -e TZ=UTC --name ai-lights-dev ailights-ai-lights-dev

# London
docker run -d -p 3000:3000 -v "${PWD}:/app" -e TZ=Europe/London --name ai-lights-dev ailights-ai-lights-dev

# Sydney
docker run -d -p 3000:3000 -v "${PWD}:/app" -e TZ=Australia/Sydney --name ai-lights-dev ailights-ai-lights-dev
```

## Supported Timezone Formats

The application supports any valid IANA timezone identifier. You can find a complete list at:
https://en.wikipedia.org/wiki/List_of_tz_database_time_zones

## Troubleshooting

If the time appears incorrect:

1. **Check your system timezone**: `tzutil /g` (Windows) or `date` (Linux/Mac)
2. **Verify container timezone**: `docker exec ai-lights-dev date`
3. **Restart with explicit timezone**: Use the manual configuration method above

## Default Behavior

If no `TZ` environment variable is provided, the container will use UTC time. Always specify a timezone for accurate local time display.
