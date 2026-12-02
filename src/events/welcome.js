const { getWelcomeChannel } = require('../utils/database');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../utils/embeds');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member) {
    const channelId = getWelcomeChannel(member.guild.id);
    if (!channelId) return;

    try {
      const channel = await member.guild.channels.fetch(channelId);
      if (!channel || !channel.isTextBased()) return;

      const embed = baseEmbed({
        color: THEME.accent,
        author: {
          name: `Nebula • ${member.guild.name}`,
          iconURL: member.guild.iconURL({ dynamic: true, size: 128 })
        },
        title: `${EMOJIS.sparkle}  Une nouvelle étoile rejoint la galaxie`,
        description: [
          `${EMOJIS.wave} Bienvenue ${member} !`,
          '',
          `Tu es le **${member.guild.memberCount}ᵉ** membre de **${member.guild.name}**.`,
          '',
          DIVIDER,
          `${EMOJIS.planet} N'hésite pas à lire les règles et à te présenter.`,
          `${EMOJIS.rocket} Que ton aventure commence sous les étoiles !`
        ].join('\n'),
        fields: [
          { name: `${EMOJIS.calendar} Compte créé`, value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
          { name: `${EMOJIS.moon} Membre n°`, value: `\`${member.guild.memberCount}\``, inline: true },
          { name: `${EMOJIS.star} Membre depuis`, value: `<t:${Math.floor(Date.now() / 1000)}:R>`, inline: true }
        ],
        thumbnail: member.user.displayAvatarURL({ dynamic: true, size: 512 }),
        footerText: 'Bienvenue dans la galaxie'
      });

      await channel.send({ content: `<@${member.user.id}>`, embeds: [embed] });
    } catch (err) {
      console.error('[welcome] Erreur lors de l\'envoi du message de bienvenue :', err.message);
    }
  }
};
