const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { unlinkAccount, getLink } = require('../../utils/database');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unlink')
    .setDescription('Retire la liaison entre un compte Discord et un compte Minecraft.')
    .addUserOption(option =>
      option.setName('membre')
        .setDescription('[Staff] Retirer la liaison d\'un autre membre')
        .setRequired(false)),

  async execute(interaction) {
    const target = interaction.options.getUser('membre');

    // Retirer la liaison d'un autre membre est une action staff
    if (target && !interaction.memberPermissions?.has('ManageGuild')) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          title: `❌ Seul le staff peut retirer la liaison d'un autre membre.`
        })],
        ephemeral: true
      });
    }

    const user = target ?? interaction.user;
    const link = getLink(interaction.guildId, user.id);

    if (!link) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `⚠️ Aucune liaison`,
          description: [
            target
              ? `${target} n'a relié aucun compte Minecraft.`
              : 'Ton compte Discord n\'est relié à aucun compte Minecraft.',
            '',
            `Utilise \`/link <pseudo>\` pour en créer une.`
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    unlinkAccount(interaction.guildId, user.id);

    return interaction.reply({
      embeds: [baseEmbed({
        color: config.successColor,
        title: `✅ Liaison retirée`,
        description: [
          target
            ? `Le compte de ${target} n'est plus relié à **${link.mcName}**.`
            : `Ton compte n'est plus relié à **${link.mcName}**.`,
          '',
          `Tu peux en créer une nouvelle avec \`/link\`.`
        ].join('\n')
      })],
      ephemeral: true
    });
  }
};
