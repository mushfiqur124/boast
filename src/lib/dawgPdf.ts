// Dawg of the Year: save the whole show as one PDF. The show steps through its slides with
// animations finished and sounds off; each slide is captured as an image and becomes a page.
// The libraries load only when someone asks for a PDF.

/** Long side of each page image, in px. Enough to read on a laptop, small enough to share. */
const PAGE_WIDTH = 1600;

export interface PdfExportOptions {
  root: HTMLElement;
  /** Slide indices to include, in order. */
  indices: number[];
  /** Show a slide and resolve once it has rendered. */
  goTo: (index: number) => Promise<void>;
  onProgress: (done: number, total: number) => void;
  /** Return true to stop early. */
  cancelled: () => boolean;
  filename: string;
  /** Nodes to leave out of the captures (the controls, the progress card). */
  skip: (node: HTMLElement) => boolean;
}

/** Wait until every image inside `root` has loaded (or failed). */
async function imagesReady(root: HTMLElement) {
  const imgs = [...root.querySelectorAll('img')].filter(img => !img.complete);
  await Promise.all(imgs.map(img => new Promise<void>(resolve => {
    img.addEventListener('load', () => resolve(), { once: true });
    img.addEventListener('error', () => resolve(), { once: true });
  })));
}

/**
 * SVG colours that come from CSS variables (the vote pie) don't survive the capture, so pin
 * each shape's computed fill and stroke onto the element first.
 */
function inlineSvgPaint(root: HTMLElement) {
  root.querySelectorAll<SVGElement>('svg *').forEach(el => {
    const cs = getComputedStyle(el);
    if (cs.fill && cs.fill !== 'none') el.style.fill = cs.fill;
    if (cs.stroke && cs.stroke !== 'none') el.style.stroke = cs.stroke;
  });
}

const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
const sleep = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));

/** Returns false when cancelled. */
export async function exportSlidesPdf(o: PdfExportOptions): Promise<boolean> {
  const [{ toJpeg, getFontEmbedCSS }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
  const w = o.root.clientWidth;
  const h = o.root.clientHeight;
  const pixelRatio = PAGE_WIDTH / w;
  const pdf = new jsPDF({ orientation: w >= h ? 'landscape' : 'portrait', unit: 'px', format: [w, h], hotfixes: ['px_scaling'], compress: true });
  const filter = (node: HTMLElement) => !(node instanceof HTMLElement && o.skip(node));
  // Fonts are embedded once and reused for every page.
  const fontEmbedCSS = await getFontEmbedCSS(o.root).catch(() => undefined);
  const background = getComputedStyle(o.root).backgroundColor || '#2a1060';

  for (let k = 0; k < o.indices.length; k++) {
    if (o.cancelled()) return false;
    await o.goTo(o.indices[k]);
    await frame();
    await frame();
    await imagesReady(o.root);
    await sleep(120);
    inlineSvgPaint(o.root);
    const data = await toJpeg(o.root, { pixelRatio, quality: 0.86, filter, fontEmbedCSS, backgroundColor: background, cacheBust: false });
    if (k > 0) pdf.addPage([w, h], w >= h ? 'landscape' : 'portrait');
    pdf.addImage(data, 'JPEG', 0, 0, w, h, undefined, 'FAST');
    o.onProgress(k + 1, o.indices.length);
  }
  if (o.cancelled()) return false;
  pdf.save(o.filename);
  return true;
}
