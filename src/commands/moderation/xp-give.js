const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { mod } = require('../../utils/logger');
const { sendLog } = require('../../utils/modlog');
const { addXP } = require('../../utils/database');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n\'as pas la permission d\'utiliser cette commande.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('xp-give')
    .setDescription('Ajoute (ou retire) de l\'XP à un membre.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre à créditer').setRequired(true))
    .addIntegerOption(option =>
      option.setName('montant')
        .setDescription('XP à ajouter, négatif pour retirer (ex : 250 ou -50)')
        .setMinValue(-1000000)
        .setMaxValue(1000000)
        .setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ManageGuild')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const amount = interaction.options.getInteger('montant');

    const result = addXP(target.id, interaction.guildId, amount);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `✅ XP ajusté`,
        description: `${amount >= 0 ? 'Ajout' : 'Retrait'} de \`${Math.abs(amount)}\` XP.`,
        fields: [
          { name: 'Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: 'Modérateur', value: interaction.user.tag, inline: true },
          { name: 'Total', value: `\`${result.xp}\` XP · niveau \`${result.level}\`` }
        ]
      })]
    });

    mod(`XP-GIVE | ${interaction.user.tag} (${interaction.user.id}) a ${amount >= 0 ? 'ajouté' : 'retiré'} ${Math.abs(amount)} XP à ${target.tag} (${target.id}) — total ${result.xp}`);
    await sendLog(interaction.client, {
      action: 'Ajustement d\'XP',
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason: `${amount >= 0 ? '+' : '-'}${Math.abs(amount)} XP · total ${result.xp} (niveau ${result.level})`
    });
  }
};
