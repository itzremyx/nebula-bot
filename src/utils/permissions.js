const config = require('../config');

/**
 * Vérifie si un membre fait partie du staff.
 *
 * On se base sur des permissions Discord et, en complément, sur des IDs de
 * rôles configurés (`config.staffRoleIds`). On ne regarde plus le *nom* des
 * rôles : « Modérateur Minecraft » donné à un joueur suffisait à ouvrir les
 * commandes de staff, et renommer un rôle cassait tout.
 *
 * @param {import('discord.js').GuildMember|null} member
 * @param {import('discord.js').PermissionsBitField|null} memberPermissions
 *   Permissions effectives de l'interaction (`interaction.memberPermissions`).
 *   Si absentes, on retombe sur celles du membre.
 */
function isStaffMember(member, memberPermissions = null) {
  const permissions = memberPermissions ?? member?.permissions;
  if (permissions?.has?.('ManageChannels') || permissions?.has?.('Administrator')) {
    return true;
  }

  const configured = config.staffRoleIds ?? [];
  if (!configured.length || !member?.roles?.cache) return false;

  return configured.some(roleId => member.roles.cache.has(roleId));
}

module.exports = { isStaffMember };
