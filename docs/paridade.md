# Paridade do 2fa

Escrita em 2026-12-07 com a versão no ar (`https://euoryan.com/2fa/`, igual ao `main` no commit `f6452fe`, salvo os scripts que o Cloudflare injeta) e o código atual (`index.html`, `assets/js/script.js`). Cada linha define entrada, saída esperada e como conferir.

## Vetor de referência RFC 6238 (TOTP / HMAC-SHA1 / 30 s / 6 dígitos)

| Segredo (Base32) | Instante `t` (Unix s) | Janela `floor(t / 30)` | Código esperado | Como conferir |
|---|---|---|---|---|
| `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ` (ASCII `12345678901234567890`) | `59` | `1` | `287082` | chamar `generateTOTP('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1)` (ou mockar `Date.now() = 59000`) |
| `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ` | `1111111109` | `37037036` | `081804` | chamar `generateTOTP('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 37037036)` |

## Funções

| # | Função | Entrada | Saída esperada | Como conferir |
|---|---|---|---|---|
| 1 | Paridade em tempo real | mesmo segredo Base32 válido (ex.: `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ`) aberto na versão antiga e na nova no mesmo bloco de 30 s | mesmo código de 6 dígitos (com zeros à esquerda) nas duas versões | comparar tela antiga e nova na mesma janela de 30 s |
| 2 | Vetor RFC 6238 | segredo `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ`, `t = 59 s` (`timeWindow = 1`) | `287082` | executar função TOTP com janela fixa `1` |
| 3 | Higienização da entrada | colar `gezd gnbv-1890! gy3t qojq` no campo Código Secreto | campo fica `GEZDGNBVGY3TQOJQ` (remove caracteres fora de `A-Z`, `2-7` e espaço; converte para maiúsculas; `maxlength="64"`) | ler `value` do campo após digitar/colar |
| 4 | Segredo vazio ou inválido | gerar com campo vazio ou só espaços | campo recebe estado de erro e foco; nenhum código é gerado nem entra no histórico | clicar em "Gerar Código" com campo vazio |
| 5 | Geração por Enter | pressionar `Enter` com foco no campo Código Secreto | dispara geração igual ao botão "Gerar Código" | digitar segredo válido e apertar `Enter` |
| 6 | Temporizador principal | código gerado | barra de progresso proporcional a `(timeLeft / 30) * 100` e texto `<N>s` (`30 - (now % 30)`); quando `timeLeft === 30`, regenera o código automaticamente | aguardar virada de 30 s e conferir novo código e barra |
| 7 | Copiar código principal | clicar em "Copiar Código" | copia os 6 dígitos reais (mesmo em modo privado) para a área de transferência; botão mostra `Copiado!` por 2 s | colar em outro campo e observar o rótulo |
| 8 | Nome customizado | preencher campo Nome (`maxlength="30"`, ex.: `GitHub`) e gerar | item salvo no histórico com nome `GitHub`; após gerar, campo Nome limpa e placeholder atualiza para `Consulta <n+1>` | ler topo do histórico e placeholder |
| 9 | Nome padrão | gerar com campo Nome em branco | item salvo como `Consulta <n>` onde `n = histórico.length + 1` | ler topo do histórico |
| 10 | Deduplicação e limite do histórico | gerar segredo já existente no histórico; ou gerar 21 segredos distintos | segredo repetido é movido para o topo sem duplicar; histórico mantém no máximo 20 itens (mais recente no topo) | inspecionar lista e `localStorage.getItem('2fa_history')` |
| 11 | Código e timer por item do histórico | página com itens salvos em `2fa_history` | cada item gera código TOTP ao vivo e atualiza sua barra e `<N>s` a cada segundo | aguardar virada de 30 s com 2+ itens no histórico |
| 12 | Opção exibir/ocultar seed no histórico | checkbox "Mostrar código seed no histórico?" (padrão marcado) | marcado grava `showSeed: true` e exibe `Seed: <segredo>` + botão "Copiar"; desmarcado grava `showSeed: false` e exibe `Seed: ***` (compatível também com campo legado `hideSecret === false`) | gerar um item marcado e outro desmarcado e conferir o card |
| 13 | Copiar código e seed do histórico | clicar em "Copiar" do código ou "Copiar" da seed no card do histórico | copia o valor para a área de transferência e muda texto para `Copiado!` por 2 s | colar e verificar texto copiado |
| 14 | Editar nome no histórico | clicar no nome do item ou no botão lápis | abre modal com o nome selecionado; `Enter` ou "Salvar" persiste no `2fa_history`; `Esc`, `×`, "Cancelar" ou clique no fundo fecha sem salvar | editar, recarregar a página e verificar persistência |
| 15 | Excluir item do histórico | clicar no botão lixeira de um item | pede confirmação, remove o item do `2fa_history`, encerra o timer dele e re-renderiza | confirmar exclusão e recarregar |
| 16 | Limpar todo o histórico | clicar em "Limpar Tudo" | pede confirmação, zera `2fa_history`, para todos os timers e mostra "Nenhuma consulta realizada ainda" | confirmar limpeza e verificar `localStorage` |
| 17 | Modo privacidade (olho) | clicar no botão olho da barra superior | oculta código principal, códigos do histórico e todas as seeds exibindo `***`; clicar novamente restaura os códigos reais e seeds permitidas | alternar duas vezes com código gerado e histórico preenchido |
| 18 | Descarregar / Reset | clicar no botão de reset da barra superior | pede confirmação, remove `2fa_history` e `2fa_autosave` (mantém `theme_preference`) e recarrega a página | confirmar e checar `localStorage` |
| 19 | Rascunho automático (`2fa_autosave`) | preencher Nome, Código Secreto e estado do checkbox e recarregar | valores voltam restaurados do `2fa_autosave` | preencher sem gerar e dar F5 |
| 20 | Accordions informativos e de opções | clicar em "Opções", "Instruções" e "O que é 2FA?" | abre/fecha o bloco clicado; entre os informativos, abrir um fecha o outro | clicar em cada cabeçalho |
| 21 | Tema claro, escuro e sistema | selecionar Sistema, Claro ou Escuro | grava `theme_preference` (`system`, `light` ou `dark`) e aplica `data-theme` em `<html>` antes do CSS sem flash | alternar e recarregar em cada modo |
| 22 | Segurança e aviso local (refatoração) | abrir a página e inspecionar headers/meta e tela | nenhum script/CSS de CDN externo; `<meta http-equiv="Content-Security-Policy">` restringindo origem; aviso visível de que o histórico fica apenas no navegador | conferir `performance.getEntriesByType('resource')` e texto na tela |
| 23 | Rodapé | rodapé da página | links para Política de Privacidade, Termos de Uso, Contato em `euoryan.com` e link do repositório | conferir links e destino |

## Dados locais (não pode mudar)

| Chave | Formato |
|---|---|
| `theme_preference` | `system`, `light` ou `dark` |
| `2fa_history` | lista JSON de `{ id, name, fullSecret, showSeed, createdAt (ISO) }`, mais novo primeiro, até 20 itens (ler também legado `hideSecret === false` quando `showSeed` for `undefined`) |
| `2fa_autosave` | `{ name, secret, hideSecret }` (onde `hideSecret` espelha `checked` do checkbox `#hideSecretOption`) |

## Medidas de antes (código atual / site no ar)

- Commit de referência: `f6452fe` (`https://euoryan.com/2fa/`).
- Arquivos locais: `index.html` (15,4 KB), `assets/css/style.css` (30,1 KB), `assets/js/script.js` (26,7 KB) — total ~72,2 KB antes de fontes/CDN.
- Hosts externos pedidos antes: `fonts.googleapis.com`, `fonts.gstatic.com` (Ubuntu), `cdnjs.cloudflare.com` (Font Awesome 6.0.0).
- Bibliotecas JS: nenhuma (usa Web Crypto API nativa `crypto.subtle` com HMAC-SHA1).

## Resultado da versão nova (branch `refazer-tailwind`)

Prévia `python3 -m http.server 3329` na raiz, Chrome headless, `tools/paridade.mjs` (relógio simulado para os vetores e as viradas de janela; a `main` servida em outra porta para os itens 1 e 3).

| # | Resultado | Observação |
|---|---|---|
| 1 | ok | mesmo código que a `main` no mesmo bloco de 30 s |
| 2 | ok | `287082` e `081804` pela função e pela tela, com o relógio em t = 59 s e t = 1111111109 s |
| 3 | ok | campo fica `GEZD GNBV GY3T QOJQ`, igual à `main`: os espaços ficam no campo e saem só ao gerar (grava `GEZDGNBVGY3TQOJQ`). A linha de cima diz o contrário, mas a regex de antes também mantém os espaços. Novo: a dica avisa quando sai algum caractere, e um link `otpauth://` colado vira a chave (e o nome, se vazio) |
| 4 | ok | erro "Informe a chave secreta." abaixo do campo, com foco; antes só borda vermelha |
| 5 | ok | Enter em qualquer campo do formulário gera |
| 6 | ok | `<N>s` e anel proporcional (no lugar da barra); renova na virada da janela |
| 7 | ok | copia os dígitos também no modo privado; "Copiado!" por 2 s |
| 8 | ok | |
| 9 | ok | |
| 10 | ok | repetido sobe e a lista é redesenhada (antes só gravava); a renovação automática não regrava mais o item, então um item excluído não volta sozinho |
| 11 | ok | um relógio só para a página; código e segundos de cada item mudam juntos na virada |
| 12 | ok | seed oculta aparece como `Seed: ••• •••` e o botão de copiar seed fica desativado |
| 13 | ok | o código do item é o próprio botão de copiar; a seed copia por botão com ícone de chave e aviso "Seed copiada." |
| 14 | ok | edição no próprio item (Enter ou sair do campo grava, Esc cancela) em vez de modal, como no qrcode |
| 15 | ok | sem confirmação: some na hora e o aviso oferece Desfazer por 6 s |
| 16 | ok | diálogo do molde; vazio (Empty): "Nada salvo ainda" + "Ao gerar, a consulta fica aqui com o código sempre atualizado." |
| 17 | ok | códigos e seeds viram `••• •••`; botão com `aria-pressed` no cabeçalho do cartão |
| 18 | ok | "Apagar dados salvos" no rodapé, com diálogo; `theme_preference` fica |
| 19 | ok | mesmo formato `{ name, secret, hideSecret }`; o nome limpo após gerar também é gravado |
| 20 | ok | Ajuda com `details name="ajuda"` (abrir um fecha o outro); a opção da seed fica visível no cartão, sem acordeão |
| 21 | ok | menu Sistema, Claro e Escuro do molde |
| 22 | ok | CSP por `<meta>` (`default-src 'none'`, hash dos dois scripts inline, gerado por `tools/csp.mjs`); script e imagem externos injetados de teste são bloqueados; nenhum recurso externo; rodapé diz "Dados salvos só no navegador" |
| 23 | ok | Privacidade, Termos, Contato, código no GitHub e ano, na grade do rodapé do molde |

- Dados locais: histórico no formato da `main` (inclusive o legado `hideSecret`) aparece igual; nomes com `"` ou `<` são escapados também nos atributos.
- Layout medido por `tools/medir-layout.mjs` (M1 a M8 em uma coluna): 1280, 768 e 390 px, claro e escuro, vazio, gerado, erro e privado, sem rolagem horizontal.
- Hosts pedidos: só o da própria página (Geist e Geist Mono em `assets/fonts`). Console sem erro nem aviso.
- Conferência repetida em 2026-12-08, depois da crítica impeccable: `PLAYWRIGHT=<playwright-core/index.mjs> node tools/paridade.mjs http://127.0.0.1:3329/ http://127.0.0.1:3339/` deu 23/23 (a `main` servida por `git archive main` na 3339) e `tools/medir-layout.mjs` deu 24/24 (M8 8/8), console limpo.
- v2 (ESPEC-ferramentas-v2, 2026-12-08): duas colunas (`28rem` Nova consulta | Histórico em rolagem + Ajuda) na casca de 1152 px; código em InputOTP de 6 slots (208 px) com barra de 30 s da mesma largura, vermelha em 5 s ou menos; histórico vazio no Empty; tooltips do molde no lugar de `title`. Paridade 23/23 contra a `main` e `tools/medir-layout.mjs` reescrito para M1–M7 da ESPEC + foco, tooltip, sem salto, barra e fluidez (todos ok), console limpo, só host local.
