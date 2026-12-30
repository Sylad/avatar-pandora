// Contrastes mesurés en pixels sur la page rendue (sortis de e2e-dist.mjs par L90).
// Plusieurs textes d'un même état se lisent dans les MÊMES captures (liste de sélecteurs) : une capture par
// texte coûtait l'essentiel des tests de contraste.

const outer = (box, margin = 0) => {
  const x = Math.max(0, Math.floor(box.x - margin));
  const y = Math.max(0, Math.floor(box.y - margin));
  return { x, y, width: Math.ceil(box.x + box.width + margin) - x, height: Math.ceil(box.y + box.height + margin) - y };
};
// Plus petit cadre qui contient tous les autres.
const union = (clips) => {
  const x = Math.min(...clips.map((c) => c.x));
  const y = Math.min(...clips.map((c) => c.y));
  return { x, y, width: Math.max(...clips.map((c) => c.x + c.width)) - x, height: Math.max(...clips.map((c) => c.y + c.height)) - y };
};

// Contraste au PIRE PIXEL d'un texte posé sur un fond non uni (image, vidéo).
// Deux captures de la boîte de l'élément : texte transparent (le fond tel qu'il est
// vu derrière les lettres, ombre portée comprise), puis texte visible ; les pixels qui
// changent sont ceux des glyphes. Pour chacun, contraste couleur du texte / pixel du fond.
// Renvoie { worst, glyphs } (ratio minimal, nombre de pixels de glyphes mesurés).
export async function worstPixelContrast(page, selector) {
  return (await worstPixelContrasts(page, [selector]))[0];
}

// La même mesure pour chaque texte de `selectors`, sur une seule paire de captures : le cadre qui les contient tous.
export async function worstPixelContrasts(page, selectors) {
  const els = selectors.map((s) => page.locator(s).first());
  const clips = [];
  const colors = [];
  for (const el of els) {
    clips.push(outer(await el.boundingBox()));
    colors.push(await el.evaluate((n) => getComputedStyle(n).color));
  }
  const clip = union(clips);
  for (const el of els) await el.evaluate((n) => { n.dataset.prevColor = n.style.color; n.style.setProperty('color', 'transparent', 'important'); });
  const bg = await page.screenshot({ clip, animations: 'disabled' });
  for (const el of els) await el.evaluate((n) => { n.style.color = n.dataset.prevColor; delete n.dataset.prevColor; });
  const fg = await page.screenshot({ clip, animations: 'disabled' });
  const items = clips.map((c, i) => ({ x: c.x - clip.x, y: c.y - clip.y, width: c.width, height: c.height, color: colors[i] }));
  return page.evaluate(glyphContrasts, { bg: bg.toString('base64'), fg: fg.toString('base64'), items });
}

// Dans la page : pour chaque texte, le pire contraste entre sa couleur et les pixels du fond sous ses lettres.
async function glyphContrasts({ bg, fg, items }) {
  const load = async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return { ctx, scale: devicePixelRatio };
  };
  const [back, front] = [await load(bg), await load(fg)];
  const pixels = ({ ctx, scale }, r) => ctx.getImageData(r.x * scale, r.y * scale, r.width * scale, r.height * scale).data;
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (r, g, bl) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bl);
  return items.map((item) => {
    const [a, b] = [pixels(back, item), pixels(front, item)];
    const [r, g, bl] = item.color.match(/[\d.]+/g).map(Number);
    const L = lum(r, g, bl);
    let worst = Infinity; let glyphs = 0;
    for (let i = 0; i < a.length; i += 4) {
      const diff = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      // Cœur des glyphes seulement : le pixel rendu est proche de la couleur du texte
      // (l'anticrénelage des bords mélange texte et fond, il ne se mesure pas).
      const near = Math.abs(b[i] - r) + Math.abs(b[i + 1] - g) + Math.abs(b[i + 2] - bl) < 60;
      if (diff < 30 || !near) continue;
      glyphs++;
      const B = lum(a[i], a[i + 1], a[i + 2]);
      const ratio = (Math.max(L, B) + 0.05) / (Math.min(L, B) + 0.05);
      if (ratio < worst) worst = ratio;
    }
    return { worst, glyphs };
  });
}

// Contraste de l'ANNEAU autour des glyphes (méthode du relecteur UX L14) : pixels à 2 px
// au plus des lettres, hors lettres, comparés à la couleur du texte, sur plusieurs images
// de l'animation de fond. Le masque des glyphes est pris texte magenta, sans ombre ni
// particules. Renvoie { share, p1, min, ring } (part des pixels < 4,5:1, 1er percentile).
// Un résultat par texte de `selectors`, tous lus sur les mêmes images de l'animation.
export async function ringContrasts(page, selectors, { frames = 8, gap = 350 } = {}) {
  const vw = page.viewportSize().width;
  const clips = [];
  const colors = [];
  for (const selector of selectors) {
    const el = page.locator(selector).first();
    const c = outer(await el.boundingBox(), 4);
    clips.push({ ...c, width: Math.min(c.width, vw - c.x) });
    colors.push(await el.evaluate((n) => getComputedStyle(n).color));
  }
  const clip = union(clips);
  const tag = await page.addStyleTag({ content: `canvas{visibility:hidden!important} ${selectors.join(',')}{color:#ff00ff!important;text-shadow:none!important}` });
  const maskShot = await page.screenshot({ clip });
  await tag.evaluate((n) => n.remove());
  const shots = [];
  for (let f = 0; f < frames; f++) {
    await page.waitForTimeout(gap); // écart voulu : une autre image de l'animation
    shots.push((await page.screenshot({ clip })).toString('base64'));
  }
  const items = clips.map((c, i) => ({ x: c.x - clip.x, y: c.y - clip.y, width: c.width, height: c.height, color: colors[i] }));
  return page.evaluate(ringsOf, { mask: maskShot.toString('base64'), shots, items });
}

async function ringsOf({ mask, shots, items }) {
  const load = async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const k = devicePixelRatio;
    return (r) => x.getImageData(r.x * k, r.y * k, r.width * k, r.height * k);
  };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  // Pixels à 2 px au plus d'une lettre, hors lettres.
  const ringPixels = ({ data, width, height }) => {
    const glyph = new Uint8Array(width * height);
    const near = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      if (data[i * 4] - data[i * 4 + 1] <= 25 || data[i * 4 + 2] - data[i * 4 + 1] <= 25) continue;
      glyph[i] = 1;
      const [x, y] = [i % width, Math.floor(i / width)];
      for (let yy = Math.max(0, y - 2); yy <= Math.min(height - 1, y + 2); yy++) near.fill(1, yy * width + Math.max(0, x - 2), yy * width + Math.min(width - 1, x + 2) + 1);
    }
    return [...near.keys()].filter((i) => near[i] && !glyph[i]);
  };
  const maskAt = await load(mask);
  const shotsAt = [];
  for (const s of shots) shotsAt.push(await load(s));
  return items.map((item) => {
    const [r, g, b] = item.color.match(/[\d.]+/g).map(Number);
    const Lt = L(r, g, b);
    const ring = ringPixels(maskAt(item));
    const ratios = shotsAt.flatMap((at) => {
      const d = at(item).data;
      return ring.map((i) => {
        const B = L(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
        return (Math.max(Lt, B) + 0.05) / (Math.min(Lt, B) + 0.05);
      });
    });
    ratios.sort((a, c) => a - c);
    return { ring: ring.length, min: ratios[0], p1: ratios[Math.floor(ratios.length * 0.01)], share: ratios.filter((x) => x < 4.5).length / ratios.length };
  });
}
