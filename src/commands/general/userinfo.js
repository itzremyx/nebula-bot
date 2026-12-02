const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Affiche les informations d\'un membre.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre dont voir les infos')),
  async execute(interaction) {
    const target = interaction.options.getUser('membre') || interaction.user;
    const member = interaction.guild.members.cache.get(target.id);

    const createdAt = Math.floor(target.createdTimestamp / 1000);
    const joinedAt = member ? Math.floor(member.joinedTimestamp / 1000) : null;

    const roles = member
      ? member.roles.cache.filter(r => r.id !== interaction.guild.id).map(r => `<@&${r.id}>`).join(', ') || 'Aucun rôle'
      : 'Aucun rôle';

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.info} Informations membre`,
        thumbnail: target.displayAvatarURL({ dynamic: true }),
        fields: [
          { name: '👤 Nom', value: target.username, inline: true },
          { name: '🏷️ Tag', value: target.tag, inline: true },
          { name: '🆔 ID', value: `\`${target.id}\``, inline: true },
          { name: '📅 Compte créé', value: `<t:${createdAt}:F>`, inline: true },
          { name: '🎮 Rejoint le', value: joinedAt ? `<t:${joinedAt}:F>` : 'Inconnu', inline: true },
          { name: '🏷️ Rôles', value: roles, inline: false },
          { name: '🤖 Bot', value: target.bot ? 'Oui' : 'Non', inline: true }
        ]
      })]
    });
  }
};
