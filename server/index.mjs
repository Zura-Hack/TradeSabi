import express from 'express';
import { extract } from './extract.mjs';
import { add, reply, naira } from './ledger.mjs';

const app = express();
app.use(express.json());

app.get('/webhook', (req, res) => {
  const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
  if (mode === 'subscribe' && token === process.env.VERIFY_TOKEN) return res.send(challenge);
  res.sendStatus(403);
});

app.post('/webhook', async (req, res) => {
  res.sendStatus(200); // ack before working, or WhatsApp retries the message
  const msg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (!msg) return;
  try {
    if (msg.type !== 'text') return await send(msg.from, 'Text the sale for now: "sold 3 bags rice at 45000"');
    const entry = await extract(msg.text.body);
    if (entry.unit_price == null) return await send(msg.from, 'I no catch the price. Try: "sold 3 bags rice at 45000"');
    const r = add(msg.from, entry);
    const line = `${entry.kind === 'sale' ? 'Sold' : 'Bought'} ${r.qty} ${entry.item ?? 'item'} @ ${naira(r.unit)} = ${naira(r.amount)}`;
    await send(msg.from, reply(msg.from, line));
  } catch (err) {
    console.error(err);
  }
});

async function send(to, body) {
  console.log(`-> ${to}: ${body.replace(/\n/g, ' | ')}`);
  if (!process.env.WHATSAPP_TOKEN) return;
  const res = await fetch(`https://graph.facebook.com/v20.0/${process.env.PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
  });
  if (!res.ok) console.error(`whatsapp ${res.status}: ${await res.text()}`);
}

const port = process.env.PORT ?? 3000;
app.listen(port, () => console.log(`TradeSabi webhook on http://localhost:${port}/webhook`));
