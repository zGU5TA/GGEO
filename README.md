<p align="center">
  <img src="assets/logo-globe.svg" alt="Logotipo do GGEO: um globo feito de quadradinhos" width="140">
</p>

<h1 align="center">GGEO — Play the World</h1>

<p align="center">
  Jogos de geografia para testar o que você sabe sobre países, bandeiras e mapas.<br>
  <a href="https://ggeo.io"><strong>ggeo.io</strong></a>
</p>

---

Plataforma de jogos de geografia. Os jogos são gratuitos, rodam no navegador
(computador, tablet e celular) e vivem todos neste repositório. Disponível em
português, inglês, espanhol e mandarim: cada idioma tem as suas próprias páginas e
endereços (`/` em inglês, `/pt/`, `/es/`, `/zh/`).

Feito só com **HTML, CSS e JavaScript puro**: sem framework e sem backend.
Um script Node pequeno e sem dependências (`tools/build.mjs`) gera o HTML de cada
idioma a partir de `templates/`, para os buscadores receberem o conteúdo pronto;
os arquivos gerados ficam no Git, então qualquer hospedagem de arquivos estáticos serve.

## Jogos

| Jogo | Pasta | Estado |
|------|-------|--------|
| Flag (adivinhe a bandeira) | `games/flag/` | disponível: desafio diário, clássico e Rush (1 minuto) |
| Rotas (caminho entre países) | `games/rotas/` | disponível: desafio diário e modo treino infinito |

- **Flag:** 199 países (os 198 do Rotas + Ilhas Faroé), com nomes aceitos só no idioma em que se joga.
- **Rotas:** 198 países; só contam fronteiras que se cruzam a pé (ponte vale,
  trem e balsa não).
- Os nomes ainda são provisórios.

## Rodar no seu computador

Os jogos carregam arquivos com `fetch` e usam módulos JavaScript, e os
navegadores bloqueiam isso quando a página é aberta com duplo clique
(`file://`). Por isso é preciso um servidor local, que é simples:

```bash
cd GGEO
python -m http.server 8000
```

Depois abra <http://localhost:8000>. Alternativa: extensão **Live Server** do
VS Code (botão direito em `index.html` → *Open with Live Server*).

## Como o projeto é organizado

```text
GGEO/
├── templates/              PÁGINAS-FONTE (home, flag, rotas), com os textos em português
├── index.html, pt/, es/, zh/, games/*/index.html   páginas GERADAS por idioma (não edite)
├── assets/                 favicon, logotipo do globo, imagem de prévia e bandeiras (flags/)
├── tools/make-logo.js      gera os SVGs do globo (node tools/make-logo.js)
├── tools/build.mjs         gera as páginas por idioma e o sitemap.xml (node tools/build.mjs)
├── tools/check-urls.js     confere URLs, idiomas, canonical, hreflang, links, textos e sitemap
├── tools/add-missing-map.py  acrescentou ao mapa os países que faltavam (uso único)
├── js/feedback.js          botão "Enviar feedback" (e-mail feedback@ggeo.io, via Cloudflare Email Routing)
├── sitemap.xml (gerado), robots.txt   para os buscadores
├── wrangler.jsonc          configuração da publicação na Cloudflare
├── .assetsignore           o que NÃO vai ao ar na Cloudflare (docs, tools…)
├── css/
│   ├── main.css            paleta, tema claro/escuro e base (todas as páginas)
│   ├── components.css      cabeçalho, botões e cartões da plataforma
│   └── game-shell.css      esqueleto comum dos jogos (cartão, botões do topo, configurações)
├── js/
│   ├── theme.js            tema claro/escuro (todas as páginas)
│   ├── font.js             tamanho da fonte, preferência única dos jogos
│   ├── sound.js            efeitos sonoros (e o liga/desliga) compartilhados pelos jogos
│   ├── autocomplete.js     sugestões de países enquanto digita (Flag e Rotas)
│   ├── share.js            copiar o resultado para compartilhar (Flag e Rotas)
│   ├── lang.js             lista de idiomas e idioma da URL (também lida pelo build)
│   ├── lang-hint.js        sugestão discreta "Ver em português" (nunca redireciona)
│   ├── help.js             abre e fecha a janela "Como jogar" dos jogos (<dialog>)
│   ├── i18n.js             carrega os textos do JS e troca o idioma no lugar
│   ├── country-names.js    nomes de países/capitais por idioma e validação das respostas
│   ├── games.js            LISTA dos jogos do catálogo
│   ├── catalog.js          desenha os cartões a partir da lista
│   ├── main.js             ponto de entrada da página inicial
│   └── vendor/d3.min.js    biblioteca d3 (globo do Rotas), guardada aqui de propósito
├── i18n/
│   ├── pt.json             textos em português (referência)
│   ├── en.json             textos em inglês
│   ├── es.json             textos em espanhol
│   └── zh.json             textos em mandarim
├── data/
│   ├── countries.json      países do Flag: nomes, capitais, apelidos
│   ├── world-borders.json  198 países e suas fronteiras terrestres (Rotas)
│   └── world-map.json      contornos dos países para o globo (Rotas)
├── games/
│   ├── flag/               um jogo = uma pasta independente
│   │   ├── index.html      (gerado; a fonte é templates/flag.html)
│   │   ├── style.css
│   │   └── game.js
│   └── rotas/              idem
└── docs/
    └── project-structure.md   explicação detalhada das decisões
```

Detalhes e o porquê de cada escolha estão em
[`docs/project-structure.md`](docs/project-structure.md).

## Tarefas comuns

### Mudar uma cor da marca

Edite só os valores `--ggeo-*` no começo de `css/main.css`. Superfícies,
bordas e textos secundários são calculados a partir deles e acompanham.
O tema escuro está em `:root`; o claro sobrescreve só o que difere em
`:root[data-theme="light"]`.

### Adicionar um jogo

1. Crie a pasta `games/<id>/` só com o `style.css` e o `game.js` do jogo, e a
   página-fonte `templates/<id>.html` (copie `templates/flag.html`). **Não crie
   `games/<id>/index.html`: ele é gerado.**
2. Na `<head>` do template, importe o que é compartilhado, **com caminhos que
   começam em `/`** (a página será gerada em `/games/<id>/`, `/pt/games/<id>/`…):
   ```html
   <script src="/js/lang.js"></script>
   <script src="/js/font.js"></script>
   <script src="/js/theme.js"></script>
   <link rel="stylesheet" href="/css/main.css">
   <link rel="stylesheet" href="/css/game-shell.css">
   <link rel="stylesheet" href="/games/<id>/style.css">
   <script type="module" src="/games/<id>/game.js"></script>
   ```
   O template também precisa de `<title data-i18n="...">` e
   `<meta name="description" data-i18n-attr="content:...">` (veja os de
   `templates/flag.html`), do marcador `<!--@seo-->` (canonical, hreflang e prévia)
   e do link de voltar com `data-localize` (`<a href="/" data-localize>`).
   Os botões do topo (idioma, tema, ⚙️) são os mesmos do Flag: copie o bloco
   `top-controls` e o `settings-modal`. Sons: `import { playSound } from '../../js/sound.js'`;
   sugestões ao digitar: `createAutocomplete` de `js/autocomplete.js`.
3. Acrescente um item em `js/games.js` com `status: 'available'` e `path: '/games/<id>/'`.
4. Acrescente `games.<id>.name`, `games.<id>.description`, o título e a descrição
   da página (como `flag.title` e `flag.description`) em **todos** os arquivos de `i18n/`.
5. Em `tools/build.mjs`, acrescente a página na lista `PAGES` e, em
   `tools/check-urls.js`, o caminho na lista de páginas esperadas.
6. Rode `node tools/build.mjs` e depois `node tools/check-urls.js`; envie os arquivos gerados.

A home ganha o novo cartão (e o sitemap, a nova página) ao rodar o build. Arquivos
(CSS, JS, imagens) em páginas e templates sempre com caminho a partir da raiz (`/css/...`):
a mesma página existe em `/games/flag/` e em `/pt/games/flag/`, então caminhos
relativos quebrariam. Isso exige o site na **raiz** de um domínio (não numa subpasta).

### Idiomas

O site tem um seletor de idioma (🌐) ao lado do botão de tema, na home, e no
topo do jogo Flag, junto do botão de configurações. Cada idioma aparece com o
próprio nome: **Português**, **English**, **Español**, **中文** (mandarim simplificado).

- **O idioma vem da URL:** `/` é inglês (padrão do site e `x-default`), `/pt/`
  português, `/es/` espanhol, `/zh/` mandarim. Cada página existe nos quatro
  idiomas, já em HTML traduzido, ligadas por `hreflang`.
- **Nada redireciona sozinho.** Se o idioma salvo (ou o do navegador) for outro,
  aparece uma sugestão discreta ("Ver em português") depois que a pessoa mexe na
  página; o "×" a dispensa e o navegador lembra.
- **Escolha salva** em `localStorage` (`ggeo_lang`), feita pelo seletor (que troca
  o idioma no lugar, sem perder o jogo, e atualiza o endereço) ou ao seguir a sugestão.
- Textos ficam em `i18n/<codigo>.json`, todos com as MESMAS chaves (o build para se
  faltar alguma). O português é a referência.
- Em `templates/*.html`, o texto escrito é o português; elementos com
  `data-i18n="chave"` (só texto dentro) ou `data-i18n-attr="placeholder:chave"` são
  traduzidos pelo build **e** pelo navegador ao trocar de idioma. No JavaScript use
  `t('chave', { parametro })` de `js/i18n.js`.
- **Países:** o nome vem do próprio navegador (`Intl.DisplayNames`), sem lista
  manual. As capitais ficam em `capitals` no `countries.json` (em português,
  inglês, espanhol e chinês).
- **Resposta no jogo:** vale só o idioma em que se está jogando. Em inglês,
  "Suíça" está errado e "Switzerland" está certo; em chinês, vale "瑞士".
  Apelidos aceitos ("USA", "UK", "EE.UU.", "阿联酋"...) ficam em `aliases`
  (português) e `aliasesByLang` (`en`, `es`, `zh`).
- Os textos em inglês, espanhol e chinês foram escritos por mim (IA) e **vale
  uma revisão de falantes nativos**, principalmente as capitais. No chinês,
  só vale a escrita simplificada (繁體 e pinyin não são aceitos).

**Adicionar um idioma (o mandarim foi feito assim):**

1. Copie `i18n/en.json` para `i18n/<codigo>.json` e traduza os valores (não as chaves).
2. Em `js/lang.js`, acrescente uma linha na lista `LANGUAGES`, com o prefixo da URL:
   `{ code: 'zh', name: '中文', tag: 'zh-Hans', prefix: '/zh', hreflang: 'zh-Hans', ogLocale: 'zh_CN', short: '中文' }`
   (`short` é a sigla do seletor compacto dos jogos).
3. Em `js/lang-hint.js`, acrescente o texto da sugestão do idioma (em `TEXT`).
4. Em `data/countries.json`, acrescente o idioma em `capitals` de cada país (sem
   isso a dica mostra a capital em português) e, se quiser, apelidos em
   `aliasesByLang`.
5. Rode `node tools/build.mjs` e `node tools/check-urls.js`; envie os arquivos gerados.

### Títulos, descrições e dados estruturados (SEO)

Tudo vem dos arquivos de `i18n/` e é gravado nas páginas por `node tools/build.mjs`:

- `home.title` / `flag.title` / `rotas.pageTitle`: título da aba e da prévia.
- `home.description` / `flag.description` / `rotas.description`: descrição para o Google e para
  prévias. Até **160 caracteres** (chinês: até 80), sem repetir entre páginas e só com o que o jogo
  de fato faz. O verificador reprova descrições longas demais.
- `seo.imageAlt`: texto alternativo da imagem de prévia (`og:image:alt` e `twitter:image:alt`).
- `home.heroKicker`: linha pequena acima de "Play the World." (faz parte do `<h1>` da home, com um
  " — " escondido só para leitores de tela).
- JSON-LD: `WebSite` na home e `WebApplication` em cada jogo (gratuito, `offers.price` "0"). Não
  existe nota nem avaliação, então **não** declaramos `aggregateRating` nem `review`; o verificador
  barra isso. Não é esperado "resultado rico" no Google, o dado só descreve a página.

Depois de editar: `node tools/build.mjs`, `node tools/check-urls.js` e faça commit das páginas geradas.

### Página 404

`templates/404.html` gera `404.html`, `pt/404.html`, `es/404.html` e `zh/404.html` (textos em `notfound.*`
nos `i18n/`). O `not_found_handling: "404-page"` do `wrangler.jsonc` faz endereço inexistente devolver a
404 mais próxima (`/pt/xyz/` mostra `pt/404.html`) com status **404**. Sem isso o Cloudflare responde 200
com a home (soft 404). As 404 têm `noindex`, não têm canonical e ficam fora do sitemap.

### Arquivos do projeto no ar (`_headers`)

O Cloudflare Pages publica a pasta inteira e ignora o `.assetsignore`, então `templates/`, `docs/`,
`tools/`, `README.md`, `i18n/` e `data/` ficam acessíveis na internet. O arquivo `_headers` manda
`X-Robots-Tag: noindex` nesses endereços para o Google não listá-los. Eles **não** entram no
`robots.txt` de propósito: bloqueado, o Google não conseguiria ler o `noindex`. O `check-urls`
confere que as regras existem e que nenhuma atinge as páginas do site.

### Corrigir ou acrescentar países

Edite `data/countries.json` (um país por linha). Campos: `name`, `code`
(ISO 3166-1 alfa-2 minúsculo, usado para buscar a bandeira), `continent`,
`capital` (português), `capitals` (capital em `en`, `es`, `zh`; só onde difere do
português, exceto `zh`, que tem todas), `aliases` (outras grafias aceitas em
português, sem acento e em minúsculas) e `aliasesByLang` (o mesmo para `en`,
`es`, `zh`).

## Publicação

O site é uma pasta de arquivos estáticos; **a Cloudflare não roda build**: as
páginas geradas são commitadas. Hoje ele está no ar em **<https://ggeo.io>**, na Cloudflare, ligado a este repositório: cada
`git push` na branch `main` publica sozinho em um ou dois minutos.

**Cloudflare (como está hoje)**

- `wrangler.jsonc` diz que o projeto é um site estático servido da raiz, e o
  `.assetsignore` deixa de fora o que não deve ir ao ar (`docs`, `tools`, `templates`, `README`).
- Domínio: aba *Domains* / *Custom domains* do projeto, com `ggeo.io` e `www.ggeo.io`.

**Fluxo de uma mudança em páginas ou textos**

1. Edite `templates/*.html`, `i18n/*.json`, `js/games.js` ou `js/lang.js`.
2. `node tools/build.mjs` (gera as páginas por idioma e o `sitemap.xml`).
3. `node tools/check-urls.js` (precisa terminar com `OK`).
4. Commit com os arquivos gerados junto: `index.html`, `pt/`, `es/`, `zh/`,
   `games/*/index.html` e `sitemap.xml`. **Não edite os gerados à mão**: o
   verificador reprova e o próximo build apaga a mudança.

**Outras hospedagens** (GitHub Pages, Cloudflare Pages…) também servem, desde que o
site fique na **raiz** de um domínio e `/pt/` abra `pt/index.html`.

**Ao mudar de endereço**, troque a constante `SITE` de `tools/build.mjs` e de
`tools/check-urls.js`, o `robots.txt` e rode o build. O endereço canônico é
`https://ggeo.io` (sem `www`): o redirecionamento de `www` para ele é configurado
na Cloudflare, não aqui.

Não há segredos no projeto. As bandeiras ficam no próprio site
(`assets/flags/`, SVG do projeto country-flags, proporção real de cada bandeira), sem depender de
serviços externos.

## Testes

`node tools/check-urls.js` (Node 18+, sem dependências) confere, nas 12 páginas
(3 páginas × 4 idiomas): páginas geradas em dia com `templates/` e `i18n/`, um só
`<title>`, descrição e `<h1>` (sem repetir entre páginas), `<html lang>`, canonical
autorreferente, `og:url`, `hreflang` completo e recíproco, links internos no idioma
da própria página e sem `www`, `http:` ou `index.html`, caminhos de arquivo a partir
da raiz, nenhuma chave de tradução solta no HTML e `sitemap.xml` com as alternativas
de idioma. Termina com erro se algo estiver fora do padrão. `node tools/build.mjs
--check` confere só se os arquivos gerados estão atualizados.

Fora isso, não há testes automatizados no repositório. A cada mudança, o fluxo foi
verificado com scripts de navegador (Playwright, **Google Chrome**) fora do
repositório: abertura das páginas, navegação, tema, troca de idioma e nomes
aceitos por idioma, desafio diário e Rush do Flag, desafio diário e treino do
Rotas, regras de fronteira, persistência, publicação em subpasta e console sem
erros, em celular e desktop.

**Não testado:** Firefox e Safari. Vale abrir o site neles.

## Próximos passos possíveis

Decisões de produto são suas:

- Escolher o nome definitivo do Flag e do Rotas.
- Recorde separado por dificuldade no Flag (hoje é só por região).
- Um futuro Rotas com oceanos.
- Só depois: contas, ranking, apoio voluntário.
