const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, modLogEmbed, EMOJIS } = require('../../../utils/embeds');
const { mod } = require('../../../utils/logger');
const { sendLog } = require('../../../utils/modlog');
const { clearWarns } = require('../../../utils/database');
const config = require('../../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Tu n\'as pas la permission d\'utiliser cette commande.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clearwarns')
    .setDescription('Efface tous les avertissements d\'un membre.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre dont effacer les avertissements').setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions.has('ModerateMembers')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const warns = clearWarns(interaction.guildId, target.id);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.success} Avertissements effacés`,
        fields: [
          { name: '👤 Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: '🛡️ Modérateur', value: interaction.user.tag, inline: true },
          { name: '🗑️ Supprimés', value: String(warns.length) }
        ]
      })]
    });

    mod(`CLEARWARNS | ${interaction.user.tag} (${interaction.user.id}) a effacé ${warns.length} avertissement(s) de ${target.tag} (${target.id})`);
    await sendLog(interaction.client, {
      action: 'Effacement d\'avertissements',
      emoji: EMOJIS.success,
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason: `${warns.length} avertissement(s) effacé(s)`
    });
  }
};
