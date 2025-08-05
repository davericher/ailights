# AI Lights Development Container Startup Script
# This script automatically detects your system timezone and starts the container accordingly

Write-Host "🏠 Starting AI Lights Development Container..." -ForegroundColor Cyan

# Detect Windows timezone and map to IANA timezone
$windowsTimeZone = tzutil /g
Write-Host "🕐 Detected Windows timezone: $windowsTimeZone" -ForegroundColor Yellow

# Map Windows timezone names to IANA timezone identifiers
$timeZoneMap = @{
    "Eastern Standard Time" = "America/Toronto"
    "Central Standard Time" = "America/Chicago" 
    "Mountain Standard Time" = "America/Denver"
    "Pacific Standard Time" = "America/Los_Angeles"
    "Atlantic Standard Time" = "America/Halifax"
    "Newfoundland Standard Time" = "America/St_Johns"
    "Alaska Standard Time" = "America/Anchorage"
    "Hawaiian Standard Time" = "Pacific/Honolulu"
    "Arizona Standard Time" = "America/Phoenix"
}

$ianaTimeZone = $timeZoneMap[$windowsTimeZone]
if (-not $ianaTimeZone) {
    Write-Host "⚠️  Unknown timezone '$windowsTimeZone', using UTC" -ForegroundColor Yellow
    $ianaTimeZone = "UTC"
} else {
    Write-Host "✅ Mapped to IANA timezone: $ianaTimeZone" -ForegroundColor Green
}

# Stop and remove existing container if it exists
Write-Host "🔄 Stopping existing container..." -ForegroundColor Yellow
docker stop ai-lights-dev 2>$null
docker rm ai-lights-dev 2>$null

# Start the container with proper timezone
Write-Host "🚀 Starting container with timezone $ianaTimeZone..." -ForegroundColor Green
$containerId = docker run -d -p 3000:3000 -v "${PWD}:/app" -e TZ=$ianaTimeZone --name ai-lights-dev ailights-ai-lights-dev

if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Container started successfully!" -ForegroundColor Green
    Write-Host "🌐 Application available at: http://localhost:3000" -ForegroundColor Cyan
    Write-Host "🕐 Using timezone: $ianaTimeZone" -ForegroundColor Cyan
    Write-Host "📝 Container ID: $containerId" -ForegroundColor Gray
} else {
    Write-Host "❌ Failed to start container" -ForegroundColor Red
    exit 1
}
