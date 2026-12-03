const { getWelcomeChannel } = require('../utils/database');
const { baseEmbed, THEME } = require('../utils/embeds');
const { applyAutoRoles } = require('../utils/roles');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member) {
    // Les auto-rôles sont indépendants du message de bienvenue : un serveur
    // peut vouloir donner un rôle à l'arrivée sans salon d'accueil.
    try {
      const granted = await applyAutoRoles(member);
      if (granted.length) {
        console.log(`[welcome] ${granted.length} rôle(s) donné(s) à ${member.user.tag}`);
      }
    } catch (err) {
      console.error('[welcome] Erreur attribution des auto-rôles :', err.message);
    }

    const channelId = getWelcomeChannel(member.guild.id);
    if (!channelId) return;

    try {
      const channel = await member.guild.channels.fetch(channelId);
      if (!channel || !channel.isTextBased()) return;

      const embed = baseEmbed({
        color: THEME.accent,
        author: {
          name: member.guild.name,
          iconURL: member.guild.iconURL({ dynamic: true, size: 128 })
        },
        title: member.user.username,
        description: [
          `Arrivée sur **${member.guild.name}**, membre \`${member.guild.memberCount}\`.`,
          '',
          'Lis les règles, puis présente-toi quand tu veux.'
        ].join('\n'),
        fields: [
          { name: 'Compte créé', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true }
        ],
        thumbnail: member.user.displayAvatarURL({ dynamic: true, size: 512 }),
        footerText: 'Bienvenue'
      });

      await channel.send({ content: `<@${member.user.id}>`, embeds: [embed] });
    } catch (err) {
      console.error('[welcome] Erreur lors de l\'envoi du message de bienvenue :', err.message);
    }
  }
};
