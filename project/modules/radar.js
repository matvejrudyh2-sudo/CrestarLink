function getDirection(dx, dz) {
    const angle = Math.atan2(-dx, dz); // 0 = south
    const deg = (angle * 180 / Math.PI + 360) % 360;
    if (deg >= 315 || deg < 45) return 'S';
    if (deg >= 45 && deg < 135) return 'W';
    if (deg >= 135 && deg < 225) return 'N';
    return 'E';
}

function getAngle(dx, dz) {
    return (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
}

module.exports = function setupRadar(bot, onUpdate) {
    function collect() {
        if (!bot || !bot.entity) return;

        const players = [];
        const RADAR_RANGE = 100; // Радиус радара в блоках

        for (const id in bot.entities) {
            const e = bot.entities[id];
            if (!e.position) continue;

            // Показываем ТОЛЬКО игроков
            if (e.type === 'player' && e.username && e.username !== bot.username) {
                const dist = bot.entity.position.distanceTo(e.position);
                if (dist > RADAR_RANGE) continue;

                const dx = e.position.x - bot.entity.position.x;
                const dz = e.position.z - bot.entity.position.z;
                const dy = e.position.y - bot.entity.position.y;
                const dir = getDirection(dx, dz);
                const angle = getAngle(dx, dz);

                players.push({
                    name: e.username,
                    distance: dist,
                    direction: dir,
                    x: e.position.x,
                    y: e.position.y,
                    z: e.position.z,
                    dx: dx,  // Для миникарты
                    dz: dz,  // Для миникарты
                    dy: dy,  // Для показа высоты
                    angle: angle  // Угол в градусах
                });
            }
        }

        players.sort((a, b) => a.distance - b.distance);

        const state = {
            players: players.map(p => ({
                name: p.name,
                distance: p.distance.toFixed(1),
                direction: p.direction,
                x: p.x.toFixed(1),
                y: p.y.toFixed(1),
                z: p.z.toFixed(1),
                dx: p.dx.toFixed(1),
                dz: p.dz.toFixed(1),
                dy: p.dy.toFixed(1),
                angle: p.angle.toFixed(0),
                minimap: {
                    relX: p.dx,
                    relZ: p.dz,
                    distance: p.distance
                }
            })),
            radarRange: RADAR_RANGE
        };

        if (onUpdate) onUpdate(state);
    }

    setInterval(collect, 500); // Обновляем чаще для плавности миникарты
};

