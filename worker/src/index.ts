import { Hono } from "hono";
import { hashPassword, verifyPassword, hashToken } from "./auth/utils";
import { handleOsmAnd } from "./protocols/osmand";

export { LiveHub } from "../../durable-objects/live-hub";

const app = new Hono<{ Bindings: { DB: D1Database; KV: KVNamespace; LIVE_HUB: DurableObjectNamespace; SETUP_TOKEN?: string } }>();

async function getAuthenticatedUser(c: any) {
  const cookie = c.req.header("cookie") || "";
  const match = cookie.match(/mhd_session=([^;]+)/);
  if (!match) return null;
  const token = match[1];
  const tokenHash = await hashToken(token);

  const session = await c.env.DB.prepare(
    "SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?"
  ).bind(tokenHash, Date.now()).first();

  if (!session) return null;

  const user = await c.env.DB.prepare(
    "SELECT id, email, created_at FROM users WHERE id = ?"
  ).bind(session.user_id).first();

  return user;
}

// Config endpoint
app.get("/api/config", (c) => {
  return c.json({
    mapProvider: "openstreetmap"
  });
});

// Setup status check endpoint (returns whether setup is already completed)
app.get("/api/auth/setup-status", async (c) => {
  try {
    const existingUser = await c.env.DB.prepare("SELECT id FROM users LIMIT 1").first();
    return c.json({ initialized: !!existingUser });
  } catch (e) {
    return c.json({ initialized: false });
  }
});

// Setup / Bootstrap
app.post("/api/auth/setup", async (c) => {
  try {
    const body = await c.req.json();
    const { email, password, setupToken } = body;

    if (!email || !password) {
      return c.json({ error: "Email and password required" }, 400);
    }

    // Check if any user already exists
    const existingUser = await c.env.DB.prepare("SELECT id FROM users LIMIT 1").first();
    if (existingUser) {
      return c.json({ error: "Setup already completed" }, 403);
    }

    // Verify setup token if configured
    if (c.env.SETUP_TOKEN && setupToken !== c.env.SETUP_TOKEN) {
      return c.json({ error: "Invalid setup token" }, 401);
    }

    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    const now = Date.now();

    await c.env.DB.prepare(
      "INSERT INTO users (id, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
    ).bind(userId, email, passwordHash, now, now).run();

    return c.json({ success: true, message: "Account created successfully" });
  } catch (e: any) {
    return c.json({ error: e.message || "Setup failed" }, 500);
  }
});

// Login
app.post("/api/auth/login", async (c) => {
  const body = await c.req.json();
  const { email, password } = body;

  if (!email || !password) {
    return c.json({ error: "Email and password required" }, 400);
  }

  const user = await c.env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return c.json({ error: "Invalid email or password" }, 401);
  }

  const token = crypto.randomUUID() + "-" + crypto.randomUUID();
  const tokenHash = await hashToken(token);
  const sessionId = crypto.randomUUID();
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;

  await c.env.DB.prepare(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(sessionId, user.id, tokenHash, expiresAt, Date.now()).run();

  c.header("Set-Cookie", `mhd_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}`);
  return c.json({ success: true, user: { id: user.id, email: user.email } });
});

// Logout
app.post("/api/auth/logout", async (c) => {
  const cookie = c.req.header("cookie") || "";
  const match = cookie.match(/mhd_session=([^;]+)/);
  if (match) {
    const tokenHash = await hashToken(match[1]);
    await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  c.header("Set-Cookie", "mhd_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
  return c.json({ success: true });
});

// Me
app.get("/api/auth/me", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return c.json({ user });
});

// Devices CRUD
app.get("/api/devices", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const { results } = await c.env.DB.prepare(
    "SELECT id, name, platform, is_active, created_at, last_seen_at, last_latitude, last_longitude, last_fix_at, last_battery, last_charging, last_speed, last_bearing FROM devices WHERE user_id = ? ORDER BY created_at DESC"
  ).bind(user.id).all();

  return c.json({ devices: results });
});

app.post("/api/devices", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const body = await c.req.json();
  const { name, platform } = body;
  if (!name) return c.json({ error: "Device name required" }, 400);

  const deviceId = crypto.randomUUID();
  const rawIdentifier = "mhd_" + crypto.randomUUID().replace(/-/g, "");
  
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(rawIdentifier));
  const identifierHash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
  const identifierHint = rawIdentifier.slice(0, 8) + "...";

  await c.env.DB.prepare(
    "INSERT INTO devices (id, user_id, name, identifier_hash, identifier_hint, platform, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)"
  ).bind(deviceId, user.id, name, identifierHash, identifierHint, platform || "android", Date.now()).run();

  return c.json({
    success: true,
    device: {
      id: deviceId,
      name,
      platform: platform || "android",
      identifierHint
    },
    identifier: rawIdentifier
  });
});

app.patch("/api/devices/:id", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const deviceId = c.req.param("id");
  const body = await c.req.json();
  const { name, isActive } = body;

  const device = await c.env.DB.prepare("SELECT * FROM devices WHERE id = ? AND user_id = ?").bind(deviceId, user.id).first();
  if (!device) return c.json({ error: "Device not found" }, 404);

  const newName = name !== undefined ? name : device.name;
  const newActive = isActive !== undefined ? (isActive ? 1 : 0) : device.is_active;

  await c.env.DB.prepare(
    "UPDATE devices SET name = ?, is_active = ? WHERE id = ?"
  ).bind(newName, newActive, deviceId).run();

  return c.json({ success: true });
});

app.delete("/api/devices/:id", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const deviceId = c.req.param("id");
  const device = await c.env.DB.prepare("SELECT * FROM devices WHERE id = ? AND user_id = ?").bind(deviceId, user.id).first();
  if (!device) return c.json({ error: "Device not found" }, 404);

  await c.env.DB.prepare("DELETE FROM devices WHERE id = ?").bind(deviceId).run();
  return c.json({ success: true });
});

app.post("/api/devices/:id/regenerate-token", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const deviceId = c.req.param("id");
  const device = await c.env.DB.prepare("SELECT * FROM devices WHERE id = ? AND user_id = ?").bind(deviceId, user.id).first();
  if (!device) return c.json({ error: "Device not found" }, 404);

  const rawIdentifier = "mhd_" + crypto.randomUUID().replace(/-/g, "");
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(rawIdentifier));
  const identifierHash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
  const identifierHint = rawIdentifier.slice(0, 8) + "...";

  await c.env.DB.prepare(
    "UPDATE devices SET identifier_hash = ?, identifier_hint = ? WHERE id = ?"
  ).bind(identifierHash, identifierHint, deviceId).run();

  return c.json({
    success: true,
    identifier: rawIdentifier,
    identifierHint
  });
});

// Positions history
app.get("/api/devices/:id/positions", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const deviceId = c.req.param("id");
  const device = await c.env.DB.prepare("SELECT * FROM devices WHERE id = ? AND user_id = ?").bind(deviceId, user.id).first();
  if (!device) return c.json({ error: "Device not found" }, 404);

  const url = new URL(c.req.url);
  const limit = parseInt(url.searchParams.get("limit") || "100", 10);
  const from = parseInt(url.searchParams.get("from") || "0", 10);

  const { results } = await c.env.DB.prepare(
    "SELECT * FROM positions WHERE device_id = ? AND fix_time >= ? ORDER BY fix_time DESC LIMIT ?"
  ).bind(deviceId, from, limit).all();

  return c.json({ positions: results });
});

// OsmAnd ingestion routes
app.get("/api/osmand/*", (c) => handleOsmAnd(c.req.raw, c.env));
app.post("/api/osmand/*", (c) => handleOsmAnd(c.req.raw, c.env));
app.get("/api/osmand", (c) => handleOsmAnd(c.req.raw, c.env));
app.post("/api/osmand", (c) => handleOsmAnd(c.req.raw, c.env));

// Realtime WebSocket endpoint
app.get("/api/live", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) return new Response("Unauthorized", { status: 401 });

  const upgradeHeader = c.req.header("Upgrade");
  if (!upgradeHeader || upgradeHeader !== "websocket") {
    return new Response("Expected Upgrade: websocket", { status: 426 });
  }

  const doId = c.env.LIVE_HUB.idFromName(user.id);
  const stub = c.env.LIVE_HUB.get(doId);
  return stub.fetch(c.req.raw);
});

export default app;
