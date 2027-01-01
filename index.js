const fs = require('fs');
const { Client, GatewayIntentBits, EmbedBuilder, Events } = require('discord.js');

const END_MESSAGE = `انتهى Season 5
بدأ Season 6 🌌`;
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
  const bar = '🟨'.repeat(done) + '⬛'.repeat(10 - done);

  return new EmbedBuilder()
    .setColor(0xffd700)
    .setTitle('⏳ نهاية Season 5')
    .setDescription(`**${m}** دقيقة | **${s}** ثانية\n\n${bar}\n\n🌌 Season 6 قريباً`);
}

let busy = false;
async function tick() {
  if (!timer || busy) return;
  busy = true;
  const t = timer;
  try {
    const channel = await client.channels.fetch(t.channelId);
    const msg = await channel.messages.fetch(t.messageId).catch(() => null);
    if (msg) await msg.edit({ embeds: [view(t)] });

    if (Date.now() >= t.end && timer === t) {
      await channel.send({ content: `@everyone\n${END_MESSAGE}`, allowedMentions: { parse: ['everyone'] } });
      timer = null;
      save();
    }
  } catch (err) {
    console.error('خطأ في العد:', err.message);
  } finally {
    busy = false;
  }
}

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.guild) return;
  if (message.content.trim() !== '!عد') return;
  if (!message.member?.permissions.has('Administrator')) return;

  try {
    const t = { end: Date.now() + DURATION, total: DURATION, channelId: message.channelId };
    const msg = await message.channel.send({ embeds: [view(t)] });
    timer = { ...t, messageId: msg.id };
    save();
  } catch (err) {
    console.error('خطأ:', err.message);
  }
});

client.once(Events.ClientReady, (c) => {
  console.log(`البوت شغال: ${c.user.tag}`);
  setInterval(tick, 5000);
});

client.login(process.env.DISCORD_TOKEN);
