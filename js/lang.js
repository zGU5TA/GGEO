/*
 * GGEO — idioma da página, ANTES dela ser desenhada.
 *
 * Este script é CLÁSSICO (não é módulo) e fica no <head>, antes de theme.js.
 * Ele só registra qual é o idioma em `window.GGEO_LANG`; quem carrega e aplica
 * os textos dinâmicos é js/i18n.js.
 *
 * O IDIOMA VEM DA URL. Cada idioma tem as suas próprias páginas, já geradas em
 * HTML pelo tools/build.mjs (veja docs/project-structure.md):
 *
 *     inglês (padrão do site)  /          /games/flag/
 *     português                /pt/       /pt/games/flag/
 *     espanhol                 /es/       /es/games/flag/
 *     mandarim                 /zh/       /zh/games/flag/
 *
 * Nada aqui redireciona a pessoa por causa do navegador ou de uma preferência
 * salva: isso deixaria o Google (e quem abre um link) numa página que não é a
 * que o endereço promete. A preferência só vira uma SUGESTÃO discreta
 * (js/lang-hint.js). A escolha no seletor continua sendo salva (localStorage).
 *
 * ---- COMO ADICIONAR UM IDIOMA ----
 *   1. Crie i18n/<codigo>.json (copie i18n/pt.json e traduza os valores).
 *   2. Acrescente uma linha na lista LANGUAGES abaixo (com o prefixo da URL).
 *   3. Rode `node tools/build.mjs` e envie os arquivos gerados.
 * Os nomes dos países já vêm do navegador em qualquer idioma; capitais traduzidas
 * vão em data/countries.json, no campo "capitals".
 *
 * ATENÇÃO: o tools/build.mjs lê a lista LANGUAGES deste arquivo (é a única fonte).
 * Mantenha cada item numa linha só, em JavaScript simples.
 */
(function () {
    var STORAGE_KEY = 'ggeo_lang';

    // Idioma de REFERÊNCIA dos textos e dos dados (data/countries.json está em
    // português). Não é o idioma padrão do site: esse é SITE_DEFAULT.
    var DEFAULT_LANG = 'pt';
    // Idioma da raiz do site (/) e do x-default do hreflang.
    var SITE_DEFAULT = 'en';

    // name:     como o idioma se chama NO PRÓPRIO idioma (aparece no seletor).
    // tag:      etiqueta BCP 47 usada em <html lang> e nos nomes de países.
    // prefix:   começo da URL das páginas deste idioma ('' = raiz).
    // hreflang: valor usado nos <link rel="alternate" hreflang> e no sitemap.
    // ogLocale: valor de og:locale.
    // short:    sigla mostrada no seletor compacto dos jogos (PT, EN, ES, 中文).
    var LANGUAGES = [
        { code: 'pt', name: 'Português', tag: 'pt-BR',   prefix: '/pt', hreflang: 'pt',      ogLocale: 'pt_BR', short: 'PT' },
        { code: 'en', name: 'English',   tag: 'en',      prefix: '',    hreflang: 'en',      ogLocale: 'en_US', short: 'EN' },
        { code: 'es', name: 'Español',   tag: 'es',      prefix: '/es', hreflang: 'es',      ogLocale: 'es_ES', short: 'ES' },
        { code: 'zh', name: '中文',      tag: 'zh-Hans', prefix: '/zh', hreflang: 'zh-Hans', ogLocale: 'zh_CN', short: '中文' }
    ];

    function find(code) {
        for (var i = 0; i < LANGUAGES.length; i++) {
            if (LANGUAGES[i].code === code) return LANGUAGES[i];
        }
        return null;
    }

    /** Idioma e caminho "sem prefixo" de um endereço: /pt/games/flag/ -> pt e /games/flag/. */
    function parsePath(pathname) {
        for (var i = 0; i < LANGUAGES.length; i++) {
            var prefix = LANGUAGES[i].prefix;
            if (prefix && (pathname === prefix || pathname.indexOf(prefix + '/') === 0)) {
                return { code: LANGUAGES[i].code, basePath: pathname.slice(prefix.length) || '/' };
            }
        }
        return { code: SITE_DEFAULT, basePath: pathname };
    }

    /** Endereço de uma página (caminho sem prefixo, ex.: /games/flag/) em um idioma. */
    function pathFor(code, basePath) {
        var language = find(code) || find(SITE_DEFAULT);
        return language.prefix + basePath;
    }

    function readStored() {
        try {
            var value = localStorage.getItem(STORAGE_KEY);
            return find(value) ? value : null;
        } catch (error) {
            return null; // localStorage bloqueado: segue sem lembrar a escolha
        }
    }

    function fromBrowser() {
        var preferred = navigator.languages && navigator.languages.length
            ? navigator.languages
            : [navigator.language];
        for (var i = 0; i < preferred.length; i++) {
            var base = String(preferred[i] || '').toLowerCase().split('-')[0];
            if (find(base)) return base;
        }
        return null;
    }

    var page = parsePath(location.pathname);
    document.documentElement.setAttribute('lang', find(page.code).tag);

    window.GGEO_LANG = {
        languages: LANGUAGES,
        default: DEFAULT_LANG,
        siteDefault: SITE_DEFAULT,
        storageKey: STORAGE_KEY,
        current: page.code,
        basePath: page.basePath,
        pathFor: pathFor,
        stored: readStored,
        fromBrowser: fromBrowser
    };
})();
