import { cloudStorage } from './cloudStorage';
import { toDateKey } from './date';

// Planner data lives in the same synced key/value store as the rest of the app,
// one key per day / week so a long year never produces one huge row.
//   planner-day-YYYY-MM-DD   -> PlannerDay
//   planner-week-YYYY-MM-DD  -> PlannerWeek (key is the Monday)
//   planner-habits           -> PlannerHabit[]
//   planner-targets          -> PlannerTarget[]
//   planner-settings         -> PlannerSettings

export type Priority = 1 | 2 | 3;

export interface PlannerTask {
  id: string;
  title: string;
  priority: Priority;
  time: string;
  minutes: number;
  targetId: string;
  done: boolean;
  focus: number;
  moved?: boolean;
  createdAt: number;
}

export interface PlannerDay {
  tasks: PlannerTask[];
  water: number;
  habits: Record<string, true>;
  focus: number;
}

export interface PlannerWeek {
  focus: string;
  well: string;
  improve: string;
}

export interface PlannerHabit {
  id: string;
  name: string;
  perWeek: number;
  created: string;
}

export interface Milestone {
  title: string;
  done: boolean;
  doneAt?: string;
}

export interface TargetLog {
  date: string;
  value: number;
}

export interface PlannerTarget {
  id: string;
  title: string;
  area: string;
  why: string;
  unit: string;
  start: number;
  current: number;
  target: number | null;
  deadline: string;
  created: string;
  milestones: Milestone[];
  log: TargetLog[];
  achieved: string;
}

export interface PlannerSettings {
  waterGoal: number;
  focusGoal: number;
}

export const AREAS = ['Health', 'Career', 'Money', 'Learning', 'Relationships', 'Mind', 'Home', 'Fun'];

function read<T>(key: string, fallback: T): T {
  try {
    const raw = cloudStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  cloudStorage.setItem(key, JSON.stringify(value));
}

export const blankDay = (): PlannerDay => ({ tasks: [], water: 0, habits: {}, focus: 0 });

export function hasDay(date: string): boolean {
  return cloudStorage.getItem('planner-day-' + date) !== null;
}

export function getDay(date: string): PlannerDay {
  const d = read<Partial<PlannerDay>>('planner-day-' + date, {});
  return {
    ...blankDay(),
    ...d,
    tasks: Array.isArray(d.tasks) ? d.tasks : [],
    habits: d.habits && typeof d.habits === 'object' ? d.habits : {},
  };
}

export function setDay(date: string, day: PlannerDay) {
  write('planner-day-' + date, day);
}

export function getWeek(monday: string): PlannerWeek {
  return { focus: '', well: '', improve: '', ...read<Partial<PlannerWeek>>('planner-week-' + monday, {}) };
}

export function setWeek(monday: string, week: PlannerWeek) {
  write('planner-week-' + monday, week);
}

export const getHabits = () => read<PlannerHabit[]>('planner-habits', []);
export const setHabits = (h: PlannerHabit[]) => write('planner-habits', h);
export const getTargets = () => read<PlannerTarget[]>('planner-targets', []);
export const setTargets = (t: PlannerTarget[]) => write('planner-targets', t);
export const getSettings = (): PlannerSettings => ({ waterGoal: 8, focusGoal: 120, ...read<Partial<PlannerSettings>>('planner-settings', {}) });
export const setSettings = (s: PlannerSettings) => write('planner-settings', s);

/* ---------- date helpers (local time, never UTC) ---------- */
export function parseKey(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function addDays(s: string, n: number): string {
  const d = parseKey(s);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
}
export function mondayOf(s: string): string {
  const d = parseKey(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toDateKey(d);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 864e5);
}
export const isDateKey = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- derived numbers ---------- */
export function habitDone(id: string, date: string) {
  return !!getDay(date).habits[id];
}

export function streak(id: string, today: string): number {
  let d = habitDone(id, today) ? today : addDays(today, -1);
  let n = 0;
  while (n < 2000 && habitDone(id, d)) { n++; d = addDays(d, -1); }
  return n;
}

export function bestStreak(id: string, from: string, today: string): number {
  let best = 0, run = 0;
  for (let d = from, i = 0; d <= today && i < 1500; d = addDays(d, 1), i++) {
    if (habitDone(id, d)) { run++; best = Math.max(best, run); } else run = 0;
  }
  return best;
}

export interface TargetStatus {
  progress: number;
  pace: number;
  daysLeft: number;
  state: 'on' | 'behind' | 'done';
  measured: boolean;
}

export function targetStatus(t: PlannerTarget, today: string): TargetStatus {
  const measured = t.target !== null && Number.isFinite(t.target) && t.target !== t.start;
  const ms = t.milestones || [];
  let progress = measured
    ? (t.current - t.start) / ((t.target as number) - t.start)
    : ms.length ? ms.filter(m => m.done).length / ms.length : 0;
  progress = Math.max(0, Math.min(1, progress || 0));
  const created = isDateKey(t.created) ? t.created : today;
  const deadline = isDateKey(t.deadline) ? t.deadline : '2027-12-31';
  const pace = Math.max(0, Math.min(1, daysBetween(created, today) / Math.max(1, daysBetween(created, deadline))));
  const state = t.achieved || progress >= 1 ? 'done' : progress + 0.08 >= pace ? 'on' : 'behind';
  return { progress: t.achieved ? 1 : progress, pace, daysLeft: daysBetween(today, deadline), state, measured };
}

/** Turns "Gym at 7, finish the report, call Mum at 6pm" into tasks; the first three become the Big 3. */
export function splitSentence(s: string): { title: string; priority: Priority; time: string }[] {
  return s
    .split(/\s*(?:[,;\n]|\band then\b|\bthen\b)\s*/i)
    .map(x => x.trim().replace(/^and\s+/i, ''))
    .filter(x => x.length > 1)
    .slice(0, 12)
    .map((x, i) => {
      let time = '';
      const m = x.match(/\b(?:at|@)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\b/i);
      if (m) {
        let h = +m[1];
        if (m[3]) {
          if (/pm/i.test(m[3]) && h < 12) h += 12;
          if (/am/i.test(m[3]) && h === 12) h = 0;
        } else if (h < 7) h += 12;
        if (h < 24) time = String(h).padStart(2, '0') + ':' + (m[2] || '00');
      }
      return { title: x.charAt(0).toUpperCase() + x.slice(1), priority: (i < 3 ? 1 : 2) as Priority, time };
    });
}
