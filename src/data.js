/**
 * Data store, default supplement regimen, palettes, and persistence helpers.
 * Fully offline-first via localStorage with rolling 7-day history.
 */

export const STORAGE_KEY = 'pouch_med_tracker_v1';

export const PILL_SHAPES = [
  { id: 'round', label: 'Round tablet' },
  { id: 'softgel', label: 'Softgel' },
  { id: 'capsule', label: 'Two-tone capsule' },
  { id: 'caplet', label: 'Caplet' },
];

export const PILL_PALETTES = {
  yellow: {
    id: 'yellow',
    label: 'Sunny Yellow',
    swatch: '#F7CE2E',
    ring: '#F4C414',
    base: '#FFD942',
    light: '#FFF1A8',
    mid: '#F2BC14',
    dark: '#C98E04',
    rim: '#E3A70B',
    glow: 'rgba(247, 206, 46, 0.38)',
  },
  amber: {
    id: 'amber',
    label: 'Golden Amber',
    swatch: '#F5A623',
    ring: '#F5A016',
    base: '#FFBA3B',
    light: '#FFE7A3',
    mid: '#E68A00',
    dark: '#A85200',
    rim: '#CC7100',
    glow: 'rgba(245, 166, 35, 0.44)',
  },
  red: {
    id: 'red',
    label: 'Crimson Red',
    swatch: '#EE3E38',
    ring: '#EB3B35',
    base: '#F74942',
    light: '#FF9E99',
    mid: '#D92622',
    dark: '#931312',
    rim: '#B81C19',
    glow: 'rgba(238, 62, 56, 0.38)',
  },
  blue: {
    id: 'blue',
    label: 'Sky Blue',
    swatch: '#578BF7',
    ring: '#4F84F5',
    base: '#6093FA',
    light: '#BDD5FF',
    mid: '#386CE0',
    dark: '#1D44A3',
    rim: '#2D59C4',
    glow: 'rgba(87, 139, 247, 0.38)',
  },
  white: {
    id: 'white',
    label: 'Porcelain White',
    swatch: '#DFE3EA',
    ring: '#B8C0CC',
    base: '#F6F7F9',
    light: '#FFFFFF',
    mid: '#E4E7EC',
    dark: '#BFC5CF',
    rim: '#CFD4DC',
    glow: 'rgba(184, 192, 204, 0.36)',
  },
  emerald: {
    id: 'emerald',
    label: 'Mint Emerald',
    swatch: '#2BB673',
    ring: '#25A868',
    base: '#34C782',
    light: '#A8F0CB',
    mid: '#1F965C',
    dark: '#105E38',
    rim: '#187B4B',
    glow: 'rgba(43, 182, 115, 0.36)',
  },
  coral: {
    id: 'coral',
    label: 'Warm Coral',
    swatch: '#FF785A',
    ring: '#F46A4D',
    base: '#FF856B',
    light: '#FFC9BD',
    mid: '#E05136',
    dark: '#9C2A17',
    rim: '#C43E25',
    glow: 'rgba(255, 120, 90, 0.38)',
  },
};

export const BEAD_COLORS = {
  red: { base: '#E96A62', light: '#FFB5AF', dark: '#BD423A' },
  yellow: { base: '#F4D150', light: '#FFF2AF', dark: '#CCA016' },
  blue: { base: '#6098F8', light: '#BDD8FF', dark: '#3064C9' },
};

export const DEFAULT_MEDICATIONS = [
  {
    id: 'med-vit-d',
    name: 'Vitamin D',
    subtitle: 'For strong bones and muscles',
    shape: 'round',
    color: 'yellow',
    size: 1.04,
    time: '09:30',
    context: 'with breakfast',
    referenceLabel: "A day's need",
    nutrients: [
      { name: 'Vitamin D3', amount: '25 µg', pct: 125, color: 'red' },
      { name: 'Vitamin K2', amount: '72 µg', pct: 60, color: 'yellow' },
      { name: 'Calcium', amount: '260 mg', pct: 20, color: 'blue' },
    ],
  },
  {
    id: 'med-omega-lunch',
    name: 'Omega 3',
    subtitle: 'Essential EPA & DHA fatty acids',
    shape: 'softgel',
    color: 'amber',
    size: 0.96,
    time: '13:00',
    context: 'with lunch',
    referenceLabel: "A day's need",
    nutrients: [
      { name: 'EPA', amount: '600 mg', pct: 92, color: 'red' },
      { name: 'DHA', amount: '400 mg', pct: 74, color: 'yellow' },
      { name: 'Vitamin E', amount: '6 mg', pct: 40, color: 'blue' },
    ],
  },
  {
    id: 'med-iron',
    name: 'Iron',
    subtitle: 'Supports energy and oxygen flow',
    shape: 'round',
    color: 'red',
    size: 0.88,
    time: '16:00',
    context: 'between meals',
    referenceLabel: "A day's need",
    nutrients: [
      { name: 'Iron', amount: '18 mg', pct: 100, color: 'red' },
      { name: 'Vitamin C', amount: '60 mg', pct: 67, color: 'yellow' },
      { name: 'Folate', amount: '200 µg', pct: 50, color: 'blue' },
    ],
  },
  {
    id: 'med-probiotic',
    name: 'Probiotic',
    subtitle: 'Live cultures for your gut',
    shape: 'capsule',
    color: 'blue',
    size: 1.0,
    time: '18:30',
    context: 'before dinner',
    referenceLabel: '10 billion',
    nutrients: [
      { name: 'Acidophilus', amount: '4.5 billion', pct: 45, color: 'red' },
      { name: 'Lactis', amount: '3.5 billion', pct: 35, color: 'yellow' },
      { name: 'Rhamnosus', amount: '2 billion', pct: 20, color: 'blue' },
    ],
  },
  {
    id: 'med-omega-dinner',
    name: 'Omega 3',
    subtitle: 'Heart, brain and joint support',
    shape: 'softgel',
    color: 'amber',
    size: 0.96,
    time: '19:30',
    context: 'with dinner',
    referenceLabel: "A day's need",
    nutrients: [
      { name: 'EPA', amount: '600 mg', pct: 92, color: 'red' },
      { name: 'DHA', amount: '400 mg', pct: 74, color: 'yellow' },
      { name: 'Vitamin E', amount: '6 mg', pct: 40, color: 'blue' },
    ],
  },
  {
    id: 'med-magnesium',
    name: 'Magnesium',
    subtitle: 'Calm recovery and restful sleep',
    shape: 'caplet',
    color: 'white',
    size: 1.0,
    time: '22:00',
    context: 'before bed',
    referenceLabel: "A day's need",
    nutrients: [
      { name: 'Glycinate', amount: '280 mg', pct: 70, color: 'red' },
      { name: 'Zinc', amount: '8 mg', pct: 72, color: 'yellow' },
      { name: 'Vitamin B6', amount: '1.4 mg', pct: 82, color: 'blue' },
    ],
  },
];

const WEEKDAYS_FULL = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];
const WEEKDAYS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function toDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function getDayName(dateKey) {
  return WEEKDAYS_FULL[fromDateKey(dateKey).getDay()];
}

export function getDayShort(dateKey) {
  return WEEKDAYS_SHORT[fromDateKey(dateKey).getDay()];
}

export function addDays(dateKey, delta) {
  const dt = fromDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

/**
 * Returns the 7 date keys for the week (Mon -> Sun) containing anchorKey.
 */
export function getWeekKeys(anchorKey = toDateKey()) {
  const dt = fromDateKey(anchorKey);
  const dow = dt.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(dt);
  monday.setDate(dt.getDate() + offsetToMonday);
  const keys = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    keys.push(toDateKey(d));
  }
  return keys;
}

export function parseTimeMinutes(hhmm) {
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatMinutes(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

export function formatTimeDisplay(hhmm) {
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  return `${h}:${String(m).padStart(2, '0')}`;
}

export function formatNowHHMM() {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Compute effective scheduled time string for a dose log entry.
 */
export function getEffectiveTime(med, entry) {
  if (entry && entry.movedTo) return entry.movedTo;
  return med.time;
}

export function isTimeDueNow(effectiveHHMM, isToday) {
  if (!isToday) return false;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const schedMin = parseTimeMinutes(effectiveHHMM);
  return schedMin <= nowMin + 15;
}

function createSeededState() {
  const todayKey = toDateKey();
  const weekKeys = getWeekKeys(todayKey);
  const logs = {};

  // Seed prior days of the current week so the ring strip feels alive & rich on first open
  weekKeys.forEach((key) => {
    if (key < todayKey) {
      logs[key] = {};
      DEFAULT_MEDICATIONS.forEach((med, idx) => {
        // Complete all prior days cleanly, except skip last on one day if more than 2 prior days for realism
        const isRealisticMiss =
          key === addDays(todayKey, -1) && idx === DEFAULT_MEDICATIONS.length - 1;
        if (!isRealisticMiss) {
          logs[key][med.id] = {
            status: 'taken',
            takenAt: formatTimeDisplay(med.time),
            order: idx + 1,
          };
        }
      });
    }
  });

  // Start today fresh with all 6 pills in the pouch!
  logs[todayKey] = {};

  return {
    version: 1,
    medications: DEFAULT_MEDICATIONS.map((m) => ({
      ...m,
      nutrients: m.nutrients.map((n) => ({ ...n })),
    })),
    logs,
    settings: {
      soundEnabled: true,
      notificationsEnabled: false,
    },
    seededAt: todayKey,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createSeededState();
      saveState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.medications) || !parsed.logs) {
      const fresh = createSeededState();
      saveState(fresh);
      return fresh;
    }
    return {
      version: 1,
      medications: parsed.medications,
      logs: parsed.logs,
      settings: {
        soundEnabled: parsed.settings?.soundEnabled ?? true,
        notificationsEnabled: parsed.settings?.notificationsEnabled ?? false,
      },
      seededAt: parsed.seededAt || toDateKey(),
    };
  } catch {
    return createSeededState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getDayLog(state, dateKey) {
  if (!state.logs[dateKey]) {
    state.logs[dateKey] = {};
  }
  return state.logs[dateKey];
}

/**
 * Returns sorted medications for a given day (by effective scheduled time, then original order).
 */
export function getSortedMedicationsForDay(state, dateKey) {
  const dayLog = state.logs[dateKey] || {};
  return state.medications
    .map((med, idx) => {
      const entry = dayLog[med.id] || null;
      const effectiveTime = getEffectiveTime(med, entry);
      return {
        med,
        entry,
        effectiveTime,
        sortKey: parseTimeMinutes(effectiveTime) * 100 + idx,
      };
    })
    .sort((a, b) => a.sortKey - b.sortKey);
}

/**
 * Next untaken/unskipped dose for the day (appears in the bottom label & funnel cradle).
 */
export function getNextDose(state, dateKey) {
  const sorted = getSortedMedicationsForDay(state, dateKey);
  const remaining = sorted.filter(
    (item) => !item.entry || (item.entry.status !== 'taken' && item.entry.status !== 'skipped')
  );
  return {
    next: remaining[0] || null,
    remaining,
    all: sorted,
    takenCount: sorted.filter((i) => i.entry?.status === 'taken').length,
    totalCount: sorted.length,
  };
}

/**
 * Ordered list of taken pills for building the multi-colored progress ring segments.
 */
export function getRingSegments(state, dateKey) {
  const dayLog = state.logs[dateKey] || {};
  const total = state.medications.length;
  const taken = state.medications
    .filter((med) => dayLog[med.id]?.status === 'taken')
    .map((med) => ({
      med,
      order: dayLog[med.id]?.order ?? 999,
      color: PILL_PALETTES[med.color]?.ring || '#4F84F5',
    }))
    .sort((a, b) => a.order - b.order);

  return { total, taken };
}
