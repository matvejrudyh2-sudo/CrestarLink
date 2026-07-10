module.exports = function autototem(bot) {
    async function equipTotem() {
        try {
            const totem = bot.inventory.items().find(i =>
                i.name.toLowerCase().includes('totem')
            );
            if (!totem) return;
            const offHand = 45; // слот off-hand
            if (!bot.inventory.slots[offHand] ||
                !bot.inventory.slots[offHand].name.toLowerCase().includes('totem')) {
                await bot.equip(totem, 'off-hand');
            }
        } catch (e) {
            // игнор
        }
    }

    bot.on('health', () => {
        if (bot.health < 10) {
            equipTotem();
        }
    });

    setInterval(equipTotem, 100);
};
 