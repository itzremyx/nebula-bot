function snowflake(value) {
  return /^\d{17,20}$/.test(String(value ?? '').trim());
}

function validateConfig(config) {
  const problems = [];

  if (!config.dbPath || typeof config.dbPath !== 'string') {
    problems.push('dbPath est vide : la base SQLite ne peut pas être ouverte.');
  }

  if (config.dashboardEnabled) {
    const port = Number(config.dashboardPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      problems.push(`dashboardPort invalide (${config.dashboardPort}) : attendu un entier entre 1 et 65535.`);
    }
    if (!config.dashboardHost) {
      problems.push('dashboardHost est vide alors que le site est activé.');
    }
  }

  for (const key of ['embedColor', 'accentColor', 'errorColor', 'successColor', 'warningColor']) {
    if (!Number.isInteger(config[key])) {
      problems.push(`${key} doit être un entier (couleur 0xRRGGBB).`);
    }
  }

  if (config.token) {
    if (!snowflake(config.clientId)) {
      problems.push('clientId manquant ou invalide : attendu un identifiant de 17 à 20 chiffres.');
    }
    if (!snowflake(config.guildId)) {
      problems.push('guildId manquant ou invalide : attendu un identifiant de 17 à 20 chiffres.');
    }
  }

  return problems;
}

module.exports = { validateConfig, snowflake };
