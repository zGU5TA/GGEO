/*
 * GGEO — idiomas (internacionalização).
 *
 * Os textos de cada idioma ficam em i18n/<codigo>.json, num formato simples:
 *     { "chave.do.texto": "Texto traduzido, com {parametros}." }
 * O português (i18n/pt.json) é a referência: se uma chave faltar em outro
 * idioma, aparece o texto em português.
 *
 * No HTML, marque o elemento com a chave:
 *     <h2 data-i18n="home.aboutTitle">Sobre a GGEO</h2>
 *     <input data-i18n-attr="placeholder:flag.placeholder; aria-label:flag.placeholder">
 * O texto escrito em templates/*.html é o PORTUGUÊS de referência. O
 * tools/build.mjs gera, a partir dele, o HTML de cada idioma já traduzido (é o
 * que o Google e quem está sem JavaScript recebem). Aqui no navegador, estas
 * funções só cuidam do que muda DEPOIS: a troca de idioma pelo seletor e os
 * textos montados em JavaScript.
 *
 * No JavaScript:
 *     t('flag.correct', { name: 'Brasil' })   // texto traduzido com parâmetros
 *     setText(elemento, 'flag.next')           // coloca o texto e acompanha trocas de idioma
 *     onLangChange(() => ...)                  // refaça aqui o que foi montado em JS
 *
 * Precisa de js/lang.js carregado antes, no <head> (ele lê o idioma da URL).
 *
 * Regra de ouro: um texto que NÃO foi encontrado nunca aparece na tela como
 * chave ("games.flag.name"). No HTML, o texto já gerado continua como está; no
 * JavaScript, t() devolve a chave só para o erro ficar visível a quem desenvolve.
 */

const boot = window.GGEO_LANG;
if (!boot) {
    throw new Error('js/lang.js precisa ser carregado no <head> antes de js/i18n.js');
}

export const LANGUAGES = boot.languages;
export const DEFAULT_LANG = boot.default;

let currentLang = boot.current;
let dictionary = {};
let fallbackDictionary = {};

const dictionaryCache = new Map();
const listeners = new Set();

export function getLang() {
    return currentLang;
}

export function langTag(code = currentLang) {
    const language = LANGUAGES.find(l => l.code === code);
    return language ? language.tag : code;
}

/** Carrega (uma vez só) o dicionário de um idioma. */
function loadDictionary(code) {
    if (!dictionaryCache.has(code)) {
        const url = new URL(`../i18n/${code}.json`, import.meta.url);
        const request = fetch(url).then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status} em i18n/${code}.json`);
            return response.json();
        });
        // Se falhar, esquece o resultado para uma próxima tentativa poder funcionar.
        request.catch(() => dictionaryCache.delete(code));
        dictionaryCache.set(code, request);
    }
    return dictionaryCache.get(code);
}

/** Texto bruto de uma chave (idioma atual, depois o de referência) ou undefined. */
function lookup(key) {
    const text = dictionary[key];
    return text !== undefined ? text : fallbackDictionary[key];
}

/** Texto traduzido. Se a chave não existir em lugar nenhum, devolve a própria chave. */
export function t(key, params) {
    let text = lookup(key);
    if (text === undefined) return key;
    if (params) {
        text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? params[name] : match));
    }
    return text;
}

/**
 * Coloca um texto traduzido (SEM parâmetros) num elemento e o marca para ser
 * traduzido de novo quando o idioma mudar.
 */
export function setText(element, key) {
    element.dataset.i18n = key;
    element.textContent = t(key);
}

/** Traduz tudo que estiver marcado com data-i18n / data-i18n-attr dentro de `root`. */
export function applyTranslations(root = document) {
    // Chave sem texto: deixa o que já está no HTML (nunca escreve a chave na página).
    for (const element of root.querySelectorAll('[data-i18n]')) {
        const text = lookup(element.dataset.i18n);
        if (text !== undefined) element.textContent = text;
    }
    for (const element of root.querySelectorAll('[data-i18n-attr]')) {
        for (const pair of element.dataset.i18nAttr.split(';')) {
            const [attribute, key] = pair.split(':').map(part => part.trim());
            const text = key ? lookup(key) : undefined;
            if (attribute && text !== undefined) element.setAttribute(attribute, text);
        }
    }
}

/** O botão de tema muda de função (claro <-> escuro), então o rótulo depende do tema atual. */
function updateThemeLabels() {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const label = t(isLight ? 'theme.toDark' : 'theme.toLight');
    for (const button of document.querySelectorAll('[data-theme-toggle]')) {
        button.setAttribute('aria-label', label);
        button.setAttribute('title', label);
    }
}

/** Endereço de uma página (caminho sem prefixo, ex.: /games/flag/) no idioma atual. */
export function localPath(basePath, code = currentLang) {
    return boot.pathFor(code, basePath);
}

/**
 * Os links entre páginas do site vêm do HTML já no idioma da página e guardam o
 * caminho sem prefixo em data-path. Ao trocar o idioma, apontam para o novo.
 */
function updateLinks() {
    for (const link of document.querySelectorAll('a[data-path]')) {
        link.setAttribute('href', localPath(link.dataset.path));
    }
}

/** Atualiza o que não é texto simples: <html lang>, seletores de idioma, links e botão de tema. */
function updateDocument() {
    document.documentElement.setAttribute('lang', langTag());
    updateLinks();
    for (const select of document.querySelectorAll('[data-lang-select]')) {
        if (select.options.length === 0) {
            for (const language of LANGUAGES) {
                const option = document.createElement('option');
                option.value = language.code;
                option.lang = language.tag; // leitores de tela leem cada nome na pronúncia certa
                option.textContent = language.name;
                select.append(option);
            }
        }
        select.value = currentLang;
    }
    // Seletor compacto dos jogos: a sigla (PT, EN...) acompanha o idioma atual.
    const language = LANGUAGES.find(l => l.code === currentLang);
    for (const label of document.querySelectorAll('[data-lang-code]')) {
        label.textContent = (language && language.short) || currentLang.toUpperCase();
    }
    updateThemeLabels();
}

document.addEventListener('ggeo:themechange', updateThemeLabels);

/**
 * Troca o idioma. Devolve true se deu certo.
 * `persist: false` é usado na carga inicial (a escolha só é salva quando a
 * pessoa mexe no seletor).
 */
export async function setLang(code, { persist = true } = {}) {
    if (!LANGUAGES.some(l => l.code === code)) return false;
    try {
        const [next, fallback] = await Promise.all([
            loadDictionary(code),
            loadDictionary(DEFAULT_LANG),
        ]);
        dictionary = next;
        fallbackDictionary = fallback;
    } catch (error) {
        console.error('Não foi possível carregar o idioma:', code, error);
        updateDocument(); // devolve o seletor ao idioma que continua valendo
        return false;
    }

    currentLang = code;
    if (persist) {
        try { localStorage.setItem(boot.storageKey, code); } catch (error) { /* sem persistência */ }
    }
    applyTranslations();
    updateDocument();
    if (persist) {
        // A troca é feita no lugar (o jogo em andamento não se perde). O endereço
        // acompanha o idioma: se a página for recarregada ou compartilhada, vem
        // a versão certa. replaceState não cria entrada no histórico.
        try {
            history.replaceState(history.state, '', localPath(boot.basePath) + location.search + location.hash);
        } catch (error) { /* sem histórico: o endereço fica como está */ }
    }
    for (const callback of listeners) callback(code);
    return true;
}

/** Registra uma função a ser chamada sempre que o idioma mudar. */
export function onLangChange(callback) {
    listeners.add(callback);
}

/**
 * Chame uma vez por página, antes de montar qualquer texto em JavaScript:
 *     await initI18n();
 * Carrega o idioma, traduz a página e liga os seletores `[data-lang-select]`.
 */
export async function initI18n() {
    document.addEventListener('change', event => {
        if (event.target.matches && event.target.matches('[data-lang-select]')) {
            setLang(event.target.value);
        }
    });

    // O HTML já veio no idioma da URL; aqui só se carregam os textos usados pelo
    // JavaScript. Se falhar, tenta mais uma vez e, persistindo, deixa o HTML como
    // está (trocar para outro idioma só deixaria a página misturada).
    let ok = await setLang(currentLang, { persist: false });
    if (!ok) {
        await new Promise(resolve => setTimeout(resolve, 800));
        ok = await setLang(currentLang, { persist: false });
    }
    if (!ok) updateDocument();
}
