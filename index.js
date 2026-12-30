require('dotenv').config();
const fs = require('fs');
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

const CHANNEL_ID = '1581253376379850763';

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

function reply(message, title, text) {
  const embed = new EmbedBuilder()
    .setColor('#F1C40F')
    .setTitle(title)
    .setDescription(text)
    .setTimestamp();
  return message.channel.send({ embeds: [embed] });
}

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;
  if (message.channel.id !== CHANNEL_ID) return;

  const [command, , amountText] = message.content.split(/\s+/);
  if (!['!رصيدي', '!راتب', '!تحويل'].includes(command)) return;

  const guildId = message.guild.id;
  const userId = message.author.id;
  const name = message.author.username;
  const balance = () =>
    `👤 العضو: ${name}\n💰 رصيدك: SAAD COINS ${getSaadCoins(guildId, userId)}`;

  if (command === '!رصيدي') {
    return reply(message, '🪙 محفظتك', balance());
  }

  if (command === '!راتب') {
    const key = `${guildId}-${userId}`;
    const daily = load('daily.json');
    if (Date.now() - (daily[key] ?? 0) < 86400000) {
      return reply(message, '⏳ راتبك', `أخذت راتبك، ارجع بعدين.\n${balance()}`);
    }
    daily[key] = Date.now();
    save('daily.json', daily);
    addSaadCoins(guildId, userId, 100);
    return reply(message, '💵 راتبك', `✅ استلمت: SAAD COINS 100\n${balance()}`);
  }

  const target = message.mentions.users.first();
  const amount = Number(amountText);
  if (!target || target.bot || target.id === userId ||
      !Number.isInteger(amount) || amount <= 0) {
    return reply(message, '💸 التحويل', 'الاستخدام: !تحويل @العضو المبلغ');
  }
  if (getSaadCoins(guildId, userId) < amount) {
    return reply(message, '❌ التحويل', `رصيدك ما يكفي.\n${balance()}`);
  }
  addSaadCoins(guildId, userId, -amount);
  addSaadCoins(guildId, target.id, amount);
  return reply(
    message,
    '💸 التحويل',
    `✅ حولت SAAD COINS ${amount} إلى ${target.username}\n${balance()}`
  );
});

client.login(process.env.TOKEN);
