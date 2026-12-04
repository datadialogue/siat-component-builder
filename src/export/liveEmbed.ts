import { minifyScript } from './script';

export interface LiveEmbedOptions {
  componentId: string;
  projectId: string;
  version: number;
  name: string;
  /** Rendered AEM-safe HTML to include as immediate / offline fallback. */
  fallbackHtml?: string;
  /** Include the rendered HTML inline so the page works even if scripts or network fail. Default: true. */
  includeFallback?: boolean;
  /** Optional override for the Firestore REST endpoint (useful for emulators or tests). */
  endpointUrl?: string;
}

/**
 * Public Firestore REST URL for a published component document.
 * Works on both Firebase Spark (free) and Blaze plans with zero Cloud Functions.
 */
export function publishedDocUrl(projectId: string, componentId: string): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/published/${encodeURIComponent(componentId)}`;
}

/**
 * ES5 loader that fetches the latest pushed HTML for a saved component from Firestore
 * and hydrates any component runtime scripts inside it.
 */
const LIVE_LOADER_ES5 = `
(function(){
var boxes=document.querySelectorAll('[data-sfub-live]');
function runScripts(box){
var scripts=Array.prototype.slice.call(box.querySelectorAll('script'));
for(var i=0;i<scripts.length;i++){
var old=scripts[i];
var s=document.createElement('script');
s.text=old.textContent||'';
old.parentNode.replaceChild(s,old);
}
if(window.SFUB&&window.SFUB.boot)window.SFUB.boot();
}
function load(box){
if(box.sfubLive)return;
box.sfubLive=1;
var url=box.getAttribute('data-sfub-src');
var cur=parseInt(box.getAttribute('data-sfub-ver')||'0',10)||0;
if(!url||!window.XMLHttpRequest)return;
var xhr=new XMLHttpRequest();
xhr.open('GET',url,true);
xhr.onreadystatechange=function(){
if(xhr.readyState!==4||xhr.status<200||xhr.status>=300)return;
try{
var data=JSON.parse(xhr.responseText);
var fields=data&&data.fields;
var html=fields&&fields.html&&fields.html.stringValue;
var ver=parseInt((fields&&fields.version&&(fields.version.integerValue||fields.version.stringValue))||'0',10)||0;
if(!html)return;
if(ver>cur||!box.querySelector('[data-sfub]')){
box.innerHTML=html;
box.setAttribute('data-sfub-ver',String(ver));
box.removeAttribute('aria-busy');
runScripts(box);
}
}catch(e){}
};
xhr.send();
}
for(var i=0;i<boxes.length;i++)load(boxes[i]);
})();
`;

function escapeAttr(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Generates an AEM-safe live embed snippet that automatically pulls updates
 * whenever the saved component is pushed again from the SIAT Component Builder.
 */
export function buildLiveEmbedSnippet(opts: LiveEmbedOptions): string {
  const url = opts.endpointUrl || publishedDocUrl(opts.projectId, opts.componentId);
  const includeFallback = opts.includeFallback !== false;
  const fallback = includeFallback && opts.fallbackHtml
    ? opts.fallbackHtml.replace(/^<!--[\s\S]*?-->\s*/g, '').trim()
    : '';
  const initialVer = fallback ? opts.version : 0;
  const body = minifyScript(LIVE_LOADER_ES5);
  const safeName = opts.name.replace(/--/g, '-');
  const header = `<!-- ${safeName} (Live Embed · v${opts.version}) · SIAT Component Builder · updates automatically when pushed -->`;
  const inner = fallback
    ? `${fallback}\n<script>\n${body}\n</script>`
    : `<div style="padding:16px 0;font-family:November,Arial,sans-serif;font-size:14px;color:#54585a;">Loading ${escapeAttr(opts.name)}…</div>\n<script>\n${body}\n</script>`;
  const busy = fallback ? '' : ' aria-busy="true"';
  return `${header}\n<div data-sfub-live="${escapeAttr(opts.componentId)}" data-sfub-src="${escapeAttr(url)}" data-sfub-ver="${initialVer}"${busy} style="box-sizing:border-box;width:100%;margin:0;padding:0;">\n${inner}\n</div>`;
}
