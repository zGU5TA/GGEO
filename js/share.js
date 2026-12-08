/*
 * GGEO — compartilhar resultado (Flag e Rotas).
 *
 * `copyText(texto)` copia para a área de transferência e devolve true/false.
 * `siteUrl()` é o endereço da página inicial, para fechar o texto compartilhado.
 */
export async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (error) {
        // sem permissão da área de transferência (ou página sem https): método antigo
        const box = document.createElement('textarea');
        box.value = text;
        box.setAttribute('readonly', '');
        box.style.position = 'fixed';
        box.style.opacity = '0';
        document.body.append(box);
        box.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
        box.remove();
        return ok;
    }
}

/**
 * Põe um endereço no formato canônico do site: https://ggeo.io, sem "www" e sem
 * "index.html" no fim. Só mexe em ggeo.io e www.ggeo.io; em localhost (testes)
 * ou em qualquer outro endereço, o link continua apontando para onde a página está.
 * Assim, mesmo quem abrir o jogo por um endereço antigo compartilha o link certo.
 */
function toCanonical(url) {
    if (url.hostname === 'www.ggeo.io' || url.hostname === 'ggeo.io') {
        url.protocol = 'https:';
        url.hostname = 'ggeo.io';
        url.port = '';
    }
    url.pathname = url.pathname.replace(/index\.html$/, '');
    return url;
}

/** Endereço da página inicial (dois níveis acima de games/<jogo>/). */
export function siteUrl() {
    return toCanonical(new URL('../../', location.href)).href;
}

/**
 * Link de desafio: a página atual (Flag ou Rotas) com os parâmetros dados, sem
 * nenhum outro. Tudo vai na própria URL; não existe servidor nem conta.
 */
export function challengeUrl(params) {
    const url = toCanonical(new URL(location.href));
    url.search = '';
    url.hash = '';
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    return url.href;
}
