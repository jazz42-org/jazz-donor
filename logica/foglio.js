// Excel (.xlsx) e LibreOffice (.ods) in testo separato da tabulazioni, senza librerie: il primo foglio, colonne allineate.
// Lo ZIP si legge come in JazzAsso (logica/testo.js): directory centrale + DecompressionStream.
const utf8 = b => new TextDecoder('utf-8').decode(b);
const entita = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');

async function apriZip(byte) {
  const b = new Uint8Array(byte), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let fine = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { fine = i; break; }
  if (fine < 0) throw new Error('Il file non è un foglio Excel o LibreOffice valido.');
  const voci = new Map();
  for (let k = 0, p = v.getUint32(fine + 16, true), n = v.getUint16(fine + 10, true); k < n && v.getUint32(p, true) === 0x02014b50; k++) {
    const ln = v.getUint16(p + 28, true);
    voci.set(utf8(b.subarray(p + 46, p + 46 + ln)), { metodo: v.getUint16(p + 10, true), compresso: v.getUint32(p + 20, true), locale: v.getUint32(p + 42, true) });
    p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async nome => {
    const e = voci.get(nome); if (!e) return null;
    const inizio = e.locale + 30 + v.getUint16(e.locale + 26, true) + v.getUint16(e.locale + 28, true), dati = b.subarray(inizio, inizio + e.compresso);
    if (e.metodo === 0) return utf8(dati);
    return utf8(new Uint8Array(await new Response(new Blob([dati]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  };
}

// "C12" → 2 (indice della colonna, da 0).
const colonna = r => [...r.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const pulisci = s => String(s).replace(/[\t\r\n]+/g, ' ').trim();

export async function foglioInTesto(byte, est) {
  const leggi = await apriZip(byte);
  if (est === 'ods') {
    const x = await leggi('content.xml') || '', tab = x.match(/<table:table [\s\S]*?<\/table:table>/)?.[0] || '';
    return [...tab.matchAll(/<table:table-row[^>]*>([\s\S]*?)<\/table:table-row>/g)].map(r => {
      const celle = [];
      for (const [, a, dentro = ''] of r[1].matchAll(/<table:(?:covered-)?table-cell([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
        const ripeti = Math.min(+(a.match(/number-columns-repeated="(\d+)"/)?.[1] || 1), 50);
        const val = a.match(/office:date-value="([\d-]+)/)?.[1] ?? entita(dentro.replace(/<\/text:p>/g, ' ').replace(/<[^>]+>/g, ''));
        for (let i = 0; i < ripeti; i++) celle.push(pulisci(val));
      }
      return celle.join('\t').replace(/\t+$/, '');
    }).filter(Boolean).join('\n');
  }
  const condivise = [...(await leggi('xl/sharedStrings.xml') || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => entita(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '').replace(/<[^>]+>/g, '')));
  const foglio = await leggi('xl/worksheets/sheet1.xml');
  if (!foglio) throw new Error('Nel file non c\'è un foglio da leggere.');
  return [...foglio.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(r => {
    const celle = [];
    for (const [, a, dentro = ''] of r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const rif = a.match(/r="([A-Z]+\d+)"/)?.[1], val = dentro.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? dentro.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? '';
      celle[rif ? colonna(rif) : celle.length] = pulisci(/t="s"/.test(a) ? condivise[+val] ?? '' : entita(val));
    }
    return Array.from(celle, c => c ?? '').join('\t').replace(/\t+$/, '');
  }).filter(Boolean).join('\n');
}
