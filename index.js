require('dotenv').config();
const fs = require('fs');
const { Client, GatewayIntentBits, EmbedBuilder, PermissionFlagsBits } = require('discord.js');

const BALANCE_ROOM = '1581253376379850763';
const GAME_ROOM = '1581253376379850763';
const LOG_ROOM = '1581253376379850763';
const TAX_USER = '1581253376379850763';
const SALARY = 2000;   // المبلغ اللي ينضاف
const SALARY_TEXT = 2000;  // المبلغ المكتوب في الرسالة
const YELLOW = 0xF1C40F, GOLD = 0xFFD700, GREEN = 0x00FF00, RED = 0xFF0000;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const load = (file) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));

const coins = load('saad_coins.json');
const state = load('state.json');
state.users ??= {};
state.transfers ??= {};

const getCoins = (g, u) => coins[`${g}-${u}`] ?? 0;
function addCoins(g, u, amount) {
  coins[`${g}-${u}`] = getCoins(g, u) + amount;
  save('saad_coins.json', coins);
}
function getUser(g, u) {
  return (state.users[`${g}-${u}`] ??= {
    salaryAt: 0, plays: 0, lastPlay: 0, gameActive: false, gameNumber: 0,
  });
}

function embed(title, text, color) {
  return new EmbedBuilder().setTitle(title).setDescription(text).setColor(color);
}

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  const [command, arg1, arg2] = message.content.trim().split(/\s+/);
  const g = message.guild.id;
  const u = message.author.id;
  const room = message.channel.id;
  const say = (text) => message.channel.send(text);
  const show = (e) => message.channel.send({ embeds: [e] });

  if (command === '!رصيدي') {
    if (room !== BALANCE_ROOM) return;
    return show(embed('🪙 محفظتك',
      `👤 العضو: ${message.author.username}\n💰 رصيدك: SAAD COINS ${getCoins(g, u)}`,
      YELLOW).setTimestamp());
  }

  if (command === '!راتب') {
    if (room !== BALANCE_ROOM) return;
    const user = getUser(g, u);
    const left = user.salaryAt + 86400000 - Date.now();
    if (left > 0) {
      const s = Math.ceil(left / 1000);
      const time = `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m ${s % 60}s`;
      return say(`❌ انتظر ${time} لاستلام راتبك القادم.`);
    }
    user.salaryAt = Date.now();
    save('state.json', state);
    addCoins(g, u, SALARY);
    return show(embed('💰 الراتب اليومي',
      `تم إيداع راتبك بنجاح!\n\n💵 الراتب: ${SALARY_TEXT} SAAD COINS\n🪙 رصيدك الجديد: ${getCoins(g, u)} SAAD COINS`,
      YELLOW).setTimestamp());
  }

  if (command === '!تحويل') {
    if (room !== GAME_ROOM) return;
    const target = arg1?.match(/^<@!?(\d+)>$/)?.[1];
    const amount = Number(arg2);
    if (!target) return say('❌ منشن المستلم.');
    if (target === u) return say('❌ لا يمكنك التحويل لنفسك.');
    if (!Number.isInteger(amount)) return say('❌ أدخل مبلغاً صحيحاً.');
    if (amount < 5) return say('❌ أقل تحويل هو 5.');
    if (getCoins(g, u) < amount) return say('❌ رصيدك غير كافٍ.');

    const oldSender = getCoins(g, u);
    const oldReceiver = getCoins(g, target);
    const tax = Math.round((amount * 1.5) / 100);
    const receive = amount - tax;

    addCoins(g, u, -amount);
    addCoins(g, target, receive);
    addCoins(g, TAX_USER, tax);
    state.transfers[g] = (state.transfers[g] ?? 0) + 1;
    save('state.json', state);

    const log = `💰 SAAD COINS | TRANSFER

🆔 رقم العملية: #SC-${state.transfers[g]}

📤 خصم من الحساب
👤 العضو: <@${u}>
💸 المبلغ الخارج: ${amount} SAAD COINS
💳 الرصيد السابق: ${oldSender}
💳 الرصيد الحالي: ${getCoins(g, u)}

📥 إيداع في الحساب
👤 العضو: <@${target}>
💰 المبلغ الداخل: ${receive} SAAD COINS
💳 الرصيد السابق: ${oldReceiver}
💳 الرصيد الحالي: ${getCoins(g, target)}

🧾 الضريبة: ${tax} SAAD COINS

🟢 الحالة: ناجحة`;

    try {
      const logChannel = await client.channels.fetch(LOG_ROOM);
      await logChannel.send(log);
    } catch (error) {
      console.error('تعذر إرسال السجل:', error.message);
    }

    return show(embed('💰 SAAD COINS | TRANSFER',
      `✅ تم التحويل بنجاح!\n\n👤 المستلم: <@${target}>\n💸 المبلغ: ${amount}\n🧾 الضريبة: ${tax}\n💰 وصل للمستلم: ${receive} SAAD COINS`,
      YELLOW));
  }

  if (command === '!زياده') {
    if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
      return say('❌ هذا الأمر للإدارة فقط.');
    }
    return show(embed('🛡️ SAAD SECURITY SYSTEM',
      'حالة نظام الحماية: 🟢 يعمل\n\n🔒 حماية الإدارة: مفعلة\n💰 حماية الاقتصاد: مفعلة\n⚡ حماية السبام: مفعلة\n📋 سجل العمليات: مفعّل\n\nSAAD SYSTEM',
      GREEN).setFooter({ text: 'Security System' }));
  }

  if (command === '!لعبه') {
    if (room !== GAME_ROOM) return;
    const user = getUser(g, u);
    if (user.lastPlay !== 0 && Date.now() >= user.lastPlay + 1800000) {
      user.plays = 0;
      user.lastPlay = 0;
    }
    if (user.plays >= 3) return say('❌ انتهت محاولاتك! ارجع بعد 30 دقيقة.');
    if (user.gameActive) return say('❌ عندك لعبة مفتوحة! أكملها أولاً.');
    user.gameNumber = Math.floor(Math.random() * 5) + 1;
    user.gameActive = true;
    save('state.json', state);
    return show(embed('🎮 لعبة تخمين الرقم',
      `خمن رقماً من 1 إلى 5!\n\n🏆 الجائزة: 500 SAAD COINS\n🎟️ محاولاتك المتبقية: ${3 - user.plays}`,
      GOLD));
  }

  if (command === '!تخمين') {
    if (room !== GAME_ROOM) return;
    const user = getUser(g, u);
    const guess = Number(arg1);
    if (!user.gameActive) return say('❌ ما عندك لعبة مفتوحة.');
    if (!Number.isInteger(guess)) return say('❌ اكتب رقماً صحيحاً.');
    if (guess < 1 || guess > 5) return say('❌ اختر رقماً من 1 إلى 5.');

    const won = guess === user.gameNumber;
    user.plays += 1;
    user.gameNumber = 0;
    user.gameActive = false;
    if (user.plays >= 3) user.lastPlay = Date.now();
    save('state.json', state);

    if (won) {
      addCoins(g, u, 500);
      return show(embed('🎉 فزت!',
        `مبروك! خمنت الرقم الصحيح.\n\n💰 جائزتك: 500 SAAD COINS\n🪙 رصيدك: ${getCoins(g, u)}`,
        GREEN));
    }
    if (user.plays >= 3) {
      return show(embed('❌ انتهت محاولاتك', 'للأسف خسرت!\n\n⏳ ارجع بعد 30 دقيقة.', RED));
    }
    return show(embed('❌ تخمين خاطئ',
      `حاول مرة ثانية!\n\n🎟️ المحاولات المتبقية: ${3 - user.plays}`, RED));
  }

  if (command === 'توب') {
    const top = Object.entries(coins)
      .filter(([key]) => key.startsWith(`${g}-`))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    const marks = ['🥇 1.', '🥈 2.', '🥉 3.', '4.', '5.', '6.', '7.', '8.', '9.', '10.'];
    const lines = marks.map((mark, i) =>
      top[i] ? `${mark} <@${top[i][0].split('-')[1]}> — ${top[i][1]}` : `${mark} —`);
    return show(embed('🪙 محفظتك',
      `👤 العضو: ${message.author.username}\n💰 رصيدك: ${getCoins(g, u)} SAAD COINS\n\n━━━━━━━━━━━━━━\n🏆 أغنى أعضاء SAAD COINS\n\n${lines.join('\n')}`,
      GOLD).setFooter({ text: 'SAAD COINS' }));
  }
});

client.login(process.env.TOKEN);
