const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('banner')
    .setDescription('Affiche la bannière d\'un membre.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre dont voir la bannière')),
  async execute(interaction) {
    const target = interaction.options.getUser('membre') || interaction.user;

    try {
      const fetchedUser = await interaction.client.users.fetch(target.id, { force: true });
      if (!fetchedUser.banner) {
        return interaction.reply({
          embeds: [baseEmbed({ color: 0xf59e0b, title: `⚠️ Cet utilisateur n\'a pas de bannière.` })],
          ephemeral: true
        });
      }

      await interaction.reply({
        embeds: [baseEmbed({
          title: `Bannière de ${fetchedUser.username}`,
          image: fetchedUser.bannerURL({ dynamic: true, size: 1024 }),
          footerText: 'Bannière'
        })]
      });
    } catch (err) {
      await interaction.reply({
        embeds: [baseEmbed({ color: 0xdc2626, title: `❌ Impossible de récupérer la bannière.` })],
        ephemeral: true
      });
    }
  }
};
