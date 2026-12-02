const { SlashCommandBuilder } = require('discord.js');
const { buildHelpView } = require('../../utils/help');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Affiche les commandes de Nebula dans un menu par catégorie.'),

  async execute(interaction) {
    // Le sommaire s'affiche d'abord ; le menu déroulant permet ensuite
    // d'explorer chaque catégorie.
    const view = buildHelpView(interaction.guild, interaction.client.commands, null);

    await interaction.reply({ ...view, ephemeral: true });
  }
};
