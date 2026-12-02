const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder
} = require('discord.js');

const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('./embeds');
const config = require('../config');

const CUSTOM_ID = 'help_category';

// Catégories affichées dans le menu, dans l'ordre.
// `blurb` sert de sous-titre dans l'embed de la catégorie.
const CATEGORIES = [
  {
    key: 'general',
    label: 'Général',
    emoji: EMOJIS.galaxy,
    blurb: 'Informations sur le serveur et ses membres.'
  },
  {
    key: 'community',
    label: 'Communauté',
    emoji: EMOJIS.sparkle,
    blurb: 'Suggestions, anecdotes et astronomie.'
  },
  {
    key: 'progression',
    label: 'Progression',
    emoji: EMOJIS.star,
    blurb: 'XP, niveaux et classement galactique.'
  },
  {
    key: 'minecraft',
    label: 'Minecraft',
    emoji: EMOJIS.planet,
    blurb: 'Liaison des comptes et profils de joueurs.'
  },
  {
    key: 'tickets',
    label: 'Tickets',
    emoji: EMOJIS.ticket,
    blurb: 'Support et fermeture des tickets.'
  },
  {
    key: 'moderation',
    label: 'Modération',
    emoji: EMOJIS.shield,
    blurb: 'Sanctions et gestion des membres.'
  },
  {
    key: 'config',
    label: 'Configuration',
    emoji: EMOJIS.gear,
    blurb: 'Mise en place de Nebula sur le serveur.'
  }
];

// Catégorie curatée de chaque commande. Une commande absente de cette table
// retombe sur la catégorie de son dossier (général ou modération).
const COMMAND_CATEGORY = {
  // Général
  help: 'general',
  info: 'general',
  ping: 'general',
  userinfo: 'general',
  serverinfo: 'general',
  avatar: 'general',
  banner: 'general',
  // Communauté
  suggest: 'community',
  'nebula-fact': 'community',
  astronomy: 'community',
  // Progression
  rank: 'progression',
  leaderboard: 'progression',
  // Minecraft
  link: 'minecraft',
  unlink: 'minecraft',
  whois: 'minecraft',
  // Tickets
  'ticket-close': 'tickets',
  // Modération
  warn: 'moderation',
  warns: 'moderation',
  clearwarns: 'moderation',
  kick: 'moderation',
  ban: 'moderation',
  unban: 'moderation',
  timeout: 'moderation',
  untimeout: 'moderation',
  purge: 'moderation',
  slowmode: 'moderation',
  addrole: 'moderation',
  removerole: 'moderation',
  'stats-mod': 'moderation',
  'link-approve': 'moderation',
  'link-reject': 'moderation',
  'link-review': 'moderation',
  // Configuration
  setup: 'config'
};

const FALLBACK_KEY = 'general';

/**
 * Catégorie d'une commande : table curatée, sinon dossier d'origine.
 */
function categoryOf(command) {
  const name = command.data.name;
  if (COMMAND_CATEGORY[name]) return COMMAND_CATEGORY[name];

  // `mod.category` est posé par le chargeur (src/index.js) d'après le dossier
  return command.category === 'moderation' ? 'moderation' : FALLBACK_KEY;
}

/**
 * Répartit les commandes chargées par catégorie.
 * Retourne un objet { [clé]: [{ name, description, staffOnly }] }.
 */
function groupCommands(commands) {
  const groups = {};

  for (const command of commands.values()) {
    const key = categoryOf(command);
    const entry = {
      name: command.data.name,
      description: command.data.description ?? 'Pas de description.',
      staffOnly: Boolean(command.data.default_member_permissions)
    };

    (groups[key] ??= []).push(entry);
  }

  for (const list of Object.values(groups)) {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }

  return groups;
}

/**
 * Catégories non vides, dans l'ordre déclaré.
 */
function visibleCategories(groups) {
  return CATEGORIES.filter(cat => groups[cat.key]?.length);
}

function authorOf(guild) {
  return {
    name: `Nebula • ${guild?.name ?? 'Serveur'}`,
    iconURL: guild?.iconURL?.({ dynamic: true, size: 128 })
  };
}

/**
 * Embed d'accueil : sommaire des catégories et invitation à ouvrir le menu.
 */
function buildOverviewEmbed(guild, groups) {
  const categories = visibleCategories(groups);
  const total = categories.reduce((sum, cat) => sum + groups[cat.key].length, 0);

  return baseEmbed({
    color: THEME.accent,
    author: authorOf(guild),
    title: `${EMOJIS.galaxy}  Centre d'aide`,
    description: [
      `${EMOJIS.sparkle} **${total}** commandes réparties en **${categories.length}** catégories.`,
      '',
      '> Choisis une catégorie dans le **menu déroulant** ci-dessous.',
      `> Une commande marquée ${EMOJIS.shield} demande des permissions de staff.`,
      '',
      DIVIDER,
      ...categories.map(cat => {
        const count = groups[cat.key].length;
        return `${cat.emoji} **${cat.label}** ${EMOJIS.dot} \`${count}\` commande(s)`;
      })
    ].join('\n'),
    thumbnail: guild?.iconURL?.({ dynamic: true, size: 256 }),
    footerText: 'Aide'
  });
}

/**
 * Embed détaillant une catégorie : chaque commande et sa description.
 */
function buildCategoryEmbed(guild, category, entries) {
  return baseEmbed({
    color: THEME.glow,
    author: authorOf(guild),
    title: `${category.emoji}  ${category.label}`,
    description: [
      `*${category.blurb}*`,
      '',
      DIVIDER,
      ...entries.map(entry => [
        `${entry.staffOnly ? EMOJIS.shield : EMOJIS.dot} **\`/${entry.name}\`**`,
        `> ${entry.description}`
      ].join('\n'))
    ].join('\n'),
    thumbnail: guild?.iconURL?.({ dynamic: true, size: 256 }),
    footerText: `Aide ${EMOJIS.dot} ${category.label}`
  });
}

/**
 * Menu déroulant des catégories, avec la catégorie courante présélectionnée.
 */
function buildHelpComponents(groups, selectedKey) {
  const categories = visibleCategories(groups);
  if (!categories.length) return [];

  const overview = new StringSelectMenuOptionBuilder()
    .setLabel('Sommaire')
    .setValue('overview')
    .setDescription('Vue d\'ensemble des catégories')
    .setEmoji(EMOJIS.comet);

  if (!selectedKey) overview.setDefault(true);

  const menu = new StringSelectMenuBuilder()
    .setCustomId(CUSTOM_ID)
    .setPlaceholder(`${EMOJIS.galaxy} Choisir une catégorie...`)
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(overview)
    .addOptions(categories.map(cat => {
      const option = new StringSelectMenuOptionBuilder()
        .setLabel(cat.label)
        .setValue(cat.key)
        .setDescription(`${groups[cat.key].length} commande(s)`)
        .setEmoji(cat.emoji);

      if (cat.key === selectedKey) option.setDefault(true);
      return option;
    }));

  return [new ActionRowBuilder().addComponents(menu)];
}

/**
 * Construit la vue (embed + menu) de la catégorie demandée.
 */
function buildHelpView(guild, commands, selectedKey) {
  const groups = groupCommands(commands);
  const categories = visibleCategories(groups);

  if (!categories.length) {
    return {
      embeds: [baseEmbed({
        color: config.warningColor,
        description: `${EMOJIS.warn} Aucune commande n'est chargée.`
      })],
      components: []
    };
  }

  // Sans clé (ou avec « overview »), on affiche le sommaire
  if (!selectedKey || selectedKey === 'overview') {
    return {
      embeds: [buildOverviewEmbed(guild, groups)],
      components: buildHelpComponents(groups, null)
    };
  }

  const key = categories.some(cat => cat.key === selectedKey) ? selectedKey : categories[0].key;
  const category = categories.find(cat => cat.key === key);

  return {
    embeds: [buildCategoryEmbed(guild, category, groups[key])],
    components: buildHelpComponents(groups, key)
  };
}

/**
 * Gère la sélection d'une catégorie dans le menu d'aide.
 * `overview: true` réaffiche le sommaire au lieu d'une catégorie.
 */
async function handleHelpInteraction(interaction) {
  const value = interaction.values[0];
  const groups = groupCommands(interaction.client.commands);
  const categories = visibleCategories(groups);

  if (value === 'overview') {
    return interaction.update({
      embeds: [buildOverviewEmbed(interaction.guild, groups)],
      components: buildHelpComponents(groups, null)
    });
  }

  if (!categories.some(cat => cat.key === value)) {
    return interaction.reply({
      embeds: [baseEmbed({
        color: config.errorColor,
        description: `${EMOJIS.error} Cette catégorie n'existe plus.`
      })],
      ephemeral: true
    });
  }

  return interaction.update(buildHelpView(interaction.guild, interaction.client.commands, value));
}

module.exports = {
  CATEGORIES,
  COMMAND_CATEGORY,
  CUSTOM_ID,
  categoryOf,
  groupCommands,
  visibleCategories,
  buildOverviewEmbed,
  buildCategoryEmbed,
  buildHelpComponents,
  buildHelpView,
  handleHelpInteraction
};
