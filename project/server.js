const express = require('express');
const cors = require('cors');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const os = require('os');

const botManager = require('./botManager');
const JsonDatabase = require('./lib/database');
const {
    TOKEN_COOKIE,
    getSecret,
    signToken,
    verifyToken,
    parseCookies,
    cookieOptions,
    verifyPassword,
    publicUser
} = require('./lib/auth');

const configPath = path.join(__dirname, 'config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const db = new JsonDatabase(path.join(__dirname, 'data', 'database.json'), config);
const jwtSecret = getSecret(config);

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
});

const httpServer = http.createServer(app);
const wss = new WebSocket.Server({ server: httpServer });
const wsClients = new Map();

function setAuthCookie(res, token) {
    const opts = cookieOptions();
    const parts = [
        `${TOKEN_COOKIE}=${encodeURIComponent(token)}`,
        `Max-Age=${Math.floor(opts.maxAge / 1000)}`,
        `Path=${opts.path}`,
        `SameSite=${opts.sameSite}`
    ];
    if (opts.httpOnly) parts.push('HttpOnly');
    if (opts.secure) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAuthCookie(res) {
    res.setHeader('Set-Cookie', `${TOKEN_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax; HttpOnly`);
}

function userFromRequest(req) {
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies[TOKEN_COOKIE] || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const payload = verifyToken(token, jwtSecret);
    if (!payload || !payload.sub) return null;
    const user = db.getUserById(payload.sub);
    if (!user || !user.access) return null;
    return user;
}

function requireAuth(req, res, next) {
    const user = userFromRequest(req);
    if (!user) return res.status(401).json({ ok: false, error: 'auth_required' });
    req.user = user;
    next();
}

function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ ok: false, error: 'admin_only' });
    }
    next();
}

function botConfigFromRecord(bot) {
    return {
        host: bot.host,
        port: Number(bot.port),
        username: bot.username,
        version: bot.version,
        owner: bot.owner,
        autoStart: Boolean(bot.autoStart)
    };
}

function publicBotInfo(bot, runtime) {
    return {
        id: bot.id,
        name: bot.username,
        host: bot.host,
        port: bot.port,
        username: bot.username,
        version: bot.version,
        owner: bot.owner,
        connected: runtime ? runtime.connected : false,
        running: runtime ? runtime.running : false,
        autoStart: bot.autoStart,
        invGuiPort: runtime ? runtime.invGuiPort : null,
        settings: bot.settings || {}
    };
}

function runtimeForBot(botId) {
    return botManager.listBots().find(b => b.id === botId) || null;
}

function listVisibleBots(userId) {
    return db.listBotsForUser(userId).map(bot => publicBotInfo(bot, runtimeForBot(bot.id)));
}

function authenticateWs(req) {
    const cookies = parseCookies(req.headers.cookie || '');
    const payload = verifyToken(cookies[TOKEN_COOKIE], jwtSecret);
    if (!payload || !payload.sub) return null;
    const user = db.getUserById(payload.sub);
    if (!user || !user.access) return null;
    return user;
}

function canReceiveBot(user, botId) {
    if (!user) return false;
    return Boolean(db.getBot(user.id, botId));
}

function sendWs(ws, msg) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

wss.on('connection', (ws, req) => {
    const user = authenticateWs(req);
    if (!user) {
        ws.close(1008, 'auth_required');
        return;
    }

    wsClients.set(ws, user);
    sendWs(ws, { type: 'bot_list_update', data: listVisibleBots(user.id) });

    for (const botInfo of listVisibleBots(user.id)) {
        const instance = botManager.getInstance(botInfo.id);
        if (!instance) continue;
        const status = instance.getStatus();
        if (status) sendWs(ws, { type: 'bot_status', botId: botInfo.id, data: status });
        sendWs(ws, { type: 'bot_inventory_update', botId: botInfo.id, data: instance.getInventory() });
        sendWs(ws, { type: 'bot_equipment_update', botId: botInfo.id, data: instance.getEquipment() });
    }

    ws.on('close', () => wsClients.delete(ws));
});

function broadcast(msg) {
    for (const [client, user] of wsClients.entries()) {
        if (msg.botId && !canReceiveBot(user, msg.botId)) continue;
        if (msg.type === 'bot_list_update') {
            sendWs(client, { type: msg.type, data: listVisibleBots(user.id) });
            continue;
        }
        sendWs(client, msg);
    }
}

botManager.init({
    onPosition: (botId, pos) => broadcast({ type: 'bot_position', botId, data: pos }),
    onHealth: (botId, health) => broadcast({ type: 'bot_health', botId, data: health }),
    onRadarUpdate: (botId, radar) => broadcast({ type: 'radar_navigation_update', botId, data: radar }),
    onChat: (botId, msg) => broadcast({ type: 'chat_message', botId, data: msg }),
    onLog: (botId, text) => broadcast({ type: 'log', botId, data: { text } }),
    onInventoryUpdate: (botId, inv) => broadcast({ type: 'bot_inventory_update', botId, data: inv }),
    onEquipmentUpdate: (botId, equipment) => broadcast({ type: 'bot_equipment_update', botId, data: equipment })
});

function migrateLegacyBots() {
    const admin = db.data.users.find(u => u.role === 'admin');
    if (!admin) return;
    const legacyFile = path.join(__dirname, 'bots.json');
    const legacy = [];
    const configBots = Array.isArray(config.bots) && config.bots.length > 0
        ? config.bots
        : (config.minecraft ? [{ id: 'default', ...config.minecraft }] : []);
    legacy.push(...configBots);
    try {
        if (fs.existsSync(legacyFile)) {
            const parsed = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
            if (Array.isArray(parsed)) legacy.push(...parsed);
        }
    } catch (e) {
        console.error('Failed to migrate legacy bots:', e.message);
    }
    for (const bot of legacy) {
        if (!bot.id || db.getAnyBot(bot.id)) continue;
        try {
            db.createBot(admin.id, {
                id: bot.id,
                host: bot.host,
                port: bot.port,
                username: bot.username,
                version: bot.version,
                owner: bot.owner,
                autoStart: Boolean(bot.autoStart)
            });
            db.logAction(admin.id, 'bot.migrated', { botId: bot.id });
        } catch (e) {
            console.error(`Failed to migrate bot "${bot.id}":`, e.message);
        }
    }
}

function registerSavedBots() {
    migrateLegacyBots();
    for (const bot of db.data.bots) {
        try {
            if (!botManager.getInstance(bot.id)) {
                botManager.createBotInstance(bot.id, botConfigFromRecord(bot));
            }
            const instance = botManager.getInstance(bot.id);
            if (instance) instance.setAutoStart(Boolean(bot.autoStart));
            if (bot.autoStart === true && instance && !instance.isRunning()) instance.start();
            console.log(`Bot "${bot.id}" registered for user ${bot.userId} (autoStart=${bot.autoStart})`);
        } catch (e) {
            console.error(`Failed to register bot "${bot.id}": ${e.message}`);
        }
    }
}

registerSavedBots();

function withOwnedBot(req, res, next) {
    const bot = db.getBot(req.user.id, req.params.id);
    if (!bot) return res.status(404).json({ ok: false, error: 'bot_not_found' });
    const instance = botManager.getInstance(req.params.id);
    if (!instance) return res.status(404).json({ ok: false, error: 'bot_not_registered' });
    req.botRecord = bot;
    req.botInstance = instance;
    next();
}

function logUserAction(req, action, details = {}) {
    db.logAction(req.user ? req.user.id : null, action, details);
}

app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    const user = db.getUserByUsername(username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({
            ok: false,
            error: 'invalid_credentials',
            message: 'Если у вас нет доступа к панели. Купить можете сдесь Discord: _*crestar\_* | Telegram: @RydykhMatve'
        });
    }
    if (!user.access) {
        return res.status(403).json({
            ok: false,
            error: 'access_disabled',
            message: 'Если у вас нет доступа к панели. Купить можете сдесь Discord: _*crestar\_* | Telegram: @RydykhMatve'
        });
    }
    const token = signToken({ sub: user.id, role: user.role }, jwtSecret);
    setAuthCookie(res, token);
    db.logAction(user.id, 'auth.login', {});
    res.json({ ok: true, user: publicUser(user) });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
    logUserAction(req, 'auth.logout');
    clearAuthCookie(res);
    res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ ok: true, user: publicUser(req.user) });
});

app.get('/api/groups', requireAuth, (req, res) => {
    res.json({ ok: true, groups: db.getGroups(req.user.id) });
});

app.put('/api/groups', requireAuth, (req, res) => {
    const groups = db.saveGroupsSnapshot(req.user.id, req.body.groups || []);
    res.json({ ok: true, groups });
});

app.get('/api/settings', requireAuth, (req, res) => {
    res.json({ ok: true, settings: db.getSettings(req.user.id), global: db.data.globalSettings });
});

app.put('/api/settings', requireAuth, (req, res) => {
    const settings = db.updateSettings(req.user.id, req.body.settings || {});
    res.json({ ok: true, settings });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
    res.json({ ok: true, users: db.data.users.map(publicUser) });
});

app.post('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
    try {
        const user = db.createUser(req.body || {}, req.user.id);
        res.json({ ok: true, user: publicUser(user) });
    } catch (e) {
        res.status(400).json({ ok: false, error: e.message });
    }
});

app.patch('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
    const user = db.updateUser(req.params.id, req.body || {}, req.user.id);
    if (!user) return res.status(404).json({ ok: false, error: 'user_not_found' });
    res.json({ ok: true, user: publicUser(user) });
});

app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
    try {
        const botIds = db.data.bots.filter(bot => bot.userId === req.params.id).map(bot => bot.id);
        const ok = db.deleteUser(req.params.id, req.user.id);
        if (!ok) return res.status(404).json({ ok: false, error: 'user_not_found' });
        botIds.forEach(botId => botManager.removeBotInstance(botId));
        broadcast({ type: 'bot_list_update' });
        res.json({ ok: true });
    } catch (e) {
        res.status(400).json({ ok: false, error: e.message });
    }
});

app.get('/api/admin/bots', requireAuth, requireAdmin, (req, res) => {
    const usersById = Object.fromEntries(db.data.users.map(u => [u.id, u.username]));
    const bots = db.data.bots.map(bot => ({
        ...publicBotInfo(bot, runtimeForBot(bot.id)),
        userId: bot.userId,
        ownerUsername: usersById[bot.userId] || 'unknown'
    }));
    res.json({ ok: true, bots });
});

app.get('/api/admin/logs', requireAuth, requireAdmin, (req, res) => {
    res.json({ ok: true, logs: db.data.actionLogs.slice(0, 300) });
});

app.get('/api/admin/settings', requireAuth, requireAdmin, (req, res) => {
    res.json({ ok: true, settings: db.data.globalSettings });
});

app.put('/api/admin/settings', requireAuth, requireAdmin, (req, res) => {
    db.data.globalSettings = { ...db.data.globalSettings, ...(req.body.settings || {}) };
    db.logAction(req.user.id, 'admin.global_settings_updated', {});
    db.save();
    res.json({ ok: true, settings: db.data.globalSettings });
});

app.get('/bot/list', requireAuth, (req, res) => {
    res.json(listVisibleBots(req.user.id));
});

app.post('/bot/create', requireAuth, (req, res) => {
    const { id, host, port, username, version, owner, autoStart } = req.body || {};
    if (!id || !host || !port || !username || !version) {
        return res.status(400).json({ ok: false, error: 'missing_fields' });
    }
    try {
        const bot = db.createBot(req.user.id, { id, host, port, username, version, owner, autoStart });
        botManager.createBotInstance(bot.id, botConfigFromRecord(bot));
        const instance = botManager.getInstance(bot.id);
        if (instance) instance.setAutoStart(Boolean(autoStart));
        broadcast({ type: 'bot_list_update' });
        res.json({ ok: true, bot: publicBotInfo(bot, runtimeForBot(bot.id)) });
    } catch (e) {
        res.status(409).json({ ok: false, error: e.message });
    }
});

app.patch('/bot/:id/settings', requireAuth, withOwnedBot, (req, res) => {
    const updated = db.updateBot(req.user.id, req.params.id, req.body || {});
    broadcast({ type: 'bot_list_update' });
    res.json({ ok: true, bot: publicBotInfo(updated, runtimeForBot(updated.id)) });
});

app.post('/bot/select', requireAuth, (req, res) => {
    const { id } = req.body || {};
    const bot = db.getBot(req.user.id, id);
    if (!bot) return res.status(404).json({ ok: false, error: 'bot_not_found' });
    const instance = botManager.getInstance(id);
    res.json({ ok: true, bot: instance ? instance.getStatus() : null });
});

app.delete('/bot/:id', requireAuth, withOwnedBot, (req, res) => {
    const botId = req.params.id;
    req.botInstance.stop();
    botManager.removeBotInstance(botId);
    db.deleteBot(req.user.id, botId);
    broadcast({ type: 'bot_list_update' });
    res.json({ ok: true });
});

app.post('/bot/:id/start', requireAuth, withOwnedBot, (req, res) => {
    const result = req.botInstance.start();
    logUserAction(req, 'bot.start', { botId: req.params.id, result });
    broadcast({ type: 'bot_list_update' });
    res.json(result);
});

app.post('/bot/:id/stop', requireAuth, withOwnedBot, (req, res) => {
    const result = req.botInstance.stop();
    logUserAction(req, 'bot.stop', { botId: req.params.id, result });
    broadcast({ type: 'bot_list_update' });
    res.json(result);
});

app.post('/bot/:id/restart', requireAuth, withOwnedBot, async (req, res) => {
    req.botInstance.stop();
    setTimeout(() => {
        const instance = botManager.getInstance(req.params.id);
        if (instance) instance.start();
        broadcast({ type: 'bot_list_update' });
    }, 700);
    logUserAction(req, 'bot.restart', { botId: req.params.id });
    res.json({ ok: true });
});

app.post('/bot/:id/autostart', requireAuth, withOwnedBot, (req, res) => {
    const newVal = Boolean(req.body && req.body.enabled);
    req.botInstance.setAutoStart(newVal);
    db.updateBot(req.user.id, req.params.id, { autoStart: newVal });
    broadcast({ type: 'bot_list_update' });
    res.json({ ok: true, autoStart: newVal });
});

app.use('/bot/:id/inventory-gui', requireAuth, withOwnedBot, (req, res) => {
    if (!req.botInstance || req.botInstance.invGuiPort == null) {
        return res.status(404).send('Bot not running or inventory not available. Start the bot first.');
    }
    const targetPath = req.url === '/' ? '' : req.url;
    res.redirect('http://localhost:' + req.botInstance.invGuiPort + targetPath);
});

app.post('/bot/:id/move/forward', requireAuth, withOwnedBot, (req, res) => { req.botInstance.moveForward(); res.json({ ok: true }); });
app.post('/bot/:id/move/back', requireAuth, withOwnedBot, (req, res) => { req.botInstance.moveBack(); res.json({ ok: true }); });
app.post('/bot/:id/move/left', requireAuth, withOwnedBot, (req, res) => { req.botInstance.moveLeft(); res.json({ ok: true }); });
app.post('/bot/:id/move/right', requireAuth, withOwnedBot, (req, res) => { req.botInstance.moveRight(); res.json({ ok: true }); });
app.post('/bot/:id/move/stop', requireAuth, withOwnedBot, (req, res) => { req.botInstance.stopMove(); res.json({ ok: true }); });
app.post('/bot/:id/move/jump', requireAuth, withOwnedBot, (req, res) => { req.botInstance.jump(); res.json({ ok: true }); });
app.post('/bot/:id/mode/follow', requireAuth, withOwnedBot, (req, res) => {
    const enabled = Boolean(req.body && req.body.enabled);
    req.botInstance.setFollowMode(enabled);
    logUserAction(req, 'bot.follow', { botId: req.params.id, enabled });
    res.json({ ok: true, mode: 'follow', enabled });
});
app.post('/bot/:id/nav/goto-player', requireAuth, withOwnedBot, (req, res) => {
    const { username } = req.body || {};
    if (!username) return res.status(400).json({ ok: false, error: 'missing_username' });
    res.json(req.botInstance.goToPlayer(username));
});
app.post('/bot/:id/nav/goto-point', requireAuth, withOwnedBot, (req, res) => {
    const { x, y, z } = req.body || {};
    if ([x, y, z].some(v => typeof v !== 'number')) return res.status(400).json({ ok: false, error: 'invalid_coordinates' });
    res.json(req.botInstance.goToPoint(x, y, z));
});
app.get('/bot/:id/status', requireAuth, withOwnedBot, (req, res) => { res.json(req.botInstance.getStatus()); });
app.get('/bot/:id/radar', requireAuth, withOwnedBot, (req, res) => { res.json(req.botInstance.getRadarState()); });
app.get('/bot/:id/inventory', requireAuth, withOwnedBot, (req, res) => { res.json(req.botInstance.getInventory()); });
app.get('/bot/:id/equipment', requireAuth, withOwnedBot, (req, res) => { res.json(req.botInstance.getEquipment()); });
app.post('/bot/:id/inventory/drop', requireAuth, withOwnedBot, async (req, res) => { await req.botInstance.dropAll(); res.json({ ok: true }); });
app.post('/bot/:id/inventory/dropSlot', requireAuth, withOwnedBot, async (req, res) => {
    const { slot } = req.body || {};
    if (typeof slot !== 'number') return res.status(400).json({ ok: false, error: 'invalid_slot' });
    res.json(await req.botInstance.dropSlot(slot));
});
app.post('/bot/:id/inventory/dropHeld', requireAuth, withOwnedBot, async (req, res) => { res.json(await req.botInstance.dropHeldItem()); });
app.post('/bot/:id/inventory/dropArmor', requireAuth, withOwnedBot, async (req, res) => { res.json(await req.botInstance.dropArmor()); });
app.post('/bot/:id/inventory/move', requireAuth, withOwnedBot, async (req, res) => {
    const { fromSlot, toSlot } = req.body || {};
    if (typeof fromSlot !== 'number' || typeof toSlot !== 'number') return res.status(400).json({ ok: false, error: 'invalid_slots' });
    res.json(await req.botInstance.moveSlotItem(fromSlot, toSlot));
});
app.post('/bot/:id/inventory/equip-hand', requireAuth, withOwnedBot, async (req, res) => {
    const { slot } = req.body || {};
    if (typeof slot !== 'number') return res.status(400).json({ ok: false, error: 'invalid_slot' });
    res.json(await req.botInstance.equipHand(slot));
});
app.post('/bot/:id/fishing/start', requireAuth, withOwnedBot, (req, res) => { res.json(req.botInstance.startFishing()); });
app.post('/bot/:id/fishing/stop', requireAuth, withOwnedBot, (req, res) => { res.json(req.botInstance.stopFishing()); });
app.post('/bot/:id/fishing/antidetect', requireAuth, withOwnedBot, (req, res) => {
    const enabled = Boolean(req.body && req.body.enabled);
    req.botInstance.setFishingAntiDetect(enabled);
    res.json({ ok: true, antiDetect: enabled });
});
app.get('/bot/:id/fishing/stats', requireAuth, withOwnedBot, (req, res) => {
    res.json(req.botInstance.getFishingStats() || { ok: false, reason: 'no_fisher' });
});
app.post('/bot/:id/self-defense', requireAuth, withOwnedBot, (req, res) => {
    const enabled = Boolean(req.body && req.body.enabled);
    req.botInstance.setSelfDefense(enabled);
    broadcast({ type: 'bot_list_update' });
    res.json({ ok: true, selfDefense: enabled });
});
app.post('/bot/:id/chat/send', requireAuth, withOwnedBot, (req, res) => {
    req.botInstance.sendChat((req.body || {}).message);
    res.json({ ok: true });
});
app.post('/bot/:id/chat/command', requireAuth, withOwnedBot, (req, res) => {
    req.botInstance.sendCommand((req.body || {}).command);
    res.json({ ok: true });
});
app.get('/bot/:id/look', requireAuth, withOwnedBot, (req, res) => { res.json(req.botInstance.getLook()); });
app.post('/bot/:id/look/set', requireAuth, withOwnedBot, async (req, res) => {
    const { yaw, pitch } = req.body || {};
    if (typeof yaw !== 'number' || typeof pitch !== 'number') return res.status(400).json({ ok: false, error: 'invalid_yaw_pitch' });
    const result = await req.botInstance.setLook(yaw, pitch);
    res.json(result && result.ok ? { ok: true, yaw, pitch } : { ok: false, error: result ? result.reason : 'unknown' });
});
app.post('/bot/:id/look/reset', requireAuth, withOwnedBot, (req, res) => { req.botInstance.resetLook(); res.json({ ok: true }); });

let cpuUsage = process.cpuUsage();
function getCpuPercent() {
    const usage = process.cpuUsage(cpuUsage);
    cpuUsage = process.cpuUsage();
    const total = (usage.user + usage.system) / 1000;
    const elapsed = Math.max(1, process.uptime() * 1000 * os.cpus().length);
    return Math.min(100, ((total / elapsed) * 100)).toFixed(1);
}

app.get('/dashboard/system', requireAuth, (req, res) => {
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    res.json({
        cpu: getCpuPercent(),
        memory: {
            total: (totalMem / 1024 / 1024 / 1024).toFixed(1),
            used: ((totalMem - freeMem) / 1024 / 1024 / 1024).toFixed(1),
            free: (freeMem / 1024 / 1024 / 1024).toFixed(1),
            percent: ((1 - freeMem / totalMem) * 100).toFixed(1)
        },
        processMemory: {
            rss: (mem.rss / 1024 / 1024).toFixed(1),
            heapUsed: (mem.heapUsed / 1024 / 1024).toFixed(1),
            heapTotal: (mem.heapTotal / 1024 / 1024).toFixed(1)
        },
        uptime: { system: Math.floor(os.uptime()), process: Math.floor(process.uptime()) },
        platform: os.platform(),
        arch: os.arch(),
        nodeVersion: process.version,
        hostname: os.hostname(),
        cpus: os.cpus().length
    });
});

app.get('/dashboard/bots', requireAuth, (req, res) => {
    const bots = listVisibleBots(req.user.id);
    const connected = bots.filter(b => b.connected).length;
    const botsDetail = bots.map(b => {
        const instance = botManager.getInstance(b.id);
        const status = instance ? instance.getStatus() : null;
        return {
            id: b.id,
            name: b.name || b.id,
            connected: b.connected,
            autoStart: b.autoStart,
            health: status && status.health != null ? status.health.toFixed(1) : null,
            food: status && status.food != null ? status.food.toFixed(1) : null,
            position: status ? status.position : null,
            host: b.host,
            port: b.port,
            invGuiPort: b.invGuiPort
        };
    });
    res.json({ total: bots.length, connected, bots: botsDetail });
});

const healthHistory = {};
const MAX_HISTORY = 30;

app.get('/dashboard/analytics', requireAuth, (req, res) => {
    const bots = listVisibleBots(req.user.id);
    const connected = bots.filter(b => b.connected);
    let allItems = [];
    const healths = [];
    const foods = [];
    const lowHealthBots = [];
    const itemTypeMap = {};
    const botsData = [];

    connected.forEach(b => {
        const instance = botManager.getInstance(b.id);
        if (!instance) return;
        const status = instance.getStatus();
        let health = null, food = null, heldItem = null, following = false, fishing = false;
        if (status) {
            health = status.health != null ? parseFloat(status.health.toFixed(1)) : null;
            food = status.food != null ? parseFloat(status.food.toFixed(1)) : null;
            heldItem = status.heldItem;
            following = status.following || false;
            fishing = status.fishing || false;
            if (health != null) {
                healths.push(health);
                if (health < 5) lowHealthBots.push({ id: b.id, health: health.toFixed(1) });
            }
            if (food != null) foods.push(food);
        }
        if (!healthHistory[b.id]) healthHistory[b.id] = [];
        if (health != null) {
            healthHistory[b.id].push(health);
            if (healthHistory[b.id].length > MAX_HISTORY) healthHistory[b.id].shift();
        }
        const inv = instance.getInventory() || [];
        allItems = allItems.concat(inv);
        inv.forEach(item => {
            const key = item.name || item.displayName;
            if (!itemTypeMap[key]) itemTypeMap[key] = { name: item.displayName || key, count: 0 };
            itemTypeMap[key].count += item.count || 1;
        });
        botsData.push({ id: b.id, name: b.name || b.id, connected: true, health, food, heldItem, following, fishing, healthHistory: healthHistory[b.id] || [] });
    });

    bots.filter(b => !b.connected).forEach(b => {
        botsData.push({ id: b.id, name: b.name || b.id, connected: false, health: null, food: null, heldItem: null, following: false, fishing: false, healthHistory: healthHistory[b.id] || [] });
    });

    const avgHealth = healths.length ? (healths.reduce((a, b) => a + b, 0) / healths.length).toFixed(1) : null;
    const avgFood = foods.length ? (foods.reduce((a, b) => a + b, 0) / foods.length).toFixed(1) : null;
    const totalItems = allItems.reduce((sum, i) => sum + (i.count || 1), 0);
    const sortedItems = Object.values(itemTypeMap).sort((a, b) => b.count - a.count);
    res.json({
        totalBots: bots.length,
        totalConnected: connected.length,
        bots: botsData,
        summary: {
            avgHealth,
            avgFood,
            lowHealthBots,
            inventory: { totalItems, uniqueTypes: Object.keys(itemTypeMap).length, topItems: sortedItems.slice(0, 5) }
        }
    });
});

app.get('/dashboard/usage', requireAuth, (req, res) => {
    const bots = listVisibleBots(req.user.id);
    const list = bots.map(b => {
        const instance = botManager.getInstance(b.id);
        const status = instance ? instance.getStatus() : null;
        const stats = instance ? instance.getUsageStats() : null;
        return {
            id: b.id,
            connected: b.connected,
            health: status ? (status.health != null ? status.health.toFixed(1) : null) : null,
            stats: stats ? {
                uptime: stats.uptime || 0,
                messagesSent: stats.messagesSent || 0,
                commandsExecuted: stats.commandsExecuted || 0,
                totalMoves: stats.totalMoves || 0,
                jumps: stats.jumps || 0,
                itemsDropped: stats.itemsDropped || 0,
                fishCaught: stats.fishCaught || 0,
                fishingSessions: stats.fishingSessions || 0,
                chatMessagesReceived: stats.chatMessagesReceived || 0,
                followToggles: stats.followToggles || 0,
                selfDefenseToggles: stats.selfDefenseToggles || 0,
                reconnects: stats.reconnects || 0
            } : null
        };
    });
    const totals = {
        totalUptime: 0,
        totalMessagesSent: 0,
        totalCommands: 0,
        totalMoves: 0,
        totalJumps: 0,
        totalDropped: 0,
        totalFish: 0,
        totalChatReceived: 0,
        totalReconnects: 0
    };
    list.forEach(b => {
        if (!b.stats) return;
        totals.totalUptime += b.stats.uptime;
        totals.totalMessagesSent += b.stats.messagesSent;
        totals.totalCommands += b.stats.commandsExecuted;
        totals.totalMoves += b.stats.totalMoves;
        totals.totalJumps += b.stats.jumps;
        totals.totalDropped += b.stats.itemsDropped;
        totals.totalFish += b.stats.fishCaught;
        totals.totalChatReceived += b.stats.chatMessagesReceived;
        totals.totalReconnects += b.stats.reconnects;
    });
    res.json({ bots: list, totals });
});

app.get('/panel.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'panel.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

const httpPort = Number(process.env.PORT || (config.server && config.server.httpPort) || 3000);
httpServer.listen(httpPort, () => {
    console.log(`HTTP+WS server on port ${httpPort}`);
    console.log(`Admin login: ${(config.auth && config.auth.adminUsername) || process.env.ADMIN_USERNAME || 'Crestar'}`);
});





