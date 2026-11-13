/**
 * La table du Bistrot, peinte une fois.
 *
 * Tout est fabriqué ici, sans image téléchargée : des bruits `feTurbulence`
 * rendus en tuiles, puis du dessin canvas — lames de chêne ciré, tapis de
 * belote publicitaire en caoutchouc floqué bordeaux, imprimé puis usé, trace
 * de verre, verre de rouge.
 *
 * Trois cartes sortent de la même peinture :
 * - `a`, l'albédo : la couleur de la matière, sans lumière ;
 * - `h`, le relief : clair = haut (joints du bois, bord du tapis) ;
 * - `s`, la brillance : la cire du chêne brille, le caoutchouc floqué non.
 *
 * Aux paliers bas et moyen, seule l'albédo est peinte, et la lumière de la
 * lampe y est cuite (`cuireLumiere`). Au palier haut, les trois partent au
 * shader (`table-gl.ts`), qui éclaire le relief en direct.
 */

import type { Point, Rect } from './scene.js';

export interface Geometrie {
  W: number;
  H: number;
  /** Téléphone : moins de détails, tapis plus serré. */
  mob: boolean;
  tapis: Rect;
  lampe: Point;
  /** Facteur de taille de la scène (hauteur / 900, borné). */
  k: number;
}

export interface Calques {
  a: CanvasRenderingContext2D;
  h: CanvasRenderingContext2D | null;
  s: CanvasRenderingContext2D | null;
}

/** La lumière de la suspension : ampoule à filament, 2 700 K. */
export const LUMIERE = {
  couleur: [1.12, 0.84, 0.56] as const,
  ambiante: [0.075, 0.06, 0.05] as const,
  couleurSiege: [0.4, 0.27, 0.15] as const,
  hauteurSiege: 150,
  hauteur: 520,
  relief: 5.5,
  brillance: 38,
  speculaire: 0.9,
  echelleGl: 0.75,
  chute: (W: number, H: number) => Math.max(W, H) * 0.36,
};

/* Enseignes dessinées à la main, centrées sur 0,0, environ 16 × 18. */
function cercle(x: number, y: number, r: number): string {
  return `M${x - r},${y} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0Z`;
}
export const ENSEIGNES: Record<'S' | 'H' | 'D' | 'C', string> = {
  H: 'M0,-3.2 C-1.2,-7.6 -8.2,-7.4 -8.2,-2.2 C-8.2,2.8 -3.4,5.6 0,9.2 C3.4,5.6 8.2,2.8 8.2,-2.2 C8.2,-7.4 1.2,-7.6 0,-3.2Z',
  D: 'M0,-9.4 Q3.1,-4.4 7,0 Q3.1,4.4 0,9.4 Q-3.1,4.4 -7,0 Q-3.1,-4.4 0,-9.4Z',
  S: 'M0,-9.4 C-2.6,-5.4 -8.2,-2.6 -8.2,1.8 C-8.2,6 -3.6,7 -1.1,4.2 L-2.6,9.4 L2.6,9.4 L1.1,4.2 C3.6,7 8.2,6 8.2,1.8 C8.2,-2.6 2.6,-5.4 0,-9.4Z',
  C: cercle(0, -4.6, 4.3) + cercle(-4.7, 1.4, 4.3) + cercle(4.7, 1.4, 4.3) + 'M-1.1,1.5 L-2.8,9.4 L2.8,9.4 L1.1,1.5Z',
};

/* ── Outils ─────────────────────────────────────────────────────────────── */

interface Bruit {
  fx: number;
  fy?: number;
  oct?: number;
  seed?: number;
  w?: number;
  h?: number;
}

const bruits = new Map<string, Promise<HTMLCanvasElement>>();

/** Une tuile de bruit fractal, raccordée sur ses bords, rendue une fois. */
export function bruit(o: Bruit): Promise<HTMLCanvasElement> {
  const cle = JSON.stringify(o);
  const deja = bruits.get(cle);
  if (deja) return deja;
  const w = o.w ?? 256;
  const h = o.h ?? 256;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${o.fx} ${o.fy ?? o.fx}" numOctaves="${o.oct ?? 3}" seed="${o.seed ?? 1}" stitchTiles="stitch"/><feColorMatrix values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1"/></filter><rect width="100%" height="100%" filter="url(#f)"/></svg>`;
  const promesse = new Promise<HTMLCanvasElement>((resolve) => {
    const img = new Image();
    const fini = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      try {
        c.getContext('2d')?.drawImage(img, 0, 0);
      } catch {
        // Une tuile vide vaut mieux qu'une table qui ne s'affiche pas.
      }
      resolve(c);
    };
    img.onload = fini;
    img.onerror = fini;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
  bruits.set(cle, promesse);
  return promesse;
}

/** Le même bruit, en masque alpha entre deux seuils : l'usure du tapis. */
async function bruitAlpha(o: Bruit, bas: number, haut: number): Promise<HTMLCanvasElement> {
  const src = await bruit(o);
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const x = c.getContext('2d');
  if (!x) return c;
  x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = d.data[i]! / 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 0;
    d.data[i + 3] = Math.max(0, Math.min(255, ((v - bas) / (haut - bas)) * 255));
  }
  x.putImageData(d, 0, 0);
  return c;
}

/** Générateur pseudo-aléatoire déterministe : la même table à chaque visite. */
export function hasard(graine: number): () => number {
  let s = graine >>> 0 || 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function arrondi(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function calque(w: number, h: number, echelle: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * echelle));
  c.height = Math.max(1, Math.round(h * echelle));
  const x = c.getContext('2d')!;
  x.scale(echelle, echelle);
  return [c, x];
}

function motif(
  c: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  dx = 0,
  dy = 0,
  sx = 1,
  sy = 1,
): CanvasPattern | string {
  const p = c.createPattern(img, 'repeat');
  if (!p) return 'transparent';
  p.setTransform(new DOMMatrix().translate(dx, dy).scale(sx, sy));
  return p;
}

/* ── La peinture ────────────────────────────────────────────────────────── */

export async function peindre({ a, h, s }: Calques, G: Geometrie): Promise<void> {
  const { W, H, mob, k } = G;
  const r = hasard(7);
  const echelle = a.getTransform().a;
  const [veine, fin, nuages, usure] = await Promise.all([
    bruit({ fx: 0.0035, fy: 0.085, oct: 4, seed: 3, w: 512, h: 512 }),
    bruit({ fx: 0.8, oct: 2, seed: 8 }),
    bruit({ fx: 0.011, oct: 3, seed: 11, w: 512, h: 512 }),
    bruitAlpha({ fx: 0.3, oct: 3, seed: 21 }, 0.68, 0.86),
  ]);

  // Le chêne ciré : des lames horizontales, chacune son ton et sa veine.
  a.fillStyle = '#5b3a22';
  a.fillRect(0, 0, W, H);
  if (h) {
    h.fillStyle = '#5c5c5c';
    h.fillRect(0, 0, W, H);
  }
  if (s) {
    s.fillStyle = '#5a5a5a';
    s.fillRect(0, 0, W, H);
  }
  const lame = mob ? 96 : Math.round(150 * k);
  for (let y = -((H / 2) % lame); y < H; y += lame) {
    const dx = r() * 600;
    const dy = r() * 600;
    const sombre = r() > 0.5;
    a.fillStyle = sombre ? `rgba(38,22,10,${0.1 + r() * 0.2})` : `rgba(125,84,48,${0.08 + r() * 0.16})`;
    a.fillRect(0, y, W, lame);
    a.save();
    a.globalCompositeOperation = 'overlay';
    a.globalAlpha = 0.8;
    a.fillStyle = motif(a, veine, dx, dy, 1, 1.2);
    a.fillRect(0, y, W, lame);
    a.restore();
    if (h) {
      h.save();
      h.globalAlpha = 0.6;
      h.fillStyle = motif(h, veine, dx, dy, 1, 1.2);
      h.fillRect(0, y, W, lame);
      h.restore();
    }
    if (s) {
      s.save();
      s.globalAlpha = 0.45;
      s.fillStyle = motif(s, veine, dx, dy, 1, 1.2);
      s.fillRect(0, y, W, lame);
      s.restore();
    }
    // Le joint entre deux lames, et un about de lame au hasard.
    a.fillStyle = 'rgba(20,11,5,.9)';
    a.fillRect(0, y - 1.5, W, 3);
    const jx = r() * W;
    a.fillRect(jx, y, 2.5, lame);
    if (h) {
      h.fillStyle = '#111';
      h.fillRect(0, y - 2.5, W, 5);
      h.fillRect(jx - 1, y, 4, lame);
    }
    if (s) {
      s.fillStyle = '#000';
      s.fillRect(0, y - 2, W, 4);
    }
  }
  a.save();
  a.globalCompositeOperation = 'multiply';
  a.globalAlpha = 0.35;
  a.fillStyle = motif(a, nuages);
  a.fillRect(0, 0, W, H);
  a.restore();
  if (s) {
    s.save();
    s.globalCompositeOperation = 'multiply';
    s.globalAlpha = 0.6;
    s.fillStyle = motif(s, nuages, 40, 90);
    s.fillRect(0, 0, W, H);
    s.restore();
  }

  // Une trace de verre sur le bois, à côté de l'ardoise.
  if (!mob) {
    a.save();
    a.strokeStyle = 'rgba(70,14,20,.32)';
    a.lineWidth = 3;
    a.beginPath();
    a.arc(W * 0.17, H * 0.4, 31 * k, 0.3, 4.6);
    a.stroke();
    a.lineWidth = 1.4;
    a.beginPath();
    a.arc(W * 0.17 + 4, H * 0.4 + 2, 29 * k, 4.9, 6.1);
    a.stroke();
    a.restore();
  }

  // Le tapis de belote : caoutchouc floqué bordeaux, imprimé, usé.
  const m = G.tapis;
  const R = mob ? 16 : 26 * k;
  a.save();
  a.shadowColor = 'rgba(0,0,0,.6)';
  a.shadowBlur = 16;
  a.shadowOffsetY = 5;
  arrondi(a, m.x, m.y, m.w, m.h, R);
  a.fillStyle = '#5e1c21';
  a.fill();
  a.restore();
  a.save();
  arrondi(a, m.x, m.y, m.w, m.h, R);
  a.clip();
  a.globalCompositeOperation = 'overlay';
  a.globalAlpha = 0.38;
  a.fillStyle = motif(a, fin, 0, 0, 0.6, 0.6);
  a.fillRect(m.x, m.y, m.w, m.h);
  a.globalCompositeOperation = 'multiply';
  a.globalAlpha = 0.3;
  a.fillStyle = motif(a, nuages, 200, 0);
  a.fillRect(m.x, m.y, m.w, m.h);
  a.restore();
  if (h) {
    h.save();
    h.filter = 'blur(2px)';
    arrondi(h, m.x, m.y, m.w, m.h, R);
    h.fillStyle = '#8c8c8c';
    h.fill();
    h.restore();
    h.save();
    arrondi(h, m.x, m.y, m.w, m.h, R);
    h.clip();
    h.globalAlpha = 0.55;
    h.fillStyle = motif(h, fin, 0, 0, 0.6, 0.6);
    h.fillRect(m.x, m.y, m.w, m.h);
    h.restore();
  }
  if (s) {
    s.save();
    arrondi(s, m.x, m.y, m.w, m.h, R);
    s.fillStyle = '#0a0a0a';
    s.fill();
    s.restore();
  }

  // L'impression, dans un calque à part pour pouvoir l'user.
  const [pc, p] = calque(W, H, echelle);
  // Rien de l'impression ne sort du tapis : un lettrage plus long que le bord
  // s'imprimait sur le bois, comme un second tapis fantôme autour du premier.
  arrondi(p, m.x, m.y, m.w, m.h, R);
  p.clip();
  const encre = '#e9d9b4';
  const marge = (mob ? 10 : 16) * k;
  p.strokeStyle = encre;
  p.lineWidth = 2.2;
  arrondi(p, m.x + marge, m.y + marge, m.w - 2 * marge, m.h - 2 * marge, Math.max(2, R - 6));
  p.stroke();
  p.lineWidth = 1;
  arrondi(p, m.x + marge + 5, m.y + marge + 5, m.w - 2 * marge - 10, m.h - 2 * marge - 10, Math.max(2, R - 9));
  p.stroke();
  const corps = (mob ? 13 : 22) * k;
  p.fillStyle = encre;
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.font = `${corps}px Ultra, Georgia, serif`;
  (p as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = mob ? '2px' : `${4 * k}px`;
  const ty = marge + 5 + corps * 0.95;
  p.fillText('BELOTOM', m.x + m.w / 2, m.y + ty);
  p.save();
  p.translate(m.x + m.w / 2, m.y + m.h - ty);
  p.rotate(Math.PI);
  p.font = `${corps * 0.72}px Ultra, Georgia, serif`;
  p.fillText(mob || m.w < 620 ? 'GENTIANE DU PÈRE TOM' : 'GENTIANE DU PÈRE TOM · À L’EAU OU SEC', 0, 0);
  p.restore();
  if (!mob && m.h > 380) {
    // Le long des petits côtés, entre les deux coins : la ligne se resserre
    // pour tenir, et disparaît plutôt que de déborder.
    const place = m.h - 2 * (marge + 48 * k);
    p.font = `${corps * 0.62}px Ultra, Georgia, serif`;
    const long = p.measureText('BELOTE · REBELOTE · DIX DE DER').width;
    const reduction = long > 0 ? Math.min(1, place / long) : 1;
    if (reduction >= 0.72) {
      for (const cote of [-1, 1]) {
        p.save();
        p.translate(m.x + (cote < 0 ? ty : m.w - ty), m.y + m.h / 2);
        p.rotate((cote * Math.PI) / 2);
        p.scale(reduction, reduction);
        p.fillText('BELOTE · REBELOTE · DIX DE DER', 0, 0);
        p.restore();
      }
    }
  }
  const coins: Array<['S' | 'H' | 'D' | 'C', number, number]> = [
    ['H', 1, 1],
    ['S', -1, 1],
    ['D', -1, -1],
    ['C', 1, -1],
  ];
  const kc = (mob ? 0.8 : 1.15) * k;
  coins.forEach(([e, sx, sy], i) => {
    const cx = sx > 0 ? m.x + marge + 22 * k : m.x + m.w - marge - 22 * k;
    const cy = sy > 0 ? m.y + marge + 22 * k : m.y + m.h - marge - 22 * k;
    p.save();
    p.translate(cx, cy);
    p.scale(kc, kc);
    p.fillStyle = i % 2 ? encre : '#d9a441';
    p.fill(new Path2D(ENSEIGNES[e]));
    p.restore();
  });
  // L'ellipse en pointillés où l'on pose le pli.
  p.save();
  p.strokeStyle = 'rgba(233,217,180,.5)';
  p.lineWidth = 1.2;
  p.setLineDash([2, 6]);
  p.beginPath();
  p.ellipse(m.x + m.w / 2, m.y + m.h / 2, m.w * 0.36, m.h * 0.4, 0, 0, Math.PI * 2);
  p.stroke();
  p.restore();
  p.globalCompositeOperation = 'destination-out';
  p.fillStyle = motif(p, usure);
  p.fillRect(0, 0, W, H);
  a.save();
  a.globalAlpha = 0.9;
  a.drawImage(pc, 0, 0, W, H);
  a.restore();

  // Le verre de rouge, posé hors du tapis, là où rien ne se joue.
  const libre = (W - (m.x + m.w)) / 2;
  if (!mob && W >= 1500 && libre > 120) {
    const g = { x: W - Math.max(90 * k, libre * 0.42), y: H * 0.69, r: 36 * k };
    verre(a, h, s, g, G.lampe);
  }
}

function verre(
  a: CanvasRenderingContext2D,
  h: CanvasRenderingContext2D | null,
  s: CanvasRenderingContext2D | null,
  g: { x: number; y: number; r: number },
  lampe: Point,
): void {
  const vx = g.x - lampe.x;
  const vy = g.y - lampe.y;
  const vl = Math.hypot(vx, vy) || 1;
  const ux = vx / vl;
  const uy = vy / vl;
  // L'ombre portée, à l'opposé de la lampe, et la tache rouge du vin.
  a.save();
  a.filter = 'blur(7px)';
  a.fillStyle = 'rgba(12,5,2,.5)';
  a.beginPath();
  a.ellipse(g.x + ux * g.r * 0.55, g.y + uy * g.r * 0.55, g.r * 1.08, g.r * 1.02, Math.atan2(uy, ux), 0, Math.PI * 2);
  a.fill();
  a.restore();
  a.save();
  a.globalCompositeOperation = 'screen';
  const cx = g.x + ux * g.r * 1.05;
  const cy = g.y + uy * g.r * 1.05;
  const cg = a.createRadialGradient(cx, cy, 0, cx, cy, g.r * 0.9);
  cg.addColorStop(0, 'rgba(190,40,48,.42)');
  cg.addColorStop(1, 'rgba(190,40,48,0)');
  a.fillStyle = cg;
  a.fillRect(g.x - 3 * g.r, g.y - 3 * g.r, 6 * g.r, 6 * g.r);
  a.restore();
  a.save();
  a.beginPath();
  a.arc(g.x, g.y, g.r, 0, Math.PI * 2);
  a.fillStyle = 'rgba(255,240,220,.07)';
  a.fill();
  a.lineWidth = 2.5;
  a.strokeStyle = 'rgba(255,245,230,.3)';
  a.stroke();
  a.beginPath();
  a.arc(g.x, g.y, g.r * 0.68, 0, Math.PI * 2);
  a.fillStyle = '#3c0a10';
  a.fill();
  a.lineWidth = 3;
  a.strokeStyle = '#7a1620';
  a.stroke();
  const ang = Math.atan2(-uy, -ux);
  a.lineWidth = 2;
  a.strokeStyle = 'rgba(255,222,200,.55)';
  a.beginPath();
  a.arc(g.x, g.y, g.r * 0.6, ang - 0.6, ang + 0.6);
  a.stroke();
  a.lineWidth = 1.4;
  a.strokeStyle = 'rgba(255,250,240,.65)';
  a.beginPath();
  a.arc(g.x, g.y, g.r * 0.97, ang - 0.8, ang + 0.8);
  a.stroke();
  a.restore();
  if (h) {
    h.save();
    h.lineWidth = 4;
    h.strokeStyle = '#fff';
    h.beginPath();
    h.arc(g.x, g.y, g.r, 0, Math.PI * 2);
    h.stroke();
    h.restore();
  }
  if (s) {
    s.save();
    s.fillStyle = '#fff';
    s.beginPath();
    s.arc(g.x, g.y, g.r + 2, 0, Math.PI * 2);
    s.fill();
    s.restore();
  }
}

/**
 * La lumière de la lampe, cuite dans la table (paliers bas et moyen) : une
 * atténuation en `1 / (1 + (d/chute)²)` fois le cosinus d'incidence, posée en
 * multiplication sur l'albédo.
 */
export function cuireLumiere(x: CanvasRenderingContext2D, G: Geometrie): void {
  const { lampe, W, H } = G;
  const chute = LUMIERE.chute(W, H);
  const R = Math.hypot(W, H);
  const g = x.createRadialGradient(lampe.x, lampe.y, 0, lampe.x, lampe.y, R);
  for (let i = 0; i <= 12; i++) {
    const d = (R * i) / 12;
    const cos = LUMIERE.hauteur / Math.hypot(d, LUMIERE.hauteur);
    const at = (1 / (1 + (d / chute) ** 2)) * cos;
    const c = [0, 1, 2].map((j) =>
      Math.min(255, Math.round(255 * (LUMIERE.ambiante[j]! + LUMIERE.couleur[j]! * at))),
    );
    g.addColorStop(i / 12, `rgb(${c.join(',')})`);
  }
  x.save();
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.restore();
}

/** Une tuile de grain, fabriquée une fois : bruit blanc gris. */
export function tuileGrain(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const x = c.getContext('2d');
  if (!x) return '';
  const d = x.createImageData(160, 160);
  const r = hasard(99);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = (r() * 255) | 0;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  return c.toDataURL();
}
