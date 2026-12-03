const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Affiche l\'avatar d\'un membre.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre dont voir l\'avatar')),
  async execute(interaction) {
    const target = interaction.options.getUser('membre') || interaction.user;

    await interaction.reply({
      embeds: [baseEmbed({
        title: `Avatar de ${target.username}`,
        image: target.displayAvatarURL({ dynamic: true, size: 1024 }),
        footerText: 'Avatar'
      })]
    });
  }
};
