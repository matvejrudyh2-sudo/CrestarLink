// modules/autogear.js
// Пассивный модуль: автоматически надевает лучшую броню из инвентаря.
// Проверка каждые 3 секунды.

const MATERIAL_TIERS = {
    leather: 1,
    chainmail: 2,
    golden: 2,
    gold: 2,
    iron: 3,
    diamond: 4,
    netherite: 5
};

const ARMOR_TYPES = [
    { dest: 'head',  slot: 5, name: 'helmet' },
    { dest: 'torso', slot: 6, name: 'chestplate' },
    { dest: 'legs',  slot: 7, name: 'leggings' },
    { dest: 'feet',  slot: 8, name: 'boots' }
];

function getTier(item) {
    const name = item.name.toLowerCase();
    for (const [mat, tier] of Object.entries(MATERIAL_TIERS)) {
        if (name.includes(mat)) return tier;
    }
    return 0;
}

function isType(item, armorName) {
    return item.name.toLowerCase().endsWith('_' + armorName);
}

async function equipBest(bot) {
    try {
        for (const a of ARMOR_TYPES) {
            const equipped = bot.inventory.slots[a.slot];
            const currentTier = equipped ? getTier(equipped) : 0;

            const candidates = bot.inventory.items().filter(item => isType(item, a.name));
            let best = null;
            for (const c of candidates) {
                if (!best || getTier(c) > getTier(best)) best = c;
            }

            if (best && getTier(best) > currentTier) {
                await bot.equip(best, a.dest);
            }
        }
    } catch (e) {}
}

module.exports = function autogear(bot) {
    setInterval(() => equipBest(bot), 3000);
};
