const { modLogEmbed } = require('./embeds');
const { getGuildSetting } = require('./database');
const config = require('../config');

/**
 * Envoie un embed d'action de modération dans le salon configuré en base,
 * avec repli sur `modLogsChannelId` de src/config.js.
 */
async function sendLog(client, data) {
  const guildId = data.guildId;
  if (!guildId) return;

  let channelId = getGuildSetting(guildId, 'mod_logs_channel_id');
  if (!channelId) channelId = config.modLogsChannelId;
  if (!channelId) return;

  try {
    const channel = await client.channels.fetch(channelId);
    if (!channel || !channel.isTextBased()) return;
    await channel.send({ embeds: [modLogEmbed(data)] });
  } catch (err) {
    console.error('[modlog] Erreur lors de l\'envoi du journal de modération :', err.message);
  }
}

module.exports = { sendLog };
