const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { getWarns } = require('../../utils/database');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warns')
    .setDescription('Liste les avertissements d\'un membre.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre dont voir les avertissements').setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ModerateMembers')) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n\'as pas la permission d\'utiliser cette commande.` })],
        ephemeral: true
      });
    }

    const target = interaction.options.getUser('membre');
    const warns = getWarns(interaction.guildId, target.id);

    const embed = baseEmbed({
      title: `Avertissements de ${target.username}`,
      description: warns.length === 0 ? 'Ce membre n\'a aucun avertissement.' : undefined
    });

    if (warns.length) {
      embed.addFields(warns.map((w, i) => ({
        name: `#${i + 1}`,
        value: `**Raison:** ${w.reason}\n**Modérateur:** <@${w.moderatorId}>\n**Date:** <t:${Math.floor(new Date(w.timestamp).getTime() / 1000)}:F>`,
        inline: false
      })));
    }

    await interaction.reply({ embeds: [embed] });
  }
};
