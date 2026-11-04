export async function handleOsmAnd(request: Request, env: any): Promise<Response> {
  const url = new URL(request.url);
  const params = url.searchParams;

  let bodyParams: URLSearchParams = new URLSearchParams();
  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const text = await request.text();
      bodyParams = new URLSearchParams(text);
    } else if (contentType.includes("application/json")) {
      try {
        const json = await request.json() as any;
        for (const [k, v] of Object.entries(json)) {
          bodyParams.set(k, String(v));
        }
      } catch (e) {}
    }
  }

  const getParam = (key: string) => params.get(key) || bodyParams.get(key);

  const identifier = getParam("id") || getParam("deviceid");
  if (!identifier) {
    return new Response(JSON.stringify({ error: "Missing device identifier (id or deviceid)" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  // Hash identifier to lookup device
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(identifier));
  const identifierHash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");

  const device = await env.DB.prepare(
    "SELECT * FROM devices WHERE identifier_hash = ? AND is_active = 1"
  ).bind(identifierHash).first();

  if (!device) {
    return new Response(JSON.stringify({ error: "Device not found or inactive" }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  // Extract coordinates
  let lat: number | null = null;
  let lon: number | null = null;

  const latStr = getParam("lat");
  const lonStr = getParam("lon");
  const locStr = getParam("location");

  if (latStr && lonStr) {
    lat = parseFloat(latStr);
    lon = parseFloat(lonStr);
  } else if (locStr) {
    const parts = locStr.split(",");
    if (parts.length >= 2) {
      lat = parseFloat(parts[0]);
      lon = parseFloat(parts[1]);
    }
  }

  if (lat === null || lon === null || isNaN(lat) || isNaN(lon)) {
    return new Response(JSON.stringify({ error: "Invalid coordinates" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return new Response(JSON.stringify({ error: "Coordinates out of range" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  const validStr = getParam("valid");
  if (validStr && validStr !== "1" && validStr.toLowerCase() !== "true") {
    // Invalid fix, ignore position update but return 200 to client
    return new Response("OK", { status: 200 });
  }

  const timestampStr = getParam("timestamp");
  let fixTime = Date.now();
  if (timestampStr) {
    const ts = parseInt(timestampStr, 10);
    if (!isNaN(ts)) {
      fixTime = ts > 1e12 ? ts : ts * 1000;
    }
  }

  const receivedAt = Date.now();
  const speed = getParam("speed") ? parseFloat(getParam("speed")!) : null; // Knots in standard OsmAnd
  const bearing = getParam("bearing") || getParam("heading") ? parseFloat(getParam("bearing") || getParam("heading")!) : null;
  const altitude = getParam("altitude") ? parseFloat(getParam("altitude")!) : null;
  const accuracy = getParam("accuracy") ? parseFloat(getParam("accuracy")!) : null;
  const battery = getParam("batt") ? parseFloat(getParam("batt")!) : null;
  const charging = getParam("charge") ? (getParam("charge") === "true" || getParam("charge") === "1" ? 1 : 0) : null;

  const positionId = crypto.randomUUID();

  // Save position and update device last known state in a batch
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO positions (id, user_id, device_id, latitude, longitude, fix_time, received_at, speed, bearing, altitude, accuracy, battery, charging) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      positionId,
      device.user_id,
      device.id,
      lat,
      lon,
      fixTime,
      receivedAt,
      speed,
      bearing,
      altitude,
      accuracy,
      battery,
      charging
    ),
    env.DB.prepare(
      `UPDATE devices SET last_seen_at = ?, last_latitude = ?, last_longitude = ?, last_fix_at = ?, last_battery = ?, last_charging = ?, last_speed = ?, last_bearing = ? WHERE id = ?`
    ).bind(
      receivedAt,
      lat,
      lon,
      fixTime,
      battery,
      charging,
      speed,
      bearing,
      device.id
    )
  ]);

  // Notify LiveHub Durable Object
  try {
    const doId = env.LIVE_HUB.idFromName(device.user_id);
    const stub = env.LIVE_HUB.get(doId);
    // Asynchronous notification
    stub.fetch(new Request("https://internal/broadcast", {
      method: "POST",
      body: JSON.stringify({
        type: "position",
        deviceId: device.id,
        position: {
          id: positionId,
          latitude: lat,
          longitude: lon,
          fixTime,
          speed,
          bearing,
          altitude,
          accuracy,
          battery,
          charging
        }
      })
    })).catch(() => {});
  } catch (e) {}

  return new Response("OK", { status: 200 });
}
