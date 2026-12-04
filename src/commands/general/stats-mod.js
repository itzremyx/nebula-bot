const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { getModStats } = require('../../utils/database');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stats-mod')
    .setDescription('Affiche les statistiques de modération d\'un membre.')
    .addUserOption(option =>
      option.setName('membre')
        .setDescription('Le membre dont voir les stats (vide = votre propre profil)')),
  async execute(interaction) {
    const target = interaction.options.getUser('membre') || interaction.user;
    const stats = getModStats(interaction.guildId, target.id, 30);

    const modStats = stats[target.id] || {};

    const fields = [];
    let total = 0;

    if (modStats.WARN) {
      fields.push({ name: 'Avertissements', value: String(modStats.WARN), inline: true });
      total += modStats.WARN;
    }
    if (modStats.TIMEOUT) {
      fields.push({ name: 'Timeouts', value: String(modStats.TIMEOUT), inline: true });
      total += modStats.TIMEOUT;
    }
    if (modStats.BAN) {
      fields.push({ name: 'Bannissements', value: String(modStats.BAN), inline: true });
      total += modStats.BAN;
    }
    if (modStats.KICK) {
      fields.push({ name: 'Expulsions', value: String(modStats.KICK), inline: true });
      total += modStats.KICK;
    }
    if (modStats.SLOWMODE) {
      fields.push({ name: 'Slowmodes', value: String(modStats.SLOWMODE), inline: true });
      total += modStats.SLOWMODE;
    }
    // Ajustements manuels d'XP : ce sont aussi des actions de modération.
    const xpActions = (modStats.XP_GIVE ?? 0) + (modStats.XP_SET ?? 0) + (modStats.XP_RESET ?? 0);
    if (xpActions) {
      fields.push({ name: 'Ajustements d\'XP', value: String(xpActions), inline: true });
      total += xpActions;
    }

    if (fields.length === 0) {
      fields.push({ name: 'Aucun', value: 'Aucune action de modération enregistrée ces 30 derniers jours.', inline: false });
    }

    fields.push({ name: 'Total', value: String(total), inline: true });

    await interaction.reply({
      embeds: [baseEmbed({
        title: `Statistiques de modération - ${target.username}`,
        fields,
        thumbnail: target.displayAvatarURL({ dynamic: true })
      })]
    });
  }
};
