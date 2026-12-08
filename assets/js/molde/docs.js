// Entrada da página de docs (docs/index.html). Destino: assets/js/molde/docs.js, igual nos 4 repositórios.
// Tema, dicas e menu do logo vêm do molde; aqui fica só o índice "Nesta página" (IndiceSecoes do Pegasus).
import { iniciarTema } from 'molde/tema';
import { iniciarDicas } from 'molde/ui';
import { iniciarMenuLogo } from 'molde/menu';

iniciarTema();
iniciarDicas();
iniciarMenuLogo();
document.getElementById('anoAtual').textContent = String(new Date().getFullYear());

// Seção atual: a última cujo título passou da linha de leitura (1/4 da altura da janela). No fim da rolagem vale a
// última, para nenhuma ficar sem vez. A âncora escolhida por clique vale até a próxima rolagem do usuário.
const links = [...document.querySelectorAll('[data-indice] a[href^="#"]')];
const titulos = [...new Set(links.map((a) => a.hash))].map((h) => document.getElementById(decodeURIComponent(h.slice(1)))).filter(Boolean);
let fixada = null;

function marcar() {
  let atual = titulos[0];
  if (fixada) {
    atual = fixada;
  } else {
    const linha = innerHeight / 4;
    for (const t of titulos) if (t.getBoundingClientRect().top <= linha) atual = t;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) atual = titulos.at(-1);
  }
  for (const a of links) {
    if (atual && a.hash === `#${atual.id}`) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
}

if (titulos.length) {
  let quadro = 0;
  addEventListener('scroll', () => {
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(marcar);
  }, { passive: true });
  addEventListener('resize', marcar, { passive: true });
  for (const evento of ['wheel', 'touchmove', 'keydown']) {
    addEventListener(evento, () => { fixada = null; }, { passive: true });
  }
  for (const a of links) {
    a.addEventListener('click', () => {
      fixada = document.getElementById(decodeURIComponent(a.hash.slice(1)));
      a.closest('details')?.removeAttribute('open');
      marcar();
    });
  }
  marcar();
}
