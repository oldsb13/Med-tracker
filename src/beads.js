/**
 * Physics-driven micro-bead pouring simulation for the 3 vertical translucent
 * blister tubes on the Pill Detail view.
 */

import { BEAD_COLORS } from './data.js';
import { playBeadTick } from './audio.js';

export class NutrientBeads {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onProgress = opts.onProgress || null;
    this.tubes = []; // [{ x, y, w, h, color, targetPct, targetCount, beads: [], spawned }]
    this.falling = []; // beads cascading down from top pill
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;
    this.width = 340;
    this.height = 240;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.lastTickAt = 0;
  }

  start(nutrients, tubeRects) {
    this.stop();
    const canvasRect = this.canvas.getBoundingClientRect();
    this.width = canvasRect.width || 340;
    this.height = canvasRect.height || 240;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    this.elapsed = 0;
    this.falling = [];

    // Compute pixel bounds of each tube's clear inner cavity relative to this canvas
    this.tubes = nutrients.slice(0, 3).map((n, idx) => {
      const r = tubeRects[idx];
      const padX = Math.max(12, Math.round(r.width * 0.145));
      const padTop = Math.max(10, Math.round(r.height * 0.055));
      const padBot = Math.max(14, Math.round(r.height * 0.075));
      const x = r.left - canvasRect.left + padX;
      const y = r.top - canvasRect.top + padTop;
      const w = Math.max(40, r.width - padX * 2);
      const h = Math.max(100, r.height - padTop - padBot);
      const clampedPct = Math.min(100, Math.max(6, n.pct));
      const beadR = Math.max(3.8, Math.min(4.8, w * 0.088));
      // Target bead count proportional to tube volume * pct
      const cols = Math.max(4, Math.floor(w / (beadR * 1.92)));
      const maxRows = Math.floor((h * 0.88) / (beadR * 1.76));
      const targetCount = Math.max(6, Math.round(cols * maxRows * (clampedPct / 100)));
      return {
        colorKey: n.color || (idx === 0 ? 'red' : idx === 1 ? 'yellow' : 'blue'),
        targetPct: n.pct,
        x,
        y,
        w,
        h,
        beadR,
        targetCount,
        spawned: 0,
        beads: [],
      };
    });

    this.lastTime = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsed += dt;
      this._update(dt);
      this._render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _update(dt) {
    // Emit beads smoothly from the pill centered above the canvas for ~0.95s
    const sourceX = this.width / 2;
    const sourceY = 8;

    let anyPending = false;
    this.tubes.forEach((tube, idx) => {
      if (tube.spawned < tube.targetCount) {
        anyPending = true;
        // Staggered energetic pour rate
        const rate = Math.max(3, Math.ceil(tube.targetCount * dt * 1.65));
        for (let k = 0; k < rate && tube.spawned < tube.targetCount; k++) {
          const targetCenterX = tube.x + tube.w * (0.2 + Math.random() * 0.6);
          this.falling.push({
            tubeIdx: idx,
            x: sourceX + (Math.random() - 0.5) * 18,
            y: sourceY + (Math.random() - 0.5) * 10,
            vx: (targetCenterX - sourceX) * (1.8 + Math.random() * 0.65),
            vy: 60 + Math.random() * 140,
            r: tube.beadR,
            colorKey: tube.colorKey,
          });
          tube.spawned++;
        }
      }
    });

    // Update falling cascade beads -> hand off into their tube once inside!
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const b = this.falling[i];
      const t = this.tubes[b.tubeIdx];
      b.vy += 1260 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.y >= t.y + 4) {
        // Clamp into tube mouth
        const clampedX = Math.max(t.x + b.r + 2, Math.min(t.x + t.w - b.r - 2, b.x));
        t.beads.push({
          x: clampedX,
          y: Math.max(t.y + b.r, b.y),
          vx: (Math.random() - 0.5) * 65,
          vy: b.vy * 0.65,
          r: b.r,
        });
        this.falling.splice(i, 1);

        const now = performance.now();
        if (now - this.lastTickAt > 75 && this.elapsed < 1.35) {
          this.lastTickAt = now;
          playBeadTick();
        }
      }
    }

    // Physics step inside each tube
    const substeps = 2;
    const sdt = dt / substeps;
    for (const t of this.tubes) {
      const beads = t.beads;
      const left = t.x + 2;
      const right = t.x + t.w - 2;
      const bottom = t.y + t.h - 2;

      for (let s = 0; s < substeps; s++) {
        for (let i = 0; i < beads.length; i++) {
          const b = beads[i];
          b.vy += 1180 * sdt;
          b.vx *= 0.985;
          b.vy *= 0.985;
          b.x += b.vx * sdt;
          b.y += b.vy * sdt;

          if (b.x - b.r < left) {
            b.x = left + b.r;
            if (b.vx < 0) b.vx *= -0.3;
          }
          if (b.x + b.r > right) {
            b.x = right - b.r;
            if (b.vx > 0) b.vx *= -0.3;
          }
          if (b.y + b.r > bottom) {
            b.y = bottom - b.r;
            if (b.vy > 0) b.vy *= -0.18;
            b.vx *= 0.85;
          }
        }

        // Fast spatial pair collision
        for (let i = 0; i < beads.length; i++) {
          const a = beads[i];
          for (let j = i + 1; j < beads.length; j++) {
            const c = beads[j];
            const dx = c.x - a.x;
            const dy = c.y - a.y;
            const minDist = a.r + c.r - 0.15;
            if (Math.abs(dx) > minDist || Math.abs(dy) > minDist) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq >= minDist * minDist || dSq < 1e-6) continue;
            const dist = Math.sqrt(dSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            c.x += nx * overlap;
            c.y += ny * overlap;
            const dvx = c.vx - a.vx;
            const dvy = c.vy - a.vy;
            const vn = dvx * nx + dvy * ny;
            if (vn < 0) {
              const imp = -vn * 0.58;
              a.vx -= nx * imp;
              a.vy -= ny * imp;
              c.vx += nx * imp;
              c.vy += ny * imp;
            }
          }
        }
      }
    }

    // Report live animated percentage progress to the table counters below!
    if (this.onProgress) {
      const pcts = this.tubes.map((t) => {
        const fill = t.targetCount ? Math.min(1, t.beads.length / t.targetCount) : 1;
        return Math.round(t.targetPct * fill);
      });
      this.onProgress(pcts);
    }

    // Calm stop check once settled well after pouring finishes (keeps CPU/battery crisp!)
    if (!anyPending && this.falling.length === 0 && this.elapsed > 2.6) {
      if (this.onProgress) {
        this.onProgress(this.tubes.map((t) => t.targetPct));
      }
      this.stop();
    }
  }

  _drawBead(ctx, x, y, r, colorKey) {
    const c = BEAD_COLORS[colorKey] || BEAD_COLORS.red;
    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.35, r * 0.1, x, y, r * 1.05);
    grad.addColorStop(0, c.light);
    grad.addColorStop(0.55, c.base);
    grad.addColorStop(1, c.dark);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // tiny crisp specular dot
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.fill();
  }

  _render() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Draw beads inside each tube clipped cleanly to the inner cavity
    for (const t of this.tubes) {
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(t.x, t.y, t.w, t.h, 8);
      } else {
        ctx.rect(t.x, t.y, t.w, t.h);
      }
      ctx.clip();
      for (const b of t.beads) {
        this._drawBead(ctx, b.x, b.y, b.r, t.colorKey);
      }
      ctx.restore();
    }

    // Draw falling cascade beads above tubes
    for (const b of this.falling) {
      this._drawBead(ctx, b.x, b.y, b.r, b.colorKey);
    }
  }
}
