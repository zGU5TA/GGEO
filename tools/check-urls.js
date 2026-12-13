#!/usr/bin/env node
/*
 * GGEO — confere URLs, idiomas e metadados do site (Node 18+, sem dependências).
 *
 *     node tools/check-urls.js
 *
 * Termina com código 1 (e lista os problemas) se encontrar:
 *   - páginas geradas desatualizadas em relação a templates/ e i18n/ (build --check);
 *   - página sem exatamente 1 <title>, 1 meta description e 1 <h1>, ou com título
 *     ou descrição repetidos em outra página;
 *   - <html lang> diferente do idioma da URL;
 *   - canonical ausente ou diferente da própria URL; og:url diferente do canonical;
 *   - hreflang: faltando algum idioma, x-default, ou apontando para página que não
 *     é a versão correspondente (todas as versões se apontam entre si);
 *   - link <a href> interno fora da forma canônica (começando e terminando em "/",
 *     sem index.html, www ou http:) ou que leve a OUTRO idioma sem ser um link de idioma;
 *   - texto de tradução não resolvido (uma chave tipo "games.flag.name" no HTML);
 *   - caminho de jogo em js/games.js sem página, e idioma sem texto na sugestão de idioma;
 *   - sitemap.xml diferente do conjunto de páginas (ou sem as alternativas de idioma);
 *   - menção a www.ggeo.io, http://ggeo.io ou URL com index.html no código.
 *
 * A forma canônica é: https://ggeo.io + prefixo do idioma + caminho, sem "www" e
 * sem "index.html"; páginas terminam em "/". Veja docs/project-structure.md.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SITE = 'https://ggeo.io';
const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'docs', 'tools', 'vendor', 'templates']);

// Arquivos onde citar "www.ggeo.io" é de propósito (a função que normaliza endereços).
const ALLOW_WWW = new Set(['js/share.js']);

const problems = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// ---- Idiomas (a lista de js/lang.js é a única fonte) -------------------------------
const langSource = read('js/lang.js');
const literal = langSource.match(/var LANGUAGES = (\[[\s\S]*?\n\s*\]);/);
if (!literal) throw new Error('não achei "var LANGUAGES" em js/lang.js');
const LANGUAGES = new Function(`return ${literal[1]}`)();
const SITE_DEFAULT = langSource.match(/var SITE_DEFAULT = '(\w+)'/)[1];

/** Idioma e caminho sem prefixo de um caminho: /pt/games/flag/ -> { lang: pt, base: /games/flag/ }. */
function parsePath(p) {
    for (const lang of LANGUAGES) {
        if (lang.prefix && (p === lang.prefix || p.startsWith(lang.prefix + '/'))) {
            return { lang, base: p.slice(lang.prefix.length) || '/' };
        }
    }
    return { lang: LANGUAGES.find((l) => l.code === SITE_DEFAULT), base: p };
}

function walk(dir, visit) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name), visit);
        } else {
            visit(path.join(dir, entry.name));
        }
    }
}

const rel = (file) => path.relative(ROOT, file).split(path.sep).join('/');

// ---- 0. Páginas geradas em dia -------------------------------------------------------
const build = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'build.mjs'), '--check'], { encoding: 'utf8' });
if (build.status !== 0) {
    fail('tools/build.mjs', (build.stderr || build.stdout || 'falhou').trim().split('\n').join(' | '));
}

// ---- 1. Descobrir páginas e arquivos de texto ------------------------------------------
const pages = new Map(); // caminho canônico -> arquivo relativo
const textFiles = [];
walk(ROOT, (file) => {
    const r = rel(file);
    if (/(^|\/)index\.html$/.test(r)) pages.set('/' + r.replace(/(^|\/)index\.html$/, '$1'), r);
    if (/\.(html|js|mjs|json|xml|txt)$/.test(r)) textFiles.push(r);
});
if (!pages.has('/')) fail('index.html', 'página inicial não encontrada');

const expectedPages = new Set();
for (const base of ['/', '/games/flag/', '/games/rotas/']) {
    for (const lang of LANGUAGES) expectedPages.add(lang.prefix + base);
}
for (const p of expectedPages) if (!pages.has(p)) fail(p, 'página esperada não existe');
for (const p of pages.keys()) if (!expectedPages.has(p)) fail(p, 'página inesperada (não vem de templates/)');

// ---- 2. Cada página -----------------------------------------------------------------------
const attr = (tag, name) => {
    const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i'));
    return m ? m[1] : null;
};

// ---- _headers: arquivos do projeto (não são páginas do site) precisam de noindex -----------------
{
    const headers = fs.existsSync(path.join(ROOT, '_headers')) ? read('_headers') : '';
    if (!headers) fail('_headers', 'não existe');
    for (const entry of ['templates/*', 'docs/*', 'tools/*', 'README.md', 'wrangler.jsonc', 'i18n/*', 'data/*']) {
        const block = headers.match(new RegExp(`^/${entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*\\n((?:[ \\t]+.*\\n?)+)`, 'm'));
        if (!block || !/X-Robots-Tag:\s*noindex/i.test(block[1])) fail('_headers', `falta "X-Robots-Tag: noindex" para /${entry}`);
    }
    // Nada que seja página do site pode ter noindex por engano.
    if (/^\/(?:\*|pt\/|es\/|zh\/|games\/)/m.test(headers)) fail('_headers', 'regra que atinge páginas do site (/*, /pt/, /es/, /zh/, /games/)');
}

// Textos de cada idioma e catálogo (para conferir a janela "Como jogar" de cada jogo).
const helpDictionaries = Object.fromEntries(LANGUAGES.map((l) => [l.code, JSON.parse(read(`i18n/${l.code}.json`))]));
const games = [...read('js/games.js').matchAll(/id:\s*'(\w+)'[\s\S]*?path:\s*'([^']*)'/g)].map((m) => ({ id: m[1], path: m[2] }));

// ---- Página 404 (uma por idioma): noindex, sem canonical/hreflang, links válidos ----------
for (const lang of LANGUAGES) {
    const file = `${lang.prefix.replace(/^\//, '')}${lang.prefix ? '/' : ''}404.html`;
    if (!fs.existsSync(path.join(ROOT, file))) { fail(file, 'página 404 não existe'); continue; }
    const html = read(file);
    if (!/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html)) fail(file, 'a 404 precisa de <meta name="robots" content="noindex">');
    if (/rel="canonical"|hreflang=/i.test(html)) fail(file, 'a 404 não deve ter canonical nem hreflang');
    if (new RegExp(`<loc>${SITE}[^<]*404`).test(read('sitemap.xml'))) fail('sitemap.xml', 'a 404 não pode estar no sitemap');
    const htmlLang404 = (html.match(/<html\b[^>]*\slang="([^"]*)"/i) || [])[1];
    if (htmlLang404 !== lang.tag) fail(file, `<html lang="${htmlLang404}"> deveria ser "${lang.tag}"`);
    const h1 = ((html.match(/<h1\b[^>]*>([^<]*)<\/h1>/i) || [])[1] || '').trim();
    const dictionary = JSON.parse(read(`i18n/${lang.code}.json`));
    if (h1 !== dictionary['notfound.heading']) fail(file, `h1 da 404 é "${h1}"`);
    for (const m of html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)) {
        const target = m[1];
        if (!pages.has(target)) fail(file, `link da 404 para página que não existe: ${target}`);
        else if (parsePath(target).lang.code !== lang.code) fail(file, `link da 404 leva para outro idioma: ${target}`);
    }
    if ((html.match(/<a\b[^>]*\shref="[^"]*\/games\//g) || []).length !== games.length) fail(file, 'a 404 deveria linkar todos os jogos');
}

const englishKeys = new Set(Object.keys(JSON.parse(read('i18n/en.json'))));
const seenTitles = new Map();
const seenDescriptions = new Map();

for (const [pagePath, file] of pages) {
    const html = read(file);
    const expected = SITE + pagePath;
    const { lang, base } = parsePath(pagePath);

    // título, descrição e h1
    const titles = [...html.matchAll(/<title\b[^>]*>([^<]*)<\/title>/gi)].map((m) => m[1].trim());
    if (titles.length !== 1 || !titles[0]) fail(file, `esperado 1 <title> preenchido, encontrado ${titles.length}`);
    else if (seenTitles.has(titles[0])) fail(file, `título igual ao de ${seenTitles.get(titles[0])}: ${titles[0]}`);
    else seenTitles.set(titles[0], file);

    const descriptions = [...html.matchAll(/<meta\b[^>]*\sname\s*=\s*"description"[^>]*>/gi)].map((m) => attr(m[0], 'content'));
    if (descriptions.length !== 1 || !descriptions[0]) fail(file, `esperada 1 meta description preenchida, encontrada ${descriptions.length}`);
    else if (seenDescriptions.has(descriptions[0])) fail(file, `descrição igual à de ${seenDescriptions.get(descriptions[0])}`);
    else seenDescriptions.set(descriptions[0], file);

    const h1s = (html.match(/<h1\b/gi) || []).length;
    if (h1s !== 1) fail(file, `esperado 1 <h1>, encontrado ${h1s}`);
    if (base === '/') {
        const h1Text = ((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
        const kicker = helpDictionaries[lang.code]['home.heroKicker'];
        if (!kicker || !h1Text.includes(kicker)) fail(file, 'o <h1> da home deveria conter o termo de busca (home.heroKicker)');
    }

    // idioma do HTML
    const htmlLang = (html.match(/<html\b[^>]*\slang="([^"]*)"/i) || [])[1];
    if (htmlLang !== lang.tag) fail(file, `<html lang="${htmlLang}"> deveria ser "${lang.tag}"`);

    // canonical e og:url
    const canonicals = [...html.matchAll(/<link\b[^>]*\srel\s*=\s*"canonical"[^>]*>/gi)].map((m) => attr(m[0], 'href'));
    if (canonicals.length !== 1) fail(file, `esperado 1 canonical, encontrado ${canonicals.length}`);
    else if (canonicals[0] !== expected) fail(file, `canonical é ${canonicals[0]}, esperado ${expected}`);

    const ogUrl = [...html.matchAll(/<meta\b[^>]*\sproperty\s*=\s*"og:url"[^>]*>/gi)].map((m) => attr(m[0], 'content'));
    if (ogUrl.length !== 1) fail(file, `esperado 1 og:url, encontrado ${ogUrl.length}`);
    else if (ogUrl[0] !== expected) fail(file, `og:url é ${ogUrl[0]}, esperado ${expected}`);

    const ogLocale = (html.match(/<meta\b[^>]*\sproperty\s*=\s*"og:locale"[^>]*>/i) || []).map((tag) => attr(tag, 'content'))[0];
    if (ogLocale !== lang.ogLocale) fail(file, `og:locale é ${ogLocale}, esperado ${lang.ogLocale}`);

    for (const m of html.matchAll(/<meta\b[^>]*\s(?:property|name)\s*=\s*"(?:og|twitter):image"[^>]*>/gi)) {
        const url = attr(m[0], 'content');
        if (url && !url.startsWith(SITE + '/')) fail(file, `imagem de prévia fora de ${SITE}: ${url}`);
    }

    // Metadados sociais e dados estruturados (Etapa 3)
    const unesc = (t) => (t || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const metaContent = (key, value) => [...html.matchAll(new RegExp(`<meta\\b[^>]*\\s${key}\\s*=\\s*"${value}"[^>]*>`, 'gi'))].map((m) => unesc(attr(m[0], 'content')));
    const metaOne = (key, value) => {
        const found = metaContent(key, value);
        if (found.length !== 1 || !found[0]) { fail(file, `esperado 1 <meta ${key}="${value}"> preenchido, encontrado ${found.length}`); return null; }
        return found[0];
    };
    const desc = unesc(descriptions[0]);
    const maxDesc = lang.code === 'zh' ? 80 : 160;
    if (desc.length > maxDesc) fail(file, `meta description com ${desc.length} caracteres (máximo ${maxDesc}): o Google corta o excesso`);
    const title = unesc(titles[0]);
    if (metaOne('property', 'og:title') !== title) fail(file, 'og:title diferente do <title>');
    if (metaOne('property', 'og:description') !== desc) fail(file, 'og:description diferente da meta description');
    if (metaOne('name', 'twitter:title') !== title) fail(file, 'twitter:title diferente do <title>');
    if (metaOne('name', 'twitter:description') !== desc) fail(file, 'twitter:description diferente da meta description');
    const imageAlt = helpDictionaries[lang.code]['seo.imageAlt'];
    if (metaOne('property', 'og:image:alt') !== imageAlt) fail(file, 'og:image:alt diferente de seo.imageAlt');
    if (metaOne('name', 'twitter:image:alt') !== imageAlt) fail(file, 'twitter:image:alt diferente de seo.imageAlt');

    const ldBlocks = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
    if (ldBlocks.length !== 1) fail(file, `esperado 1 bloco JSON-LD, encontrado ${ldBlocks.length}`);
    else {
        let ld = null;
        try { ld = JSON.parse(ldBlocks[0][1]); } catch (e) { fail(file, `JSON-LD inválido: ${e.message}`); }
        if (ld) {
            const wantType = base === '/' ? 'WebSite' : 'WebApplication';
            if (ld['@context'] !== 'https://schema.org') fail(file, 'JSON-LD sem @context https://schema.org');
            if (ld['@type'] !== wantType) fail(file, `JSON-LD @type é ${ld['@type']}, esperado ${wantType}`);
            if (ld.url !== expected) fail(file, `JSON-LD url é ${ld.url}, esperado ${expected}`);
            if (ld.description !== desc) fail(file, 'JSON-LD description diferente da meta description');
            if (ld.inLanguage !== lang.tag) fail(file, `JSON-LD inLanguage é ${ld.inLanguage}, esperado ${lang.tag}`);
            for (const forbidden of ['aggregateRating', 'review', 'rating']) {
                if (forbidden in ld) fail(file, `JSON-LD com "${forbidden}": não existe avaliação real, não pode ser declarada`);
            }
            if (wantType === 'WebApplication') {
                if (ld.name !== helpDictionaries[lang.code][`games.${base.split('/')[2]}.name`]) fail(file, 'JSON-LD name diferente do nome do jogo');
                if (ld.offers?.price !== '0') fail(file, 'JSON-LD do jogo deveria declarar offers.price "0" (gratuito)');
            }
        }
    }

    // hreflang: todas as versões, mais x-default, e cada uma apontando para a página correspondente
    const alternates = new Map();
    for (const m of html.matchAll(/<link\b[^>]*\srel\s*=\s*"alternate"[^>]*\shreflang\s*=\s*"[^"]*"[^>]*>/gi)) {
        alternates.set(attr(m[0], 'hreflang'), attr(m[0], 'href'));
    }
    for (const l of LANGUAGES) {
        if (alternates.get(l.hreflang) !== SITE + l.prefix + base) {
            fail(file, `hreflang="${l.hreflang}" deveria apontar para ${SITE + l.prefix + base} (achei ${alternates.get(l.hreflang)})`);
        }
    }
    const defaultLang = LANGUAGES.find((l) => l.code === SITE_DEFAULT);
    if (alternates.get('x-default') !== SITE + defaultLang.prefix + base) {
        fail(file, `hreflang="x-default" deveria apontar para ${SITE + defaultLang.prefix + base}`);
    }
    if (alternates.size !== LANGUAGES.length + 1) fail(file, `hreflang com ${alternates.size} entradas, esperado ${LANGUAGES.length + 1}`);

    // links
    for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
        const href = attr(m[0], 'href');
        if (href === null || href.startsWith('#')) continue;
        if (/^(mailto:|tel:|javascript:)/i.test(href)) continue;
        if (/^https?:\/\//i.test(href)) {
            if (/^https?:\/\/(www\.)?ggeo\.io/i.test(href)) {
                const clean = href.split(/[?#]/)[0];
                if (!clean.startsWith(SITE + '/') || !pages.has(clean.slice(SITE.length))) {
                    fail(file, `link para o próprio site fora da forma canônica: ${href}`);
                }
            }
            continue; // links externos não são nossa conta
        }
        const target = href.split(/[?#]/)[0];
        if (!target.startsWith('/')) fail(file, `link interno deve começar com "/": ${href}`);
        else if (/index\.html$/.test(target)) fail(file, `link usa index.html: ${href}`);
        else if (!pages.has(target)) fail(file, `link para página que não existe (ou sem "/" no fim): ${href}`);
        else {
            const to = parsePath(target);
            if (to.lang.code !== lang.code && attr(m[0], 'hreflang') === null) {
                fail(file, `link leva para outro idioma (${to.lang.code}) e não é um link de idioma: ${href}`);
            }
            const dataPath = attr(m[0], 'data-path');
            if (dataPath !== null && dataPath !== to.base) fail(file, `data-path="${dataPath}" não bate com o link ${href}`);
        }
    }

    // Caminhos de arquivos precisam começar na raiz (a página pode estar em /pt/games/flag/).
    for (const m of html.matchAll(/<(?:link|script|img|source)\b[^>]*\s(?:src|href)\s*=\s*"([^"]*)"/gi)) {
        const value = m[1];
        if (value === '' || /^(https?:|data:|#|\/)/.test(value)) continue;
        fail(file, `caminho de arquivo relativo (quebra em /pt/, /es/, /zh/): ${value}`);
    }

    // Nenhuma chave de tradução solta no texto da página.
    for (const m of html.matchAll(/>([^<>]+)</g)) {
        const text = m[1].trim();
        if (englishKeys.has(text)) fail(file, `chave de tradução aparecendo como texto: ${text}`);
    }
    for (const m of html.matchAll(/\s(?:content|alt|title|aria-label|placeholder)="([^"]*)"/g)) {
        if (englishKeys.has(m[1].trim())) fail(file, `chave de tradução aparecendo em atributo: ${m[1]}`);
    }

    // Páginas de jogo: janela "Como jogar" (texto no HTML, no idioma da página), botão, sigla do idioma e descrição.
    const gameId = (base.match(/^\/games\/(\w+)\/$/) || [])[1];
    if (gameId) {
        const strip = (fragment) => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const dialogs = [...html.matchAll(/<dialog\b[^>]*\sid="help-dialog"[^>]*>([\s\S]*?)<\/dialog>/g)];
        if (dialogs.length !== 1) fail(file, `esperado 1 <dialog id="help-dialog">, encontrado ${dialogs.length}`);
        else {
            const dialog = dialogs[0][1];
            const title = (dialog.match(/<h2\s+id="help-title"[^>]*>([^<]*)<\/h2>/) || [])[1];
            const expectedTitle = helpDictionaries[lang.code][`${gameId}.help.title`];
            if (title !== expectedTitle) fail(file, `título da janela "Como jogar" é "${title}", esperado "${expectedTitle}"`);
            if (!/aria-labelledby="help-title"/.test(dialogs[0][0])) fail(file, 'o <dialog> precisa de aria-labelledby="help-title"');
            if (strip(dialog).length < (lang.code === 'zh' ? 250 : 600)) fail(file, 'texto da janela "Como jogar" curto demais (esperado o texto completo no HTML)');
            if ((dialog.match(/<h3\b/g) || []).length < 3) fail(file, 'a janela "Como jogar" deveria ter ao menos 3 subtítulos <h3>');
            if (!/data-help-close/.test(dialog)) fail(file, 'janela "Como jogar" sem botão de fechar (data-help-close)');
            const other = games.find((g) => g.id !== gameId);
            if (other && !dialog.includes(`href="${lang.prefix}${other.path}"`)) fail(file, `janela "Como jogar" sem link para ${lang.prefix}${other.path}`);
            if (!dialog.includes(`href="${lang.prefix}/"`)) fail(file, `janela "Como jogar" sem link para ${lang.prefix}/`);
        }
        const openers = (html.match(/<button\b[^>]*\sdata-help-open\b/g) || []).length;
        if (openers !== 1) fail(file, `esperado 1 botão data-help-open, encontrado ${openers}`);
        if (!/<script src="\/js\/help\.js" defer><\/script>/.test(html)) fail(file, 'falta <script src="/js/help.js" defer>');
        const code = (html.match(/<span class="lang-code" data-lang-code[^>]*>([^<]*)<\/span>/) || [])[1];
        if (code !== lang.short) fail(file, `sigla do idioma é "${code}", esperado "${lang.short}"`);
        const desc = (html.match(/<p class="game-desc"[^>]*>([^<]*)<\/p>/) || [])[1];
        if (!desc) fail(file, 'falta a descrição do jogo (<p class="game-desc">) sob o título');
        else if (desc !== helpDictionaries[lang.code][`${gameId}.lede`]) fail(file, `descrição do jogo diferente de ${gameId}.lede`);
    }
}

// ---- 3. Catálogo de jogos (js/games.js) ----------------------------------------------------------
const gamesFile = 'js/games.js';
if (fs.existsSync(path.join(ROOT, gamesFile))) {
    const source = read(gamesFile);
    const paths = [...source.matchAll(/^\s*path:\s*'([^']*)'/gm)].map((m) => m[1]);
    if (paths.length === 0) fail(gamesFile, 'nenhum "path:" encontrado');
    for (const p of paths) {
        if (!pages.has(p)) fail(gamesFile, `path "${p}" não é a URL canônica de nenhuma página`);
    }
}

// ---- 4. Sugestão de idioma cobre todos os idiomas ----------------------------------------------------
const hintSource = read('js/lang-hint.js');
for (const lang of LANGUAGES) {
    if (!new RegExp(`\\b${lang.code}:\\s*\\{\\s*link:`).test(hintSource)) fail('js/lang-hint.js', `falta o texto da sugestão para "${lang.code}"`);
}

// ---- 5. sitemap.xml e robots.txt -----------------------------------------------------------------------
const sitemapFile = 'sitemap.xml';
if (!fs.existsSync(path.join(ROOT, sitemapFile))) {
    fail(sitemapFile, 'não encontrado');
} else {
    const xml = read(sitemapFile);
    const seen = new Set();
    for (const block of xml.match(/<url>[\s\S]*?<\/url>/g) || []) {
        const loc = (block.match(/<loc>\s*([^<\s]+)\s*<\/loc>/) || [])[1];
        if (!loc) { fail(sitemapFile, 'entrada <url> sem <loc>'); continue; }
        if (seen.has(loc)) fail(sitemapFile, `URL repetida: ${loc}`);
        seen.add(loc);
        if (!loc.startsWith(SITE + '/') || !pages.has(loc.slice(SITE.length))) {
            fail(sitemapFile, `URL que não é canônica de nenhuma página: ${loc}`);
            continue;
        }
        const { base } = parsePath(loc.slice(SITE.length));
        const alts = new Map([...block.matchAll(/<xhtml:link\b[^>]*>/g)].map((m) => [attr(m[0], 'hreflang'), attr(m[0], 'href')]));
        for (const l of LANGUAGES) {
            if (alts.get(l.hreflang) !== SITE + l.prefix + base) fail(sitemapFile, `${loc}: alternativa "${l.hreflang}" errada ou ausente`);
        }
        if (!alts.has('x-default')) fail(sitemapFile, `${loc}: falta x-default`);
    }
    for (const pagePath of pages.keys()) {
        if (!seen.has(SITE + pagePath)) fail(sitemapFile, `falta ${SITE + pagePath}`);
    }
}

const robotsFile = 'robots.txt';
if (fs.existsSync(path.join(ROOT, robotsFile))) {
    const robots = read(robotsFile);
    const lines = [...robots.matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map((m) => m[1]);
    if (lines.length !== 1 || lines[0] !== SITE + '/sitemap.xml') {
        fail(robotsFile, `Sitemap deve ser ${SITE}/sitemap.xml (encontrado: ${lines.join(', ') || 'nenhum'})`);
    }
    if (/^\s*Disallow:\s*\/\s*$/im.test(robots)) fail(robotsFile, 'bloqueia o site inteiro (Disallow: /)');
}

// ---- 6. Endereços proibidos no código ------------------------------------------------------------------
for (const file of textFiles) {
    const text = read(file);
    if (!ALLOW_WWW.has(file) && /www\.ggeo\.io/i.test(text)) fail(file, 'menciona www.ggeo.io');
    if (/http:\/\/(www\.)?ggeo\.io/i.test(text)) fail(file, 'menciona http://ggeo.io (use https)');
    if (/ggeo\.io\/[^"'\s<)]*index\.html/i.test(text)) fail(file, 'menciona uma URL com index.html');
}

// ---- Resultado ---------------------------------------------------------------------------------------------
if (problems.length > 0) {
    console.error(`check-urls: ${problems.length} problema(s)\n`);
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
}
console.log(`check-urls: OK (${pages.size} páginas em ${LANGUAGES.length} idiomas)`);
