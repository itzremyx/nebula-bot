const config = require('../config');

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
