# Estrutura do projeto e decisões

Este documento explica **por que** o repositório é assim, para facilitar
mudanças futuras. Para o "como usar", veja o [README](../README.md).

## Como os arquivos "conversam"

Páginas HTML não se chamam diretamente. Elas se ligam de duas formas:

1. **Links** (`<a href="/games/flag/">`) levam de uma página a outra.
2. **Arquivos compartilhados**: cada página importa os mesmos CSS e JS, e é
   assim que todas ficam com a mesma cara e o mesmo tema.

**Nas páginas HTML** (templates e gerados), todos os caminhos começam em `/`:
arquivos (`/css/main.css`, `/js/lang.js`, `/games/flag/game.js`) e links entre
páginas (`/`, `/games/flag/`, nunca `index.html`). A mesma página existe em
`/games/flag/` e em `/pt/games/flag/`, então um caminho relativo (`../../css/…`)
apontaria para lugares diferentes em cada uma. Links entre páginas assim também evitam
um redirecionamento a cada clique e coincidem com o que o Google deve indexar.
Consequência: o site precisa ficar na **raiz** de um domínio (como em ggeo.io); numa
subpasta (GitHub Pages de projeto) esses caminhos quebrariam.

**Dentro de CSS e JavaScript** nada muda: `url(...)` no CSS e `new URL('...', import.meta.url)`
no JS são resolvidos a partir do próprio arquivo, e funcionam em qualquer URL de página.

### URLs canônicas

- Forma única: `https://ggeo.io/...`, com HTTPS, **sem `www`** e **sem
  `index.html`**; páginas de jogo terminam em `/` (`https://ggeo.io/games/flag/`).
- Cada página (em cada idioma) declara `<link rel="canonical">` apontando para si
  mesma, e `og:url` e `sitemap.xml` repetem exatamente o mesmo endereço.
- URLs por idioma: `/`, `/games/flag/`, `/games/rotas/` (inglês, padrão do site) e
  as mesmas com o prefixo `/pt/`, `/es/` ou `/zh/`. Cada página lista todas as
  versões em `<link rel="alternate" hreflang>` (`pt`, `en`, `es`, `zh-Hans` e
  `x-default` = inglês) e o `sitemap.xml` repete as alternativas.
- `js/games.js` guarda o caminho de cada jogo já na forma canônica.
- Links de desafio e o endereço do site no texto compartilhado passam por
  `toCanonical()` (`js/share.js`): mesmo que a pessoa abra o jogo por `www` ou
  `index.html`, o link gerado sai canônico. Em `localhost` nada muda.
- Os redirecionamentos (`/index.html` → `/`, `/games/flag/index.html` →
  `/games/flag/`) são feitos pela própria Cloudflare Pages, com status 308. O
  redirecionamento de `www` e de HTTP para HTTPS fica na configuração da
  Cloudflare, fora do repositório.
- `node tools/check-urls.js` confere tudo isso (veja README, seção Testes).

## Pastas

| Pasta | Conteúdo | Quem usa |
|-------|----------|----------|
| `css/` | paleta, componentes da plataforma e `game-shell.css` (esqueleto comum dos jogos) | todas as páginas / jogos |
| `js/` | tema, idioma, fonte, catálogo, ponto de entrada da home e o globo 3D do Hero (`globe.js`, dados gerados em `globe-data.js` por `tools/make-globe-data.js`) | home (`theme.js`, `lang.js`, `font.js` e `i18n.js` também nos jogos) |
| `i18n/` | textos de cada idioma (`pt.json`, `en.json`, `es.json`, `zh.json`) | todas as páginas |
| `data/` | dados compartilhados entre jogos | jogos |
| `games/<id>/` | um jogo completo e independente | só o próprio jogo |
| `docs/` | documentação | pessoas |

Cada jogo traz o próprio `style.css` e `game.js`. Um jogo não importa código de
outro: se dois jogos precisam da mesma coisa, ela sobe para `css/`, `js/` ou
`data/`.

## Decisões

### Tema claro/escuro

- As cores da marca são variáveis `--ggeo-*` em `css/main.css`. O resto da
  interface usa **papéis** (`--bg`, `--fg`, `--accent`, `--surface`...) que
  apontam para elas. Trocar uma cor da marca troca tudo de uma vez.
- Superfície, borda e texto secundário são **calculados** com `color-mix()` a
  partir de fundo e texto, então funcionam nos dois temas sem valores à mão.
- O laranja é a cor de ação (botão principal e destaques). Texto sobre o laranja
  é preto. O verde aparece só em detalhes pequenos (como o ponto de
  "Disponível"), nunca como fundo de texto.
- No tema claro, o laranja `#C4761D` sobre o bege tem contraste baixo (≈2,4:1).
  Por isso o laranja é usado como fundo de botão com texto preto (≈6:1) e não
  como cor de texto, e a barra do cronômetro e o anel de foco do teclado usam a
  cor do texto nesse tema. No escuro, o laranja `#FF7700` sobre preto tem ≈7,9:1.
- `js/theme.js` é um script **comum** (não módulo) e fica na `<head>`, para o
  tema ser aplicado antes da página aparecer e não "piscar". A escolha fica em
  `localStorage` (`ggeo_theme`).

### Idiomas (i18n)

- Dicionários simples em `i18n/<codigo>.json` (chave → texto, com `{parametros}`).
  Sem biblioteca: são ~70 textos, e assim dá para entender e editar tudo.
- **O idioma é da URL, e o HTML já chega traduzido.** `templates/*.html` guardam o
  texto em português; `tools/build.mjs` gera uma página por idioma, trocando o
  conteúdo dos elementos `data-i18n` (e dos atributos de `data-i18n-attr`) pelos
  textos de `i18n/<idioma>.json`. Por isso quem está sem JavaScript, e o Google,
  recebem o conteúdo pronto. Antes, o HTML era sempre em português e o JavaScript
  trocava os textos; um rastreador que não completasse isso via chaves como
  `games.flag.name`.
- Se `i18n/<idioma>.json` não carregar no navegador, o HTML já traduzido fica como
  está: `i18n.js` nunca escreve uma chave sem texto na página e o JS tenta de novo
  uma vez. A página não fica mais escondida esperando os textos (a regra
  `i18n-loading` foi removida).
- Sem redirecionamento automático por idioma (o Google desaconselha, e quem abre um
  link receberia outra página). Em vez disso, `js/lang-hint.js` sugere o idioma
  salvo (`ggeo_lang`) ou, sem isso, o do navegador, com uma faixa fixa no canto e só
  depois de uma interação (assim não entra no HTML que o Google desenha nem muda o
  layout). Trocar no seletor é feito no lugar (o jogo continua) e atualiza o
  endereço com `history.replaceState`.
- `DEFAULT_LANG` (`pt`) continua sendo o idioma de REFERÊNCIA dos textos e dos
  dados (`country-names.js` usa os nomes de `countries.json`, em português); o idioma
  PADRÃO do site é outro conceito (`SITE_DEFAULT`, `en`: raiz e `x-default`).
- O que o JS monta (cartões, mensagens do jogo, dica) é guardado como **dados**
  e redesenhado ao trocar o idioma, até no meio de uma rodada.
- Nomes de países usam `Intl.DisplayNames` do navegador (cobre pt, en, es e zh
  sem tradução manual). Capitais usam `capitals` no `countries.json`.
- A resposta vale **só no idioma em que se joga** (nome do país nesse idioma +
  apelidos em `aliases`/`aliasesByLang`), ignorando acentos e maiúsculas. Em
  inglês, "Suíça" está errado. Para todos os 128 países e 4 idiomas, o nome
  exibido é aceito, nomes de outros idiomas são rejeitados e nenhuma resposta
  aponta para dois países.
- Mandarim: só escrita simplificada; pinyin e caracteres tradicionais não são aceitos.
- O nome "Flag" e o slogan "Play the World" não são traduzidos de propósito.
- O aviso para quem está sem JavaScript nas páginas de jogo (`noscript.game`) é traduzido; a home e o catálogo não precisam dele (são HTML completo).

### Janela "Como jogar" e topo dos jogos (Etapa 2 de SEO)

- Cada jogo tem, abaixo do título, uma frase curta e visível (`<jogo>.lede`) e um botão
  **Como jogar** que abre uma janela (`<dialog id="help-dialog">`) com o texto completo:
  como jogar, modos, dica/regras e perguntas frequentes, mais um link para o outro
  jogo e para a home. O texto está **no HTML gerado** (chaves `<jogo>.help.*` e
  `help.*` em `i18n/*.json`), então o Google e quem está sem JavaScript recebem o
  conteúdo; sem JavaScript o botão some e a janela aparece aberta no fim da página.
- `js/help.js` só abre (`showModal`) e fecha (botão ×, clique no fundo, Esc) e avisa o
  jogo com os eventos `ggeo:help-open` / `ggeo:help-close`. O `<dialog>` nativo já
  prende o foco, bloqueia o fundo e devolve o foco ao botão. A janela **nunca abre
  sozinha**.
- **Rush:** o relógio fica parado enquanto a janela está aberta (`pauseRush` /
  `resumeRush` em `games/flag/game.js`; guarda o tempo restante e recalcula o fim ao
  fechar; vale também se a janela abrir enquanto a primeira bandeira carrega).
- Topo (`.topbar-wrap` > `.topbar`): com o topo largo, linha 1 = `← GGEO` à esquerda e
  botões à direita (Como jogar, idioma, tema, configurações), linha 2 = nome do jogo e
  descrição (na mesma linha se couber); no celular, 3 linhas. O layout responde à
  largura do **topo** (container query em `.topbar-wrap`). Não coloque `container-type`
  em `.container`: isso quebraria a pesquisa flutuante (`position: fixed`).
- Seletor de idioma compacto: globo + sigla (`LANGUAGES[].short`, atualizada por
  `i18n.js` e preenchida pelo build); o `<select>` fica por cima, invisível, e a lista
  nativa continua com os nomes por extenso.
- Para mudar o texto: edite `i18n/*.json` (as quatro línguas), rode
  `node tools/build.mjs` e `node tools/check-urls.js` (que confere título, sigla, botão,
  links e idioma da janela de cada jogo).

### Estrutura e fonte compartilhadas pelos jogos

- `css/game-shell.css` guarda o que todo jogo tem igual: cartão central, botões
  do topo, janela de configurações, campos e botão principal. Cada jogo só
  escreve no `style.css` o que é dele.
- `js/font.js` (script comum na `<head>`) aplica o tamanho da fonte
  (`<html data-font>`) antes de a página aparecer e liga qualquer
  `<select data-font-select>`. A preferência vale para todos os jogos
  (`ggeo_font`); a antiga do Flag (`ggeo_flag_font`) é copiada uma vez.

### Flag: modos de jogo

- **Diário (é a página de entrada do Flag; o menu Treino/Rush só aparece depois dele):** uma bandeira escondida por dia, igual
  para todos, 7 palpites, dica opcional (💡 no compartilhamento). Cada palpite
  revela os pedaços da bandeira do dia onde a bandeira palpitada tem cor parecida
  na mesma posição (`reveal.js`); mostra-se a % revelada por palpite. Treino e
  Rush só aparecem depois de terminar o diário. O compartilhamento usa quadrados
  por faixa de % (sem spoiler). A bandeira do dia sai de uma ordem embaralhada
  com semente fixa (`DAILY_SEED`) só dos países conhecidos (`EASY_CODES`),
  ordenados por código: percorre todos antes de repetir. **Não mude a semente nem a data
  `DAILY_FIRST_DAY`**, senão o calendário muda. Acrescentar países ao
  `countries.json` também muda a ordem dos dias futuros. O dia é o da data local
  da pessoa (como no Wordle). Há sequência de dias seguidos.
- **Treino (antes "Clássico"):** a mesma mecânica do diário (bandeira escondida, 7 palpites, revelação por cores), mas infinito: sorteia uma bandeira da região escolhida, sem salvar a rodada, e o botão "Jogar novamente" sorteia a próxima. Sequência de acertos sem dica e recorde por região (`ggeo_flag_records`). Não tem mais cronômetro nem dificuldade.
- **Rush:** 1 minuto; acertar pontua, errar ou pular só passa para a próxima
  (sem perder). O relógio começa quando a primeira bandeira aparece, e a próxima
  é pré-carregada. Recorde por região (`rush:<região>`).
- **Sem repetição:** `pickCountry` evita as últimas 20 bandeiras acertadas
  (`ggeo_flag_recent`, vale para Clássico e Rush, inclusive depois de perder ou
  recarregar). Em regiões pequenas a janela encolhe para 60% do tamanho.
- Compartilhar usa `js/share.js` (copia o texto; o Rotas usa o mesmo).

### Sugestões ao digitar e sons (Flag e Rotas)

- `js/autocomplete.js`: lista de sugestões com mouse, setas ↑ ↓, Enter e Esc,
  no padrão *combobox* de acessibilidade. Escolher uma sugestão **já envia** o
  palpite (nos dois jogos). Procura no nome do idioma atual e nos apelidos
  ("usa" sugere United States), ignorando acentos.
- `js/sound.js`: sons gerados pelo navegador, um liga/desliga único (`ggeo_sound`).

### Rotas

- **Dados dentro do repositório.** O protótipo original buscava fronteiras e
  mapa em sites externos a cada partida e carregava o Tailwind e o d3 por CDN.
  Aqui tudo é local (`data/world-borders.json`, `data/world-map.json`,
  `js/vendor/d3.min.js`): o jogo não quebra se um desses sites cair, nem
  depende de terceiros para carregar.
- **Países:** 198 (193 da ONU + Kosovo, Taiwan, Palestina, Saara Ocidental e
  Vaticano). Fronteiras terrestres vêm do projeto *mledoze/countries* (ODbL);
  contornos, do *Natural Earth* (domínio público), simplificados (~480 KB).
  Só conta o que se cruza a pé: ponte vale (Dinamarca–Suécia), trem e balsa
  não (França–Reino Unido). Dentro de um país, qualquer vizinho liga a qualquer
  outro. O campo opcional `parts` de `world-borders.json` (um nó por pedaço de
  terra) existe, mas hoje não é usado.
- **Modo diário:** ao abrir o Rotas, a rota do dia (igual para todos, semente
  fixa + data local, nº 1 em 12/11/2026) aparece primeiro; progresso e
  sequência ficam em `ggeo_rotas_daily`. Ao terminar, o botão leva ao *Modo
  treino* (o sorteio infinito com memória). Não altere `DAILY_SEED` nem
  `DAILY_FIRST_DAY`.
- **Regras:** origem e destino ficam a 4 a 7 fronteiras de distância; o limite
  de palpites é o mínimo necessário + 10. Verde = numa das menores rotas,
  amarelo = conectado, mas em desvio, cinza = ainda sem ligação com a origem.
  Ilhas sem fronteira (Japão, Austrália...) podem ser chutadas, mas nunca
  entram na rota.
- **Nomes e respostas** usam as mesmas regras do Flag (só o idioma atual vale;
  `country-names.js`). Países fora do `countries.json` usam o nome do navegador
  e não têm apelidos.
- **Mudanças em relação ao protótipo:** tela de derrota (antes o jogo
  simplesmente travava), rota ideal mostrada no fim, mensagens para palpite
  repetido/desconhecido, dica 3 também por toque (antes só passando o mouse),
  símbolos ✓ ~ ✕ além das cores, autocompletar acessível por teclado, globo
  centralizado entre origem e destino, cores que seguem o tema claro/escuro.
- **Sorteio com memória:** cada rodada escolhe entre todos os pares válidos
  (3.075), dando menos chance a quem tem países que apareceram há pouco. A
  memória decai a cada rodada e fica no `localStorage` (`ggeo_rotas_recent`).
  Assim passagens obrigatórias (Panamá, Rússia) não dominam, sem limitar
  quantas partidas a pessoa joga. Ajuste em `RECENT_DECAY` e `RECENT_PENALTY`.
- **Fim da rodada:** em vez de um quadro por cima de tudo (como no protótipo),
  busca, palpites e dicas dão lugar a um painel de resultado (palpites, falhas,
  um quadradinho por palpite, sua rota, uma rota ideal, jogar novamente e
  compartilhar, no estilo do Travle). O mapa fica livre: mostra todos os
  contornos e o nome de qualquer país ao passar o mouse/tocar.
- **Gestos no globo:** um dedo (ou o mouse) gira, dois dedos fazem pinça
  (Pointer Events, sem pointer capture para não atrapalhar o toque nos países);
  roda do mouse e botões + e − também funcionam.
- **Sons:** `js/sound.js`, gerados no navegador (sem arquivos de áudio), com
  liga/desliga em ⚙️. Compartilhado com o Flag.
- **Fica em aberto:** sem recorde/estatísticas e sem rota diária.

### Países em `data/countries.json`

A lista saiu do código do jogo para um arquivo de dados, porque o Rotas também
usa os mesmos nomes. O jogo carrega o arquivo com `fetch`,
usando `import.meta.url` para achar o caminho a partir do próprio `game.js`.
O custo: o jogo não abre mais com duplo clique, só por servidor (ver README).

### Módulos JavaScript

`games/flag/game.js` é um módulo (`type="module"`). Em módulos as funções não
são globais, então os botões não usam `onclick="..."` no HTML; os cliques são
ligados no JS com `addEventListener`.

### Catálogo

`js/games.js` é a única lista de jogos. O build desenha os cartões da home em HTML
(um por jogo, em cada idioma, com links `/pt/games/flag/` etc.) a partir dela, então
adicionar um jogo não exige mexer nos templates. No navegador, `catalog.js` só refaz
os cartões ao trocar o idioma, e **não** na carga: se os textos não chegassem,
trocaria o HTML bom por chaves soltas. O desenho do cartão existe em dois lugares
(`catalog.js` e `catalogBlock` em `tools/build.mjs`); ao mudar um, mude o outro.

## Dados salvos no navegador (`localStorage`)

| Chave | Conteúdo | Observação |
|-------|----------|------------|
| `ggeo_theme` | `dark` ou `light` | compartilhada por todas as páginas |
| `ggeo_lang` | `pt`, `en`, `es` ou `zh` | só é gravada quando a pessoa escolhe no seletor |
| `ggeo_font` | `small`, `medium`, `large` ou `xlarge` | tamanho da fonte, único para todos os jogos |
| `ggeo_rotas_daily` | `{date, guesses, hints, ended, streak, lastWin}` | rota diária de hoje e sequência |
| `ggeo_rotas_recent` | objeto `{país: peso}` | memória do sorteio de rotas (pode ser apagada sem problema) |
| `ggeo_sound` | `off` | só existe se a pessoa desligou os sons (ausente = ligado); vale para todos os jogos |
| `ggeo_flag_records` | recorde por região do jogo Flag | Rush usa chaves `rush:<região>` |
| `ggeo_flag_recent` | lista das últimas 20 bandeiras acertadas | evita repetição no Clássico e no Rush |
| `ggeo_flag_daily` | progresso do Desafio diário (dia, tentativas, dica, sequência) | |
| `ggeo_flag_font` | (antiga) fonte do Flag | só lida uma vez: o valor é copiado para `ggeo_font` |

Quando o jogo se chamava Flagle, as chaves eram `flagle_theme`,
`flagle_records` e `flagle_font`. Na primeira visita os valores antigos são
**copiados** para as chaves novas, e as antigas ficam intactas. Dá para
apagá-las no futuro, quando ninguém mais precisar delas.

## O que mudou no jogo original

O código do Flagle foi preservado. As mudanças foram:

- Separação em `index.html`, `style.css` e `game.js` e extração dos países.
- **Correção:** enviar o campo vazio deixava de parar o cronômetro por engano
  (o `clearInterval` rodava antes da checagem de campo vazio).
- **Correção:** apertar Enter em "Próxima Bandeira" rodava a ação duas vezes.
- Falha ao carregar uma bandeira não zera a pontuação e oferece
  "Tentar outra bandeira".
- Som criado só no primeiro clique (evita aviso do navegador).
- Dados: "Ilhas Feroe" em português, apelidos repetidos removidos e a capital
  da Bolívia mostrada como "Sucre / La Paz".
- Mensagens de resultado e dica anunciadas por leitores de tela.
- Nome provisório **Flag**, no lugar de "Flagle".

## Pontos em aberto (decisões do produto)

- Nome definitivo do jogo de bandeiras.
- Logotipo oficial no cabeçalho e favicon.
- Recorde por dificuldade, e não só por região.
- Capitais controversas: a Bolívia aparece como "Sucre / La Paz" (capital
  constitucional e sede do governo) e Israel como "Jerusalém", que não é
  reconhecida como capital por todos os países. O jogo só usa a capital como
  dica, mas vale decidir o critério para os futuros jogos de capitais.

## Telas grandes (2K, 4K, ultrawide)

`css/main.css` define o tamanho-base (`html { font-size }`) como o maior entre o
padrão do navegador e `min(largura/120, altura/67,5)`. Até 1920×1080 nada muda;
acima disso o site inteiro cresce na proporção da tela. Isso só funciona porque
os tamanhos são em `rem`: ao criar CSS novo, evite `px` para larguras, alturas e
fontes (bordas finas de 1 a 2 px podem ficar em `px`).

## Desafiar um amigo (links de desafio)

Tudo vai na URL, sem servidor nem conta (`challengeUrl()` em `js/share.js`).

- **Flag, Rush:** `games/flag/?c=<semente em base 36>&r=<região>&s=<pontos do amigo>`. A semente embaralha os países da região (`rushPick`), então os dois veem as mesmas bandeiras na mesma ordem. Quem abre o link cai no menu do Rush com a região travada e o botão "Aceitar o desafio"; no fim vê se venceu, empatou ou perdeu. O compartilhar do Rush já gera o link com a semente e a pontuação.
- **Rotas, treino:** `games/rotas/?c=<índice>-<0|1>&s=<palpites do amigo>`. O código é o índice do par origem/destino na lista `routePairs` (sempre igual nos mesmos dados) e se origem e destino foram trocados. Menos palpites vence. Se `data/world-borders.json` mudar, links antigos apontam para outra rota.
- Parâmetros inválidos são ignorados (abre o diário normalmente).

## Dicas do Flag

Diário e Treino mostram capital, continente e população aproximada, sem penalidade (não afetam sequência nem compartilhamento).

## Pesquisa flutuante no celular

`js/floating-search.js` (usado por Flag e Rotas): ao tocar no campo de resposta numa tela de toque (`pointer: coarse`), o campo vira um painel fixo no topo da área visível (como o Travle), com um resumo e o botão ✕, e a bandeira/mapa fica logo abaixo, acima do teclado. A posição usa `window.visualViewport` (necessário no iOS, onde o teclado não encolhe a página); uma reserva mantém a altura original do campo, então nada pula. No computador nada muda. O painel só abre por toque da pessoa, nunca pelo foco automático do jogo.

**Foco e teclado:** o jogo nunca foca o campo sozinho em telas de toque (`focusInput()` no Flag; o Rotas segue a mesma regra), e os botões Enviar/Pular não tiram o foco do campo (`mousedown` com `preventDefault`), então o teclado aberto continua aberto entre uma resposta e outra e, se a pessoa o fechou, nada o reabre. Em todos os modos (inclusive o Rush) o painel fica no topo, com um vão entre ele e o teclado onde a bandeira continua visível; se faltar espaço a imagem encolhe via `--anchor-max-h` em vez de a página rolar. No Rush o painel mostra o aviso da última resposta ("Era Finlândia") no lugar do resumo.

**Rotas no celular:** a ordem é rota → globo → dicas → campo → palpites (no computador continua em duas colunas). Ao tocar no campo, o painel flutuante mostra "Origem → Destino" e o globo, ainda quadrado, encolhe só o necessário para ficar entre o painel e o teclado; arrastar o mapa e os botões de zoom/centralizar funcionam sem fechar o painel (os botões não tiram o foco do campo).
