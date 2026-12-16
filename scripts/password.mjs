import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';

const password = readFileSync(0, 'utf8').replace(/\r?\n$/, '');
if (password.length < 16 || password.length > 256 || /[\r\n]/.test(password)) {
  console.error('16–256 simvoldan ibarət birsətirli parol seçin.');
  process.exit(1);
}
const salt = randomBytes(16).toString('hex');
console.log(salt + ':' + scryptSync(password, salt, 32).toString('hex'));
