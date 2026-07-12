const express = require('express');
const cors = require('cors');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const os = require('os');

const botManager = require('./botManager');

const configPath = path.join(__dirname, 'config.json');
const exampleConfigPath = path.join(__dirname, 'config.example.json');

if (!fs.existsSync(configPath)) {
    fs.copyFileSync(exampleConfigPath, configPath);
    console.log('Created project/config.json from config.example.json');
}

let config;
try {
    const rawConfig = fs.readFileSync(configPath, 'utf8').replace(/^\uFEFF/, '');
    config = JSON.parse(rawConfig);
} catch (error) {
    console.error(`Failed to read ${configPath}: ${error.message}`);
    process.exit(1);
}

// === Загрузка сохранённых ботов ===
const BOTS_FILE = path.join(__dirname, 'bots.json');
function loadSavedBots() {
    try {
        if (fs.existsSync(BOTS_FILE)) {
            const raw = fs.readFileSync(BOTS_FILE, 'utf8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed;
        }
    } catch (e) {
        console.error('Failed to read bots.json:', e.message);
    }
    return [];
}
function saveBots(bots) {
    try {
        fs.writeFileSync(BOTS_FILE, JSON.stringify(bots, null, 2), 'utf8');
    } catch (e) {
        console.error('Failed to write bots.json:', e.message);
    }
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const httpServer = http.createServer(app);

// WebSocket сервер
const wss = new WebSocket.Server({ server: httpServer });

const wsClients = new Set();

wss.on('connection', (ws) => {
    wsClients.add(ws);

    ws.send(JSON.stringify({ type: 'bot_list_update', data: botManager.listBots() }));

    for (const botInfo of botManager.listBots()) {
        const instance = botManager.getInstance(botInfo.id);
        if (!instance) continue;

        const status = instance.getStatus();
        if (status) {
            ws.send(JSON.stringify({ type: 'bot_status', botId: botInfo.id, data: status }));
        }
        ws.send(JSON.stringify({ type: 'bot_inventory_update', botId: botInfo.id, data: instance.getInventory() }));
        ws.send(JSON.stringify({ type: 'bot_equipment_update', botId: botInfo.id, data: instance.getEquipment() }));
    }

    ws.on('close', () => {
        wsClients.delete(ws);
    });
});

function broadcast(msg) {
    const data = JSON.stringify(msg);
    for (const client of wsClients) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(data);
        }
    }
}

botManager.init({
    onPosition: (botId, pos) => {
        broadcast({ type: 'bot_position', botId, data: pos });
    },
    onHealth: (botId, health) => {
        broadcast({ type: 'bot_health', botId, data: health });
    },
    onRadarUpdate: (botId, radar) => {
        broadcast({ type: 'radar_navigation_update', botId, data: radar });
    },
    onChat: (botId, msg) => {
        broadcast({ type: 'chat_message', botId, data: msg });
    },
    onLog: (botId, text) => {
        broadcast({ type: 'log', botId, data: { text } });
    },
    onInventoryUpdate: (botId, inv) => {
        broadcast({ type: 'bot_inventory_update', botId, data: inv });
    },
    onEquipmentUpdate: (botId, equipment) => {
        broadcast({ type: 'bot_equipment_update', botId, data: equipment });
    }
});

const configBots = Array.isArray(config.bots) && config.bots.length > 0
    ? config.bots
    : (config.minecraft ? [{ id: 'default', ...config.minecraft }] : []);

const savedBots = loadSavedBots();

const mergedBots = [...configBots];
for (const saved of savedBots) {
    if (!mergedBots.some(b => b.id === saved.id)) {
        mergedBots.push(saved);
    }
}

const configBotIds = configBots.map(b => b.id);
const manualBots = mergedBots.filter(b => !configBotIds.includes(b.id));
saveBots(manualBots);

for (const botCfg of mergedBots) {
    const { id, autoStart, ...minecraftConfig } = botCfg;
    try {
        botManager.createBotInstance(id, minecraftConfig);
        console.log(`Bot "${id}" registered (autoStart=${autoStart ?? false})`);
        if (autoStart === true) {
            const instance = botManager.getInstance(id);
            if (instance) {
                instance.start();
                instance.setAutoStart(true);
            }
        }
    } catch (e) {
        console.error(`Failed to register bot "${id}": ${e.message}`);
    }
}

function withBot(req, res, next) {
    const instance = botManager.getInstance(req.params.id);
    if (!instance) {
        return res.status(404).json({ ok: false, error: 'bot_not_found' });
    }
    req.botInstance = instance;
    next();
}

// === Управление списком ботов ===

app.get('/bot/list', (req, res) => {
    res.json(botManager.listBots());
});

app.post('/bot/create', (req, res) => {
    const { id, host, port, username, version, owner, autoStart } = req.body;
    if (!id || !host || !port || !username || !version) {
        return res.status(400).json({ ok: false, error: 'missing_fields' });
    }
    try {
        const info = botManager.createBotInstance(id, { host, port, username, version, owner, autoStart: !!autoStart });
        const configBotsIds = (Array.isArray(config.bots) ? config.bots : []).map(b => b.id);
        if (!configBotsIds.includes(id)) {
            const currentSaved = loadSavedBots();
            currentSaved.push({ id, host, port, username, version, owner, autoStart: !!autoStart });
            saveBots(currentSaved);
        }
        broadcast({ type: 'bot_list_update', data: botManager.listBots() });
        res.json({ ok: true, bot: info });
    } catch (e) {
        res.status(409).json({ ok: false, error: e.message });
    }
});

app.post('/bot/select', (req, res) => {
    const { id } = req.body;
    const instance = botManager.getInstance(id);
    if (!instance) return res.status(404).json({ ok: false, error: 'bot_not_found' });
    res.json({ ok: true, bot: instance.getStatus() });
});

app.delete('/bot/:id', withBot, (req, res) => {
    const botId = req.params.id;
    botManager.removeBotInstance(botId);
    const currentSaved = loadSavedBots();
    const filtered = currentSaved.filter(b => b.id !== botId);
    saveBots(filtered);
    broadcast({ type: 'bot_list_update', data: botManager.listBots() });
    res.json({ ok: true });
});

// === Запуск / остановка бота ===

app.post('/bot/:id/start', withBot, (req, res) => {
    const result = req.botInstance.start();
    broadcast({ type: 'bot_list_update', data: botManager.listBots() });
    res.json(result);
});

app.post('/bot/:id/stop', withBot, (req, res) => {
    const result = req.botInstance.stop();
    broadcast({ type: 'bot_list_update', data: botManager.listBots() });
    res.json(result);
});

app.post('/bot/:id/autostart', withBot, (req, res) => {
    const { enabled } = req.body;
    const newVal = Boolean(enabled);
    req.botInstance.setAutoStart(newVal);
    const configBotsIds = (Array.isArray(config.bots) ? config.bots : []).map(b => b.id);
    if (!configBotsIds.includes(req.params.id)) {
        const currentSaved = loadSavedBots();
        const entry = currentSaved.find(b => b.id === req.params.id);
        if (entry) {
            entry.autoStart = newVal;
            saveBots(currentSaved);
        }
    }
    broadcast({ type: 'bot_list_update', data: botManager.listBots() });
    res.json({ ok: true, autoStart: newVal });
});

// === WebInventory Middleware ===
app.use('/bot/:id/inventory-gui', (req, res, next) => {
    const instance = botManager.getInstance(req.params.id);
    if (!instance || instance.invGuiPort == null) {
        return res.status(404).send('Bot not running or inventory not available. Start the bot first.');
    }
    const targetPath = req.url === '/' ? '' : req.url;
    res.redirect('http://localhost:' + instance.invGuiPort + targetPath);
});

// === REST API на конкретного бота ===

app.post('/bot/:id/move/forward', withBot, (req, res) => {
    req.botInstance.moveForward();
    res.json({ ok: true });
});

app.post('/bot/:id/move/back', withBot, (req, res) => {
    req.botInstance.moveBack();
    res.json({ ok: true });
});

app.post('/bot/:id/move/left', withBot, (req, res) => {
    req.botInstance.moveLeft();
    res.json({ ok: true });
});

app.post('/bot/:id/move/right', withBot, (req, res) => {
    req.botInstance.moveRight();
    res.json({ ok: true });
});

app.post('/bot/:id/move/stop', withBot, (req, res) => {
    req.botInstance.stopMove();
    res.json({ ok: true });
});

app.post('/bot/:id/move/jump', withBot, (req, res) => {
    req.botInstance.jump();
    res.json({ ok: true });
});

app.post('/bot/:id/mode/follow', withBot, (req, res) => {
    const { enabled } = req.body;
    req.botInstance.setFollowMode(Boolean(enabled));
    res.json({ ok: true, mode: 'follow', enabled: Boolean(enabled) });
});

app.post('/bot/:id/nav/goto-player', withBot, (req, res) => {
    const { username } = req.body;
    if (!username) return res.status(400).json({ ok: false, error: 'missing_username' });
    const result = req.botInstance.goToPlayer(username);
    res.json(result);
});

app.post('/bot/:id/nav/goto-point', withBot, (req, res) => {
    const { x, y, z } = req.body;
    if ([x, y, z].some(v => typeof v !== 'number')) {
        return res.status(400).json({ ok: false, error: 'invalid_coordinates' });
    }
    const result = req.botInstance.goToPoint(x, y, z);
    res.json(result);
});

app.get('/bot/:id/status', withBot, (req, res) => {
    res.json(req.botInstance.getStatus());
});

app.get('/bot/:id/radar', withBot, (req, res) => {
    res.json(req.botInstance.getRadarState());
});

app.get('/bot/:id/inventory', withBot, (req, res) => {
    res.json(req.botInstance.getInventory());
});

app.get('/bot/:id/equipment', withBot, (req, res) => {
    res.json(req.botInstance.getEquipment());
});

app.post('/bot/:id/inventory/drop', withBot, async (req, res) => {
    await req.botInstance.dropAll();
    res.json({ ok: true });
});

app.post('/bot/:id/inventory/dropSlot', withBot, async (req, res) => {
    const { slot } = req.body;
    if (typeof slot !== 'number') return res.status(400).json({ ok: false, error: 'invalid_slot' });
    const result = await req.botInstance.dropSlot(slot);
    res.json(result);
});

app.post('/bot/:id/inventory/dropHeld', withBot, async (req, res) => {
    const result = await req.botInstance.dropHeldItem();
    res.json(result);
});

app.post('/bot/:id/inventory/dropArmor', withBot, async (req, res) => {
    const result = await req.botInstance.dropArmor();
    res.json(result);
});

app.post('/bot/:id/inventory/move', withBot, async (req, res) => {
    const { fromSlot, toSlot } = req.body;
    if (typeof fromSlot !== 'number' || typeof toSlot !== 'number') {
        return res.status(400).json({ ok: false, error: 'invalid_slots' });
    }
    const result = await req.botInstance.moveSlotItem(fromSlot, toSlot);
    res.json(result);
});

app.post('/bot/:id/inventory/equip-hand', withBot, async (req, res) => {
    const { slot } = req.body;
    if (typeof slot !== 'number') return res.status(400).json({ ok: false, error: 'invalid_slot' });
    const result = await req.botInstance.equipHand(slot);
    res.json(result);
});

app.post('/bot/:id/fishing/start', withBot, (req, res) => {
    const result = req.botInstance.startFishing();
    res.json(result);
});

app.post('/bot/:id/fishing/stop', withBot, (req, res) => {
    const result = req.botInstance.stopFishing();
    res.json(result);
});

app.post('/bot/:id/fishing/antidetect', withBot, (req, res) => {
    const { enabled } = req.body;
    req.botInstance.setFishingAntiDetect(Boolean(enabled));
    res.json({ ok: true, antiDetect: Boolean(enabled) });
});

app.get('/bot/:id/fishing/stats', withBot, (req, res) => {
    const stats = req.botInstance.getFishingStats();
    res.json(stats || { ok: false, reason: 'no_fisher' });
});

app.post('/bot/:id/self-defense', withBot, (req, res) => {
    const { enabled } = req.body;
    req.botInstance.setSelfDefense(Boolean(enabled));
    broadcast({ type: 'bot_list_update', data: botManager.listBots() });
    res.json({ ok: true, selfDefense: Boolean(enabled) });
});

app.post('/bot/:id/chat/send', withBot, (req, res) => {
    const { message } = req.body;
    req.botInstance.sendChat(message);
    res.json({ ok: true });
});

app.post('/bot/:id/chat/command', withBot, (req, res) => {
    const { command } = req.body;
    req.botInstance.sendCommand(command);
    res.json({ ok: true });
});

// === LOOK CONTROL ===

app.get('/bot/:id/look', withBot, (req, res) => {
    res.json(req.botInstance.getLook());
});

app.post('/bot/:id/look/set', withBot, async (req, res) => {
    const { yaw, pitch } = req.body;
    if (typeof yaw !== 'number' || typeof pitch !== 'number') {
        return res.status(400).json({ ok: false, error: 'invalid_yaw_pitch' });
    }
    const result = await req.botInstance.setLook(yaw, pitch);
    if (result && result.ok) {
        res.json({ ok: true, yaw, pitch });
    } else {
        res.json({ ok: false, error: result ? result.reason : 'unknown' });
    }
});

app.post('/bot/:id/look/reset', withBot, (req, res) => {
    req.botInstance.resetLook();
    res.json({ ok: true });
});

// === Dashboard ===

let cpuUsage = process.cpuUsage();

function getCpuPercent() {
    const usage = process.cpuUsage(cpuUsage);
    cpuUsage = process.cpuUsage();
    const total = (usage.user + usage.system) / 1000;
    const elapsed = process.uptime() * 1000 * os.cpus().length;
    return Math.min(100, ((total / elapsed) * 100)).toFixed(1);
}

app.get('/dashboard/system', (req, res) => {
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
        uptime: {
            system: Math.floor(os.uptime()),
            process: Math.floor(process.uptime())
        },
        platform: os.platform(),
        arch: os.arch(),
        nodeVersion: process.version,
        hostname: os.hostname(),
        cpus: os.cpus().length
    });
});

app.get('/dashboard/bots', (req, res) => {
    const bots = botManager.listBots();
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
    res.json({
        total: bots.length,
        connected,
        bots: botsDetail
    });
});

const healthHistory = {};
const MAX_HISTORY = 30;

app.get('/dashboard/analytics', (req, res) => {
    const bots = botManager.listBots();
    const connected = bots.filter(b => b.connected);
    const totalBots = bots.length;
    const totalConnected = connected.length;

    let allItems = [];
    let healths = [];
    let foods = [];
    let lowHealthBots = [];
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
                if (health < 5) {
                    lowHealthBots.push({ id: b.id, health: health.toFixed(1) });
                }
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
            if (!itemTypeMap[key]) itemTypeMap[key] = { name: item.displayName, count: 0 };
            itemTypeMap[key].count += item.count || 1;
        });

        botsData.push({
            id: b.id,
            name: b.name || b.id,
            connected: true,
            health,
            food,
            heldItem,
            following,
            fishing,
            healthHistory: healthHistory[b.id] || []
        });
    });

    bots.filter(b => !b.connected).forEach(b => {
        botsData.push({
            id: b.id,
            name: b.name || b.id,
            connected: false,
            health: null,
            food: null,
            heldItem: null,
            following: false,
            fishing: false,
            healthHistory: healthHistory[b.id] || []
        });
    });

    const avgHealth = healths.length ? (healths.reduce((a, b) => a + b, 0) / healths.length).toFixed(1) : null;
    const avgFood = foods.length ? (foods.reduce((a, b) => a + b, 0) / foods.length).toFixed(1) : null;
    const totalItems = allItems.reduce((sum, i) => sum + (i.count || 1), 0);
    const uniqueTypes = Object.keys(itemTypeMap).length;
    const sortedItems = Object.values(itemTypeMap).sort((a, b) => b.count - a.count);

    res.json({
        totalBots,
        totalConnected,
        bots: botsData,
        summary: {
            avgHealth,
            avgFood,
            lowHealthBots,
            inventory: {
                totalItems,
                uniqueTypes,
                topItems: sortedItems.slice(0, 5)
            }
        }
    });
});

app.get('/dashboard/usage', (req, res) => {
    const bots = botManager.listBots();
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
        if (b.stats) {
            totals.totalUptime += b.stats.uptime;
            totals.totalMessagesSent += b.stats.messagesSent;
            totals.totalCommands += b.stats.commandsExecuted;
            totals.totalMoves += b.stats.totalMoves;
            totals.totalJumps += b.stats.jumps;
            totals.totalDropped += b.stats.itemsDropped;
            totals.totalFish += b.stats.fishCaught;
            totals.totalChatReceived += b.stats.chatMessagesReceived;
            totals.totalReconnects += b.stats.reconnects;
        }
    });

    res.json({ bots: list, totals });
});

const httpPort = (config.server && config.server.httpPort) || 3000;
httpServer.listen(httpPort, () => {
    console.log(`HTTP+WS server on port ${httpPort}`);
});

console.log('STATIC PATH:', path.join(__dirname, 'public'));
