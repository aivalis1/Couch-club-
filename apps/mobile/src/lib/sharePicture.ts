/** What goes on the picture for Instagram and TikTok, which take a picture rather than a link. */
export type Picture =
  | { kind: 'title'; name: string; meta?: string; poster?: string }
  | { kind: 'game'; home: { name: string; badge?: string }; away: { name: string; badge?: string }; /** The score, or "v". */ middle: string; /** "Full time" or "On now". */ when?: string; league?: string }
  | { kind: 'team'; name: string; badge?: string; league?: string };

/** The size of a story: fills the screen of a phone. */
export const PICTURE = { width: 1080, height: 1920 };

/** The web addresses of the images a picture uses. */
export function pictureImages(p: Picture): string[] {
  const urls = p.kind === 'title' ? [p.poster] : p.kind === 'game' ? [p.home.badge, p.away.badge] : [p.badge];
  return urls.filter((u): u is string => !!u);
}

/**
 * Draws the picture on a canvas and resolves to a JPEG data address:
 * drawPicture(picture, note, images), where images maps each address to one the
 * page may read. Kept as text because the iPhone app has no canvas of its own
 * and runs it inside a web view, while the website runs it directly. An image
 * that doesn't load is replaced by the name's first letter.
 *
 * Nothing important sits in the top 250 or bottom 340 pixels, which Instagram
 * and TikTok cover with their own buttons.
 */
export const DRAW_PICTURE_JS = `
function drawPicture(p, note, images) {
  var W = ${PICTURE.width}, H = ${PICTURE.height}, FONT = '-apple-system, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  var canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  var c = canvas.getContext('2d');
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  function font(size, weight) { c.font = (weight || 800) + ' ' + size + 'px ' + FONT; }
  function load(url) {
    return new Promise(function (done) {
      if (!url) return done(null);
      var img = new Image(), over = false;
      function end(x) { if (!over) { over = true; done(x); } }
      var src = (images && images[url]) || url;
      // Its own address, as the browser may have kept a copy from the page that a canvas can't read back.
      if (src.indexOf('data:') !== 0) { img.crossOrigin = 'anonymous'; src += (src.indexOf('?') < 0 ? '?' : '&') + 'canvas=1'; }
      img.onload = function () { end(img.width ? img : null); };
      img.onerror = function () { end(null); };
      setTimeout(function () { end(null); }, 6000);
      img.src = src;
    });
  }
  function box(x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function cut(s, width) {
    if (c.measureText(s).width <= width) return s;
    var chars = Array.from(s);
    while (chars.length && c.measureText(chars.join('') + '…').width > width) chars.pop();
    return chars.join('').trim() + '…';
  }
  function lines(text, width, max) {
    var out = [], line = '';
    String(text).split(/\\s+/).filter(Boolean).forEach(function (w) {
      var next = line ? line + ' ' + w : w;
      if (line && c.measureText(next).width > width) { out.push(line); line = w; } else line = next;
    });
    if (line) out.push(line);
    if (out.length > max) out = out.slice(0, max - 1).concat(out.slice(max - 1).join(' '));
    return out.map(function (l) { return cut(l, width); });
  }
  function write(text, x, y, size, width, max, color, weight) {
    font(size, weight); c.fillStyle = color;
    var all = lines(text, width, max);
    all.forEach(function (l, i) { c.fillText(l, x, y + i * size * 1.18); });
    return y + all.length * size * 1.18;
  }
  function fit(img, x, y, w, h) {
    var s = Math.min(w / img.width, h / img.height);
    c.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
  }
  function badge(img, name, x, y, size) {
    if (img) return fit(img, x - size / 2, y - size / 2, size, size);
    c.fillStyle = 'rgba(255,255,255,0.16)'; c.beginPath(); c.arc(x, y, size / 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FFFFFF'; font(size * 0.45); c.fillText(name.slice(0, 1).toUpperCase(), x, y + size * 0.16);
  }
  var wanted = p.kind === 'title' ? [p.poster] : p.kind === 'game' ? [p.home.badge, p.away.badge] : [p.badge];
  return Promise.all(wanted.map(load)).then(function (img) {
    var g = c.createLinearGradient(0, 0, W, H);
    (p.kind === 'title' ? ['#5A2B25', '#241A18', '#123B32'] : ['#123B2E', '#0D1F22', '#0B1A24']).forEach(function (color, i) { g.addColorStop(i / 2, color); });
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    var y;
    if (p.kind === 'title') {
      var pw = note ? 540 : 620, ph = pw * 1.5, px = (W - pw) / 2, py = 270;
      c.save(); c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 60; c.shadowOffsetY = 24;
      box(px, py, pw, ph, 36); c.fillStyle = '#2A2725'; c.fill(); c.restore();
      c.save(); box(px, py, pw, ph, 36); c.clip();
      if (img[0]) {
        var s = Math.max(pw / img[0].width, ph / img[0].height);
        c.drawImage(img[0], px + (pw - img[0].width * s) / 2, py + (ph - img[0].height * s) / 2, img[0].width * s, img[0].height * s);
      } else badge(null, p.name, W / 2, py + ph / 2, 300);
      c.restore();
      y = write(p.name, W / 2, py + ph + 105, 72, 920, 2, '#FFFFFF', 900);
      if (p.meta) y = write(p.meta, W / 2, y - 8, 38, 900, 1, 'rgba(255,255,255,0.7)', 600);
    } else if (p.kind === 'game') {
      if (p.league) write(p.league, W / 2, 470, 44, 900, 1, 'rgba(255,255,255,0.7)', 700);
      if (p.when) write(p.when.toUpperCase(), W / 2, 550, 44, 900, 1, '#FF9A6B', 800);
      badge(img[0], p.home.name, 270, 800, 300); badge(img[1], p.away.name, 810, 800, 300);
      write(p.home.name, 270, 1035, 50, 440, 2, '#FFFFFF', 800);
      write(p.away.name, 810, 1035, 50, 440, 2, '#FFFFFF', 800);
      y = write(p.middle, W / 2, 1255, p.middle.length > 2 ? 150 : 84, 960, 1, '#FFFFFF', 900) - 50;
    } else {
      if (p.league) write(p.league, W / 2, 470, 44, 900, 1, 'rgba(255,255,255,0.7)', 700);
      badge(img[0], p.name, W / 2, 780, 440);
      y = write(p.name, W / 2, 1130, 84, 940, 2, '#FFFFFF', 900);
    }
    if (note) write('“' + note + '”', W / 2, y + 40, 42, 860, 3, '#F4F1EC', 500);
    font(46, 900); c.fillStyle = '#FF6B5E'; c.fillText('Couch Club', W / 2, 1535);
    font(34, 600); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillText('couchclubtv.com', W / 2, 1583);
    return canvas.toDataURL('image/jpeg', 0.92);
  });
}`;

/** The page the iPhone app's web view runs to draw a picture, which posts back the data address, or what went wrong. */
export function drawPage(picture: Picture, note: string, images: Record<string, string>): string {
  // "<" is escaped so a name or a note can't end the script.
  const args = [picture, note, images].map((x) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')).join(', ');
  return `<!doctype html><meta charset="utf-8"><body><script>${DRAW_PICTURE_JS}
Promise.resolve().then(function () { return drawPicture(${args}); }).then(function (uri) { window.ReactNativeWebView.postMessage(uri); }, function (err) { window.ReactNativeWebView.postMessage('Drawing error: ' + err); });
</script></body>`;
}
