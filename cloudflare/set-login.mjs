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
  // readline prints the question itself; text written before it gets erased.
  input.question(question, answer => {
    if (hidden) process.stdout.write('\n');
    hidden = false;
    resolve(answer);
  });
  hidden = !!secret;
});

// A mistake asks again: if the script stopped, the next thing typed would run as a command.
let email = '', password = '';
while (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = (await ask('Gmail: ')).trim().toLowerCase();
for (;;) {
  password = await ask('Parol (ən azı 10 simvol, yazarkən görünmür): ', true);
  if (password.length < 10 || password.length > 128) { console.log('Qısadır və ya uzundur: 10-128 simvol olmalıdır. Yenidən yazın.'); continue; }
  if (password === await ask('Parolu təkrar yazın: ', true)) break;
  console.log('Parollar eyni deyil. Yenidən yazın.');
}
input.close();

const salt = randomBytes(16).toString('hex');
const value = 'h1:' + salt + ':' + createHmac('sha256', salt).update(email + '\n' + password).digest('hex');
const result = spawnSync('npx wrangler secret put STUDIO_PASSWORD_HASH', {
  cwd: fileURLToPath(new URL('..', import.meta.url)), shell: true, input: value, stdio: ['pipe', 'inherit', 'inherit'],
});
if (result.status !== 0) { console.log('\nAlınmadı. Yuxarıdakı xətaya baxın.'); process.exit(1); }

// Sign in to the site the same way the admin panel does, so a problem shows here.
console.log('\nGiriş saytda yoxlanılır, 20 saniyə gözləyin…');
const api = 'https://ahadalifilms-test.abdulahad-qezvini.workers.dev/.netlify/functions/studio';
const headers = { Authorization: 'Studio ' + Buffer.from(email + '\n' + password).toString('base64') };
let status = 0;
for (let attempt = 0; attempt < 2 && (status === 0 || status === 401); attempt++) {
  await new Promise(resolve => setTimeout(resolve, 20000)); // a new secret needs a moment to reach the site
  status = await fetch(api, { headers }).then(r => r.status, () => 0);
}
console.log({
  200: 'YOXLANDI: giriş işləyir. Admin panelə bu Gmail və parolla girin.',
  401: 'Sayt bu parolu qəbul etmədi (401).',
  429: 'Çox uğursuz cəhd olub: 15 dəqiqə gözləyin, sonra panelə girin.',
}[status] || 'Yoxlama alınmadı, kod: ' + status);
