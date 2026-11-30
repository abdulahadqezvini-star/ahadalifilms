import {randomBytes,scryptSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
const pass=readFileSync(0,'utf8').trimEnd();if(pass.length<16){console.error('Ən az 16 simvollu güclü parol seçin.');process.exit(1)}const salt=randomBytes(16).toString('hex');console.log(salt+':'+scryptSync(pass,salt,32).toString('hex'));
