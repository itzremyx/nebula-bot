const { addXP, getGuildFeature } = require('../utils/database');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../utils/embeds');
const config = require('../config');

// Anti-spam : un seul gain d'XP par utilisateur et par serveur sur la fenêtre de cooldown
const levelingCooldowns = new Map();

/**
 * Attribue les rôles de récompense correspondant au niveau atteint.
 * Retourne la liste des rôles effectivement ajoutés.
 */
async function grantLevelRoles(member, level) {
  const tiers = Array.isArray(config.levelRoles) ? config.levelRoles : [];
  if (!tiers.length) return [];

  const granted = [];

  for (const tier of tiers) {
    if (!tier || !tier.roleId || level < tier.level) continue;
    if (member.roles.cache.has(tier.roleId)) continue;

    const role = member.guild.roles.cache.get(tier.roleId);
    if (!role) continue;

    // Ne jamais tenter d'ajouter un rôle au-dessus de celui du bot
    if (member.guild.members.me.roles.highest.position <= role.position) continue;

    const ok = await member.roles.add(role).then(() => true).catch(() => false);
    if (ok) granted.push(role);
  }

  return granted;
}

module.exports = {
  name: 'messageCreate',
  async execute(message) {
    if (message.author.bot) return;
    if (!message.guild) return;

    const xpEnabled = getGuildFeature(message.guild.id, 'xp_enabled');
    if (xpEnabled !== 'true') return;

    const now = Date.now();
    const userKey = `${message.author.id}-${message.guild.id}`;

    const cooldown = config.levelingCooldownMs ?? 60000;
    const last = levelingCooldowns.get(userKey);
    if (last && now - last < cooldown) return;
    levelingCooldowns.set(userKey, now);

    const xpGain = Math.floor(Math.random() * 5) + 5; // 5-9 XP
    const result = addXP(message.author.id, message.guild.id, xpGain);

    if (!result.leveledUp) return;

    // Rôles de récompense
    let granted = [];
    try {
      if (message.member) granted = await grantLevelRoles(message.member, result.level);
    } catch (err) {
      console.error('[leveling] Erreur attribution des rôles de niveau :', err.message);
    }

    const fields = [];
    if (granted.length) {
      fields.push({
        name: `${EMOJIS.shield} Récompense`,
        value: granted.map(r => `<@&${r.id}>`).join('\n')
      });
    }

    try {
      await message.channel.send({
        embeds: [baseEmbed({
          color: THEME.glow,
          title: `${EMOJIS.star}  Montée de niveau !`,
          description: [
            `${EMOJIS.sparkle} Bravo ${message.author}, tu atteins le **niveau ${result.level}** !`,
            '',
            DIVIDER,
            `${EMOJIS.info} Consulte ta progression avec \`/rank\`.`
          ].join('\n'),
          fields,
          footerText: 'Progression galactique'
        })]
      });
    } catch {
      // Salon non accessible : on ignore silencieusement
    }
  }
};
