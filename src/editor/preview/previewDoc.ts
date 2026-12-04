import shim from './clf4-shim.css?raw';
import bridge from './bridge.js?raw';

export const SFU_CSS_URL = 'https://www.sfu.ca/etc/designs/clf/clientlibs/clf4/default/css/default.min.css';

const EDITOR_CSS = `
html{overflow:auto!important}
body{padding:16px!important;background:#fff!important;min-height:100vh;box-sizing:border-box}
.main__content,.main__content--content,.page-content,.page-content__main{display:block!important;padding:0!important;margin:0!important;max-width:none!important;width:auto!important;grid-template-columns:none!important}
[data-sfub-path],[data-sfub-item]{cursor:pointer}
[data-sfub-edit="text"]:hover{outline:1px dashed rgba(11,120,230,.7);outline-offset:2px}
[data-sfub-selected]{outline:2px solid #0b78e6!important;outline-offset:2px}
[data-sfub-selected][data-sfub-edit="text"]{cursor:text}
[contenteditable]{outline:2px solid #0b78e6!important;outline-offset:2px;cursor:text!important;background:rgba(11,120,230,.08)}
[data-sfub-droptarget]{outline:3px dashed #0b78e6!important;outline-offset:-3px}
[draggable=true]{-webkit-user-drag:element}
`;

/** Page builder: SFU page chrome and section outlines (never exported). */
const PAGE_CSS = `
.pg-sfu{display:flex;align-items:center;gap:14px;margin:-16px -16px 0;padding:14px 24px;border-bottom:1px solid #e6e7e8;font:600 13px system-ui,sans-serif;color:#54585a;background:#fff}
.pg-sfu b{font:900 22px/1 Arial,sans-serif;color:#cc0633;letter-spacing:-.02em}
.pg-dept{margin:0 -16px 16px;background:#a6192e;color:#fff;padding:14px 24px;font:800 20px/1.2 November,Arial,sans-serif;font-stretch:83%}
[data-sfub-section]{position:relative;outline:2px dashed transparent;outline-offset:2px;transition:outline-color .15s;border-radius:2px}
[data-sfub-section][data-hover]{outline-color:rgba(11,120,230,.45)}
[data-sfub-section][data-active]{outline:2px solid rgba(11,120,230,.85)}
`;

/** The preview iframe document: SFU page wrappers + CLF4 CSS (shim or live) + bridge. */
export function previewDocument(liveCss: boolean, page = false): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${liveCss ? `<link rel="stylesheet" href="${SFU_CSS_URL}">` : `<style>${shim}</style>`}
<style>${EDITOR_CSS}${page ? PAGE_CSS : ''}</style></head>
<body>${page ? '<div class="pg-sfu"><b>SFU</b>SIMON FRASER UNIVERSITY</div><div class="pg-dept">School of Interactive Arts &amp; Technology</div><script>window.SFUB_PAGE=1</script>' : ''}<section class="main"><div class="main__content"><div class="main__content--content"><div class="page-content"><div class="page-content__main"><div class="html section"><div id="sfub-mount"></div></div></div></div></div></div></section>
<script>${bridge}</script></body></html>`;
}
