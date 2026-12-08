// Menu do logo (menu-ajuda.tsx do Pegasus): o logotipo do cabeçalho abre Docs, Página inicial e Privacidade.
// Destino: assets/js/molde/menu.js, igual nos 4 repositórios. Uso: iniciarMenuLogo() uma vez no main.js e no docs.js.
// Teclado: Enter, Espaço ou seta abre com o foco no primeiro item; setas, Home e End andam; Esc fecha e devolve o
// foco ao botão; Tab fecha e segue o fluxo; clique fora fecha. Itens são <a role="menuitem"> (navegam sozinhos).
export function iniciarMenuLogo({ botao = 'logoBotao', menu = 'logoMenu' } = {}) {
  const gatilho = document.getElementById(botao);
  const painel = document.getElementById(menu);
  if (!gatilho || !painel) return;
  const itens = () => [...painel.querySelectorAll('[role=menuitem]')];

  const abrir = (ultimo = false) => {
    painel.hidden = false;
    gatilho.setAttribute('aria-expanded', 'true');
    const lista = itens();
    (ultimo ? lista.at(-1) : lista[0])?.focus();
  };
  const fechar = (devolverFoco = true) => {
    if (painel.hidden) return;
    painel.hidden = true;
    gatilho.setAttribute('aria-expanded', 'false');
    if (devolverFoco) gatilho.focus();
  };

  gatilho.addEventListener('click', () => (painel.hidden ? abrir() : fechar()));
  gatilho.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    abrir(e.key === 'ArrowUp');
  });
  painel.addEventListener('keydown', (e) => {
    const lista = itens();
    const atual = lista.indexOf(document.activeElement);
    const alvo = { ArrowDown: atual + 1, ArrowUp: atual - 1, Home: 0, End: lista.length - 1 }[e.key];
    if (alvo !== undefined) {
      e.preventDefault();
      lista[(alvo + lista.length) % lista.length].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      fechar();
    } else if (e.key === 'Tab') {
      fechar(false);
    }
  });
  painel.addEventListener('click', (e) => {
    if (e.target.closest('[role=menuitem]')) fechar(false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!painel.hidden && !painel.contains(e.target) && !gatilho.contains(e.target)) fechar(false);
  });
  // Voltar pelo histórico do navegador não pode reabrir a página com o menu aberto.
  addEventListener('pageshow', () => fechar(false));
}
