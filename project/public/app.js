const apiBase = '';

const ACTIVE_BOT_STORAGE_KEY = 'crestarlink_activeBotId';
function getSavedActiveBotId() {
    try { return localStorage.getItem(ACTIVE_BOT_STORAGE_KEY); } catch (_) { return null; }
}
function saveActiveBotId(id) {
    try { localStorage.setItem(ACTIVE_BOT_STORAGE_KEY, id || ''); } catch (_) {}
}

let activeBotId = getSavedActiveBotId() || null;
let knownBots = [];

function layoutKey() {
    return activeBotId ? `crestarlink_layout_${activeBotId}` : null;
}

function saveLayout() {
    const key = layoutKey();
    if (!key) return;
    const layout = {};

    document.querySelectorAll('.tab-panel').forEach(panel => {
        const tabId = panel.id;
        const cards = [...panel.querySelectorAll('.card[data-card]')];
        const order = cards.map(c => c.dataset.card);
        if (order.length) layout[tabId] = { order };
    });

    layout.collapsed = {};
    document.querySelectorAll('.card-body.collapsed').forEach(body => {
        const card = body.closest('.card');
        if (card && card.dataset.card) layout.collapsed[card.dataset.card] = true;
    });

    const activeTab = document.querySelector('.nav-tab.active');
    if (activeTab) layout.activeTab = activeTab.dataset.tab;



    try { localStorage.setItem(key, JSON.stringify(layout)); } catch (_) {}
}

function restoreLayout() {
    const key = layoutKey();
    if (!key) return;
    let layout;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        layout = JSON.parse(raw);
    } catch (_) { return; }

    Object.keys(layout).forEach(tabId => {
        if (tabId === 'collapsed' || tabId === 'activeTab') return;
        const panel = document.getElementById(tabId);
        if (!panel) return;
        const data = layout[tabId];
        if (!data || !data.order) return;
        const cards = data.order.map(id => panel.querySelector(`.card[data-card="${id}"]`)).filter(Boolean);
        cards.forEach(card => panel.appendChild(card));
    });

    if (layout.collapsed) {
        document.querySelectorAll('.card[data-card]').forEach(card => {
            const cardId = card.dataset.card;
            if (layout.collapsed[cardId]) {
                const body = card.querySelector('.card-body');
                const toggle = card.querySelector('.card-toggle');
                if (body && toggle) {
                    body.classList.add('collapsed');
                    toggle.textContent = '+';
                }
            }
        });
    }

    if (layout.activeTab) {
        const btn = document.querySelector(`.nav-tab[data-tab="${layout.activeTab}"]`);
        if (btn) btn.click();
    }


}

const wsStatusEl = document.getElementById('wsStatus');
const botStatusEl = document.getElementById('botStatus');
const subtitleText = document.getElementById('subtitleText');

const hpValue = document.getElementById('hpValue');
const foodValue = document.getElementById('foodValue');
const posValue = document.getElementById('posValue');
const itemValue = document.getElementById('itemValue');
const followValue = document.getElementById('followValue');
const fishValue = document.getElementById('fishValue');
const sdValue = document.getElementById('sdValue');

const playersList = document.getElementById('playersList');
const minimapCanvas = document.getElementById('minimapCanvas');
const btnExpandMap = document.getElementById('btnExpandMap');

let lastRadarData = null;
let perBotRadar = {}; // botId -> radar data for group mode

const inventoryGrid = document.getElementById('inventoryGrid');

const eqMainHand = document.getElementById('eqMainHand');
const eqOffHand = document.getElementById('eqOffHand');
const eqHelmet = document.getElementById('eqHelmet');
const eqChestplate = document.getElementById('eqChestplate');
const eqLeggings = document.getElementById('eqLeggings');
const eqBoots = document.getElementById('eqBoots');

const logBox = document.getElementById('logBox');
const chatBox = document.getElementById('chatBox');

const btnForward = document.getElementById('btnForward');
const btnBack = document.getElementById('btnBack');
const btnLeft = document.getElementById('btnLeft');
const btnRight = document.getElementById('btnRight');
const btnJump = document.getElementById('btnJump');
const btnStop = document.getElementById('btnStop');

const modeFollow = document.getElementById('modeFollow');
const modeFishing = document.getElementById('modeFishing');
const modeSelfDefense = document.getElementById('modeSelfDefense');
const modeFollowState = document.getElementById('modeFollowState');
const modeFishingState = document.getElementById('modeFishingState');
const modeSelfDefenseState = document.getElementById('modeSelfDefenseState');
const fishingAntiDetect = document.getElementById('fishingAntiDetect');
const fsFish = document.getElementById('fsFish');
const fsCasts = document.getElementById('fsCasts');
const fsTime = document.getElementById('fsTime');
const fsRate = document.getElementById('fsRate');
const fsChat = document.getElementById('fsChat');
const fsBreaks = document.getElementById('fsBreaks');
const fishingStatsEl = document.getElementById('fishingStats');
const btnDropAll = document.getElementById('btnDropAll');
const btnDropHeld = document.getElementById('btnDropHeld');

const navPlayerInput = document.getElementById('navPlayerInput');
const btnGoToPlayer = document.getElementById('btnGoToPlayer');
const navX = document.getElementById('navX');
const navY = document.getElementById('navY');
const navZ = document.getElementById('navZ');
const btnGoToPoint = document.getElementById('btnGoToPoint');

const chatInput = document.getElementById('chatInput');
const cmdInput = document.getElementById('cmdInput');
const btnSendChat = document.getElementById('btnSendChat');
const btnSendCmd = document.getElementById('btnSendCmd');

const botSelect = document.getElementById('botSelect');
const btnAddBot = document.getElementById('btnAddBot');
const btnStartBot = document.getElementById('btnStartBot');
const btnStopBot = document.getElementById('btnStopBot');
const chkAutoStart = document.getElementById('chkAutoStart');
const chkGroupMode = document.getElementById('chkGroupMode');

const addBotModal = document.getElementById('addBotModal');
const newBotId = document.getElementById('newBotId');
const newBotHost = document.getElementById('newBotHost');
const newBotPort = document.getElementById('newBotPort');
const newBotUsername = document.getElementById('newBotUsername');
const newBotVersion = document.getElementById('newBotVersion');
const newBotOwner = document.getElementById('newBotOwner');
const btnCancelAddBot = document.getElementById('btnCancelAddBot');
const btnConfirmAddBot = document.getElementById('btnConfirmAddBot');
const btnCloseAddModal = document.getElementById('btnCloseAddModal');

const btnDeleteBot = document.getElementById('btnDeleteBot');
const deleteBotModal = document.getElementById('deleteBotModal');
const btnConfirmDeleteBot = document.getElementById('btnConfirmDeleteBot');
const btnCancelDeleteBot = document.getElementById('btnCancelDeleteBot');
const btnCloseDeleteModal = document.getElementById('btnCloseDeleteModal');
const deleteBotText = document.getElementById('deleteBotText');

const sidebar = document.getElementById('sidebar');

const navTabs = document.querySelectorAll('.nav-tab');
const tabPanels = {
    dashboard: document.getElementById('tab-dashboard'),
    control: document.getElementById('tab-control'),
    modes: document.getElementById('tab-modes'),
    radar: document.getElementById('tab-radar'),
    inventory: document.getElementById('tab-inventory'),
    chat: document.getElementById('tab-chat'),
    groups: document.getElementById('tab-groups'),
    settings: document.getElementById('tab-settings')
};

navTabs.forEach(btn => {
    btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        navTabs.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        Object.keys(tabPanels).forEach(key => {
            tabPanels[key].classList.toggle('active', key === tab);
        });
        saveLayout();
    });
});



// ===== COMPACT MODE =====

const appEl = document.getElementById('app');
const compactToggle = document.getElementById('compactToggle');
const compactModeSetting = document.getElementById('compactModeSetting');

let compactMode = false;
try { compactMode = localStorage.getItem('crestarlink_compact') === 'true'; } catch (_) {}
applyCompact(compactMode);

compactToggle.addEventListener('click', () => {
    compactMode = !compactMode;
    applyCompact(compactMode);
});

compactModeSetting.addEventListener('change', () => {
    compactMode = compactModeSetting.checked;
    applyCompact(compactMode);
});

function applyCompact(enabled) {
    appEl.classList.toggle('compact', enabled);
    compactModeSetting.checked = enabled;
    try { localStorage.setItem('crestarlink_compact', enabled); } catch (_) {}
}

// ===== CARD COLLAPSE =====

document.querySelectorAll('.card-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
        const targetId = btn.dataset.target;
        const body = document.getElementById(targetId);
        if (!body) return;
        const collapsed = body.classList.toggle('collapsed');
        btn.textContent = collapsed ? '+' : '−';

        if (collapsed && autoCollapseSetting.checked) {
            const siblings = body.closest('.tab-panel');
            if (siblings) {
                siblings.querySelectorAll('.card-body.collapsed').forEach(b => {
                    if (b !== body) {
                        b.classList.remove('collapsed');
                        const toggle = b.closest('.card')?.querySelector('.card-toggle');
                        if (toggle) toggle.textContent = '−';
                    }
                });
            }
        }
        saveLayout();
    });
});

// ===== COMETS =====

function createComet() {
    const container = document.getElementById('cometContainer');
    if (!container) return;
    const comet = document.createElement('div');
    comet.className = 'comet';
    comet.style.top = Math.random() * 60 + '%';
    comet.style.left = Math.random() * 40 + 60 + '%';
    comet.style.animationDuration = (2 + Math.random() * 2) + 's';
    comet.style.animationDelay = '0s';
    comet.style.width = (80 + Math.random() * 80) + 'px';
    container.appendChild(comet);
    setTimeout(() => comet.remove(), 4000);
}

function scheduleComet() {
    createComet();
    const delay = 15000 + Math.random() * 20000;
    setTimeout(scheduleComet, delay);
}

setTimeout(() => {
    createComet();
    scheduleComet();
}, 3000);

// ===== LOG =====

const CHAT_EMOJIS = ['🎮', '🐱', '🌟', '⚡', '🔥', '💎', '🌈', '🎯', '🚀', '🦊', '🐉', '⭐', '💫', '🎨', '🍀', '🏆', '✨', '🛡️', '⚔️', '🧊'];

function hashEmoji(username) {
    let hash = 0;
    for (let i = 0; i < username.length; i++) {
        hash = ((hash << 5) - hash) + username.charCodeAt(i);
        hash |= 0;
    }
    return CHAT_EMOJIS[Math.abs(hash) % CHAT_EMOJIS.length];
}

function hashColor(username) {
    const colors = ['#00f0ff', '#b026ff', '#ff2d55', '#00ff88', '#ff6b35', '#ffd700', '#ff69b4', '#7cfc00'];
    let hash = 0;
    for (let i = 0; i < username.length; i++) {
        hash = ((hash << 5) - hash) + username.charCodeAt(i);
        hash |= 0;
    }
    return colors[Math.abs(hash) % colors.length];
}

let chatMsgCount = 0;
let logMsgCount = 0;
const MAX_LOG_HISTORY = 200;
const STORAGE_CHAT = 'crestarlink_chatLog';
const STORAGE_LOG = 'crestarlink_logLog';

function saveToStorage(key, data) {
    try {
        const trimmed = data.slice(-MAX_LOG_HISTORY);
        localStorage.setItem(key, JSON.stringify(trimmed));
    } catch (e) {}
}

function loadFromStorage(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
}

function restoreLogLog() {
    const entries = loadFromStorage(STORAGE_LOG);
    logMsgCount = entries.length;
    document.getElementById('logMsgCount').textContent = logMsgCount;
    entries.forEach(entry => {
        const div = document.createElement('div');
        div.className = 'log-line';
        const time = document.createElement('span');
        time.className = 'log-time';
        time.textContent = entry.t;
        div.appendChild(time);
        const msg = document.createElement('span');
        msg.className = 'log-text';
        msg.textContent = entry.m;
        div.appendChild(msg);
        logBox.appendChild(div);
    });
    logBox.scrollTop = logBox.scrollHeight;
}

function restoreChatLog() {
    const entries = loadFromStorage(STORAGE_CHAT);
    chatMsgCount = entries.length;
    document.getElementById('chatMsgCount').textContent = chatMsgCount;
    entries.forEach(entry => {
        const div = document.createElement('div');
        div.className = 'chat-line';
        const emoji = document.createElement('span');
        emoji.className = 'chat-emoji';
        emoji.textContent = hashEmoji(entry.u);
        div.appendChild(emoji);
        const userSpan = document.createElement('span');
        userSpan.className = 'chat-user';
        userSpan.textContent = entry.u;
        userSpan.style.color = hashColor(entry.u);
        div.appendChild(userSpan);
        const msgSpan = document.createElement('span');
        msgSpan.className = 'chat-msg';
        msgSpan.textContent = entry.m;
        div.appendChild(msgSpan);
        chatBox.appendChild(div);
    });
    chatBox.scrollTop = chatBox.scrollHeight;
}

function logLine(text) {
    const div = document.createElement('div');
    div.className = 'log-line';
    const time = document.createElement('span');
    time.className = 'log-time';
    const timeStr = new Date().toLocaleTimeString();
    time.textContent = timeStr;
    div.appendChild(time);
    const msg = document.createElement('span');
    msg.className = 'log-text';
    msg.textContent = text;
    div.appendChild(msg);
    logBox.appendChild(div);
    logBox.scrollTop = logBox.scrollHeight;
    logMsgCount++;
    document.getElementById('logMsgCount').textContent = logMsgCount;

    const entries = loadFromStorage(STORAGE_LOG);
    entries.push({ t: timeStr, m: text });
    saveToStorage(STORAGE_LOG, entries);
}

function chatLine(username, message) {
    const div = document.createElement('div');
    div.className = 'chat-line';

    const emoji = document.createElement('span');
    emoji.className = 'chat-emoji';
    emoji.textContent = hashEmoji(username);
    div.appendChild(emoji);

    const userSpan = document.createElement('span');
    userSpan.className = 'chat-user';
    userSpan.textContent = username;
    userSpan.style.color = hashColor(username);
    div.appendChild(userSpan);

    const msgSpan = document.createElement('span');
    msgSpan.className = 'chat-msg';
    msgSpan.textContent = message;
    div.appendChild(msgSpan);

    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
    chatMsgCount++;
    document.getElementById('chatMsgCount').textContent = chatMsgCount;

    const entries = loadFromStorage(STORAGE_CHAT);
    entries.push({ u: username, m: message });
    saveToStorage(STORAGE_CHAT, entries);

    logLine('Чат | ' + username + ': ' + message);
}

// ===== CHAT TAB SWITCHING =====

document.querySelectorAll('.chat-tab').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.chat-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const mode = btn.dataset.chatTab;
        const main = document.getElementById('chatMain');
        main.className = 'chat-main';
        if (mode === 'chat') main.classList.add('mode-chat');
        else if (mode === 'log') main.classList.add('mode-log');
        else main.classList.add('mode-both');
    });
});

// ===== API helpers =====

async function post(path, body) {
    try {
        const res = await fetch(apiBase + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : '{}'
        });
        return await res.json();
    } catch (e) {
        logLine('Ошибка запроса: ' + e.message);
        return null;
    }
}

async function get(path) {
    try {
        const res = await fetch(apiBase + path);
        return await res.json();
    } catch (e) {
        logLine('Ошибка запроса: ' + e.message);
        return null;
    }
}

async function del(path) {
    try {
        const res = await fetch(apiBase + path, { method: 'DELETE' });
        return await res.json();
    } catch (e) {
        logLine('Ошибка запроса: ' + e.message);
        return null;
    }
}

function botPath(suffix) {
    if (!activeBotId) return null;
    return `/bot/${encodeURIComponent(activeBotId)}${suffix}`;
}

async function botPost(suffix, body) {
    const p = botPath(suffix);
    if (!p) { logLine('Нет активного бота'); return null; }
    return post(p, body);
}

async function botGet(suffix) {
    const p = botPath(suffix);
    if (!p) return null;
    return get(p);
}

// ===== BOT SELECT =====

function renderBotSelect() {
    botSelect.innerHTML = '';
    knownBots.forEach(b => {
        const opt = document.createElement('option');
        opt.value = b.id;
        opt.textContent = `${b.name} (${b.id})${b.connected ? '' : ' · подключение...'}`;
        botSelect.appendChild(opt);
    });
    if (activeBotId && knownBots.some(b => b.id === activeBotId)) {
        botSelect.value = activeBotId;
        saveActiveBotId(activeBotId);
    } else if (knownBots.length > 0) {
        activeBotId = knownBots[0].id;
        botSelect.value = activeBotId;
        saveActiveBotId(activeBotId);
    } else {
        activeBotId = null;
        saveActiveBotId(null);
    }
    const activeBot = knownBots.find(b => b.id === activeBotId);
    if (activeBot) {
        chkAutoStart.checked = activeBot.autoStart == true;
    }
    updateSubtitle();
}

function updateSubtitle() {
    const b = knownBots.find(x => x.id === activeBotId);
    subtitleText.textContent = b
        ? `${b.host}:${b.port} · бот "${b.id}"`
        : 'нет подключённых ботов';
}

botSelect.addEventListener('change', () => {
    activeBotId = botSelect.value;
    saveActiveBotId(activeBotId);
    updateSubtitle();
    resetPanelValues();
    loadInitial();
});

async function refreshBotList() {
    const list = await get('/bot/list');
    if (list) {
        knownBots = list;
        renderBotSelect();
    }
}

function resetPanelValues() {
    hpValue.textContent = '-';
    foodValue.textContent = '-';
    posValue.textContent = '-';
    itemValue.textContent = '-';
    followValue.textContent = '-';
    fishValue.textContent = '-';
    sdValue.textContent = '-';
    playersList.innerHTML = '';
    renderInventory([]);
    renderEquipment({});
    currentArmorEquipment = {};
}

// ===== START / STOP / AUTOSTART =====

btnStartBot.onclick = async () => {
    const result = await botPost('/start');
    if (result) logLine('Бот запускается...');
};

btnStopBot.onclick = async () => {
    const result = await botPost('/stop');
    if (result) logLine('Бот остановлен');
};

chkAutoStart.addEventListener('change', async () => {
    await botPost('/autostart', { enabled: chkAutoStart.checked });
});

// ===== ADD BOT MODAL =====

btnAddBot.onclick = () => {
    newBotId.value = '';
    newBotHost.value = '';
    newBotPort.value = '';
    newBotUsername.value = '';
    newBotVersion.value = '';
    newBotOwner.value = '';
    document.getElementById('newBotAutoStart').checked = false;
    addBotModal.classList.add('open');
};

btnCancelAddBot.onclick = () => {
    addBotModal.classList.remove('open');
};

btnConfirmAddBot.onclick = async () => {
    const payload = {
        id: newBotId.value.trim(),
        host: newBotHost.value.trim(),
        port: Number(newBotPort.value),
        username: newBotUsername.value.trim(),
        version: newBotVersion.value.trim(),
        owner: newBotOwner.value.trim(),
        autoStart: document.getElementById('newBotAutoStart').checked
    };
    if (!payload.id || !payload.host || !payload.port || !payload.username || !payload.version) {
        logLine('⚠ Заполните все обязательные поля для нового бота');
        return;
    }
    if (knownBots.some(b => b.id === payload.id)) {
        logLine('⚠ Бот с ID "' + payload.id + '" уже существует');
        return;
    }
    btnConfirmAddBot.disabled = true;
    btnConfirmAddBot.textContent = '⏳ Создание...';
    const result = await post('/bot/create', payload);
    if (result && result.ok) {
        addBotModal.classList.remove('open');
        await refreshBotList();
        activeBotId = payload.id;
        saveActiveBotId(activeBotId);
        renderBotSelect();
        resetPanelValues();
        loadInitial();
        logLine('✅ Бот "' + payload.id + '" создан');
    } else {
        logLine('⚠ Не удалось создать бота: ' + (result && result.error ? result.error : 'unknown_error'));
    }
    btnConfirmAddBot.disabled = false;
    btnConfirmAddBot.textContent = '➕ Создать бота';
};

// ===== ADD BOT MODAL CLOSE HANDLERS =====

btnCloseAddModal.onclick = () => {
    addBotModal.classList.remove('open');
};
addBotModal.addEventListener('click', (e) => {
    if (e.target === addBotModal) addBotModal.classList.remove('open');
});
newBotId.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        newBotHost.focus();
    }
});

// ===== DELETE BOT =====

btnDeleteBot.onclick = () => {
    if (!activeBotId) {
        logLine('⚠ Нет активного бота для удаления');
        return;
    }
    const bot = knownBots.find(b => b.id === activeBotId);
    const name = bot ? bot.name : activeBotId;
    deleteBotText.textContent = `Вы уверены, что хотите удалить бота "${name}" (${activeBotId})?`;
    deleteBotModal.classList.add('open');
};

btnConfirmDeleteBot.onclick = async () => {
    if (!activeBotId) return;
    btnConfirmDeleteBot.disabled = true;
    btnConfirmDeleteBot.textContent = '⏳ Удаление...';
    const result = await del('/bot/' + encodeURIComponent(activeBotId));
    if (result && result.ok) {
        deleteBotModal.classList.remove('open');
        logLine('✅ Бот "' + activeBotId + '" удалён');
        activeBotId = null;
        saveActiveBotId(null);
        await refreshBotList();
        resetPanelValues();
        if (knownBots.length > 0) {
            activeBotId = knownBots[0].id;
            saveActiveBotId(activeBotId);
            renderBotSelect();
            loadInitial();
        } else {
            renderBotSelect();
        }
    } else {
        logLine('⚠ Не удалось удалить бота: ' + (result && result.error ? result.error : 'unknown_error'));
    }
    btnConfirmDeleteBot.disabled = false;
    btnConfirmDeleteBot.textContent = '🗑 Удалить';
};

btnCancelDeleteBot.onclick = () => {
    deleteBotModal.classList.remove('open');
};
btnCloseDeleteModal.onclick = () => {
    deleteBotModal.classList.remove('open');
};
deleteBotModal.addEventListener('click', (e) => {
    if (e.target === deleteBotModal) deleteBotModal.classList.remove('open');
});

// ===== MOVEMENT =====

btnForward.onclick = () => botPost('/move/forward');
btnBack.onclick = () => botPost('/move/back');
btnLeft.onclick = () => botPost('/move/left');
btnRight.onclick = () => botPost('/move/right');
btnJump.onclick = () => botPost('/move/jump');
btnStop.onclick = () => botPost('/move/stop');

// ===== MODES TAB =====

function setModeState(id, enabled) {
    const stateEl = document.getElementById(id + 'State');
    if (stateEl) stateEl.textContent = enabled ? 'Вкл' : 'Выкл';
}

function modeToggleHandler(checkbox, stateLabelId, endpoint, makeBody) {
    checkbox.addEventListener('change', async () => {
        const enabled = checkbox.checked;
        if (!activeBotId) {
            checkbox.checked = !enabled;
            logLine('⚠ Нет активного бота');
            return;
        }
        const result = await botPost(endpoint, makeBody ? makeBody(enabled) : { enabled });
        if (result && result.ok) {
            setModeState(stateLabelId, enabled);
            logLine((enabled ? '✓ Включён' : '✗ Выключен') + ' режим: ' + stateLabelId.replace('mode', ''));
        } else {
            checkbox.checked = !enabled;
            logLine('⚠ Ошибка переключения режима');
        }
    });
}

modeToggleHandler(modeFollow, 'modeFollow', '/mode/follow', (enabled) => ({ enabled }));
modeToggleHandler(modeFishing, 'modeFishing', '/fishing/start', () => ({}), () => {
    // special: fishing uses start/stop endpoints
});
modeFishing.addEventListener('change', async () => {
    const enabled = modeFishing.checked;
    if (!activeBotId) { modeFishing.checked = !enabled; return; }
    const endpoint = enabled ? '/fishing/start' : '/fishing/stop';
    const result = await botPost(endpoint, {});
    if (result && result.ok) {
        setModeState('modeFishing', enabled);
        logLine((enabled ? '✓ Включена' : '✗ Выключена') + ' рыбалка');
    } else {
        modeFishing.checked = !enabled;
    }
});
modeToggleHandler(modeSelfDefense, 'modeSelfDefense', '/self-defense', (enabled) => ({ enabled }));

// ===== FISHING ANTI-DETECT & STATS =====

fishingAntiDetect.addEventListener('change', async () => {
    const enabled = fishingAntiDetect.checked;
    if (!activeBotId) { fishingAntiDetect.checked = !enabled; return; }
    const result = await botPost('/fishing/antidetect', { enabled });
    if (!result || !result.ok) fishingAntiDetect.checked = !enabled;
});

let fishingStatsInterval = null;

async function refreshFishingStats() {
    if (!activeBotId) {
        fishingStatsEl.style.display = 'none';
        return;
    }
    fishingStatsEl.style.display = 'block';
    const data = await botGet('/fishing/stats');
    if (!data) return;
    fsFish.textContent = data.fishCaught || 0;
    fsCasts.textContent = data.castCount || 0;
    const sec = Math.floor((data.totalTimeMs || 0) / 1000);
    fsTime.textContent = sec >= 3600
        ? Math.floor(sec / 3600) + 'ч ' + Math.floor((sec % 3600) / 60) + 'м'
        : sec >= 60 ? Math.floor(sec / 60) + 'м ' + (sec % 60) + 'с'
        : sec + 'с';
    fsRate.textContent = data.fishPerHour || 0;
    fsChat.textContent = data.chatResponses || 0;
    fsBreaks.textContent = data.rodBreaks || 0;
    fishingAntiDetect.checked = !!data.antiDetect;
}

function startFishingStatsPolling() {
    stopFishingStatsPolling();
    refreshFishingStats();
    fishingStatsInterval = setInterval(refreshFishingStats, 3000);
}

function stopFishingStatsPolling() {
    if (fishingStatsInterval) {
        clearInterval(fishingStatsInterval);
        fishingStatsInterval = null;
    }
}

modeFishing.addEventListener('change', () => {
    const label = document.getElementById('modeFishingState');
    if (label) label.textContent = modeFishing.checked ? 'Работает' : 'Выключена';
});

function refreshModesState() {
    const hasBot = !!activeBotId;
    document.querySelectorAll('.mode-card input[type="checkbox"]').forEach(cb => {
        cb.disabled = !hasBot;
    });
    if (!hasBot) { fishingStatsEl.style.display = 'none'; return; }
    botGet('/status').then(status => {
        if (!status) return;
        modeFollow.checked = !!status.following;
        setModeState('modeFollow', status.following);
        modeFishing.checked = !!status.fishing;
        setModeState('modeFishing', status.fishing);
        if (status.selfDefense !== undefined) {
            modeSelfDefense.checked = !!status.selfDefense;
            setModeState('modeSelfDefense', status.selfDefense);
        }
    });
    botGet('/fishing/stats').then(data => {
        if (!data) return;
        fishingAntiDetect.checked = !!data.antiDetect;
        fishingStatsEl.style.display = 'block';
        refreshFishingStats();
    });
}

// Patch loadInitial to start fishing stats polling
const _origLoadInit = loadInitial;
loadInitial = async function() {
    dragFromSlot = null;
    clearDragOverStates();
    await _origLoadInit.call(this);
    refreshModesState();
    startFishingStatsPolling();
    startPsPolling();
};

// ===== LOOK CONTROL =====

const lookYaw = document.getElementById('lookYaw');
const lookPitch = document.getElementById('lookPitch');
const lookYawVal = document.getElementById('lookYawVal');
const lookPitchVal = document.getElementById('lookPitchVal');
const btnSetLook = document.getElementById('btnSetLook');
const btnResetLook = document.getElementById('btnResetLook');

function syncLookSliders() {
    lookYawVal.value = lookYaw.value;
    lookPitchVal.value = lookPitch.value;
}

lookYaw.addEventListener('input', syncLookSliders);
lookPitch.addEventListener('input', syncLookSliders);
lookYawVal.addEventListener('input', () => { lookYaw.value = lookYawVal.value; });
lookPitchVal.addEventListener('input', () => { lookPitch.value = lookPitchVal.value; });

btnSetLook.addEventListener('click', async () => {
    if (!activeBotId) { logLine('⚠ Нет активного бота'); return; }
    const yaw = parseFloat(lookYaw.value);
    const pitch = parseFloat(lookPitch.value);
    btnSetLook.disabled = true;
    btnSetLook.textContent = '⏳';
    const result = await botPost('/look/set', { yaw, pitch });
    if (result && result.ok) {
        logLine('✓ Взгляд установлен: yaw=' + yaw + ' pitch=' + pitch);
    } else {
        logLine('⚠ Ошибка: ' + (result && result.error ? result.error : 'бот не подключён'));
    }
    btnSetLook.disabled = false;
    btnSetLook.textContent = 'Применить';
});

btnResetLook.addEventListener('click', async () => {
    if (!activeBotId) { logLine('⚠ Нет активного бота'); return; }
    const result = await botPost('/look/reset');
    if (result && result.ok) {
        logLine('✗ Взгляд сброшен');
    } else {
        logLine('⚠ Не удалось сбросить взгляд');
    }
});

function refreshLookControl() {
    if (!activeBotId || !lookYaw) return;
    botGet('/look').then(data => {
        if (!data) return;
        if (data.yaw != null && data.pitch != null && !isNaN(data.yaw) && !isNaN(data.pitch)) {
            lookYaw.value = data.yaw;
            lookPitch.value = data.pitch;
            syncLookSliders();
        }
    });
}

// Patch loadInitial
const _origLoad = loadInitial;
loadInitial = async function() {
    dragFromSlot = null;
    clearDragOverStates();
    await _origLoad.call(this);
    refreshModesState();
    startFishingStatsPolling();
    startPsPolling();
    refreshLookControl();
};

// ===== NAVIGATION =====

btnGoToPlayer.onclick = () => {
    const username = navPlayerInput.value.trim();
    if (!username) return;
    botPost('/nav/goto-player', { username });
};

btnGoToPoint.onclick = () => {
    const x = parseFloat(navX.value);
    const y = parseFloat(navY.value);
    const z = parseFloat(navZ.value);
    if ([x, y, z].some(v => Number.isNaN(v))) {
        logLine('Введите корректные координаты X, Y, Z');
        return;
    }
    botPost('/nav/goto-point', { x, y, z });
};

// ===== INVENTORY =====



btnDropAll.onclick = () => botPost('/inventory/drop');
btnDropHeld.onclick = () => botPost('/inventory/dropHeld');

// ===== CHAT =====

btnSendChat.onclick = () => {
    const msg = chatInput.value.trim();
    if (!msg) return;
    botPost('/chat/send', { message: msg });
    chatInput.value = '';
};

btnSendCmd.onclick = () => {
    const cmd = cmdInput.value.trim();
    if (!cmd) return;
    botPost('/chat/command', { command: cmd });
    cmdInput.value = '';
};

chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btnSendChat.click();
});

cmdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btnSendCmd.click();
});



// ===== FULLSCREEN MINIMAP =====

const fullscreenOverlay = document.createElement('div');
fullscreenOverlay.id = 'fullscreenMapOverlay';
const fullscreenCanvas = document.createElement('canvas');
const closeMapBtn = document.createElement('button');
closeMapBtn.className = 'close-map-btn';
closeMapBtn.textContent = '✕';
closeMapBtn.onclick = () => fullscreenOverlay.classList.remove('open');
fullscreenOverlay.appendChild(fullscreenCanvas);
fullscreenOverlay.appendChild(closeMapBtn);
document.body.appendChild(fullscreenOverlay);

fullscreenOverlay.addEventListener('click', (e) => {
    if (e.target === fullscreenOverlay) fullscreenOverlay.classList.remove('open');
});

function resizeFullscreenMap() {
    const maxW = window.innerWidth * 0.92;
    const maxH = window.innerHeight * 0.82;
    const size = Math.min(maxW, maxH, 700);
    fullscreenCanvas.width = size;
    fullscreenCanvas.height = size;
    fullscreenCanvas.style.width = size + 'px';
    fullscreenCanvas.style.height = size + 'px';
    if (fullscreenOverlay.classList.contains('open') && lastRadarData) {
        drawMinimapOnCanvas(fullscreenCanvas, lastRadarData);
    }
}

window.addEventListener('resize', resizeFullscreenMap);

btnExpandMap.addEventListener('click', () => {
    fullscreenOverlay.classList.add('open');
    resizeFullscreenMap();
});

function drawMinimapOnCanvas(canvas, radar) {
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const centerX = size / 2;
    const centerY = size / 2;
    const scale = (size / 2) / radar.radarRange;

    ctx.fillStyle = '#0a0a1a';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
    ctx.lineWidth = 0.5;
    const gridLines = 8;
    for (let i = 0; i <= gridLines; i++) {
        const pos = (i / gridLines) * size;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(size, pos);
        ctx.stroke();
    }

    ctx.shadowColor = '#00ff88';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#00ff88';
    ctx.beginPath();
    ctx.arc(centerX, centerY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY - 10);
    ctx.lineTo(centerX - 4, centerY + 3);
    ctx.lineTo(centerX, centerY - 2);
    ctx.lineTo(centerX + 4, centerY + 3);
    ctx.closePath();
    ctx.stroke();

    radar.players.forEach(p => {
        const x = centerX + p.minimap.relX * scale;
        const y = centerY + p.minimap.relZ * scale;

        let color;
        if (p.minimap.distance < 10) color = '#ff2d55';
        else if (p.minimap.distance < 30) color = '#ff6b35';
        else color = '#00f0ff';

        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = color;
        ctx.font = '11px "Exo 2", monospace';
        ctx.fillText(p.name.substring(0, 10), x + 7, y - 4);
    });

    ctx.fillStyle = 'rgba(0, 240, 255, 0.4)';
    ctx.font = '10px "Orbitron", monospace';
    ctx.fillText('RNG: ' + radar.radarRange + 'm', 8, 16);
}

// ===== WEBSOCKET =====

let ws = null;

function connectWS() {
    const loc = window.location;
    const protocol = loc.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${loc.host}`;

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        wsStatusEl.textContent = 'WS: online';
        wsStatusEl.style.borderColor = 'var(--neon-green)';
        wsStatusEl.style.color = 'var(--neon-green)';
        logLine('WebSocket подключен');
    };

    ws.onclose = () => {
        wsStatusEl.textContent = 'WS: offline';
        wsStatusEl.style.borderColor = 'var(--neon-pink)';
        wsStatusEl.style.color = 'var(--neon-pink)';
        logLine('WebSocket отключен, переподключение...');
        setTimeout(connectWS, 2000);
    };

    ws.onerror = () => {
        logLine('Ошибка WebSocket');
    };

    ws.onmessage = (event) => {
        try {
            const msg = JSON.parse(event.data);
            handleWSMessage(msg);
        } catch {}
    };
}

function handleWSMessage(msg) {
    if (msg.type === 'bot_list_update') {
        knownBots = msg.data;
        renderBotSelect();
        return;
    }

    if (msg.botId && msg.botId !== activeBotId) return;

    switch (msg.type) {
        case 'bot_health':
            if (msg.data.health != null) {
                hpValue.textContent = msg.data.health.toFixed(1);
                foodValue.textContent = msg.data.food.toFixed(1);
            }
            break;
        case 'bot_position':
            posValue.textContent =
                `${msg.data.x.toFixed(1)}, ${msg.data.y.toFixed(1)}, ${msg.data.z.toFixed(1)}`;
            setBotOnline();
            break;
        case 'radar_navigation_update':
            updateRadar(msg.data);
            break;
        case 'chat_message':
            chatLine(msg.data.username, msg.data.message);
            break;
        case 'log':
            logLine(msg.data.text);
            break;
        case 'bot_status':
            applyStatus(msg.data);
            refreshPlayerStatus();
            break;
        case 'bot_inventory_update':
            renderInventory(msg.data);
            break;
        case 'bot_equipment_update':
            renderEquipment(msg.data);
            currentArmorEquipment = msg.data;
            break;
    }
}

function setBotOnline() {
    botStatusEl.textContent = 'Bot: online';
    botStatusEl.style.borderColor = 'var(--neon-green)';
    botStatusEl.style.color = 'var(--neon-green)';
}

function applyStatus(status) {
    if (!status) return;
    if (status.health != null) {
        hpValue.textContent = status.health.toFixed(1);
        foodValue.textContent = status.food.toFixed(1);
    }
    if (status.position) {
        posValue.textContent =
            `${status.position.x.toFixed(1)}, ${status.position.y.toFixed(1)}, ${status.position.z.toFixed(1)}`;
    }
    if (status.heldItem) {
        itemValue.textContent = status.heldItem;
    }
    followValue.textContent = status.following ? 'включено' : 'выключено';
    fishValue.textContent = status.fishing ? 'включена' : 'выключена';
    sdValue.textContent = status.selfDefense ? 'включена' : 'выключена';
    setBotOnline();
}

function updateRadar(radar) {
    // Store per-bot radar
    if (activeBotId) perBotRadar[activeBotId] = radar;

    // In group mode, combine radar from all bots
    const botIds = getGroupModeBotIds();
    if (groupModeActive && botIds.length > 1) {
        const combined = { players: [], radarRange: 64 };
        const seen = new Set();
        for (const bid of botIds) {
            const r = perBotRadar[bid];
            if (!r || !r.players) continue;
            r.players.forEach(p => {
                const key = p.name || p.username;
                if (!seen.has(key)) { seen.add(key); combined.players.push({...p, _bot: bid}); }
            });
            if (r.radarRange) combined.radarRange = Math.max(combined.radarRange, r.radarRange);
        }
        lastRadarData = combined;
        radar = combined;
    } else {
        lastRadarData = radar;
    }

    playersList.innerHTML = '';

    radar.players.forEach(p => {
        const li = document.createElement('li');
        const left = document.createElement('span');
        left.className = 'name';
        left.textContent = p.name;
        const right = document.createElement('span');
        right.className = 'meta';
        const botTag = p._bot ? ` [${p._bot}]` : '';
        right.textContent = `${p.distance}м · ${p.direction} · Y:${p.dy}${botTag}`;
        li.appendChild(left);
        li.appendChild(right);
        playersList.appendChild(li);
    });

    drawMinimapOnCanvas(minimapCanvas, radar);

    if (fullscreenOverlay.classList.contains('open')) {
        drawMinimapOnCanvas(fullscreenCanvas, radar);
    }
}

// ===== EQUIPMENT =====

const EQUIPMENT_DATA = [
    { el: eqMainHand, key: 'mainHand', label: 'Правая' },
    { el: eqOffHand, key: 'offHand', label: 'Off-hand' },
    { el: eqHelmet, key: 'helmet', label: 'Шлем' },
    { el: eqChestplate, key: 'chestplate', label: 'Нагрудник' },
    { el: eqLeggings, key: 'leggings', label: 'Поножи' },
    { el: eqBoots, key: 'boots', label: 'Ботинки' }
];

function renderEquipment(equipment) {
    EQUIPMENT_DATA.forEach(({ el, key, label }) => {
        setEqSlot(el, equipment[key], label);
    });
}

function setEqSlot(el, item, fallbackLabel) {
    el.innerHTML = '';
    el.classList.remove('filled');
    el.title = fallbackLabel;

    if (!item) {
        const span = document.createElement('span');
        span.textContent = fallbackLabel;
        el.appendChild(span);
        return;
    }

    el.classList.add('filled');
    el.title = item.displayName + (item.count > 1 ? ' x' + item.count : '');
    el.dataset.name = item.name;

    if (item.texture) {
        const img = document.createElement('img');
        img.src = item.texture;
        img.className = 'eq-icon';
        img.draggable = false;
        el.appendChild(img);
    }

    const labelSpan = document.createElement('span');
    labelSpan.className = 'eq-label';
    labelSpan.textContent = item.displayName.length > 12 ? item.displayName.slice(0, 11) + '..' : item.displayName;
    el.appendChild(labelSpan);

    if (item.count > 1) {
        const countSpan = document.createElement('span');
        countSpan.className = 'eq-count';
        countSpan.textContent = item.count;
        el.appendChild(countSpan);
    }

    if (item.maxDurability && item.durabilityUsed != null) {
        const duraPercent = ((item.maxDurability - item.durabilityUsed) / item.maxDurability) * 100;
        const duraBar = document.createElement('div');
        duraBar.className = 'eq-dura-bar';
        const duraFill = document.createElement('div');
        duraFill.className = 'eq-dura-fill';
        duraFill.style.width = duraPercent + '%';
        duraBar.appendChild(duraFill);
        el.appendChild(duraBar);
    }
}

// ===== INVENTORY =====

let currentInventoryItems = [];
let dragFromSlot = null;
let tooltipEl = null;

function createTooltip() {
    if (tooltipEl) return;
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'inv-tooltip';
    tooltipEl.style.display = 'none';
    document.body.appendChild(tooltipEl);
}

const ENCH_LEVELS = ['','I','II','III','IV','V','VI','VII','VIII','IX','X'];

function cleanEnchName(raw) {
    if (!raw) return '';
    let n = raw.replace('minecraft:', '').replace(/_/g, ' ');
    return n.charAt(0).toUpperCase() + n.slice(1);
}

function showTooltip(slotEl, item) {
    if (!tooltipEl) createTooltip();
    let html = '<div class="inv-tt-name">' + item.displayName + '</div>';
    if (item.count > 1) {
        html += '<div class="inv-tt-count">Кол-во: ' + item.count + ' / ' + (item.stackSize || 64) + '</div>';
    }
    if (item.maxDurability && item.durabilityUsed != null) {
        const left = item.maxDurability - item.durabilityUsed;
        html += '<div class="inv-tt-dura">Прочность: ' + left + ' / ' + item.maxDurability + '</div>';
    }
    if (item.enchants && item.enchants.length > 0) {
        html += '<div class="inv-tt-enchants">';
        item.enchants.forEach(e => {
            const lvl = ENCH_LEVELS[Math.min(e.level, 10)] || e.level;
            html += '<div class="inv-tt-enchant">' + cleanEnchName(e.name) + ' ' + lvl + '</div>';
        });
        html += '</div>';
    }
    html += '<div class="inv-tt-slot">Слот: ' + item.slot + '</div>';
    if (item.texture) {
        html = '<div class="inv-tt-header"><img src="' + item.texture + '" class="inv-tt-icon"/>' + html + '</div>';
    } else {
        html = '<div class="inv-tt-header"><div class="inv-tt-noicon">?</div>' + html + '</div>';
    }
    tooltipEl.innerHTML = html;
    tooltipEl.style.display = 'block';
    const rect = slotEl.getBoundingClientRect();
    let left = rect.right + 8;
    let top = rect.top;
    if (left + 180 > window.innerWidth) left = rect.left - 188;
    if (top + 120 > window.innerHeight) top = window.innerHeight - 130;
    tooltipEl.style.left = left + 'px';
    tooltipEl.style.top = top + 'px';
}

function hideTooltip() {
    if (tooltipEl) tooltipEl.style.display = 'none';
}

function renderInventory(items) {
    currentInventoryItems = items;

    inventoryGrid.innerHTML = '';
    const totalSlots = 36;

    let baseOffset = 0;
    if (items.length > 0) {
        const minSlot = Math.min(...items.map(i => i.slot));
        if (minSlot >= 9) baseOffset = 9;
    }

    const bySlot = {};
    items.forEach(i => {
        bySlot[i.slot - baseOffset] = i;
    });

    for (let i = 0; i < totalSlots; i++) {
        const slotDiv = document.createElement('div');
        slotDiv.className = 'inventory-slot';
        if (i >= 27) slotDiv.classList.add('hotbar-slot');

        const item = bySlot[i];
        slotDiv.dataset.slot = item ? String(item.slot) : String(i + baseOffset);

        const slotNum = document.createElement('span');
        slotNum.className = 'slot-num';
        slotNum.textContent = i;
        slotDiv.appendChild(slotNum);

        if (item) {
            slotDiv.classList.add('filled');
            slotDiv.title = item.displayName;
            slotDiv.dataset.name = item.name;

            if (item.texture) {
                const img = document.createElement('img');
                img.src = item.texture;
                img.className = 'inv-icon';
                img.draggable = false;
                slotDiv.appendChild(img);
            } else {
                const short = item.displayName.slice(0, 3).toUpperCase();
                const fallback = document.createElement('span');
                fallback.className = 'inv-fallback';
                fallback.textContent = short;
                slotDiv.appendChild(fallback);
            }

            if (item.count > 1) {
                const countSpan = document.createElement('span');
                countSpan.className = 'inv-count';
                countSpan.textContent = item.count;
                slotDiv.appendChild(countSpan);
            }

            if (item.maxDurability && item.durabilityUsed != null) {
                const duraPercent = ((item.maxDurability - item.durabilityUsed) / item.maxDurability) * 100;
                let duraClass = 'inv-dura-bar';
                if (duraPercent < 25) duraClass += ' dura-low';
                else if (duraPercent < 50) duraClass += ' dura-med';
                const duraBar = document.createElement('div');
                duraBar.className = duraClass;
                const duraFill = document.createElement('div');
                duraFill.className = 'inv-dura-fill';
                duraFill.style.width = duraPercent + '%';
                duraBar.appendChild(duraFill);
                slotDiv.appendChild(duraBar);
            }

            slotDiv.addEventListener('mouseenter', () => showTooltip(slotDiv, item));
            slotDiv.addEventListener('mouseleave', hideTooltip);
            slotDiv.addEventListener('mousemove', () => {
                if (tooltipEl && tooltipEl.style.display !== 'none') {
                    const rect = slotDiv.getBoundingClientRect();
                    let left = rect.right + 8;
                    let top = rect.top;
                    if (left + 180 > window.innerWidth) left = rect.left - 188;
                    if (top + 120 > window.innerHeight) top = window.innerHeight - 130;
                    tooltipEl.style.left = left + 'px';
                    tooltipEl.style.top = top + 'px';
                }
            });

            slotDiv.draggable = true;
        } else {
            slotDiv.draggable = false;
            slotDiv.textContent = '';
        }

        attachSlotDnD(slotDiv);
        inventoryGrid.appendChild(slotDiv);
    }

    renderItemList(items);
}

function renderItemList(items) {
    const listEl = document.getElementById('invItemList');
    const countEl = document.getElementById('invItemCount');
    if (!listEl) return;

    listEl.innerHTML = '';
    const sorted = [...items].sort((a, b) => a.slot - b.slot);
    countEl.textContent = sorted.length;

    sorted.forEach(item => {
        const row = document.createElement('div');
        row.className = 'inv-list-item';

        const slotSpan = document.createElement('span');
        slotSpan.className = 'inv-list-slot';
        slotSpan.textContent = '[' + item.slot + ']';
        row.appendChild(slotSpan);

        if (item.texture) {
            const img = document.createElement('img');
            img.src = item.texture;
            img.className = 'inv-list-icon';
            img.draggable = false;
            row.appendChild(img);
        } else {
            const fb = document.createElement('span');
            fb.className = 'inv-list-icon-fb';
            fb.textContent = item.displayName.slice(0, 2).toUpperCase();
            row.appendChild(fb);
        }

        const nameSpan = document.createElement('span');
        nameSpan.className = 'inv-list-name';
        nameSpan.textContent = item.displayName;
        row.appendChild(nameSpan);

        if (item.count > 1) {
            const countSpan = document.createElement('span');
            countSpan.className = 'inv-list-count-badge';
            countSpan.textContent = 'x' + item.count;
            row.appendChild(countSpan);
        }

        if (item.maxDurability && item.durabilityUsed != null) {
            const pct = ((item.maxDurability - item.durabilityUsed) / item.maxDurability) * 100;
            const dura = document.createElement('div');
            dura.className = 'inv-list-dura';
            const fill = document.createElement('div');
            fill.className = 'inv-list-dura-fill';
            fill.style.width = pct + '%';
            fill.style.background = pct < 25 ? 'var(--neon-pink)' : pct < 50 ? 'var(--neon-orange)' : 'var(--neon-green)';
            dura.appendChild(fill);
            row.appendChild(dura);
        }

        listEl.appendChild(row);
    });
}

function attachSlotDnD(slotDiv) {
    slotDiv.addEventListener('dragstart', (e) => {
        const slot = Number(slotDiv.dataset.slot);
        if (!slotDiv.classList.contains('filled')) {
            e.preventDefault();
            return;
        }
        dragFromSlot = slot;
        slotDiv.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(slot));
    });

    slotDiv.addEventListener('dragend', () => {
        slotDiv.classList.remove('dragging');
        dragFromSlot = null;
        clearDragOverStates();
    });

    slotDiv.addEventListener('dragover', (e) => {
        e.preventDefault();
        slotDiv.classList.add('drag-over');
    });

    slotDiv.addEventListener('dragleave', () => {
        slotDiv.classList.remove('drag-over');
    });

    slotDiv.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        slotDiv.classList.remove('drag-over');
        const toSlot = Number(slotDiv.dataset.slot);

        if (dragFromSlot != null && dragFromSlot !== toSlot) {
            const fromItem = currentInventoryItems.find(i => i.slot === dragFromSlot);
            const toItem = currentInventoryItems.find(i => i.slot === toSlot);
            if (fromItem) fromItem.slot = toSlot;
            if (toItem) toItem.slot = dragFromSlot;
            renderInventory(currentInventoryItems);
            botPost('/inventory/move', { fromSlot: dragFromSlot, toSlot });
        }

        dragFromSlot = null;
        clearDragOverStates();
    });
}

function clearDragOverStates() {
    document.querySelectorAll('.inventory-slot.drag-over').forEach(el => {
        el.classList.remove('drag-over');
    });
    document.querySelectorAll('.equipment-slot.drag-over').forEach(el => {
        el.classList.remove('drag-over');
    });
}

function setupEquipmentDnD() {
    document.querySelectorAll('.equipment-slot').forEach(slot => {
        slot.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            slot.classList.add('drag-over');
        });
        slot.addEventListener('dragleave', () => {
            slot.classList.remove('drag-over');
        });
        slot.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            slot.classList.remove('drag-over');
            const targetSlot = parseInt(slot.dataset.slot);

            if (dragFromSlot == null || dragFromSlot === targetSlot) {
                dragFromSlot = null;
                return;
            }

            if (targetSlot === -1) {
                botPost('/inventory/equip-hand', { slot: dragFromSlot });
            } else {
                botPost('/inventory/move', { fromSlot: dragFromSlot, toSlot: targetSlot });
            }
            dragFromSlot = null;
        });
        slot.addEventListener('dragstart', (e) => {
            if (!slot.classList.contains('filled')) {
                e.preventDefault();
                return;
            }
            const slotVal = parseInt(slot.dataset.slot);
            if (slotVal === -1) {
                const heldItem = currentArmorEquipment.mainHand;
                if (heldItem && (heldItem.slot != null)) {
                    dragFromSlot = heldItem.slot;
                } else {
                    e.preventDefault();
                    return;
                }
            } else {
                dragFromSlot = slotVal;
            }
            slot.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(dragFromSlot));
        });
        slot.addEventListener('dragend', () => {
            slot.classList.remove('dragging');
            dragFromSlot = null;
            clearDragOverStates();
        });
    });
}

inventoryGrid.addEventListener('dragover', (e) => e.preventDefault());

document.addEventListener('dragover', (e) => {
    e.preventDefault();
});
// ===== DOCUMENT DROP HANDLER =====

let currentArmorEquipment = {};

document.addEventListener('drop', (e) => {
    if (dragFromSlot == null) return;

    const inInvGrid = e.composedPath ? e.composedPath().includes(inventoryGrid) : false;
    const onEquip = e.composedPath ? e.composedPath().some(el => el.classList && el.classList.contains('equipment-slot')) : false;
    const droppedInside = inInvGrid || onEquip;

    if (!droppedInside) {
        const isArmorSlot = (dragFromSlot >= 5 && dragFromSlot <= 8) || dragFromSlot === 45;
        if (isArmorSlot) {
            const emptySlot = findEmptyInventorySlot();
            if (emptySlot != null) {
                botPost('/inventory/move', { fromSlot: dragFromSlot, toSlot: emptySlot });
                logLine('Предмет снят в слот ' + emptySlot);
            } else {
                botPost('/inventory/dropSlot', { slot: dragFromSlot });
                logLine('Нет пустых слотов — предмет выброшен');
            }
        } else if (dragFromSlot === -1) {
            const heldItemData = currentArmorEquipment.mainHand;
            if (heldItemData && (heldItemData.slot != null)) {
                const emptySlot = findEmptyInventorySlot();
                if (emptySlot != null) {
                    botPost('/inventory/move', { fromSlot: heldItemData.slot, toSlot: emptySlot });
                } else {
                    botPost('/inventory/dropSlot', { slot: heldItemData.slot });
                }
            }
        } else {
            botPost('/inventory/dropSlot', { slot: dragFromSlot });
        }
        dragFromSlot = null;
        clearDragOverStates();
    }
});

function findEmptyInventorySlot() {
    const occupied = new Set(currentInventoryItems.map(i => i.slot));
    for (let s = 9; s <= 35; s++) {
        if (!occupied.has(s)) return s;
    }
    for (let s = 0; s <= 8; s++) {
        if (!occupied.has(s)) return s;
    }
    for (let s = 36; s <= 44; s++) {
        if (!occupied.has(s)) return s;
    }
    return null;
}

// ===== PLAYER STATUS =====

const psLevel = document.getElementById('psLevel');
const psXpFill = document.getElementById('psXpFill');
const psXpText = document.getElementById('psXpText');
const psXpSegments = document.getElementById('psXpSegments');
const psStatHp = document.getElementById('psStatHp');
const psStatFood = document.getElementById('psStatFood');
const psStatArmor = document.getElementById('psStatArmor');
const psStatLevel = document.getElementById('psStatLevel');

document.querySelectorAll('.ps-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.ps-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.ps-panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        const panel = document.getElementById('ps-' + tab.dataset.psTab);
        if (panel) panel.classList.add('active');
    });
});

function buildXpSegments() {
    if (!psXpSegments) return;
    psXpSegments.innerHTML = '';
    for (let i = 0; i < 18; i++) {
        const seg = document.createElement('div');
        seg.className = 'ps-xp-seg';
        psXpSegments.appendChild(seg);
    }
}
buildXpSegments();

let psInterval = null;

const ARMOR_MAP = {
    helmet: { icon: '⛑', slot: 'psArmorHelmet' },
    chestplate: { icon: '🛡', slot: 'psArmorChest' },
    leggings: { icon: '👖', slot: 'psArmorLegs' },
    boots: { icon: '🥾', slot: 'psArmorBoots' }
};

const EFFECT_RU = {
    'speed': 'Скорость', 'slowness': 'Замедление', 'haste': 'Спешка', 'mining_fatigue': 'Усталость',
    'strength': 'Сила', 'instant_health': 'Мгн. здоровье', 'instant_damage': 'Мгн. урон',
    'jump_boost': 'Прыгучесть', 'nausea': 'Тошнота', 'regeneration': 'Регенерация',
    'resistance': 'Сопротивление', 'fire_resistance': 'Огнестойкость', 'water_breathing': 'Подводное дыхание',
    'invisibility': 'Невидимость', 'blindness': 'Слепота', 'night_vision': 'Ночное зрение',
    'hunger': 'Голод', 'weakness': 'Слабость', 'poison': 'Отравление', 'wither': 'Иссушение',
    'health_boost': 'Здоровье', 'absorption': 'Поглощение', 'saturation': 'Насыщение',
    'glowing': 'Свечение', 'levitation': 'Левитация', 'luck': 'Удача', 'unluck': 'Неудача',
    'slow_falling': 'Медл. падение', 'conduit_power': 'Сила моря', 'dolphins_grace': 'Грация дельфина',
    'bad_omen': 'Дурное знамение', 'hero_of_the_village': 'Герой деревни', 'darkness': 'Тьма'
};

const EFFECT_ICONS = {
    1: '⬆', 2: '⬇', 3: '⛏', 4: '🪓', 5: '💪',
    6: '❤', 7: '💔', 8: '🦘', 9: '🤢', 10: '🛡',
    11: '🛡', 12: '🔥', 13: '🌊', 14: '👻', 15: '👁',
    16: '👀', 17: '🍖', 18: '🦾', 19: '☠', 20: '💀',
    21: '❤', 22: '🛡', 23: '🌟', 24: '✨', 25: '⚡',
    26: '🍀', 27: '☘', 28: '🪶', 29: '🔮', 30: '🐬',
    31: '🌑', 32: '🏆', 33: '🌌'
};



let lastEffects = {};
let lastFetchTime = 0;
let effectsTimer = null;

function formatDuration(ticks) {
    const sec = Math.max(0, Math.floor((ticks || 0) / 20));
    if (sec <= 0) return '0с';
    if (sec >= 3600) return Math.floor(sec / 3600) + 'ч ' + Math.floor((sec % 3600) / 60) + 'м';
    if (sec >= 60) return Math.floor(sec / 60) + 'м ' + (sec % 60) + 'с';
    return sec + 'с';
}

function refreshPlayerStatus() {
    if (!activeBotId || !psLevel) { if (psLevel) psLevel.textContent = '—'; return; }
    botGet('/status').then(status => {
        if (!status) { if (psLevel) psLevel.textContent = '—'; return; }
        const xp = status.experience || {};
        const level = xp.level != null ? xp.level : '—';
        psLevel.textContent = level;
        if (psStatLevel) psStatLevel.textContent = level;
        const progress = xp.progress != null ? xp.progress : 0;
        const pct = Math.min(100, Math.round(progress * 100));
        psXpFill.style.width = pct + '%';
        psXpText.textContent = Math.round(progress * 100) + ' / 100';
        if (psStatHp) psStatHp.textContent = status.health != null ? status.health.toFixed(1) : '—';
        if (psStatFood) psStatFood.textContent = status.food != null ? status.food.toFixed(1) : '—';
        if (psStatLevel) psStatLevel.textContent = level;

        // Armor
        const armor = status.armor || {};
        for (const [key, info] of Object.entries(ARMOR_MAP)) {
            const el = document.getElementById(info.slot);
            if (!el) continue;
            const piece = armor[key];
            if (piece && piece.displayName) {
                el.innerHTML = '<span class="ps-armor-icon">' + info.icon + '</span><span class="ps-armor-name">' + piece.displayName + '</span>';
            } else {
                el.innerHTML = '<span class="ps-armor-placeholder">' + info.icon + ' ' + (key === 'helmet' ? 'Шлем' : key === 'chestplate' ? 'Нагрудник' : key === 'leggings' ? 'Поножи' : 'Ботинки') + '</span>';
            }
        }

        // Effects
        const effectsEl = document.getElementById('psEffectsList');
        if (!effectsEl) return;
        const eff = status.effects || [];
        lastFetchTime = Date.now();
        lastEffects = {};
        eff.forEach(e => { lastEffects[e.id != null ? e.id : Object.keys(lastEffects).length] = e; });
    }).catch(() => { if (psLevel) psLevel.textContent = '—'; });
}

function renderEffects() {
    const effectsEl = document.getElementById('psEffectsList');
    if (!effectsEl) return;
    const ids = Object.keys(lastEffects);
    if (ids.length === 0) {
        effectsEl.innerHTML = '<div class="ps-no-effects">No active effects</div>';
        return;
    }
    const elapsed = (Date.now() - lastFetchTime) / 1000;
    effectsEl.innerHTML = '';
    ids.forEach(key => {
        const e = lastEffects[key];
        const remainingTicks = Math.max(0, (e.duration || 0) - Math.round(elapsed * 20));
        if (remainingTicks <= 0 && e.duration > 0) return;
        const row = document.createElement('div');
        row.className = 'ps-effect-row';
        let name = e.name || '';
        if (!name) { name = 'Effect ' + e.id; }
        else {
            let key = name.replace('minecraft:', '');
            key = key.replace(/([a-z])([A-Z])/g, '$1_$2');
            key = key.replace(/[\s_-]+/g, '_').toLowerCase().trim();
            if (EFFECT_RU[key]) name = EFFECT_RU[key];
            name = name.replace(/[_]+/g, ' ');
        }
        const amp = e.amplifier > 0 ? ' ' + ['I','II','III','IV','V','VI','VII','VIII','IX','X'][Math.min(e.amplifier, 9)] : '';
        const timeStr = e.duration > 0 ? formatDuration(remainingTicks) : '∞';
        row.innerHTML = '<span class="ps-eff-name">' + name + amp + '</span><span class="ps-eff-time">' + timeStr + '</span>';
        effectsEl.appendChild(row);
    });
    if (effectsEl.children.length === 0) {
        effectsEl.innerHTML = '<div class="ps-no-effects">No active effects</div>';
    }
}

function startPsPolling() {
    if (psInterval) clearInterval(psInterval);
    if (effectsTimer) clearInterval(effectsTimer);
    refreshPlayerStatus();
    psInterval = setInterval(refreshPlayerStatus, 3000);
    effectsTimer = setInterval(renderEffects, 500);
}

function stopPsPolling() {
    if (psInterval) { clearInterval(psInterval); psInterval = null; }
    if (effectsTimer) { clearInterval(effectsTimer); effectsTimer = null; }
}

// Hook into resetPanelValues
const _origReset = resetPanelValues;
resetPanelValues = function() {
    _origReset.call(this);
    if (psLevel) psLevel.textContent = '—';
    if (psXpFill) psXpFill.style.width = '0%';
    if (psXpText) psXpText.textContent = '0 / 0';
};

// ===== LOAD INITIAL =====

async function loadInitial() {
    if (!activeBotId) return;

    const status = await botGet('/status');
    if (status) applyStatus(status);

    const inv = await botGet('/inventory');
    if (inv) { renderInventory(inv); }

    const equipment = await botGet('/equipment');
    if (equipment) { renderEquipment(equipment); currentArmorEquipment = equipment; }

    const radar = await botGet('/radar');
    if (radar) updateRadar(radar);

    restoreLayout();
}

connectWS();
refreshBotList().then(() => { loadInitial(); });

// ===== DASHBOARD =====

const cpuBar = document.getElementById('cpuBar');
const cpuVal = document.getElementById('cpuVal');
const ramBar = document.getElementById('ramBar');
const ramVal = document.getElementById('ramVal');
const heapBar = document.getElementById('heapBar');
const heapVal = document.getElementById('heapVal');
const siPlatform = document.getElementById('siPlatform');
const siCpus = document.getElementById('siCpus');
const siNode = document.getElementById('siNode');
const siUptime = document.getElementById('siUptime');

const dbsTotal = document.getElementById('dbsTotal');
const dbsOnline = document.getElementById('dbsOnline');
const dbsOffline = document.getElementById('dbsOffline');
const dashBotsList = document.getElementById('dashBotsList');

const gtaDays = document.getElementById('gtaDays');
const gtaHours = document.getElementById('gtaHours');
const gtaMins = document.getElementById('gtaMins');
const gtaSecs = document.getElementById('gtaSecs');
const gtaDateLabel = document.getElementById('gtaDateLabel');

function getGta6Target() {
    const now = new Date();
    const target = new Date(now.getFullYear(), 10, 19, 0, 0, 0, 0);
    if (target <= now) { target.setFullYear(now.getFullYear() + 1); }
    return target;
}

let GTA6_DATE = getGta6Target();
gtaDateLabel.textContent = GTA6_DATE.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

let dashboardInterval = null;

function formatUptime(seconds) {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return d + 'д ' + h + 'ч';
    if (h > 0) return h + 'ч ' + m + 'м';
    return m + 'м';
}

async function refreshDashboardSystem() {
    const data = await get('/dashboard/system');
    if (!data) return;
    cpuVal.textContent = data.cpu + '%';
    cpuBar.style.width = data.cpu + '%';
    ramVal.textContent = data.memory.percent + '%';
    ramBar.style.width = data.memory.percent + '%';
    heapVal.textContent = data.processMemory.rss + ' MB';
    const heapPercent = Math.min(100, (parseFloat(data.processMemory.rss) / (parseFloat(data.memory.total) * 1024)) * 100).toFixed(1);
    heapBar.style.width = heapPercent + '%';
    siPlatform.textContent = data.platform + ' ' + data.arch;
    siCpus.textContent = data.cpus;
    siNode.textContent = data.nodeVersion;
    siUptime.textContent = formatUptime(data.uptime.system);
}

async function refreshDashboardBots() {
    const data = await get('/dashboard/bots');
    if (!data) return;
    dbsTotal.textContent = data.total;
    dbsOnline.textContent = data.connected;
    dbsOffline.textContent = data.total - data.connected;

    dashBotsList.innerHTML = '';
    data.bots.forEach(bot => {
        const div = document.createElement('div');
        div.className = 'dash-bot-card';
        const statusDot = document.createElement('span');
        statusDot.className = 'dbc-status ' + (bot.connected ? 'online' : 'offline');
        const nameSpan = document.createElement('span');
        nameSpan.className = 'dbc-name';
        nameSpan.textContent = bot.id;
        const infoSpan = document.createElement('span');
        infoSpan.className = 'dbc-info';
        if (bot.connected && bot.health != null) {
            infoSpan.textContent = 'HP:' + bot.health + ' | ' + bot.host + ':' + bot.port;
        } else {
            infoSpan.textContent = bot.host + ':' + bot.port;
        }
        div.appendChild(statusDot);
        div.appendChild(nameSpan);
        div.appendChild(infoSpan);
        dashBotsList.appendChild(div);
    });
}

function updateGtaCountdown() {
    const now = new Date();
    let diff = GTA6_DATE - now;
    if (diff < 0) {
        gtaDays.textContent = '--';
        gtaHours.textContent = '--';
        gtaMins.textContent = '--';
        gtaSecs.textContent = '--';
        GTA6_DATE = getGta6Target();
        gtaDateLabel.textContent = GTA6_DATE.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
        return;
    }
    const days = Math.floor(diff / 86400000);
    diff -= days * 86400000;
    const hours = Math.floor(diff / 3600000);
    diff -= hours * 3600000;
    const mins = Math.floor(diff / 60000);
    diff -= mins * 60000;
    const secs = Math.floor(diff / 1000);
    gtaDays.textContent = String(days).padStart(2, '0');
    gtaHours.textContent = String(hours).padStart(2, '0');
    gtaMins.textContent = String(mins).padStart(2, '0');
    gtaSecs.textContent = String(secs).padStart(2, '0');
}

async function refreshDashboardAnalytics() {
    const data = await get('/dashboard/analytics');
    if (!data) return;

    document.getElementById('anOnlineNum').textContent = data.totalConnected + '/' + data.totalBots;
    document.getElementById('anAvgHp').textContent = data.summary.avgHealth != null ? data.summary.avgHealth : '—';
    document.getElementById('anAvgFood').textContent = data.summary.avgFood != null ? data.summary.avgFood : '—';
    document.getElementById('anTotalItems').textContent = data.summary.inventory.totalItems;

    const botsEl = document.getElementById('anBots');
    botsEl.innerHTML = '';
    (data.bots || []).forEach((bot, idx) => {
        const card = document.createElement('div');
        card.className = 'an-bot-card' + (bot.connected ? '' : ' offline');
        card.style.setProperty('--an-delay', (idx * 0.05) + 's');

        const header = document.createElement('div');
        header.className = 'an-bot-header';
        const dot = document.createElement('span');
        dot.className = 'an-bot-dot' + (bot.connected ? ' online' : ' offline');
        header.appendChild(dot);
        const name = document.createElement('span');
        name.className = 'an-bot-name';
        name.textContent = bot.id;
        header.appendChild(name);
        if (bot.connected) {
            const hpSmall = document.createElement('span');
            hpSmall.className = 'an-bot-hp-tag';
            const hpVal = bot.health != null ? bot.health : '?';
            hpSmall.textContent = '♥ ' + hpVal;
            if (bot.health != null && bot.health < 5) hpSmall.classList.add('danger');
            else if (bot.health != null && bot.health < 10) hpSmall.classList.add('warn');
            header.appendChild(hpSmall);
        }
        card.appendChild(header);

        if (bot.connected) {
            const bars = document.createElement('div');
            bars.className = 'an-bot-bars';
            if (bot.health != null) {
                const hpRow = document.createElement('div');
                hpRow.className = 'an-bar-row';
                const hpLabel = document.createElement('span');
                hpLabel.className = 'an-bar-label';
                hpLabel.textContent = 'HP';
                hpRow.appendChild(hpLabel);
                const hpTrack = document.createElement('div');
                hpTrack.className = 'an-bar-track';
                const hpFill = document.createElement('div');
                hpFill.className = 'an-bar-fill hp';
                const hpPct = Math.min(100, (bot.health / 20) * 100);
                hpFill.style.width = hpPct + '%';
                if (bot.health < 5) hpFill.classList.add('danger');
                else if (bot.health < 10) hpFill.classList.add('warn');
                hpTrack.appendChild(hpFill);
                hpRow.appendChild(hpTrack);
                bars.appendChild(hpRow);
            }
            if (bot.food != null) {
                const foodRow = document.createElement('div');
                foodRow.className = 'an-bar-row';
                const foodLabel = document.createElement('span');
                foodLabel.className = 'an-bar-label';
                foodLabel.textContent = 'Еда';
                foodRow.appendChild(foodLabel);
                const foodTrack = document.createElement('div');
                foodTrack.className = 'an-bar-track';
                const foodFill = document.createElement('div');
                foodFill.className = 'an-bar-fill food';
                foodFill.style.width = Math.min(100, (bot.food / 20) * 100) + '%';
                foodTrack.appendChild(foodFill);
                foodRow.appendChild(foodTrack);
                bars.appendChild(foodRow);
            }
            card.appendChild(bars);

            if (bot.healthHistory && bot.healthHistory.length > 1) {
                const sparkline = document.createElement('div');
                sparkline.className = 'an-sparkline';
                const maxH = Math.max(...bot.healthHistory, 20);
                bot.healthHistory.forEach(h => {
                    const bar = document.createElement('div');
                    bar.className = 'an-spark-bar';
                    const pct = (h / maxH) * 100;
                    bar.style.height = pct + '%';
                    if (h < 5) bar.style.background = 'var(--neon-pink)';
                    else if (h < 10) bar.style.background = 'var(--neon-orange)';
                    else bar.style.background = 'var(--neon-green)';
                    sparkline.appendChild(bar);
                });
                card.appendChild(sparkline);
            }

            const activity = document.createElement('div');
            activity.className = 'an-bot-activity';
            if (bot.following) {
                const tag = document.createElement('span');
                tag.className = 'an-act-tag follow';
                tag.textContent = '⤳ Следование';
                activity.appendChild(tag);
            }
            if (bot.fishing) {
                const tag = document.createElement('span');
                tag.className = 'an-act-tag fish';
                tag.textContent = '🎣 Рыбалка';
                activity.appendChild(tag);
            }
            if (bot.heldItem) {
                const tag = document.createElement('span');
                tag.className = 'an-act-tag item';
                tag.textContent = '✋ ' + bot.heldItem;
                activity.appendChild(tag);
            }
            if (!activity.hasChildNodes()) {
                const tag = document.createElement('span');
                tag.className = 'an-act-tag idle';
                tag.textContent = '○ Ожидание';
                activity.appendChild(tag);
            }
            card.appendChild(activity);
        } else {
            const off = document.createElement('div');
            off.className = 'an-bot-offline';
            off.textContent = '○ Офлайн';
            card.appendChild(off);
        }
        botsEl.appendChild(card);
    });

    const topEl = document.getElementById('anTopItems');
    topEl.innerHTML = '';
    const topItems = data.summary.inventory.topItems;
    if (topItems && topItems.length > 0) {
        const maxCount = topItems[0].count;
        topItems.forEach((item, idx) => {
            const row = document.createElement('div');
            row.className = 'an-top-row';
            row.style.setProperty('--an-delay', (idx * 0.07) + 's');
            const rank = document.createElement('span');
            rank.className = 'an-top-rank';
            rank.textContent = idx + 1;
            row.appendChild(rank);
            const barOuter = document.createElement('div');
            barOuter.className = 'an-top-bar-outer';
            const barFill = document.createElement('div');
            barFill.className = 'an-top-bar-fill';
            barFill.style.width = (item.count / maxCount * 100) + '%';
            barOuter.appendChild(barFill);
            row.appendChild(barOuter);
            const name = document.createElement('span');
            name.className = 'an-top-name';
            name.textContent = item.name;
            row.appendChild(name);
            const count = document.createElement('span');
            count.className = 'an-top-count';
            count.textContent = 'x' + item.count;
            row.appendChild(count);
            topEl.appendChild(row);
        });
    } else {
        topEl.innerHTML = '<span class="an-empty">Нет предметов</span>';
    }
}

async function refreshDashboardUsage() {
    const data = await get('/dashboard/usage');
    if (!data) return;
    const t = data.totals;
    document.getElementById('usageUptime').textContent = formatUptime(t.totalUptime);
    document.getElementById('usageMessages').textContent = t.totalMessagesSent;
    document.getElementById('usageCommands').textContent = t.totalCommands;
    document.getElementById('usageMoves').textContent = t.totalMoves;
    document.getElementById('usageDropped').textContent = t.totalDropped;
    document.getElementById('usageFish').textContent = t.totalFish;
    document.getElementById('usageReconnects').textContent = t.totalReconnects;

    const botsEl = document.getElementById('usageBots');
    botsEl.innerHTML = '';
    (data.bots || []).forEach(b => {
        const card = document.createElement('div');
        card.className = 'usage-bot' + (b.connected ? '' : ' offline');
        const header = document.createElement('div');
        header.className = 'usage-bot-header';
        const dot = document.createElement('span');
        dot.className = 'usage-bot-dot' + (b.connected ? ' online' : ' offline');
        header.appendChild(dot);
        const name = document.createElement('span');
        name.className = 'usage-bot-name';
        name.textContent = b.id;
        header.appendChild(name);
        if (b.connected) {
            const hp = document.createElement('span');
            hp.className = 'usage-bot-hp';
            hp.textContent = '♥ ' + (b.health || '?');
            header.appendChild(hp);
        }
        card.appendChild(header);
        if (b.stats) {
            const grid = document.createElement('div');
            grid.className = 'usage-bot-grid';
            const items = [
                { icon: '⏱', val: formatUptime(b.stats.uptime) },
                { icon: '💬', val: b.stats.messagesSent },
                { icon: '⚡', val: b.stats.commandsExecuted },
                { icon: '🚶', val: b.stats.totalMoves },
                { icon: '🗑', val: b.stats.itemsDropped },
                { icon: '🎣', val: b.stats.fishCaught },
                { icon: '🔄', val: b.stats.reconnects }
            ];
            items.forEach(item => {
                const el = document.createElement('span');
                el.className = 'usage-bot-stat';
                el.textContent = item.icon + ' ' + item.val;
                grid.appendChild(el);
            });
            card.appendChild(grid);
        } else {
            const off = document.createElement('div');
            off.className = 'usage-bot-offline';
            off.textContent = '○ Офлайн — нет данных';
            card.appendChild(off);
        }
        botsEl.appendChild(card);
    });
}

function startDashboardPolling() {
    stopDashboardPolling();
    refreshDashboardSystem();
    refreshDashboardBots();
    refreshDashboardAnalytics();
    refreshDashboardUsage();
    updateGtaCountdown();
    dashboardInterval = setInterval(() => {
        if (tabPanels.dashboard.classList.contains('active')) {
            refreshDashboardSystem();
            refreshDashboardBots();
            refreshDashboardAnalytics();
            refreshDashboardUsage();
        }
    }, 3000);
}

function stopDashboardPolling() {
    if (dashboardInterval) {
        clearInterval(dashboardInterval);
        dashboardInterval = null;
    }
}

restoreChatLog();
restoreLogLog();
setInterval(updateGtaCountdown, 1000);
startDashboardPolling();
setupEquipmentDnD();

// ===== SPACE LANDING CANVAS =====
function initSpaceLanding() {
    const panel = document.getElementById('app');
    const openPanel = document.getElementById('openBotPanel');
    const exploreBots = document.getElementById('exploreBots');
    const abilities = document.getElementById('botAbilities');
    const canvas = document.getElementById('spaceHeroCanvas');

    if (openPanel && panel) {
        openPanel.addEventListener('click', () => {
            panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }

    if (exploreBots && abilities) {
        exploreBots.addEventListener('click', () => {
            abilities.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    }

    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let time = 0;
    const pointer = { x: 0, y: 0 };
    const stars = Array.from({ length: 150 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        z: Math.random() * 0.9 + 0.1,
        r: Math.random() * 1.7 + 0.35,
        drift: (Math.random() - 0.5) * 0.25,
        hue: i % 5 === 0 ? 315 : i % 3 === 0 ? 190 : 220
    }));

    function resizeSpaceCanvas() {
        const rect = canvas.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = Math.max(1, Math.floor(rect.width));
        height = Math.max(1, Math.floor(rect.height));
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawPlanet(cx, cy, radius) {
        const planet = ctx.createRadialGradient(cx - radius * 0.34, cy - radius * 0.36, radius * 0.08, cx, cy, radius);
        planet.addColorStop(0, '#f3fbff');
        planet.addColorStop(0.16, '#68f0ff');
        planet.addColorStop(0.43, '#456dff');
        planet.addColorStop(0.72, '#6f2bc8');
        planet.addColorStop(1, '#12091f');

        ctx.save();
        ctx.shadowColor = 'rgba(73, 242, 255, 0.44)';
        ctx.shadowBlur = radius * 0.45;
        ctx.fillStyle = planet;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.clip();
        for (let i = -5; i <= 5; i++) {
            const bandY = cy + Math.sin(time * 0.7 + i * 0.9) * radius * 0.08 + i * radius * 0.16;
            const bandHeight = radius * (0.045 + (i % 2 === 0 ? 0.014 : 0));
            const band = ctx.createLinearGradient(cx - radius, bandY, cx + radius, bandY);
            band.addColorStop(0, 'rgba(255,255,255,0.02)');
            band.addColorStop(0.35, i % 2 === 0 ? 'rgba(73,242,255,0.18)' : 'rgba(255,79,184,0.13)');
            band.addColorStop(1, 'rgba(255,255,255,0.01)');
            ctx.fillStyle = band;
            ctx.beginPath();
            ctx.ellipse(cx, bandY, radius * 0.92, bandHeight, Math.sin(time * 0.3) * 0.08, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    function drawOrbit(cx, cy, rx, ry, phase, color) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.22);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        const dotX = Math.cos(phase) * rx;
        const dotY = Math.sin(phase) * ry;
        ctx.fillStyle = color.replace('0.28', '0.95').replace('0.22', '0.95');
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function renderSpaceLanding() {
        time += 0.012;
        ctx.clearRect(0, 0, width, height);

        const gradient = ctx.createLinearGradient(0, 0, width, height);
        gradient.addColorStop(0, 'rgba(4, 8, 20, 0.2)');
        gradient.addColorStop(1, 'rgba(10, 4, 22, 0.3)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);

        for (const star of stars) {
            const x = ((star.x * width) + Math.sin(time * star.z + star.y * 8) * 18 * star.z + pointer.x * star.z * 18) % width;
            const y = ((star.y * height) + Math.cos(time * 0.8 * star.z + star.x * 8) * 10 * star.z + pointer.y * star.z * 12) % height;
            const alpha = 0.26 + Math.sin(time * 2 + star.x * 12) * 0.18 + star.z * 0.38;
            ctx.fillStyle = `hsla(${star.hue}, 100%, 78%, ${Math.max(0.08, alpha)})`;
            ctx.beginPath();
            ctx.arc(x < 0 ? x + width : x, y < 0 ? y + height : y, star.r * star.z, 0, Math.PI * 2);
            ctx.fill();
        }

        const cx = width * (window.innerWidth < 980 ? 0.66 : 0.73) + pointer.x * 18;
        const cy = height * (window.innerWidth < 980 ? 0.5 : 0.49) + pointer.y * 14;
        const radius = Math.min(width, height) * (window.innerWidth < 980 ? 0.2 : 0.24);

        drawOrbit(cx, cy, radius * 1.62, radius * 0.45, time * 1.6, 'rgba(73,242,255,0.28)');
        drawOrbit(cx, cy, radius * 2.1, radius * 0.62, -time * 1.15, 'rgba(255,79,184,0.22)');
        drawPlanet(cx, cy, radius);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.22);
        ctx.strokeStyle = 'rgba(255, 183, 90, 0.42)';
        ctx.lineWidth = Math.max(2, radius * 0.02);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 1.2, radius * 0.26, 0, 0.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.restore();

        requestAnimationFrame(renderSpaceLanding);
    }

    window.addEventListener('resize', resizeSpaceCanvas);
    window.addEventListener('pointermove', event => {
        pointer.x = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        pointer.y = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }, { passive: true });

    resizeSpaceCanvas();
    renderSpaceLanding();
}

initSpaceLanding();

// ===== GROUP MODE =====
let groupModeActive = false;
let currentGroupBots = [];

function getGroupModeGroup() {
    const groups = loadGroups();
    return groups.length > 0 ? groups[0] : null;
}

function getGroupModeBotIds() {
    if (!groupModeActive) return activeBotId ? [activeBotId] : [];
    const groups = loadGroups();
    if (groups.length === 0) return activeBotId ? [activeBotId] : [];
    const firstGroup = groups[0];
    const ids = [...firstGroup.bots];
    if (!ids.includes(activeBotId) && activeBotId) ids.unshift(activeBotId);
    return ids;
}

// Override botPost for group mode
const _origBotPost = botPost;
botPost = async function(suffix, body) {
    const ids = getGroupModeBotIds();
    let lastResult = null;
    for (const bid of ids) {
        const prev = activeBotId;
        activeBotId = bid;
        lastResult = await _origBotPost(suffix, body);
        activeBotId = prev;
    }
    return lastResult;
};

chkGroupMode.addEventListener('change', () => {
    groupModeActive = chkGroupMode.checked;
    chkGroupMode.closest('.group-mode-label')?.classList.toggle('active', groupModeActive);
    logLine(groupModeActive ? '✅ Групповой режим включён' : '✕ Групповой режим выключен');
});

// ===== BOT GROUPS =====
const STORAGE_GROUPS = 'crestarlink_botGroups';

function loadGroups() {
    try { return JSON.parse(localStorage.getItem(STORAGE_GROUPS)) || []; } catch { return []; }
}
function saveGroups(groups) {
    try { localStorage.setItem(STORAGE_GROUPS, JSON.stringify(groups)); } catch {}
}

const btnCreateGroup = document.getElementById('btnCreateGroup');
const btnCancelGroup = document.getElementById('btnCancelGroup');
const btnConfirmGroup = document.getElementById('btnConfirmGroup');
const groupNameInput = document.getElementById('groupNameInput');
const groupsList = document.getElementById('groupsList');
const groupBotsList = document.getElementById('groupBotsList');
const groupCreateBody = document.getElementById('groupCreateBody');

function renderGroups() {
    if (!groupsList) return;
    const groups = loadGroups();
    if (groups.length === 0) {
        groupsList.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);font-size:0.85rem">Группы не созданы. Нажмите "Создать группу" чтобы начать.</div>';
        return;
    }
    groupsList.innerHTML = '';
    groups.forEach((g, idx) => {
        const card = document.createElement('div');
        card.className = 'group-card';
        card.innerHTML = `
            <div class="group-card-header">
                <span class="group-name">${g.name}</span>
                <div class="group-actions">
                    <button class="btn-glow small" data-group-start="${idx}">▶ Старт</button>
                    <button class="btn-glow small danger" data-group-stop="${idx}">■ Стоп</button>
                    <button class="btn-icon delete" data-group-del="${idx}" style="width:28px;height:28px;font-size:0.6rem">✕</button>
                </div>
            </div>
            <div class="group-bots-list">${g.bots.map(bid => {
                const bot = knownBots.find(x => x.id === bid);
                const online = bot && bot.connected;
                return `<span class="group-bot-tag">
                    <span class="gbt-name">${bid}</span>
                    <span class="gb-status ${online ? 'online' : 'offline'}"></span>
                    <button class="gbt-start" data-gbt-start="${bid}" title="Запустить">▶</button>
                    <button class="gbt-stop" data-gbt-stop="${bid}" title="Остановить">■</button>
                </span>`;
            }).join('')}</div>
        `;
        groupsList.appendChild(card);
        card.querySelector('[data-group-start]')?.addEventListener('click', () => batchBotAction(g.bots, 'start'));
        card.querySelector('[data-group-stop]')?.addEventListener('click', () => batchBotAction(g.bots, 'stop'));
        card.querySelector('[data-group-del]')?.addEventListener('click', () => {
        // Individual bot controls
        card.querySelectorAll('[data-gbt-start]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const bid = btn.dataset.gbtStart;
                const prev = activeBotId; activeBotId = bid;
                await botPost('/start'); logLine(`[${bid}] Запущен`);
                activeBotId = prev;
            });
        });
        card.querySelectorAll('[data-gbt-stop]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const bid = btn.dataset.gbtStop;
                const prev = activeBotId; activeBotId = bid;
                await botPost('/stop'); logLine(`[${bid}] Остановлен`);
                activeBotId = prev;
            });
        });
            const gs = loadGroups();
            const idx2 = gs.findIndex(x => x.name === g.name);
            if (idx2 >= 0) { gs.splice(idx2, 1); saveGroups(gs); renderGroups(); }
        });
    });
}

async function batchBotAction(botIds, action) {
    for (const bid of botIds) {
        const prev = activeBotId;
        activeBotId = bid;
        if (action === 'start') { await botPost('/start'); logLine(`[Группа] Бот "${bid}" запущен`); }
        else { await botPost('/stop'); logLine(`[Группа] Бот "${bid}" остановлен`); }
        activeBotId = prev;
    }
}

function renderGroupBotsCheckboxes() {
    if (!groupBotsList) return;
    groupBotsList.innerHTML = '';
    knownBots.forEach(b => {
        const row = document.createElement('div');
        row.className = 'gc-bot-row';
        row.innerHTML = `<input type="checkbox" value="${b.id}" id="gb_${b.id}" /><label for="gb_${b.id}">${b.id} (${b.name})</label>`;
        groupBotsList.appendChild(row);
    });
}

if (btnCreateGroup) {
    btnCreateGroup.addEventListener('click', () => {
        groupNameInput.value = '';
        renderGroupBotsCheckboxes();
        groupCreateBody.style.display = 'block';
        btnCreateGroup.style.display = 'none';
    });
}
if (btnCancelGroup) {
    btnCancelGroup.addEventListener('click', () => {
        groupCreateBody.style.display = 'none';
        btnCreateGroup.style.display = 'inline-flex';
    });
}
if (btnConfirmGroup) {
    btnConfirmGroup.addEventListener('click', () => {
        const name = groupNameInput.value.trim();
        if (!name) { logLine('⚠ Введите название группы'); return; }
        const checked = groupBotsList.querySelectorAll('input[type="checkbox"]:checked');
        const botIds = Array.from(checked).map(c => c.value);
        if (botIds.length === 0) { logLine('⚠ Выберите хотя бы одного бота'); return; }
        const groups = loadGroups();
        if (groups.some(g => g.name === name)) { logLine('⚠ Группа с таким именем уже существует'); return; }
        groups.push({ name, bots: botIds });
        saveGroups(groups);
        renderGroups();
        groupCreateBody.style.display = 'none';
        btnCreateGroup.style.display = 'inline-flex';
        logLine('✅ Группа "' + name + '" создана (' + botIds.length + ' ботов)');
    });
}

const _origRenderSelect = renderBotSelect;
renderBotSelect = function() {
    _origRenderSelect.call(this);
    renderGroups();
    renderGroupBotsCheckboxes();
};

document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => {
        if (btn.dataset.tab === 'groups') {
            renderGroups();
            renderGroupBotsCheckboxes();
        }
    });
});

renderGroups();

// ===== SERVER GROUP SYNC =====
(function CrestarLinkGroupsSync() {
    let serverGroupCache = [];
    try { serverGroupCache = JSON.parse(localStorage.getItem(STORAGE_GROUPS)) || []; } catch (_) {}

    const localSaveGroups = saveGroups;
    loadGroups = function() {
        return serverGroupCache;
    };
    saveGroups = function(groups) {
        serverGroupCache = Array.isArray(groups) ? groups : [];
        localSaveGroups(serverGroupCache);
        fetch('/api/groups', {
            method: 'PUT',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groups: serverGroupCache })
        }).catch(() => {});
    };

    fetch('/api/groups', { credentials: 'same-origin' })
        .then(res => res.ok ? res.json() : null)
        .then(data => {
            if (!data || !Array.isArray(data.groups)) return;
            serverGroupCache = data.groups;
            localSaveGroups(serverGroupCache);
            if (typeof renderGroups === 'function') renderGroups();
            if (typeof renderGroupBotsCheckboxes === 'function') renderGroupBotsCheckboxes();
        })
        .catch(() => {});
})();
