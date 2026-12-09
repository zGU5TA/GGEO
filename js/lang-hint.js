/*
 * GGEO — sugestão discreta de idioma.
 *
 * Cada idioma tem a sua URL, e a página NUNCA redireciona a pessoa sozinha. Se o
 * idioma que ela provavelmente prefere é outro (o que escolheu antes no seletor ou,
 * sem isso, o do navegador), aparece uma faixa pequena: "Ver em português".
 *
 *   - só aparece depois que a pessoa interage com a página (toque, tecla, rolagem
 *     ou mouse): assim não entra na versão que o Google desenha, não muda o
 *     layout e não atrapalha quem só quer jogar;
 *   - o "×" a dispensa e o navegador lembra (por idioma sugerido);
 *   - seguir o link conta como escolha: o idioma fica salvo, como no seletor.
 *
 * Script clássico, com `defer`; usa só window.GGEO_LANG (js/lang.js).
 */
(function () {
    var boot = window.GGEO_LANG;
    if (!boot) return;

    var DISMISS_KEY = 'ggeo_lang_hint_dismissed';

    // Texto no idioma SUGERIDO (a pessoa ainda não está nele) e rótulo do botão de fechar.
    var TEXT = {
        pt: { link: 'Ver em português', close: 'Fechar' },
        en: { link: 'View in English',  close: 'Close' },
        es: { link: 'Ver en español',   close: 'Cerrar' },
        zh: { link: '查看中文版',        close: '关闭' }
    };

    function read(key) {
        try { return localStorage.getItem(key); } catch (error) { return null; }
    }
    function write(key, value) {
        try { localStorage.setItem(key, value); } catch (error) { /* sem persistência */ }
    }
    function find(code) {
        for (var i = 0; i < boot.languages.length; i++) {
            if (boot.languages[i].code === code) return boot.languages[i];
        }
        return null;
    }

    var suggested = boot.stored() || boot.fromBrowser();
    if (!suggested || suggested === boot.current || !TEXT[suggested] || !find(suggested)) return;
    if (read(DISMISS_KEY) === suggested) return;

    var shown = false;
    var events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'];

    function stopListening() {
        for (var i = 0; i < events.length; i++) window.removeEventListener(events[i], show, true);
    }

    function show() {
        if (shown) return;
        shown = true;
        stopListening();

        var language = find(suggested);
        var box = document.createElement('div');
        box.className = 'lang-hint';
        box.setAttribute('role', 'region');
        box.setAttribute('lang', language.tag);
        box.setAttribute('aria-label', language.name);

        var link = document.createElement('a');
        link.textContent = TEXT[suggested].link;
        link.setAttribute('hreflang', language.hreflang);
        // Mantém o resto do endereço (?desafio=..., #âncora) ao mudar de idioma.
        link.href = boot.pathFor(suggested, boot.basePath) + location.search + location.hash;
        link.addEventListener('click', function () { write(boot.storageKey, suggested); });

        var close = document.createElement('button');
        close.type = 'button';
        close.textContent = '×';
        close.setAttribute('aria-label', TEXT[suggested].close);
        close.addEventListener('click', function () {
            write(DISMISS_KEY, suggested);
            box.remove();
        });

        box.append(link, close);
        document.body.append(box);
    }

    for (var i = 0; i < events.length; i++) {
        window.addEventListener(events[i], show, { capture: true, passive: true });
    }
})();
