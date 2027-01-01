const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, EmbedBuilder, Events } = require('discord.js');
const { joinVoiceChannel, entersState, VoiceConnectionStatus } = require('@discordjs/voice');

// ========= الإعدادات =========
const VOICE_CHANNEL_ID = '1581253376379850766';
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
    `${medals[i] ?? `${i + 1}.`} ${names[i] ? `${names[i]} — ${fmt(sorted[i][1])}` : '—'}`);

  const e = embed(0xffd700, '🪙 محفظتك',
    `👤 العضو: ${message.author.username}\n💰 رصيدك: ${getMoney(g, message.author.id)} SAAD COINS\n\n━━━━━━━━━━━━━━\n🏆 أغنى أعضاء SAAD COINS\n\n${lines.join('\n')}`
  ).setFooter({ text: 'SAAD COINS' });
  await send(message, { embeds: [e] });
}

client.login(process.env.TOKEN || process.env.DISCORD_TOKEN);
