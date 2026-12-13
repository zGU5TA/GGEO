#!/usr/bin/env node
/*
 * GGEO — gerador das páginas por idioma (Node 18+, sem dependências).
 *
 *     node tools/build.mjs            gera os arquivos
 *     node tools/build.mjs --check    só confere se estão atualizados (código 1 se não)
 *
 * De cada página-fonte em templates/ (HTML com os textos em português) ele gera
 * uma versão por idioma, já traduzida, para o Google e para quem está sem
 * JavaScript receberem o conteúdo de verdade:
 *
 *     templates/home.html   ->  /index.html  /pt/index.html  /es/index.html  /zh/index.html
 *     templates/flag.html   ->  /games/flag/index.html  /pt/games/flag/index.html  ...
 *     templates/rotas.html  ->  /games/rotas/index.html /pt/games/rotas/index.html ...
 *
 * Também gera sitemap.xml (com as versões de cada página ligadas por hreflang).
 * Os arquivos gerados são versionados no Git; a Cloudflare só os serve.
 *
 * O que o gerador faz com cada template:
 *   - data-i18n="chave"                      -> texto do idioma dentro do elemento;
 *   - data-i18n-attr="atributo:chave; ..."   -> atributos traduzidos (alt, aria-label...);
 *   - <a href="/x/" data-localize>           -> href com o prefixo do idioma (/pt/x/)
 *                                               e data-path="/x/" para js/i18n.js;
 *   - <html lang>                            -> idioma da versão;
 *   - <span data-lang-code>                  -> sigla do idioma (LANGUAGES[].short);
 *   - <!--@seo-->      canonical, hreflang, Open Graph e Twitter;
 *   - <!--@catalog-->  cartões dos jogos (a partir de js/games.js);
 *   - <!--@langnav-->  links de idioma do rodapé.
 *
 * Falta de texto em qualquer idioma é ERRO (nada de chave solta nem de português
 * escondido numa página de outro idioma).
 * A lista de idiomas vem de js/lang.js; o catálogo, de js/games.js; os textos, de i18n/*.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://ggeo.io';
const OG_IMAGE = `${SITE}/assets/og-image.png?v=2`;
const CHECK_ONLY = process.argv.includes('--check');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const fail = (message) => { throw new Error(message); };

// ---- Fontes de verdade --------------------------------------------------------
const langSource = read('js/lang.js');
const languagesLiteral = langSource.match(/var LANGUAGES = (\[[\s\S]*?\n\s*\]);/);
if (!languagesLiteral) fail('não achei "var LANGUAGES = [...]" em js/lang.js');
const LANGUAGES = new Function(`return ${languagesLiteral[1]}`)();
const SITE_DEFAULT = (langSource.match(/var SITE_DEFAULT = '(\w+)'/) || fail('SITE_DEFAULT não achado em js/lang.js'))[1];
const REFERENCE = (langSource.match(/var DEFAULT_LANG = '(\w+)'/) || fail('DEFAULT_LANG não achado em js/lang.js'))[1];

// js/games.js é um módulo do navegador (sem "type: module" no package.json): importa-se pelo texto.
const { games } = await import(`data:text/javascript;base64,${Buffer.from(read('js/games.js')).toString('base64')}`);

const dictionaries = Object.fromEntries(LANGUAGES.map((l) => [l.code, JSON.parse(read(`i18n/${l.code}.json`))]));

// Todos os idiomas precisam ter exatamente as mesmas chaves do idioma de referência.
for (const lang of LANGUAGES) {
    const missing = Object.keys(dictionaries[REFERENCE]).filter((k) => !(k in dictionaries[lang.code]));
    const extra = Object.keys(dictionaries[lang.code]).filter((k) => !(k in dictionaries[REFERENCE]));
    if (missing.length) fail(`i18n/${lang.code}.json: faltam chaves que existem em ${REFERENCE}.json: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? '…' : ''}`);
    if (extra.length) fail(`i18n/${lang.code}.json: chaves que não existem em ${REFERENCE}.json: ${extra.slice(0, 8).join(', ')}`);
}

const PAGES = [
    { id: 'home', template: 'templates/home.html', path: '/', title: 'home.title', description: 'home.description' },
    { id: 'flag', template: 'templates/flag.html', path: '/games/flag/', title: 'flag.title', description: 'flag.description' },
    { id: 'rotas', template: 'templates/rotas.html', path: '/games/rotas/', title: 'rotas.pageTitle', description: 'rotas.description' },
];

// ---- Utilidades -----------------------------------------------------------------
const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeText(s).replace(/"/g, '&quot;');

const urlOf = (page, lang) => `${SITE}${lang.prefix}${page.path}`;
const fileOf = (page, lang) => `${lang.prefix}${page.path}index.html`.replace(/^\//, '');

// No navegador, uma chave sem texto cai no idioma de referência. Aqui NÃO: uma
// página em espanhol com um parágrafo em português passaria despercebida e iria
// para o Google. Faltou texto, o build para.
function textFor(lang, key, params) {
    let text = dictionaries[lang.code][key];
    if (text === undefined) fail(`texto "${key}" não existe em i18n/${lang.code}.json`);
    if (params) text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? params[name] : match));
    return text;
}

function setAttribute(tag, name, value) {
    const existing = new RegExp(`(\\s${name}=)"[^"]*"`);
    const encoded = `"${escapeAttr(value)}"`;
    if (existing.test(tag)) return tag.replace(existing, (m, head) => `${head}${encoded}`);
    return tag.replace(/\s*\/?>$/, (end) => ` ${name}=${encoded}${end.trim()}`);
}

// ---- Blocos gerados -------------------------------------------------------------
function seoBlock(page, lang) {
    const url = urlOf(page, lang);
    const title = textFor(lang, page.title);
    const description = textFor(lang, page.description);
    const imageAlt = textFor(lang, 'seo.imageAlt');
    const defaultLang = LANGUAGES.find((l) => l.code === SITE_DEFAULT);
    const lines = [
        `<link rel="canonical" href="${url}">`,
        ...LANGUAGES.map((l) => `<link rel="alternate" hreflang="${l.hreflang}" href="${urlOf(page, l)}">`),
        `<link rel="alternate" hreflang="x-default" href="${urlOf(page, defaultLang)}">`,
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="GGEO">',
        `<meta property="og:title" content="${escapeAttr(title)}">`,
        `<meta property="og:description" content="${escapeAttr(description)}">`,
        `<meta property="og:url" content="${url}">`,
        `<meta property="og:locale" content="${lang.ogLocale}">`,
        ...LANGUAGES.filter((l) => l.code !== lang.code).map((l) => `<meta property="og:locale:alternate" content="${l.ogLocale}">`),
        `<meta property="og:image" content="${OG_IMAGE}">`,
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        `<meta property="og:image:alt" content="${escapeAttr(imageAlt)}">`,
        '<meta name="twitter:card" content="summary_large_image">',
        `<meta name="twitter:title" content="${escapeAttr(title)}">`,
        `<meta name="twitter:description" content="${escapeAttr(description)}">`,
        `<meta name="twitter:image" content="${OG_IMAGE}">`,
        `<meta name="twitter:image:alt" content="${escapeAttr(imageAlt)}">`,
    ];
    return '<!-- URL canônica, versões em outros idiomas e prévia ao compartilhar (gerados por tools/build.mjs).\n'
        + '         As URLs são sempre https://ggeo.io, sem www e sem index.html. -->\n    '
        + lines.join('\n    ')
        + '\n    <!-- Dados estruturados (schema.org): só o que a página realmente é; sem notas nem avaliações. -->\n    '
        + `<script type="application/ld+json">${jsonLd(page, lang, url, description)}</script>`;
}

// Dados estruturados. Home: WebSite. Cada jogo: WebApplication (gratuito, roda no navegador).
// Nada de aggregateRating/review (não existem) nem FAQPage/HowTo (o Google os reduziu em 2023).
function jsonLd(page, lang, url, description) {
    const data = page.id === 'home'
        ? {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'GGEO',
            url,
            description,
            inLanguage: lang.tag,
        }
        : {
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: textFor(lang, `games.${page.id}.name`),
            url,
            description,
            applicationCategory: 'GameApplication',
            operatingSystem: 'Any',
            browserRequirements: 'Requires JavaScript',
            inLanguage: lang.tag,
            isAccessibleForFree: true,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        };
    // "<" vira \u003c para o JSON nunca fechar o <script> por acidente.
    return JSON.stringify(data).replace(/</g, '\\u003c');
}

// Mesmo desenho de js/catalog.js (createCard). Se mudar um, mude o outro.
function catalogBlock(lang) {
    return games.map((game) => {
        const name = textFor(lang, `games.${game.id}.name`);
        const available = game.status === 'available';
        const badge = available
            ? `<span class="badge badge--available">${escapeText(textFor(lang, 'catalog.available'))}</span>`
            : `<span class="badge badge--soon">${escapeText(textFor(lang, 'catalog.inDev'))}</span>`;
        const action = available
            ? `<a class="btn btn-primary" href="${lang.prefix}${game.path}" data-path="${game.path}" aria-label="${escapeAttr(textFor(lang, 'catalog.playAria', { name }))}">${escapeText(textFor(lang, 'catalog.play'))}</a>`
            : `<span class="btn" aria-disabled="true">${escapeText(textFor(lang, 'catalog.soon'))}</span>`;
        return `<article class="game-card" data-game="${game.id}">`
            + `<div class="game-card__icon">${game.icon}</div>`
            + `<div class="game-card__body"><h3 class="game-card__title">${escapeText(name)}</h3>`
            + `<p class="game-card__text">${escapeText(textFor(lang, `games.${game.id}.description`))}</p></div>`
            + `<div class="game-card__footer">${badge}${action}</div></article>`;
    }).join('\n                ');
}

function langNavBlock(page, lang) {
    const links = LANGUAGES.map((l) => {
        const current = l.code === lang.code ? ' aria-current="page"' : '';
        return `<a href="${l.prefix}${page.path}" hreflang="${l.hreflang}" lang="${l.tag}"${current}>${escapeText(l.name)}</a>`;
    });
    return `<div class="page site-footer__langs-row"><nav class="site-footer__langs" aria-label="${escapeAttr(textFor(lang, 'lang.label'))}">${links.join(' ')}</nav></div>`;
}

// ---- Uma página em um idioma ------------------------------------------------------
function render(page, lang, template) {
    let html = template;

    html = html.replace(/<html lang="[^"]*"/, `<html lang="${lang.tag}"`);

    // data-i18n="chave": o elemento só pode ter texto dentro (sem outros elementos).
    const expectedText = (html.match(/\sdata-i18n="/g) || []).length;
    let doneText = 0;
    html = html.replace(/(<([a-zA-Z][\w-]*)\b[^<>]*?\sdata-i18n="([^"]+)"[^<>]*>)([^<]*)(<\/\2>)/g,
        (match, open, tag, key, inner, close) => {
            doneText++;
            return open + escapeText(textFor(lang, key)) + close;
        });
    if (doneText !== expectedText) {
        fail(`${page.template}: ${expectedText - doneText} elemento(s) com data-i18n têm outros elementos dentro (use só texto)`);
    }

    // data-i18n-attr="atributo:chave; outro:chave"
    const expectedAttr = (html.match(/\sdata-i18n-attr="/g) || []).length;
    let doneAttr = 0;
    html = html.replace(/<[a-zA-Z][\w-]*\b[^<>]*?\sdata-i18n-attr="([^"]*)"[^<>]*>/g, (tag, pairs) => {
        doneAttr++;
        let result = tag;
        for (const pair of pairs.split(';')) {
            const [attribute, key] = pair.split(':').map((part) => part.trim());
            if (attribute && key) result = setAttribute(result, attribute, textFor(lang, key));
        }
        return result;
    });
    if (doneAttr !== expectedAttr) fail(`${page.template}: data-i18n-attr não processado em ${expectedAttr - doneAttr} tag(s)`);

    // Links entre páginas do site: prefixo do idioma + data-path para a troca de idioma no navegador.
    html = html.replace(/<a\b[^<>]*\sdata-localize[^<>]*>/g, (tag) => {
        const href = (tag.match(/\shref="([^"]*)"/) || fail(`${page.template}: link com data-localize sem href`))[1];
        if (!href.startsWith('/')) fail(`${page.template}: data-localize exige href que comece com "/" (achei ${href})`);
        return tag.replace(/\sdata-localize/, ` data-path="${href}"`).replace(/(\shref=)"[^"]*"/, `$1"${lang.prefix}${href}"`);
    });

    // Sigla do idioma no seletor compacto dos jogos (PT, EN, ES, 中文): vem de LANGUAGES[].short.
    if (!lang.short) fail(`js/lang.js: o idioma ${lang.code} não tem "short" (sigla do seletor)`);
    html = html.replace(/(<span class="lang-code" data-lang-code[^>]*>)[^<]*(<\/span>)/g, (match, open, close) => open + escapeText(lang.short) + close);

    // Blocos gerados.
    const generated = {
        '<!--@seo-->': () => seoBlock(page, lang),
        '<!--@catalog-->': () => catalogBlock(lang),
        '<!--@langnav-->': () => langNavBlock(page, lang),
    };
    for (const [marker, make] of Object.entries(generated)) {
        if (html.includes(marker)) html = html.replace(marker, () => make());
    }
    const leftover = html.match(/<!--@\w+-->|\sdata-localize\b/);
    if (leftover) fail(`${page.template}: sobrou "${leftover[0]}" no resultado`);

    const header = `<!-- ARQUIVO GERADO por tools/build.mjs a partir de ${page.template}. Não edite aqui: edite o template e rode "node tools/build.mjs". -->\n`;
    return html.replace(/^(<!DOCTYPE html>\n)/i, `$1${header}`);
}

function sitemap() {
    const defaultLang = LANGUAGES.find((l) => l.code === SITE_DEFAULT);
    const ordered = [defaultLang, ...LANGUAGES.filter((l) => l.code !== SITE_DEFAULT)];
    const entries = [];
    for (const page of PAGES) {
        for (const lang of ordered) {
            entries.push([
                '  <url>',
                `    <loc>${urlOf(page, lang)}</loc>`,
                ...LANGUAGES.map((l) => `    <xhtml:link rel="alternate" hreflang="${l.hreflang}" href="${urlOf(page, l)}"/>`),
                `    <xhtml:link rel="alternate" hreflang="x-default" href="${urlOf(page, defaultLang)}"/>`,
                '  </url>',
            ].join('\n'));
        }
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n'
        + '<!-- GERADO por tools/build.mjs: não edite aqui. -->\n'
        + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
        + entries.join('\n') + '\n</urlset>\n';
}

// ---- Gera tudo ----------------------------------------------------------------------
const outputs = new Map();
for (const page of PAGES) {
    const template = read(page.template);
    for (const lang of LANGUAGES) outputs.set(fileOf(page, lang), render(page, lang, template));
}
// Página de erro 404, uma por idioma (o Cloudflare serve a mais próxima do endereço pedido:
// /pt/qualquer-coisa mostra /pt/404.html). Fica fora do sitemap, sem canonical e com noindex.
{
    const errorPage = { id: 'notfound', template: 'templates/404.html' };
    const template = read(errorPage.template);
    for (const lang of LANGUAGES) outputs.set(`${lang.prefix}/404.html`.replace(/^\//, ''), render(errorPage, lang, template));
}
outputs.set('sitemap.xml', sitemap());

let changed = 0;
for (const [file, content] of outputs) {
    const target = path.join(ROOT, file);
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
    if (current === content) continue;
    changed++;
    if (CHECK_ONLY) {
        console.error(`desatualizado: ${file}`);
    } else {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content);
        console.log(`gerado: ${file}`);
    }
}

if (CHECK_ONLY && changed > 0) {
    console.error(`\nbuild --check: ${changed} arquivo(s) fora de sincronia com templates/ e i18n/. Rode: node tools/build.mjs`);
    process.exit(1);
}
console.log(CHECK_ONLY
    ? `build --check: OK (${outputs.size} arquivos)`
    : `build: ${outputs.size} arquivos conferidos, ${changed} escritos`);
