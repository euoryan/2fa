let avisoTimer;

// Com `voltar` (função que devolve um elemento), o foco vai para a ação e o tempo
// pausa enquanto ela tem foco de teclado; Esc ou Tab fecham e devolvem o foco a `voltar()`.
// `aoAgir` pode devolver o elemento que recebe o foco depois da ação.
export function aviso(texto, { acao, aoAgir, ms, voltar } = {}) {
  const el = document.getElementById('aviso');
  const devolver = (alvo) => alvo?.focus();
  const fechar = () => {
    clearTimeout(avisoTimer);
    const tinhaFoco = el.contains(document.activeElement);
    el.removeAttribute('data-visivel');
    if (tinhaFoco && voltar) devolver(voltar());
  };
  const contar = () => {
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(fechar, ms ?? (acao ? 6000 : 2400));
  };
  el.replaceChildren(document.createTextNode(texto));
  let botao;
  if (acao) {
    botao = document.createElement('button');
    botao.type = 'button';
    botao.textContent = acao;
    botao.addEventListener('click', () => {
      clearTimeout(avisoTimer);
      el.removeAttribute('data-visivel');
      devolver(aoAgir() ?? voltar?.());
    }, { once: true });
    botao.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return;
      e.preventDefault();
      fechar();
    });
    botao.addEventListener('focus', () => {
      if (botao.matches(':focus-visible')) clearTimeout(avisoTimer);
    });
    botao.addEventListener('blur', () => {
      if (el.hasAttribute('data-visivel')) contar();
    });
    el.append(botao);
  }
  el.setAttribute('data-visivel', '');
  contar();
  if (botao && voltar) botao.focus();
}

export function confirmar({ titulo, texto, acao }) {
  const dialogo = document.getElementById('dialogoConfirmar');
  document.getElementById('confirmarTitulo').textContent = titulo;
  document.getElementById('confirmarTexto').textContent = texto;
  document.getElementById('confirmarAcao').textContent = acao;
  dialogo.returnValue = '';
  return new Promise((resolver) => {
    dialogo.addEventListener('close', () => resolver(dialogo.returnValue === 'ok'), { once: true });
    dialogo.showModal();
  });
}

// role=radiogroup ou tablist, com setas, Home, End e tabindex móvel.
export function grupoDeOpcoes(grupo, { atributo, aoEscolher, selecionadoAttr = 'aria-checked' }) {
  const itens = () => [...grupo.querySelectorAll(`[${atributo}]`)];
  const marcar = (valor) => {
    for (const item of itens()) {
      const ativo = item.getAttribute(atributo) === valor;
      item.setAttribute(selecionadoAttr, String(ativo));
      item.tabIndex = ativo ? 0 : -1;
    }
  };
  grupo.addEventListener('click', (e) => {
    const item = e.target.closest(`[${atributo}]`);
    if (!item) return;
    aoEscolher(item.getAttribute(atributo));
  });
  grupo.addEventListener('keydown', (e) => {
    const lista = itens();
    const atual = lista.indexOf(document.activeElement);
    if (atual < 0) return;
    const alvo = { ArrowRight: atual + 1, ArrowDown: atual + 1, ArrowLeft: atual - 1, ArrowUp: atual - 1, Home: 0, End: lista.length - 1 }[e.key];
    if (alvo === undefined) return;
    e.preventDefault();
    const item = lista[(alvo + lista.length) % lista.length];
    item.focus();
    aoEscolher(item.getAttribute(atributo));
  });
  return { marcar };
}

export function erroDeCampo(campo, mensagem) {
  const alvo = document.getElementById(`${campo.id}Erro`);
  if (mensagem) {
    campo.setAttribute('aria-invalid', 'true');
    if (alvo) alvo.textContent = mensagem;
    campo.focus();
  } else {
    campo.removeAttribute('aria-invalid');
    if (alvo) alvo.textContent = '';
  }
}

export function escaparHtml(texto) {
  const div = document.createElement('div');
  div.textContent = texto;
  return div.innerHTML;
}

// Tooltip do Pegasus para todo elemento com data-dica (texto curto, já presente no aria-label).
// Um só balão fixo no body: não é cortado pelo overflow do cartão. Abre após 400 ms com
// ponteiro fino ou na hora com foco de teclado; fecha ao sair, ao clicar, com Esc ou ao rolar.
export function iniciarDicas() {
  const balao = document.createElement('div');
  balao.className = 'dica-flutuante';
  balao.setAttribute('aria-hidden', 'true');
  balao.hidden = true;
  document.body.append(balao);
  let alvo = null;
  let espera;
  const esconder = () => {
    clearTimeout(espera);
    alvo = null;
    balao.hidden = true;
  };
  const mostrar = (el) => {
    const texto = el.getAttribute('data-dica');
    if (!texto || !el.isConnected) return;
    alvo = el;
    balao.textContent = texto;
    balao.hidden = false;
    const r = el.getBoundingClientRect();
    const b = balao.getBoundingClientRect();
    const margem = 8;
    let topo = r.top - b.height - 6;
    if (topo < margem) topo = r.bottom + 6;
    const esquerda = Math.min(Math.max(r.left + r.width / 2 - b.width / 2, margem), innerWidth - b.width - margem);
    balao.style.translate = `${Math.round(esquerda)}px ${Math.round(topo)}px`;
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest?.('[data-dica]');
    if (!el || el === alvo) return;
    esconder();
    espera = setTimeout(() => mostrar(el), 400);
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest?.('[data-dica]');
    if (el && !el.contains(e.relatedTarget)) esconder();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('[data-dica]');
    if (el && el.matches(':focus-visible')) {
      esconder();
      mostrar(el);
    }
  });
  document.addEventListener('focusout', esconder);
  document.addEventListener('pointerdown', esconder, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && alvo) esconder();
  });
  addEventListener('scroll', esconder, { capture: true, passive: true });
  addEventListener('resize', esconder, { passive: true });
}
