import { aviso } from 'molde/ui';

export const OCULTO = '••• •••';

export const escapar = (texto) => String(texto).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const svg = (corpo) => `<svg class="lucide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;

export const icones = {
  relogio: svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
  mais: svg('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>'),
};

// Anel de 30 s: o traço some conforme a janela acaba.
export const anel = (tamanho) => `<svg viewBox="0 0 16 16" class="${tamanho} shrink-0 -rotate-90" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="2"/><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2" pathLength="30" stroke-dasharray="30" stroke-dashoffset="0"/></svg>`;

export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.className = 'fixed opacity-0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

const tempos = new WeakMap();

export async function copiar(botao, texto, rotulo, mensagem) {
  if (!(await copiarTexto(texto))) {
    aviso('Não foi possível copiar');
    return;
  }
  if (!rotulo) {
    aviso(mensagem ?? 'Copiado');
    return;
  }
  if (!botao.hasAttribute('data-copiado')) botao.dataset.rotulo = rotulo.textContent;
  botao.setAttribute('data-copiado', '');
  rotulo.textContent = 'Copiado!';
  clearTimeout(tempos.get(botao));
  tempos.set(botao, setTimeout(() => {
    botao.removeAttribute('data-copiado');
    rotulo.textContent = botao.dataset.rotulo;
    botao.dispatchEvent(new CustomEvent('copiado-fim', { bubbles: true }));
  }, 2000));
}
