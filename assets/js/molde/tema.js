// Preferência em localStorage.theme_preference (system | light | dark), aplicada em <html data-theme>.
const CHAVE = 'theme_preference';
const midia = window.matchMedia('(prefers-color-scheme: dark)');
const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)');

function preferencia() {
  try {
    const valor = localStorage.getItem(CHAVE);
    return valor === 'light' || valor === 'dark' ? valor : 'system';
  } catch {
    return 'system';
  }
}

const efetivo = (pref) => (pref === 'system' ? (midia.matches ? 'dark' : 'light') : pref);
const aplicar = (pref) => document.documentElement.setAttribute('data-theme', efetivo(pref));

function aplicarComCirculo(pref, origem) {
  const muda = efetivo(pref) !== document.documentElement.getAttribute('data-theme');
  if (!muda || reduzir.matches || !document.startViewTransition) return aplicar(pref);
  const r = origem.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const raio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const transicao = document.startViewTransition(() => aplicar(pref));
  transicao.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${raio}px at ${x}px ${y}px)`] },
      { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' },
    );
  });
}

export function iniciarTema() {
  const botao = document.getElementById('temaBotao');
  const menu = document.getElementById('temaMenu');
  const itens = [...menu.querySelectorAll('[data-tema]')];
  const nomes = { system: 'Sistema', light: 'Claro', dark: 'Escuro' };

  const marcar = (pref) => {
    for (const item of itens) item.setAttribute('aria-checked', String(item.dataset.tema === pref));
    botao.setAttribute('aria-label', `Tema: ${nomes[pref]}`);
    botao.setAttribute('data-dica', `Tema: ${nomes[pref]}`);
    botao.removeAttribute('title');
  };
  const abrir = () => {
    menu.hidden = false;
    botao.setAttribute('aria-expanded', 'true');
    (itens.find((i) => i.getAttribute('aria-checked') === 'true') || itens[0]).focus();
  };
  const fechar = (devolverFoco = true) => {
    if (menu.hidden) return;
    menu.hidden = true;
    botao.setAttribute('aria-expanded', 'false');
    if (devolverFoco) botao.focus();
  };
  const escolher = (pref) => {
    try {
      localStorage.setItem(CHAVE, pref);
    } catch {}
    marcar(pref);
    fechar();
    aplicarComCirculo(pref, botao);
  };

  botao.addEventListener('click', () => (menu.hidden ? abrir() : fechar()));
  botao.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      abrir();
    }
  });
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('[data-tema]');
    if (item) escolher(item.dataset.tema);
  });
  menu.addEventListener('keydown', (e) => {
    const i = itens.indexOf(document.activeElement);
    const alvo = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: itens.length - 1 }[e.key];
    if (alvo !== undefined) {
      e.preventDefault();
      itens[(alvo + itens.length) % itens.length].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      fechar();
    } else if (e.key === 'Tab') {
      fechar(false);
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !botao.contains(e.target)) fechar(false);
  });

  const pref = preferencia();
  aplicar(pref);
  marcar(pref);
  midia.addEventListener('change', () => {
    if (preferencia() === 'system') aplicar('system');
  });
}
