const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, EmbedBuilder, Events } = require('discord.js');
const { joinVoiceChannel, entersState, VoiceConnectionStatus } = require('@discordjs/voice');

‎// ========= الإعدادات =========
const VOICE_CHANNEL_ID = '1583466325899214898';
const BANK_CHANNEL = '1580335584390422628';
const TRANSFER_CHANNEL = '1582711289304715335';
const LOG_CHANNEL = '1580581233061003395';
const TAX_USER = '1578795112547356920';
const BATTLE_PASS_ROLE = '1308096565440938134';
const SEASON_ROLE = '1581073978301350010';
const SALARY = 2000;
const DAY = 24 * 60 * 60 * 1000;

‎// ========= إعدادات العداد =========
const COUNTDOWN_CHANNEL = 'حط_آيدي_الروم_هنا';
const DURATION = 24 * 60 * 60 * 1000;

‎// ========= قاعدة البيانات =========
const DB_FILE = path.join(fs.existsSync('/data') ? '/data' : __dirname, 'data.json');
const db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : {};

function save() {
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db, null, 2));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}
function guildData(guildId) {
  db[guildId] ??= { money: {}, salary: {}, transferCount: 0 };
  return db[guildId];
}
const getMoney = (g, userId) => g.money[userId] ?? 0;

‎// ========= أدوات =========
const embed = (color, title, description) =>
  new EmbedBuilder().setColor(color).setTitle(title).setDescription(description);

const send = (message, payload) =>
  message.channel.send({ allowedMentions: { parse: [] }, ...payload });

function timeLeft(ms) {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h} ساعة و ${m} دقيقة و ${s} ثانية`;
}

‎// ========= الأوامر =========
async function balance(message) {
  if (message.channelId !== BANK_CHANNEL)
    return send(message, { content: '❌ هذا الأمر غير متاح في هذا الروم.' });

  const g = guildData(message.guildId);
  const e = embed(0xf1c40f, '🪙 محفظتك',
‎    `👤 العضو: ${message.author.username}\n💰 رصيدك: ${getMoney(g, message.author.id)} SAAD COINS`
  ).setTimestamp();
  await send(message, { embeds: [e] });
}

async function salary(message) {
  if (message.channelId !== BANK_CHANNEL) return;

  const g = guildData(message.guildId);
  const id = message.author.id;
  const left = (g.salary[id] ?? 0) + DAY - Date.now();
  if (left > 0)
    return send(message, { content: `❌ انتظر ${timeLeft(left)} لاستلام راتبك القادم.` });

  g.salary[id] = Date.now();
  g.money[id] = getMoney(g, id) + SALARY;
  save();

  const e = embed(0xf1c40f, '💰 الراتب اليومي',
‎    `تم إيداع راتبك بنجاح!\n\n💵 الراتب: ${SALARY} SAAD COINS\n🪙 رصيدك الجديد: ${g.money[id]} SAAD COINS`
  ).setTimestamp();
  await send(message, { embeds: [e] });
}

async function transfer(message, args) {
  if (message.channelId !== TRANSFER_CHANNEL) return;

  const fail = (text) => send(message, { content: text });
  const senderId = message.author.id;
  const receiverId = args[0]?.match(/^<@!?(\d+)>$/)?.[1];

  if (!receiverId || !message.mentions.users.has(receiverId)) return fail('❌ منشن المستلم.');
  if (receiverId === senderId) return fail('❌ لا يمكنك التحويل لنفسك.');
  if (!/^\d+$/.test(args[1] ?? '')) return fail('❌ أدخل مبلغاً صحيحاً.');

  const amount = Number(args[1]);
  if (amount < 5) return fail('❌ أقل تحويل هو 5.');

  const g = guildData(message.guildId);
  const oldSender = getMoney(g, senderId);
  if (oldSender < amount) return fail('❌ رصيدك غير كافٍ.');

  const oldReceiver = getMoney(g, receiverId);
  const tax = Math.round((amount * 1.5) / 100);
  const receive = amount - tax;

  g.money[senderId] = oldSender - amount;
  g.money[receiverId] = oldReceiver + receive;
  g.money[TAX_USER] = getMoney(g, TAX_USER) + tax;
  g.transferCount += 1;
  save();

  const log = `💰 SAAD COINS | TRANSFER

🆔 رقم العملية: #SC-${g.transferCount}

‎📤 خصم من الحساب
‎👤 العضو: <@${senderId}>
‎💸 المبلغ الخارج: ${amount} SAAD COINS
‎💳 الرصيد السابق: ${oldSender}
‎💳 الرصيد الحالي: ${getMoney(g, senderId)}

‎📥 إيداع في الحساب
‎👤 العضو: <@${receiverId}>
‎💰 المبلغ الداخل: ${receive} SAAD COINS
‎💳 الرصيد السابق: ${oldReceiver}
‎💳 الرصيد الحالي: ${getMoney(g, receiverId)}

‎🧾 الضريبة: ${tax} SAAD COINS

‎🟢 الحالة: ناجحة`;

  const e = embed(0xf1c40f, '💰 SAAD COINS | TRANSFER',
‎    `✅ تم التحويل بنجاح!\n\n👤 المستلم: <@${receiverId}>\n💸 المبلغ: ${amount}\n🧾 الضريبة: ${tax}\n💰 وصل للمستلم: ${receive} SAAD COINS`
  );
  await send(message, { embeds: [e] });

  try {
    const channel = await message.client.channels.fetch(LOG_CHANNEL);
    await channel.send({ content: log, allowedMentions: { users: [senderId, receiverId] } });
  } catch (err) {
    console.error('تعذر إرسال سجل التحويل:', err.message);
  }
}

async function top(message) {
  const g = guildData(message.guildId);
  const sorted = Object.entries(g.money).sort((a, b) => b[1] - a[1]).slice(0, 10);

  const names = await Promise.all(sorted.map(async ([id]) => {
    const user = await message.client.users.fetch(id).catch(() => null);
    return user ? user.username.replace(/([_*~`|])/g, '\\$1') : 'غير معروف';
  }));

  const medals = ['🥇 1.', '🥈 2.', '🥉 3.'];
  const lines = Array.from({ length: 10 }, (_, i) =>
    `${medals[i] ?? `${i + 1}.`} ${names[i] ? `${names[i]} — ${fmt(sorted[i][1])}` : '—'}`);

  const e = embed(0xffd700, '🪙 محفظتك',
‎    `👤 العضو: ${message.author.username}\n💰 رصيدك: ${getMoney(g, message.author.id)} SAAD COINS\n\n━━━━━━━━━━━━━━\n🏆 أغنى أعضاء SAAD COINS\n\n${lines.join('\n')}`
  ).setFooter({ text: 'SAAD COINS' });
  await send(message, { embeds: [e] });
}

‎// ========= المتجر =========
const EXTRA = [
  { num: '11', name: 'Dust', emoji: '✨', price: 500, role: '1583880910577868851' },
  { num: '12', name: 'Pebble', emoji: '🪨', price: 1000, role: '1583880697284657272' },
  { num: '13', name: 'Meteorite', emoji: '🌠', price: 2000, role: '1583880522440908930' },
  { num: '14', name: 'Asteroid', emoji: '☄️', price: 3000, role: '1583880322297372682' },
  { num: '15', name: 'Lunar', emoji: '🌙', price: 4000, role: '1583880167606980628' },
];

const RANKS = [
  { name: 'Moon', emoji: '🌙', price: 1000, role: '1581074514417033246' },
  { name: 'Earth', emoji: '🌍', price: 2000, role: '1581074682361290834' },
  { name: 'Mars', emoji: '🔴', price: 3500, role: '1581075073195053109' },
  { name: 'Star', emoji: '⭐', price: 5000, role: '1581075576159080458' },
  { name: 'Comet', emoji: '☄️', price: 7500, role: '1581075649139965952' },
  { name: 'Saturn', emoji: '🪐', price: 10000, role: '1581075173736448170' },
  { name: 'Nebula', emoji: '🌌', price: 15000, role: '1581075715279945840' },
  { name: 'Astronaut', emoji: '🚀', price: 20000, role: '1581075879063326771' },
  { name: 'Galaxy', emoji: '✨', price: 25000, role: '1581075796024369294' },
  { name: 'Cosmic Legend', emoji: '👑', price: 30000, role: '1581077661394927797' },
];
const fmt = (n) => n.toLocaleString('en-US');
const buying = new Set();

async function store(message) {
  const member = await message.guild.members.fetch({ user: message.author.id, force: true });
  const line = (num, r) => `${r.emoji} **${num} — ${r.name}** | ${fmt(r.price)} SC`;

  const free = EXTRA.map((r) => line(r.num, r)).join('\n');
  const season = member.roles.cache.has(BATTLE_PASS_ROLE)
    ? RANKS.map((r, i) => line(i + 1, r)).join('\n') + '\n📌 تُشترى بالترتيب.'
‎    : '🔒 تحتاج Battle Pass (14,999 SC)\nللشراء: `!شراء باتل`';

  const e = embed(0xffd700, '🛒 متجر SAAD COINS',
‎    `**⭐ رتب عامة (بدون Battle Pass)**\n${free}\n\n━━━━━━━━━━━━━━\n\n**🌌 رتب Season 6**\n${season}\n\n━━━━━━━━━━━━━━\n🛍️ للشراء: \`!شراء رقم الرتبة\``);
  await send(message, { embeds: [e] });
}

async function charge(message, member, price, roles) {
  const g = guildData(message.guildId);
  const id = message.author.id;
  g.money[id] = getMoney(g, id) - price;
  save();
  try {
    await member.roles.add(roles);
    return true;
  } catch (err) {
    g.money[id] = getMoney(g, id) + price;
    save();
    console.error('تعذر إعطاء الرتبة:', err.message);
    await send(message, { content: '❌ ما قدرت أعطيك الرتبة، تم إرجاع المبلغ. كلم الإدارة.' });
    return false;
  }
}

async function buy(message, args) {
  const key = `${message.guildId}:${message.author.id}`;
  if (buying.has(key)) return;
  buying.add(key);
  try {
    const item = args.join(' ');
    const rank = /^([1-9]|10)$/.test(item) ? Number(item) - 1 : -1;
    const say = (content) => send(message, { content });

    const extra = EXTRA.find((x) => x.num === item);
    if (item !== 'باتل' && rank === -1 && !extra) return await say('❌ المنتج غير موجود. اكتب !متجر.');

    const member = await message.guild.members.fetch({ user: message.author.id, force: true });
    const has = (role) => member.roles.cache.has(role);
    const money = getMoney(guildData(message.guildId), message.author.id);

    if (item === 'باتل') {
      const price = 14999;
      if (has(BATTLE_PASS_ROLE)) return await say('❌ أنت تملك Battle Pass بالفعل.');
      if (money < price)
        return await say(`❌ رصيدك غير كافٍ.\n💰 المطلوب: ${fmt(price)}\n💳 رصيدك: ${money}`);
      if (!(await charge(message, member, price, [BATTLE_PASS_ROLE, SEASON_ROLE]))) return;
      return await say(`🎟️ مبروك! فعلت Battle Pass و Season 6\n💸 المسحوب: ${fmt(price)}\n💵 رصيدك: ${fmt(money - price)}`);
    }

    if (extra) {
      if (has(extra.role)) return await say(`❌ تملك ${extra.name} بالفعل.`);
      if (money < extra.price) return await say('❌ رصيدك غير كافٍ.');
      if (!(await charge(message, member, extra.price, extra.role))) return;
      return await say(`${extra.emoji} مبروك! اشتريت ${extra.name}\n💸 المسحوب: ${fmt(extra.price)}\n💵 رصيدك: ${fmt(money - extra.price)}`);
    }

    const { name, emoji, price, role } = RANKS[rank];
    const previous = RANKS[rank - 1];

    if (!previous && !has(BATTLE_PASS_ROLE)) return await say('❌ يجب امتلاك Battle Pass أولاً.');
    if (previous && !has(previous.role)) return await say(`❌ يجب شراء ${previous.name} أولاً.`);
    if (has(role)) return await say(`❌ تملك ${name} بالفعل.`);
    if (money < price) return await say('❌ رصيدك غير كافٍ.');
    if (!(await charge(message, member, price, role))) return;

    const e = embed(0xffd700, `${emoji} Purchase Successful`,
‎      `💸 المسحوب: ${fmt(price)}\n💰 قبل: ${money}\n💵 بعد: ${money - price}\n${emoji} الرتبة: ${name}`);
    await send(message, { embeds: [e] });
  } finally {
    buying.delete(key);
  }
}

‎// ========= تشغيل البوت =========
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

async function connect() {
  try {
    const channel = await client.channels.fetch(VOICE_CHANNEL_ID);
    if (!channel?.isVoiceBased()) return console.error('هذا الرقم مو روم صوتي');

    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: channel.guild.id,
      adapterCreator: channel.guild.voiceAdapterCreator,
      selfDeaf: true,
    });

    connection.on(VoiceConnectionStatus.Ready, () => console.log('دخل الروم الصوتي'));
    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5000),
        ]);
      } catch {
        connection.destroy();
        setTimeout(connect, 5000);
      }
    });
    connection.on('error', (e) => console.error('Voice error:', e));
  } catch (e) {
    console.error('ما قدر يدخل الروم:', e.message);
    setTimeout(connect, 30000);
  }
}

‎// ========= العداد =========
const END_TITLE = '🌌 S7 | saadxdq754 PRESENTS';
const END_MESSAGE = `🚀 SEASON 6 – GALAXY

✨ THE GALAXY AWAITS.

━━━━━━━━━━━━━━━━━━

🎟️ BATTLE PASS

━━━━━━━━━━━━━━━━━━

👑 PREMIUM RANKS

👑 Cosmic Legend
🚀 Astronaut
🌌 Galaxy
💜 Nebula
☄️ Comet
⭐ Star
🪐 Saturn
🔴 Mars
🌍 Earth
🌑 Moon

━━━━━━━━━━━━━━━━━━

🆓 FREE RANKS

🌙 Lunar
☄️ Asteroid
🌠 Meteorite
🪨 Pebble
✨ Dust

━━━━━━━━━━━━━━━━━━

🌌 WELCOME TO GALAXY S6

✨ THE GALAXY AWAITS.`;
const TIMER_FILE = path.join(fs.existsSync('/data') ? '/data' : __dirname, 'countdown.json');
let timer = fs.existsSync(TIMER_FILE) ? JSON.parse(fs.readFileSync(TIMER_FILE, 'utf8')) : null;
const saveTimer = () => fs.writeFileSync(TIMER_FILE, JSON.stringify(timer));

function countdownView(t) {
  const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const done = Math.min(10, Math.floor(((t.total - left * 1000) / t.total) * 10));
  const bar = '🟪'.repeat(done) + '⬛'.repeat(10 - done);

  return new EmbedBuilder()
    .setColor(0x6a0dad)
    .setTitle('🌌 SEASON 6 - GALAXY')
    .setDescription(`**${h}** ساعة | **${m}** دقيقة | **${s}** ثانية\n\n${bar}${left <= 50 ? '\n\n**THE WAIT IS ALMOST OVER…**' : ''}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

‎// نقاط التحميل المتحركة قبل رسالة السيزون
async function loading(msg, t) {
  for (let i = 0; i < 9 && timer === t; i++) {
    const e = embed(0x6a0dad, '🌌 SEASON 6 - GALAXY', `**LOADING${'.'.repeat((i % 3) + 1)}**`);
    await msg.edit({ embeds: [e] });
    await sleep(1000);
  }
}

let busy = false;

async function tick() {
  if (!timer || busy) return;
  busy = true;
  const t = timer;
  try {
    const channel = await client.channels.fetch(t.channelId);
    const msg = await channel.messages.fetch(t.messageId).catch(() => null);
    if (timer !== t) return;

    if (Date.now() < t.end) {
      if (msg) await msg.edit({ embeds: [countdownView(t)] });
      return;
    }

    if (msg) await loading(msg, t).catch(() => null);
    if (timer !== t) return;

    const endEmbed = embed(0x6a0dad, END_TITLE, END_MESSAGE)
      .setImage('attachment://ranks.png');

    await channel.send({
      content: '@everyone',
      embeds: [endEmbed],
      files: [path.join(__dirname, 'ranks.png')],
      allowedMentions: { parse: ['everyone'] },
    });
    timer = null;
    saveTimer();

    if (msg) await msg.delete();
  } catch (err) {
    console.error('خطأ في العد:', err.message);
  } finally {
    busy = false;
  }
}

async function stopCountdown(message) {
  if (!timer) return message.reply('ما فيه عد شغال.');

  const t = timer;
  timer = null;
  saveTimer();

  const channel = await client.channels.fetch(t.channelId);
  const msg = await channel.messages.fetch(t.messageId).catch(() => null);
  if (msg) {
    const e = new EmbedBuilder().setColor(0xff0000).setTitle('⛔ تم إيقاف العد');
    await msg.edit({ embeds: [e] });
  }
  await message.reply('تم إيقاف العد.');
}

async function startCountdown(message) {
  const channel = await client.channels.fetch(COUNTDOWN_CHANNEL);
  const t = { end: Date.now() + DURATION, total: DURATION, channelId: channel.id };
  const msg = await channel.send({ embeds: [countdownView(t)] });
  timer = { ...t, messageId: msg.id };
  saveTimer();
  await message.reply(`بدأ العد في <#${channel.id}>`);
}

const adminOnly = (run) => async (message) => {
  if (message.member?.permissions.has('Administrator')) await run(message);
};

const COMMANDS = {
‎  '!رصيد': balance,
‎  '!رصيدي': balance,
‎  '!محفظتي': balance,
‎  '!راتب': salary,
‎  '!تحويل': transfer,
‎  '!توب': top,
‎  '!متجر': store,
‎  '!شراء': buy,
‎  '!عد': adminOnly(startCountdown),
‎  '!وقف': adminOnly(stopCountdown),
};

client.once(Events.ClientReady, (c) => {
  console.log(`البوت شغال: ${c.user.tag}`);
  connect();
  setInterval(tick, 2000);
});

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.guild) return;

  const [command, ...args] = message.content.trim().split(/\s+/);
  const run = COMMANDS[command];
  if (!run) return;

  try {
    await run(message, args);
  } catch (err) {
    console.error('خطأ في الأمر:', command, err);
  }
});

client.login(process.env.TOKEN || process.env.DISCORD_TOKEN);
