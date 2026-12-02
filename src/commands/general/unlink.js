const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, DIVIDER } = require('../../utils/embeds');
const { unlinkAccount, getLink } = require('../../utils/database');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unlink')
    .setDescription('Retire la liaison entre ton compte Discord et ton compte Minecraft.'),

  async execute(interaction) {
    const link = getLink(interaction.guildId, interaction.user.id);

    if (!link) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `${EMOJIS.warn}  Aucune liaison`,
          description: [
            'Ton compte Discord n\'est relié à aucun compte Minecraft.',
            '',
            DIVIDER,
            `${EMOJIS.info} Utilise \`/link <pseudo>\` pour en créer une.`
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    unlinkAccount(interaction.guildId, interaction.user.id);

    return interaction.reply({
      embeds: [baseEmbed({
        color: config.successColor,
        title: `${EMOJIS.success}  Liaison retirée`,
        description: [
          `Ton compte n'est plus relié à **${link.mcName}**.`,
          '',
          DIVIDER,
          `${EMOJIS.info} Tu peux en créer une nouvelle avec \`/link\`.`
        ].join('\n')
      })],
      ephemeral: true
    });
  }
};
