const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder
} = require('discord.js');

const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('./embeds');
const { getGuildFeature, setGuildFeature } = require('./database');

const MAX_BUTTONS = 25;
const CUSTOM_ID = 'roles_toggle';

/**
 * Construit l'embed du panel de rôles.
 */
function buildRolesEmbed(guild, roles) {
  return baseEmbed({
    color: THEME.accent,
    author: {
      name: `Nebula • ${guild.name}`,
      iconURL: guild.iconURL({ dynamic: true, size: 128 })
    },
    title: `${EMOJIS.galaxy}  Rôles auto-attribuables`,
    description: [
      `${EMOJIS.sparkle} Choisis les rôles qui te correspondent.`,
      '',
      '> Clique sur un bouton pour **obtenir** ou **retirer** un rôle.',
      '> Tu peux en cumuler autant que tu veux.',
      '',
      DIVIDER,
      `${EMOJIS.info} La liste est gérée par le staff.`
    ].join('\n'),
    fields: roles.length
      ? roles.map(r => ({
        name: `${EMOJIS.planet} ${r.name}`,
        value: `\`${r.members.size} membre(s)\``,
        inline: true
      }))
      : [{ name: `${EMOJIS.warn} Aucun rôle`, value: '*Le staff n\'a pas encore configuré d\'auto-rôle.*' }],
    thumbnail: guild.iconURL({ dynamic: true, size: 256 }),
    footerText: 'Menu de rôles'
  });
}

/**
 * Construit les composants du panel de rôles.
 * Au-delà de 25 rôles, on bascule sur un menu déroulant.
 */
function buildRolesComponents(roles) {
  if (roles.length <= MAX_BUTTONS) {
    const rows = [];
    let row = new ActionRowBuilder();

    roles.forEach((role, index) => {
      if (index > 0 && index % 5 === 0) {
        rows.push(row);
        row = new ActionRowBuilder();
      }
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`${CUSTOM_ID}:${role.id}`)
          .setLabel(role.name)
          .setStyle(ButtonStyle.Secondary)
      );
    });

    if (row.components.length) rows.push(row);
    return rows;
  }

  const select = new StringSelectMenuBuilder()
    .setCustomId(`${CUSTOM_ID}_select`)
    .setPlaceholder('✦ Choisir des rôles...')
    .setMinValues(0)
    .setMaxValues(25)
    .addOptions(roles.slice(0, 25).map(role => ({
      label: role.name,
      value: role.id,
      emoji: '🎭'
    })));

  return [new ActionRowBuilder().addComponents(select)];
}

/**
 * Publie (ou met à jour) le panel de rôles dans un salon.
 * Retourne l'ID du message publié.
 */
async function publishRolesPanel(channel, guild, roles) {
  const embed = buildRolesEmbed(guild, roles);
  const components = buildRolesComponents(roles);
  const existingId = getGuildFeature(guild.id, 'roles_panel_message_id');

  if (existingId) {
    try {
      const existing = await channel.messages.fetch(existingId);
      await existing.edit({ embeds: [embed], components });
      return existing.id;
    } catch {
      // Message supprimé : on en republie un neuf
    }
  }

  const message = await channel.send({ embeds: [embed], components });
  setGuildFeature(guild.id, 'roles_panel_message_id', message.id);
  return message.id;
}

/**
 * Résout les IDs d'auto-rôles d'un serveur en objets Role existants.
 */
function resolveAutoRoles(guild, roleIds) {
  return roleIds
    .map(id => guild.roles.cache.get(id))
    .filter(Boolean);
}

/**
 * Gère un clic sur un bouton du panel de rôles, ou une sélection multiple.
 */
async function handleRolesInteraction(interaction) {
  const config = require('../config');
  const { getAutoRoles } = require('./database');

  const allowed = getAutoRoles(interaction.guildId);
  if (!allowed.length) {
    return interaction.reply({
      embeds: [baseEmbed({
        color: config.errorColor,
        description: `${EMOJIS.error} Ce menu de rôles n'est plus actif.`
      })],
      ephemeral: true
    });
  }

  // Menu déroulant (plus de 25 rôles)
  if (interaction.isStringSelectMenu()) {
    const wanted = interaction.values.filter(id => allowed.includes(id));
    const member = interaction.member;
    const added = [];
    const removed = [];

    for (const roleId of allowed) {
      const role = interaction.guild.roles.cache.get(roleId);
      if (!role) continue;

      const has = member.roles.cache.has(roleId);
      const should = wanted.includes(roleId);

      if (should && !has) {
        await member.roles.add(role).catch(() => {});
        added.push(role.name);
      } else if (!should && has) {
        await member.roles.remove(role).catch(() => {});
        removed.push(role.name);
      }
    }

    return replyRolesResult(interaction, added, removed);
  }

  // Bouton : bascule un rôle unique
  const roleId = interaction.customId.split(':')[1];
  if (!allowed.includes(roleId)) {
    return interaction.reply({
      embeds: [baseEmbed({
        color: config.errorColor,
        description: `${EMOJIS.error} Ce rôle n'est pas auto-attribuable.`
      })],
      ephemeral: true
    });
  }

  const role = interaction.guild.roles.cache.get(roleId);
  if (!role) {
    return interaction.reply({
      embeds: [baseEmbed({
        color: config.errorColor,
        description: `${EMOJIS.error} Ce rôle n'existe plus.`
      })],
      ephemeral: true
    });
  }

  const me = interaction.guild.members.me;
  if (!me.permissions.has('ManageRoles') || me.roles.highest.position <= role.position) {
    return interaction.reply({
      embeds: [baseEmbed({
        color: config.errorColor,
        description: `${EMOJIS.error} Je ne peux pas gérer ce rôle : il est trop haut dans la hiérarchie.`
      })],
      ephemeral: true
    });
  }

  const has = interaction.member.roles.cache.has(roleId);
  const done = has
    ? await interaction.member.roles.remove(role).then(() => true).catch(() => false)
    : await interaction.member.roles.add(role).then(() => true).catch(() => false);

  if (!done) {
    return interaction.reply({
      embeds: [baseEmbed({
        color: config.errorColor,
        description: `${EMOJIS.error} Impossible de modifier ce rôle.`
      })],
      ephemeral: true
    });
  }

  return replyRolesResult(interaction, has ? [] : [role.name], has ? [role.name] : []);
}

/**
 * Réponse éphémère listant les rôles ajoutés/retirés.
 */
function replyRolesResult(interaction, added, removed) {
  const config = require('../config');

  if (!added.length && !removed.length) {
    return interaction.reply({
      embeds: [baseEmbed({
        color: THEME.deep,
        description: `${EMOJIS.info} Aucun changement.`
      })],
      ephemeral: true
    });
  }

  const lines = [];
  if (added.length) lines.push(`${EMOJIS.success} **Ajouté** ${EMOJIS.dot} ${added.join(', ')}`);
  if (removed.length) lines.push(`${EMOJIS.error} **Retiré** ${EMOJIS.dot} ${removed.join(', ')}`);

  return interaction.reply({
    embeds: [baseEmbed({
      color: added.length ? config.successColor : config.errorColor,
      title: `${EMOJIS.shield}  Rôles mis à jour`,
      description: lines.join('\n')
    })],
    ephemeral: true
  });
}

module.exports = {
  publishRolesPanel,
  buildRolesEmbed,
  buildRolesComponents,
  resolveAutoRoles,
  handleRolesInteraction,
  CUSTOM_ID
};
