const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { version } = require('discord.js');
const config = require('../../config');

function formatUptime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${h}h ${m}m ${s}s`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('info')
    .setDescription('Informations sur le bot Nebula.'),
  async execute(interaction) {
    const client = interaction.client;
    const uptime = formatUptime(process.uptime());

    await interaction.reply({
      embeds: [baseEmbed({
        title: `À propos`,
        description:
          'Nebula gère un serveur communautaire Minecraft : modération, '
          + 'liaison des comptes Minecraft, niveaux et support par tickets.',
        fields: [
          { name: 'Serveurs', value: `\`${client.guilds.cache.size}\``, inline: true },
          { name: 'Utilisateurs', value: `\`${client.guilds.cache.reduce((acc, g) => acc + g.memberCount, 0)}\``, inline: true },
          { name: 'Bibliothèque', value: `\`discord.js v${version}\``, inline: true },
          { name: 'Temps de fonctionnement', value: `\`${uptime}\``, inline: true }
        ],
        thumbnail: client.user.displayAvatarURL()
      })]
    });
  }
};
