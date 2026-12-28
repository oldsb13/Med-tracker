/**
 * Custom 60fps 2D rigid-body physics engine for pills inside the translucent pouch.
 * Uses exact capsule-segment closest-point collision detection so elongated pills
 * stack, tilt, roll, and bounce realistically without overlapping circles.
 */

import { getPillGeometry, drawPill } from './pills.js';
import { playPillBounce } from './audio.js';

function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) return { x: ax, y: ay, t: 0 };
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return { x: ax + abx * t, y: ay + aby * t, t };
}

/**
 * Exact minimum distance pair between two line segments AB and CD.
 */
function closestPointsBetweenSegments(ax, ay, bx, by, cx, cy, dx, dy) {
  const candidates = [
    (() => {
      const q = closestPointOnSegment(ax, ay, cx, cy, dx, dy);
      return { p1x: ax, p1y: ay, p2x: q.x, p2y: q.y };
    })(),
    (() => {
      const q = closestPointOnSegment(bx, by, cx, cy, dx, dy);
      return { p1x: bx, p1y: by, p2x: q.x, p2y: q.y };
    })(),
    (() => {
      const q = closestPointOnSegment(cx, cy, ax, ay, bx, by);
      return { p1x: q.x, p1y: q.y, p2x: cx, p2y: cy };
    })(),
    (() => {
      const q = closestPointOnSegment(dx, dy, ax, ay, bx, by);
      return { p1x: q.x, p1y: q.y, p2x: dx, p2y: dy };
    })(),
  ];

  let best = candidates[0];
  let bestDistSq = Infinity;
  for (const c of candidates) {
    const dx_ = c.p1x - c.p2x;
    const dy_ = c.p1y - c.p2y;
    const dSq = dx_ * dx_ + dy_ * dy_;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = c;
    }
  }
  return { ...best, distSq: bestDistSq };
}

export class PouchPhysics {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.width = 360;
    this.height = 480;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.unit = 32;

    this.bodies = [];
    this.exiting = []; // pills flying out to the ring button!
    this.gravity = { x: 0, y: 1280 };
    this.tiltEnabled = false;

    this.drag = {
      active: false,
      body: null,
      pointerId: null,
      offsetX: 0,
      offsetY: 0,
      startX: 0,
      startY: 0,
      startTime: 0,
      lastX: 0,
      lastY: 0,
      vx: 0,
      vy: 0,
      moved: false,
    };

    this.lastBounceSound = 0;
    this.nextMedId = null;
    this.rafId = null;
    this.lastFrameTime = 0;

    // Pouch interior safe bounds (updated on resize)
    this.bounds = {
      left: 34,
      right: 326,
      top: 40,
      bottom: 432,
      cornerR: 42,
      funnelWidth: 96,
      funnelDrop: 14,
    };

    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onDeviceOrientation = this._handleDeviceOrientation.bind(this);

    canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);

    this.resize();
  }

  destroy() {
    this.stop();
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('deviceorientation', this._onDeviceOrientation);
  }

  enableTilt() {
    if (this.tiltEnabled) return;
    if (typeof DeviceOrientationEvent !== 'undefined') {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission()
          .then((res) => {
            if (res === 'granted') {
              this.tiltEnabled = true;
              window.addEventListener('deviceorientation', this._onDeviceOrientation);
            }
          })
          .catch(() => {});
      } else {
        this.tiltEnabled = true;
        window.addEventListener('deviceorientation', this._onDeviceOrientation);
      }
    }
  }

  _handleDeviceOrientation(e) {
    if (e.gamma == null || e.beta == null) return;
    const gx = Math.max(-0.7, Math.min(0.7, e.gamma / 42));
    const gy = Math.max(0.35, Math.min(1.15, (e.beta - 25) / 55 + 0.65));
    this.gravity.x = gx * 1280;
    this.gravity.y = gy * 1280;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    // Responsive pill scale tailored to inner pouch cavity
    this.unit = Math.max(24, Math.min(34, this.width * 0.088));

    const padX = this.width * 0.132;
    const padTop = this.height * 0.13;
    const padBot = this.height * 0.134;
    this.bounds = {
      left: padX,
      right: this.width - padX,
      top: padTop,
      bottom: this.height - padBot,
      cornerR: Math.max(22, this.width * 0.095),
      funnelWidth: this.width * 0.28,
      funnelDrop: Math.min(7, this.height * 0.013),
    };

    // Update radii/halfLens for existing bodies
    for (const b of this.bodies) {
      const geo = getPillGeometry(b.med, this.unit);
      b.r = geo.r;
      b.halfLen = geo.halfLen;
    }
  }

  setNextMedId(id) {
    this.nextMedId = id;
    // Gently nudge the newly due pill so it subtly highlights itself
    const target = this.bodies.find((b) => b.med.id === id);
    if (target) {
      target.vy -= 90;
    }
  }

  /**
   * Populate pouch with meds. When `animateDrop` is true, pills tumble in from above!
   */
  setMedications(meds, { animateDrop = false, nextId = null } = {}) {
    this.nextMedId = nextId;
    const existingMap = new Map(this.bodies.map((b) => [b.med.id, b]));
    const nextBodies = [];
    const cx = this.width / 2;

    meds.forEach((med, i) => {
      const existing = existingMap.get(med.id);
      const geo = getPillGeometry(med, this.unit);
      if (existing && !animateDrop) {
        existing.med = med;
        existing.r = geo.r;
        existing.halfLen = geo.halfLen;
        nextBodies.push(existing);
      } else {
        // Place nicely arranged in pouch or tumbling from top
        const colOffset = ((i % 3) - 1) * (this.width * 0.21) + (Math.random() - 0.5) * 26;
        const rowOffset = Math.floor(i / 3) * (this.unit * 2.1);
        const startX = Math.max(this.bounds.left + geo.r + 12, Math.min(this.bounds.right - geo.r - 12, cx + colOffset));
        const startY = animateDrop
          ? this.bounds.top - 50 - i * 86 - Math.random() * 25
          : this.bounds.bottom - geo.r * 1.15 - rowOffset - Math.random() * 14;
        const baseAngle =
          med.shape === 'capsule' ? -0.78 + (Math.random() - 0.5) * 0.6 :
          med.shape === 'softgel' ? (Math.random() - 0.5) * 1.1 :
          med.shape === 'caplet' ? -0.45 + (Math.random() - 0.5) * 0.5 :
          (Math.random() - 0.5) * 0.6;

        nextBodies.push({
          med,
          x: startX,
          y: startY,
          vx: animateDrop ? (Math.random() - 0.5) * 120 : 0,
          vy: animateDrop ? 160 + Math.random() * 140 : 0,
          angle: baseAngle,
          omega: animateDrop ? (Math.random() - 0.5) * 3.8 : 0,
          r: geo.r,
          halfLen: geo.halfLen,
          mass: med.shape === 'round' ? 1.2 : 1.0,
          scale: 1,
        });
      }
    });

    this.bodies = nextBodies;
    // Quick settle pass when loading initially so pills start naturally stacked
    if (!animateDrop) {
      for (let k = 0; k < 28; k++) {
        this._stepPhysics(1 / 60, false);
      }
    }
  }

  /**
   * Drop a single restored pill (Undo!) smoothly back into the pouch from above.
   */
  dropInPill(med) {
    if (this.bodies.some((b) => b.med.id === med.id)) return;
    const geo = getPillGeometry(med, this.unit);
    this.bodies.push({
      med,
      x: this.width / 2 + (Math.random() - 0.5) * 44,
      y: this.bounds.top - 48,
      vx: (Math.random() - 0.5) * 80,
      vy: 260,
      angle: -0.4 + (Math.random() - 0.5) * 0.7,
      omega: (Math.random() - 0.5) * 4.2,
      r: geo.r,
      halfLen: geo.halfLen,
      mass: med.shape === 'round' ? 1.2 : 1.0,
      scale: 1,
    });
  }

  /**
   * Launches a pill upward/outward smoothly toward the bottom-left progress ring button!
   */
  popOutPill(medId, onComplete) {
    const idx = this.bodies.findIndex((b) => b.med.id === medId);
    if (idx === -1) {
      if (onComplete) onComplete();
      return;
    }
    const [b] = this.bodies.splice(idx, 1);

    // Subtle upward impulse on neighboring pills so the pack reacts physically!
    for (const other of this.bodies) {
      const dx = other.x - b.x;
      const dy = other.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist < this.unit * 4.6) {
        const force = (1 - dist / (this.unit * 4.6)) * 180;
        other.vx += (dx / (dist || 1)) * force * 0.55;
        other.vy += -Math.abs(force * 0.45);
      }
    }

    // Target: bottom-left circular progress button relative to this canvas
    const targetX = this.width * 0.105;
    const targetY = this.height + 56;

    this.exiting.push({
      med: b.med,
      startX: b.x,
      startY: b.y,
      x: b.x,
      y: b.y,
      angle: b.angle,
      startAngle: b.angle,
      targetX,
      targetY,
      progress: 0,
      duration: 0.48,
      scale: 1,
      onComplete,
    });
  }

  start() {
    if (this.rafId) return;
    this.lastFrameTime = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.update(dt);
      this.render();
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

  update(dt) {
    // Substep physics twice for rock-solid stacking with zero jitter
    const substeps = 3;
    const subDt = dt / substeps;
    for (let s = 0; s < substeps; s++) {
      this._stepPhysics(subDt, true);
    }

    // Update exiting fly-out pill animations
    for (let i = this.exiting.length - 1; i >= 0; i--) {
      const ex = this.exiting[i];
      ex.progress += dt / ex.duration;
      const t = Math.min(1, ex.progress);

      // Juicy ease-in-out arc: lift up BIG first, then swoop into the ring button!
      const lift = Math.sin(Math.min(1, t * 1.45) * Math.PI);
      const easeX = t < 0.35 ? 0 : Math.pow((t - 0.35) / 0.65, 1.85);
      const easeY = t < 0.32 ? -lift * 0.22 : -0.18 + Math.pow((t - 0.22) / 0.78, 2.0) * 1.18;

      ex.x = ex.startX + (ex.targetX - ex.startX) * easeX;
      ex.y = ex.startY + (ex.targetY - ex.startY) * easeY - lift * 42;
      ex.angle = ex.startAngle + t * 1.15;

      // Scale swells to 1.38x as it pops toward camera, then shrinks to 0.34x into the ring
      if (t < 0.36) {
        ex.scale = 1 + Math.sin((t / 0.36) * (Math.PI / 2)) * 0.38;
      } else {
        const k = (t - 0.36) / 0.64;
        ex.scale = 1.38 * (1 - k * k * 0.78);
      }

      if (t >= 1) {
        this.exiting.splice(i, 1);
        if (ex.onComplete) ex.onComplete();
      }
    }
  }

  _stepPhysics(dt, playAudio) {
    const b = this.bounds;
    const cx = this.width / 2;

    // 1. Apply gravity, gentle center funnel pull, and damping
    for (const body of this.bodies) {
      if (this.drag.active && this.drag.body === body) continue;

      body.vx += this.gravity.x * dt;
      body.vy += this.gravity.y * dt;

      // Gentle magnetic nudge toward bottom center funnel for the due pill
      if (body.med.id === this.nextMedId && body.y > this.height * 0.52) {
        body.vx += (cx - body.x) * 1.25 * dt;
      }

      body.vx *= 0.992;
      body.vy *= 0.992;
      body.omega *= 0.972;

      body.x += body.vx * dt;
      body.y += body.vy * dt;
      body.angle += body.omega * dt;
    }

    // 2. Pill-to-pill exact capsule collision resolution
    for (let i = 0; i < this.bodies.length; i++) {
      for (let j = i + 1; j < this.bodies.length; j++) {
        this._resolvePair(this.bodies[i], this.bodies[j], playAudio);
      }
    }

    // 3. Contoured pouch wall containment
    for (const body of this.bodies) {
      this._constrainToPouch(body, b, cx, playAudio);
    }
  }

  _getEndpoints(body) {
    const dx = Math.cos(body.angle) * body.halfLen;
    const dy = Math.sin(body.angle) * body.halfLen;
    return { ax: body.x - dx, ay: body.y - dy, bx: body.x + dx, by: body.y + dy };
  }

  _resolvePair(a, b, playAudio) {
    const ea = this._getEndpoints(a);
    const eb = this._getEndpoints(b);
    const cp = closestPointsBetweenSegments(ea.ax, ea.ay, ea.bx, ea.by, eb.ax, eb.ay, eb.bx, eb.by);
    const minDist = a.r + b.r + 1.5;

    if (cp.distSq >= minDist * minDist) return;

    const dist = Math.sqrt(cp.distSq) || 0.001;
    const nx = (cp.p2x - cp.p1x) / dist;
    const ny = (cp.p2y - cp.p1y) / dist;
    const overlap = minDist - dist;

    const aDragged = this.drag.active && this.drag.body === a;
    const bDragged = this.drag.active && this.drag.body === b;
    const invMa = aDragged ? 0 : 1 / a.mass;
    const invMb = bDragged ? 0 : 1 / b.mass;
    const invSum = invMa + invMb;
    if (invSum < 1e-6) return;

    // Positional separation (prevents sinking/overlap)
    const corr = overlap * 0.82 / invSum;
    a.x -= nx * corr * invMa;
    a.y -= ny * corr * invMa;
    b.x += nx * corr * invMb;
    b.y += ny * corr * invMb;

    // Relative velocity along normal
    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const velAlongNormal = rvx * nx + rvy * ny;
    if (velAlongNormal > 0) return;

    const restitution = 0.24;
    const jImpulse = (-(1 + restitution) * velAlongNormal) / invSum;

    a.vx -= nx * jImpulse * invMa;
    a.vy -= ny * jImpulse * invMa;
    b.vx += nx * jImpulse * invMb;
    b.vy += ny * jImpulse * invMb;

    // Subtle realistic torque from off-center contact
    const rax = cp.p1x - a.x;
    const ray = cp.p1y - a.y;
    const rbx = cp.p2x - b.x;
    const rby = cp.p2y - b.y;
    const torqueA = rax * ny - ray * nx;
    const torqueB = rbx * ny - rby * nx;
    a.omega -= torqueA * jImpulse * invMa * 0.00018;
    b.omega += torqueB * jImpulse * invMb * 0.00018;

    // Friction damping along tangent
    const tx = -ny;
    const ty = nx;
    const vt = rvx * tx + rvy * ty;
    const ft = (-vt * 0.14) / invSum;
    a.vx -= tx * ft * invMa;
    a.vy -= ty * ft * invMa;
    b.vx += tx * ft * invMb;
    b.vy += ty * ft * invMb;

    // Soft tactile bounce tick on stronger impacts
    if (playAudio && -velAlongNormal > 240) {
      const now = performance.now();
      if (now - this.lastBounceSound > 80) {
        this.lastBounceSound = now;
        playPillBounce(Math.min(1, -velAlongNormal / 700));
      }
    }
  }

  _constrainToPouch(body, b, cx, playAudio) {
    const e = this._getEndpoints(body);
    const pts = [
      { x: e.ax, y: e.ay },
      { x: e.bx, y: e.by },
    ];
    if (body.halfLen < 1) pts.length = 1;

    for (const p of pts) {
      // Gently curved bottom floor forming a natural shallow funnel at center
      const distFromCenter = Math.abs(p.x - cx) / (this.width * 0.45);
      const funnelCurve = Math.max(0, 1 - distFromCenter * distFromCenter);
      const localBottom = b.bottom + funnelCurve * b.funnelDrop;

      // Left wall
      if (p.x - body.r < b.left) {
        const pen = b.left - (p.x - body.r);
        body.x += pen;
        if (body.vx < 0) body.vx *= -0.32;
        body.vy *= 0.94;
      }
      // Right wall
      if (p.x + body.r > b.right) {
        const pen = (p.x + body.r) - b.right;
        body.x -= pen;
        if (body.vx > 0) body.vx *= -0.32;
        body.vy *= 0.94;
      }
      // Bottom floor
      if (p.y + body.r > localBottom) {
        const pen = (p.y + body.r) - localBottom;
        body.y -= pen;
        const hitSpeed = body.vy;
        if (body.vy > 0) body.vy *= -0.22;
        body.vx *= 0.89;
        // Let angled capsules naturally flatten slightly on floor
        const relX = p.x - body.x;
        body.omega += relX * 0.0012;
        if (playAudio && hitSpeed > 280) {
          const now = performance.now();
          if (now - this.lastBounceSound > 80) {
            this.lastBounceSound = now;
            playPillBounce(Math.min(1, hitSpeed / 800));
          }
        }
      }
      // Top wall (only when not currently dropping in from above!)
      if (body.vy < 0 && p.y - body.r < b.top) {
        const pen = b.top - (p.y - body.r);
        body.y += pen;
        body.vy *= -0.25;
      }
    }
  }

  _hitTest(px, py) {
    // Check in reverse render order (topmost pill first)
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const body = this.bodies[i];
      const e = this._getEndpoints(body);
      const cp = closestPointOnSegment(px, py, e.ax, e.ay, e.bx, e.by);
      const hitR = body.r + 8; // generous touch target
      const distSq = (px - cp.x) ** 2 + (py - cp.y) ** 2;
      if (distSq <= hitR * hitR) return body;
    }
    return null;
  }

  _getPointerPos(ev) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top,
    };
  }

  _handlePointerDown(ev) {
    const pos = this._getPointerPos(ev);
    const body = this._hitTest(pos.x, pos.y);
    if (!body) return;

    ev.preventDefault();
    this.canvas.setPointerCapture?.(ev.pointerId);

    this.drag = {
      active: true,
      body,
      pointerId: ev.pointerId,
      offsetX: body.x - pos.x,
      offsetY: body.y - pos.y,
      startX: pos.x,
      startY: pos.y,
      startTime: performance.now(),
      lastX: pos.x,
      lastY: pos.y,
      vx: 0,
      vy: 0,
      moved: false,
    };

    // Bring dragged pill to top
    const idx = this.bodies.indexOf(body);
    if (idx > -1) {
      this.bodies.splice(idx, 1);
      this.bodies.push(body);
    }

    body.vx = 0;
    body.vy = 0;
    body.omega = 0;
    this.canvas.style.cursor = 'grabbing';
  }

  _handlePointerMove(ev) {
    if (!this.drag.active) {
      const pos = this._getPointerPos(ev);
      this.canvas.style.cursor = this._hitTest(pos.x, pos.y) ? 'grab' : 'default';
      return;
    }
    if (ev.pointerId !== this.drag.pointerId) return;

    const pos = this._getPointerPos(ev);
    const dx = pos.x - this.drag.lastX;
    const dy = pos.y - this.drag.lastY;
    const totalDist = Math.hypot(pos.x - this.drag.startX, pos.y - this.drag.startY);
    if (totalDist > 7) this.drag.moved = true;

    this.drag.vx = dx * 38;
    this.drag.vy = dy * 38;
    this.drag.lastX = pos.x;
    this.drag.lastY = pos.y;

    const b = this.drag.body;
    b.x = pos.x + this.drag.offsetX;
    b.y = pos.y + this.drag.offsetY;
    b.vx = this.drag.vx * 0.4;
    b.vy = this.drag.vy * 0.4;
    b.omega += dx * 0.008;
  }

  _handlePointerUp(ev) {
    if (!this.drag.active) return;
    if (ev.pointerId !== this.drag.pointerId) return;

    const body = this.drag.body;
    const elapsed = performance.now() - this.drag.startTime;
    const pullDown = ev.clientY ? this._getPointerPos(ev).y - this.drag.startY : 0;

    if (!this.drag.moved && elapsed < 360) {
      // Crisp tap → open Pill Detail & Micro-Beads View!
      if (this.callbacks.onTapPill) {
        this.callbacks.onTapPill(body.med);
      }
    } else if (pullDown > 95 && body.y > this.height * 0.68) {
      // Pulling a pill straight down out the bottom funnel → quick-take!
      if (this.callbacks.onTakePill) {
        this.callbacks.onTakePill(body.med);
      }
    } else {
      // Fling with momentum
      body.vx = Math.max(-900, Math.min(900, this.drag.vx));
      body.vy = Math.max(-900, Math.min(900, this.drag.vy));
    }

    this.drag.active = false;
    this.drag.body = null;
    this.canvas.style.cursor = 'default';
  }

  render() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Draw pills inside pouch clipped cleanly to the inner cellophane cavity
    const b = this.bounds;
    ctx.save();
    ctx.beginPath();
    const cw = b.right - b.left;
    const ch = b.bottom + b.funnelDrop + 4 - b.top;
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(b.left, b.top, cw, ch, Math.max(18, b.cornerR * 0.72));
    } else {
      ctx.rect(b.left, b.top, cw, ch);
    }
    ctx.clip();

    for (const body of this.bodies) {
      const isDragged = this.drag.active && this.drag.body === body;
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(body.angle);
      if (isDragged) ctx.scale(1.06, 1.06);
      drawPill(ctx, body.med, {
        unit: this.unit,
        angle: body.angle,
        shadow: true,
        shadowScale: isDragged ? 1.55 : 0.95,
      });
      ctx.restore();
    }
    ctx.restore();

    // Draw exiting fly-out pills ON TOP of everything
    for (const ex of this.exiting) {
      ctx.save();
      ctx.translate(ex.x, ex.y);
      ctx.rotate(ex.angle);
      ctx.scale(ex.scale, ex.scale);
      drawPill(ctx, ex.med, {
        unit: this.unit,
        angle: ex.angle,
        shadow: true,
        shadowScale: 1.6,
      });
      ctx.restore();
    }
  }
}
