const defaults = {

  token: '',
  clientId: '',
  guildId: '',

  modLogsChannelId: '',

  embedColor: 0x2b3038,
  accentColor: 0x1f3a5f,
  errorColor: 0xa8403f,
  successColor: 0x3f7d5c,
  warningColor: 0xa8823c,

  logDir: 'logs',
  dbPath: 'data/nebula.sqlite',

  backupDir: 'data/backups',

  levelingCooldownMs: 60000,

  dashboardEnabled: true,
  dashboardPort: 25718,
  dashboardHost: '0.0.0.0',

  dashboardToken: '',

  dashboardUrl: '',

  sessionSecret: '',

  dashboardSecureCookies: false,

  trustProxy: false,

  linkCodeTtlMinutes: 10,

  minecraftMode: 'cracked',

  requireLinkApproval: true,

  linkReviewChannelId: '',

  levelRoles: [

  ],

  staffRoleIds: [],

  webOwnerIds: [],

  maxPurgeCount: 100,

  transcriptRetentionDays: 30
};

function loadLocal() {
  if (process.env.NEBULA_TEST_CONFIG === '1') return {};

  try {
    return require('./config.local.js');
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND' && /config\.local/.test(error.message)) return {};
    throw error;
  }
}

module.exports = { ...defaults, ...loadLocal() };
