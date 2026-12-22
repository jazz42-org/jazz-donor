// Invio delle email. Con BREVO_API_KEY parte davvero (API transazionale di Brevo); senza, l'email resta "in prova" nell'archivio.
// shortcut: un solo fornitore (Brevo, piano gratuito); se un ente ne usa un altro, aggiungere qui un secondo ramo.
export async function invia(env, { da, a, oggetto, html, testo }) {
  if (!env.BREVO_API_KEY) return { stato: 'prova' };
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: da.nome, email: da.email }, to: [{ email: a }], subject: oggetto, htmlContent: html, textContent: testo }),
  });
  if (r.ok) return { stato: 'inviata' };
  return { stato: 'errore', errore: `Brevo ${r.status}: ${(await r.text()).slice(0, 200)}` };
}
