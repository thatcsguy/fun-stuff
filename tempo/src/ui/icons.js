// The abilities' pictures: assets/icons/<id>.webp (set D, Lit Steel, of art/icons), 256 px each. Each is drawn once into a bitmap of the very size it is shown at, while the title is up:
// it is made smaller with care once, and not every time its slot is painted (every frame on cooldown). A change of the window's size draws them again.
const SIZE = 52, BAR = 48, RIM = 12;   // px on the Esc page and in a slot of the ability bar, before the HUD's own scale; and how much of the picture (of 256) the bar leaves off on each side: its drawn frame, for the slot has an edge of its own
const URL_OF = (id) => new URL(`../../assets/icons/${id}.webp`, import.meta.url).href;

const pictures = new Map();            // id + kind -> { src, kind, url, imgs }
let px = 0, busy = Promise.resolve();

const draw = async (q, k) => {
  const size = Math.ceil((q.kind ? BAR : SIZE) * k), r = q.kind ? RIM : 0; await q.src.decode(); const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = size; g.imageSmoothingQuality = 'high'; g.drawImage(q.src, r, r, 256 - 2 * r, 256 - 2 * r, 0, 0, size, size);
  if (q.kind === 'wide') { const f = g.createLinearGradient(0, 0, size, 0); f.addColorStop(0, 'rgba(0, 0, 0, 0)'); f.addColorStop(0.4, '#000'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = f; g.fillRect(0, 0, size, size); }
  q.url = c.toDataURL('image/png'); await Promise.all(q.imgs.map((i) => { i.src = q.url; return i.decode(); }));
};

export const icons = {
  ready: false,
  /** A picture of an ability. kind: '' the whole of it, 'bar' without its frame, 'wide' that with its left side running out into nothing, for a slot wider than the picture. */
  img(id, kind = '') {
    const i = new Image(), k = `${id} ${kind}`; i.alt = ''; i.decoding = 'sync'; i.draggable = false; i.dataset.icon = id;
    if (!pictures.has(k)) { const src = new Image(); src.src = URL_OF(id); pictures.set(k, { src, kind, url: '', imgs: [] }); }
    const q = pictures.get(k); q.imgs.push(i); if (q.url) i.src = q.url; return i;
  },
  /** Draw them for a HUD of this scale. */
  fit(scale) {
    const k = scale * (window.devicePixelRatio || 1), size = Math.ceil(SIZE * k); if (size === px) return busy; px = size;
    busy = busy.then(() => Promise.all([...pictures.entries()].map(([id, q]) => draw(q, k).catch((e) => console.warn(`No picture for "${id}".`, e))))).then(() => { icons.ready = true; }); return busy;
  },
};
