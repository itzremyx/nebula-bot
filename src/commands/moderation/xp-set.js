const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { mod } = require('../../utils/logger');
const { sendLog } = require('../../utils/modlog');
const { setXP, recordModAction, recordXPAdjustment } = require('../../utils/database');
const { formatXP } = require('../../utils/levels');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n\'as pas la permission d\'utiliser cette commande.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('xp-set')
    .setDescription('Fixe l\'XP exact d\'un membre.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre à modifier').setRequired(true))
    .addIntegerOption(option =>
      option.setName('valeur')
        .setDescription('XP total souhaité (le niveau est recalculé)')
        .setMinValue(0)
        .setMaxValue(1000000)
        .setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ManageGuild')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const value = interaction.options.getInteger('valeur');

    const { before, after } = setXP(target.id, interaction.guildId, value);

    recordXPAdjustment(interaction.guildId, {
      moderatorId: interaction.user.id,
      targetId: target.id,
      kind: 'set',
      xpBefore: before.xp,
      xpAfter: after.xp
    });
    recordModAction(interaction.guildId, interaction.user.id, 'XP_SET', target.id, `${before.xp} XP → ${after.xp} XP`);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `✅ XP fixé`,
        fields: [
          { name: 'Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: 'Modérateur', value: interaction.user.tag, inline: true },
          { name: 'Avant', value: `\`${formatXP(before.xp)}\` XP · niveau \`${before.level}\``, inline: true },
          { name: 'Après', value: `\`${formatXP(after.xp)}\` XP · niveau \`${after.level}\``, inline: true }
        ]
      })]
    });

    mod(`XP-SET | ${interaction.user.tag} (${interaction.user.id}) a fixé l'XP de ${target.tag} (${target.id}) à ${after.xp} (avant ${before.xp})`);
    await sendLog(interaction.client, {
      action: 'Fixation d\'XP',
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason: `${before.xp} XP (niveau ${before.level}) → ${after.xp} XP (niveau ${after.level})`
    });
  }
};
