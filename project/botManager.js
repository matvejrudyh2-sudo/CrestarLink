// botManager.js
// Замена старого одноботового bot.js.
// Хранит карту инстансов ботов (botId -> BotInstance), каждый со своим
// mineflayer-ботом, своим конфигом, своим состоянием радара/инвентаря/брони
// и своими модулями (totem, fishing).
//
// Публичный API (module.exports) работает ВСЕГДА с конкретным botId —
// старого безпараметрового API больше нет (так договорились с пользователем).

const mineflayer = require('mineflayer');
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');
const pvp = require('mineflayer-pvp').plugin;
const path = require('path');
const fs = require('fs');

const autototem = require('./modules/autototem');
const autogear = require('./modules/autogear');
const setupRadar = require('./modules/radar');
const dropAllModule = require('./modules/dropper');
const createAutoFisher = require('./modules/autofish');

const LOOK_FILE = path.join(__dirname, 'look.json');

function loadLookConfig() {
    try {
        if (fs.existsSync(LOOK_FILE)) return JSON.parse(fs.readFileSync(LOOK_FILE, 'utf8'));
    } catch (_) {}
    return {};
}

function saveLookConfig(data) {
    try { fs.writeFileSync(LOOK_FILE, JSON.stringify(data, null, 2), 'utf8'); } catch (_) {}
}

function loadAssets(version) {
    try {
        return require('minecraft-assets')(version);
    } catch (e) {
        return null;
    }
}

let invGuiPortCounter = 3200;

// слоты экипировки в инвентаре игрока (prismarine-windows / mineflayer)
const EQUIPMENT_SLOTS = {
    helmet: 5,
    chestplate: 6,
    leggings: 7,
    boots: 8,
    offHand: 45
};

let hooks = {}; // общие хуки на server.js (с пробросом botId в каждый вызов)

// botId -> BotInstance
const instances = new Map();

class BotInstance {
    constructor(id, config) {
        this.id = id;
        this.config = config;
        this.bot = null;
        this.followMode = false;
        this.radarState = { players: [], mobs: [] };
        this.inventoryState = [];
        this.equipmentState = { helmet: null, chestplate: null, leggings: null, boots: null, offHand: null };
        this.fisher = null;
        this.selfDefense = false;
        this.reconnectTimer = null;
        this.followTimer = null;
        this._invRefreshTimer = null;
        this.destroyed = false;
        this._running = false;
        this.autoStart = config.minecraft?.autoStart ?? false;
        this.lookYaw = null;
        this.lookPitch = null;
        this._webInvApp = null;
        this.invGuiPort = null;
        this.mcAssets = null;
        this.usageStats = {
            messagesSent: 0,
            commandsExecuted: 0,
            movesForward: 0,
            movesBack: 0,
            movesLeft: 0,
            movesRight: 0,
            jumps: 0,
            itemsDropped: 0,
            fishCaught: 0,
            fishingSessions: 0,
            followToggles: 0,
            selfDefenseToggles: 0,
            reconnects: 0,
            chatMessagesReceived: 0,
            connectedAt: null
        };
    }

    log(msg) {
        console.log(`[BOT:${this.id}]`, msg);
        if (hooks && hooks.onLog) emit('onLog', this.id, msg);
    }

    formatPos(pos) {
        return `${pos.x.toFixed(1)} ${pos.y.toFixed(1)} ${pos.z.toFixed(1)}`;
    }

    _setupBotEvents(bot) {
        // автототем
        autototem(bot);

        // автоброня
        autogear(bot);

        // радар
        setupRadar(bot, (state) => {
            this.radarState = state;
            emit('onRadarUpdate', this.id, state);
        });

        // инвентарь + броня (обновление)
        const updateInventory = () => {
            this.refreshInventory();
        };

        bot.on('windowOpen', updateInventory);
        bot.on('windowClose', updateInventory);
        bot.on('inventoryUpdate', updateInventory);
        bot.once('spawn', updateInventory);

        // логирование
        bot.on('spawn', () => {
            this.log(`✓ Спавнулся в ${this.formatPos(bot.entity.position)}`);
        });

        bot.on('health', () => {
            emit('onHealth', this.id, {
                health: bot.health,
                food: bot.food,
                saturation: bot.foodSaturation
            });
            if (bot.food < 16) this.eatFood();
        });

        let lastPos = null;
        bot.on('move', () => {
            const p = bot.entity.position;
            emit('onPosition', this.id, { x: p.x, y: p.y, z: p.z });
            lastPos = p;
        });

        bot.on('chat', (username, message) => {
            this.usageStats.chatMessagesReceived++;
            emit('onChat', this.id, { username, message });
        });

        bot.on('kicked', (reason) => {
            const msg = typeof reason === 'object'
                ? (reason.text || reason.toString ? reason.toString() : JSON.stringify(reason))
                : String(reason);
            this.log(`⚠ Кикнут: ${msg}`);
        });

        bot.on('error', (err) => {
            this.log(`✗ Ошибка: ${err.message}`);
        });

        bot.on('end', () => {
            if (this.destroyed) return;
            if (!this._running) return;
            this.log('↻ Отключился, переподключение через 5с...');
            this.usageStats.reconnects++;
            this.reconnectTimer = setTimeout(() => this._connectBot(), 5000);
        });
    }

    _connectBot() {
        const cfg = this.config.minecraft;
        const compatFix = require('./patches/compat-fix');
        const bot = mineflayer.createBot({
            host: cfg.host,
            port: cfg.port,
            username: cfg.username,
            version: cfg.version,
            plugins: { compatFix }
        });
        this.bot = bot;
        this.fisher = createAutoFisher(bot, (msg) => {
            this.log(msg);
            if (msg.includes('✓ Поймана рыба')) this.usageStats.fishCaught++;
        }, this.config.ai || {});
        this.mcAssets = loadAssets(cfg.version);
        this.usageStats.connectedAt = Date.now();

        bot.loadPlugin(pathfinder);
        bot.loadPlugin(pvp);
        this._setupBotEvents(bot);
        this.followLoop();

        this._applySavedLook();

        try {
            const webInv = require('mineflayer-web-inventory');
            if (!this._webInvHttp) {
                const http = require('http');
                const express = require('express');
                const { Server } = require('socket.io');
                this._webInvHttp = http.createServer();
                this._webInvApp = express();
                this._webInvIo = new Server(this._webInvHttp);
                this.invGuiPort = invGuiPortCounter++;
            }
            // Clean up old socket.io connection handlers on reconnect
            this._webInvIo?.removeAllListeners('connection');
            const isFirstStart = !this._webInvHttp.listening;
            webInv(bot, {
                port: this.invGuiPort,
                startOnLoad: isFirstStart,
                http: this._webInvHttp,
                app: this._webInvApp,
                io: this._webInvIo
            });
            // Keep web server alive after bot disconnect
            setImmediate(() => {
                try { bot.removeListener('end', bot.webInventory?.stop); } catch (_) {}
            });
            this._webInvCreated = true;
        } catch (e) {
            this.log('web-inventory error: ' + e.message);
        }

        this._invRefreshTimer = setInterval(() => {
            if (this.bot && this.bot.inventory) this.refreshInventory();
        }, 5000);
    }

    start() {
        if (this._running) return { ok: false, reason: 'already_running' };
        this._running = true;
        this.destroyed = false;
        this._connectBot();
        this.log('▶ Запущен');
        return { ok: true };
    }

    stop() {
        if (!this._running) return { ok: false, reason: 'already_stopped' };
        this._running = false;
        this.destroyed = true;
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        if (this.followTimer) clearTimeout(this.followTimer);
        if (this._invRefreshTimer) { clearInterval(this._invRefreshTimer); this._invRefreshTimer = null; }
        if (this.fisher) this.fisher.stop();
        if (this.bot) {
            try { this.bot.quit(); } catch (e) {}
            this.bot = null;
        }
        this.destroyed = false;
        this.invGuiPort = null;
        this.log('⏹ Остановлен');
        return { ok: true };
    }

    isRunning() {
        return this._running;
    }

    // Установить флаг автостарта
    setAutoStart(enabled) {
        this.autoStart = Boolean(enabled);
    }

    updateEquipment() {
        const bot = this.bot;
        if (!bot || !bot.inventory) return;
        const slots = bot.inventory.slots;
        const assets = this.mcAssets;
        const get = (slotIdx) => {
            const it = slots[slotIdx];
            if (!it) return null;
            const obj = { name: it.name, displayName: it.displayName, count: it.count, type: it.type };
            if (assets && assets.textureContent) {
                const tc = assets.textureContent[it.name];
                if (tc) obj.texture = tc.texture;
            }
            return obj;
        };
        const heldItem = bot.heldItem;
        this.equipmentState = {
            mainHand: heldItem ? {
                name: heldItem.name,
                displayName: heldItem.displayName,
                count: heldItem.count,
                type: heldItem.type,
                slot: heldItem.slot,
                ...(assets && assets.textureContent && assets.textureContent[heldItem.name]
                    ? { texture: assets.textureContent[heldItem.name].texture } : {})
            } : null,
            helmet: get(EQUIPMENT_SLOTS.helmet),
            chestplate: get(EQUIPMENT_SLOTS.chestplate),
            leggings: get(EQUIPMENT_SLOTS.leggings),
            boots: get(EQUIPMENT_SLOTS.boots),
            offHand: get(EQUIPMENT_SLOTS.offHand)
        };
        emit('onEquipmentUpdate', this.id, this.equipmentState);
    }

    async eatFood() {
        const bot = this.bot;
        if (!bot) return;
        const food = bot.inventory.items().find(i =>
            i.name.includes('apple') ||
            i.name.includes('bread') ||
            i.name.includes('carrot') ||
            i.name.includes('potato') ||
            i.name.includes('beef') ||
            i.name.includes('pork') ||
            i.name.includes('chicken')
        );
        if (!food) return;
        try {
            await bot.equip(food, 'hand');
            await bot.consume();
        } catch {}
    }

    // ДВИЖЕНИЕ

    moveForward() { this.bot && (this.bot.setControlState('forward', true), this.usageStats.movesForward++); }
    moveBack() { this.bot && (this.bot.setControlState('back', true), this.usageStats.movesBack++); }
    moveLeft() { this.bot && (this.bot.setControlState('left', true), this.usageStats.movesLeft++); }
    moveRight() { this.bot && (this.bot.setControlState('right', true), this.usageStats.movesRight++); }
    stopMove() { this.bot && this.bot.clearControlStates(); }
    jump() {
        if (!this.bot) return;
        this.usageStats.jumps++;
        this.bot.setControlState('jump', true);
        setTimeout(() => this.bot && this.bot.setControlState('jump', false), 300);
    }

    // НАВИГАЦИЯ (идти к точке / идти к игроку)

    setFollowMode(enabled) {
        this.usageStats.followToggles++;
        this.followMode = enabled;
        if (enabled) {
        this.log('✓ Следование ВКЛ');
        } else {
            this.log('✗ Следование ВЫКЛ');
            if (this.bot && this.bot.pathfinder) {
                this.bot.pathfinder.setGoal(null);
            }
        }
    }

    followLoop() {
        if (this.destroyed) return;
        if (!this.bot) {
            this.followTimer = setTimeout(() => this.followLoop(), 1000);
            return;
        }

        if (this.followMode) {
            const ownerName = this.config.minecraft.owner;
            const player = this.bot.players[ownerName]?.entity;
            if (player) {
                const mcData = require('minecraft-data')(this.bot.version);
                const movements = new Movements(this.bot, mcData);
                movements.canDig = false;
                this.bot.pathfinder.setMovements(movements);
                this.bot.pathfinder.setGoal(new goals.GoalFollow(player, 1.5), true);
            }
        }

        this.followTimer = setTimeout(() => this.followLoop(), 800);
    }

    // Идти к игроку по имени (разовая команда, не режим следования)
    goToPlayer(username) {
        if (!this.bot || !this.bot.pathfinder) return { ok: false, reason: 'no_pathfinder' };
        const player = this.bot.players[username]?.entity;
        if (!player) return { ok: false, reason: 'player_not_found' };

        const mcData = require('minecraft-data')(this.bot.version);
        const movements = new Movements(this.bot, mcData);
        movements.canDig = false;
        this.bot.pathfinder.setMovements(movements);
        this.bot.pathfinder.setGoal(new goals.GoalFollow(player, 1.5), true);
        return { ok: true };
    }

    // Идти к произвольной точке (x, y, z)
    goToPoint(x, y, z) {
        if (!this.bot || !this.bot.pathfinder) return { ok: false, reason: 'no_pathfinder' };

        const mcData = require('minecraft-data')(this.bot.version);
        const movements = new Movements(this.bot, mcData);
        movements.canDig = false;
        this.bot.pathfinder.setMovements(movements);
        this.bot.pathfinder.setGoal(new goals.GoalNear(x, y, z, 1), true);
        return { ok: true };
    }

    // САМООБОРОНА

    setSelfDefense(enabled) {
        this.usageStats.selfDefenseToggles++;
        this.selfDefense = Boolean(enabled);
        if (!this.selfDefense) {
            this.stopFighting();
            this.log('✗ Самооборона ВЫКЛ');
        } else {
            this.log('✓ Самооборона ВКЛ');
        }
    }

    isSelfDefense() {
        return this.selfDefense;
    }

    stopFighting() {
        if (this.bot && this.bot.pvp) {
            try { this.bot.pvp.stop(); } catch (e) {}
        }
    }

    // ИНВЕНТАРЬ

    async dropAll() {
        if (!this.bot) return;
        const before = this.bot.inventory.items().length;
        await dropAllModule(this.bot);
        this.usageStats.itemsDropped += before;
        this.refreshInventory();
    }

    async dropSlot(slot) {
        if (!this.bot) return { ok: false, reason: 'no_bot' };
        const result = await dropAllModule.dropSlot(this.bot, slot);
        if (result && result.ok !== false) this.usageStats.itemsDropped++;
        this.refreshInventory();
        return result;
    }

    async dropHeldItem() {
        if (!this.bot) return { ok: false, reason: 'no_bot' };
        const result = await dropAllModule.dropHeldItem(this.bot);
        if (result && result.ok !== false) this.usageStats.itemsDropped++;
        this.refreshInventory();
        return result;
    }

    async dropArmor() {
        if (!this.bot) return { ok: false, reason: 'no_bot' };
        const armorSlots = [5, 6, 7, 8];
        let count = 0;
        for (const slot of armorSlots) {
            const item = this.bot.inventory.slots[slot];
            if (item) {
                try { await this.bot.tossStack(item); count++; } catch (e) {}
            }
        }
        this.usageStats.itemsDropped += count;
        this.refreshInventory();
        return { ok: true };
    }

    // Переместить предмет между слотами (настоящая операция в инвентаре Minecraft).
    // Если в целевом слоте уже есть предмет — происходит обмен.
    // После операции курсор всегда пуст.
    async moveSlotItem(fromSlot, toSlot) {
        if (!this.bot) return { ok: false, reason: 'no_bot' };
        const win = this.bot.currentWindow || this.bot.inventory;
        const fromItem = win.slots[fromSlot];
        if (!fromItem) return { ok: false, reason: 'empty_slot' };

        try {
            await this.bot.clickWindow(fromSlot, 0, 0); // взять из fromSlot на курсор
            await this.bot.clickWindow(toSlot, 0, 0);   // положить/обменять в toSlot
            // Если в toSlot был предмет — он теперь на курсоре, возвращаем его в fromSlot
            if (win.selectedItem) {
                await this.bot.clickWindow(fromSlot, 0, 0);
            }
            this.refreshInventory();
            return { ok: true };
        } catch (e) {
            try {
                if (win.selectedItem) {
                    await this.bot.clickWindow(fromSlot, 0, 0);
                }
            } catch (_) {}
            return { ok: false, reason: e.message };
        }
    }

    refreshInventory() {
        const bot = this.bot;
        if (!bot || !bot.inventory) return;
        const assets = this.mcAssets;
        this.inventoryState = bot.inventory.items().map(item => {
            const obj = {
                slot: item.slot,
                name: item.name,
                displayName: item.displayName,
                count: item.count,
                type: item.type,
                stackSize: item.stackSize,
                maxDurability: item.maxDurability,
                durabilityUsed: item.durabilityUsed,
                nbt: item.nbt ? true : false
            };
            try {
                let enchList = [];
                if (item.enchants && item.enchants.length) {
                    for (const e of item.enchants) {
                        const n = (e.name || e.type || e.id || '').replace('minecraft:', '');
                        if (n) enchList.push({ name: n, level: e.level || 0 });
                    }
                }
                if (!enchList.length && item.nbt) {
                    const deep = (o, d) => {
                        if (!o || d > 6) return;
                        const v = o.value || o;
                        if (Array.isArray(v)) {
                            v.forEach(el => deep(el, d + 1));
                        } else if (v && typeof v === 'object') {
                            for (const k of Object.keys(v)) {
                                const kv = v[k];
                                if (kv && kv.value) {
                                    if (kv.value && Array.isArray(kv.value)) {
                                        for (const entry of kv.value) {
                                            const ev = entry.value || entry;
                                            const id = (ev.id && ev.id.value) || ev.id || '';
                                            const lvl = (ev.lvl && ev.lvl.value) || ev.lvl || 0;
                                            if (id && lvl) {
                                                const n = String(id).replace('minecraft:', '');
                                                const l = Number(lvl);
                                                if (n && n !== '0') enchList.push({ name: n, level: l });
                                            }
                                        }
                                    }
                                }
                                deep(kv, d + 1);
                            }
                        }
                    };
                    deep(item.nbt, 0);
                }
                if (enchList.length) {
                    const seen = new Set();
                    obj.enchants = enchList.filter(e => { const k = e.name + e.level; if (seen.has(k)) return false; seen.add(k); return true; });
                }
            } catch (_) {}
            if (assets && assets.textureContent) {
                const tc = assets.textureContent[item.name];
                if (tc) obj.texture = tc.texture;
            }
            return obj;
        });
        emit('onInventoryUpdate', this.id, this.inventoryState);
        this.updateEquipment();
    }

    async equipHand(slot) {
        if (!this.bot) return { ok: false, reason: 'no_bot' };
        const win = this.bot.currentWindow || this.bot.inventory;
        const item = win.slots[slot];
        if (!item) return { ok: false, reason: 'empty_slot' };
        try {
            await this.bot.equip(item, 'hand');
            this.refreshInventory();
            return { ok: true };
        } catch (e) {
            return { ok: false, reason: e.message };
        }
    }

    getInventory() {
        return this.inventoryState;
    }

    getEquipment() {
        return this.equipmentState;
    }

    // РЫБАЛКА

    startFishing() {
        if (!this.fisher) return { ok: false, reason: 'no_bot' };
        this.fisher.start();
        this.usageStats.fishingSessions++;
        return { ok: true };
    }

    stopFishing() {
        if (!this.fisher) return { ok: false, reason: 'no_bot' };
        this.fisher.stop();
        return { ok: true };
    }

    isFishing() {
        return this.fisher ? this.fisher.isActive() : false;
    }

    setFishingAntiDetect(enabled) {
        if (this.fisher) this.fisher.setAntiDetect(Boolean(enabled));
        this.log(Boolean(enabled) ? '✓ Анти-детект рыбалки ВКЛ' : '✗ Анти-детект рыбалки ВЫКЛ');
    }

    getFishingAntiDetect() {
        return this.fisher ? this.fisher.getAntiDetect() : false;
    }

    getFishingStats() {
        if (!this.fisher) return null;
        const s = this.fisher.getStats();
        return {
            fishCaught: s.fishCaught,
            junkCaught: s.junkCaught,
            castCount: s.castCount,
            totalTimeMs: s.totalTimeMs,
            fishPerHour: s.fishPerHour,
            antiDetect: this.getFishingAntiDetect()
        };
    }

    // ЧАТ / КОМАНДЫ

    sendChat(message) {
        if (!this.bot || !message) return;
        this.bot.chat(message);
        this.usageStats.messagesSent++;
    }

    sendCommand(command) {
        if (!this.bot || !command) return;
        if (command.startsWith('/')) this.bot.chat(command);
        else this.bot.chat('/' + command);
        this.usageStats.commandsExecuted++;
    }

    getRadarState() {
        return this.radarState;
    }

    getUsageStats() {
        const stats = { ...this.usageStats };
        if (stats.connectedAt && this.bot && this.bot.entity) {
            stats.uptime = Math.floor((Date.now() - stats.connectedAt) / 1000);
        } else {
            stats.uptime = 0;
        }
        stats.totalMoves = stats.movesForward + stats.movesBack + stats.movesLeft + stats.movesRight;
        return stats;
    }

    getStatus() {
        if (!this.bot || !this.bot.entity) return null;
        const eq = this.equipmentState;
        return {
            id: this.id,
            name: this.config.minecraft.username,
            position: {
                x: this.bot.entity.position.x,
                y: this.bot.entity.position.y,
                z: this.bot.entity.position.z
            },
            health: this.bot.health,
            food: this.bot.food,
            saturation: this.bot.foodSaturation,
            heldItem: this.bot.heldItem ? this.bot.heldItem.displayName : null,
            following: this.followMode,
            fishing: this.isFishing(),
            experience: {
                level: this.bot.experience ? this.bot.experience.level : 0,
                progress: this.bot.experience ? this.bot.experience.progress : 0,
                points: this.bot.experience ? this.bot.experience.points : 0
            },
            armor: {
                helmet: eq ? eq.helmet : null,
                chestplate: eq ? eq.chestplate : null,
                leggings: eq ? eq.leggings : null,
                boots: eq ? eq.boots : null
            },
            effects: this.getEffects()
        };
    }

    getEffects() {
        if (!this.bot || !this.bot.entity) return [];
        const effects = [];
        let mcData = null;
        try { mcData = require('minecraft-data')(this.bot.version); } catch (_) {}
        const effectMap = mcData && mcData.effects ? mcData.effects : null;
        try {
            const raw = this.bot.entity.effects || this.bot.effects;
            if (raw) {
                const keys = typeof raw.keys === 'function' ? Array.from(raw.keys()) : Object.keys(raw);
                for (const key of keys) {
                    const e = raw.get ? raw.get(key) : raw[key];
                    if (!e) continue;
                    const rawId = e.id != null ? e.id : key;
                    const numId = typeof rawId === 'number' ? rawId : parseInt(rawId, 10);
                    const finalId = !isNaN(numId) ? numId : rawId;
                    let name = '';
                    if (effectMap && effectMap[finalId]) {
                        name = effectMap[finalId].displayName || effectMap[finalId].name || '';
                    }
                    if (!name && effectMap && effectMap[finalId]) {
                        name = effectMap[finalId].displayName || effectMap[finalId].name || '';
                    }
                    if (!name) {
                        name = e.displayName || e.name || '';
                    }
                    if (!name && e.effect) {
                        if (typeof e.effect === 'string') name = e.effect;
                        else if (e.effect.displayName) name = e.effect.displayName;
                        else if (e.effect.name) name = e.effect.name;
                    }
                    effects.push({
                        id: finalId,
                        name: name,
                        amplifier: e.amplifier != null ? e.amplifier : 0,
                        duration: e.duration != null ? e.duration : 0
                    });
                }
            }
        } catch (_) {}
        return effects;
    }

    destroy() {
        this.destroyed = true;
        this._running = false;
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        if (this.followTimer) clearTimeout(this.followTimer);
        if (this._invRefreshTimer) { clearInterval(this._invRefreshTimer); this._invRefreshTimer = null; }
        if (this.fisher) this.fisher.stop();
        if (this.bot) {
            try { this.bot.quit(); } catch (e) {}
        }
    }

    // LOOK CONTROL

    async _applyLook(yawDeg, pitchDeg) {
        if (!this.bot || !this.bot || !this.bot.entity) return { ok: false, reason: 'no_entity' };
        try {
            await this.bot.look(yawDeg * 0.0174533, pitchDeg * -0.0174533, true);
            return { ok: true };
        } catch (e) {
            return { ok: false, reason: e.message };
        }
    }

    async setLook(yawDeg, pitchDeg) {
        this.lookYaw = yawDeg;
        this.lookPitch = pitchDeg;
        const result = await this._applyLook(yawDeg, pitchDeg);
        if (result && result.ok) {
            const all = loadLookConfig();
            all[this.id] = { yaw: yawDeg, pitch: pitchDeg };
            saveLookConfig(all);
            this.log('✓ Взгляд установлен: yaw=' + yawDeg.toFixed(2) + ' pitch=' + pitchDeg.toFixed(2));
        }
        return result;
    }

    _applySavedLook() {
        if (this.lookYaw == null || this.lookPitch == null) return;
        let attempts = 0;
        const tryApply = () => {
            if (this.destroyed || !this._running) return;
            if (this.bot && this.bot.entity) {
                this._applyLook(this.lookYaw, this.lookPitch);
                this.log('✓ Взгляд восстановлен: yaw=' + this.lookYaw + ' pitch=' + this.lookPitch);
            } else if (attempts < 20) {
                attempts++;
                setTimeout(tryApply, 1000);
            }
        };
        setTimeout(tryApply, 1000);
    }

    getLook() {
        return { yaw: this.lookYaw, pitch: this.lookPitch };
    }

    getCurrentYaw() {
        return this.bot && this.bot.entity ? this.bot.entity.yaw : null;
    }

    resetLook() {
        this.lookYaw = null;
        this.lookPitch = null;
        const all = loadLookConfig();
        delete all[this.id];
        saveLookConfig(all);
        this.log('✗ Взгляд сброшен');
    }
}

function emit(hookName, botId, data) {
    if (hooks && hooks[hookName]) hooks[hookName](botId, data);
}

// ПУБЛИЧНЫЙ API

// Инициализация модуля хуками от server.js. Вызывается один раз при старте.
function init(userHooks) {
    hooks = userHooks || {};
}

// Создать нового бота с собственным конфигом minecraft: { host, port, username, version, owner, autoStart? }
// Бот НЕ запускается автоматически — нужно вызвать instance.start()
function createBotInstance(botId, minecraftConfig) {
    if (instances.has(botId)) {
        throw new Error(`Bot with id "${botId}" already exists`);
    }
    const rawConfig = fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8').replace(/^\uFEFF/, '');
    const globalCfg = JSON.parse(rawConfig);
    const instance = new BotInstance(botId, { minecraft: minecraftConfig, ai: globalCfg.ai || {} });
    const lookCfg = loadLookConfig();
    if (lookCfg[botId]) {
        instance.lookYaw = lookCfg[botId].yaw;
        instance.lookPitch = lookCfg[botId].pitch;
    }
    instances.set(botId, instance);
    return { id: botId, name: minecraftConfig.username, running: false, autoStart: instance.autoStart };
}

function removeBotInstance(botId) {
    const instance = instances.get(botId);
    if (!instance) return false;
    instance.destroy();
    instances.delete(botId);
    return true;
}

function getInstance(botId) {
    return instances.get(botId);
}

function listBots() {
    return Array.from(instances.values()).map(inst => ({
        id: inst.id,
        name: inst.config.minecraft.username,
        host: inst.config.minecraft.host,
        port: inst.config.minecraft.port,
        connected: !!(inst.bot && inst.bot.entity),
        running: inst.isRunning(),
        autoStart: inst.autoStart,
        invGuiPort: inst.invGuiPort
    }));
}

module.exports = {
    init,
    createBotInstance,
    removeBotInstance,
    getInstance,
    listBots
};


