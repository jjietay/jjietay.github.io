import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sheet = "/home/jj/Documents/Personal Projects/personal-website/.contact-sheet";
const selected = new Set(readFileSync(join(sheet, "selection.txt"), "utf8").split("\n").filter(Boolean));
for (const path of readFileSync(join(root, "photo-selection-additions.txt"), "utf8").split("\n").filter(Boolean)) selected.add(path);
const files = readFileSync(join(sheet, "list.txt"), "utf8").split("\n").filter(Boolean);
const items = files.filter(p => !selected.has(p.slice(2))).map(p => {
  const thumb = join(sheet, "thumbs", createHash("md5").update(p).digest("hex").slice(0, 16) + ".jpg");
  if (!existsSync(thumb)) throw new Error(`Missing thumbnail: ${p}`);
  const path = p.slice(2);
  return { path, group: path.slice(0, path.lastIndexOf("/")), url: pathToFileURL(thumb).href };
});
const data = JSON.stringify(items).replace(/</g, "\\u003c");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Photo selection</title>
<style>
*{box-sizing:border-box} body{margin:0;background:#f6f6f3;color:#111;font:15px/1.45 system-ui,sans-serif}
header{position:sticky;top:0;z-index:2;background:#f6f6f3;border-bottom:1px solid #111;padding:12px 20px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
header p{margin:0;flex:1 1 360px} button,select{font:inherit;color:inherit;background:#f6f6f3;border:1px solid #111;padding:8px;cursor:pointer} button:hover,button:focus-visible{background:#111;color:#fff}
main{max-width:1400px;margin:auto;padding:24px 20px} h1{margin:0} h2{font-size:18px;margin:30px 0 10px} .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:8px}
.photo{position:relative;padding:0;background:#151515;border:0;aspect-ratio:1;overflow:hidden}.photo img{width:100%;height:100%;object-fit:contain;display:block}.photo[aria-pressed=true]{outline:4px solid #111;outline-offset:-4px}.photo[aria-pressed=true]::after{content:'Selected';position:absolute;top:6px;left:6px;background:white;color:black;padding:3px 6px;font-size:12px}
dialog{width:min(700px,90vw)} textarea{width:100%;height:200px;margin:10px 0} .hint{color:#444} .photo:focus-visible{outline:4px solid #444;outline-offset:2px}
</style></head><body>
<header><p>Click the photos you want to add. <strong id="count">0</strong> selected. Your choices stay in this browser.</p><select id="jump" aria-label="Go to a photo set"></select><button id="show">Show selection</button><button id="download">Download selection</button><button id="clear">Clear</button></header>
<main><h1>Choose photos</h1><p class="hint">Photos already on Creative are excluded. Select any number of photos.</p><div id="groups"></div></main>
<dialog id="dialog"><p>Copy the list and paste it into the chat.</p><textarea id="selection" readonly></textarea><form method="dialog"><button>Close</button></form></dialog>
<script>
const items = ${data};
const key = 'jj-all-photo-picker-v1';
let stored = []; try { stored = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
const valid = new Set(items.map(item => item.path));
const selected = new Set(stored.filter(path => valid.has(path)));
const groups = new Map(); for (const item of items) { if (!groups.has(item.group)) groups.set(item.group, []); groups.get(item.group).push(item); }
const root = document.querySelector('#groups'), jump = document.querySelector('#jump');
for (const [group, list] of groups) {
 const section = document.createElement('section'); section.id = 'set-' + jump.options.length;
 const heading = document.createElement('h2'); heading.textContent = group + ' / ' + list.length + ' photos'; section.append(heading);
 const option = document.createElement('option'); option.value = section.id; option.textContent = group; jump.append(option);
 const grid = document.createElement('div'); grid.className = 'grid';
 for (const item of list) { const b = document.createElement('button'); b.type='button'; b.className='photo'; b.title=item.path; b.setAttribute('aria-label', item.path); b.setAttribute('aria-pressed', String(selected.has(item.path))); const img=document.createElement('img'); img.src=item.url; img.alt=''; img.loading='lazy'; b.append(img); b.addEventListener('click',()=>{ selected.has(item.path) ? selected.delete(item.path) : selected.add(item.path); b.setAttribute('aria-pressed', String(selected.has(item.path))); paint(); }); grid.append(b); }
 section.append(grid); root.append(section);
}
function paint(){ document.querySelector('#count').textContent=selected.size; try { localStorage.setItem(key,JSON.stringify([...selected])); } catch {} }
function contents(){ return items.filter(item=>selected.has(item.path)).map(item=>item.path).join('\\n'); }
jump.addEventListener('change',()=>document.getElementById(jump.value).scrollIntoView());
document.querySelector('#show').onclick=()=>{ document.querySelector('#selection').value=contents(); document.querySelector('#dialog').showModal(); };
document.querySelector('#download').onclick=()=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([contents()+'\\n'],{type:'text/plain'})); a.download='creative-photo-selection.txt'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); };
document.querySelector('#clear').onclick=()=>{ if(confirm('Clear all selections?')) { selected.clear(); document.querySelectorAll('.photo').forEach(b=>b.setAttribute('aria-pressed','false')); paint(); } };
paint();
</script></body></html>`;
writeFileSync(join(root, "photo-picker.html"), html);
console.log(`${items.length} client photos`);
