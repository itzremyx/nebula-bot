const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');

function formatNumber(num) {
  return new Intl.NumberFormat('fr-FR').format(num);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Affiche les informations du serveur.'),
  async execute(interaction) {
    const guild = interaction.guild;
    const createdAt = Math.floor(guild.createdTimestamp / 1000);
    const memberCount = formatNumber(guild.memberCount);
    const onlineCount = formatNumber(guild.members.cache.filter(m => m.presence?.status === 'online').size);
    const idleCount = formatNumber(guild.members.cache.filter(m => m.presence?.status === 'idle').size);
    const dndCount = formatNumber(guild.members.cache.filter(m => m.presence?.status === 'dnd').size);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.planet} Informations du serveur`,
        thumbnail: guild.iconURL({ dynamic: true }) || undefined,
        fields: [
          { name: '🌌 Nom', value: guild.name, inline: true },
          { name: '🆔 ID', value: `\`${guild.id}\``, inline: true },
          { name: '👑 Propriétaire', value: `<@${guild.ownerId}>`, inline: true },
          { name: '📅 Créé le', value: `<t:${createdAt}:F>`, inline: true },
          { name: '👥 Membres', value: `${memberCount}\n🟢 ${onlineCount} 🌙 ${idleCount} 🔴 ${dndCount}`, inline: true },
          { name: '💬 Salons', value: String(guild.channels.cache.size), inline: true },
          { name: '🏷️ Rôles', value: String(guild.roles.cache.size), inline: true },
          { name: '🎭 Boosts', value: String(guild.premiumSubscriptionCount || 0), inline: true }
        ]
      })]
    });
  }
};
