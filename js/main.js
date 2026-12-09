/* Ponto de entrada da página inicial. */
import { games } from './games.js';
import { renderCatalog } from './catalog.js';
import { initI18n, onLangChange } from './i18n.js';

const catalog = document.getElementById('catalog');
const render = () => { if (catalog) renderCatalog(catalog, games); };

// Os cartões já vêm em HTML, no idioma da URL (tools/build.mjs). Não são refeitos
// na carga: se os textos não chegassem, trocariam o HTML bom por chaves soltas.
const prerendered = Boolean(catalog && catalog.querySelector('[data-game]'));

await initI18n();
if (!prerendered) render();
onLangChange(render); // ao trocar o idioma, refaz os cartões com textos e links novos
