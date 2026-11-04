# API Documentation

## OsmAnd Protocol Ingestion
Endpoint: POST /api/osmand/ (also supports GET)
Parameters:
- id or deviceid: Device identifier token.
- lat: Latitude (-90 to 90).
- lon: Longitude (-180 to 180).
- timestamp: Unix timestamp.
- speed: Speed in knots.
- batt: Battery percentage.
