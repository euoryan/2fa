// Confere os 23 itens de docs/paridade.md na versão nova e imprime um resultado por linha.
// Uso: PLAYWRIGHT=<caminho do playwright-core/index.mjs> node tools/paridade.mjs [url-nova] [url-antiga]
// A url antiga (opcional) é a main servida em outra porta; sem ela, os itens 1 e 3 só comparam com o esperado.
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const NOVA = process.argv[2] ?? 'http://127.0.0.1:3329/';
const ANTIGA = process.argv[3];
const RFC = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const resultados = [];
const erros = [];
const hosts = new Set();
const anotar = (n, ok, detalhe) => resultados.push({ n, ok, detalhe });
const digitos = (t) => t.replace(/\D/g, '');

const navegador = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

async function abrir({ tempo, url = NOVA, historico, rascunho } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
  const page = await ctx.newPage();
  if (url === NOVA) {
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && erros.push(`${m.type()}: ${m.text()}`));
    page.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));
    page.on('request', (r) => hosts.add(new URL(r.url()).host));
  } else {
    await page.route((u) => !u.href.startsWith(url), (r) => r.abort());
  }
  if (tempo !== undefined) await page.clock.install({ time: tempo });
  await page.goto(url);
  if (historico || rascunho) {
    await page.evaluate(([h, r]) => {
      if (h) localStorage.setItem('2fa_history', JSON.stringify(h));
      if (r) localStorage.setItem('2fa_autosave', JSON.stringify(r));
    }, [historico, rascunho]);
    await page.reload();
  }
  return { ctx, page };
}

const totp = (page, segredo, janela) => page.evaluate(async ([s, j]) => (await import('./assets/js/totp.js?v=1')).gerarTOTP(s, j), [segredo, janela]);
const historico = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('2fa_history') || '[]'));
const codigo = (page) => page.textContent('#resultCode');
const area = (page) => page.evaluate(() => navigator.clipboard.readText());

async function gerar(page, segredo, nome) {
  if (nome !== undefined) await page.fill('#nameInputField', nome);
  await page.fill('#secretInput', segredo);
  await page.click('#generateButton');
  await page.waitForFunction(() => !document.getElementById('resultCode').hasAttribute('data-vazio'));
}

// 1. Mesmo código que a versão antiga no mesmo bloco de 30 s.
{
  const { ctx, page } = await abrir();
  await gerar(page, RFC);
  const novo = digitos(await codigo(page));
  let antigo = await totp(page, RFC);
  if (ANTIGA) {
    const velho = await abrir({ url: ANTIGA });
    await velho.page.fill('#secretInput', RFC);
    await velho.page.click('#generateButton');
    await velho.page.waitForFunction(() => /^\d{6}$/.test(document.getElementById('resultCode').textContent));
    antigo = await velho.page.textContent('#resultCode');
    await velho.ctx.close();
  }
  anotar(1, novo === antigo, `nova ${novo}, ${ANTIGA ? 'antiga' : 'esperado'} ${antigo}`);
  await ctx.close();
}

// 2. Vetores da RFC 6238 pela função e pela tela, com o relógio parado em t = 59 s e t = 1111111109 s.
{
  const resumo = [];
  let ok = true;
  for (const [t, esperado] of [[59, '287082'], [1111111109, '081804']]) {
    const { ctx, page } = await abrir({ tempo: t * 1000 - 500 });
    const funcao = await totp(page, RFC, Math.floor(t / 30));
    await page.clock.pauseAt(t * 1000);
    await gerar(page, RFC);
    const tela = digitos(await codigo(page));
    ok &&= funcao === esperado && tela === esperado;
    resumo.push(`t=${t}: função ${funcao}, tela ${tela}`);
    await ctx.close();
  }
  anotar(2, ok, resumo.join('; '));
}

// 3. Higienização ao digitar, comparada com a versão antiga.
{
  const entrada = 'gezd gnbv-1890! gy3t qojq';
  const { ctx, page } = await abrir();
  await page.click('#secretInput');
  await page.keyboard.type(entrada);
  const novo = await page.inputValue('#secretInput');
  const max = await page.getAttribute('#secretInput', 'maxlength');
  let antigo = 'GEZD GNBV GY3T QOJQ';
  if (ANTIGA) {
    const velho = await abrir({ url: ANTIGA });
    await velho.page.click('#secretInput');
    await velho.page.keyboard.type(entrada);
    antigo = await velho.page.inputValue('#secretInput');
    await velho.ctx.close();
  }
  await page.click('#generateButton');
  const gravado = (await historico(page))[0]?.fullSecret;
  anotar(3, novo === antigo && max === '64' && gravado === 'GEZDGNBVGY3TQOJQ', `campo "${novo}" (antiga "${antigo}"), maxlength ${max}, gravado ${gravado}`);
  await ctx.close();
}

// 4. Vazio ou só espaços: erro e foco no campo, sem código e sem histórico.
{
  const { ctx, page } = await abrir();
  const estados = [];
  for (const valor of ['', '    ']) {
    await page.fill('#secretInput', valor);
    await page.click('#generateButton');
    estados.push(await page.evaluate(() => ({
      invalido: document.getElementById('secretInput').getAttribute('aria-invalid'),
      foco: document.activeElement.id,
      erro: document.getElementById('secretInputErro').textContent,
      vazio: document.getElementById('resultCode').hasAttribute('data-vazio'),
    })));
  }
  const total = (await historico(page)).length;
  anotar(4, estados.every((e) => e.invalido === 'true' && e.foco === 'secretInput' && e.vazio) && total === 0, `${estados[0].erro} foco ${estados.map((e) => e.foco)} histórico ${total}`);
  await ctx.close();
}

// 5. Enter no campo da chave gera.
{
  const { ctx, page } = await abrir();
  await page.fill('#secretInput', RFC);
  await page.press('#secretInput', 'Enter');
  await page.waitForFunction(() => !document.getElementById('resultCode').hasAttribute('data-vazio'));
  anotar(5, digitos(await codigo(page)) === (await totp(page, RFC)) && (await historico(page)).length === 1, `código ${await codigo(page)}`);
  await ctx.close();
}

// 6. Temporizador: segundos e anel proporcionais; na virada da janela o código se renova sozinho.
{
  const inicio = 30 * 1000 * 1000 + 4 * 1000;
  const { ctx, page } = await abrir({ tempo: inicio });
  await gerar(page, RFC);
  const ler = () => page.evaluate(() => ({
    texto: document.getElementById('timerText').textContent,
    anel: document.querySelector('#resultTempo circle:last-child').getAttribute('stroke-dashoffset'),
    codigo: document.getElementById('resultCode').textContent.replace(/\D/g, ''),
  }));
  const antes = await ler();
  await page.clock.runFor(27000);
  const depois = await ler();
  const esperado = await totp(page, RFC, 1001);
  anotar(6, antes.texto === '26s' && antes.anel === '4' && depois.codigo === esperado && depois.codigo !== antes.codigo && depois.texto === '29s', `antes ${antes.texto} anel ${antes.anel} ${antes.codigo}; depois ${depois.texto} ${depois.codigo} (esperado ${esperado})`);
  await ctx.close();
}

// 7. Copiar código principal: copia os 6 dígitos, também no modo privado, e mostra "Copiado!" por 2 s.
{
  const { ctx, page } = await abrir({ tempo: 58500 });
  await page.clock.pauseAt(59000);
  await gerar(page, RFC);
  await page.click('#privacyToggle');
  await page.click('#copyButton');
  const copiado = await area(page);
  const rotulo = await page.textContent('#copyText');
  await page.clock.runFor(2100);
  const volta = await page.textContent('#copyText');
  anotar(7, copiado === '287082' && rotulo === 'Copiado!' && volta === 'Copiar código', `área ${copiado}, rótulo ${rotulo} → ${volta}`);
  await ctx.close();
}

// 8 e 9. Nome escolhido e nome padrão; o campo limpa e a sugestão avança.
{
  const { ctx, page } = await abrir();
  await gerar(page, RFC, 'GitHub');
  const h1 = await historico(page);
  const campo = await page.inputValue('#nameInputField');
  const sugestao = await page.getAttribute('#nameInputField', 'placeholder');
  anotar(8, h1[0].name === 'GitHub' && campo === '' && sugestao === 'Ex.: GitHub', `topo ${h1[0].name}, campo "${campo}", sugestão ${sugestao}`);
  await gerar(page, 'JBSWY3DPEHPK3PXP', '');
  const h2 = await historico(page);
  anotar(9, h2[0].name === 'Consulta 2', `topo ${h2[0].name}`);
  await ctx.close();
}

// 10. Repetido sobe sem duplicar; limite de 20.
{
  const { ctx, page } = await abrir();
  await gerar(page, RFC, 'Primeiro');
  await gerar(page, 'JBSWY3DPEHPK3PXP');
  await gerar(page, RFC);
  const h = await historico(page);
  const topoTela = await page.textContent('#historyList li [data-acao=renomear]');
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  for (let i = 0; i < 21; i++) await gerar(page, `MFRGGZDF${alfabeto[i]}${alfabeto[i + 1]}AAAAAA`);
  const cheio = await historico(page);
  const linhas = await page.locator('#historyList li[data-history-id]').count();
  anotar(10, h.length === 2 && h[0].name === 'Primeiro' && topoTela === 'Primeiro' && cheio.length === 20 && linhas === 20, `após repetir: ${h.length} itens, topo ${h[0].name} (tela ${topoTela}); após 21 novos: ${cheio.length} gravados, ${linhas} na tela`);
  await ctx.close();
}

const DOIS = [
  { id: 'x1', name: 'Mostra', fullSecret: RFC, showSeed: true, createdAt: '2026-12-07T10:00:00.000Z' },
  { id: 'x2', name: 'Esconde', fullSecret: 'JBSWY3DPEHPK3PXP', showSeed: false, createdAt: '2026-12-07T09:00:00.000Z' },
  { id: 'x3', name: 'Legado', fullSecret: 'KRSXG5CTMVRXEZLU', hideSecret: false, createdAt: '2026-12-07T08:00:00.000Z' },
];
const linhaDe = (page, id) => page.locator(`#historyList li[data-history-id="${id}"]`);
// Ações de linha ficam no menu "Mais ações": abre o menu da linha e devolve o item pedido.
const itemMenu = async (page, id, acao) => {
  await linhaDe(page, id).locator('[data-acao=menu]').click();
  return page.locator(`#menuLinha [data-acao=${acao}]`);
};

// 11. Código e tempo de cada item ao vivo, renovados na virada.
{
  const inicio = 30 * 1000 * 2000 + 10 * 1000;
  const { ctx, page } = await abrir({ tempo: inicio, historico: DOIS });
  await page.clock.runFor(1000);
  const ler = () => page.evaluate(() => [...document.querySelectorAll('#historyList li')].map((li) => ({
    codigo: li.querySelector('[data-codigo]').textContent.replace(/\D/g, ''),
    tempo: li.querySelector('[data-segundos]').textContent,
  })));
  const antes = await ler();
  await page.clock.runFor(20000);
  const depois = await ler();
  const esperados = [];
  for (const item of DOIS) esperados.push([await totp(page, item.fullSecret, 2000), await totp(page, item.fullSecret, 2001)]);
  const ok = antes.every((l, i) => l.codigo === esperados[i][0] && l.tempo === '19s') && depois.every((l, i) => l.codigo === esperados[i][1] && l.tempo === '29s');
  anotar(11, ok, `antes ${antes.map((l) => `${l.codigo}/${l.tempo}`).join(' ')}; depois ${depois.map((l) => `${l.codigo}/${l.tempo}`).join(' ')}`);
  await ctx.close();
}

// 12. Chave visível ou oculta conforme a opção; legado hideSecret === false mostra.
{
  const { ctx, page } = await abrir({ historico: DOIS });
  const seeds = await page.$$eval('#historyList [data-seed]', (els) => els.map((e) => e.textContent));
  const botoes = [];
  for (const id of ['x1', 'x2', 'x3']) {
    botoes.push(await (await itemMenu(page, id, 'chave')).isDisabled());
    await page.keyboard.press('Escape');
  }
  await page.uncheck('#hideSecretOption');
  await gerar(page, 'MFRGGZDFMZTWQ2LK');
  const desmarcado = (await historico(page))[0].showSeed;
  await page.check('#hideSecretOption');
  await gerar(page, 'MFRGGZDFMZTWQ2LL');
  const marcado = (await historico(page))[0].showSeed;
  const ok = seeds[0] === RFC && seeds[1] === '••• •••' && seeds[2] === 'KRSXG5CTMVRXEZLU' && botoes.join() === 'false,true,false' && desmarcado === false && marcado === true;
  anotar(12, ok, `${seeds.join(' | ')}; copiar chave desativado ${botoes}; gravado ${desmarcado}/${marcado}`);
  await ctx.close();
}

// 13. Copiar código e chave de um item.
{
  const { ctx, page } = await abrir({ historico: DOIS });
  await page.waitForFunction(() => /\d/.test(document.querySelector('#historyList [data-codigo]').textContent));
  await linhaDe(page, 'x1').locator('[data-acao=copiar]').click();
  const cod = await area(page);
  const rotulo = await linhaDe(page, 'x1').locator('[data-codigo]').textContent();
  await (await itemMenu(page, 'x1', 'chave')).click();
  const seed = await area(page);
  const aviso = await page.textContent('#aviso');
  anotar(13, cod === (await totp(page, RFC)) && rotulo === 'Copiado!' && seed === RFC && aviso === 'Chave copiada', `código ${cod} (${rotulo}), chave ${seed} (${aviso})`);
  await ctx.close();
}

// 14. Editar nome no próprio item: Enter grava, Esc cancela; persiste ao recarregar.
{
  const { ctx, page } = await abrir({ historico: DOIS });
  await linhaDe(page, 'x1').locator('[data-acao=renomear]').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Banco');
  await page.keyboard.press('Enter');
  await (await itemMenu(page, 'x2', 'editar')).click();
  await page.keyboard.type('Nada');
  await page.keyboard.press('Escape');
  await page.reload();
  const nomes = (await historico(page)).map((h) => h.name);
  anotar(14, nomes[0] === 'Banco' && nomes[1] === 'Esconde', `após recarregar: ${nomes.join(', ')}`);
  await ctx.close();
}

// 15. Excluir item: some na hora e o aviso oferece Desfazer.
{
  const { ctx, page } = await abrir({ historico: DOIS });
  await (await itemMenu(page, 'x2', 'excluir')).click();
  const depois = (await historico(page)).map((h) => h.id);
  const aviso = await page.textContent('#aviso');
  await page.click('#aviso button');
  const desfeito = (await historico(page)).map((h) => h.id);
  await (await itemMenu(page, 'x2', 'excluir')).click();
  await page.reload();
  const final = (await historico(page)).map((h) => h.id);
  anotar(15, depois.join() === 'x1,x3' && desfeito.join() === 'x1,x2,x3' && final.join() === 'x1,x3', `excluído ${depois}; "${aviso}"; desfeito ${desfeito}; após recarregar ${final}`);
  await ctx.close();
}

// 16. Limpar tudo: confirmação, lista vazia.
{
  const { ctx, page } = await abrir({ historico: DOIS });
  await page.click('#clearButton');
  const titulo = await page.textContent('#confirmarTitulo');
  await page.click('#dialogoConfirmar button[value=cancelar]');
  const mantido = (await historico(page)).length;
  await page.click('#clearButton');
  await page.click('#confirmarAcao');
  await page.waitForFunction(() => localStorage.getItem('2fa_history') === '[]');
  const vazio = await page.textContent('#historyList');
  const salvo = await page.evaluate(() => localStorage.getItem('2fa_history'));
  anotar(16, mantido === 3 && salvo === '[]' && /Nada salvo ainda/.test(vazio), `"${titulo}", cancelar mantém ${mantido}; ok grava ${salvo}; "${vazio.trim()}"`);
  await ctx.close();
}

// 17. Modo privado oculta códigos e chaves e volta ao normal.
{
  const { ctx, page } = await abrir({ historico: DOIS });
  await gerar(page, 'MFRGGZDFMZTWQ2LK');
  await page.click('#privacyToggle');
  const oculto = await page.evaluate(() => ({
    principal: document.getElementById('resultCode').textContent,
    codigos: [...document.querySelectorAll('#historyList [data-codigo]')].map((e) => e.textContent),
    seeds: [...document.querySelectorAll('#historyList [data-seed]')].map((e) => e.textContent),
    pressionado: document.getElementById('privacyToggle').getAttribute('aria-pressed'),
  }));
  await page.click('#privacyToggle');
  await page.waitForFunction(() => /\d/.test(document.querySelector('#historyList [data-codigo]').textContent));
  const visivel = await page.evaluate(() => ({
    principal: document.getElementById('resultCode').textContent,
    seeds: [...document.querySelectorAll('#historyList [data-seed]')].map((e) => e.textContent),
  }));
  const ok = !/\d/.test(oculto.principal) && oculto.codigos.every((c) => !/\d/.test(c)) && oculto.seeds.every((s) => s === '••• •••') && oculto.pressionado === 'true'
    && /\d{3} \d{3}/.test(visivel.principal) && visivel.seeds[0] === 'MFRGGZDFMZTWQ2LK';
  anotar(17, ok, `oculto ${oculto.principal} / ${oculto.codigos[0]} / ${oculto.seeds[0]}; volta ${visivel.principal} / ${visivel.seeds[0]}`);
  await ctx.close();
}

// 18. Apagar dados salvos: confirmação, apaga histórico e rascunho, mantém o tema e recarrega.
{
  const { ctx, page } = await abrir({ historico: DOIS, rascunho: { name: 'a', secret: 'B', hideSecret: true } });
  await page.evaluate(() => localStorage.setItem('theme_preference', 'dark'));
  await page.click('#resetButton');
  await Promise.all([page.waitForEvent('load'), page.click('#confirmarAcao')]);
  const chaves = await page.evaluate(() => ({ h: localStorage.getItem('2fa_history'), r: localStorage.getItem('2fa_autosave'), t: localStorage.getItem('theme_preference') }));
  anotar(18, chaves.h === null && chaves.r === null && chaves.t === 'dark', JSON.stringify(chaves));
  await ctx.close();
}

// 19. Rascunho volta ao recarregar, no formato { name, secret, hideSecret }.
{
  const { ctx, page } = await abrir();
  await page.fill('#nameInputField', 'Banco');
  await page.fill('#secretInput', 'abcd efgh');
  await page.uncheck('#hideSecretOption');
  const salvo = await page.evaluate(() => localStorage.getItem('2fa_autosave'));
  await page.reload();
  const volta = { name: await page.inputValue('#nameInputField'), secret: await page.inputValue('#secretInput'), marcado: await page.isChecked('#hideSecretOption') };
  anotar(19, salvo === '{"name":"Banco","secret":"ABCD EFGH","hideSecret":false}' && volta.name === 'Banco' && volta.secret === 'ABCD EFGH' && volta.marcado === false, `${salvo} → ${JSON.stringify(volta)}`);
  await ctx.close();
}

// 20. Sem cartão Ajuda (o texto está nos Docs); a opção da chave fica visível; o menu do logo leva aos Docs;
//     o menu "Mais ações" abre com o foco no primeiro item, anda pelas setas e Esc devolve o foco ao botão.
{
  const { ctx, page } = await abrir({ historico: DOIS });
  const semAjuda = await page.evaluate(() => !document.querySelector('#tituloAjuda, details[name=ajuda]'));
  const opcao = await page.isVisible('#hideSecretOption');
  const docs = await page.$eval('#logoMenu a[href="./docs/"]', (a) => a.textContent.trim());
  const botao = linhaDe(page, 'x1').locator('[data-acao=menu]');
  await botao.focus();
  await page.keyboard.press('Enter');
  const primeiro = await page.evaluate(() => document.activeElement.getAttribute('data-acao'));
  await page.keyboard.press('ArrowDown');
  const segundo = await page.evaluate(() => document.activeElement.getAttribute('data-acao'));
  await page.keyboard.press('Escape');
  const volta = await page.evaluate(() => [document.activeElement.getAttribute('data-acao'), document.getElementById('menuLinha').hidden]);
  anotar(20, semAjuda && opcao && docs === 'Docs' && primeiro === 'editar' && segundo === 'chave' && volta.join() === 'menu,true', `sem Ajuda ${semAjuda}; opção ${opcao}; ${docs}; menu ${primeiro} → ${segundo} → Esc ${volta}`);
  await ctx.close();
}

// 21. Tema Sistema, Claro e Escuro gravados e aplicados antes do CSS ao recarregar.
{
  const { ctx, page } = await abrir();
  const resumo = [];
  let ok = true;
  for (const [tema, esperado] of [['dark', 'dark'], ['light', 'light'], ['system', 'light']]) {
    await page.click('#temaBotao');
    await page.click(`#temaMenu [data-tema=${tema}]`);
    await page.reload();
    const lido = await page.evaluate(() => [localStorage.getItem('theme_preference'), document.documentElement.getAttribute('data-theme')]);
    ok &&= lido[0] === tema && lido[1] === esperado;
    resumo.push(lido.join('/'));
  }
  anotar(21, ok, resumo.join(', '));
  await ctx.close();
}

// 22. Só o próprio host, CSP por meta em vigor e aviso de que os dados ficam no navegador.
{
  const { ctx, page } = await abrir();
  const info = await page.evaluate(async () => {
    const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content ?? '';
    const externos = performance.getEntriesByType('resource').filter((r) => new URL(r.name).host !== location.host).map((r) => r.name);
    const bloqueios = [];
    document.addEventListener('securitypolicyviolation', (e) => bloqueios.push(e.violatedDirective));
    const s = document.createElement('script');
    s.textContent = 'window.__injetado = 1';
    document.head.append(s);
    const img = new Image();
    img.src = 'https://exemplo.invalid/x.png';
    await new Promise((r) => setTimeout(r, 300));
    return { meta, bloqueios, injetado: window.__injetado === 1, externos, aviso: document.querySelector('footer').textContent.includes('Dados salvos só no navegador') };
  });
  const ok = info.meta.includes("default-src 'none'") && !info.injetado && info.bloqueios.includes('script-src-elem') && info.bloqueios.includes('img-src') && !info.externos.length && info.aviso;
  anotar(22, ok, `bloqueados ${info.bloqueios.join(', ')}; recursos externos ${info.externos.length}; aviso ${info.aviso}`);
  await ctx.close();
}

// 23. Rodapé: Privacidade, Termos, Contato, código no GitHub e ano.
{
  const { ctx, page } = await abrir();
  const links = await page.$$eval('footer a', (els) => els.map((a) => a.href));
  const ano = await page.textContent('#anoAtual');
  const esperados = ['https://euoryan.com/politica/', 'https://euoryan.com/termos/', 'https://euoryan.com/contato/', 'https://github.com/euoryan/2fa'];
  anotar(23, esperados.every((l) => links.includes(l)) && ano === String(new Date().getFullYear()), `${links.join(' ')} · ano ${ano}`);
  await ctx.close();
}

await navegador.close();
resultados.sort((a, b) => a.n - b.n);
for (const r of resultados) console.log(`${r.ok ? 'ok   ' : 'FALHA'} ${r.n}: ${r.detalhe}`);
console.log(`paridade ${resultados.filter((r) => r.ok).length}/${resultados.length}`);
console.log(`hosts: ${[...hosts].filter((h) => h !== 'exemplo.invalid').join(', ')}`);
const reais = erros.filter((e) => !/Content Security Policy|exemplo\.invalid/.test(e));
console.log(reais.length ? reais.join('\n') : 'console limpo (fora as violações provocadas no item 22)');
process.exitCode = resultados.every((r) => r.ok) && !reais.length ? 0 : 1;
