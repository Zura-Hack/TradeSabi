const GRAPH = 'https://graph.facebook.com/v20.0';

const token = () => process.env.WHATSAPP_TOKEN;
const phoneId = () => process.env.PHONE_NUMBER_ID;

export async function sendText(to, body) {
  console.log(`-> ${to}: ${String(body).replace(/\n/g, ' | ')}`);
  if (!token() || !phoneId()) {
    console.log('   (no WHATSAPP_TOKEN / PHONE_NUMBER_ID, message not sent)');
    return;
  }
  const res = await fetch(`${GRAPH}/${phoneId()}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: String(body).slice(0, 4000), preview_url: false },
    }),
  });
  if (!res.ok) console.error('send failed', res.status, await res.text());
}

// WhatsApp gives us a media id. Resolve it, then fetch the bytes (the media URL
// itself requires the bearer token, so it cannot be handed to a browser).
export async function downloadMedia(id) {
  const metaRes = await fetch(`${GRAPH}/${id}`, { headers: { authorization: `Bearer ${token()}` } });
  if (!metaRes.ok) throw new Error(`media metadata ${metaRes.status}: ${await metaRes.text()}`);
  const meta = await metaRes.json();

  const binRes = await fetch(meta.url, { headers: { authorization: `Bearer ${token()}` } });
  if (!binRes.ok) throw new Error(`media download ${binRes.status}: ${await binRes.text()}`);

  return { buffer: Buffer.from(await binRes.arrayBuffer()), mime: meta.mime_type ?? 'audio/ogg' };
}
