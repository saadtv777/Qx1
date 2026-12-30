try { require('dotenv').config(); } catch {}
const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, PermissionFlagsBits: P } = require('discord.js');

// أي خطأ ينطبع في اللوق بدل ما يطفي البوت
process.on('unhandledRejection', (e) => console.error('خطأ:', e));
process.on('uncaughtException', (e) => console.error('خطأ:', e));

const NAMES = { chat: 'الشات 💬', voice: 'المايك 🎙️' };
const DB = path.join(__dirname, 'levels.json');
let data = {};
try { data = JSON.parse(fs.readFileSync(DB, 'utf8')) || {}; }
catch (e) {
  if (e.code !== 'ENOENT') {
    console.error('ملف levels.json خربان، حفظت منه نسخة:', e.message);
    try { fs.copyFileSync(DB, DB + '.bak'); } catch {}
  }
}
function save() {
  try { fs.writeFileSync(DB, JSON.stringify(data)); }
  catch (e) { console.error('ما قدرت أحفظ:', e.message); }
}

const getXp = (g, u, k) => data[g]?.[u]?.[k] ?? 0;
function setXp(g, u, k, xp) {
  data[g] ??= {};
  data[g][u] ??= { chat: 0, voice: 0 };
  data[g][u][k] = Math.max(0, xp);
}
const need = (l) => 5 * l * l + 50 * l + 100;
function info(xp) {
  let level = 0;
  while (xp >= need(level)) xp -= need(level++);
  return { level, xp, next: need(level) };
}
function totalFor(level) {
  let t = 0;
  for (let l = 0; l < level; l++) t += need(l);
  return t;
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildVoiceStates],
});
client.on('error', (e) => console.error('خطأ ديسكورد:', e.message));

function addXp(g, u, k, amount, channel) {
  const before = info(getXp(g, u, k)).level;
  setXp(g, u, k, getXp(g, u, k) + amount);
  save();
  const after = info(getXp(g, u, k)).level;
  if (after > before) {
    channel.send(`🎉 <@${u}> وصلت لفل **${after}** في ${NAMES[k]}`).catch(() => {});
  }
}

// لفل الشات: مرة كل دقيقة
const last = new Map();
client.on('messageCreate', (m) => {
  if (!m.guild || m.author.bot) return;
  const key = m.guild.id + m.author.id;
  if (Date.now() - (last.get(key) ?? 0) < 60_000) return;
  last.set(key, Date.now());
  addXp(m.guild.id, m.author.id, 'chat', 15 + Math.floor(Math.random() * 11), m.channel);
});

// لفل المايك: كل دقيقة، لازم شخصين أو أكثر
function voiceTick() {
  for (const guild of client.guilds.cache.values()) {
    for (const ch of guild.channels.cache.values()) {
      if (ch.type !== 2 || ch.id === guild.afkChannelId) continue;
      const active = [...ch.members.values()].filter((m) => !m.user.bot && !m.voice.mute && !m.voice.deaf);
      if (active.length < 2) continue;
      for (const m of active) addXp(guild.id, m.id, 'voice', 10, ch);
    }
  }
}

// الأوامر
const user = (required = true) => ({ type: 6, name: 'العضو', description: 'العضو', required });
const kind = { type: 3, name: 'النوع', description: 'شات أو مايك', required: true,
  choices: [{ name: 'شات', value: 'chat' }, { name: 'مايك', value: 'voice' }] };
const count = { type: 4, name: 'العدد', description: 'عدد اللفلات', required: true, min_value: 1, max_value: 500 };
const reason = { type: 3, name: 'السبب', description: 'السبب' };

const PERMS = {
  زيادة_لفل: P.Administrator, تنقيص_لفل: P.Administrator,
  تصفير_لفل: P.Administrator, تصفير_الكل: P.Administrator,
  تايم: P.ModerateMembers, فك_تايم: P.ModerateMembers,
  باند: P.BanMembers, فك_باند: P.BanMembers,
};
const cmd = (name, description, options = []) => ({
  name, description, options,
  ...(PERMS[name] && { default_member_permissions: String(PERMS[name]) }),
});
const commands = [
  cmd('لفل', 'يعرض اللفل', [user(false)]),
  cmd('توب', 'أعلى 5'),
  cmd('زيادة_لفل', 'يزيد لفل عضو', [user(), kind, count]),
  cmd('تنقيص_لفل', 'ينقص لفل عضو', [user(), kind, count]),
  cmd('تصفير_لفل', 'يصفر لفل عضو', [user()]),
  cmd('تصفير_الكل', 'يصفر السيرفر كله', [{ type: 3, name: 'تأكيد', description: 'اكتب: نعم', required: true }]),
  cmd('تايم', 'تايم أوت لعضو', [user(),
    { type: 4, name: 'الدقائق', description: 'المدة بالدقائق', required: true, min_value: 1, max_value: 40320 }, reason]),
  cmd('فك_تايم', 'يفك التايم', [user()]),
  cmd('باند', 'يحظر عضو', [user(), reason]),
  cmd('فك_باند', 'يفك الحظر', [{ type: 3, name: 'الايدي', description: 'آيدي الشخص', required: true }]),
];

async function handle(i) {
  const name = i.commandName;
  const g = i.guildId;
  const o = i.options;
  const say = (content) => i.editReply({ content });

  if (PERMS[name] && !i.memberPermissions.has(PERMS[name])) return say('ما عندك صلاحية.');

  if (name === 'لفل') {
    const u = o.getUser('العضو') ?? i.user;
    const lines = Object.entries(NAMES).map(([k, title]) => {
      const s = info(getXp(g, u.id, k));
      return `${title}: لفل **${s.level}** (${s.xp}/${s.next} XP)`;
    });
    return say(`<@${u.id}>\n${lines.join('\n')}`);
  }

  if (name === 'توب') {
    const parts = Object.entries(NAMES).map(([k, title]) => {
      const top = Object.entries(data[g] ?? {}).filter(([, v]) => v[k] > 0)
        .sort((a, b) => b[1][k] - a[1][k]).slice(0, 5)
        .map(([id, v], n) => `${n + 1}. <@${id}> — لفل ${info(v[k]).level}`);
      return `**${title}**\n${top.join('\n') || 'لا يوجد أحد'}`;
    });
    return say(`🏆 أعلى 5\n${parts.join('\n\n')}`);
  }

  if (name === 'تصفير_الكل') {
    if (o.getString('تأكيد').trim() !== 'نعم') return say('ألغيت العملية.');
    delete data[g];
    save();
    return say('✅ تم تصفير السيرفر كله.');
  }

  if (name === 'فك_باند') {
    const id = o.getString('الايدي').trim();
    if (!/^\d{17,20}$/.test(id)) return say('اكتب آيدي صحيح.');
    await i.guild.members.unban(id);
    return say(`✅ انفك الحظر عن <@${id}>`);
  }

  const u = o.getUser('العضو');

  if (name === 'زيادة_لفل' || name === 'تنقيص_لفل') {
    const k = o.getString('النوع');
    const change = o.getInteger('العدد') * (name === 'زيادة_لفل' ? 1 : -1);
    const level = Math.min(1000, Math.max(0, info(getXp(g, u.id, k)).level + change));
    setXp(g, u.id, k, totalFor(level));
    save();
    return say(`✅ صار لفل <@${u.id}> في ${NAMES[k]}: **${level}**`);
  }

  if (name === 'تصفير_لفل') {
    for (const k of Object.keys(NAMES)) setXp(g, u.id, k, 0);
    save();
    return say(`✅ تم تصفير <@${u.id}>`);
  }

  const guild = await i.guild.fetch();
  const me = await guild.members.fetchMe();
  const mod = await guild.members.fetch(i.user.id);
  const target = await guild.members.fetch(u.id).catch(() => null);
  if ([i.user.id, guild.ownerId, client.user.id].includes(u.id)) {
    return say('ما تقدر تطبقه على نفسك أو المالك أو البوت.');
  }
  if (target) {
    if (i.user.id !== guild.ownerId && target.roles.highest.comparePositionTo(mod.roles.highest) >= 0) {
      return say('رتبته مساوية لرتبتك أو أعلى.');
    }
    if (target.roles.highest.comparePositionTo(me.roles.highest) >= 0) {
      return say('ارفع رتبة البوت فوق رتبته.');
    }
  }
  const why = o.getString('السبب') ?? 'بدون سبب';

  if (name === 'باند') {
    await guild.members.ban(u.id, { reason: why });
    return say(`🔨 تم حظر <@${u.id}>. السبب: ${why}`);
  }
  if (!target) return say('العضو مو موجود بالسيرفر.');
  if (name === 'تايم') {
    const min = o.getInteger('الدقائق');
    await target.timeout(min * 60_000, why);
    return say(`⏳ <@${u.id}> أخذ تايم ${min} دقيقة. السبب: ${why}`);
  }
  await target.timeout(null);
  return say(`✅ انفك التايم عن <@${u.id}>`);
}

client.on('interactionCreate', async (i) => {
  if (!i.isChatInputCommand() || !i.inGuild()) return;
  try {
    await i.deferReply();
    await handle(i);
  } catch (e) {
    console.error(e);
    await i.editReply('صار خطأ. تأكد من صلاحيات البوت ورتبته.').catch(() => {});
  }
});

client.once('ready', async () => {
  console.log(`✅ اشتغل البوت: ${client.user.tag}`);
  setInterval(() => {
    try { voiceTick(); } catch (e) { console.error(e); }
  }, 60_000);
  try {
    await client.application.commands.set(commands, process.env.G_ID?.trim() || undefined);
    console.log('✅ تم تسجيل الأوامر');
  } catch (e) {
    console.error('فشل تسجيل الأوامر، تأكد من G_ID:', e.message);
  }
});

const token = process.env.DISCORD_TOKEN?.trim();
if (!token) {
  console.error('❌ المتغير DISCORD_TOKEN مو موجود');
  process.exit(1);
}
client.login(token).catch((e) => {
  console.error('❌ فشل تسجيل الدخول، تأكد من التوكن:', e.message);
  process.exit(1);
});
