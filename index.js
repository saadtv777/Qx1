// ========= العد التنازلي =========
const END_MESSAGE = `انتهى Season 5
بدأ Season 6 🌌`;

async function countdown(message, args) {
  if (!message.member.permissions.has('Administrator')) return;

  const [d, h, m] = [0, 1, 2].map((i) => Number(args[i] ?? 0));
  const ms = ((d * 24 + h) * 60 + m) * 60 * 1000;
  if (!(ms > 0)) return send(message, { content: '❌ مثال: `!عد 2 5 30` (يومين و5 ساعات و30 دقيقة)' });

  const end = Date.now() + ms;
  guildData(message.guildId).countdown = { end, channelId: message.channelId };
  save();

  const unix = Math.floor(end / 1000);
  const e = embed(0xffd700, '⏳ نهاية Season 5',
    `🌌 Season 6 يبدأ <t:${unix}:R>\n📅 <t:${unix}:F>`);
  await send(message, { embeds: [e] });
}

async function checkCountdowns() {
  for (const g of Object.values(db)) {
    const timer = g.countdown;
    if (!timer || Date.now() < timer.end) continue;

    delete g.countdown;
    save();
    try {
      const channel = await client.channels.fetch(timer.channelId);
      await channel.send({ content: `@everyone\n${END_MESSAGE}`, allowedMentions: { parse: ['everyone'] } });
    } catch (err) {
      console.error('تعذر إرسال رسالة العد:', err.message);
    }
  }
}
client.login(process.env.TOKEN || process.env.DISCORD_TOKEN);
