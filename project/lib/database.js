const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { hashPassword } = require('./auth');

function newId(prefix) {
    return `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
}

function cleanUsername(value) {
    return String(value || '').trim();
}

class JsonDatabase {
    constructor(filePath, config = {}) {
        this.filePath = filePath;
        this.config = config;
        this.data = this.load();
        this.ensureShape();
        this.ensureAdmin();
        this.save();
    }

    load() {
        if (!fs.existsSync(this.filePath)) return {};
        try {
            return JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        } catch (error) {
            throw new Error(`Cannot read database ${this.filePath}: ${error.message}`);
        }
    }

    ensureShape() {
        if (!Array.isArray(this.data.users)) this.data.users = [];
        if (!Array.isArray(this.data.bots)) this.data.bots = [];
        if (!Array.isArray(this.data.groups)) this.data.groups = [];
        if (!Array.isArray(this.data.actionLogs)) this.data.actionLogs = [];
        if (!this.data.userSettings || typeof this.data.userSettings !== 'object') this.data.userSettings = {};
        if (!this.data.globalSettings || typeof this.data.globalSettings !== 'object') this.data.globalSettings = {};
    }

    ensureAdmin() {
        if (this.data.users.some(user => user.role === 'admin')) return;
        const auth = this.config.auth || {};
        const username = cleanUsername(process.env.ADMIN_USERNAME || auth.adminUsername || 'Crestar');
        const password = process.env.ADMIN_PASSWORD || auth.adminPassword;
        if (!password || password.length < 8 || /CHANGE|REPLACE|PUT_/i.test(password)) {
            throw new Error('Admin password is missing or insecure. Set auth.adminPassword in config.json (minimum 8 characters).');
        }
        this.data.users.push({
            id: newId('usr'),
            username,
            passwordHash: hashPassword(password),
            role: 'admin',
            access: true,
            createdAt: new Date().toISOString(),
            createdBy: null
        });
    }

    save() {
        fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
        const temporary = `${this.filePath}.${process.pid}.tmp`;
        fs.writeFileSync(temporary, JSON.stringify(this.data, null, 2), { mode: 0o600 });
        fs.renameSync(temporary, this.filePath);
    }

    getUserById(id) { return this.data.users.find(user => user.id === id) || null; }
    getUserByUsername(username) {
        const normalized = cleanUsername(username).toLowerCase();
        return this.data.users.find(user => user.username.toLowerCase() === normalized) || null;
    }

    createUser(input, actorId) {
        const username = cleanUsername(input.username);
        if (username.length < 3) throw new Error('username_too_short');
        if (this.getUserByUsername(username)) throw new Error('username_taken');
        const user = {
            id: newId('usr'), username, passwordHash: hashPassword(input.password),
            role: input.role === 'admin' ? 'admin' : 'user', access: input.access !== false,
            createdAt: new Date().toISOString(), createdBy: actorId
        };
        this.data.users.push(user);
        this.logAction(actorId, 'admin.user_created', { userId: user.id });
        this.save();
        return user;
    }

    updateUser(id, input, actorId) {
        const user = this.getUserById(id);
        if (!user) return null;
        if (input.username !== undefined) {
            const username = cleanUsername(input.username);
            const duplicate = this.getUserByUsername(username);
            if (username.length < 3) throw new Error('username_too_short');
            if (duplicate && duplicate.id !== id) throw new Error('username_taken');
            user.username = username;
        }
        if (input.password) user.passwordHash = hashPassword(input.password);
        if (input.access !== undefined) user.access = Boolean(input.access);
        if (input.role !== undefined) user.role = input.role === 'admin' ? 'admin' : 'user';
        user.updatedAt = new Date().toISOString();
        this.logAction(actorId, 'admin.user_updated', { userId: id });
        this.save();
        return user;
    }

    deleteUser(id, actorId) {
        const user = this.getUserById(id);
        if (!user) return false;
        if (user.role === 'admin' && this.data.users.filter(item => item.role === 'admin').length <= 1) throw new Error('cannot_delete_last_admin');
        this.data.users = this.data.users.filter(item => item.id !== id);
        this.data.bots = this.data.bots.filter(bot => bot.userId !== id);
        this.data.groups = this.data.groups.filter(group => group.userId !== id);
        delete this.data.userSettings[id];
        this.logAction(actorId, 'admin.user_deleted', { userId: id });
        this.save();
        return true;
    }

    listBotsForUser(userId) { return this.data.bots.filter(bot => bot.userId === userId); }
    getAnyBot(id) { return this.data.bots.find(bot => bot.id === id) || null; }
    getBot(userId, id) { return this.data.bots.find(bot => bot.userId === userId && bot.id === id) || null; }
    createBot(userId, input) {
        const id = cleanUsername(input.id);
        if (!id || this.getAnyBot(id)) throw new Error('bot_id_taken');
        const bot = {
            id, userId, host: String(input.host || '').trim(), port: Number(input.port),
            username: String(input.username || '').trim(), version: String(input.version || '').trim(),
            owner: String(input.owner || '').trim(), autoStart: Boolean(input.autoStart), settings: {},
            createdAt: new Date().toISOString()
        };
        this.data.bots.push(bot); this.save(); return bot;
    }
    updateBot(userId, id, input) {
        const bot = this.getBot(userId, id); if (!bot) return null;
        const allowed = ['host', 'port', 'username', 'version', 'owner', 'autoStart', 'settings'];
        for (const key of allowed) if (input[key] !== undefined) bot[key] = key === 'port' ? Number(input[key]) : input[key];
        this.save(); return bot;
    }
    deleteBot(userId, id) {
        const before = this.data.bots.length;
        this.data.bots = this.data.bots.filter(bot => !(bot.userId === userId && bot.id === id));
        this.data.groups.forEach(group => { if (group.userId === userId) group.botIds = (group.botIds || []).filter(botId => botId !== id); });
        this.save(); return this.data.bots.length !== before;
    }

    getGroups(userId) { return this.data.groups.filter(group => group.userId === userId); }
    saveGroupsSnapshot(userId, groups) {
        const safeGroups = Array.isArray(groups) ? groups.slice(0, 100).map(group => ({
            id: String(group.id || newId('grp')), userId,
            name: String(group.name || '').trim().slice(0, 80),
            botIds: Array.isArray(group.botIds) ? group.botIds.filter(id => Boolean(this.getBot(userId, id))) : []
        })).filter(group => group.name) : [];
        this.data.groups = this.data.groups.filter(group => group.userId !== userId).concat(safeGroups);
        this.save(); return safeGroups;
    }
    getSettings(userId) { return this.data.userSettings[userId] || {}; }
    updateSettings(userId, settings) {
        this.data.userSettings[userId] = { ...this.getSettings(userId), ...(settings && typeof settings === 'object' ? settings : {}) };
        this.save(); return this.data.userSettings[userId];
    }
    logAction(userId, action, details) {
        this.data.actionLogs.unshift({ id: newId('log'), userId, action, details, createdAt: new Date().toISOString() });
        this.data.actionLogs = this.data.actionLogs.slice(0, 1000);
    }
}

module.exports = JsonDatabase;
