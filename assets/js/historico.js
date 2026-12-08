// 2fa_history = [{ id, name, fullSecret, showSeed, createdAt }], mais novo primeiro, até 20.
import { aviso, confirmar } from 'molde/ui';
import { gerarTOTP, formatarCodigo, segundosRestantes } from '2fa/totp';
import { anel, copiar, escapar, icones, OCULTO } from '2fa/pecas';

export const CHAVE_HISTORICO = '2fa_history';
const MAXIMO = 20;
let modoPrivado = false;
let recemChegado = null;
const codigos = new Map();

export function lerHistorico() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_HISTORICO) || '[]');
    return Array.isArray(salvo) ? salvo.filter((h) => h && typeof h.fullSecret === 'string') : [];
  } catch {
    return [];
  }
}

function gravar(lista) {
  try {
    localStorage.setItem(CHAVE_HISTORICO, JSON.stringify(lista));
  } catch {}
}

const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
const mostraSeed = (item) => (item.showSeed !== undefined ? item.showSeed : item.hideSecret === false);

export function adicionarAoHistorico(segredo, nome, showSeed) {
  const lista = lerHistorico();
  const existente = lista.findIndex((h) => h.fullSecret === segredo);
  if (existente !== -1) {
    lista.unshift(...lista.splice(existente, 1));
    gravar(lista);
    renderizar();
    return false;
  }
  recemChegado = novoId();
  lista.unshift({
    id: recemChegado,
    name: nome || `Consulta ${lista.length + 1}`,
    fullSecret: segredo,
    showSeed,
    createdAt: new Date().toISOString(),
  });
  gravar(lista.slice(0, MAXIMO));
  renderizar();
  return true;
}

export function definirPrivado(ativo) {
  modoPrivado = ativo;
  renderizar();
}

function linha(item) {
  const nome = escapar(item.name);
  const seedVisivel = mostraSeed(item) && !modoPrivado;
  const seed = seedVisivel ? escapar(item.fullSecret) : OCULTO;
  return `
    <li class="flex h-12 items-center gap-3 px-4${item.id === recemChegado ? ' entra' : ''}" data-history-id="${escapar(item.id)}">
      <div class="grid min-w-0 flex-1" data-info>
        <button type="button" class="min-w-0 cursor-text truncate rounded-sm text-left text-[0.8125rem] font-medium leading-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50" data-acao="renomear">${nome}</button>
        <p class="min-w-0 truncate font-mono text-xs leading-4 text-muted-foreground" data-seed>${seed}</p>
      </div>
      <span class="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground data-acabando:text-destructive sm:w-8" data-tempo>${anel('size-3.5')}<span class="max-sm:hidden" data-segundos></span></span>
      <div class="acoes-linha">
        <button type="button" class="btn btn-fantasma btn-sm w-[4.75rem] font-mono tabular-nums" data-acao="copiar" aria-label="Copiar código de ${nome}" data-dica="Copiar código"><span data-codigo>${modoPrivado ? OCULTO : ''}</span></button>
        <button type="button" class="btn btn-fantasma btn-icone-sm" data-acao="menu" data-chave-visivel="${seedVisivel}" aria-haspopup="menu" aria-expanded="false" aria-controls="menuLinha" aria-label="Mais ações de ${nome}" data-dica="Mais ações">${icones.mais}</button>
      </div>
    </li>`;
}

export function renderizar() {
  fecharMenu(false);
  const lista = lerHistorico();
  const el = document.getElementById('historyList');
  document.getElementById('historicoTotal').textContent = lista.length ? String(lista.length) : '';
  document.getElementById('clearButton').hidden = lista.length === 0;
  for (const id of codigos.keys()) if (!lista.some((h) => h.id === id)) codigos.delete(id);
  if (!lista.length) {
    el.innerHTML = `<li class="vazio">
      <span class="vazio-icone" aria-hidden="true">${icones.relogio}</span>
      <p class="vazio-titulo">Nada salvo ainda</p>
      <p class="vazio-descricao">Ao gerar, a consulta fica aqui com o código sempre atualizado.</p>
    </li>`;
    return;
  }
  el.innerHTML = lista.map(linha).join('');
  recemChegado = null;
  atualizarHistorico(true, segundosRestantes());
}

export async function atualizarHistorico(virou, restantes) {
  const linhas = document.querySelectorAll('#historyList [data-history-id]');
  for (const li of linhas) {
    if (restantes !== undefined) {
      li.querySelector('[data-segundos]').textContent = `${restantes}s`;
      li.querySelector('[data-tempo]').toggleAttribute('data-acabando', restantes <= 5);
      li.querySelector('[data-tempo] circle:last-child').setAttribute('stroke-dashoffset', String(30 - restantes));
    }
  }
  if (!virou) return;
  for (const item of lerHistorico()) {
    let codigo = null;
    try {
      codigo = await gerarTOTP(item.fullSecret);
    } catch {}
    codigos.set(item.id, codigo);
    const alvo = document.querySelector(`[data-history-id="${CSS.escape(item.id)}"] [data-codigo]`);
    if (alvo && !alvo.closest('[data-copiado]')) alvo.textContent = modoPrivado ? OCULTO : codigo ? formatarCodigo(codigo) : 'Erro';
  }
}

function editarNome(li, id) {
  const item = lerHistorico().find((h) => h.id === id);
  if (!item) return;
  const info = li.querySelector('[data-info]');
  const campo = document.createElement('input');
  campo.type = 'text';
  campo.maxLength = 30;
  campo.value = item.name;
  campo.className = 'campo min-w-0 flex-1 font-medium';
  campo.setAttribute('aria-label', 'Nome da consulta');
  info.replaceWith(campo);
  campo.focus();
  campo.select();
  let feito = false;
  const concluir = (salvar) => {
    if (feito) return;
    feito = true;
    const novo = campo.value.trim();
    if (salvar && novo) {
      const lista = lerHistorico();
      const alvo = lista.find((h) => h.id === id);
      if (alvo) {
        alvo.name = novo;
        gravar(lista);
      }
    }
    renderizar();
    document.querySelector(`[data-history-id="${CSS.escape(id)}"] [data-acao="menu"]`)?.focus();
  };
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      concluir(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      concluir(false);
    }
  });
  campo.addEventListener('blur', () => concluir(true));
}

function focoAposExcluir(indice) {
  return () => {
    const botoes = document.querySelectorAll('#historyList [data-acao="menu"]');
    const alvo = botoes[Math.min(indice, botoes.length - 1)];
    if (alvo) return alvo;
    const titulo = document.getElementById('tituloHistorico');
    titulo.tabIndex = -1;
    return titulo;
  };
}

const botaoMenu = (id) => document.querySelector(`[data-history-id="${CSS.escape(id)}"] [data-acao="menu"]`);

// Menu "Mais ações" da linha (DropdownMenu do Pegasus): um só painel, posicionado sob o botão da linha.
let menuDe = null; // { botao, id }

function fecharMenu(devolverFoco = true) {
  if (!menuDe) return;
  const { botao } = menuDe;
  menuDe = null;
  document.getElementById('menuLinha').hidden = true;
  botao.setAttribute('aria-expanded', 'false');
  if (devolverFoco && botao.isConnected) botao.focus();
}

function alternarMenu(botao, id) {
  if (menuDe?.botao === botao) return fecharMenu();
  fecharMenu(false);
  const menu = document.getElementById('menuLinha');
  menuDe = { botao, id };
  botao.setAttribute('aria-expanded', 'true');
  menu.querySelector('[data-acao=chave]').disabled = botao.getAttribute('data-chave-visivel') !== 'true';
  menu.hidden = false;
  const r = botao.getBoundingClientRect();
  const m = menu.getBoundingClientRect();
  const topo = r.bottom + 6 + m.height > innerHeight - 8 ? r.top - 6 - m.height : r.bottom + 6;
  menu.style.top = `${Math.max(8, topo)}px`;
  menu.style.left = `${Math.max(8, Math.min(r.right - m.width, innerWidth - m.width - 8))}px`;
  menu.querySelector('[role=menuitem]:not(:disabled)').focus();
}

function excluir(item, aoMudar) {
  const lista = lerHistorico();
  const indice = lista.findIndex((h) => h.id === item.id);
  lista.splice(indice, 1);
  gravar(lista);
  renderizar();
  aoMudar();
  aviso(`"${item.name}" excluída`, {
    acao: 'Desfazer',
    aoAgir() {
      const atual = lerHistorico();
      atual.splice(Math.min(indice, atual.length), 0, item);
      gravar(atual.slice(0, MAXIMO));
      renderizar();
      aoMudar();
      return botaoMenu(item.id);
    },
    voltar: focoAposExcluir(indice),
  });
}

function iniciarMenu(aoMudar) {
  const menu = document.getElementById('menuLinha');
  const itens = () => [...menu.querySelectorAll('[role=menuitem]:not(:disabled)')];
  menu.addEventListener('click', (e) => {
    const alvo = e.target.closest('[role=menuitem]');
    if (!alvo || !menuDe) return;
    const { id } = menuDe;
    const item = lerHistorico().find((h) => h.id === id);
    const li = document.querySelector(`[data-history-id="${CSS.escape(id)}"]`);
    if (!item || !li) return fecharMenu();
    const acao = alvo.getAttribute('data-acao');
    if (acao === 'chave') {
      const botao = menuDe.botao;
      fecharMenu();
      if (mostraSeed(item) && !modoPrivado) copiar(botao, item.fullSecret, null, 'Chave copiada');
    } else if (acao === 'editar') {
      fecharMenu(false);
      editarNome(li, id);
    } else if (acao === 'excluir') {
      fecharMenu(false);
      excluir(item, aoMudar);
    }
  });
  menu.addEventListener('keydown', (e) => {
    const lista = itens();
    const atual = lista.indexOf(document.activeElement);
    const destino = { ArrowDown: atual + 1, ArrowUp: atual - 1, Home: 0, End: lista.length - 1 }[e.key];
    if (destino !== undefined) {
      e.preventDefault();
      lista[(destino + lista.length) % lista.length].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      fecharMenu();
    } else if (e.key === 'Tab') fecharMenu(false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (menuDe && !menu.contains(e.target) && !menuDe.botao.contains(e.target)) fecharMenu(false);
  });
  document.getElementById('historicoRolagem').addEventListener('scroll', () => fecharMenu(false), { passive: true });
  addEventListener('resize', () => fecharMenu(false));
}

export function iniciarHistorico({ aoMudar }) {
  iniciarMenu(aoMudar);
  const el = document.getElementById('historyList');
  el.addEventListener('copiado-fim', () => atualizarHistorico(true));
  el.addEventListener('click', async (e) => {
    const alvo = e.target.closest('[data-acao]');
    if (!alvo) return;
    const li = alvo.closest('[data-history-id]');
    const id = li?.getAttribute('data-history-id');
    const item = lerHistorico().find((h) => h.id === id);
    if (!item) return;
    const acao = alvo.getAttribute('data-acao');
    if (acao === 'copiar') {
      const codigo = codigos.get(id) ?? (await gerarTOTP(item.fullSecret).catch(() => null));
      if (codigo) copiar(alvo, codigo, alvo.querySelector('[data-codigo]'));
    } else if (acao === 'menu') {
      alternarMenu(alvo, id);
    } else if (acao === 'renomear') {
      editarNome(li, id);
    }
  });
  document.getElementById('clearButton').addEventListener('click', async () => {
    const total = lerHistorico().length;
    const ok = await confirmar({
      titulo: 'Limpar o histórico?',
      texto: `${total === 1 ? 'A consulta salva' : `As ${total} consultas salvas`} neste navegador ${total === 1 ? 'será apagada' : 'serão apagadas'}.`,
      acao: 'Limpar tudo',
    });
    if (!ok) return;
    gravar([]);
    renderizar();
    aoMudar();
  });
  renderizar();
}
