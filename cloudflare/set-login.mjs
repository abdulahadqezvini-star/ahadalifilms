// Sets the admin sign-in (Gmail + password) on Cloudflare. The owner runs this
// and types both; only a salted hash is stored, as a Worker secret.
// Usage: node cloudflare/set-login.mjs
import { createHmac, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

let hidden = false;
const input = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const write = input._writeToOutput.bind(input);
// While a password is typed nothing is echoed, not even on Backspace.
input._writeToOutput = text => { if (!hidden) write(text); };
const ask = (question, secret) => new Promise(resolve => {
  process.stdout.write(question);
  hidden = !!secret;
  input.question('', answer => {
    if (hidden) process.stdout.write('\n');
    hidden = false;
    resolve(answer);
  });
});

const email = (await ask('Gmail: ')).trim().toLowerCase();
const password = await ask('Parol (ən azı 10 simvol): ', true);
const again = await ask('Parolu təkrar yazın: ', true);
input.close();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Gmail ünvanı düzgün deyil.');
if (password.length < 10 || password.length > 128) throw Error('Parol 10–128 simvol olmalıdır.');
if (password !== again) throw Error('Parollar eyni deyil.');

const salt = randomBytes(16).toString('hex');
const value = 'h1:' + salt + ':' + createHmac('sha256', salt).update(email + '\n' + password).digest('hex');
const result = spawnSync('npx wrangler secret put STUDIO_PASSWORD_HASH', {
  cwd: fileURLToPath(new URL('..', import.meta.url)), shell: true, input: value, stdio: ['pipe', 'inherit', 'inherit'],
});
console.log(result.status === 0 ? '\nHazırdır: admin panelə bu Gmail və parolla girin.' : '\nAlınmadı. Yuxarıdakı xətaya baxın.');
