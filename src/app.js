/**
 * Pouch — Main application controller.
 * Coordinates Pouch View, Detail Micro-Beads View, Frosted Snooze Popover,
 * Weekly Checklist View, Add/Edit Supplement Sheet, Settings, and PWA SW.
 */

import {
  PILL_SHAPES,
  PILL_PALETTES,
  DEFAULT_MEDICATIONS,
  toDateKey,
  getDayName,
  getDayShort,
  addDays,
  getWeekKeys,
  parseTimeMinutes,
  formatMinutes,
  formatTimeDisplay,
  formatNowHHMM,
  isTimeDueNow,
  loadState,
  saveState,
  getDayLog,
  getNextDose,
  getRingSegments,
} from './data.js';
import { drawPill, getPillIconDataURL } from './pills.js';
import { PouchPhysics } from './physics.js';
import { NutrientBeads } from './beads.js';
import {
  setSoundEnabled,
  playTap,
  playTake,
  playUndo,
  playAllTaken,
  haptic,
} from './audio.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// App State
let state = loadState();
let todayKey = toDateKey();
let activeDateKey = todayKey;
let activeView = 'pouch'; // 'pouch' | 'detail' | 'list'
let detailMedId = null;
let editingMedId = null;
let lastAction = null; // { medId, dateKey, prevEntry, type }
let undoTimer = null;
let deferredInstallPrompt = null;
let formShape = 'round';
let formColor = 'yellow';

setSoundEnabled(state.settings.soundEnabled);

// DOM References
const $ = (id) => document.getElementById(id);

const viewPouch = $('view-pouch');
const viewDetail = $('view-detail');
const viewList = $('view-list');

const pouchFrame = $('pouch-frame');
const pouchCanvas = $('pouch-canvas');
const pouchSheen = document.querySelector('.pouch-sheen-img');
const pouchDayTitle = $('pouch-day-title');
const pouchStatusPill = $('pouch-status-pill');
const pouchEmptyState = $('pouch-empty-state');
const btnPreviewTomorrow = $('btn-preview-tomorrow');

const btnRingList = $('btn-ring-list');
const pouchRingSvg = $('pouch-ring-svg');
const ringBadge = $('ring-badge');
const btnNextDoseInfo = $('btn-next-dose-info');
const nextDoseName = $('next-dose-name');
const nextDoseMeta = $('next-dose-meta');
const btnRightAction = $('btn-right-action');
const iconClock = $('icon-clock');
const iconUndo = $('icon-undo');

const snoozeBackdrop = $('snooze-backdrop');
const snoozePopover = $('snooze-popover');

const detailPillCanvas = $('detail-pill-canvas');
const detailTitle = $('detail-title');
const detailSubtitle = $('detail-subtitle');
const tubeRefLabel = $('tube-ref-label');
const beadsCanvas = $('beads-canvas');
const detailNutrients = $('detail-nutrients');
const detailScheduleNote = $('detail-schedule-note');
const detailRingSvg = $('detail-ring-svg');
const btnDetailRing = $('btn-detail-ring');
const btnTakeNow = $('btn-take-now');
const btnDetailClose = $('btn-detail-close');

const listDayTitle = $('list-day-title');
const btnListBack = $('btn-list-back');
const weekStrip = $('week-strip');
const checklistRows = $('checklist-rows');
const btnShowPouch = $('btn-show-pouch');
const btnOpenAdd = $('btn-open-add');
const btnOpenSettings = $('btn-open-settings');

const modalMed = $('modal-med');
const modalMedTitle = $('modal-med-title');
const btnCloseMedModal = $('btn-close-med-modal');
const medForm = $('med-form');
const medPreviewCanvas = $('med-preview-canvas');
const inputMedName = $('input-med-name');
const inputMedSubtitle = $('input-med-subtitle');
const inputMedTime = $('input-med-time');
const inputMedContext = $('input-med-context');
const shapePicker = $('shape-picker');
const colorPicker = $('color-picker');
const btnDeleteMed = $('btn-delete-med');

const modalSettings = $('modal-settings');
const btnCloseSettingsModal = $('btn-close-settings-modal');
const toggleSound = $('toggle-sound');
const toggleNotifs = $('toggle-notifs');
const btnEnableTilt = $('btn-enable-tilt');
const btnInstallPwa = $('btn-install-pwa');
const btnResetToday = $('btn-reset-today');
const btnResetDefaults = $('btn-reset-defaults');
const settingsToast = $('settings-toast');
const appToast = $('app-toast');

// Physics Engines
const physics = new PouchPhysics(pouchCanvas, {
  onTapPill: (med) => {
    playTap();
    openDetail(med.id);
  },
  onTakePill: (med) => {
    takeDose(med.id);
  },
});

const beadsSim = new NutrientBeads(beadsCanvas, {
  onProgress: (pcts) => {
    const nodes = detailNutrients.querySelectorAll('.nut-pct');
    pcts.forEach((p, idx) => {
      if (nodes[idx]) nodes[idx].textContent = `${p}%`;
    });
  },
});

// ==================== HELPERS ====================

let toastTimer = null;
function showToast(msg) {
  appToast.textContent = msg;
  appToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    appToast.hidden = true;
  }, 2400);
}

/**
 * Renders a crisp multi-colored segmented circular SVG progress ring.
 */
function renderSegmentedRing(svgEl, { total, taken }, size = 56, strokeWidth = 3.2) {
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const count = Math.max(1, total);
  const gap = count > 1 ? 5.2 : 0;
  const segLen = Math.max(2, circ / count - gap);

  svgEl.innerHTML = '';

  // Subtle base track circle
  const bg = document.createElementNS(SVG_NS, 'circle');
  bg.setAttribute('cx', cx);
  bg.setAttribute('cy', cy);
  bg.setAttribute('r', r);
  bg.setAttribute('fill', 'none');
  bg.setAttribute('stroke', 'rgba(20, 22, 28, 0.08)');
  bg.setAttribute('stroke-width', strokeWidth);
  svgEl.appendChild(bg);

  // Colored taken arcs
  taken.forEach((item, idx) => {
    const seg = document.createElementNS(SVG_NS, 'circle');
    seg.setAttribute('cx', cx);
    seg.setAttribute('cy', cy);
    seg.setAttribute('r', r);
    seg.setAttribute('fill', 'none');
    seg.setAttribute('stroke', item.color);
    seg.setAttribute('stroke-width', strokeWidth);
    seg.setAttribute('stroke-linecap', 'round');
    const dashOffset = -(idx * (circ / count));
    seg.setAttribute('stroke-dasharray', `${segLen} ${circ - segLen}`);
    seg.setAttribute('stroke-dashoffset', String(dashOffset));
    seg.style.transition = 'stroke-dashoffset 0.35s ease, opacity 0.25s ease';
    svgEl.appendChild(seg);
  });
}

function getDoseMetaString(med, entry, dateKey) {
  const isToday = dateKey === todayKey;
  if (entry?.status === 'taken') {
    return `Taken at ${entry.takenAt || formatTimeDisplay(med.time)}`;
  }
  if (entry?.status === 'skipped') {
    return 'Skipped today';
  }
  const effTime = entry?.movedTo || med.time;
  if (entry?.movedTo) {
    return `${formatTimeDisplay(effTime)}, moved from ${formatTimeDisplay(med.time)}`;
  }
  if (isTimeDueNow(effTime, isToday)) {
    return med.context ? `Now, ${med.context}` : 'Due now';
  }
  return med.context ? `${formatTimeDisplay(effTime)}, ${med.context}` : formatTimeDisplay(effTime);
}

function getNextOrder(dateKey) {
  const log = getDayLog(state, dateKey);
  let maxOrder = 0;
  Object.values(log).forEach((e) => {
    if (e?.order && e.order > maxOrder) maxOrder = e.order;
  });
  return maxOrder + 1;
}

// ==================== VIEW RENDERING ====================

function updatePouchUI({ animateDrop = false } = {}) {
  const info = getNextDose(state, activeDateKey);
  const ringData = getRingSegments(state, activeDateKey);
  const isToday = activeDateKey === todayKey;
  const isFuture = activeDateKey > todayKey;

  pouchDayTitle.textContent = getDayName(activeDateKey);

  // Status pill badge next to day title
  if (info.totalCount === 0) {
    pouchStatusPill.textContent = 'Add pills';
  } else if (info.remaining.length === 0) {
    pouchStatusPill.textContent = 'All taken';
  } else if (isFuture && info.next) {
    pouchStatusPill.textContent = `From ${formatTimeDisplay(info.next.effectiveTime)}`;
  } else if (isToday) {
    pouchStatusPill.textContent = `${info.remaining.length} left today`;
  } else {
    pouchStatusPill.textContent = `${info.remaining.length} left`;
  }

  // Empty pouch state
  pouchEmptyState.hidden = info.remaining.length > 0;

  // Ring progress indicator
  renderSegmentedRing(pouchRingSvg, ringData, 56, 3.2);
  renderSegmentedRing(detailRingSvg, ringData, 56, 3.2);
  const allComplete = info.totalCount > 0 && info.takenCount === info.totalCount;
  btnRingList.classList.toggle('is-complete', allComplete);
  btnDetailRing.classList.toggle('is-complete', allComplete);

  // Center bottom label
  if (info.next) {
    nextDoseName.textContent = info.next.med.name;
    nextDoseMeta.textContent = getDoseMetaString(info.next.med, info.next.entry, activeDateKey);
  } else if (info.totalCount === 0) {
    nextDoseName.textContent = 'No supplements';
    nextDoseMeta.textContent = 'Tap ring to add your regimen';
  } else {
    const tomorrowFirst = getNextDose(state, addDays(activeDateKey, 1)).all[0];
    nextDoseName.textContent = 'All taken';
    nextDoseMeta.textContent = tomorrowFirst
      ? `${tomorrowFirst.med.name} tomorrow, ${formatTimeDisplay(tomorrowFirst.med.time)}`
      : 'See you tomorrow';
  }

  // Sync physics canvas
  const remainingMeds = info.remaining.map((r) => r.med);
  physics.setMedications(remainingMeds, {
    animateDrop,
    nextId: info.next?.med.id || null,
  });

  // Update right button state (Undo vs Clock)
  const showUndo = Boolean(lastAction && lastAction.dateKey === activeDateKey);
  syncRightActionIcon(showUndo);
}

function syncRightActionIcon(showUndo) {
  btnRightAction.classList.toggle('is-undo', showUndo);
  if (showUndo) {
    iconClock.setAttribute('hidden', '');
    iconUndo.removeAttribute('hidden');
    btnRightAction.setAttribute('aria-label', 'Undo last action');
  } else {
    iconClock.removeAttribute('hidden');
    iconUndo.setAttribute('hidden', '');
    btnRightAction.setAttribute('aria-label', 'Snooze or skip dose');
  }
}

function flashRingBadge(palette) {
  ringBadge.style.background = palette.base;
  ringBadge.style.color = palette.id === 'white' || palette.id === 'yellow' ? '#1b1b1f' : '#ffffff';
  ringBadge.classList.add('is-show');
  btnRingList.classList.add('is-pulse');
  setTimeout(() => {
    ringBadge.classList.remove('is-show');
    btnRingList.classList.remove('is-pulse');
  }, 680);
}

function setUndoState(action) {
  lastAction = action;
  clearTimeout(undoTimer);
  syncRightActionIcon(Boolean(action));
  if (action) {
    undoTimer = setTimeout(() => {
      lastAction = null;
      syncRightActionIcon(false);
    }, 9000);
  }
}

// ==================== CORE ACTIONS ====================

function takeDose(medId) {
  const med = state.medications.find((m) => m.id === medId);
  if (!med) return;
  const log = getDayLog(state, activeDateKey);
  const prevEntry = log[medId] ? { ...log[medId] } : null;

  if (prevEntry?.status === 'taken') return;

  const palette = PILL_PALETTES[med.color] || PILL_PALETTES.yellow;
  playTake();

  // Save taken log immediately
  log[medId] = {
    status: 'taken',
    takenAt: formatNowHHMM(),
    order: getNextOrder(activeDateKey),
    movedTo: prevEntry?.movedTo || undefined,
  };
  saveState(state);
  setUndoState({ medId, dateKey: activeDateKey, prevEntry, type: 'take' });

  // Return to pouch if currently in detail view so the user enjoys the fly-out!
  const wasInDetail = activeView === 'detail';
  if (wasInDetail) {
    closeDetail();
  }

  // Trigger fly-out pill animation toward the bottom-left progress ring
  physics.popOutPill(medId, () => {
    flashRingBadge(palette);
    updatePouchUI({ animateDrop: false });
    const info = getNextDose(state, activeDateKey);
    if (info.totalCount > 0 && info.remaining.length === 0) {
      playAllTaken();
    }
  });

  // Update list immediately if open
  if (activeView === 'list') {
    renderListView();
  } else {
    // Update next label & header count smoothly
    const info = getNextDose(state, activeDateKey);
    pouchStatusPill.textContent = info.remaining.length === 0
      ? 'All taken'
      : `${info.remaining.length} left today`;
    if (info.next) {
      nextDoseName.textContent = info.next.med.name;
      nextDoseMeta.textContent = getDoseMetaString(info.next.med, info.next.entry, activeDateKey);
      physics.setNextMedId(info.next.med.id);
    } else {
      const tomorrowFirst = getNextDose(state, addDays(activeDateKey, 1)).all[0];
      nextDoseName.textContent = 'All taken';
      nextDoseMeta.textContent = tomorrowFirst
        ? `${tomorrowFirst.med.name} tomorrow, ${formatTimeDisplay(tomorrowFirst.med.time)}`
        : 'See you tomorrow';
    }
  }
}

function undoLastAction() {
  if (!lastAction) return;
  const { medId, dateKey, prevEntry, type } = lastAction;
  const med = state.medications.find((m) => m.id === medId);
  const log = getDayLog(state, dateKey);

  playUndo();
  if (prevEntry) {
    log[medId] = prevEntry;
  } else {
    delete log[medId];
  }
  saveState(state);
  setUndoState(null);

  if (med && dateKey === activeDateKey && (type === 'take' || type === 'skip')) {
    physics.dropInPill(med);
    updatePouchUI({ animateDrop: false });
    showToast(`Restored ${med.name}`);
  } else {
    updatePouchUI({ animateDrop: false });
  }
  if (activeView === 'list') renderListView();
}

function snoozeNextDose(option) {
  closeSnoozePopover();
  const info = getNextDose(state, activeDateKey);
  if (!info.next) return;
  const { med, entry, effectiveTime } = info.next;
  const log = getDayLog(state, activeDateKey);
  const prevEntry = entry ? { ...entry } : null;

  if (option === 'skip') {
    playTap();
    log[med.id] = { status: 'skipped' };
    saveState(state);
    setUndoState({ medId: med.id, dateKey: activeDateKey, prevEntry, type: 'skip' });
    physics.popOutPill(med.id, () => updatePouchUI({ animateDrop: false }));
    showToast(`Skipped ${med.name} today`);
    return;
  }

  const deltaMinutes = Number(option);
  const baseMinutes = Math.max(
    parseTimeMinutes(effectiveTime),
    parseTimeMinutes(formatNowHHMM())
  );
  const movedTo = formatMinutes(baseMinutes + deltaMinutes);

  playTap();
  log[med.id] = {
    ...(entry || {}),
    status: 'pending',
    movedTo,
  };
  saveState(state);
  setUndoState({ medId: med.id, dateKey: activeDateKey, prevEntry, type: 'snooze' });
  updatePouchUI({ animateDrop: false });
  showToast(`Moved ${med.name} to ${movedTo}`);
}

function toggleDoseInList(medId) {
  const log = getDayLog(state, activeDateKey);
  const existing = log[medId];
  if (existing?.status === 'taken') {
    playUndo();
    delete log[medId];
  } else {
    playTake();
    log[medId] = {
      status: 'taken',
      takenAt: formatNowHHMM(),
      order: getNextOrder(activeDateKey),
    };
  }
  saveState(state);
  renderListView();
  updatePouchUI({ animateDrop: false });
}

// ==================== DETAIL VIEW ====================

function openDetail(medId) {
  const med = state.medications.find((m) => m.id === medId);
  if (!med) return;
  detailMedId = medId;
  activeView = 'detail';
  closeSnoozePopover();

  viewDetail.hidden = false;
  detailTitle.textContent = med.name;
  detailSubtitle.textContent = med.subtitle || 'Daily supplement';
  tubeRefLabel.textContent = med.referenceLabel || "A day's need";

  const entry = (state.logs[activeDateKey] || {})[med.id] || null;
  detailScheduleNote.textContent = getDoseMetaString(med, entry, activeDateKey);

  const isTaken = entry?.status === 'taken';
  btnTakeNow.textContent = isTaken ? 'Mark untaken' : 'Take now';
  btnTakeNow.classList.toggle('is-taken', isTaken);

  // Render crisp hero 3D pill on detail canvas
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = 220;
  const ch = 132;
  detailPillCanvas.width = cw * dpr;
  detailPillCanvas.height = ch * dpr;
  const ctx = detailPillCanvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.translate(cw / 2, ch / 2);
  const heroTilt = med.shape === 'capsule' ? -0.35 : med.shape === 'softgel' ? -0.25 : 0;
  ctx.rotate(heroTilt);
  drawPill(ctx, { ...med, size: 1.0 }, {
    unit: med.shape === 'round' ? 40 : 34,
    angle: heroTilt,
    shadow: true,
    shadowScale: 1.25,
  });
  ctx.restore();

  // Render nutrient table rows (starting at 0% so they count up with the beads!)
  const nutrients = (med.nutrients && med.nutrients.length === 3)
    ? med.nutrients
    : [
        { name: 'Active complex', amount: '1 dose', pct: 100, color: 'red' },
        { name: 'Absorption aid', amount: '50 mg', pct: 60, color: 'yellow' },
        { name: 'Trace minerals', amount: '10 mg', pct: 25, color: 'blue' },
      ];

  detailNutrients.innerHTML = nutrients
    .map(
      (n) => `
      <li class="nutrient-row">
        <span class="dot dot-${n.color || 'red'}"></span>
        <span class="nut-name">${escapeHtml(n.name)}</span>
        <span class="nut-amount">${escapeHtml(n.amount)}</span>
        <span class="nut-pct">0%</span>
      </li>`
    )
    .join('');

  // Render persistent ring inside detail view
  renderSegmentedRing(detailRingSvg, getRingSegments(state, activeDateKey), 56, 3.2);

  // Start micro-bead pouring simulation after layout paints
  requestAnimationFrame(() => {
    const cards = Array.from(viewDetail.querySelectorAll('.tube-card'));
    const rects = cards.map((c) => c.getBoundingClientRect());
    beadsSim.start(nutrients, rects);
  });
}

function closeDetail() {
  beadsSim.stop();
  viewDetail.hidden = true;
  detailMedId = null;
  if (activeView === 'detail') {
    activeView = 'pouch';
  }
}

// ==================== SNOOZE POPOVER ====================

function openSnoozePopover() {
  const info = getNextDose(state, activeDateKey);
  if (!info.next) {
    showToast('No remaining doses to snooze');
    return;
  }
  const baseMin = Math.max(
    parseTimeMinutes(info.next.effectiveTime),
    parseTimeMinutes(formatNowHHMM())
  );
  $('snooze-time-240').textContent = formatMinutes(baseMin + 240);
  $('snooze-time-60').textContent = formatMinutes(baseMin + 60);
  $('snooze-time-30').textContent = formatMinutes(baseMin + 30);

  snoozeBackdrop.hidden = false;
  snoozePopover.hidden = false;
  playTap();
}

function closeSnoozePopover() {
  snoozeBackdrop.hidden = true;
  snoozePopover.hidden = true;
}

// ==================== DAILY CHECKLIST & WEEK VIEW ====================

function openListView() {
  closeSnoozePopover();
  beadsSim.stop();
  viewDetail.hidden = true;
  activeView = 'list';
  viewList.hidden = false;
  playTap();
  renderListView();
}

function closeListView({ animateDrop = false } = {}) {
  activeView = 'pouch';
  viewList.hidden = true;
  playTap();
  updatePouchUI({ animateDrop });
}

function renderListView() {
  listDayTitle.textContent = getDayName(activeDateKey);

  // 7-day segmented ring strip (Mon -> Sun)
  const weekKeys = getWeekKeys(activeDateKey);
  weekStrip.innerHTML = '';
  weekKeys.forEach((key) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'week-day-btn';
    if (key === activeDateKey) btn.classList.add('is-selected');
    if (key === todayKey) btn.classList.add('is-today');

    const wrap = document.createElement('div');
    wrap.className = 'week-ring-wrap';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 40 40');
    renderSegmentedRing(svg, getRingSegments(state, key), 40, 2.8);
    wrap.appendChild(svg);

    const label = document.createElement('span');
    label.className = 'week-day-letter';
    label.textContent = getDayShort(key);

    btn.appendChild(wrap);
    btn.appendChild(label);
    btn.addEventListener('click', () => {
      playTap();
      activeDateKey = key;
      renderListView();
    });
    weekStrip.appendChild(btn);
  });

  // Medication rows sorted by effective scheduled time
  const info = getNextDose(state, activeDateKey);
  checklistRows.innerHTML = '';

  info.all.forEach(({ med, entry }) => {
    const li = document.createElement('li');
    li.className = 'check-row';
    if (entry?.status === 'skipped') li.classList.add('is-skipped');

    const iconWrap = document.createElement('div');
    iconWrap.className = 'check-row-pill';
    const img = document.createElement('img');
    img.src = getPillIconDataURL(med, 52);
    img.alt = '';
    iconWrap.appendChild(img);

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'check-row-main';
    mainBtn.innerHTML = `
      <span class="check-row-name">${escapeHtml(med.name)}</span>
      <span class="check-row-meta">${escapeHtml(getDoseMetaString(med, entry, activeDateKey))}</span>
    `;
    mainBtn.addEventListener('click', () => {
      playTap();
      openDetail(med.id);
    });

    const actions = document.createElement('div');
    actions.className = 'check-row-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'row-edit-btn';
    editBtn.setAttribute('aria-label', `Edit ${med.name}`);
    editBtn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 20h9"></path>
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
      </svg>`;
    editBtn.addEventListener('click', () => openMedModal(med.id));

    const toggle = document.createElement('button');
    toggle.type = 'button';
    const isTaken = entry?.status === 'taken';
    toggle.className = `check-toggle${isTaken ? ' is-checked' : ''}`;
    toggle.setAttribute('aria-label', isTaken ? `Mark ${med.name} untaken` : `Mark ${med.name} taken`);
    toggle.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>`;
    toggle.addEventListener('click', () => toggleDoseInList(med.id));

    actions.appendChild(editBtn);
    actions.appendChild(toggle);

    li.appendChild(iconWrap);
    li.appendChild(mainBtn);
    li.appendChild(actions);
    checklistRows.appendChild(li);
  });
}

// ==================== ADD / EDIT SUPPLEMENT MODAL ====================

function renderMedPreview() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = 120;
  const h = 80;
  medPreviewCanvas.width = w * dpr;
  medPreviewCanvas.height = h * dpr;
  const ctx = medPreviewCanvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const tilt = formShape === 'capsule' ? -0.35 : formShape === 'softgel' ? -0.25 : 0;
  ctx.rotate(tilt);
  drawPill(ctx, { shape: formShape, color: formColor, size: 1.0 }, {
    unit: formShape === 'round' ? 24 : 21,
    angle: tilt,
    shadow: true,
    shadowScale: 0.7,
  });
  ctx.restore();
}

function renderPickers() {
  shapePicker.innerHTML = '';
  PILL_SHAPES.forEach((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `shape-chip${formShape === s.id ? ' is-active' : ''}`;
    b.textContent = s.label;
    b.addEventListener('click', () => {
      formShape = s.id;
      renderPickers();
      renderMedPreview();
    });
    shapePicker.appendChild(b);
  });

  colorPicker.innerHTML = '';
  Object.values(PILL_PALETTES).forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `color-swatch${formColor === p.id ? ' is-active' : ''}`;
    b.style.background = p.swatch;
    b.setAttribute('aria-label', p.label);
    b.addEventListener('click', () => {
      formColor = p.id;
      renderPickers();
      renderMedPreview();
    });
    colorPicker.appendChild(b);
  });
}

function openMedModal(medId = null) {
  editingMedId = medId;
  const med = medId ? state.medications.find((m) => m.id === medId) : null;

  modalMedTitle.textContent = med ? 'Edit supplement' : 'Add supplement';
  btnDeleteMed.hidden = !med;

  inputMedName.value = med?.name || '';
  inputMedSubtitle.value = med?.subtitle || '';
  inputMedTime.value = med?.time || '09:00';
  inputMedContext.value = med?.context || 'with water';
  formShape = med?.shape || 'round';
  formColor = med?.color || 'emerald';

  const nuts = med?.nutrients || [
    { name: '', amount: '', pct: 100 },
    { name: '', amount: '', pct: 50 },
    { name: '', amount: '', pct: 25 },
  ];
  for (let i = 0; i < 3; i++) {
    $(`nut-${i}-name`).value = nuts[i]?.name || '';
    $(`nut-${i}-amt`).value = nuts[i]?.amount || '';
    $(`nut-${i}-pct`).value = nuts[i]?.pct ?? '';
  }

  renderPickers();
  renderMedPreview();
  modalMed.hidden = false;
}

function closeMedModal() {
  modalMed.hidden = true;
  editingMedId = null;
}

medForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = inputMedName.value.trim();
  if (!name) return;

  const colors = ['red', 'yellow', 'blue'];
  const nutrients = [0, 1, 2].map((i) => ({
    name: $(`nut-${i}-name`).value.trim() || `Nutrient ${i + 1}`,
    amount: $(`nut-${i}-amt`).value.trim() || '1 serving',
    pct: Math.max(0, Math.min(500, Number($(`nut-${i}-pct`).value) || 0)),
    color: colors[i],
  }));

  if (editingMedId) {
    const med = state.medications.find((m) => m.id === editingMedId);
    if (med) {
      med.name = name;
      med.subtitle = inputMedSubtitle.value.trim() || 'Daily supplement';
      med.time = inputMedTime.value || '09:00';
      med.context = inputMedContext.value.trim();
      med.shape = formShape;
      med.color = formColor;
      med.nutrients = nutrients;
    }
    showToast(`Updated ${name}`);
  } else {
    state.medications.push({
      id: `med-${Date.now()}`,
      name,
      subtitle: inputMedSubtitle.value.trim() || 'Daily supplement',
      shape: formShape,
      color: formColor,
      size: 0.96,
      time: inputMedTime.value || '09:00',
      context: inputMedContext.value.trim(),
      referenceLabel: "A day's need",
      nutrients,
    });
    showToast(`Added ${name}`);
  }

  saveState(state);
  playTake();
  closeMedModal();
  renderListView();
  updatePouchUI({ animateDrop: !editingMedId });
});

btnDeleteMed.addEventListener('click', () => {
  if (!editingMedId) return;
  state.medications = state.medications.filter((m) => m.id !== editingMedId);
  Object.keys(state.logs).forEach((k) => {
    delete state.logs[k][editingMedId];
  });
  saveState(state);
  closeMedModal();
  renderListView();
  updatePouchUI({ animateDrop: false });
  showToast('Supplement removed');
});

// ==================== SETTINGS ====================

function openSettings() {
  toggleSound.checked = state.settings.soundEnabled;
  toggleNotifs.checked = state.settings.notificationsEnabled;
  settingsToast.textContent = '';
  btnInstallPwa.hidden = !deferredInstallPrompt;
  modalSettings.hidden = false;
}

function closeSettings() {
  modalSettings.hidden = true;
}

toggleSound.addEventListener('change', () => {
  state.settings.soundEnabled = toggleSound.checked;
  setSoundEnabled(toggleSound.checked);
  saveState(state);
  if (toggleSound.checked) playTap();
});

toggleNotifs.addEventListener('change', async () => {
  if (toggleNotifs.checked) {
    if (!('Notification' in window)) {
      settingsToast.textContent = 'Notifications are not supported in this browser.';
      toggleNotifs.checked = false;
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      settingsToast.textContent = 'Allow notifications in browser settings to receive reminders.';
      toggleNotifs.checked = false;
      return;
    }
    settingsToast.textContent = 'Reminders enabled while Pouch is open.';
  } else {
    settingsToast.textContent = 'Reminders paused.';
  }
  state.settings.notificationsEnabled = toggleNotifs.checked;
  saveState(state);
});

btnEnableTilt.addEventListener('click', () => {
  physics.enableTilt();
  settingsToast.textContent = 'Tilt physics enabled — gently tilt your phone!';
  haptic(12);
});

btnInstallPwa.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  btnInstallPwa.hidden = true;
});

btnResetToday.addEventListener('click', () => {
  state.logs[activeDateKey] = {};
  saveState(state);
  closeSettings();
  closeListView({ animateDrop: true });
  showToast("Refilled today's pouch");
});

btnResetDefaults.addEventListener('click', () => {
  localStorage.removeItem('pouch_med_tracker_v1');
  state = loadState();
  activeDateKey = toDateKey();
  todayKey = activeDateKey;
  setSoundEnabled(state.settings.soundEnabled);
  closeSettings();
  closeListView({ animateDrop: true });
  showToast('Default supplements restored');
});

// ==================== EVENT WIRING ====================

btnRingList.addEventListener('click', openListView);
btnDetailRing.addEventListener('click', openListView);
pouchStatusPill.addEventListener('click', openListView);

btnNextDoseInfo.addEventListener('click', () => {
  const info = getNextDose(state, activeDateKey);
  if (info.next) {
    playTap();
    openDetail(info.next.med.id);
  } else {
    openListView();
  }
});

btnRightAction.addEventListener('click', () => {
  if (lastAction && lastAction.dateKey === activeDateKey) {
    undoLastAction();
  } else if (!snoozePopover.hidden) {
    closeSnoozePopover();
  } else {
    openSnoozePopover();
  }
});

snoozeBackdrop.addEventListener('click', closeSnoozePopover);
snoozePopover.querySelectorAll('.snooze-option').forEach((btn) => {
  btn.addEventListener('click', () => snoozeNextDose(btn.dataset.snooze));
});

btnTakeNow.addEventListener('click', () => {
  if (!detailMedId) return;
  const entry = (state.logs[activeDateKey] || {})[detailMedId];
  if (entry?.status === 'taken') {
    toggleDoseInList(detailMedId);
    closeDetail();
    physics.dropInPill(state.medications.find((m) => m.id === detailMedId));
  } else {
    takeDose(detailMedId);
  }
});

btnDetailClose.addEventListener('click', () => {
  playTap();
  closeDetail();
});

btnListBack.addEventListener('click', () => closeListView());
btnShowPouch.addEventListener('click', () => closeListView());
btnOpenAdd.addEventListener('click', () => openMedModal(null));
btnOpenSettings.addEventListener('click', openSettings);
btnCloseMedModal.addEventListener('click', closeMedModal);
btnCloseSettingsModal.addEventListener('click', closeSettings);

modalMed.addEventListener('click', (e) => {
  if (e.target === modalMed) closeMedModal();
});
modalSettings.addEventListener('click', (e) => {
  if (e.target === modalSettings) closeSettings();
});

btnPreviewTomorrow.addEventListener('click', () => {
  playTap();
  activeDateKey = addDays(activeDateKey, 1);
  setUndoState(null);
  updatePouchUI({ animateDrop: true });
});

// Subtle specular parallax on pointer movement over the pouch
pouchFrame.addEventListener('pointermove', (e) => {
  if (!pouchSheen) return;
  const r = pouchFrame.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  pouchSheen.style.transform = `translate(${nx * -4}px, ${ny * -3}px)`;
});

pouchFrame.addEventListener('pointerleave', () => {
  if (pouchSheen) pouchSheen.style.transform = '';
});

// Resize listener
window.addEventListener('resize', () => {
  physics.resize();
});

// Keyboard Escape closes active overlay
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!modalMed.hidden) closeMedModal();
    else if (!modalSettings.hidden) closeSettings();
    else if (!snoozePopover.hidden) closeSnoozePopover();
    else if (activeView === 'detail') closeDetail();
    else if (activeView === 'list') closeListView();
  }
});

// Periodic reminder check (every 60s while app is open)
const notifiedIds = new Set();
setInterval(() => {
  if (!state.settings.notificationsEnabled || !('Notification' in window) || Notification.permission !== 'granted') return;
  const nowKey = toDateKey();
  if (nowKey !== todayKey) {
    todayKey = nowKey;
    notifiedIds.clear();
  }
  const nowHHMM = formatNowHHMM();
  const info = getNextDose(state, todayKey);
  info.remaining.forEach(({ med, effectiveTime }) => {
    const token = `${todayKey}_${med.id}_${effectiveTime}`;
    if (!notifiedIds.has(token) && formatTimeDisplay(effectiveTime) === nowHHMM) {
      notifiedIds.add(token);
      new Notification(`Time for ${med.name}`, {
        body: med.context ? `Scheduled ${med.context}` : 'Tap to log your dose',
        icon: 'icons/icon-192.png',
      });
    }
  });
}, 60000);

// PWA install prompt
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!modalSettings.hidden) btnInstallPwa.hidden = false;
});

// Register Service Worker for offline PWA support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ==================== BOOT ====================
physics.resize();
updatePouchUI({ animateDrop: true });
physics.start();
