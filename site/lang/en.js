/**
 * English strings — the site's default language.
 *
 * The HTML is authored in English, so this file mainly exists for two
 * reasons: keys used by page scripts (status messages, dynamic rows), and a
 * complete fallback when a French key is missing.
 */
(function () {
  'use strict';

  window.NEBULA_MESSAGES = window.NEBULA_MESSAGES || {};
  window.NEBULA_MESSAGES.en = {
    /* --- chrome ---------------------------------------------------------- */
    'nav.label': 'Main navigation',
    'lang.label': 'Language',
    'nav.groupBot': 'The bot',
    'nav.groupDocs': 'Documents',
    'nav.groupAccount': 'Account',
    'nav.overview': 'Overview',
    'nav.logs': 'Logs',
    'nav.levels': 'Levels',
    'nav.modules': 'Modules',
    'nav.account': 'Account',
    'nav.terms': 'Terms',
    'nav.privacy': 'Privacy',
    'nav.contact': 'Contact',
    'nav.updated': 'Last updated: 3 December 2026',
    'brand.meta': 'Moderation · Minecraft',

    /* --- overview -------------------------------------------------------- */
    'index.title': 'Nebula — verification dossier',
    'index.desc': 'Terms of service, privacy policy, logs and level configuration for the Nebula Discord bot.',
    'index.eyebrow': 'Discord verification dossier',
    'index.h1': 'Nebula — moderation bot for a Minecraft server',
    'index.lede':
      'Nebula moderates a community Minecraft server: warnings, bans, support tickets, suggestions, ' +
      'role assignment and XP progression. This page gathers the documents and data Discord expects ' +
      'to find before approving a public bot.',
    'index.brief1': 'Private application, limited to the servers it is explicitly invited to.',
    'index.brief2': 'No advertising, no data transferred to third parties.',
    'index.brief3': 'SQLite database on a single host, with no message history.',
    'index.brief4': 'The terms and the privacy policy are publicly available below.',
    'index.statCommands': 'slash commands',
    'index.statTables': 'SQLite tables',
    'index.statTrackers': 'trackers or ad networks',
    'index.h2Contents': 'What this dossier contains',
    'index.termsTitle': 'Terms of service',
    'index.termsDesc': 'Bot usage, expected behaviour, sanctions and termination.',
    'index.privacyTitle': 'Privacy policy',
    'index.privacyDesc': 'What is actually stored, retention periods, GDPR rights.',
    'index.logsTitle': 'Runtime logs',
    'index.logsDesc': 'The latest lines produced by the bot, filterable by level.',
    'index.levelsTitle': 'Level configuration',
    'index.levelsDesc': 'XP curve, simulator and the tiers saved straight to the database.',
    'index.modulesTitle': 'Modules',
    'index.modulesDesc': 'Every per-server setting: progression, voice, suggestions, welcome.',
    'index.accountTitle': 'Account and consents',
    'index.accountDesc': 'Stay signed in and record your acceptance, server by server.',
    'index.h2Scope': 'Technical scope',
    'index.tableCaption': 'What the bot reads and what it never requires',
    'index.thItem': 'Item',
    'index.thStatus': 'Status',
    'index.thDetail': 'Detail',
    'index.intents': 'Discord intents',
    'index.history': 'Message history',
    'index.historyStatus': 'Not read',
    'index.historyDetail': 'Message content is never stored, except for the XP gain.',
    'index.payments': 'Payment data',
    'index.paymentsStatus': 'None',
    'index.paymentsDetail': 'The bot is free and processes no payment.',
    'index.mojang': 'Mojang API',
    'index.mojangStatus': 'Conditional',
    'index.mojangDetail': 'Only called when the server runs in <code>premium</code> mode.',
    'index.footnote':
      'Nebula is a non-commercial community project. “Logs”, “Levels” and “Modules” only reach this ' +
      'bot’s own server: every calculation and preview runs in your browser.',

    /* --- terms ----------------------------------------------------------- */
    'terms.title': 'Terms of service — Nebula',
    'terms.desc': 'Terms of service for the Nebula Discord bot: usage, sanctions, liability and termination.',
    'terms.eyebrow': 'Legal document',
    'terms.h1': 'Terms of service',
    'terms.lede':
      'These terms govern the use of the <strong>Nebula</strong> Discord bot. By adding the bot to a ' +
      'server or by using any of its commands, you accept the following.',
    'terms.brief1': 'The bot is free, provided as is, with no availability guarantee.',
    'terms.brief2': 'You remain responsible for the commands you run.',
    'terms.brief3': 'Moderation sanctions are decided by the server staff, not by the bot.',
    'terms.brief4': 'This document may change; the date at the top of the page is authoritative.',
    'terms.h2_1': '1. Purpose',
    'terms.p_1a':
      'Nebula is a Discord bot built for moderation and community animation on a Minecraft server. ' +
      'It provides moderation commands (warnings, kicks, temporary bans), a support ticket system, ' +
      'suggestion collection, automatic role assignment, XP progression and Minecraft account linking.',
    'terms.p_1b':
      'The bot is operated by a private individual on a non-professional basis. It is neither ' +
      'published nor endorsed by Discord Inc.',
    'terms.h2_2': '2. Acceptance',
    'terms.p_2':
      'Adding the bot to a server constitutes acceptance of these terms by the person performing the ' +
      'invitation. Running a command constitutes acceptance by the member who runs it. If you do not ' +
      'accept these terms, remove the bot from the server and stop using its commands.',
    'terms.h2_3': '3. Permitted use',
    'terms.p_3': 'You agree to use Nebula in accordance with the following rules.',
    'terms.li_3a':
      'Comply with the <a href="https://discord.com/terms" rel="noopener">Discord terms of service</a> ' +
      'and its <a href="https://discord.com/guidelines" rel="noopener">community guidelines</a>.',
    'terms.li_3b':
      'Do not attempt to bypass permissions: moderation commands require the matching Discord permissions.',
    'terms.li_3c': 'Do not use the bot to harass, dox or target anyone.',
    'terms.li_3d': 'Do not automate bulk command calls in order to overload the service.',
    'terms.li_3e':
      'Do not use the ticket, suggestion or level systems to distribute unlawful content.',
    'terms.h2_4': '4. Moderation and sanctions',
    'terms.p_4a':
      'Nebula is a tool: it carries out the decisions made by the server staff. A warning, ban or kick ' +
      'issued through the bot is the responsibility of the server concerned and of its own rules, not ' +
      'of the bot’s operator.',
    'terms.p_4b':
      'Moderation data recorded by the bot may be read by the server staff and kept to preserve the ' +
      'traceability of decisions. See the <a href="privacy.html">privacy policy</a>.',
    'terms.h2_5': '5. Availability',
    'terms.p_5':
      'The bot is provided “as is”, with no guarantee of availability, accuracy or freedom from ' +
      'errors. It may be interrupted at any time, in particular for maintenance, updates or when ' +
      'Discord’s rate limits are exceeded. No compensation may be claimed on that basis.',
    'terms.h2_6': '6. Limitation of liability',
    'terms.p_6':
      'The operator cannot be held liable for direct or indirect damages resulting from the use of, ' +
      'or the inability to use, the bot, including data loss, service unavailability or the ' +
      'consequences of a moderation decision.',
    'terms.h2_7': '7. Termination',
    'terms.p_7':
      'The operator may remove the bot from a server, restrict access to its commands or discontinue ' +
      'the service without notice in the event of a breach of these terms or of abusive use. Users may ' +
      'stop using the bot at any time by removing it from the server.',
    'terms.h2_8': '8. Intellectual property',
    'terms.p_8':
      'The Nebula source code is distributed under the MIT licence. The “Nebula” name, the visual ' +
      'theme and the bot’s embeds remain associated with their author. Minecraft is a trademark of ' +
      'Mojang Studios, unaffiliated with this project.',
    'terms.h2_9': '9. Governing law',
    'terms.p_9':
      'These terms are governed by French law. In the event of a dispute, and failing an amicable ' +
      'resolution, French courts have sole jurisdiction. For any question, write to ' +
      '<a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a>.',
    'terms.h2_10': '10. Changes to these terms',
    'terms.p_10':
      'These terms may be updated to reflect a change in the bot or in the applicable regulations. ' +
      'The last update date appears at the top of the page. Continued use of the bot after a change ' +
      'constitutes acceptance of the new version.',
    'legal.footnote':
      'Last updated: 3 December 2026. Data controller: <code>h.a.t.i.n.g</code> — contact: ' +
      '<a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a>.',
    'legal.footnoteGdpr':
      'Last updated: 3 December 2026. Data controller: <code>h.a.t.i.n.g</code> — contact: ' +
      '<a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a>. Governing law: French, GDPR.',

    /* --- privacy --------------------------------------------------------- */
    'privacy.title': 'Privacy policy — Nebula',
    'privacy.desc': 'What the Nebula Discord bot actually stores, for how long, outgoing connections and GDPR rights.',
    'privacy.eyebrow': 'Legal document · GDPR',
    'privacy.h1': 'Privacy policy',
    'privacy.lede':
      'What the <strong>Nebula</strong> Discord bot records, why, for how long, and how to have it ' +
      'deleted. Each row of the tables below corresponds to a table the bot really creates.',
    'privacy.brief1': 'No message history is built or kept.',
    'privacy.brief2': 'Stored content is limited to moderation reasons, suggestions and Minecraft links.',
    'privacy.brief3': 'Data stays on a single SQLite host; no analytics processor.',
    'privacy.brief4': 'Message content is read only to count XP, and never stored.',
    'privacy.h2_1': '1. Data controller',
    'privacy.p_1':
      'The data controller is the bot operator, reachable under the Discord handle ' +
      '<code>h.a.t.i.n.g</code> and by email at <a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a>. ' +
      'The bot falls under the General Data Protection Regulation (GDPR), and the applicable law is ' +
      'French law.',
    'privacy.h2_2': '2. Data recorded',
    'privacy.p_2':
      'Nebula uses a local SQLite database (<code>data/nebula.sqlite</code>) containing the tables ' +
      'below. The columns listed are the ones actually written, not a theoretical schema.',
    'privacy.table1': 'Bot SQLite tables and associated data',
    'privacy.thTable': 'Table',
    'privacy.thData': 'Data',
    'privacy.thPurpose': 'Purpose',
    'privacy.tWarnsData': 'Sanctioned member ID, moderator ID, <span class="tag tag--warn">free-text reason</span>, timestamp, origin channel',
    'privacy.tWarnsUse': 'Warning tracking and decision traceability',
    'privacy.tModData': 'Moderator ID, action type, target ID, date, <span class="tag tag--warn">free-text reason</span>',
    'privacy.tModUse': 'Moderation statistics (<code>/stats-mod</code>) and case lookup (<code>/case</code>)',
    'privacy.tTicketsData': 'Opening ID, category, status, creation date',
    'privacy.tTicketsUse': 'Support ticket tracking',
    'privacy.tSuggestionsData': 'Author ID, <span class="tag tag--warn">suggestion content</span>, status',
    'privacy.tSuggestionsUse': 'Collecting and voting on community suggestions',
    'privacy.tXpData': 'Member ID, server ID, XP, level, date of the last counted message',
    'privacy.tXpUse': 'Progression shown by <code>/rank</code> and <code>/leaderboard</code>',
    'privacy.tLinksData': 'Minecraft username, UUID, verification status, link date',
    'privacy.tLinksUse': 'Associating a Minecraft account with a Discord member',
    'privacy.tRolesData': 'Server ID, role ID, button label',
    'privacy.tRolesUse': 'Self-service role panel',
    'privacy.tSettingsData': 'Server ID, configured channels, staff roles',
    'privacy.tSettingsUse': 'Per-server bot configuration',
    'privacy.tFeaturesData': 'Server ID, option name, value',
    'privacy.tFeaturesUse': 'Enabling or disabling modules',
    'privacy.tTicketMsgData': '<span class="tag tag--ok">Empty</span>',
    'privacy.tTicketMsgUse': 'Declared by the schema, never written by the bot',
    'privacy.tWebUsersData': 'Username, <span class="tag tag--warn">scrypt password hash and salt</span>, creation date, last sign-in',
    'privacy.tWebUsersUse': 'Account on this site, tied to your Discord identity by <code>/site-link</code>',
    'privacy.tWebSessionsData': 'Session token hash, account ID, last-seen and expiry dates',
    'privacy.tWebSessionsUse': 'Keeping you signed in without ever storing the cookie value itself',
    'privacy.tWebLinkCodesData': 'Single-use code, account ID, expiry date',
    'privacy.tWebLinkCodesUse': 'Proving your Discord identity at signup; the code is consumed then deleted',
    'privacy.tConsentsData': 'Account ID, server ID, document, <span class="tag tag--ok">version</span>, acceptance date',
    'privacy.tConsentsUse': 'Recording your acceptance of the terms and the privacy policy, server by server',
    'privacy.tGuildsData': 'Server ID, server name, last-seen date',
    'privacy.tGuildsUse': 'Listing the servers shared with the bot on the account page',
    'privacy.noteTitle': 'What is never recorded',
    'privacy.noteBody':
      'The content of your Discord messages, your attachments, your friend list, your private ' +
      'messages, your IP address or your email address. The bot builds no conversation history: ' +
      'message text is read in memory to award XP, then discarded.',
    'privacy.h2_3': '3. Legal basis',
    'privacy.li_3a':
      '<strong>Performance of the service</strong> (GDPR article 6.1.b): XP progression, roles, ' +
      'tickets and suggestions, which cannot work without the related identifiers.',
    'privacy.li_3b':
      '<strong>Legitimate interest</strong> (article 6.1.f): keeping the sanction register, required ' +
      'for the safety and consistency of moderation.',
    'privacy.li_3c':
      '<strong>Consent</strong> (article 6.1.a): linking a Minecraft account; the member chooses to ' +
      'request it and may withdraw it with <code>/unlink</code>.',
    'privacy.h2_4': '4. Retention periods',
    'privacy.thItem': 'Data',
    'privacy.thRetention': 'Retention',
    'privacy.rTranscripts': 'Ticket transcripts (HTML)',
    'privacy.rTranscriptsValue': '30 days, then deleted automatically when the bot starts',
    'privacy.rWarns': 'Warnings and moderation actions',
    'privacy.rWarnsValue': 'Until removed by the staff (<code>/clearwarns</code>) or the server is deleted',
    'privacy.rXp': 'XP progression',
    'privacy.rXpValue': 'Until the server is deleted or a reset is requested',
    'privacy.rLinks': 'Minecraft links',
    'privacy.rLinksValue': 'Until <code>/unlink</code> or the rejection of a pending request',
    'privacy.rSuggestions': 'Suggestions',
    'privacy.rSuggestionsValue': 'As long as the suggestion message exists on the server',
    'privacy.rWebSessions': 'Site sessions',
    'privacy.rWebSessionsValue': '180 days, then deleted; signing out deletes the session immediately',
    'privacy.rLinkCodes': 'Link codes',
    'privacy.rLinkCodesValue': 'A few minutes, and deleted as soon as the account is created',
    'privacy.rConsents': 'Consents',
    'privacy.rConsentsValue': 'As long as the account exists; a new document version asks again without erasing the past',
    'privacy.p_4':
      'Transcript retention is set by the <code>transcriptRetentionDays</code> configuration value, ' +
      'which defaults to <strong>30 days</strong>. Older files are purged at every start.',
    'privacy.h2_5': '5. Recipients',
    'privacy.p_5':
      'Data is never sold, rented or transferred for advertising purposes. It is accessible to:',
    'privacy.li_5a': 'the server staff, within the limits of their Discord permissions;',
    'privacy.li_5b': 'the bot operator, for technical maintenance;',
    'privacy.li_5c': 'Discord Inc., as the hosting platform for the service.',
    'privacy.h2_6': '6. Outgoing connections',
    'privacy.p_6':
      'The bot only makes the network calls strictly required to operate. No tracker, ad network or ' +
      'audience analytics service is embedded.',
    'privacy.table2': 'Third-party services contacted by the bot',
    'privacy.thService': 'Service',
    'privacy.thCondition': 'Condition',
    'privacy.thSent': 'Data sent',
    'privacy.sDiscord': 'Discord API',
    'privacy.sDiscordCondition': 'Always',
    'privacy.sDiscordSent': 'Discord identifiers required to run commands',
    'privacy.sMojang': 'Mojang API',
    'privacy.sMojangCondition': 'Only when the server runs in <code>premium</code> mode',
    'privacy.sMojangSent': 'Minecraft username, to resolve the official UUID',
    'privacy.sCrafatar': 'Crafatar',
    'privacy.sCrafatarCondition': 'Only for an account whose identity is proven',
    'privacy.sCrafatarSent': 'Minecraft UUID, to display the character’s head',
    'privacy.p_6b':
      'In <code>cracked</code> mode, which is the default, the Mojang API is never called: the UUID ' +
      'is computed locally from the username.',
    'privacy.h2_7': '7. Hosting and security',
    'privacy.p_7a':
      'The bot and its database are hosted on a single server. Database access is restricted to the ' +
      'operator. The bot’s authentication credentials are never published or committed. Data files ' +
      'and transcripts are excluded from the Git repository.',
    'privacy.p_7b':
      'No system is infallible, so these measures reduce the risk without eliminating it. In the ' +
      'event of an incident affecting personal data, the operator undertakes to inform the people ' +
      'concerned within the periods set by the GDPR.',
    'privacy.h2_8': '8. Site account and cookies',
    'privacy.cookieBody':
      'The site can be read without an account. If you create one with <code>/site-link</code>, a ' +
      'single cookie named <code>nebula_session</code> is set:',
    'privacy.thCookie': 'Cookie',
    'privacy.thCookieValue': 'Value',
    'privacy.thCookieLife': 'Lifetime',
    'privacy.thCookieFlags': 'Flags',
    'privacy.sessCookieValue': 'Opaque session token plus its HMAC signature, never the password',
    'privacy.sessCookieLife': '180 days, renewed on each visit',
    'privacy.sessCookieFlags': '<code>HttpOnly</code>, <code>SameSite=Lax</code>, <code>Secure</code> over HTTPS',
    'privacy.cookieBody2':
      'This cookie keeps you signed in across visits. It carries no advertising identifier and is ' +
      'never sent to a third party. Signing out deletes it and its session, and an expired session is ' +
      'removed from the database at the next startup.',
    'privacy.consentBody':
      'Consents are recorded per account <em>and</em> per server: accepting the terms on one server ' +
      'does not accept them on another. Each record stores the document, its version (currently ' +
      '<code>1.0</code>) and the date. Publishing a new version makes the previous acceptance ' +
      'outdated without erasing it: the site asks again and keeps the history.',
    'privacy.h2_9': '9. Your rights',
    'privacy.p_8': 'Under articles 15 to 22 of the GDPR, you have the following rights:',
    'privacy.li_8a': '<strong>Access</strong>: obtain a copy of the data concerning you.',
    'privacy.li_8b': '<strong>Rectification</strong>: correct inaccurate data.',
    'privacy.li_8c': '<strong>Erasure</strong>: request the deletion of your data.',
    'privacy.li_8d': '<strong>Restriction</strong>: temporarily restrict a contested processing operation.',
    'privacy.li_8e': '<strong>Objection</strong>: object to processing based on legitimate interest.',
    'privacy.li_8f': '<strong>Portability</strong>: receive your data in a readable format.',
    'privacy.p_8b':
      'To exercise these rights, write to <a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a> ' +
      'and include your Discord ID. A reply is given within one month at most. If a disagreement ' +
      'persists, you may contact the <a href="https://www.cnil.fr" rel="noopener">CNIL</a>.',
    'privacy.h2_10': '10. Deleting your data',
    'privacy.p_9': 'Several commands act directly, without going through the operator:',
    'privacy.li_9a': '<code>/unlink</code> — removes the link between your Discord account and your Minecraft username.',
    'privacy.li_9b': '<code>/clearwarns</code> — staff only, erases a member’s warnings.',
    'privacy.p_9b':
      'For a full deletion (XP, suggestions, remaining warnings), send an email request. Deletion is ' +
      'effective within 30 days, unless a legal retention obligation applies.',
    'privacy.h2_11': '11. Minors',
    'privacy.p_10':
      'Discord requires a minimum age of 13, or the legal age applicable in your country. The bot does ' +
      'not knowingly collect data beyond what this page describes. If you find that a minor has sent ' +
      'inappropriate personal data, report it to the contact address.',
    'privacy.h2_12': '12. Changes to this policy',
    'privacy.p_11':
      'This policy may be updated to follow a change in the bot or in the regulations. The last ' +
      'update date appears at the top of the page.',

    /* --- levels ---------------------------------------------------------- */
    'levels.title': 'Level configuration — Nebula',
    'levels.desc': 'Nebula XP curve and role tiers, saved straight into the bot database.',
    'levels.eyebrow': 'Configuration',
    'levels.h1': 'Levels and progression',
    'levels.lede':
      'Nebula’s XP curve and role tiers. The calculation follows the bot formula: ' +
      '<code>25 \u00d7 (level \u2212 1)\u00b2</code>, capped at level 100. Saved settings go straight ' +
      'into the database: no file to edit, no restart.',
    'levels.brief1': 'Each message awards between 15 and 25 XP, once per cooldown window.',
    'levels.brief2': 'Voice awards 2 XP per minute, doubled while screen sharing and tripled with the camera on.',
    'levels.brief3': 'Tiers saved from this page apply without a restart.',
    'levels.brief4': 'Progression can be disabled without a restart, through <code>/setup</code>.',
    'levels.noteTitle': 'Who can save',
    'levels.noteBody':
      'This page writes into the bot database. It needs a site account tied to a member of the ' +
      'server staff (permission <em>Manage Channels</em>, administrator, or a role listed in ' +
      '<code>staffRoleIds</code>). Without an account the page is only a calculator: ' +
      '<a href="account.html">sign in</a>.',
    'levels.h2Curve': 'Curve',
    'levels.cooldown': 'Cooldown window',
    'levels.cooldownAria': 'Cooldown window in seconds',
    'levels.cooldownHint':
      'One XP gain per member and per window. Bot default: <code>60</code> seconds.',
    'levels.tiersTitle': 'Role tiers',
    'levels.tiersMeta': 'level \u2192 role',
    'levels.addTier': 'Add a tier',
    'levels.reset': 'Reset',
    'levels.tiersHint': 'Right-click a role, then \u201cCopy ID\u201d to get its identifier.',
    'levels.levelAria': 'Tier level',
    'levels.roleAria': 'Role ID for tier',
    'levels.rolePlaceholder': 'Role ID',
    'levels.removeTier': 'Remove tier',
    'levels.thLevel': 'Level',
    'levels.thXp': 'Total XP',
    'levels.thMessages': 'Messages',
    'levels.thTime': 'Time',
    'levels.thRole': 'Role ID',
    'levels.emptyTiers': 'No tier: level rewards are disabled.',
    'levels.invalidTiers': 'No valid tier (level between 2 and 100).',
    'levels.missingId': 'Missing ID',
    'levels.invalidId': 'Invalid ID',
    'levels.h2Chart': 'XP required per level',
    'levels.chartCaption': 'Total XP to reach a given level',
    'levels.chartAria': 'Curve of the total XP required per level',
    'levels.linear': 'Linear',
    'levels.log': 'Log',
    'levels.legendXp': '<span class="swatch"></span> Cumulative XP',
    'levels.legendTier': '<span class="swatch swatch--muted"></span> configured tier',
    'levels.h2Estimate': 'Estimate per tier',
    'levels.estimateBody':
      'Level, XP to accumulate and the number of messages needed, assuming ' +
      '<strong>20 XP per message</strong> (the bot rolls between 15 and 25). The duration assumes ' +
      'one useful message per window.',
    'levels.tableCaption': 'Configured tiers, computed with the selected cooldown window',
    'levels.h2Save': 'Save to the bot',
    'levels.saveHint':
      'Saving goes through the signed-in account\u2019s session and writes into the bot database.',
    'levels.save': 'Save',
    'levels.accountLink': 'Account',
    'levels.state': 'Status',
    'levels.saveLoading': 'Loading\u2026',
    'levels.saveLoaded': 'Settings loaded',
    'levels.saveSignIn': 'Sign in as staff to save',
    'levels.saveSignedIn': 'Signed in as {user}',
    'levels.saveOffline': 'Server unreachable',
    'levels.saveNoRole': 'No tier with a valid ID',
    'levels.saveSending': 'Saving\u2026',
    'levels.saveDone': 'Saved',
    'levels.saveSkipped': 'Saved, {count} incomplete tier(s) skipped',
    'levels.saveAuth': 'Not authorised \u2014 staff only',
    'levels.modeStaff': 'signed in as {user}',
    'levels.modeToken': 'write enabled',
    'levels.modeReadOnly': 'read only',
    'levels.modeUnavailable': 'API unavailable',
    'levels.h2After': 'After saving',
    'levels.after1':
      'The change applies immediately: tier roles are granted on the next XP gain, without a restart.',
    'levels.after2': 'Enable progression if needed: <code>/setup</code> \u2192 \u201cXP progression\u201d.',
    'levels.after3':
      'Check the grant with <code>/rank</code>, then <code>/leaderboard</code> for the server ranking.',
    'levels.footnote':
      'The formulas used here are the ones from <code>src/utils/levels.js</code> and ' +
      '<code>src/events/leveling.js</code>. If the curve changes in the code, it changes on this ' +
      'page too: it is a computation, not an illustration.',

    /* --- logs ------------------------------------------------------------ */
    'logs.title': 'Runtime logs — Nebula',
    'logs.desc': 'Latest lines produced by the Nebula bot, filterable by level.',
    'logs.eyebrow': 'Diagnostics',
    'logs.h1': 'Runtime logs',
    'logs.lede':
      'The last lines written by the bot, kept locally. Nothing is sent anywhere: the page reads an ' +
      'export bundled with the site.',
    'logs.statTotal': 'lines',
    'logs.statErrors': 'errors',
    'logs.statSpan': 'time span',
    'logs.search': 'Search a line, a command, a member…',
    'logs.searchLabel': 'Search the logs',
    'logs.copy': 'Copy the visible lines',
    'logs.copyButton': 'Copy',
    'logs.copied': 'Copied',
    'logs.failed': 'Failed',
    'logs.empty': 'No line matches these filters.',
    'logs.count': 'lines',
    'logs.countFmt': '{shown} / {total} lines',
    'logs.h2': 'Entries',
    'logs.brief1': 'The bot reads <code>logs/bot.log</code> directly, refreshed every 20 seconds.',
    'logs.brief2': 'Account identifiers are shortened to four digits on each side before display.',
    'logs.brief3': 'Filtering and search run in your browser.',
    'logs.noteTitle': 'Two ways to read',
    'logs.noteBody':
      'Served by the bot, this page queries <code>/api/logs</code> and follows the file live. ' +
      'Opened from disk, it falls back to the frozen export produced by ' +
      '<code>node site/build-logs.js</code>: same format, data stopped at generation time.',
    'logs.all': 'All',
    'logs.info': 'Info',
    'logs.warn': 'Warning',
    'logs.error': 'Error',
    'logs.refresh': 'Refresh',
    'logs.clearButton': 'Clear the logs',
    'logs.clearConfirm': 'Delete every line of logs/bot.log? This cannot be undone.',
    'logs.clearDone': 'Logs cleared',
    'logs.clearFail': 'Clear failed',
    'logs.filterAria': 'Filter by level',
    'logs.loading': 'Loading the export…',
    'logs.exportMissing': 'Export not found. Run <code>node site/build-logs.js</code>.',
    'logs.liveStamp': 'Read at {time}',
    'logs.exportStamp': 'Export of {time}',
    'logs.unavailable': 'Logs temporarily unavailable',
    'logs.footnote':
      '<span id="generated">—</span> — Source: <code>logs/bot.log</code>. The file is not versioned; ' +
      'it stays on the machine hosting the bot.',

    /* --- modules --------------------------------------------------------- */
    'modules.title': 'Modules — Nebula',
    'modules.desc': 'Per-server Nebula settings: progression, voice, suggestions and welcome.',
    'modules.eyebrow': 'Configuration',
    'modules.h1': 'Modules',
    'modules.lede':
      'Every setting the bot needs a value for, grouped by module. Values are stored per server and ' +
      'apply at once, without a restart.',
    'modules.brief1': 'One field per value: switch, number or channel identifier.',
    'modules.brief2': 'Settings are stored in the bot database, server by server.',
    'modules.brief3': 'Nothing is applied until you press Save.',
    'modules.noteTitle': 'Who can save',
    'modules.noteBody':
      'Reading is open to anyone who can reach the site. Saving needs a site account tied to a member ' +
      'of the server staff (permission <em>Manage Channels</em>, administrator, or a role listed in ' +
      '<code>staffRoleIds</code>). Without an account the page stays read only: ' +
      '<a href="account.html">sign in</a>.',
    'modules.save': 'Save',
    'modules.reload': 'Reload',
    'modules.saved': 'Saved',
    'modules.saving': 'Saving…',
    'modules.unavailable': 'API unavailable',
    'modules.offline': 'Server unreachable',
    'modules.invalid': 'One value is out of range',
    'modules.guild': 'Server',
    'modules.guildAria': 'Server to configure',
    'modules.accountLink': 'Account',
    'modules.noGuild': 'No server known',
    'modules.noGroups': 'No setting to display.',
    'modules.groupMeta': '{count} settings',
    'modules.groupMetaOne': '{count} setting',
    'modules.signedInAs': 'Signed in as {user}',
    'modules.guest': 'Not signed in',
    'modules.saveSignedIn': 'Signed in as {user}',
    'modules.saveSignIn': 'Sign in as staff to save',
    'modules.saveAuth': 'Not authorised — staff only',
    'modules.defaultHint': 'Default: {value}',
    'modules.emptyChannel': 'Not configured',
    'modules.channelHint': 'Right-click the channel → Copy ID.',
    'modules.h2After': 'After saving',
    'modules.after1': 'The values are read on the next command: no restart, no file to edit.',
    'modules.after2':
      'Progression and its cooldown also appear on the <a href="levels.html">levels</a> page, which ' +
      'writes the same settings.',
    'modules.after3':
      'The same switches exist in Discord through <code>/setup</code>, for whoever prefers them there.',
    'modules.footnote':
      'The field list comes from <code>src/utils/modules.js</code>: it is the bot registry, not a copy. ' +
      'A setting added in the code appears here without touching this page.',
    'modules.group.progression': 'Progression',
    'modules.group.vocal': 'Voice',
    'modules.group.suggestions': 'Suggestions',
    'modules.group.accueil': 'Channels and welcome',
    'modules.modeStaff': 'staff session',
    'modules.modeReadOnly': 'read only',
    'modules.modeUnavailable': 'API unavailable',

    /* --- account --------------------------------------------------------- */
    'account.title': 'Account — Nebula',
    'account.desc': 'Sign in to record your acceptance of the terms and privacy policy, server by server.',
    'account.eyebrow': 'Account',
    'account.h1': 'Account and consents',
    'account.lede':
      'The site keeps you signed in. Your acceptance of the terms and the privacy policy is recorded ' +
      'per server, so each server you share with the bot has its own record.',
    'account.noteTitle': 'One code, one account',
    'account.noteBody':
      'Run <code>/site-link</code> on Discord to get a single-use code, then create your account here. ' +
      'The account is tied to your Discord identity: it cannot be created twice.',
    'account.signup': 'Create an account',
    'account.signin': 'Sign in',
    'account.username': 'Username',
    'account.password': 'Password',
    'account.code': 'Link code',
    'account.codeHint': 'From <code>/site-link</code>, valid for a few minutes.',
    'account.passwordHint': 'At least 10 characters.',
    'account.submitSignup': 'Create the account',
    'account.submitSignin': 'Sign in',
    'account.signout': 'Sign out',
    'account.signedInAs': 'Signed in as',
    'account.servers': 'Your servers',
    'account.noServers': 'No server known yet: invite the bot, then reload.',
    'account.consents': 'Documents',
    'account.accepted': 'Accepted',
    'account.pending': 'Pending',
    'account.accept': 'Accept',
    'account.accepting': 'Saving…',
    'account.privacyNote': 'The acceptance date is recorded per document and per server, with the document version.',
    'account.errCredentials': 'Wrong username or password.',
    'account.errCode': 'This code is invalid or has expired.',
    'account.errExists': 'This Discord account already has an account.',
    'account.errTaken': 'This username is taken.',
    'account.errShort': 'The password must be at least 10 characters.',
    'account.errUsername': '3 to 32 characters: letters, digits, dot, dash, underscore.',
    'account.errTooMany': 'Too many attempts. Wait a few minutes and try again.',
    'account.errGeneric': 'Something went wrong. Try again.',
    'account.errUnavailable': 'Accounts are disabled on this instance.',
    'account.okSignup': 'Account created. You stay signed in.',
    'account.okSignin': 'Signed in.',
    'account.okSignout': 'Signed out.',
    'account.okConsent': 'Acceptance recorded.',
    'account.h2Session': 'Session',
    'account.h2Forms': 'Sign in or create an account',
    'account.guildAria': 'Server whose consents to read',
    'account.formAria': 'Sign in or create an account',
    'account.codePlaceholder': 'ABC123',
    'account.modeSignin': 'sign in',
    'account.modeSignup': 'new account',
    'account.working': 'Sending…',
    'account.update': 'Update',
    'account.errSignedOut': 'Sign in again.',
    'account.errOffline': 'Server unreachable',
    'account.acceptedOn': 'Accepted v{version} on {date}',
    'account.pendingVersion': 'Pending (v{version})',
    'account.doc.terms': 'Terms of service',
    'account.doc.privacy': 'Privacy policy',
    'account.footnote':
      'The account only stores a username, a password hash and your Discord identifier. Nothing else ' +
      'is read from your servers, and <a href="privacy.html">the privacy policy</a> says what is kept.',
    'access.h2': 'Dashboard access',
    'access.intro':
      'Give another account read-only access, or read and write access to this server\'s settings. ' +
      'Access is tied to a Discord account identifier.',
    'access.idLabel': 'Discord account ID',
    'access.idPlaceholder': '000000000000000000',
    'access.idHint': 'Right-click the member, then Copy ID (developer mode). Digits only.',
    'access.levelLabel': 'Level',
    'access.levelRead': 'Read only',
    'access.levelWrite': 'Read and write',
    'access.grant': 'Grant access',
    'access.remove': 'Remove',
    'access.none': 'No access granted yet.',
    'access.owner': 'Owner: full access everywhere',
    'access.ok': 'Access saved.',
    'access.okRemoved': 'Access removed.',
    'access.errInvalid': 'Enter a Discord account ID: 17 to 20 digits.',
    'access.errOwner': 'This account is an owner: its access comes from the configuration file.',
    'access.errForbidden': 'Only an owner can change access.'
  };
})();
