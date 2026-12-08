import { confirmar, erroDeCampo, iniciarDicas } from 'molde/ui';
import { iniciarTema } from 'molde/tema';
import { iniciarMenuLogo } from 'molde/menu';
import { gerarTOTP, formatarCodigo, janelaAtual, segundosRestantes, limparEntrada, normalizar, ehBase32, lerOtpauth } from '2fa/totp';
import { anel, copiar, OCULTO } from '2fa/pecas';
import { CHAVE_HISTORICO, lerHistorico, adicionarAoHistorico, definirPrivado, atualizarHistorico, iniciarHistorico } from '2fa/historico';

const CHAVE_RASCUNHO = '2fa_autosave';
const $ = (id) => document.getElementById(id);

const estado = { segredo: '', codigo: '', janela: null, privado: false, gerando: false };
const DICA_CHAVE = 'Base32 (A–Z e 2–7). Espaços são ignorados.';
const DICA_REMOVIDOS = 'Caracteres fora do Base32 (0, 1, 8, 9 e sinais) foram removidos. Confira a chave.';

// InputOTP só leitura: "287 082" vira 3 slots, separador (com o espaço no texto) e 3 slots.
const grupo = (tres) => `<span class="otp-grupo">${[...tres].map((c) => `<span class="otp-slot">${c}</span>`).join('')}</span>`;
const slots = (texto) => `${grupo(texto.slice(0, 3))}<span class="otp-separador"> </span>${grupo(texto.slice(-3))}`;
const VAZIO = `<span aria-hidden="true" class="contents">${slots('000 000')}</span><span class="sr-only">Nenhum código gerado</span>`;

function salvarRascunho() {
  try {
    localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({
      name: $('nameInputField').value,
      secret: $('secretInput').value,
      hideSecret: $('hideSecretOption').checked,
    }));
  } catch {}
}

function restaurarRascunho() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) || 'null');
    if (!salvo || typeof salvo !== 'object') return;
    if (typeof salvo.name === 'string' && salvo.name) $('nameInputField').value = salvo.name.slice(0, 30);
    if (typeof salvo.secret === 'string' && salvo.secret) $('secretInput').value = limparEntrada(salvo.secret).slice(0, 64);
    if (typeof salvo.hideSecret === 'boolean') $('hideSecretOption').checked = salvo.hideSecret;
  } catch {}
}

function mostrarCodigo() {
  const el = $('resultCode');
  const vazio = !estado.codigo;
  el.toggleAttribute('data-vazio', vazio);
  if (!$('copyButton').hasAttribute('data-copiado')) $('copyButton').disabled = vazio;
  el.innerHTML = vazio ? VAZIO : slots(estado.privado ? OCULTO : formatarCodigo(estado.codigo));
}

function mostrarTempo(restantes) {
  const tempo = $('resultTempo');
  tempo.classList.toggle('invisible', !estado.codigo);
  tempo.toggleAttribute('data-acabando', restantes <= 5);
  $('painelResultado').toggleAttribute('data-acabando', Boolean(estado.codigo) && restantes <= 5);
  $('timerText').textContent = `${restantes}s`;
  tempo.querySelector('circle:last-child').setAttribute('stroke-dashoffset', String(30 - restantes));
}

async function gerar() {
  const campo = $('secretInput');
  const segredo = normalizar(campo.value);
  if (!segredo) return erroDeCampo(campo, 'Informe a chave secreta.');
  if (!ehBase32(segredo)) return erroDeCampo(campo, 'Use só letras de A a Z e números de 2 a 7.');
  if (estado.gerando) return;
  estado.gerando = true;
  try {
    estado.codigo = await gerarTOTP(segredo);
  } catch {
    estado.gerando = false;
    return erroDeCampo(campo, 'Chave inválida: curta demais para gerar um código.');
  }
  estado.gerando = false;
  erroDeCampo(campo, '');
  $('secretInputDica').textContent = DICA_CHAVE;
  estado.segredo = segredo;
  estado.janela = janelaAtual();
  mostrarCodigo();
  mostrarTempo(segundosRestantes());
  const nome = $('nameInputField').value.trim();
  if (adicionarAoHistorico(segredo, nome, $('hideSecretOption').checked)) {
    $('nameInputField').value = '';
    salvarRascunho();
  }
}

function usarOtpauth(campo, texto) {
  const { segredo, nome } = lerOtpauth(texto);
  campo.value = limparEntrada(segredo).slice(0, 64);
  if (!campo.value) {
    salvarRascunho();
    return erroDeCampo(campo, 'O link otpauth:// não traz a chave (parâmetro secret).');
  }
  $('secretInputDica').textContent = DICA_CHAVE;
  if (ehBase32(campo.value)) erroDeCampo(campo, '');
  if (nome && !$('nameInputField').value.trim()) $('nameInputField').value = nome.slice(0, 30);
  salvarRascunho();
}

async function renovarCodigo() {
  try {
    estado.codigo = await gerarTOTP(estado.segredo);
  } catch {
    estado.codigo = '';
  }
  mostrarCodigo();
}

// Um relógio só, alinhado à virada do segundo, para o código principal e o histórico.
function relogio() {
  const agora = Date.now();
  const janela = janelaAtual(agora);
  const restantes = segundosRestantes(agora);
  const virou = janela !== estado.janela;
  if (estado.segredo) {
    if (virou) renovarCodigo();
    mostrarTempo(restantes);
  }
  estado.janela = janela;
  atualizarHistorico(virou, restantes);
  setTimeout(relogio, 1000 - (Date.now() % 1000) + 20);
}

function iniciar() {
  iniciarTema();
  iniciarMenuLogo();
  iniciarDicas();
  $('anoAtual').textContent = String(new Date().getFullYear());
  $('resultTempo').insertAdjacentHTML('afterbegin', anel('size-4'));

  restaurarRascunho();
  iniciarHistorico({ aoMudar: () => {} });
  mostrarCodigo();

  $('secretInput').addEventListener('paste', (e) => {
    const texto = e.clipboardData?.getData('text') ?? '';
    if (!lerOtpauth(texto)) return;
    e.preventDefault();
    usarOtpauth(e.target, texto);
  });
  $('secretInput').addEventListener('input', (e) => {
    const campo = e.target;
    if (lerOtpauth(campo.value)) return usarOtpauth(campo, campo.value);
    const limpo = limparEntrada(campo.value);
    const dica = $('secretInputDica');
    if (limpo !== campo.value) {
      if (normalizar(limpo) !== normalizar(campo.value)) dica.textContent = DICA_REMOVIDOS;
      campo.value = limpo;
    }
    if (!limpo) dica.textContent = DICA_CHAVE;
    if (ehBase32(limpo)) erroDeCampo(campo, '');
    salvarRascunho();
  });
  $('nameInputField').addEventListener('input', salvarRascunho);
  $('hideSecretOption').addEventListener('change', salvarRascunho);
  $('formConsulta').addEventListener('submit', (e) => {
    e.preventDefault();
    gerar();
  });

  $('copyButton').addEventListener('click', () => {
    if (estado.codigo) copiar($('copyButton'), estado.codigo, $('copyText'));
  });
  $('copyButton').addEventListener('copiado-fim', mostrarCodigo);

  $('privacyToggle').addEventListener('click', () => {
    estado.privado = !estado.privado;
    const botao = $('privacyToggle');
    const texto = estado.privado ? 'Mostrar códigos e chaves' : 'Ocultar códigos e chaves';
    botao.setAttribute('aria-pressed', String(estado.privado));
    botao.setAttribute('aria-label', texto);
    botao.setAttribute('data-dica', texto);
    $('privacyIcon').classList.toggle('hidden', estado.privado);
    $('privacyIconSlash').classList.toggle('hidden', !estado.privado);
    mostrarCodigo();
    definirPrivado(estado.privado);
  });

  $('resetButton').addEventListener('click', async () => {
    const ok = await confirmar({
      titulo: 'Apagar dados salvos?',
      texto: 'O histórico e o rascunho deste navegador serão apagados e a página recarrega. O tema fica.',
      acao: 'Apagar',
    });
    if (!ok) return;
    localStorage.removeItem(CHAVE_HISTORICO);
    localStorage.removeItem(CHAVE_RASCUNHO);
    window.location.reload();
  });

  relogio();
}

iniciar();
