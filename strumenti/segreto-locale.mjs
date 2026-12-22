// Per provare sul PC: crea .dev.vars con un SEGRETO a caso, se manca. Serve a cifrare chiavi e connettori.
// Il file resta fuori da git (.gitignore). Online il segreto si mette con: wrangler secret put SEGRETO
import { existsSync, readFileSync, appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const file = '.dev.vars';
if (!existsSync(file) || !/^SEGRETO=/m.test(readFileSync(file, 'utf8'))) {
  appendFileSync(file, `SEGRETO=${randomBytes(32).toString('hex')}\n`);
  console.log('Creato SEGRETO in .dev.vars (solo per questo PC).');
}
