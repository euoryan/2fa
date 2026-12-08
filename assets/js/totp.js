// TOTP da RFC 6238: HMAC-SHA1, janelas de 30 s, 6 dígitos.
export const PERIODO = 30;
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const limparEntrada = (texto) => texto.replace(/[^A-Za-z2-7\s]/g, '').toUpperCase();
export const normalizar = (texto) => texto.replace(/\s+/g, '').toUpperCase();
export const ehBase32 = (texto) => /^[A-Z2-7]+$/.test(normalizar(texto));

export function lerOtpauth(texto) {
  if (!/^\s*otpauth:\/\//i.test(texto)) return null;
  try {
    const url = new URL(texto.trim());
    const rotulo = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const emissor = url.searchParams.get('issuer') || rotulo.split(':')[0];
    return { segredo: url.searchParams.get('secret') ?? '', nome: emissor.trim() };
  } catch {
    return { segredo: '', nome: '' };
  }
}

function base32ParaBytes(texto) {
  let bits = '';
  for (const letra of normalizar(texto)) {
    const valor = ALFABETO.indexOf(letra);
    if (valor < 0) throw new Error('Base32 inválido');
    bits += valor.toString(2).padStart(5, '0');
  }
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return bytes;
}

export const janelaAtual = (agora = Date.now()) => Math.floor(agora / 1000 / PERIODO);
export const segundosRestantes = (agora = Date.now()) => PERIODO - (Math.floor(agora / 1000) % PERIODO);

export async function gerarTOTP(segredo, janela = janelaAtual()) {
  const chave = base32ParaBytes(segredo);
  if (!chave.length) throw new Error('Chave curta demais');
  const contador = new ArrayBuffer(8);
  const visao = new DataView(contador);
  visao.setUint32(0, Math.floor(janela / 2 ** 32));
  visao.setUint32(4, janela >>> 0);
  const cripto = await crypto.subtle.importKey('raw', chave, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', cripto, contador));
  const inicio = hmac[hmac.length - 1] & 0x0f;
  const numero = ((hmac[inicio] & 0x7f) << 24) | (hmac[inicio + 1] << 16) | (hmac[inicio + 2] << 8) | hmac[inicio + 3];
  return String(numero % 1e6).padStart(6, '0');
}

export const formatarCodigo = (codigo) => `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
