import express from 'express';
import { extract } from './extract.mjs';
import { add, reply, summary, naira, setPending, getPending, clearPending, markSeen } from './ledger.mjs';
import { sendText, downloadMedia } from './whatsapp.mjs';
import { transcribe } from './transcribe.mjs';

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => res.json({ ok: true, uptime: Math.round(process.uptime()) }));

app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token === process.env.VERIFY_TOKEN) return res.type('text/plain').send(String(challenge ?? ''));
  res.sendStatus(403);
});

app.post('/webhook', (req, res) => {
  // Ack first: Meta retries (and eventually disables) a slow webhook.
  res.sendStatus(200);
  handle(req.body).catch(err => console.error('webhook error:', err));
});

const YES = /^(y|yes|yeah|yep|ok|okay|correct|confirm|save)\b/i;
const NO = /^(n|no|nope|cancel|wrong|delete|stop)\b/i;
const DEBTS = /\b(owe|owes|owing|debt|debts|balance)\b/i;
const SUMMARY = /\b(today|summary|total|sales|revenue|how much|report)\b/i;

const amountOf = e => Math.round(Number(e.qty ?? 1) * Number(e.unit_price ?? 0));

function entryLine(e) {
  return `${e.kind === 'purchase' ? 'Bought' : 'Sold'} ${e.qty ?? 1} ${e.item ?? 'item'} @ ${naira(e.unit_price ?? 0)} = ${naira(amountOf(e))}`;
}

function draftText(e, heard) {
  const amount = amountOf(e);
  const paid = Math.max(0, Math.min(Number(e.amount_paid ?? (e.customer ? 0 : amount)), amount));
  const lines = [`I heard: "${heard}"`, entryLine(e)];
  if (paid > 0 && paid < amount) lines.push(`${e.customer ?? 'Customer'} owes ${naira(amount - paid)}`);
  lines.push('Reply YES to save, NO to cancel.');
  return lines.join('\n');
}

function summaryText(from) {
  const s = summary(from);
  if (s.todayCount === 0 && s.debts.length === 0) return 'No sales recorded yet. Send a voice note to start.';
  const owed = s.debts.reduce((a, d) => a + d.owed, 0);
  return [
    `Today: ${naira(s.todaySales)} from ${s.todayCount} sale${s.todayCount === 1 ? '' : 's'}`,
    `This month: ${naira(s.monthSales)}`,
    owed > 0 ? `Owed to you: ${naira(owed)}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

function debtsText(from) {
  const s = summary(from);
  if (s.debts.length === 0) return 'Nobody owes you right now.';
  const total = s.debts.reduce((a, d) => a + d.owed, 0);
  return ['Owed to you:', ...s.debts.sort((a, b) => b.owed - a.owed).map(d => `- ${d.customer}: ${naira(d.owed)}`), `Total: ${naira(total)}`].join('\n');
}

async function onText(from, text) {
  if (YES.test(text)) {
    const draft = getPending(from);
    if (!draft) return sendText(from, 'Nothing is waiting. Send a voice note or type the sale.');
    clearPending(from);
    add(from, draft);
    return sendText(from, reply(from, entryLine(draft)));
  }

  if (NO.test(text)) {
    if (!getPending(from)) return sendText(from, 'Nothing is waiting.');
    clearPending(from);
    return sendText(from, 'Cancelled. Nothing was saved.');
  }

  if (DEBTS.test(text)) return sendText(from, debtsText(from));
  if (SUMMARY.test(text) && !/\d/.test(text)) return sendText(from, summaryText(from));

  const entry = await extract(text);
  if (!entry || !entry.unit_price) {
    return sendText(from, 'I could not find a price in that. Try: "sold 3 bags rice at 45000".');
  }
  add(from, entry);
  return sendText(from, reply(from, entryLine(entry)));
}

async function onAudio(from, audio) {
  if (getPending(from)) return sendText(from, 'Reply YES or NO to the entry I sent before this one.');

  const { buffer, mime } = await downloadMedia(audio.id);
  let heard;
  try {
    heard = await transcribe(buffer, mime);
  } catch (err) {
    console.error('transcribe failed:', err.message);
    return sendText(from, 'I could not listen to that note. Try typing it: "sold 3 bags rice at 45000".');
  }
  if (!heard) return sendText(from, 'That note was empty. Please send it again.');

  const entry = await extract(heard);
  if (!entry || !entry.unit_price) {
    return sendText(from, `I heard: "${heard}"\nI could not find the price. Try: "sold 3 bags rice at 45000".`);
  }

  setPending(from, entry);
  return sendText(from, draftText(entry, heard));
}

async function handle(body) {
  const message = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (!message?.id) return;
  if (!markSeen(message.id)) return console.log('duplicate ignored', message.id);

  const from = message.from;
  try {
    if (message.type === 'text') return await onText(from, String(message.text?.body ?? '').trim());
    if (message.type === 'audio') return await onAudio(from, message.audio);
    if (message.type === 'button' || message.type === 'interactive') {
      return sendText(from, 'Type YES to save the last entry, or NO to cancel.');
    }
    return sendText(from, 'Send a voice note or type the sale. Example: "sold 3 bags rice at 45000".');
  } catch (err) {
    console.error('handler failed:', err);
    await sendText(from, 'Something went wrong on my side. Please try that again.');
  }
}

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => console.log(`TradeSabi webhook on http://localhost:${port}/webhook`));
