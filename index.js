const fs = require('fs');
const { Client, GatewayIntentBits, EmbedBuilder, Events } = require('discord.js');

const END_MESSAGE = `انتهى Season 5
بدأ Season 6 🌌`;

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

async function check() {
  if (!timer || Date.now() < timer.end) return;
  const { channelId } = timer;
  timer = null;
  save();
  try {
    const channel = await client.channels.fetch(channelId);
    await channel.send({ content: `@everyone\n${END_MESSAGE}`, allowedMentions: { parse: ['everyone'] } });
  } catch (err) {
    console.error('تعذر الإرسال:', err.message);
  }
}

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.guild) return;

  const [command, ...args] = message.content.trim().split(/\s+/);
  if (command !== '!عد') return;
  if (!message.member?.permissions.has('Administrator')) return;

  const [d, h, m] = [0, 1, 2].map((i) => Number(args[i] ?? 0));
  const ms = ((d * 24 + h) * 60 + m) * 60000;

  try {
    if (!(ms > 0)) return await message.channel.send('❌ مثال: `!عد 2 5 30` (يومين و5 ساعات و30 دقيقة)');

    timer = { end: Date.now() + ms, channelId: message.channelId };
    save();

    const unix = Math.floor(timer.end / 1000);
    const e = new EmbedBuilder()
      .setColor(0xffd700)
      .setTitle('⏳ نهاية Season 5')
      .setDescription(`🌌 Season 6 يبدأ <t:${unix}:R>\n📅 <t:${unix}:F>`);
    await message.channel.send({ embeds: [e] });
  } catch (err) {
    console.error('خطأ:', err.message);
  }
});

client.once(Events.ClientReady, (c) => {
  console.log(`البوت شغال: ${c.user.tag}`);
  setInterval(check, 10000);
});

client.login(process.env.DISCORD_TOKEN);
