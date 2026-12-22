// Invio delle email. Con BREVO_API_KEY parte davvero (API transazionale di Brevo); senza, l'email resta "in prova" nell'archivio.
// shortcut: un solo fornitore (Brevo, piano gratuito); se un ente ne usa un altro, aggiungere qui un secondo ramo.
const b64 = byte => { let s = ''; for (let i = 0; i < byte.length; i += 0x8000) s += String.fromCharCode(...byte.subarray(i, i + 0x8000)); return btoa(s); };
// allegati: [{ nome, byte }], già letti da R2.
export async function invia(env, { da, a, oggetto, html, testo, allegati = [] }) {
  if (!env.BREVO_API_KEY) return { stato: 'prova' };
  // Rete giù o Brevo lento: l'email risulta «errore» nell'archivio, il resto dell'invio continua.
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: da.nome, email: da.email }, to: [{ email: a }], subject: oggetto, htmlContent: html, textContent: testo,
      ...(allegati.length && { attachment: allegati.map(f => ({ name: f.nome, content: b64(f.byte) })) }) }),
    signal: AbortSignal.timeout(15000),
  }).catch(e => ({ ok: false, status: 'rete', text: async () => String(e.message || e) }));
  if (r.ok) return { stato: 'inviata' };
  return { stato: 'errore', errore: `Brevo ${r.status}: ${(await r.text()).slice(0, 200)}` };
}
