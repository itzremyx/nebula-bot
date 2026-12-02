const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');
const { getWarns } = require('../../../utils/database');
const { config: _config } = require('../../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warns')
    .setDescription('Liste les avertissements d\'un membre.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre dont voir les avertissements').setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions.has('ModerateMembers')) {
      return interaction.reply({
        embeds: [baseEmbed({ color: _config.errorColor, description: `${EMOJIS.error} Tu n\'as pas la permission d\'utiliser cette commande.` })],
        ephemeral: true
      });
    }

    const target = interaction.options.getUser('membre');
    const warns = getWarns(interaction.guildId, target.id);

    const embed = baseEmbed({
      title: `${EMOJIS.star} Avertissements de ${target.username}`,
      description: warns.length === 0 ? 'Ce membre n\'a aucun avertissement. ✨' : undefined
    });

    if (warns.length) {
      embed.addFields(warns.map((w, i) => ({
        name: `⚠️ #${i + 1}`,
        value: `**Raison:** ${w.reason}\n**Modérateur:** <@${w.moderatorId}>\n**Date:** <t:${Math.floor(new Date(w.timestamp).getTime() / 1000)}:F>`,
        inline: false
      })));
    }

    await interaction.reply({ embeds: [embed] });
  }
};
