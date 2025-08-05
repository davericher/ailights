# Example Configurations

This directory contains example configurations for different Home Assistant setups.

## Files

- `basic-setup.json` - Minimal configuration for getting started
- `advanced-setup.json` - Complex setup with multiple rooms and sensors
- `wled-setup.json` - Configuration optimized for WLED strips
- `philips-hue-setup.json` - Configuration for Philips Hue systems

## Usage

1. Copy an example that matches your setup
2. Rename to `rooms.json` in the `src/config/` directory
3. Customize entity names to match your Home Assistant
4. Test with `npm run test:websocket`

## Customization Tips

- **Entity Names**: Use Home Assistant Developer Tools → States to find exact entity names
- **Room Names**: Use descriptive names that match your physical space
- **Sensors**: Add temperature, humidity, or occupancy sensors for smarter automation
- **Priority**: Set room priorities to influence AI decision-making
