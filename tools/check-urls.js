#!/usr/bin/env node
/*
 * GGEO — confere as URLs canônicas do site (Node 18+, sem dependências).
 *
 *     node tools/check-urls.js
 *
 * Termina com código 1 (e lista os problemas) se encontrar:
 *   - página sem <link rel="canonical"> ou com canonical diferente da própria URL;
 *   - og:url diferente do canonical;
 *   - link <a href> interno que não use a forma canônica (começando com "/" e
 *     terminando com "/"), ou que aponte para index.html, www ou http:;
 *   - caminho de jogo em js/games.js fora da forma canônica ou sem página;
 *   - sitemap.xml diferente do conjunto de páginas, ou com URL não canônica;
 *   - menção a www.ggeo.io ou http://ggeo.io no código (exceto onde é de propósito).
 *
 * A forma canônica é: https://ggeo.io + caminho, sem "www" e sem "index.html";
 * páginas de jogo terminam em "/". Veja docs/project-structure.md.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SITE = 'https://ggeo.io';
const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'docs', 'tools', 'vendor']);

// Arquivos onde citar "www.ggeo.io" é de propósito (a função que normaliza endereços).
const ALLOW_WWW = new Set(['js/share.js']);

const problems = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);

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

/** Caminho canônico de uma página: index.html -> "/", games/flag/index.html -> "/games/flag/". */
function canonicalPathOf(relFile) {
    const dir = relFile.replace(/(^|\/)index\.html$/, '$1');
    return '/' + dir;
}

// ---- 1. Descobrir páginas e arquivos de texto ------------------------------
const pages = new Map(); // caminho canônico -> arquivo relativo
const textFiles = [];
walk(ROOT, (file) => {
    const r = rel(file);
    if (/(^|\/)index\.html$/.test(r)) pages.set(canonicalPathOf(r), r);
    if (/\.(html|js|json|xml|txt)$/.test(r)) textFiles.push(r);
});

if (!pages.has('/')) fail('index.html', 'página inicial não encontrada');

// ---- 2. Cada página: canonical, og:url e links ------------------------------
function attr(tag, name) {
    const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i'));
    return m ? m[1] : null;
}

for (const [pagePath, file] of pages) {
    const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const expected = SITE + pagePath;

    const canonicals = [...html.matchAll(/<link\b[^>]*\brel\s*=\s*"canonical"[^>]*>/gi)].map((m) => attr(m[0], 'href'));
    if (canonicals.length !== 1) fail(file, `esperado 1 canonical, encontrado ${canonicals.length}`);
    else if (canonicals[0] !== expected) fail(file, `canonical é ${canonicals[0]}, esperado ${expected}`);

    const ogUrl = [...html.matchAll(/<meta\b[^>]*\bproperty\s*=\s*"og:url"[^>]*>/gi)].map((m) => attr(m[0], 'content'));
    if (ogUrl.length !== 1) fail(file, `esperado 1 og:url, encontrado ${ogUrl.length}`);
    else if (ogUrl[0] !== expected) fail(file, `og:url é ${ogUrl[0]}, esperado ${expected}`);

    for (const m of html.matchAll(/<meta\b[^>]*\b(?:property|name)\s*=\s*"(?:og|twitter):image"[^>]*>/gi)) {
        const url = attr(m[0], 'content');
        if (url && !url.startsWith(SITE + '/')) fail(file, `imagem de prévia fora de ${SITE}: ${url}`);
    }

    for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
        const href = attr(m[0], 'href');
        if (href === null || href.startsWith('#')) continue;
        if (/^(mailto:|tel:|javascript:)/i.test(href)) continue;
        if (/^https?:\/\//i.test(href)) {
            if (href.startsWith(SITE) || /^https?:\/\/(www\.)?ggeo\.io/i.test(href)) {
                const clean = href.split(/[?#]/)[0];
                if (!pages.has(clean.slice(SITE.length)) || !clean.startsWith(SITE + '/')) {
                    fail(file, `link para o próprio site fora da forma canônica: ${href}`);
                }
            }
            continue; // links externos não são nossa conta
        }
        const target = href.split(/[?#]/)[0];
        if (!target.startsWith('/')) fail(file, `link interno deve começar com "/": ${href}`);
        else if (/index\.html$/.test(target)) fail(file, `link usa index.html: ${href}`);
        else if (!pages.has(target)) fail(file, `link para página que não existe (ou sem "/" no fim): ${href}`);
    }
}

// ---- 3. Catálogo de jogos (js/games.js) -------------------------------------
const gamesFile = 'js/games.js';
if (fs.existsSync(path.join(ROOT, gamesFile))) {
    const source = fs.readFileSync(path.join(ROOT, gamesFile), 'utf8');
    const paths = [...source.matchAll(/^\s*path:\s*'([^']*)'/gm)].map((m) => m[1]);
    if (paths.length === 0) fail(gamesFile, 'nenhum "path:" encontrado');
    for (const p of paths) {
        if (!pages.has(p)) fail(gamesFile, `path "${p}" não é a URL canônica de nenhuma página`);
    }
}

// ---- 4. sitemap.xml e robots.txt --------------------------------------------
const sitemapFile = 'sitemap.xml';
if (!fs.existsSync(path.join(ROOT, sitemapFile))) {
    fail(sitemapFile, 'não encontrado');
} else {
    const xml = fs.readFileSync(path.join(ROOT, sitemapFile), 'utf8');
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    const seen = new Set();
    for (const loc of locs) {
        if (seen.has(loc)) fail(sitemapFile, `URL repetida: ${loc}`);
        seen.add(loc);
        if (!loc.startsWith(SITE + '/') || !pages.has(loc.slice(SITE.length))) {
            fail(sitemapFile, `URL que não é canônica de nenhuma página: ${loc}`);
        }
    }
    for (const pagePath of pages.keys()) {
        if (!seen.has(SITE + pagePath)) fail(sitemapFile, `falta ${SITE + pagePath}`);
    }
}

const robotsFile = 'robots.txt';
if (fs.existsSync(path.join(ROOT, robotsFile))) {
    const robots = fs.readFileSync(path.join(ROOT, robotsFile), 'utf8');
    const lines = [...robots.matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map((m) => m[1]);
    if (lines.length !== 1 || lines[0] !== SITE + '/sitemap.xml') {
        fail(robotsFile, `Sitemap deve ser ${SITE}/sitemap.xml (encontrado: ${lines.join(', ') || 'nenhum'})`);
    }
}

// ---- 5. Endereços proibidos no código ---------------------------------------
for (const file of textFiles) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (!ALLOW_WWW.has(file) && /www\.ggeo\.io/i.test(text)) fail(file, 'menciona www.ggeo.io');
    if (/http:\/\/(www\.)?ggeo\.io/i.test(text)) fail(file, 'menciona http://ggeo.io (use https)');
    if (/ggeo\.io\/[^"'\s<)]*index\.html/i.test(text)) fail(file, 'menciona uma URL com index.html');
}

// ---- Resultado --------------------------------------------------------------
if (problems.length > 0) {
    console.error(`check-urls: ${problems.length} problema(s)\n`);
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
}
console.log(`check-urls: OK (${pages.size} páginas: ${[...pages.keys()].join(', ')})`);
