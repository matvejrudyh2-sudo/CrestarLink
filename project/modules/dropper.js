// modules/dropper.js
// Расширено: выброс всего инвентаря, выброс конкретного слота, выброс предмета в руке.
// Используется и для обычных кнопок, и для drag-and-drop "выбросить за пределы окна".

module.exports = async function dropAll(bot) {
    for (const item of bot.inventory.items()) {
        try {
            await bot.tossStack(item);
        } catch (e) {
            // игнор
        }
    }
};

// Выбросить предмет из конкретного слота инвентаря (по номеру слота).
// Работает как для обычного инвентаря бота, так и для слотов открытого окна
// (сундук и т.п.), если bot.currentWindow открыт.
module.exports.dropSlot = async function dropSlot(bot, slot) {
    const win = bot.currentWindow || bot.inventory;
    const item = win.slots[slot];
    if (!item) return { ok: false, reason: 'empty_slot' };

    try {
        // Если предмет лежит в слоте обычного инвентаря бота — просто кидаем стак.
        if (!bot.currentWindow) {
            await bot.tossStack(item);
            return { ok: true };
        }
        // Если открыто окно (сундук и т.п.) — кликом достаём предмет на курсор,
        // затем клик вне окна (-999) выбрасывает его.
        await bot.clickWindow(slot, 0, 0);
        if (win.selectedItem) {
            await bot.clickWindow(-999, 0, 0);
        }
        return { ok: true };
    } catch (e) {
        return { ok: false, reason: e.message };
    }
};

// Выбросить предмет, который сейчас в руке бота.
module.exports.dropHeldItem = async function dropHeldItem(bot) {
    if (!bot.heldItem) return { ok: false, reason: 'no_held_item' };
    try {
        await bot.tossStack(bot.heldItem);
        return { ok: true };
    } catch (e) {
        return { ok: false, reason: e.message };
    }
};

