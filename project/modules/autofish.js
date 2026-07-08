module.exports = function createAutoFisher(bot, onLog, aiConfig) {
    let active = false;
    let running = false;
    let antiDetect = false;
    let actionTimer = null;
    let chatListeners = null;
    let deathListener = null;
    let fishTimeout = null;
    let aiBusy = false;
    const stats = {
        fishCaught: 0,
        junkCaught: 0,
        castCount: 0,
        sessionStart: null,
        totalTime: 0,
        chatResponses: 0,
        rodBreaks: 0
    };
    const FISH_TIMEOUT = 60000;
    let baseCastYaw = null;
    let lastActionIdx = -1;

    const MC_MOBS = ['крипер', 'зомби', 'эндермен', 'слизень', 'паук', 'скелет', 'гаст', 'ведьма', 'пиглин', 'шалкер', 'страж', 'дракон', 'визер', 'бронемагма', 'черепаха', 'дельфин', 'лошадь', 'волк', 'кошка', 'попугай', 'житель', 'железный голем', 'снежный голем'];
    const MC_ITEMS = ['алмаз', 'незерит', 'элитра', 'шалкер', 'тотем', 'золотое яблоко', 'кварц', 'редстоун', 'изумруд', 'обсидиан', 'кристалл края', 'сфера опыта', 'трезубец', 'наковальня', 'эндер-сундук', 'маяк', 'чудо-шатер'];
    const MC_ACTIONS = ['крипера убил', 'алмаз нашел', 'дом достроил', 'ферму сделал', 'деревню нашел', 'визера заспавнил', 'портал в ад сделал', 'эндер-сундук скрафтил', 'библиотеку построил', 'железню накопал', 'редстоун схему собрал', 'шалкер нафармил', 'элитру нашел', 'дракона убил', 'тотем получил', 'незерит скрафтил', 'маяк активировал', 'золотой яблоко скрафтил', 'рыбу поймал', 'пшеницу собрал', 'деревню нашел', 'башню построил', 'подземелье зачистил', 'руду накопал'];
    const KID_SLANG = ['крч', 'типа', 'ну блин', 'слыш', 'короче', 'эта', 'прикинь', 'зацени', 'чел', 'брат', 'братан', 'хайп', 'кринж', 'рофл', 'изи', 'топ', 'нуб', 'профи', 'имба', 'хз', 'забей', 'сорян', 'норм', 'ок', 'сорян', 'бывает', 'реально', 'пон', 'давай', 'ого', 'вау', 'жесть', 'крутяк', 'топчик', 'имбово', 'хайпово'];
    const MC_REFS = ['я в майнкрафте сижу', 'у меня мир классный', 'я ферму построил', 'я в майне', 'я пещеру шарю', 'у меня база крутая', 'мы на сервере играем', 'я хардкор прохожу', 'у меня деревня своя', 'я замок строю', 'я по майну ща', 'у меня мир новый', 'я на сервере', 'я с другом играю'];

    let lastResponses = [];
    let chatHistory = [];

    function getContextPrompt(username, message) {
        const name = (bot && bot.username) || 'Bot';
        const cleanMsg = message.replace(new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').trim();
        const lower = cleanMsg.toLowerCase();
        const aboutDoing = lower.includes('ты делаешь') || lower.includes('что делаешь') || lower.includes('чем занят') || lower.includes('рыбачишь');
        let doing = '';
        if (active && aboutDoing) doing = 'я рыбачу, починку хочу выбить для друга';
        let prev = '';
        if (chatHistory.length > 0) {
            prev = chatHistory.slice(-2).map(l => `${l.user}: ${l.msg}`).join(' | ');
        }
        return `${prev}${prev ? ' | ' : ''}${username}: ${cleanMsg} | ${doing ? doing + ' | ' : ''}${name}:`;
    }

    function generateKidReply(username, message) {
        const lower = message.toLowerCase();
        const mob1 = pick(MC_MOBS);
        const mob2 = pick(MC_MOBS.filter(m => m !== mob1));
        const item1 = pick(MC_ITEMS);
        const slang1 = pick(KID_SLANG);
        const slang2 = pick(KID_SLANG.filter(s => s !== slang1));
        const action1 = pick(MC_ACTIONS);
        const action2 = pick(MC_ACTIONS.filter(a => a !== action1));

        const starters = ['ахаха', 'ну да', 'ага', 'согласен', 'рофл', 'хайп', 'лол', 'кринж', 'бывает', 'реально', 'ну', 'ого', 'вау', 'жесть', 'пон', 'окей'];
        const questionWords = ['чё', 'как', 'где', 'почему', 'зачем', 'сколько', 'кто', 'какой'];

        const templates = [
            () => {
                if (lower.includes('как') || lower.includes('чё')) {
                    return `${slang1}, ${pick(['нормально', 'норм', 'окей', 'всё пучком', 'хорошо', 'бывает', 'так себе', 'классно', 'топ', 'имба', 'круто'])} ${pick(['а у тебя?', 'у тебя как?', 'чё сам?', 'ок у тебя?', 'а ты чё?', 'рассказывай'])}`;
                }
                if (lower.includes('дай') || lower.includes('кинь') || lower.includes('дай')) {
                    return `${pick(['сорян', 'блин', 'не', 'извини', 'не могу', 'хз', 'забей'])}, ${pick(['у меня нету', 'самому надо', 'потом может', 'занято', 'не', 'я не', 'не нада', 'потом'])}`;
                }
                if (lower.includes('изи') || lower.includes('нуб') || lower.includes('топ') || lower.includes('профи') || lower.includes('кринж')) {
                    return `${pick(starters)} ${pick(['бывает', 'ну такое', 'да норм', 'согласен', 'реально', 'рофл', 'хайп'])}`;
                }
                if (lower.includes('привет') || lower.includes('здаров') || lower.includes('здор') || lower.includes('даров') || lower.includes('ку') || lower.includes('салют')) {
                    return `${pick(['привет', 'здаров', 'даров', 'ку', 'салют', 'хай', 'о', 'прив'])}, ${pick([`${username}`, 'чел', 'брат', 'братан', 'норм?'])}! ${pick(['я тут рыбачу', 'ща в майне', 'как сам?', 'чё как?', 'давно не виделись'])}`;
                }
                if (lower.includes('пока') || lower.includes('прощай') || lower.includes('ухож') || lower.includes('выйти') || lower.includes('лс')) {
                    return `${pick(['давай', 'пока', 'удачи', 'бывай', 'до связи', 'ага', 'давай созвонимся', 'потом', 'отпиши'])}, ${pick([`${username}`, 'брат', 'чел', 'норм'])}! ${pick(['я ещё рыбачить буду', 'я в майне', 'ща перезайду', 'ща еще посижу', 'напиши потом'])}`;
                }
                if (lower.includes('майн') || lower.includes('крафт') || lower.includes('майнкрафт') || lower.includes('игра') || lower.includes('сервер')) {
                    return `${pick([`${slang1}`, `${mob1}`, 'ага', 'да', 'ну'])} ${pick(['я на сервере', 'у меня мир', 'я на сервере играю', 'я в майнкрафте'])}, ${pick([`${action1} недавно`, 'сейчас строю', 'копаю ща', 'фермерю', 'крафчу', 'ищу алмазы', 'пещеру шарю', 'базу расширяю'])}`;
                }
                return `${slang1} ${pick(['я на рыбалке', 'я в майне', 'я занят', 'я строю', 'я ща не могу', 'давай потом', 'потом', 'ща перезвоню', 'я тут', 'агась', 'я рыбачу', 'сижу ловлю'])}`;
            },
            () => `${slang1}, ${pick(['не знаю чё сказать', 'бывает такое', 'ну да норм', 'согласен', 'всм', 'реально', 'окей', 'забей', 'не парься', 'всё норм'])}`,
            () => `${pick(starters)}! ${pick(['ну', 'я', 'а я', 'кстати', 'а кстати', 'слушай', 'слыш'])} ${pick([`${action1}`, `${action2}`, `на ${mob1} наткнулся`, `${item1} нашел`, `с ${mob2} подрался`])}`,
            () => `${pick(['слушай', 'слыш', 'брат', 'братан', `${username}`, 'чел', `${slang1}`])}, ${pick(['ты на каком сервере?', 'у тебя какой мир?', 'ты в майн играешь?', 'у тебя есть элитра?', 'ты дракона убивал?', 'у тебя база крутая?', 'ты редстоун шаришь?', 'ты на версии какой?', 'ты билд какой?', 'слыш давай вместе играть?', 'у тебя дискорд есть?'])}`,
            () => `${pick(['ох', 'ого', 'вот это да', 'круто', 'ну нифига себе', 'вай', 'хайпово', 'имбово', 'топ', 'кринж', 'жесть', 'ну такое'])} ${slang1}`,
            () => `${pick(['я кста', 'кста я', 'а я кста', 'да кста', 'кст', 'кстати'])} ${pick(['тоже так делаю', 'такое видел', 'в майне пробовал', 'на ютубе видел', 'мне друг рассказывал', 'у меня так было', 'я такое не пробовал', 'хочу попробовать', 'давно хотел', 'сегодня как раз делал'])}`,
            () => `а чё ${pick([`${mob1}`, `${mob2}`, `${item1}`, 'крипер', 'эндермен', 'зомби', 'дракон', 'визер', 'деревня', 'портал', 'ферма', 'алмаз', 'сундук', 'пещера', 'элитра', 'незерит', 'обсидиан', 'маяк', 'тотем', 'трезубец'])}? ${pick(['я такого не видел', 'реально?', 'бывает', 'я тоже хочу', 'а где?', 'покажешь?', 'ну нифига себе', 'расскажи', 'а чё так?', 'ого', 'надо будет попробовать'])}`,
            () => `${slang1}, я ${pick(MC_REFS)} ${pick(['а ты?', 'ок у тебя?', 'а ты чё?', 'чё сам?', 'норм?', 'а?'])}`,
            () => `${pick(['ща', 'минуту', 'погодь', 'ааа', 'ну', 'блин', 'сек', 'щас'])}, ${pick(['я занят', 'я рыбачу', 'я строю', 'я копаю', 'я фермерю', 'я крафчу', 'я на сервере', 'я в майне сижу', 'я с мобом бьюсь', 'я ферму чиню', 'я инвентарь сорчу', 'я чанк гружу'])}, ${pick(['потом спишемся', 'напиши позже', 'давай позже', 'потом', 'я тебе напишу', 'ща освобожусь'])}`,
            () => `${pick(['щас', 'вот', 'реально', slang1])} ${pick([`мне ${mob1} надоел`, `я ${item1} фармлю`, `у меня ${mob2} на базе`, `мы ${action1} вчера`, `я ${action2}`, `мир ${pick(['крутой', 'новый', 'старый', 'хардкор', 'выживание'])}`])}`,
        ];
        const fn = pick(templates);
        let result = fn();
        let attempts = 0;
        while (lastResponses.includes(result) && attempts < 10) {
            result = pick(templates)();
            attempts++;
        }
        lastResponses.push(result);
        if (lastResponses.length > 12) lastResponses.shift();
        return result;
    }

    function rand(min, max) { return Math.random() * (max - min) + min; }
    function delay(ms) { return new Promise(res => setTimeout(res, ms)); }
    function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
    function log(msg) { if (onLog) onLog(msg); }

    const AI_MODEL = aiConfig && aiConfig.model ? aiConfig.model : '';

    async function askAI(prompt) {
        const cfg = aiConfig || {};
        const backend = cfg.backend || 'template';
        const key = cfg.apiKey || '';
        try {
            if (backend === 'openrouter' && key) {
                const https = require('https');
                const model = AI_MODEL || 'deepseek/deepseek-v4-flash';
                const body = JSON.stringify({
                    model,
                    messages: [
                        { role: 'system', content: 'Ты русский игрок в майнкрафт. Пиши коротко, 1-3 слова. Просто ответь на последнее сообщение.' },
                        { role: 'user', content: prompt }
                    ],
                    temperature: 0.7,
                    max_tokens: 30
                });
                return await new Promise((resolve) => {
                    const req = https.request('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key }, timeout: 30000 }, res => {
                        let data = '';
                        res.on('data', c => data += c);
                        res.on('end', () => {
                            try {
                                if (res.statusCode !== 200) {
                                    log(`[AI] OpenRouter ответил ${res.statusCode}: ${data.slice(0, 200)}`);
                                    resolve(null);
                                    return;
                                }
                                const j = JSON.parse(data);
                                const text = j?.choices?.[0]?.message?.content;
                                resolve(text ? text.trim() : null);
                            } catch (e) { resolve(null); }
                        });
                    });
                    req.on('error', (e) => { log('[AI] Ошибка OpenRouter: ' + e.message); resolve(null); });
                    req.on('timeout', () => { req.destroy(); resolve(null); });
                    req.write(body);
                    req.end();
                });
            }
            if (backend === 'gemini' && key) {
                const https = require('https');
                const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(key)}`;
                const body = JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: prompt }] }],
                    generationConfig: { temperature: 0.9, maxOutputTokens: 100 }
                });
                return await new Promise((resolve) => {
                    const req = https.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 20000 }, res => {
                        let data = '';
                        res.on('data', c => data += c);
                        res.on('end', () => {
                            try {
                                if (res.statusCode !== 200) {
                                    log(`[AI] Gemini ответил ${res.statusCode}: ${data.slice(0, 200)}`);
                                    resolve(null);
                                    return;
                                }
                                const j = JSON.parse(data);
                                const text = j?.candidates?.[0]?.content?.parts?.[0]?.text;
                                resolve(text ? text.trim() : null);
                            } catch (e) {
                                log('[AI] Ошибка парсинга: ' + e.message);
                                resolve(null);
                            }
                        });
                    });
                    req.on('error', (e) => { log('[AI] Ошибка запроса: ' + e.message); resolve(null); });
                    req.on('timeout', () => { req.destroy(); log('[AI] Таймаут'); resolve(null); });
                    req.write(body);
                    req.end();
                });
            }
            if (backend === 'ollama') {
                const http = require('http');
                const host = cfg.ollamaUrl || 'http://127.0.0.1:11434';
                const model = AI_MODEL || 'llama3.2';
                log(`[AI] Запрос к ${model}...`);
                const body = JSON.stringify({
                    model,
                    messages: [
                        { role: 'system', content: 'Ты русский игрок в майнкрафт. Пиши коротко, 1-3 слова. Просто ответь на последнее сообщение.' },
                        { role: 'user', content: prompt }
                    ],
                    stream: false,
                    options: { temperature: 0.8 }
                });
                const url = new URL('/api/chat', host);
                return await new Promise((resolve) => {
                    const req = http.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 30000 }, res => {
                        let data = '';
                        res.on('data', c => data += c);
                        res.on('end', () => {
                            try {
                                if (res.statusCode !== 200) {
                                    log(`[AI] Ollama ответил ${res.statusCode}`);
                                    resolve(null);
                                    return;
                                }
                                const j = JSON.parse(data);
                                let text = (j?.message?.content || j?.response || '').trim();
                                text = text.replace(/^["']|["']$/g, '').trim();
                                if (text.length > 200) text = text.slice(0, 200);
                                resolve(text || null);
                            } catch (e) { resolve(null); }
                        });
                    });
                    req.on('error', (e) => { log('[AI] Ошибка Ollama: ' + e.message); resolve(null); });
                    req.on('timeout', () => { req.destroy(); resolve(null); });
                    req.write(body);
                    req.end();
                });
            }
        } catch (e) {
            log('[AI] Ошибка: ' + e.message);
        }
        return null;
    }


    function getBlockName(x, y, z) {
        try {
            const b = bot.blockAt({ x, y, z });
            return b ? (b.name || '') : '';
        } catch (e) { return ''; }
    }

    function isWaterNearby() {
        if (!bot || !bot.entity) return false;
        const p = bot.entity.position;
        const y = Math.floor(p.y);
        for (let x = Math.floor(p.x) - 4; x <= Math.floor(p.x) + 4; x++) {
            for (let z = Math.floor(p.z) - 4; z <= Math.floor(p.z) + 4; z++) {
                const n = getBlockName(x, y, z);
                if (n.includes('water') || n.includes('lava')) return true;
            }
        }
        return false;
    }

    async function humanLook() {
        if (!antiDetect || !bot || !bot.entity) return;
        const origYaw = bot.entity.yaw;
        const origPitch = bot.entity.pitch;
        const lookYaw = origYaw + rand(-0.12, 0.12);
        const lookPitch = origPitch + rand(-0.05, 0.05);
        try {
            await bot.look(lookYaw, lookPitch, true);
            await delay(rand(400, 900));
            if (bot && bot.entity) await bot.look(origYaw, origPitch, true);
        } catch (e) {}
    }

    async function humanSneakClick() {
        if (!antiDetect || !bot) return;
        bot.setControlState('sneak', true);
        await delay(rand(100, 300));
        const clicks = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < clicks && active; i++) {
            try { bot.swingArm(); } catch (e) {}
            await delay(rand(150, 350));
        }
        if (bot) bot.setControlState('sneak', false);
    }

    async function humanJumpSneakLookClick() {
        if (!antiDetect || !bot || !bot.entity) return;
        bot.setControlState('sneak', true);
        bot.setControlState('jump', true);
        const origYaw = bot.entity.yaw;
        try {
            await bot.look(origYaw + rand(-0.1, 0.1), rand(-0.45, -0.25), true);
        } catch (e) {}
        await delay(rand(200, 500));
        const clicks = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < clicks && active; i++) {
            try { bot.swingArm(); } catch (e) {}
            await delay(rand(100, 250));
        }
        if (bot) {
            bot.setControlState('jump', false);
            bot.setControlState('sneak', false);
            try { await bot.look(origYaw, bot.entity.pitch, true); } catch (e) {}
        }
    }

    async function humanLookSneak() {
        if (!antiDetect || !bot || !bot.entity) return;
        bot.setControlState('sneak', true);
        const origYaw = bot.entity.yaw;
        const origPitch = bot.entity.pitch;
        try {
            await bot.look(origYaw + rand(-0.3, 0.3), origPitch + rand(-0.1, 0.1), true);
            await delay(rand(200, 500));
            try { bot.swingArm(); } catch (e) {}
            await delay(rand(100, 300));
            if (bot && bot.entity) await bot.look(origYaw, origPitch, true);
        } catch (e) {}
        if (bot) bot.setControlState('sneak', false);
    }

    async function humanJumpLookSwing() {
        if (!antiDetect || !bot || !bot.entity) return;
        bot.setControlState('jump', true);
        const origYaw = bot.entity.yaw;
        try {
            await bot.look(origYaw + rand(-0.15, 0.15), rand(-0.4, -0.2), true);
        } catch (e) {}
        await delay(rand(100, 300));
        const clicks = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < clicks && active; i++) {
            try { bot.swingArm(); } catch (e) {}
            await delay(rand(80, 200));
        }
        if (bot) {
            bot.setControlState('jump', false);
            try { await bot.look(origYaw, bot.entity.pitch, true); } catch (e) {}
        }
    }

    async function humanSpinLook() {
        if (!antiDetect || !bot || !bot.entity) return;
        const origYaw = bot.entity.yaw;
        const origPitch = bot.entity.pitch;
        try {
            await bot.look(origYaw + rand(-0.6, 0.6), origPitch + rand(-0.15, 0.15), true);
            await delay(rand(100, 300));
            if (bot && bot.entity) await bot.look(origYaw, origPitch, true);
            await delay(rand(50, 150));
            try { bot.swingArm(); } catch (e) {}
        } catch (e) {}
    }

    async function humanBalancedBack() {
        if (!antiDetect || !bot || !bot.entity) return;
        const dur = rand(100, 250);
        bot.setControlState('back', true);
        await delay(dur);
        bot.setControlState('back', false);
        bot.setControlState('forward', true);
        await delay(dur);
        bot.setControlState('forward', false);
    }

    async function humanBalancedStrafe() {
        if (!antiDetect || !bot || !bot.entity) return;
        const dir = Math.random() < 0.5 ? 'left' : 'right';
        const dur = rand(100, 300);
        bot.setControlState(dir, true);
        await delay(dur);
        bot.setControlState(dir, false);
        const back = dir === 'left' ? 'right' : 'left';
        bot.setControlState(back, true);
        await delay(dur);
        bot.setControlState(back, false);
    }

    async function humanSwing() {
        if (!antiDetect || !bot || !bot.entity) return;
        const clicks = 5 + Math.floor(Math.random() * 3);
        for (let i = 0; i < clicks && active; i++) {
            try { bot.swingArm(); } catch (e) {}
            await delay(rand(80, 200));
        }
    }

    async function humanReelSwing() {
        if (!antiDetect || !bot || !bot.entity) return;
        await delay(rand(40, 120));
        try { bot.swingArm(); } catch (e) {}
    }

    function stopMovement() {
        if (!bot) return;
        bot.setControlState('forward', false);
        bot.setControlState('back', false);
        bot.setControlState('left', false);
        bot.setControlState('right', false);
        bot.setControlState('jump', false);
        bot.setControlState('sneak', false);
    }

    const actions = [
        humanLook,
        humanSneakClick,
        humanJumpSneakLookClick,
        humanLookSneak,
        humanJumpLookSwing,
        humanSpinLook,
        humanBalancedBack,
        humanBalancedStrafe,
        humanSwing
    ];

    async function humanAction() {
        if (!active || !antiDetect || !bot || !bot.entity) return;
        let idx;
        do { idx = Math.floor(Math.random() * actions.length); } while (idx === lastActionIdx);
        lastActionIdx = idx;
        await actions[idx]();
        if (Math.random() < 0.2) {
            let idx2;
            do { idx2 = Math.floor(Math.random() * actions.length); } while (idx2 === idx || idx2 === lastActionIdx);
            lastActionIdx = idx2;
            await delay(rand(100, 300));
            await actions[idx2]();
        }
    }

    function startActionTimer() {
        stopActionTimer();
        if (!antiDetect) return;
        scheduleAction();
    }

    function scheduleAction() {
        if (!active || !antiDetect || aiBusy) return;
        actionTimer = setTimeout(() => {
            if (!active || !antiDetect || !bot || aiBusy) return;
            humanAction().then(() => { if (active && antiDetect && !aiBusy) scheduleAction(); });
        }, rand(2000, 6000));
    }

    function stopActionTimer() { if (actionTimer) { clearTimeout(actionTimer); actionTimer = null; } }

    function startFishTimeout() {
        stopFishTimeout();
        fishTimeout = setTimeout(() => {
            log('[Рыбалка] ⏱ Таймаут поклёвки — перезаброс');
            try { if (bot && bot.activateItem) bot.deactivateItem(); } catch (e) {}
        }, FISH_TIMEOUT);
    }

    function stopFishTimeout() { if (fishTimeout) { clearTimeout(fishTimeout); fishTimeout = null; } }

    function setupDeathHandler() {
        if (deathListener) return;
        const handler = () => {
            log('[Рыбалка] 💀 Бот умер — остановка');
            active = false;
            stop();
        };
        bot.on('death', handler);
        deathListener = handler;
    }

    function removeDeathHandler() {
        if (deathListener && bot) {
            bot.removeListener('death', deathListener);
            deathListener = null;
        }
    }

    function setupChatResponses() {
        if (chatListeners) return;
        const handler = (username, message) => {
            if (!bot || username === bot.username) return;
            const name = bot.username || '';
            const prefix = message.startsWith(name) || message.startsWith(name.toLowerCase());
            if (!prefix) return;
            log(`[Чат] ${username}: ${message}`);
            setTimeout(() => {
                aiBusy = true;
                stopMovement();
                log(`[AI] Отправляю в нейросеть...`);
                const prompt = getContextPrompt(username, message);
                if (!prompt) { aiBusy = false; return; }
                askAI(prompt).then(reply => {
                    aiBusy = false;
                    if (bot && reply) {
                        const ban = ['понял', 'пон', 'понятно', 'ладно', 'хорошо', 'ясно', 'ага', 'ок', 'окей', 'да', 'нее', 'не', 'ну да', 'бывает', 'норм'];
                        if (ban.includes(reply.trim().toLowerCase())) return;
                        reply = reply.replace(/[.!?]+$/g, '').trim().toLowerCase();
                        reply = reply.replace(/\s+/g, ' ').trim();
                        if (Math.random() < 0.2 && reply.length > 4) {
                            const i = Math.floor(Math.random() * reply.length);
                            reply = reply.slice(0, i) + reply.slice(i + 1);
                        }
                        try { bot.chat(reply); } catch (e) {}
                        chatHistory.push({ user: bot.username || 'Bot', msg: reply });
                        if (chatHistory.length > 20) chatHistory.shift();
                        stats.chatResponses++;
                        log(`[Чат] Ответил: ${reply}`);
                    }
                });
            }, rand(5000, 7000));
        };
        bot.on('chat', handler);
        chatListeners = handler;
        log('[Чат] Обработчик чата запущен');
    }

    setupChatResponses();

    function removeChatListeners() { if (chatListeners && bot) { bot.removeListener('chat', chatListeners); chatListeners = null; } }

    async function equipRod() {
        if (!bot || !bot.inventory) return false;
        const rod = bot.inventory.items().find(i => i.name === 'fishing_rod');
        if (!rod) return false;
        const alreadyHeld = bot.heldItem && bot.heldItem.name === 'fishing_rod';
        if (!alreadyHeld) {
            try { await bot.equip(rod, 'hand'); } catch (e) { return false; }
        }
        return true;
    }

    let _retryRod = false;

    async function fishOnce() {
        if (!bot || !bot.entity || bot.health <= 0) { active = false; return; }

        if (antiDetect) {
            await delay(rand(200, 800));
            if (Math.random() < 0.5) await humanLook();
        }

        const hasRod = await equipRod();
        if (!hasRod) {
            log('[Рыбалка] ⚠ Удочка не найдена');
            stats.rodBreaks++;
            _retryRod = true;
            return;
        }

        if (antiDetect) await delay(rand(100, 400));
        if (!bot || !bot.entity || bot.health <= 0) { active = false; return; }

        stats.castCount++;
        try {
            if (antiDetect) startActionTimer();
            startFishTimeout();
            if (bot && bot.entity) {
                if (baseCastYaw === null) baseCastYaw = bot.entity.yaw;
                const castYaw = antiDetect ? baseCastYaw + rand(-0.12, 0.12) : bot.entity.yaw;
                const castPitch = antiDetect ? rand(-0.45, -0.35) + rand(-0.04, 0.04) : rand(-0.45, -0.35);
                try { await bot.look(castYaw, castPitch, true); } catch (e) {}
            }
            await bot.fish();
            stopFishTimeout();
            stopActionTimer();
            if (!active) return;
            if (antiDetect) await humanReelSwing();
            stats.fishCaught++;
        } catch (e) {
            stopFishTimeout();
            stopActionTimer();
            if (bot && bot.health <= 0) { active = false; return; }
            const msg = e.message || '';
            log('[Рыбалка] ⚠ Ошибка: ' + msg);
            if (bot && bot.inventory) {
                const stillHasRod = bot.inventory.items().some(i => i.name === 'fishing_rod');
                if (!stillHasRod) {
                    log('[Рыбалка] ⚠ Удочка сломалась');
                    stats.rodBreaks++;
                    _retryRod = true;
                }
            }
        }
    }

    async function loop() {
        if (running) return;
        running = true;
        stats.sessionStart = Date.now();
        setupChatResponses();
        setupDeathHandler();
        try {
            while (active) {
                if (!bot || bot.health <= 0) { active = false; break; }

                _retryRod = false;
                await fishOnce();
                if (!active) break;

                if (_retryRod) {
                    log('[Рыбалка] ⏳ Ожидание новой удочки 10с...');
                    for (let i = 0; i < 10 && active; i++) {
                        await delay(1000);
                        if (!active) break;
                        const found = await equipRod();
                        if (found) { _retryRod = false; log('[Рыбалка] ✓ Удочка найдена'); break; }
                    }
                    if (_retryRod) { log('[Рыбалка] ✗ Новой удочки нет — остановка'); active = false; break; }
                }

                if (antiDetect && !aiBusy) {
                    await delay(rand(400, 1200));
                    if (Math.random() < 0.4) await humanLook();
                } else {
                    await delay(500);
                }
            }
        } finally {
            running = false;
            stopActionTimer();
            stopFishTimeout();
            if (stats.sessionStart) {
                stats.totalTime += Date.now() - stats.sessionStart;
                stats.sessionStart = null;
            }
        }
    }

    function start() {
        if (active) return;
        active = true;
        if (bot && bot.entity) {
            if (!isWaterNearby()) log('[Рыбалка] ⚠ Вода не найдена рядом!');
            else log('[Рыбалка] ✅ Вода обнаружена');
        }
        log('[Рыбалка] ▶ ВКЛ');
        loop();
    }

    function stop() {
        if (!active) return;
        active = false;
        stopActionTimer();
        stopFishTimeout();
        log('[Рыбалка] ⏹ ВЫКЛ');
        try { if (bot.activateItem && bot.deactivateItem) bot.deactivateItem(); } catch (e) {}
    }

    function isActive() { return active; }

    function setAntiDetect(enabled) {
        antiDetect = Boolean(enabled);
        if (!antiDetect) stopActionTimer();
    }

    function getAntiDetect() { return antiDetect; }

    function getStats() {
        const s = { ...stats };
        if (s.sessionStart) s.currentSessionTime = Date.now() - s.sessionStart;
        s.totalTimeMs = s.totalTime + (s.currentSessionTime || 0);
        s.fishPerHour = s.totalTimeMs > 0 ? Math.round((s.fishCaught / s.totalTimeMs) * 3600000) : 0;
        delete s.currentSessionTime;
        return s;
    }

    return { start, stop, isActive, setAntiDetect, getAntiDetect, getStats };
};
