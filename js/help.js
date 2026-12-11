/*
 * GGEO — janela "Como jogar" dos jogos.
 *
 * O texto da janela é HTML de verdade, dentro de <dialog id="help-dialog">, gerado
 * por tools/build.mjs a partir dos templates (o Google e quem está sem JavaScript
 * recebem o conteúdo). Este script só abre e fecha a janela:
 *   - [data-help-open]  abre (showModal: fundo bloqueado, foco preso, Esc fecha);
 *   - [data-help-close] fecha; clicar no fundo escuro também fecha;
 *   - avisa o jogo com os eventos "ggeo:help-open" e "ggeo:help-close"
 *     (o Rush usa isso para parar o relógio enquanto a janela está aberta).
 * Sem suporte a <dialog> (navegador muito antigo), o botão "Como jogar" é escondido.
 */
(function () {
    var dialog = document.getElementById('help-dialog');
    var openers = document.querySelectorAll('[data-help-open]');
    if (!dialog) return;

    if (typeof dialog.showModal !== 'function') {
        for (var i = 0; i < openers.length; i++) openers[i].hidden = true;
        return;
    }

    function open() {
        if (dialog.open) return;
        dialog.showModal();
        document.dispatchEvent(new CustomEvent('ggeo:help-open'));
    }

    for (var j = 0; j < openers.length; j++) openers[j].addEventListener('click', open);

    dialog.addEventListener('click', function (event) {
        // Clique no fundo escuro: o alvo é o próprio <dialog> (o conteúdo ocupa todo o resto).
        if (event.target === dialog || (event.target.closest && event.target.closest('[data-help-close]'))) {
            dialog.close();
        }
    });

    // "close" dispara em qualquer forma de fechar (botão, fundo, Esc).
    dialog.addEventListener('close', function () {
        document.dispatchEvent(new CustomEvent('ggeo:help-close'));
    });
})();
