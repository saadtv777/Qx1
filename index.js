require('dotenv').config();
const fs = require('fs');
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

const CHANNEL_ID = '1580335584390422628';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

function load(file) {
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function save(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function getSaadCoins(guildId, userId) {
  return load('saad_coins.json')[`${guildId}-${userId}`] ?? 0;
}

function addSaadCoins(guildId, userId, amount) {
  const data = load('saad_coins.json');
  const key = `${guildId}-${userId}`;
  data[key] = (data[key] ?? 0) + amount;
  save('saad_coins.json', data);
}

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  const [command, , amountText] = message.content.split(/\s+/);
  if (!['!رصيدي', '!راتب', '!تحويل'].includes(command)) return;

  if (message.channel.id !== CHANNEL_ID) {
    return message.channel.send('❌ هذا الأمر غير متاح في هذا الروم.');
  }

  const guildId = message.guild.id;
  const userId = message.author.id;

  if (command === '!رصيدي') {
    const embed = new EmbedBuilder()
      .setColor('#F1C40F')
      .setTitle('🪙 محفظتك')
      .setDescription(
        `👤 العضو: ${message.author.username}\n💰 رصيدك: SAAD COINS ${getSaadCoins(guildId, userId)}`
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  if (command === '!راتب') {
    const key = `${guildId}-${userId}`;
    const daily = load('daily.json');
    if (Date.now() - (daily[key] ?? 0) < 86400000) {
      return message.channel.send('⏳ أخذت راتبك من SAAD COINS، ارجع بعدين.');
    }
    daily[key] = Date.now();
    save('daily.json', daily);
    addSaadCoins(guildId, userId, 100);
    return message.channel.send('💵 استلمت SAAD COINS 100');
  }

  const target = message.mentions.users.first();
  const amount = Number(amountText);
  if (!target || target.bot || target.id === userId ||
      !Number.isInteger(amount) || amount <= 0) {
    return message.channel.send('الاستخدام: !تحويل @العضو المبلغ (SAAD COINS)');
  }
  if (getSaadCoins(guildId, userId) < amount) {
    return message.channel.send('❌ رصيدك من SAAD COINS ما يكفي.');
  }
  addSaadCoins(guildId, userId, -amount);
  addSaadCoins(guildId, target.id, amount);
  return message.channel.send(`✅ حولت SAAD COINS ${amount} إلى ${target.username}`);
});

client.login(process.env.TOKEN);
