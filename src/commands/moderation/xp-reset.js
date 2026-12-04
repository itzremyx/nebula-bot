const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { mod } = require('../../utils/logger');
const { sendLog } = require('../../utils/modlog');
const { resetXP, recordModAction, recordXPAdjustment } = require('../../utils/database');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n\'as pas la permission d\'utiliser cette commande.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('xp-reset')
    .setDescription('Remet à zéro l\'XP d\'un membre.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre à réinitialiser').setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ManageGuild')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const before = resetXP(target.id, interaction.guildId);

    recordXPAdjustment(interaction.guildId, {
      moderatorId: interaction.user.id,
      targetId: target.id,
      kind: 'reset',
      xpBefore: before.xp,
      xpAfter: 0
    });
    recordModAction(interaction.guildId, interaction.user.id, 'XP_RESET', target.id, `Avant : ${before.xp} XP`);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `✅ XP réinitialisé`,
        fields: [
          { name: 'Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: 'Modérateur', value: interaction.user.tag, inline: true },
          { name: 'Avant', value: `\`${before.xp}\` XP · niveau \`${before.level}\`` }
        ]
      })]
    });

    mod(`XP-RESET | ${interaction.user.tag} (${interaction.user.id}) a remis à zéro ${target.tag} (${target.id}) — avant ${before.xp} XP`);
    await sendLog(interaction.client, {
      action: 'Réinitialisation d\'XP',
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason: `Avant : ${before.xp} XP (niveau ${before.level})`
    });
  }
};
