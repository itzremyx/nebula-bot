const { EmbedBuilder } = require('discord.js');
const { getWelcomeChannel } = require('../utils/database');
const { baseEmbed, EMOJIS } = require('../utils/embeds');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member) {
    const channelId = getWelcomeChannel(member.guild.id);
    if (!channelId) return;

    try {
      const channel = await member.guild.channels.fetch(channelId);
      if (!channel || !channel.isTextBased()) return;

      const embed = baseEmbed({
        title: `${EMOJIS.star} Nouveau membre dans la galaxie !`,
        description: `Bienvenue ${member} sur **${member.guild.name}** ! 🎉\nNous sommes maintenant **${member.guild.memberCount}** membres.`,
        fields: [
          { name: '👤 Compte créé', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
          { name: '📍 ID', value: `\`${member.user.id}\``, inline: true },
          { name: '🤖 Bot', value: member.user.bot ? 'Oui' : 'Non', inline: true }
        ],
        thumbnail: member.user.displayAvatarURL({ dynamic: true }),
        footerText: 'Nebula • Bienvenue dans la galaxie'
      });

      await channel.send({ content: `<@${member.user.id}>`, embeds: [embed] });

    } catch (err) {
      console.error('[welcome] Erreur lors de l\'envoi du message de bienvenue :', err.message);
    }
  }
};
