const { addXP, getGuildFeature, getMessageCooldown, setMessageCooldown } = require('../utils/database');
const { baseEmbed, THEME } = require('../utils/embeds');
const config = require('../config');

const levelingCooldowns = new Map();

const MESSAGE_XP_MIN = 15;
const MESSAGE_XP_MAX = 25;

const SWEEP_INTERVAL_MS = 10 * 60 * 1000;
setInterval(() => {
  const cooldown = config.levelingCooldownMs ?? 60000;
  const cutoff = Date.now() - cooldown;
  for (const [key, timestamp] of levelingCooldowns) {
    if (timestamp < cutoff) levelingCooldowns.delete(key);
  }
}, SWEEP_INTERVAL_MS).unref();

function takeCooldown(userId, guildId, now = Date.now()) {
  const cooldown = config.levelingCooldownMs ?? 60000;
  const key = `${userId}-${guildId}`;

  const last = Math.max(
    levelingCooldowns.get(key) ?? 0,
    getMessageCooldown(userId, guildId) ?? 0
  );
  if (last && now - last < cooldown) return false;

  levelingCooldowns.set(key, now);
  setMessageCooldown(userId, guildId, now);
  return true;
}

async function grantLevelRoles(member, level) {
  const tiers = Array.isArray(config.levelRoles) ? config.levelRoles : [];
  if (!tiers.length) return [];

  const granted = [];

  for (const tier of tiers) {
    if (!tier || !tier.roleId || level < tier.level) continue;
    if (member.roles.cache.has(tier.roleId)) continue;

    const role = member.guild.roles.cache.get(tier.roleId);
    if (!role) continue;

    if (member.guild.members.me.roles.highest.position <= role.position) continue;

    const ok = await member.roles.add(role).then(() => true).catch(() => false);
    if (ok) granted.push(role);
  }

  return granted;
}

async function announceLevelUp({ guild, member, userId, result, channel }) {
  let granted = [];
  try {
    if (member) granted = await grantLevelRoles(member, result.level);
  } catch (err) {
    console.error('[leveling] Erreur attribution des rôles de niveau :', err.message);
  }

  const fields = [];
  if (granted.length) {
    fields.push({
      name: 'Récompense',
      value: granted.map(r => `<@&${r.id}>`).join('\n')
    });
  }

  const target = channel
    ?? (guild && typeof guild.systemChannel?.send === 'function' ? guild.systemChannel : null);
  if (!target) return null;

  try {
    await target.send({
      embeds: [baseEmbed({
        color: THEME.accent,
        title: `Niveau ${result.level} atteint`,
        description: [
          `<@${userId}> passe au niveau \`${result.level}\`.`,
          '',
          'Progression disponible avec `/rank`.'
        ].join('\n'),
        fields,
        footerText: 'Niveaux'
      })]
    });
    return target;
  } catch (err) {

    console.error('[leveling] Message de montée de niveau non envoyé :', err.message);
    return null;
  }
}

module.exports = {
  name: 'messageCreate',
  takeCooldown,
  levelingCooldowns,
  grantLevelRoles,
  announceLevelUp,
  MESSAGE_XP_MIN,
  MESSAGE_XP_MAX,
  async execute(message) {
    if (message.author.bot) return;
    if (!message.guild) return;

    const xpEnabled = getGuildFeature(message.guild.id, 'xp_enabled');
    if (xpEnabled !== 'true') return;

    const now = Date.now();

    if (!takeCooldown(message.author.id, message.guild.id, now)) return;

    const span = MESSAGE_XP_MAX - MESSAGE_XP_MIN + 1;
    const xpGain = MESSAGE_XP_MIN + Math.floor(Math.random() * span);
    const result = addXP(message.author.id, message.guild.id, xpGain);

    if (!result.leveledUp) return;

    await announceLevelUp({
      guild: message.guild,
      member: message.member,
      userId: message.author.id,
      result,
      channel: message.channel
    });
  }
};
