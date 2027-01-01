const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, EmbedBuilder, Events } = require('discord.js');

// ========= الإعدادات =========
const BANK_CHANNEL = '1581253376379850763';
const TRANSFER_CHANNEL = '1581253376379850763';
const LOG_CHANNEL = '1581253376379850763';
const TAX_USER = '1581253376379850763';
const BATTLE_PASS_ROLE = '1581253376379850763';
const SEASON_ROLE = '1581253376379850763';
const SALARY = 2000;
const DAY = 24 * 60 * 60 * 1000;

// ========= قاعدة البيانات =========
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

// ========= أدوات =========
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

// ========= الأوامر =========
async function balance(message) {
  if (message.channelId !== BANK_CHANNEL)
    return send(message, { content: '❌ هذا الأمر غير متاح في هذا الروم.' });

  const g = guildData(message.guildId);
  const e = embed(0xf1c40f, '🪙 محفظتك',
    `👤 العضو: ${message.author.username}\n💰 رصيدك: ${getMoney(g, message.author.id)} SAAD COINS`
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
    `تم إيداع راتبك بنجاح!\n\n💵 الراتب: ${SALARY} SAAD COINS\n🪙 رصيدك الجديد: ${g.money[id]} SAAD COINS`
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

📤 خصم من الحساب
👤 العضو: <@${senderId}>
💸 المبلغ الخارج: ${amount} SAAD COINS
💳 الرصيد السابق: ${oldSender}
💳 الرصيد الحالي: ${getMoney(g, senderId)}

📥 إيداع في الحساب
👤 العضو: <@${receiverId}>
💰 المبلغ الداخل: ${receive} SAAD COINS
💳 الرصيد السابق: ${oldReceiver}
💳 الرصيد الحالي: ${getMoney(g, receiverId)}

🧾 الضريبة: ${tax} SAAD COINS

🟢 الحالة: ناجحة`;

  const e = embed(0xf1c40f, '💰 SAAD COINS | TRANSFER',
    `✅ تم التحويل بنجاح!\n\n👤 المستلم: <@${receiverId}>\n💸 المبلغ: ${amount}\n🧾 الضريبة: ${tax}\n💰 وصل للمستلم: ${receive} SAAD COINS`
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
    `${medals[i] ?? `${i + 1}.`} ${names[i] ? `${names[i]} — ${fmt(sorted[i][1])} SAAD COINS` : '—'}`);

  const e = embed(0xffd700, '🪙 محفظتك',
    `👤 العضو: ${message.author.username}\n💰 رصيدك: ${getMoney(g, message.author.id)} SAAD COINS\n\n━━━━━━━━━━━━━━\n🏆 أغنى أعضاء SAAD COINS\n\n${lines.join('\n')}`
  ).setFooter({ text: 'SAAD COINS' });
  await send(message, { embeds: [e] });
}
async function store(message) {
  const member = await message.guild.members.fetch({ user: message.author.id, force: true });

  if (!member.roles.cache.has(BATTLE_PASS_ROLE)) {
    const e = embed(0xff0000, '🔒 Battle Pass Required',
`🎟️ يجب شراء Battle Pass أولاً لفتح متجر الرتب.

🛒 **طريقة الشراء**

اكتب:
\`!شراء باتل\`

💰 السعر: 14,999 SAAD COINS

🎁 ستحصل على:
🎟️ Battle Pass
🌌 Season 6`);
    return send(message, { embeds: [e] });
  }

  const e = embed(0xffd700, '🛒 Season 6 Rank Store',
`🌙 **1 — Moon** | 1,000 SAAD COINS
🌍 **2 — Earth** | 2,000 SAAD COINS
🔴 **3 — Mars** | 3,500 SAAD COINS
⭐ **4 — Star** | 5,000 SAAD COINS
☄️ **5 — Comet** | 7,500 SAAD COINS
🪐 **6 — Saturn** | 10,000 SAAD COINS
🌌 **7 — Nebula** | 15,000 SAAD COINS
🚀 **8 — Astronaut** | 20,000 SAAD COINS
✨ **9 — Galaxy** | 25,000 SAAD COINS
👑 **10 — Cosmic Legend** | 30,000 SAAD COINS

━━━━━━━━━━━━━━━━━━

🛍️ **طريقة الشراء**

اكتب:
\`!شراء رقم الرتبة\`

مثال:
\`!شراء 1\`

📌 يجب شراء الرتب بالترتيب.`);
  await send(message, { embeds: [e] });
}

// ========= المتجر =========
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

    if (item !== 'باتل' && rank === -1) return await say('❌ المنتج غير موجود. اكتب !متجر.');

    const member = await message.guild.members.fetch({ user: message.author.id, force: true });
    const has = (role) => member.roles.cache.has(role);
    const money = getMoney(guildData(message.guildId), message.author.id);

    if (item === 'باتل') {
      const price = 14999;
      if (has(BATTLE_PASS_ROLE)) return await say('❌ أنت تملك Battle Pass بالفعل.');
      if (money < price)
        return await say(`❌ رصيدك غير كافٍ.\n💰 المطلوب: ${fmt(price)}\n💳 رصيدك: ${money}`);
      if (!(await charge(message, member, price, [BATTLE_PASS_ROLE, SEASON_ROLE]))) return;

      const e = embed(0xffd700, '🎟️ Battle Pass Purchased',
`👤 العضو: ${message.author.username}

💳 إيصال العملية:

💸 المبلغ المسحوب: ${fmt(price)}
💰 الرصيد قبل: ${money}
💵 الرصيد بعد: ${money - price}

━━━━━━━━━━━━━━━━━━

🎟️ Battle Pass: Activated
🌌 Season 6: Activated

شكراً لشرائك!`);
      return await send(message, { embeds: [e] });
    }

    const { name, emoji, price, role } = RANKS[rank];
    const previous = RANKS[rank - 1];

    if (!previous && !has(BATTLE_PASS_ROLE)) return await say('❌ يجب امتلاك Battle Pass أولاً.');
    if (previous && !has(previous.role)) return await say(`❌ يجب شراء ${previous.name} أولاً.`);
    if (has(role)) return await say(`❌ تملك ${name} بالفعل.`);
    if (money < price) return await say('❌ رصيدك غير كافٍ.');
    if (!(await charge(message, member, price, role))) return;

    const e = embed(0xffd700, `${emoji} Purchase Successful`,
      `💸 المسحوب: ${fmt(price)}\n💰 قبل: ${money}\n💵 بعد: ${money - price}\n${emoji} الرتبة: ${name}`);
    await send(message, { embeds: [e] });
  } finally {
    buying.delete(key);
  }
}

// ========= تشغيل البوت =========
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, (c) => console.log(`✅ البوت شغال: ${c.user.tag}`));

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.inGuild()) return;

  const content = message.content.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim();
  const [command, ...args] = content.split(/\s+/);

  try {
    if (command === '!رصيدي') await balance(message);
    else if (command === '!راتب') await salary(message);
    else if (command === '!تحويل') await transfer(message, args);
    else if (command === '!توب') await top(message);
    else if (command === '!متجر') await store(message);
    else if (command === '!شراء') await buy(message, args);
  } catch (err) {
    console.error(err);
  }
});

client.login(process.env.TOKEN);
