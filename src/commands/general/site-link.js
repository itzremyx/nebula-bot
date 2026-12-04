const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, THEME } = require('../../utils/embeds');
const config = require('../../config');
const auth = require('../../web/auth');

/**
 * Adresse publique du site, pour le lien donné dans l'embed.
 */
function siteUrl() {
  if (config.dashboardUrl) return String(config.dashboardUrl).replace(/\/+$/, '');
  const port = Number(config.dashboardPort) || 25718;
  return port === 80 ? 'http://localhost' : `http://localhost:${port}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('site-link')
    .setDescription('Obtient un code pour créer ton compte sur le site de Nebula.'),
  async execute(interaction) {
    const { code, expiresInMs } = auth.issueLinkCode(interaction.user.id);
    const minutes = Math.round(expiresInMs / 60000);
    const url = `${siteUrl()}/account`;

    await interaction.reply({
      embeds: [baseEmbed({
        color: THEME.accent,
        title: 'Code de liaison',
        description: [
          `Ouvre [le site](${url}) et saisis ce code pour créer ton compte.`,
          '',
          `Code \`${code}\``,
          `Valable \`${minutes}\` minutes, utilisable une seule fois.`,
          '',
          'Ce code prouve que tu es bien l\'auteur de la demande : ne le partage pas.'
        ].join('\n')
      })],
      ephemeral: true
    });
  }
};
