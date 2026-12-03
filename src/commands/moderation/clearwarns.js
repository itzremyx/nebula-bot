const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { mod } = require('../../utils/logger');
const { sendLog } = require('../../utils/modlog');
const { clearWarns } = require('../../utils/database');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n\'as pas la permission d\'utiliser cette commande.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clearwarns')
    .setDescription('Efface tous les avertissements d\'un membre.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre dont effacer les avertissements').setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ModerateMembers')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const removed = clearWarns(interaction.guildId, target.id);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `✅ Avertissements effacés`,
        fields: [
          { name: 'Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: 'Modérateur', value: interaction.user.tag, inline: true },
          { name: 'Supprimés', value: String(removed) }
        ]
      })]
    });

    mod(`CLEARWARNS | ${interaction.user.tag} (${interaction.user.id}) a effacé ${removed} avertissement(s) de ${target.tag} (${target.id})`);
    await sendLog(interaction.client, {
      action: 'Effacement d\'avertissements',
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason: `${removed} avertissement(s) effacé(s)`
    });
  }
};
