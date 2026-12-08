// Recalcula o hash dos scripts inline (tema e importmap) e regrava a CSP do index.html e do docs/index.html.
// Rode depois de mudar um script inline ou o ?v=N do importmap: node tools/csp.mjs
import { createHash } from 'node:crypto';
import fs from 'node:fs';

for (const caminho of ['../index.html', '../docs/index.html']) {
  const arquivo = new URL(caminho, import.meta.url);
  const html = fs.readFileSync(arquivo, 'utf8');
  const hashes = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map(([, corpo]) => `'sha256-${createHash('sha256').update(corpo).digest('base64')}'`);

  const politica = [
    "default-src 'none'",
    `script-src 'self' ${hashes.join(' ')}`,
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join('; ');

  const novo = html.replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]*(")/, `$1${politica}$2`);
  if (novo === html) {
    console.log(`${caminho}: CSP já atualizada`);
  } else {
    fs.writeFileSync(arquivo, novo);
    console.log(`${caminho}: CSP regravada com ${hashes.length} hashes`);
}
}
