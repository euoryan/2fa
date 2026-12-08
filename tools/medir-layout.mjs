// Mede o 2fa pela ESPEC-ferramentas-v2 (M1 a M7) e pelos pedidos de fluidez (R7.5); imprime texto.
// Uso: PLAYWRIGHT=<caminho do playwright-core/index.mjs> node tools/medir-layout.mjs [url] [pasta-de-capturas]
// Precisa do Chrome em /usr/bin/google-chrome e da prévia rodando (python3 -m http.server 3329 na raiz).
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const URL_BASE = process.argv[2] ?? 'http://127.0.0.1:3329/';
const CAPTURAS = process.argv[3];
const TOL = 0.5;
const LARGURAS = [
  [1280, 800, false],
  [768, 1024, true],
  [390, 844, true],
];
const CASCA = { 1280: 1088, 768: 704, 390: 358 };
const ESTADOS = ['vazio', 'gerado', 'erro', 'privado'];
const FOTOS = { '1280-light-gerado': 1, '768-dark-gerado': 1, '390-light-gerado': 1 };
const resultados = [];
const erros = [];
const hosts = new Set();

const anotar = (m, caso, ok, detalhe = '') => resultados.push({ m, caso, ok, detalhe });
const igual = (a, b) => Math.abs(a - b) <= TOL;
const todosIguais = (lista) => lista.every((v) => igual(v, lista[0]));
const fx = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v);

const HISTORICO = [
  { id: 'a1', name: 'GitHub', fullSecret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', showSeed: true, createdAt: '2026-12-07T10:00:00.000Z' },
  { id: 'a2', name: 'Conta com nome bem comprido para cortar no fim da linha', fullSecret: 'JBSWY3DPEHPK3PXP', showSeed: false, createdAt: '2026-12-07T09:00:00.000Z' },
  { id: 'a3', name: 'Legado', fullSecret: 'KRSXG5CTMVRXEZLU', hideSecret: false, createdAt: '2026-12-07T08:00:00.000Z' },
];

async function preparar(page, estado) {
  if (estado === 'vazio') return;
  await page.evaluate((h) => localStorage.setItem('2fa_history', JSON.stringify(h)), HISTORICO);
  await page.reload();
  if (estado === 'erro') {
    await page.click('#generateButton');
  } else {
    await page.fill('#secretInput', 'MFRGGZDFMZTWQ2LK');
    await page.click('#generateButton');
    await page.waitForFunction(() => !document.getElementById('resultCode').hasAttribute('data-vazio'));
    if (estado === 'privado') await page.click('#privacyToggle');
  }
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
}

function medir() {
  const R = (e) => {
    const r = e.getBoundingClientRect();
    return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
  };
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().height > 0);
  // Cor computada (lab, oklab, color-mix) para RGB pelo canvas, composta sobre o fundo.
  const tela = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (cor) => {
    tela.clearRect(0, 0, 1, 1);
    tela.fillStyle = '#000';
    tela.fillStyle = cor;
    tela.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = tela.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const sobre = ([r, g, b, a], [R2, G2, B2]) => [r * a + R2 * (1 - a), g * a + G2 * (1 - a), b * a + B2 * (1 - a)];
  const lum = (c) => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const fundoDe = (el) => {
    const camadas = [];
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 0) camadas.push(c);
      if (c[3] === 1) break;
    }
    if (!camadas.length || camadas.at(-1)[3] < 1) camadas.push(rgba(getComputedStyle(document.body).backgroundColor));
    return camadas.reverse().reduce((base, c) => sobre(c, base), [255, 255, 255]);
  };
  const razao = (el, prop = 'color', ref) => {
    const fundo = fundoDe(ref ?? el);
    return contraste(sobre(rgba(getComputedStyle(el)[prop]), fundo), fundo);
  };

  const painel = $('#painelCampos');
  const pad = parseFloat(getComputedStyle(painel).paddingLeft);
  const linhas = [...painel.children].filter((e) => e.getBoundingClientRect().height > 0);
  const slots = $$('#resultCode .otp-slot');
  const tempo = $('#resultTempo');
  return {
    rolagem: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    coarse: matchMedia('(pointer: coarse)').matches,
    casca: [$('body > header .casca'), $('main > header'), $('.grade-ferramenta'), $('footer .casca')].map((e) => {
      const r = R(e);
      const cs = getComputedStyle(e);
      return { l: r.l + (e.matches('.casca') ? parseFloat(cs.paddingLeft) : 0), r: r.r - (e.matches('.casca') ? parseFloat(cs.paddingRight) : 0) };
    }),
    tituloBase: R($('main > header')).b,
    grade: R($('.grade-ferramenta')),
    form: R($('#formConsulta')),
    lateral: R($('section[aria-labelledby=tituloHistorico]')),
    cartoes: $$('main .cartao').map(R),
    painel: { ...R(painel), pad },
    campos: $$('#painelCampos .campo').map(R),
    checkbox: R($('label[for=hideSecretOption]')),
    rotuloCodigo: R($('#rotuloCodigo')),
    linhas: linhas.map(R),
    rotulos: $$('#painelCampos .campo-bloco').map((b) => ({ rotulo: R(b.querySelector('.rotulo')), campo: R(b.querySelector('.campo')) })),
    altos: [...$$('main .btn:not(.btn-sm):not(.btn-icone-sm)'), ...$$('main .campo'), ...slots].map((e) => ({ id: e.id || e.className.split(' ')[0] + ':' + e.textContent.trim().slice(0, 12), h: e.getBoundingClientRect().height })),
    baixos: $$('#historyList .btn-sm, #historyList .btn-icone-sm').map((e) => e.getBoundingClientRect().height),
    baixosCabeca: $$('.cartao-cabeca .btn-sm').map((e) => e.getBoundingClientRect().height),
    faixas: [...$$('main .cartao-cabeca'), ...$$('main .cartao-pe')].map((e) => e.getBoundingClientRect().height),
    linhasHist: $$('#historyList > li:not(.vazio)').map((e) => e.getBoundingClientRect().height),
    privacidade: R($('#privacyToggle')),
    cabecalho: R($('main > header')),
    tituloH1: R($('main > header h1')),
    nomes: $$('#historyList [data-info]').map((e) => e.getBoundingClientRect().width),
    acoesLinha: $$('#historyList .acoes-linha').map((e) => e.children.length),
    semAjuda: !$('#tituloAjuda') && !$('details[name=ajuda]'),
    marcadores: { barra: Boolean($('#resultProgresso')), aneis: tempo.querySelectorAll('circle').length },
    acoes: $$('#formConsulta .cartao-pe .btn').map(R),
    bloco: R($('#resultBloco')),
    caixa: R($('#caixaResultado')),
    otp: R($('#resultCode')),
    tempoBox: R(tempo),
    slots: slots.length,
    tempo: tempo.classList.contains('invisible') ? null : R(tempo),
    primaria: R($('#generateButton')),
    fonteCampos: $$('main .campo').map((e) => parseFloat(getComputedStyle(e).fontSize)),
    contraste: {
      descricao: razao($('.descricao-pagina')),
      dica: $('#secretInputDica').getBoundingClientRect().height ? razao($('#secretInputDica')) : 99,
      vazioSlot: $('#resultCode[data-vazio] .otp-slot') ? razao($('#resultCode .otp-slot'), 'color', $('#formConsulta')) : 99,
      bordaSlot: razao($('#resultCode .otp-slot'), 'borderTopColor', $('#formConsulta')),
      tempo: tempo.classList.contains('invisible') ? 99 : razao(tempo),
      seed: $('#historyList [data-seed]') ? razao($('#historyList [data-seed]')) : 99,
      vazioDescricao: $('.vazio-descricao') ? razao($('.vazio-descricao')) : 99,
      rodape: razao($('footer .link-discreto')),
    },
    frase: (() => {
      const p = $('footer p.mt-4');
      return { h: p.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(p).lineHeight), cabe: p.scrollWidth <= p.clientWidth + 1 };
    })(),
  };
}

function avaliar(caso, d, largura) {
  anotar('rolagem lateral', caso, d.rolagem <= 0, `${d.rolagem}`);
  // M1: casca comum e vãos de 24.
  const c = d.casca;
  const larguraCasca = c[0].r - c[0].l;
  const vaos = [d.grade.t - d.tituloBase];
  if (largura >= 1024) {
    vaos.push(d.lateral.l - d.form.r);
    vaos.push(...d.cartoes.slice(2).map((x, i) => x.t - d.cartoes[i + 1].b));
  } else {
    vaos.push(...d.cartoes.slice(1).map((x, i) => x.t - d.cartoes[i].b));
  }
  const colunas = largura >= 1024 ? igual(d.form.w, (larguraCasca - 24) / 2) && igual(d.lateral.w, d.form.w) && igual(d.form.t, d.lateral.t) && igual(d.form.b, d.lateral.b) : igual(d.form.w, larguraCasca);
  anotar('M1 casca', caso, todosIguais(c.map((x) => x.l)) && todosIguais(c.map((x) => x.r)) && igual(larguraCasca, CASCA[largura]) && vaos.every((v) => igual(v, 24)) && colunas,
    `casca ${c.map((x) => `${fx(x.l)}-${fx(x.r)}`).join(' ')} (${fx(larguraCasca)}) vãos ${vaos.map(fx)} colunas ${fx(d.form.w)}/${fx(d.lateral.w)}`);
  // M2: linhas do painel em painel.left + 16 e painel.right - 16; código na caixa do resultado (HARMONIA), 14 px para dentro.
  const L = d.painel.l + 16;
  const Rr = d.painel.r - 16;
  const m2 = igual(d.painel.pad, 16) && d.campos.every((x) => igual(x.l, L) && igual(x.r, Rr)) && igual(d.checkbox.l, L) && igual(d.rotuloCodigo.l, L) && igual(d.caixa.l, L) && igual(d.caixa.r, Rr) && igual((d.otp.l + d.tempoBox.r) / 2, (d.caixa.l + d.caixa.r) / 2);
  anotar('M2 bordas', caso, m2, `campos ${d.campos.map((x) => `${fx(x.l)}-${fx(x.r)}`).join(' ')} borda ${fx(L)}-${fx(Rr)} check ${fx(d.checkbox.l)} caixa ${fx(d.caixa.l)}-${fx(d.caixa.r)} código+tempo ${fx(d.otp.l)}-${fx(d.tempoBox.r)} (centro ${fx((d.otp.l + d.tempoBox.r) / 2)}/${fx((d.caixa.l + d.caixa.r) / 2)})`);
  // M3: controles 32; ações de linha 28 (36 no toque, como o icon-sm do Pegasus); btn-sm do cabeçalho 28 (32 no toque); faixas 57; linhas 48.
  const fora = d.altos.filter((x) => !igual(x.h, 32));
  const baixo = d.coarse ? 36 : 28;
  const m3 = !fora.length && d.baixos.every((h) => igual(h, baixo)) && d.baixosCabeca.every((h) => igual(h, d.coarse ? 32 : 28)) && d.faixas.every((h) => igual(h, 57)) && d.linhasHist.every((h) => igual(h, 48));
  anotar('M3 alturas', caso, m3, `${fora.map((x) => `${x.id}=${x.h}`).join(' ') || '32 ok'} · linha ${[...new Set(d.baixos)]}/${baixo} · faixas ${[...new Set(d.faixas)]} · hist ${[...new Set(d.linhasHist)]}`);
  // M4: InputOTP (6 slots, 208), bloco w-fit <= 220; um só marcador de tempo (anel + segundos) ao lado, centrado nos slots; sem barra.
  const tempoOk = !d.tempo || (d.tempo.l > d.bloco.r && igual(d.tempo.t + d.tempo.h / 2, d.otp.t + d.otp.h / 2));
  anotar('M4 resultado', caso, d.slots === 6 && igual(d.otp.w, 208) && d.bloco.w <= 220 && tempoOk && !d.marcadores.barra && d.marcadores.aneis === 2,
    `slots ${d.slots} otp ${fx(d.otp.w)} marcadores ${JSON.stringify(d.marcadores)} bloco ${fx(d.bloco.w)} tempo ${d.tempo ? fx(d.tempo.l) : '-'}`);
  // T1: o olho de privacidade é ação da página: no canto direito do cabeçalho, 32 px, sem mexer no título (R8.4).
  const olho = d.privacidade;
  anotar('T1 ação da página', caso, igual(olho.r, c[0].r) && igual(olho.w, 32) && igual(olho.h, 32) && igual(d.tituloH1.l, c[0].l) && olho.t >= d.cabecalho.t - TOL && olho.b <= d.cabecalho.b + TOL,
    `olho ${fx(olho.l)}-${fx(olho.r)} (${fx(olho.w)}x${fx(olho.h)}) casca até ${fx(c[0].r)} título ${fx(d.tituloH1.l)}`);
  // T2/F2/F6: linha com 2 ações (código + Mais ações); nome com 140 px ou mais (R8.8); sem cartão Ajuda.
  anotar('T2 linha', caso, d.acoesLinha.every((n) => n === 2) && d.nomes.every((w) => w >= 140) && d.semAjuda && d.cartoes.length === 2,
    `ações por linha ${[...new Set(d.acoesLinha)]} nome mín. ${d.nomes.length ? fx(Math.min(...d.nomes)) : '-'} cartões ${d.cartoes.length} sem Ajuda ${d.semAjuda}`);
  // Pé: botões gêmeos, alinhados à direita (>= 640) ou de ponta a ponta (390).
  const a = d.acoes;
  const gemeos = todosIguais(a.map((x) => x.t)) && todosIguais(a.map((x) => x.h)) && todosIguais(a.map((x) => x.w));
  const alinhado = largura < 640 ? igual(a[0].l, L) && igual(a.at(-1).r, Rr) : igual(a.at(-1).r, Rr);
  anotar('pé', caso, gemeos && alinhado, `top ${a.map((x) => fx(x.t))} w ${a.map((x) => fx(x.w))} fim ${fx(a.at(-1).r)}/${fx(Rr)}`);
  // Ritmo: 16 entre linhas, 8 rótulo→campo.
  const vaosLinhas = d.linhas.slice(1).map((l, i) => l.t - d.linhas[i].b);
  const rot = d.rotulos.map((r) => r.campo.t - r.rotulo.b);
  anotar('ritmo', caso, vaosLinhas.every((v) => igual(v, 16)) && rot.every((v) => igual(v, 8)), `vãos ${vaosLinhas.map(fx)} rótulo ${rot.map(fx)}`);
  // M5: primeira dobra no celular.
  if (largura === 390) anotar('M5 dobra', caso, d.primaria.b <= 780, `base de Gerar código ${fx(d.primaria.b)}`);
  // M6: contraste e fonte 16 abaixo de 768.
  const k = d.contraste;
  const textos = [k.descricao, k.dica, k.tempo, k.seed, k.vazioDescricao, k.rodape];
  const m6 = textos.every((v) => v >= 4.5) && k.vazioSlot >= 3 && k.bordaSlot >= 1.3 && (largura >= 768 || d.fonteCampos.every((f) => f === 16));
  anotar('M6 contraste', caso, m6, Object.entries(k).map(([n, v]) => `${n} ${v.toFixed(2)}`).join(' · '));
  anotar('rodapé', caso, d.frase.cabe && d.frase.h <= d.frase.lh + 1, `altura ${d.frase.h}`);
}

// Teclado, foco, tooltip, fluidez e movimento reduzido, uma vez por largura e tema.
async function comportamento(page, caso) {
  // Foco visível em todo controle alcançado pelo Tab.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.focus('body');
  const semAnel = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      const anel = (cs.boxShadow !== 'none' && /\d+px/.test(cs.boxShadow)) || (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0);
      return { id: e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20), anel };
    });
    if (info && !info.anel) semAnel.push(info.id);
  }
  anotar('M6 foco', caso, !semAnel.length, semAnel.join(', ') || '40 tabs com anel');

  // Excluir pelo teclado: foco no Desfazer; Esc devolve ao vizinho (nunca BODY).
  await page.focus('#historyList [data-acao=menu]');
  await page.keyboard.press('Enter');
  await page.focus('#menuLinha [data-acao=excluir]');
  await page.keyboard.press('Enter');
  const noAviso = await page.evaluate(() => document.activeElement.closest('#aviso') !== null);
  await page.keyboard.press('Escape');
  const volta = await page.evaluate(() => document.activeElement.getAttribute('data-acao') || document.activeElement.id || document.activeElement.tagName);
  anotar('M6 excluir', caso, noAviso && volta === 'menu', `aviso ${noAviso} → ${volta}`);

  // Tooltip: mouse no "Mais ações" mostra o texto dentro da tela; Esc fecha.
  const alvo = page.locator('#historyList [data-acao=menu]').first();
  await alvo.hover();
  await page.waitForTimeout(550);
  const dica = await page.evaluate(() => {
    const b = document.querySelector('.dica-flutuante');
    if (!b || b.hidden) return null;
    const r = b.getBoundingClientRect();
    return { texto: b.textContent, dentro: r.left >= 0 && r.right <= innerWidth && r.top >= 0 };
  });
  await page.keyboard.press('Escape');
  const fechou = await page.evaluate(() => document.querySelector('.dica-flutuante').hidden);
  anotar('tooltip', caso, dica?.texto === 'Mais ações' && dica.dentro && fechou, JSON.stringify(dica) + ` fecha ${fechou}`);
  await page.mouse.move(0, 0);

  // Sem salto: cartão principal, faixa do resultado e coluna lateral não mudam entre estados.
  const caixa = () => page.evaluate(() => ['#formConsulta', '#painelResultado', 'section[aria-labelledby=tituloHistorico]'].map((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return [r.top, r.height, r.left, r.width].map((v) => Math.round(v * 10) / 10).join('/');
  }));
  await page.evaluate(() => localStorage.removeItem('2fa_autosave'));
  await page.reload();
  const vazio = await caixa();
  await page.click('#generateButton');
  const erro = await caixa();
  await page.fill('#secretInput', 'MFRGGZDFMZTWQ2LK');
  await page.click('#generateButton');
  await page.waitForFunction(() => !document.getElementById('resultCode').hasAttribute('data-vazio'));
  const gerado = await caixa();
  await page.click('#privacyToggle');
  const privado = await caixa();
  // A coluna lateral cresce em altura com a nova linha do histórico; conta só topo, esquerda e largura dela.
  const chave = (x) => [x[0], x[1], x[2].split('/').filter((_, i) => i !== 1).join('/')].join(' | ');
  const estavel = [erro, gerado, privado].every((x) => chave(x) === chave(vazio));
  anotar('sem salto', caso, estavel, `vazio ${chave(vazio)} · erro ${chave(erro)} · gerado ${chave(gerado)} · privado ${chave(privado)}`);

  // Um marcador só: anel + segundos, no mesmo formato das linhas do histórico; vermelho em <= 5 s.
  const marcador = await page.evaluate(() => {
    const t = document.getElementById('resultTempo');
    const s = parseInt(document.getElementById('timerText').textContent, 10);
    return { s, barra: Boolean(document.getElementById('resultProgresso')), acabando: t.hasAttribute('data-acabando'), offset: parseFloat(t.querySelector('circle:last-child').getAttribute('stroke-dashoffset')) };
  });
  anotar('marcador', caso, !marcador.barra && marcador.s >= 1 && marcador.s <= 30 && marcador.acabando === marcador.s <= 5 && igual(marcador.offset, 30 - marcador.s), JSON.stringify(marcador));

  // Transições curtas (150–200 ms) e nada com movimento reduzido.
  const tempos = await page.evaluate(() => {
    const d = (s) => getComputedStyle(document.querySelector(s)).transitionDuration;
    return { btn: d('#generateButton'), campo: d('#secretInput'), slot: d('.otp-slot') };
  });
  const curtas = Object.values(tempos).every((t) => t.split(',').every((x) => parseFloat(x) >= 0.15 && parseFloat(x) <= 0.2));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduzido = await page.evaluate(() => [
    getComputedStyle(document.getElementById('generateButton')).transitionDuration,
    getComputedStyle(document.getElementById('menuLinha')).animationDuration,
  ]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  anotar('fluidez', caso, curtas && reduzido.every((t) => t.split(',').every((x) => parseFloat(x) <= 0.001)), `${JSON.stringify(tempos)} reduzido ${reduzido}`);
}

const navegador = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const [largura, altura, toque] of LARGURAS) {
  for (const tema of ['light', 'dark']) {
    for (const estado of ESTADOS) {
      const ctx = await navegador.newContext({ viewport: { width: largura, height: altura }, hasTouch: toque, isMobile: false, colorScheme: tema });
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
      const page = await ctx.newPage();
      const caso = `${largura}-${tema}-${estado}`;
      page.on('console', (m) => ['error', 'warning'].includes(m.type()) && erros.push(`${caso} ${m.type()}: ${m.text()}`));
      page.on('pageerror', (e) => erros.push(`${caso} pageerror: ${e.message}`));
      page.on('request', (r) => hosts.add(new URL(r.url()).host));
      await page.goto(URL_BASE);
      await page.evaluate((t) => localStorage.setItem('theme_preference', t), tema);
      await page.reload();
      await preparar(page, estado);
      await page.evaluate(() => document.fonts.ready);
      avaliar(caso, await page.evaluate(medir), largura);
      if (CAPTURAS && FOTOS[caso]) {
        fs.mkdirSync(CAPTURAS, { recursive: true });
        await page.screenshot({ path: path.join(CAPTURAS, `${caso}.png`) });
      }
      if (estado === 'gerado') await comportamento(page, caso);
      await ctx.close();
    }
  }
}
await navegador.close();

const falhas = resultados.filter((r) => !r.ok);
const porMedida = {};
for (const r of resultados) {
  porMedida[r.m] ??= [0, 0];
  porMedida[r.m][r.ok ? 0 : 1]++;
}
for (const [m, [ok, falha]] of Object.entries(porMedida)) console.log(`${m}: ${ok}/${ok + falha}`);
for (const f of process.env.DETALHE ? resultados.filter((r) => r.caso.includes(process.env.DETALHE)) : falhas) console.log(`${f.ok ? 'ok' : 'FALHA'} ${f.m} ${f.caso}: ${f.detalhe}`);
const externos = [...hosts].filter((h) => !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h));
console.log(`M7 hosts: ${[...hosts].join(', ')}${externos.length ? ' · EXTERNOS' : ' (só local)'}`);
console.log(erros.length ? erros.join('\n') : 'M7 console limpo');
process.exitCode = falhas.length || erros.length || externos.length ? 1 : 0;
