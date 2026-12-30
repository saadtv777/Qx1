require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client, GatewayIntentBits, Events, SlashCommandBuilder, EmbedBuilder,
  PermissionFlagsBits, MessageFlags, ChannelType, InteractionContextType,
} = require('discord.js');

const CHAT_XP = [15, 25];      // نقاط كل رسالة (عشوائي)
const CHAT_COOLDOWN = 60_000;  // دقيقة بين كل رسالتين محسوبة
const VOICE_XP = 10;           // نقاط كل دقيقة مايك
const NAMES = { chat: 'الشات 💬', voice: 'المايك 🎙️' };

// ───── حفظ اللفلات (ما تترست إذا طفى البوت) ─────
const DB_FILE = path.join(__dirname, 'levels.json');
const data = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : {};

function save() {
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(data));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}
const getXp = (g, u, kind) => data[g]?.[u]?.[kind] ?? 0;
function setXp(g, u, kind, xp) {
  data[g] ??= {};
  data[g][u] ??= { chat: 0, voice: 0 };
  data[g][u][kind] = Math.max(0, xp);
  save();
}

// ───── حساب اللفل ─────
const xpForNext = (l) => 5 * l * l + 50 * l + 100;
function levelFromXp(xp) {
  let level = 0;
  while (xp >= xpForNext(level)) xp -= xpForNext(level++);
  return { level, current: xp, needed: xpForNext(level) };
}
function totalXpFor(level) {
  let total = 0;
  for (let l = 0; l < level; l++) total += xpForNext(l);
  return total;
}
// يرجع اللفل الجديد إذا ارتفع، وإلا null
function addXp(g, u, kind, amount) {
  const old = getXp(g, u, kind);
  setXp(g, u, kind, old + amount);
  const after = levelFromXp(old + amount).level;
  return after > levelFromXp(old).level ? after : null;
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

function announce(channel, userId, kind, level) {
  channel.send(`🎉 <@${userId}> وصلت لفل **${level}** في ${NAMES[kind]}`).catch(() => {});
}

// ───── لفل الشات ─────
const lastMessage = new Map();
client.on(Events.MessageCreate, (message) => {
  if (message.author.bot || !message.guild) return;
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  if (now - (lastMessage.get(key) ?? 0) < CHAT_COOLDOWN) return;
  lastMessage.set(key, now);
  const [min, max] = CHAT_XP;
  const amount = min + Math.floor(Math.random() * (max - min + 1));
  const level = addXp(message.guild.id, message.author.id, 'chat', amount);
  if (level) announce(message.channel, message.author.id, 'chat', level);
});

// ───── لفل المايك ─────
function voiceTick() {
  for (const guild of client.guilds.cache.values()) {
    for (const channel of guild.channels.cache.values()) {
      if (channel.type !== ChannelType.GuildVoice || channel.id === guild.afkChannelId) continue;
      // ما تنحسب لمن هو لحاله أو مسكر السماعة أو المايك
      const active = [...channel.members.values()].filter((m) =>
        !m.user.bot && !m.voice.selfDeaf && !m.voice.serverDeaf
        && !m.voice.selfMute && !m.voice.serverMute);
      if (active.length < 2) continue;
      for (const member of active) {
        const level = addXp(guild.id, member.id, 'voice', VOICE_XP);
        if (level) announce(channel, member.id, 'voice', level);
      }
    }
  }
}

// ───── تعريف الأوامر ─────
const command = (name, description, permission) => {
  const c = new SlashCommandBuilder().setName(name).setDescription(description)
    .setContexts(InteractionContextType.Guild);
  if (permission) c.setDefaultMemberPermissions(permission);
  return c;
};
const memberOption = (required = true) => (o) =>
  o.setName('العضو').setDescription('العضو').setRequired(required);
const kindOption = (o) => o.setName('النوع').setDescription('شات أو مايك').setRequired(true)
  .addChoices({ name: 'شات', value: 'chat' }, { name: 'مايك', value: 'voice' });
const amountOption = (o) => o.setName('العدد').setDescription('عدد اللفلات')
  .setRequired(true).setMinValue(1).setMaxValue(500);
const reasonOption = (o) => o.setName('السبب').setDescription('السبب');

const ADMIN = PermissionFlagsBits.Administrator;
const MOD = PermissionFlagsBits.ModerateMembers;
const BAN = PermissionFlagsBits.BanMembers;

// الصلاحية المطلوبة لكل أمر إداري
const REQUIRED = {
  زيادة_لفل: ADMIN, تنقيص_لفل: ADMIN, تصفير_لفل: ADMIN, تصفير_الكل: ADMIN,
  تايم: MOD, فك_تايم: MOD, باند: BAN, فك_باند: BAN,
};

const commands = [
  command('لفل', 'يعرض لفلك أو لفل عضو').addUserOption(memberOption(false)),
  command('توب', 'أعلى 5 في الشات والمايك'),
  command('زيادة_لفل', 'يزيد لفل عضو', ADMIN)
    .addUserOption(memberOption()).addStringOption(kindOption).addIntegerOption(amountOption),
  command('تنقيص_لفل', 'ينقص لفل عضو', ADMIN)
    .addUserOption(memberOption()).addStringOption(kindOption).addIntegerOption(amountOption),
  command('تصفير_لفل', 'يصفر لفل عضو', ADMIN).addUserOption(memberOption()),
  command('تصفير_الكل', 'يصفر لفلات السيرفر كله', ADMIN)
    .addStringOption((o) => o.setName('تأكيد').setDescription('اكتب: نعم').setRequired(true)),
  command('تايم', 'تايم أوت لعضو', MOD).addUserOption(memberOption())
    .addIntegerOption((o) => o.setName('الدقائق').setDescription('المدة بالدقائق')
      .setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption(reasonOption),
  command('فك_تايم', 'يفك التايم عن عضو', MOD).addUserOption(memberOption()),
  command('باند', 'يحظر عضو', BAN).addUserOption(memberOption()).addStringOption(reasonOption),
  command('فك_باند', 'يفك الحظر بالآيدي', BAN)
    .addStringOption((o) => o.setName('الايدي').setDescription('آيدي الشخص').setRequired(true)),
];

function hierarchyError(i, userId, member) {
  const { guild } = i;
  if ([i.user.id, guild.ownerId, client.user.id].includes(userId)) {
    return 'ما تقدر تطبق هذا على نفسك أو على المالك أو على البوت.';
  }
  if (member) {
    if (i.user.id !== guild.ownerId
      && member.roles.highest.comparePositionTo(i.member.roles.highest) >= 0) {
      return 'رتبة العضو مساوية لرتبتك أو أعلى.';
    }
    if (member.roles.highest.comparePositionTo(guild.members.me.roles.highest) >= 0) {
      return 'ارفع رتبة البوت فوق رتبة العضو.';
    }
  }
  return null;
}

async function handle(i) {
  const name = i.commandName;
  const g = i.guildId;
  const hidden = (content) => i.reply({ content, flags: MessageFlags.Ephemeral });

  if (REQUIRED[name] && !i.memberPermissions.has(REQUIRED[name])) {
    return hidden('ما عندك صلاحية لهذا الأمر.');
  }

  if (name === 'لفل') {
    const user = i.options.getUser('العضو') ?? i.user;
    const embed = new EmbedBuilder().setTitle(`لفل ${user.displayName}`)
      .setColor(0x5865f2).setThumbnail(user.displayAvatarURL());
    for (const [kind, title] of Object.entries(NAMES)) {
      const { level, current, needed } = levelFromXp(getXp(g, user.id, kind));
      embed.addFields({ name: title, value: `لفل **${level}**\n${current}/${needed} XP`, inline: true });
    }
    return i.reply({ embeds: [embed] });
  }

  if (name === 'توب') {
    const embed = new EmbedBuilder().setTitle('🏆 أعلى 5').setColor(0xf1c40f);
    for (const [kind, title] of Object.entries(NAMES)) {
      const lines = Object.entries(data[g] ?? {})
        .filter(([, v]) => v[kind] > 0)
        .sort((a, b) => b[1][kind] - a[1][kind])
        .slice(0, 5)
        .map(([id, v], n) => `**${n + 1}.** <@${id}> — لفل ${levelFromXp(v[kind]).level} (${v[kind]} XP)`);
      embed.addFields({ name: title, value: lines.join('\n') || 'لا يوجد أحد للحين' });
    }
    return i.reply({ embeds: [embed] });
  }

  if (name === 'تصفير_الكل') {
    if (i.options.getString('تأكيد').trim() !== 'نعم') return hidden('ألغيت العملية.');
    delete data[g];
    save();
    return i.reply('✅ تم تصفير لفلات السيرفر كله.');
  }

  if (name === 'فك_باند') {
    const id = i.options.getString('الايدي').trim();
    if (!/^\d{17,20}$/.test(id)) return hidden('اكتب آيدي صحيح (أرقام فقط).');
    try {
      await i.guild.members.unban(id, i.user.tag);
    } catch (error) {
      if (error.code === 10026) return hidden('هذا الشخص مو محظور.');
      throw error;
    }
    return i.reply(`✅ انفك الحظر عن <@${id}>`);
  }

  // باقي الأوامر تحتاج عضو
  const user = i.options.getUser('العضو');
  const member = await i.guild.members.fetch(user.id).catch(() => null);
  const reason = i.options.getString('السبب') ?? 'بدون سبب';

  if (name === 'زيادة_لفل' || name === 'تنقيص_لفل') {
    const kind = i.options.getString('النوع');
    const amount = i.options.getInteger('العدد') * (name === 'زيادة_لفل' ? 1 : -1);
    const current = levelFromXp(getXp(g, user.id, kind)).level;
    const level = Math.min(1000, Math.max(0, current + amount));
    setXp(g, user.id, kind, totalXpFor(level));
    return i.reply(`✅ صار لفل <@${user.id}> في ${NAMES[kind]}: **${level}**`);
  }

  if (name === 'تصفير_لفل') {
    for (const kind of Object.keys(NAMES)) setXp(g, user.id, kind, 0);
    return i.reply(`✅ تم تصفير لفل <@${user.id}>`);
  }

  const problem = hierarchyError(i, user.id, member);
  if (problem) return hidden(problem);

  if (name === 'باند') {
    await i.guild.members.ban(user.id, { reason: `${i.user.tag}: ${reason}` });
    return i.reply(`🔨 تم حظر <@${user.id}>. السبب: ${reason}`);
  }

  if (!member) return hidden('العضو مو موجود بالسيرفر.');

  if (name === 'تايم') {
    const minutes = i.options.getInteger('الدقائق');
    await member.timeout(minutes * 60_000, `${i.user.tag}: ${reason}`);
    return i.reply(`⏳ <@${user.id}> أخذ تايم ${minutes} دقيقة. السبب: ${reason}`);
  }

  if (name === 'فك_تايم') {
    await member.timeout(null, i.user.tag);
    return i.reply(`✅ انفك التايم عن <@${user.id}>`);
  }
}

client.on(Events.InteractionCreate, async (i) => {
  if (!i.isChatInputCommand() || !i.inGuild()) return;
  try {
    await handle(i);
  } catch (error) {
    console.error(error);
    const content = error.code === 50013
      ? 'البوت ما عنده صلاحية كافية. تأكد من صلاحياته وترتيب رتبته.'
      : 'صار خطأ، شوف الكونسول.';
    const payload = { c


                          const payload = { content, flags: MessageFlags.Ephemeral };
    await (i.replied || i.deferred ? i.followUp(payload) : i.reply(payload)).catch(() => {});
  }
});

// ───── تشغيل البوت ─────
client.once(Events.ClientReady, async (c) => {
  console.log(`✅ اشتغل البوت: ${c.user.tag}`);
  setInterval(() => {
    try { voiceTick(); } catch (error) { console.error(error); }
  }, 60_000);
  try {
    await c.application.commands.set(commands);
    console.log('✅ تم تسجيل الأوامر');
  } catch (error) {
    console.error(error);
  }
});

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ حط DISCORD_TOKEN في ملف .env');
  process.exit(1);
}
client.login(process.env.DISCORD_TOKEN);
