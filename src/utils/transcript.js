const fs = require('fs');
const path = require('path');

const TRANSCRIPT_DIR = path.join(__dirname, '..', '..', 'data', 'transcripts');

/**
 * Garantit l'existence du dossier de transcripts.
 */
function ensureDir() {
  if (!fs.existsSync(TRANSCRIPT_DIR)) {
    fs.mkdirSync(TRANSCRIPT_DIR, { recursive: true });
  }
}

/**
 * Échappe le contenu utilisateur pour l'insertion dans du HTML.
 */
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Met en forme le contenu d'un message (mentions, liens, code).
 */
function formatContent(content) {
  let html = escapeHtml(content);

  html = html.replace(/&lt;@!?(\d+)&gt;/g, '<span class="mention">@$1</span>');
  html = html.replace(/&lt;#(\d+)&gt;/g, '<span class="mention">#$1</span>');
  html = html.replace(/&lt;@&amp;(\d+)&gt;/g, '<span class="mention">@rôle</span>');
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\n/g, '<br>');

  return html;
}

/**
 * Génère un transcript HTML d'un salon et l'écrit sur disque.
 * Retourne { filePath, fileName, messageCount, html }.
 */
async function buildTranscript(channel, ticket) {
  ensureDir();

  const messages = [];
  let lastId;

  // Récupération par lots de 100, du plus récent au plus ancien
  while (messages.length < 1000) {
    const batch = await channel.messages.fetch({ limit: 100, before: lastId }).catch(() => null);
    if (!batch || batch.size === 0) break;

    messages.push(...batch.values());
    lastId = batch.last().id;
    if (batch.size < 100) break;
  }

  messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);

  const rows = messages.map(msg => {
    const author = msg.author;
    const avatar = author.displayAvatarURL({ extension: 'png', size: 64 });
    const time = new Date(msg.createdTimestamp).toLocaleString('fr-FR');
    const attachments = msg.attachments?.size
      ? `<div class="attachments">${[...msg.attachments.values()].map(a =>
        `<a href="${escapeHtml(a.url)}" target="_blank">${escapeHtml(a.name)}</a>`
      ).join(' ')}</div>`
      : '';
    const embeds = msg.embeds?.length
      ? `<div class="embed">${msg.embeds.map(e => {
        const parts = [];
        if (e.author?.name) parts.push(`<div class="embed-author">${escapeHtml(e.author.name)}</div>`);
        if (e.title) parts.push(`<div class="embed-title">${escapeHtml(e.title)}</div>`);
        if (e.description) parts.push(`<div class="embed-desc">${formatContent(e.description)}</div>`);
        if (e.fields?.length) {
          parts.push(e.fields.map(f =>
            `<div class="embed-field"><strong>${escapeHtml(f.name)}</strong><br>${formatContent(f.value)}</div>`
          ).join(''));
        }
        return parts.join('');
      }).join('')}</div>`
      : '';

    return `<div class="message">
      <img class="avatar" src="${avatar}" alt="">
      <div class="body">
        <div class="meta"><span class="author">${escapeHtml(author.tag)}</span><span class="time">${time}</span></div>
        <div class="content">${formatContent(msg.content) || '<em>—</em>'}</div>
        ${attachments}
        ${embeds}
      </div>
    </div>`;
  }).join('\n');

  const opened = ticket.createdAt ? new Date(ticket.createdAt).toLocaleString('fr-FR') : '—';
  const closed = new Date().toLocaleString('fr-FR');

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Transcript — ${escapeHtml(channel.name)}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 32px;
    font-family: 'Segoe UI', Roboto, system-ui, sans-serif;
    background: #0f172a; color: #e2e8f0;
  }
  header {
    max-width: 900px; margin: 0 auto 28px;
    padding: 24px 28px; border-radius: 16px;
    background: linear-gradient(135deg, #312e81, #7c3aed);
    box-shadow: 0 12px 32px rgba(124, 58, 237, .35);
  }
  header h1 { margin: 0 0 6px; font-size: 22px; }
  header p { margin: 0; opacity: .85; font-size: 14px; }
  header dl { display: flex; flex-wrap: wrap; gap: 24px; margin: 18px 0 0; }
  header dt { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; opacity: .7; }
  header dd { margin: 2px 0 0; font-weight: 600; font-size: 14px; }
  main { max-width: 900px; margin: 0 auto; }
  .message {
    display: flex; gap: 14px; padding: 12px 16px;
    border-radius: 12px; background: #1e293b; margin-bottom: 8px;
  }
  .avatar { width: 40px; height: 40px; border-radius: 50%; flex: 0 0 40px; }
  .body { flex: 1; min-width: 0; }
  .meta { display: flex; gap: 10px; align-items: baseline; margin-bottom: 4px; }
  .author { font-weight: 700; color: #a855f7; }
  .time { font-size: 12px; color: #64748b; }
  .content { line-height: 1.5; word-wrap: break-word; }
  .mention { background: rgba(124, 58, 237, .25); color: #c4b5fd; padding: 1px 5px; border-radius: 4px; }
  code { background: #0f172a; padding: 1px 5px; border-radius: 4px; font-size: 13px; }
  .attachments { margin-top: 6px; font-size: 13px; }
  .attachments a { color: #60a5fa; }
  .embed {
    margin-top: 8px; padding: 12px 16px; border-left: 4px solid #7c3aed;
    background: #0f172a; border-radius: 8px; font-size: 14px;
  }
  .embed-author { font-weight: 600; font-size: 12px; color: #a855f7; margin-bottom: 4px; }
  .embed-title { font-weight: 700; margin-bottom: 6px; }
  .embed-desc { line-height: 1.5; }
  .embed-field { margin-top: 8px; }
  .embed-field strong { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: #94a3b8; }
  footer { max-width: 900px; margin: 28px auto 0; text-align: center; font-size: 12px; color: #475569; }
</style>
</head>
<body>
<header>
  <h1>Transcript — ${escapeHtml(channel.name)}</h1>
  <p>Centre de support</p>
  <dl>
    <div><dt>Catégorie</dt><dd>${escapeHtml(ticket.category ?? '—')}</dd></div>
    <div><dt>Ouvert par</dt><dd>${escapeHtml(ticket.userEntry ?? ticket.userId ?? '—')}</dd></div>
    <div><dt>Ouvert le</dt><dd>${escapeHtml(opened)}</dd></div>
    <div><dt>Fermé le</dt><dd>${escapeHtml(closed)}</dd></div>
    <div><dt>Messages</dt><dd>${messages.length}</dd></div>
  </dl>
</header>
<main>
${rows || '<p style="text-align:center;color:#64748b">Aucun message dans ce ticket.</p>'}
</main>
<footer>Généré par Nebula le ${escapeHtml(closed)}</footer>
</body>
</html>`;

  const fileName = `transcript-${channel.id}-${Date.now()}.html`;
  const filePath = path.join(TRANSCRIPT_DIR, fileName);
  fs.writeFileSync(filePath, html, 'utf8');

  return { filePath, fileName, messageCount: messages.length, html };
}

/**
 * Supprime les transcripts plus vieux que `maxAgeDays`.
 * Sans ça, `data/transcripts/` grossit indéfiniment.
 * Retourne le nombre de fichiers supprimés.
 */
function pruneTranscripts(maxAgeDays = 30, now = Date.now()) {
  if (!fs.existsSync(TRANSCRIPT_DIR)) return 0;

  const cutoff = now - maxAgeDays * 24 * 60 * 60 * 1000;
  let removed = 0;

  for (const name of fs.readdirSync(TRANSCRIPT_DIR)) {
    if (!name.endsWith('.html')) continue;

    const filePath = path.join(TRANSCRIPT_DIR, name);
    try {
      const { mtimeMs } = fs.statSync(filePath);
      if (mtimeMs < cutoff) {
        fs.unlinkSync(filePath);
        removed += 1;
      }
    } catch (err) {
      console.warn(`[transcript] Nettoyage impossible de ${name} : ${err.message}`);
    }
  }

  return removed;
}

module.exports = { buildTranscript, pruneTranscripts, TRANSCRIPT_DIR };
