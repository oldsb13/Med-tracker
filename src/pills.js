/**
 * Photorealistic procedural 3D pill renderer.
 * Renders four distinct pill geometries with bevel thickness, specular highlights,
 * subsurface translucency, and debossed score lines.
 */

import { PILL_PALETTES } from './data.js';

const iconCache = new Map();

/**
 * Draw a rounded stadium/capsule path centered at (0,0).
 */
function pathStadium(ctx, halfLen, radius) {
  ctx.beginPath();
  ctx.moveTo(-halfLen, -radius);
  ctx.lineTo(halfLen, -radius);
  ctx.arc(halfLen, 0, radius, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-halfLen, radius);
  ctx.arc(-halfLen, 0, radius, Math.PI / 2, -Math.PI / 2);
  ctx.closePath();
}

/**
 * Returns physical half-length (capsule core segment) and radius for a given base scale.
 */
export function getPillGeometry(med, unit = 34) {
  const s = med.size || 1.0;
  switch (med.shape) {
    case 'round':
      return { r: unit * 1.12 * s, halfLen: 0, visualW: unit * 2.24 * s, visualH: unit * 2.24 * s };
    case 'softgel':
      return { r: unit * 0.72 * s, halfLen: unit * 0.56 * s, visualW: unit * 2.56 * s, visualH: unit * 1.44 * s };
    case 'capsule':
      return { r: unit * 0.64 * s, halfLen: unit * 0.76 * s, visualW: unit * 2.68 * s, visualH: unit * 1.28 * s };
    case 'caplet':
      return { r: unit * 0.58 * s, halfLen: unit * 0.80 * s, visualW: unit * 2.76 * s, visualH: unit * 1.16 * s };
    default:
      return { r: unit * 0.96 * s, halfLen: 0, visualW: unit * 1.92 * s, visualH: unit * 1.92 * s };
  }
}

/**
 * Draws a single pill centered at (0, 0) in the canvas's local coordinate frame.
 * Assumes caller has translated/rotated/scaled appropriately.
 * `angle` is passed so specular lighting stays anchored to the studio top-left light source!
 */
export function drawPill(ctx, med, opts = {}) {
  const unit = opts.unit ?? 34;
  const angle = opts.angle ?? 0;
  const shadow = opts.shadow ?? true;
  const shadowScale = opts.shadowScale ?? 1.0;
  const palette = PILL_PALETTES[med.color] || PILL_PALETTES.yellow;
  const geo = getPillGeometry(med, unit);

  // Light direction in local rotated frame (world light from top-left: -0.62, -0.78)
  const cosA = Math.cos(-angle);
  const sinA = Math.sin(-angle);
  const lx = -0.58 * cosA - -0.81 * sinA;
  const ly = -0.58 * sinA + -0.81 * cosA;

  // 1. Soft studio contact shadow underneath pill (world-space offset rotated back)
  if (shadow) {
    ctx.save();
    const ox = (6 * cosA - 11 * sinA) * shadowScale;
    const oy = (6 * sinA + 11 * cosA) * shadowScale;
    ctx.translate(ox, oy);
    ctx.filter = `blur(${Math.max(2, Math.round(9 * shadowScale))}px)`;
    ctx.fillStyle = med.shape === 'softgel' ? palette.glow : 'rgba(18, 22, 30, 0.14)';
    if (med.shape === 'round') {
      ctx.beginPath();
      ctx.arc(0, 0, geo.r * 0.98, 0, Math.PI * 2);
      ctx.fill();
    } else {
      pathStadium(ctx, geo.halfLen, geo.r * 0.96);
      ctx.fill();
    }
    ctx.filter = 'none';
    ctx.restore();

    // Extra subtle soft colored caustic bounce for translucent softgel
    if (med.shape === 'softgel') {
      ctx.save();
      const cx = (10 * cosA - 14 * sinA) * shadowScale;
      const cy = (10 * sinA + 14 * cosA) * shadowScale;
      ctx.translate(cx, cy);
      ctx.globalAlpha = 0.28;
      const cg = ctx.createRadialGradient(0, 0, geo.r * 0.1, 0, 0, geo.r * 1.45);
      cg.addColorStop(0, palette.base);
      cg.addColorStop(1, 'rgba(255, 196, 61, 0)');
      ctx.fillStyle = cg;
      pathStadium(ctx, geo.halfLen, geo.r * 1.3);
      ctx.fill();
      ctx.restore();
    }
  }

  // 2. Render specific pill geometry
  if (med.shape === 'round') {
    drawRoundTablet(ctx, geo.r, palette, lx, ly);
  } else if (med.shape === 'softgel') {
    drawSoftgel(ctx, geo.halfLen, geo.r, palette, lx, ly);
  } else if (med.shape === 'capsule') {
    drawTwoToneCapsule(ctx, geo.halfLen, geo.r, palette, lx, ly);
  } else {
    drawCaplet(ctx, geo.halfLen, geo.r, palette, lx, ly);
  }
}

function drawRoundTablet(ctx, r, p, lx, ly) {
  // Subtle lower 3D bevel edge showing thickness
  ctx.save();
  ctx.translate(-lx * r * 0.11, -ly * r * 0.11);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.99, 0, Math.PI * 2);
  ctx.fillStyle = p.dark;
  ctx.fill();
  ctx.restore();

  // Outer bevel ring
  const bevelGrad = ctx.createLinearGradient(lx * r, ly * r, -lx * r, -ly * r);
  bevelGrad.addColorStop(0, p.light);
  bevelGrad.addColorStop(0.28, p.base);
  bevelGrad.addColorStop(0.75, p.mid);
  bevelGrad.addColorStop(1, p.dark);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = bevelGrad;
  ctx.fill();

  // Inner top plateau face
  const faceR = r * 0.87;
  const faceGrad = ctx.createRadialGradient(
    lx * r * 0.36,
    ly * r * 0.36,
    r * 0.08,
    0,
    0,
    faceR * 1.15
  );
  faceGrad.addColorStop(0, p.light);
  faceGrad.addColorStop(0.35, p.base);
  faceGrad.addColorStop(0.88, p.mid);
  faceGrad.addColorStop(1, p.rim);

  ctx.beginPath();
  ctx.arc(0, 0, faceR, 0, Math.PI * 2);
  ctx.fillStyle = faceGrad;
  ctx.fill();

  // Subtle rim highlight line inside bevel
  ctx.beginPath();
  ctx.arc(0, 0, faceR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = Math.max(1, r * 0.032);
  ctx.stroke();

  // Debossed center score line (clean straight groove across tablet)
  ctx.save();
  ctx.rotate(-0.34);
  const grooveLen = faceR * 1.72;
  const grooveW = Math.max(1.5, r * 0.078);

  // Dark recessed groove
  ctx.beginPath();
  ctx.moveTo(-grooveLen / 2, 0);
  ctx.lineTo(grooveLen / 2, 0);
  ctx.strokeStyle = p.dark;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = grooveW;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Highlighted lower edge of groove
  ctx.beginPath();
  ctx.moveTo(-grooveLen / 2 + grooveW * 0.3, grooveW * 0.65);
  ctx.lineTo(grooveLen / 2 - grooveW * 0.3, grooveW * 0.65);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = Math.max(0.8, grooveW * 0.38);
  ctx.stroke();
  ctx.restore();

  // Subtle micro-satin top sheen
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, faceR * 0.96, 0, Math.PI * 2);
  ctx.clip();
  const sheenGrad = ctx.createRadialGradient(lx * r * 0.5, ly * r * 0.5, r * 0.02, lx * r * 0.4, ly * r * 0.4, r * 0.92);
  sheenGrad.addColorStop(0, 'rgba(255,255,255,0.34)');
  sheenGrad.addColorStop(0.55, 'rgba(255,255,255,0.06)');
  sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  // Crisp subtle edge stroke for clean separation against white pouch
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawSoftgel(ctx, halfLen, r, p, lx, ly) {
  // Translucent glossy outer amber gelatin body
  ctx.save();
  pathStadium(ctx, halfLen, r);
  const bodyGrad = ctx.createRadialGradient(
    lx * r * 0.2,
    ly * r * 0.35,
    r * 0.08,
    0,
    0,
    halfLen + r * 1.1
  );
  bodyGrad.addColorStop(0, '#FFF1BA');
  bodyGrad.addColorStop(0.24, p.light);
  bodyGrad.addColorStop(0.58, p.base);
  bodyGrad.addColorStop(0.88, p.mid);
  bodyGrad.addColorStop(1, p.dark);
  ctx.fillStyle = bodyGrad;
  ctx.globalAlpha = 0.91;
  ctx.fill();
  ctx.restore();

  // Clip interior for liquid depth, rim refraction & curved window highlights
  ctx.save();
  pathStadium(ctx, halfLen, r);
  ctx.clip();

  // Inner glowing liquid oil core (creates realistic amber translucency!)
  const coreGrad = ctx.createRadialGradient(0, r * 0.08, r * 0.05, 0, r * 0.06, halfLen + r * 0.55);
  coreGrad.addColorStop(0, 'rgba(255, 232, 130, 0.85)');
  coreGrad.addColorStop(0.6, 'rgba(255, 178, 36, 0.36)');
  coreGrad.addColorStop(1, 'rgba(182, 92, 0, 0.28)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(-halfLen - r, -r, (halfLen + r) * 2, r * 2);

  // Dark inner gelatin rim stroke for glass-like depth
  pathStadium(ctx, halfLen, r * 0.98);
  ctx.strokeStyle = p.dark;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = r * 0.19;
  ctx.stroke();

  // Soft lower bounce reflection inside the gel
  ctx.beginPath();
  ctx.ellipse(0, r * 0.58, halfLen * 0.92 + r * 0.2, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 244, 196, 0.45)';
  ctx.globalAlpha = 1;
  ctx.fill();

  // Crisp curved studio highlight streak along top edge
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-halfLen * 0.72, -r * 0.52);
  ctx.quadraticCurveTo(0, -r * 0.78, halfLen * 0.78, -r * 0.46);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = r * 0.20;
  ctx.lineCap = 'round';
  ctx.filter = `blur(${Math.max(1, r * 0.055)}px)`;
  ctx.stroke();
  ctx.filter = 'none';
  ctx.restore();

  // Sharp tiny specular pinpoint gleam
  ctx.beginPath();
  ctx.ellipse(-halfLen * 0.38, -r * 0.52, r * 0.34, r * 0.12, -0.14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();

  ctx.restore();

  // Crisp faint outer boundary
  pathStadium(ctx, halfLen, r - 0.5);
  ctx.strokeStyle = 'rgba(168, 86, 0, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawTwoToneCapsule(ctx, halfLen, r, p, lx, ly) {
  // Subtle underside thickness shadow inside capsule
  ctx.save();
  pathStadium(ctx, halfLen, r);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  // Left half: Colored cap (slightly wider overlap collar right across seam!)
  const capGrad = ctx.createLinearGradient(0, -r, 0, r);
  capGrad.addColorStop(0, p.light);
  capGrad.addColorStop(0.24, p.base);
  capGrad.addColorStop(0.72, p.mid);
  capGrad.addColorStop(1, p.dark);

  ctx.fillStyle = capGrad;
  ctx.fillRect(-halfLen - r - 2, -r - 2, halfLen + r + 8, r * 2 + 4);

  // Right half: Crisp glossy porcelain white body
  const whiteGrad = ctx.createLinearGradient(0, -r, 0, r);
  whiteGrad.addColorStop(0, '#FFFFFF');
  whiteGrad.addColorStop(0.32, '#F7F8FA');
  whiteGrad.addColorStop(0.76, '#E2E6EE');
  whiteGrad.addColorStop(1, '#BFC7D4');

  ctx.fillStyle = whiteGrad;
  ctx.fillRect(6, -r - 2, halfLen + r + 4, r * 2 + 4);

  // Subtle overlapping seam ridge shadow at x = 6
  const seamGrad = ctx.createLinearGradient(2, 0, 12, 0);
  seamGrad.addColorStop(0, 'rgba(0,0,0,0.0)');
  seamGrad.addColorStop(0.38, 'rgba(16, 26, 48, 0.22)');
  seamGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.65)');
  seamGrad.addColorStop(1, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = seamGrad;
  ctx.fillRect(2, -r, 10, r * 2);

  // Curved glossy reflection across top of full capsule
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-halfLen * 0.85, -r * 0.44);
  ctx.quadraticCurveTo(0, -r * 0.56, halfLen * 0.88, -r * 0.42);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.84)';
  ctx.lineWidth = r * 0.22;
  ctx.lineCap = 'round';
  ctx.filter = `blur(${Math.max(1, r * 0.05)}px)`;
  ctx.stroke();
  ctx.filter = 'none';
  ctx.restore();

  // Sharp highlight glints on both halves
  ctx.beginPath();
  ctx.ellipse(-halfLen * 0.52, -r * 0.44, r * 0.40, r * 0.12, -0.05, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fill();

  // Soft bottom bounce reflection
  ctx.beginPath();
  ctx.ellipse(0, r * 0.72, halfLen * 0.8, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.fill();

  ctx.restore();

  // Clean subtle edge line so white half stays crisp against white pouch
  pathStadium(ctx, halfLen, r - 0.5);
  ctx.strokeStyle = 'rgba(30, 42, 64, 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawCaplet(ctx, halfLen, r, p, lx, ly) {
  // Subtle lower 3D bevel edge showing thickness
  ctx.save();
  ctx.translate(-lx * r * 0.14, -ly * r * 0.16);
  pathStadium(ctx, halfLen, r * 0.99);
  ctx.fillStyle = p.dark;
  ctx.fill();
  ctx.restore();

  // Main outer surface
  const bodyGrad = ctx.createLinearGradient(0, -r, 0, r);
  bodyGrad.addColorStop(0, p.light);
  bodyGrad.addColorStop(0.28, p.base);
  bodyGrad.addColorStop(0.76, p.mid);
  bodyGrad.addColorStop(1, p.dark);

  pathStadium(ctx, halfLen, r);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Inner raised plateau
  ctx.save();
  pathStadium(ctx, halfLen * 0.92, r * 0.83);
  const topGrad = ctx.createRadialGradient(lx * r * 0.25, ly * r * 0.4, r * 0.08, 0, 0, halfLen + r);
  topGrad.addColorStop(0, p.light);
  topGrad.addColorStop(0.55, p.base);
  topGrad.addColorStop(1, p.mid);
  ctx.fillStyle = topGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.stroke();
  ctx.restore();

  // Clean vertical center score line
  const scoreH = r * 1.48;
  const grooveW = Math.max(1.4, r * 0.09);
  ctx.beginPath();
  ctx.moveTo(0, -scoreH / 2);
  ctx.lineTo(0, scoreH / 2);
  ctx.strokeStyle = p.dark;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = grooveW;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.moveTo(grooveW * 0.72, -scoreH / 2 + grooveW * 0.3);
  ctx.lineTo(grooveW * 0.72, scoreH / 2 - grooveW * 0.3);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(0.8, grooveW * 0.45);
  ctx.stroke();

  // Delicate outer contour stroke
  pathStadium(ctx, halfLen, r - 0.5);
  ctx.strokeStyle = 'rgba(24, 32, 48, 0.13)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * Generates and caches a crisp 2x retina PNG data URL of a pill icon
 * for checklist rows and mini indicators.
 */
export function getPillIconDataURL(med, sizePx = 56) {
  const key = `${med.shape}_${med.color}_${sizePx}`;
  if (iconCache.has(key)) return iconCache.get(key);

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = sizePx * scale;
  canvas.height = sizePx * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  const tilt =
    med.shape === 'capsule' ? -0.45 :
    med.shape === 'softgel' ? -0.35 :
    med.shape === 'caplet' ? -0.25 : 0;

  ctx.save();
  ctx.translate(sizePx / 2, sizePx / 2);
  ctx.rotate(tilt);
  const unit = sizePx * (med.shape === 'round' ? 0.33 : 0.27);
  drawPill(ctx, { ...med, size: 1.0 }, { unit, angle: tilt, shadow: true, shadowScale: 0.45 });
  ctx.restore();

  const url = canvas.toDataURL('image/png');
  iconCache.set(key, url);
  return url;
}

/**
 * Clears cached icon data URLs if needed.
 */
export function clearPillIconCache() {
  iconCache.clear();
}
