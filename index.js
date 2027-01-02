const fs = require('fs');
const { Client, GatewayIntentBits, EmbedBuilder, Events } = require('discord.js');

// آيدي الروم اللي ينرسل فيه العداد
const CHANNEL_ID = '1583987872904781824';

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
const DURATION = 2 * 60 * 1000;

const FILE = fs.existsSync('/data') ? '/data/countdown.json' : './countdown.json';
let timer = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
const save = () => fs.writeFileSync(FILE, JSON.stringify(timer));

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

function view(t) {
  const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
  const m = Math.floor(left / 60);
  const s = left % 60;
  const done = Math.min(10, Math.floor(((t.total - left * 1000) / t.total) * 10));
  const bar = '🟪'.repeat(done) + '⬛'.repeat(10 - done);

  return new EmbedBuilder()
    .setColor(0x6a0dad)
    .setTitle('🌌 SEASON 6 - GALAXY')
    .setDescription(`**${m}** دقيقة | **${s}** ثانية\n\n${bar}${left <= 50 ? '\n\n**THE WAIT IS ALMOST OVER…**' : ''}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// نقاط التحميل المتحركة قبل رسالة السيزون
async function loading(msg, t) {
  for (let i = 0; i < 9 && timer === t; i++) {
    const embed = new EmbedBuilder()
      .setColor(0x6a0dad)
      .setTitle('🌌 SEASON 6 - GALAXY')
      .setDescription(`**LOADING${'.'.repeat((i % 3) + 1)}**`);
    await msg.edit({ embeds: [embed] });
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
      if (msg) await msg.edit({ embeds: [view(t)] });
      return;
    }

    if (msg) await loading(msg, t).catch(() => null);
    if (timer !== t) return;

    const endEmbed = new EmbedBuilder()
      .setColor(0x6a0dad)
      .setTitle(END_TITLE)
      .setDescription(END_MESSAGE)
      .setImage('attachment://ranks.png');

    await channel.send({
      content: '@everyone',
      embeds: [endEmbed],
      files: ['./ranks.png'],
      allowedMentions: { parse: ['everyone'] },
    });
    timer = null;
    save();

    // حذف رسالة العداد بعد ما تنزل رسالة السيزون
    if (msg) await msg.delete();
  } catch (err) {
    console.error('خطأ في العد:', err.message);
  } finally {
    busy = false;
  }
}

async function stop(message) {
  if (!timer) return message.reply('ما فيه عد شغال.');

  const t = timer;
  timer = null;
  save();

  const channel = await client.channels.fetch(t.channelId);
  const msg = await channel.messages.fetch(t.messageId).catch(() => null);
  if (msg) {
    const embed = new EmbedBuilder().setColor(0xff0000).setTitle('⛔ تم إيقاف العد');
    await msg.edit({ embeds: [embed] });
  }
  await message.reply('تم إيقاف العد.');
}

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.guild) return;
  const command = message.content.trim();
  if (command !== '!عد' && command !== '!وقف') return;
  if (!message.member?.permissions.has('Administrator')) return;

  try {
    if (command === '!وقف') {
      await stop(message);
      return;
    }

    const channel = await client.channels.fetch(CHANNEL_ID);
    const t = { end: Date.now() + DURATION, total: DURATION, channelId: channel.id };
    const msg = await channel.send({ embeds: [view(t)] });
    timer = { ...t, messageId: msg.id };
    save();
    await message.reply(`بدأ العد في <#${channel.id}>`);
  } catch (err) {
    console.error('خطأ:', err.message);
  }
});

client.once(Events.ClientReady, (c) => {
  console.log(`البوت شغال: ${c.user.tag}`);
  setInterval(tick, 2000);
});

client.login(process.env.DISCORD_TOKEN);
