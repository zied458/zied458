// Turns profile/avatar.jpg into a 40x40 grid of brightness values.
// Background pixels (touching the edge and close to the background colour) become null.
import { existsSync } from 'node:fs';
import sharp from 'sharp';

export const GRID = 40;

export async function photoGrid(file, crop) {
  if (!existsSync(file)) return { grid: placeholder(), placeholder: true };

  let img = sharp(file).rotate();
  if (crop) {
    // crop: { left, top, size } as fractions of the image (0..1)
    const meta = await img.metadata();
    const W = meta.autoOrient?.width ?? meta.width;
    const H = meta.autoOrient?.height ?? meta.height;
    const size = Math.round(Math.min(W, H) * crop.size);
    img = sharp(await img.toBuffer()).extract({
      left: Math.round(W * crop.left),
      top: Math.round(H * crop.top),
      width: Math.min(size, W - Math.round(W * crop.left)),
      height: Math.min(size, H - Math.round(H * crop.top)),
    });
  }
  const { data } = await img
    .resize(GRID, GRID, { fit: 'cover', position: crop ? 'centre' : sharp.strategy.attention })
    .flatten({ background: '#ffffff' })
    .greyscale()
    .normalise()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lum = Array.from(data, (v) => v / 255);
  // Background colour = median of the border pixels.
  const border = [];
  for (let i = 0; i < GRID; i++) border.push(lum[i], lum[(GRID - 1) * GRID + i], lum[i * GRID], lum[i * GRID + GRID - 1]);
  border.sort((a, b) => a - b);
  const bg = border[Math.floor(border.length / 2)];
  const tol = 0.1;

  // Flood fill from the edges over pixels close to the background colour.
  const isBg = new Array(GRID * GRID).fill(false);
  const stack = [];
  for (let i = 0; i < GRID; i++) stack.push([i, 0], [i, GRID - 1], [0, i], [GRID - 1, i]);
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
    const k = y * GRID + x;
    if (isBg[k] || Math.abs(lum[k] - bg) > tol) continue;
    isBg[k] = true;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return { grid: lum.map((v, k) => (isBg[k] ? null : v)), placeholder: false };
}

// No photo yet: a simple head-and-shoulders silhouette.
function placeholder() {
  const g = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const head = Math.hypot((x - 19.5) / 8.5, (y - 15) / 10) <= 1;
      const body = y >= 27 && Math.hypot((x - 19.5) / 16, (y - 40) / 12) <= 1;
      if (head) g.push(0.25 + 0.35 * Math.hypot((x - 17) / 9, (y - 12) / 10));
      else if (body) g.push(0.2 + (y - 27) / 40);
      else g.push(null);
    }
  }
  return g;
}
