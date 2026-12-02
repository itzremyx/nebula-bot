const { addXP } = require('../utils/database');
const { getGuildFeature } = require('../utils/database');
const { EMOJIS } = require('../utils/embeds');

module.exports = {
  name: 'messageCreate',
  async execute(message) {
    if (message.author.bot) return;
    if (!message.guild) return;

    const xpEnabled = getGuildFeature(message.guild.id, 'xp_enabled');
    if (xpEnabled !== 'true') return;

    const now = Date.now();
    const userKey = `${message.author.id}-${message.guild.id}`;

    // Anti-spam : 1 XP max par 60 secondes par utilisateur
    const last = levelingCooldowns.get(userKey);
    if (last && now - last < 60000) return;
    levelingCooldowns.set(userKey, now);

    const xpGain = Math.floor(Math.random() * 5) + 5; // 5-9 XP
    const result = addXP(message.author.id, message.guild.id, xpGain);

    if (result.leveledUp) {
      try {
        await message.channel.send({
          embeds: [{
            color: 0x7c3aed,
            title: `${EMOJIS.star} Montée de niveau !`,
            description: `Bravo ${message.author}! Tu es maintenant **niveau ${result.level}** ! 🎉`,
            footer: { text: 'Nebula • Progression galactique' }
          }]
        });
      } catch (err) {
        // Ignore si impossible d'envoyer
      }
    }
  }
};

const levelingCooldowns = new Map();
