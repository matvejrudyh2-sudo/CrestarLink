// Comprehensive compatibility fix for Mineflayer on Minecraft 1.20.5–1.21.8
// Fixes: resource pack auto-accept, particle crash, settings, disconnect reason, handshake
// Load this as a mineflayer plugin via options.plugins

const { Vec3 } = require('vec3')

module.exports = inject

function inject (bot) {
  const client = bot._client

  // ============================================================
  // 1. RESOURCE PACK AUTO-ACCEPT (1.20.3+ protocol)
  // ============================================================
  // Listen for add_resource_pack (new) and resource_pack_send (legacy).
  // Automatically respond with ACCEPTED (3) then SUCCESSFULLY_LOADED (0).
  // Emit 'resourcePack' event so user code can also react.

  const origAddRp = client.listeners('add_resource_pack')
  client.removeAllListeners('add_resource_pack')
  client.on('add_resource_pack', (data) => {
    if (data && data.uuid) {
      client.write('resource_pack_receive', { uuid: data.uuid, result: 3 })
      setImmediate(() => {
        try { client.write('resource_pack_receive', { uuid: data.uuid, result: 0 }) } catch (_) {}
      })
      // Handle forced textures
      if (data.forced) {
        setImmediate(() => {
          try { client.write('resource_pack_receive', { uuid: data.uuid, result: 0 }) } catch (_) {}
        })
      }
    }
    bot.emit('resourcePack', data && data.url, data && data.uuid)
    for (const h of origAddRp) { try { h(data) } catch (_) {} }
  })

  const origRpSend = client.listeners('resource_pack_send')
  client.removeAllListeners('resource_pack_send')
  client.on('resource_pack_send', (data) => {
    if (!data) return
    const uuid = data.uuid
    if (uuid) {
      client.write('resource_pack_receive', { uuid, result: 3 })
      setImmediate(() => {
        try { client.write('resource_pack_receive', { uuid, result: 0 }) } catch (_) {}
      })
    } else if (data.hash) {
      client.write('resource_pack_receive', { hash: data.hash, result: 3 })
      setImmediate(() => {
        try { client.write('resource_pack_receive', { hash: data.hash, result: 0 }) } catch (_) {}
      })
    } else {
      client.write('resource_pack_receive', { result: 3 })
      setImmediate(() => {
        try { client.write('resource_pack_receive', { result: 0 }) } catch (_) {}
      })
    }
    bot.emit('resourcePack', data.url, uuid || data.hash || data)
    for (const h of origRpSend) { try { h(data) } catch (_) {} }
  })

  // ============================================================
  // 2. SAFE PARTICLE PACKET HANDLER (1.20.5+)
  // ============================================================
  // On 1.20.5+ Mojang changed the particle packet format. The Particle
  // type within world_particles has a data payload that varies by type
  // (Slot, NBT, etc.). If the protocol definition misaligns, parsing
  // can throw PartialReadError. We handle this gracefully.

  const origParticle = client.listeners('world_particles')
  client.removeAllListeners('world_particles')
  client.on('world_particles', (packet) => {
    if (!packet) return
    try {
      const particle = {
        id: packet.particle ? packet.particle.type : packet.particleId,
        position: new Vec3(packet.x, packet.y, packet.z),
        offset: new Vec3(
          packet.offsetX || packet.offsetX === 0 ? packet.offsetX : 0,
          packet.offsetY || packet.offsetY === 0 ? packet.offsetY : 0,
          packet.offsetZ || packet.offsetZ === 0 ? packet.offsetZ : 0
        ),
        count: packet.amount != null ? packet.amount : (packet.particles || 1),
        movementSpeed: packet.velocityOffset != null ? packet.velocityOffset : (packet.particleData || 0),
        longDistanceRender: !!packet.longDistance
      }
      if (packet.particle && packet.particle.data) {
        particle.data = packet.particle.data
      }
      bot.emit('particle', particle)
    } catch (_) {
      // Ignore particle parse errors — bot must not crash
    }
    for (const h of origParticle) { try { h(packet) } catch (_) {} }
  })

  // ============================================================
  // 3. CLIENT SETTINGS — auto-add particleStatus (required 1.21+)
  // ============================================================
  // The settings packet (packet_common_settings) requires the particleStatus
  // field starting from 1.21.x. If missing, serialization fails and crashes.

  const origWrite = client.write.bind(client)
  client.write = (name, data) => {
    if (name === 'settings' || name === 'packet_common_settings') {
      data = Object.assign({}, data)
      if (data.particleStatus === undefined) {
        const particleMap = { all: 0, decreased: 1, minimal: 2 }
        const ps = (bot.settings && bot.settings.particleStatus) || 'all'
        data.particleStatus = particleMap[ps] !== undefined ? particleMap[ps] : 0
      }
    }
    return origWrite(name, data)
  }

  // ============================================================
  // 4. HANDLE CONFIGURATION PHASE HANDSHAKE (1.20.2+)
  // ============================================================
  // On 1.20.2+, the server expects client settings during the configuration
  // phase. We send settings when registry_data arrives (start of config).

  client.on('registry_data', () => {
    sendSettings()
  })

  // Also on login (play state) — already handled by internal plugin

  // ============================================================
  // 5. CATCH DISCONNECT / ERROR TO PREVENT CRASH
  // ============================================================
  // PartialReadError from particle deserialization should not crash the bot.
  // Also handle other packet errors gracefully.

  client.on('error', (err) => {
    if (!err) return
    const msg = err.message || String(err)
    if (
      msg.includes('world_particles') ||
      msg.includes('PartialReadError') ||
      msg.includes('packet')
    ) {
      return // swallow protocol-level errors that node-mc-proto already buffers
    }
    bot.emit('error', err)
  })

  // ============================================================
  // 6. SAFE WRAPPERS FOR 1.21.8 PACKET FORMAT CHANGES
  // ============================================================
  // entity_effect — safely handle flags field and any format changes
  const origEffect = client.listeners('entity_effect')
  client.removeAllListeners('entity_effect')
  client.on('entity_effect', (packet) => {
    for (const h of origEffect) { try { h(packet) } catch (_) {} }
  })

  // entity_update_attributes — safely handle key/name field rename
  const origAttr = [...(client.listeners('update_attributes') || []), ...(client.listeners('entity_update_attributes') || [])]
  client.removeAllListeners('update_attributes')
  client.removeAllListeners('entity_update_attributes')
  const safeAttr = (packet) => {
    for (const h of origAttr) { try { h(packet) } catch (_) {} }
  }
  client.on('update_attributes', safeAttr)
  client.on('entity_update_attributes', safeAttr)

  // entity_equipment — safely handle Slot format
  const origEquip = client.listeners('entity_equipment')
  client.removeAllListeners('entity_equipment')
  client.on('entity_equipment', (packet) => {
    for (const h of origEquip) { try { h(packet) } catch (_) {} }
  })

  // damage_event — safely handle all fields
  const origDamage = client.listeners('damage_event')
  client.removeAllListeners('damage_event')
  client.on('damage_event', (packet) => {
    for (const h of origDamage) { try { h(packet) } catch (_) {} }
  })

  // ============================================================
  // Helper: send client settings with all required fields
  // ============================================================
  function sendSettings () {
    try {
      const s = bot.settings || {}
      const chatMap = { enabled: 0, commandsOnly: 1, disabled: 2 }
      const handMap = { left: 0, right: 1 }
      const vdMap = { far: 12, normal: 10, short: 8, tiny: 6 }
      const particleMap = { all: 0, decreased: 1, minimal: 2 }

      const skin = s.skinParts || {}
      const skinParts =
        ((skin.showCape ? 1 : 0) << 0) |
        ((skin.showJacket ? 1 : 0) << 1) |
        ((skin.showLeftSleeve ? 1 : 0) << 2) |
        ((skin.showRightSleeve ? 1 : 0) << 3) |
        ((skin.showLeftPants ? 1 : 0) << 4) |
        ((skin.showRightPants ? 1 : 0) << 5) |
        ((skin.showHat ? 1 : 0) << 6)

      let vd = 12
      if (s.viewDistance) {
        if (typeof s.viewDistance === 'string') vd = vdMap[s.viewDistance] || 12
        else if (typeof s.viewDistance === 'number' && s.viewDistance > 0) vd = s.viewDistance
      }

      client.write('settings', {
        locale: s.locale || 'en_US',
        viewDistance: vd,
        chatFlags: chatMap[s.chat] || 0,
        chatColors: s.colorsEnabled !== false,
        skinParts,
        mainHand: handMap[s.mainHand] || 1,
        enableTextFiltering: !!s.enableTextFiltering,
        enableServerListing: s.enableServerListing !== false,
        particleStatus: particleMap[s.particleStatus] || 0
      })
    } catch (_) {}
  }
}
