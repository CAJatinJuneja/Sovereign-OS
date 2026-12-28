import { useEffect, useReducer, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, Play, Pause, RotateCcw, MoreHorizontal, Plus, ChevronLeft, ChevronRight, Droplets, Flame, Target, Sun, Sprout, BarChart3, PenLine, X, ArrowDownToLine } from 'lucide-react';
import { todayKey } from '../lib/date';
import {
  AREAS, addDays, bestStreak, daysBetween, getDay, getHabits, getSettings, getTargets, getWeek, habitDone, hasDay,
  isDateKey, mondayOf, newId, parseKey, setDay, setHabits, setSettings, setTargets, setWeek, splitSentence, streak, targetStatus,
} from '../lib/plannerStore';
import type { PlannerDay, PlannerHabit, PlannerTarget, PlannerTask, Priority } from '../lib/plannerStore';

type Tab = 'today' | 'habits' | 'targets' | 'review';
const PRIORITIES: [Priority, string][] = [[1, 'Big 3'], [2, 'Also today'], [3, "If there's time"]];
const fmt = (s: string, o: Intl.DateTimeFormatOptions) => parseKey(s).toLocaleDateString(undefined, o);
const hrs = (m: number) => (m < 60 ? `${m} min` : `${(m / 60).toFixed(1).replace(/\.0$/, '')} h`);
const num = (v: string) => (v.trim() === '' || !Number.isFinite(+v) ? null : +v);
const fmtN = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

function countdown(t: string) {
  const y = parseKey(t).getFullYear();
  if (y < 2027) { const n = daysBetween(t, '2027-01-01'); return `${n} ${n === 1 ? 'day' : 'days'} until 2027`; }
  if (y === 2027) { const n = daysBetween('2027-01-01', t) + 1; return `Day ${n} of 365 · ${365 - n} to go`; }
  return '';
}

/* ---------- small pieces ---------- */
function Ring({ value, color, size = 56, children }: { value: number; color: string; size?: number; children?: ReactNode }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 44 44" className="progress-ring" style={{ width: size, height: size }}>
        <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
        <circle cx="22" cy="22" r="18" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" pathLength={100}
          strokeDasharray="100 100" strokeDashoffset={100 - v * 100} className="progress-ring-circle" />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

function Tick({ on, onClick, label, small }: { on: boolean; onClick: () => void; label: string; small?: boolean }) {
  const s = small ? 24 : 28;
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={label}
      className="w-11 h-11 grid place-items-center shrink-0 rounded-full">
      <span className="grid place-items-center rounded-full transition-all duration-200"
        style={{
          width: s, height: s,
          border: on ? '0' : '2px solid rgba(255,255,255,0.18)',
          background: on ? 'linear-gradient(135deg, var(--accent-primary), var(--accent-rose))' : 'transparent',
          boxShadow: on ? '0 0 12px rgba(124,138,255,0.45)' : 'none',
        }}>
        {on && <Check size={small ? 14 : 16} color="#fff" strokeWidth={3} />}
      </span>
    </button>
  );
}

function Bar({ value, pace, height = 10 }: { value: number; pace?: number; height?: number }) {
  return (
    <div className="relative rounded-full" style={{ height, background: 'rgba(255,255,255,0.07)' }}>
      <div className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-rose))' }} />
      {pace !== undefined && (
        <div className="absolute rounded" title="Where an even pace would put you today"
          style={{ left: `calc(${pace * 100}% - 1.5px)`, top: -5, bottom: -5, width: 3, background: 'var(--text-primary)' }} />
      )}
    </div>
  );
}

function Kpi({ value, label }: { value: string; label: string }) {
  return (
    <div className="glass-card" style={{ padding: '1rem 1.25rem' }}>
      <div className="text-3xl font-bold gradient-text" style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      <div className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>{label}</div>
    </div>
  );
}

function confetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#7c8aff', '#f07088', '#f4a261', '#6bcb8b', '#b8a9e8'];
  for (let i = 0; i < 70; i++) {
    const e = document.createElement('i');
    e.style.cssText = `position:fixed;top:-12px;left:${Math.random() * 100}vw;width:9px;height:13px;border-radius:3px;z-index:60;pointer-events:none;background:${colors[i % 5]}`;
    document.body.appendChild(e);
    e.animate(
      [{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.random() * 160 - 80}px,105vh) rotate(${Math.random() * 900 - 450}deg)`, opacity: 0.3 }],
      { duration: 1600 + Math.random() * 700, delay: Math.random() * 300, easing: 'cubic-bezier(.25,.6,.4,1)' },
    ).onfinish = () => e.remove();
  }
}

/* ---------- hero sky ---------- */
function Sky() {
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  const tod = h < 5 || h >= 21 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'day' : 'evening';
  const sky: Record<string, [string, string, string, string, string]> = {
    morning: ['#3b2f8f', '#c0587e', '#f4a261', '#2b2366', '#171339'],
    day: ['#2b3a9f', '#5f6fe0', '#9aa7ff', '#232c74', '#12173f'],
    evening: ['#2a1e6b', '#b84d7a', '#f4a261', '#241a57', '#130d33'],
    night: ['#060914', '#141a3d', '#2a2766', '#10142e', '#070a18'],
  };
  const [top, mid, low, h1, h2] = sky[tod];
  const f = tod === 'night' ? ((h + 24 - 21) % 24) / 8 : Math.max(0, Math.min(1, (h - 5) / 16));
  const sx = 590 + f * 150, sy = 118 - Math.sin(f * Math.PI) * 62;
  return (
    <svg className="absolute inset-0 w-full h-full -z-10" viewBox="0 0 800 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="pl-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset=".6" stopColor={mid} /><stop offset="1" stopColor={low} /></linearGradient>
        <radialGradient id="pl-glow"><stop offset="0" stopColor="#fff6d8" /><stop offset=".5" stopColor="#ffd27a" /><stop offset="1" stopColor="#ffd27a" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="800" height="300" fill="url(#pl-sky)" />
      <g fill="#fff" opacity={tod === 'night' ? 1 : tod === 'evening' ? 0.35 : 0}>
        {[[90, 40], [210, 80], [330, 30], [470, 70], [560, 28], [700, 60], [760, 110], [40, 120], [400, 110]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1 + (i % 3) * 0.4} />)}
      </g>
      <circle cx={sx} cy={sy} r="90" fill="url(#pl-glow)" opacity={tod === 'night' ? 0.2 : 0.65} />
      <circle cx={sx} cy={sy} r={tod === 'night' ? 24 : 34} fill={tod === 'night' ? '#e8e6ff' : '#fff3c4'} />
      <path d="M0 230 C120 190 220 200 330 222 C450 246 560 196 680 204 C740 208 780 220 800 226 V300 H0z" fill={h1} opacity=".9" />
      <path d="M0 262 C140 236 260 250 400 266 C540 282 660 244 800 256 V300 H0z" fill={h2} />
    </svg>
  );
}
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

/* ---------- page ---------- */
export default function Planner() {
  const [rev, bump] = useReducer((x: number) => x + 1, 0);
  const [tab, setTab] = useState<Tab>('today');
  const [today, setToday] = useState(todayKey());
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const iv = setInterval(() => { const t = todayKey(); setToday(p => (p === t ? p : t)); }, 60000);
    return () => clearInterval(iv);
  }, []);

  const say = (m: string) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 4000); };
  const editDay = (date: string, fn: (d: PlannerDay) => void) => { const d = getDay(date); fn(d); setDay(date, d); bump(); };

  const tabs: [Tab, string, typeof Sun][] = [['today', 'Today', Sun], ['habits', 'Habits', Sprout], ['targets', '2027 targets', Target], ['review', 'Weekly review', BarChart3]];

  return (
    <div className="animate-fadeIn max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Planner</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{countdown(today)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {tabs.map(([k, label, Icon]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`tab-btn flex items-center gap-2 ${tab === k ? 'active' : ''}`}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'today' && <TodayView key={today} today={today} rev={rev} bump={bump} editDay={editDay} say={say} goTab={setTab} />}
      {tab === 'habits' && <HabitsView today={today} rev={rev} bump={bump} editDay={editDay} say={say} />}
      {tab === 'targets' && <TargetsView today={today} rev={rev} bump={bump} say={say} />}
      {tab === 'review' && <ReviewView today={today} rev={rev} bump={bump} />}

      {toast && (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-6 z-50 px-5 py-3 rounded-xl text-sm font-medium shadow-lg"
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}>{toast}</div>
      )}
    </div>
  );
}

interface ViewProps { today: string; rev: number; bump: () => void; }
type EditDay = (date: string, fn: (d: PlannerDay) => void) => void;

/* ================= TODAY ================= */
function TodayView({ today, bump, editDay, say, goTab }: ViewProps & { editDay: EditDay; say: (m: string) => void; goTab: (t: Tab) => void }) {
  const day = getDay(today);
  const habits = getHabits();
  const targets = getTargets();
  const settings = getSettings();
  const [plan, setPlan] = useState('');
  const [planMsg, setPlanMsg] = useState('Each comma becomes a task. The first three become your Big 3.');
  const [newTask, setNewTask] = useState('');
  const [newPri, setNewPri] = useState<Priority>(2);
  const [editing, setEditing] = useState<string | null>(null);
  const taskInput = useRef<HTMLInputElement>(null);

  const tasks = [...day.tasks].sort((a, b) => (a.time || '99').localeCompare(b.time || '99') || a.createdAt - b.createdAt);
  const big = tasks.filter(t => t.priority === 1);
  const done = tasks.filter(t => t.done).length;
  const habitsKept = habits.filter(h => day.habits[h.id]).length;
  const yesterdayLeft = getDay(addDays(today, -1)).tasks.filter(t => !t.done && !t.moved);
  const weekFocus = getWeek(mondayOf(today)).focus.split('\n').map(s => s.trim()).filter(Boolean);

  const addTasks = (list: { title: string; priority: Priority; time?: string }[]) => {
    let n = 0;
    editDay(today, d => {
      let b = d.tasks.filter(t => t.priority === 1).length;
      for (const r of list) {
        const title = r.title.trim().slice(0, 140);
        if (!title) continue;
        let p = r.priority;
        if (p === 1) { if (b >= 3) p = 2; else b++; }
        d.tasks.push({ id: newId() + n, title, priority: p, time: r.time || '', minutes: 0, targetId: '', done: false, focus: 0, createdAt: Date.now() + n });
        n++;
      }
    });
    return n;
  };

  const submitPlan = (e: FormEvent) => {
    e.preventDefault();
    if (!plan.trim()) return;
    const n = addTasks(splitSentence(plan));
    setPlan('');
    setPlanMsg(n ? `Added ${n} ${n === 1 ? 'task' : 'tasks'}. Edit any task to move it in or out of your Big 3.` : "Couldn't find tasks in that. Try separating them with commas.");
  };

  const submitTask = (e: FormEvent) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    if (newPri === 1 && big.length >= 3) { say('Your Big 3 is full. Finish one or move it down first.'); return; }
    addTasks([{ title: newTask, priority: newPri }]);
    setNewTask(''); setNewPri(2);
  };

  const toggleTask = (id: string) => {
    let celebrate = false;
    editDay(today, d => {
      const t = d.tasks.find(x => x.id === id);
      if (!t) return;
      t.done = !t.done;
      const b3 = d.tasks.filter(x => x.priority === 1);
      celebrate = t.done && t.priority === 1 && b3.length >= 3 && b3.every(x => x.done);
    });
    if (celebrate) { confetti(); say('Big 3 done. That was the important part of today.'); }
  };

  const carryOver = () => {
    const y = addDays(today, -1);
    const yd = getDay(y);
    const left = yd.tasks.filter(t => !t.done && !t.moved);
    left.forEach(t => { t.moved = true; });
    setDay(y, yd);
    addTasks(left.map(t => ({ title: t.title, priority: t.priority })));
  };

  // focus timer
  const [len, setLen] = useState(25 * 60);
  const [kind, setKind] = useState<'focus' | 'break'>('focus');
  const [left, setLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [timerTask, setTimerTask] = useState<string | null>(null);
  const [timerMsg, setTimerMsg] = useState('');
  const endAt = useRef(0);

  const credit = (min: number) => {
    const m = Math.round(min);
    if (m < 1) return;
    editDay(today, d => {
      d.focus += m;
      const t = timerTask && d.tasks.find(x => x.id === timerTask);
      if (t) t.focus += m;
    });
  };
  const creditRef = useRef(credit);
  creditRef.current = credit;

  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => {
      const l = Math.max(0, (endAt.current - Date.now()) / 1000);
      setLeft(l);
      if (l <= 0) {
        setRunning(false);
        if (kind === 'focus') { creditRef.current(len / 60); setTimerMsg('Session done. Take a five minute break.'); }
        else setTimerMsg('Break over. Ready for the next one?');
        setLeft(len);
        try { const ctx = new AudioContext(); const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.value = 880; g.gain.value = 0.12; o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.5); } catch { /* sound is optional */ }
      }
    }, 250);
    return () => clearInterval(iv);
  }, [running, kind, len]);

  const startPause = () => {
    if (running) { setLeft(Math.max(0, (endAt.current - Date.now()) / 1000)); setRunning(false); return; }
    const l = left <= 0 ? len : left;
    endAt.current = Date.now() + l * 1000; setLeft(l); setRunning(true); setTimerMsg('');
  };
  const reset = () => {
    if (kind === 'focus') credit((len - (running ? (endAt.current - Date.now()) / 1000 : left)) / 60);
    setRunning(false); setLeft(len); setTimerMsg('');
  };
  const preset = (min: number, k: 'focus' | 'break') => {
    if (running) { say('Pause or reset the timer first.'); return; }
    setKind(k); setLen(min * 60); setLeft(min * 60); setTimerMsg('');
  };
  const focusOn = (id: string) => {
    setTimerTask(id);
    if (!running) {
      const l = kind === 'focus' ? len : 1500;
      if (kind !== 'focus') { setKind('focus'); setLen(1500); }
      endAt.current = Date.now() + l * 1000; setLeft(l); setRunning(true); setTimerMsg('');
    }
  };
  const L = Math.ceil(left);
  const timerTaskTitle = timerTask ? day.tasks.find(t => t.id === timerTask)?.title : '';

  const taskRow = (t: PlannerTask) => (
    <li key={t.id} className="rounded-xl transition-colors hover:bg-[rgba(255,255,255,0.03)]">
      <div className="flex items-start gap-1 px-1">
        <Tick on={t.done} onClick={() => toggleTask(t.id)} label={`Done: ${t.title}`} />
        <div className="flex-1 min-w-0 py-2.5">
          <div className="font-medium break-words" style={{ color: t.done ? 'var(--text-muted)' : 'var(--text-primary)', textDecoration: t.done ? 'line-through' : 'none' }}>{t.title}</div>
          {(t.time || t.minutes > 0 || t.focus > 0 || t.targetId) && (
            <div className="flex flex-wrap gap-x-2 text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {t.time && <span>{t.time}</span>}
              {t.minutes > 0 && <span>{t.minutes} min</span>}
              {t.focus > 0 && <span>{t.focus} min focused</span>}
              {t.targetId && targets.find(g => g.id === t.targetId) && <span style={{ color: 'var(--text-accent)' }}>Target: {targets.find(g => g.id === t.targetId)!.title}</span>}
            </div>
          )}
        </div>
        {!t.done && <button type="button" onClick={() => focusOn(t.id)} aria-label={`Focus on ${t.title}`} title="Start the focus timer on this" className="w-11 h-11 grid place-items-center" style={{ color: 'var(--text-muted)' }}><Play size={16} /></button>}
        <button type="button" onClick={() => setEditing(editing === t.id ? null : t.id)} aria-label={`Edit ${t.title}`} className="w-11 h-11 grid place-items-center" style={{ color: 'var(--text-muted)' }}><MoreHorizontal size={18} /></button>
      </div>
      {editing === t.id && <TaskEditor task={t} targets={targets} bigFull={big.length >= 3 && t.priority !== 1}
        onCancel={() => setEditing(null)}
        onSave={patch => { editDay(today, d => { const x = d.tasks.find(k => k.id === t.id); if (x) Object.assign(x, patch); }); setEditing(null); }}
        onDelete={() => { editDay(today, d => { d.tasks = d.tasks.filter(k => k.id !== t.id); }); if (timerTask === t.id) setTimerTask(null); setEditing(null); }} />}
    </li>
  );

  return (
    <div className="space-y-6">
      {/* hero */}
      <section className="relative isolate overflow-hidden rounded-3xl px-6 pb-7 pt-40 md:px-9 md:pt-16" style={{ minHeight: 280, boxShadow: '0 24px 50px -24px rgba(124,138,255,0.45)' }}>
        <Sky />
        <p className="font-semibold" style={{ color: 'rgba(255,255,255,0.9)', textShadow: '0 2px 12px rgba(20,10,60,.5)' }}>{greeting()}</p>
        <h2 className="text-3xl md:text-5xl font-bold text-white mt-1 leading-tight" style={{ textShadow: '0 2px 14px rgba(20,10,60,.5)' }}>
          {fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}
        </h2>
        <p className="mt-1" style={{ color: 'rgba(255,255,255,0.85)' }}>{big.length ? `Big 3: ${big.filter(t => t.done).length} of ${big.length} done` : 'What matters most today?'}</p>
        <form onSubmit={submitPlan} className="mt-5 max-w-3xl">
          <label htmlFor="pl-plan" className="sr-only">Describe your day in one sentence</label>
          <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl" style={{ background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.25)', backdropFilter: 'blur(14px)' }}>
            <input id="pl-plan" value={plan} onChange={e => setPlan(e.target.value)} autoComplete="off"
              placeholder="Gym at 7, finish the budget report, call Mum at 6pm, read 20 pages"
              className="flex-1 min-w-[220px] bg-transparent px-3 py-3 text-base text-white placeholder:text-white/70 outline-none" />
            <button className="px-5 py-3 rounded-xl font-semibold whitespace-nowrap grow sm:grow-0" style={{ background: '#fff', color: '#2b2366' }}>Plan my day</button>
          </div>
          <p className="text-sm mt-2.5" style={{ color: 'rgba(255,255,255,0.85)' }} aria-live="polite">{planMsg}</p>
        </form>
      </section>

      {/* rings */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { v: tasks.length ? done / tasks.length : 0, c: 'var(--accent-primary)', big: `${done}/${tasks.length}`, small: 'Tasks done' },
          { v: day.focus / settings.focusGoal, c: 'var(--accent-rose)', big: hrs(day.focus), small: `Focus of ${hrs(settings.focusGoal)}` },
          { v: day.water / settings.waterGoal, c: '#38bdf8', big: `${day.water}/${settings.waterGoal}`, small: 'Glasses of water' },
          { v: habits.length ? habitsKept / habits.length : 0, c: 'var(--accent-sage)', big: `${habitsKept}/${habits.length}`, small: 'Habits kept' },
        ].map(r => (
          <div key={r.small} className="glass-card flex items-center gap-3.5" style={{ padding: '1rem 1.1rem' }}>
            <Ring value={r.v} color={r.c} size={46} />
            <div className="min-w-0"><div className="text-xl font-bold" style={{ fontVariantNumeric: 'tabular-nums' }}>{r.big}</div><div className="text-xs" style={{ color: 'var(--text-secondary)' }}>{r.small}</div></div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          {/* Big 3 */}
          <section className="journal-card" style={{ padding: '1.5rem' }}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <h3 className="text-lg font-semibold">Big 3</h3>
              <span className="text-sm" style={{ color: 'var(--text-muted)' }}>What matters most today. Do these first.</span>
            </div>
            <div className="mb-3"><Bar value={big.filter(t => t.done).length / 3} height={7} /></div>
            <ol className="space-y-0.5">
              {big.map(taskRow)}
              {Array.from({ length: Math.max(0, 3 - big.length) }, (_, i) => (
                <li key={'slot' + i}>
                  <button type="button" onClick={() => { setNewPri(1); taskInput.current?.focus(); }}
                    className="w-full text-left px-4 py-3 my-1 rounded-xl text-sm transition-colors hover:border-[var(--accent-primary)]"
                    style={{ border: '2px dashed var(--border-subtle)', color: 'var(--text-muted)' }}>
                    {big.length + i === 0 ? 'Add the one thing that matters most today' : 'Add another important task'}
                  </button>
                </li>
              ))}
            </ol>
          </section>

          {weekFocus.length > 0 && (
            <section className="glass-card">
              <h3 className="section-label">This week's focus</h3>
              <ul className="list-disc pl-5 space-y-1" style={{ color: 'var(--text-secondary)' }}>{weekFocus.map((f, i) => <li key={i}>{f}</li>)}</ul>
            </section>
          )}

          {targets.length === 0 && habits.length === 0 && (
            <section className="glass-card" style={{ background: 'linear-gradient(135deg, rgba(124,138,255,0.18), rgba(240,112,136,0.12))' }}>
              <h3 className="text-lg font-semibold">Start your 2027</h3>
              <p className="text-sm mt-1.5 mb-4" style={{ color: 'var(--text-secondary)' }}>Add a few measurable targets and daily habits. Then each day's tasks can point at them, and the weekly review shows whether you're on pace.</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary" onClick={() => goTab('targets')}>Add a 2027 target</button>
                <button className="btn-ghost" onClick={() => goTab('habits')}>Add a habit</button>
              </div>
            </section>
          )}

          {/* list */}
          <section className="glass-card">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <h3 className="text-lg font-semibold">Today's list</h3>
              {tasks.length > 0 && <span className="text-sm" style={{ color: 'var(--text-muted)' }}>{done} of {tasks.length} done</span>}
            </div>
            <form onSubmit={submitTask} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_auto] gap-2 mb-3">
              <input ref={taskInput} value={newTask} onChange={e => setNewTask(e.target.value)} placeholder="Add a task" aria-label="New task" className="input-glass col-span-2 sm:col-span-1" />
              <select value={newPri} onChange={e => setNewPri(+e.target.value as Priority)} aria-label="Priority" className="input-glass" style={{ width: 'auto' }}>
                {PRIORITIES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
              <button className="btn-primary flex items-center gap-1"><Plus size={16} /> Add</button>
            </form>
            {yesterdayLeft.length > 0 && (
              <button onClick={carryOver} className="btn-ghost w-full mb-2 flex items-center justify-center gap-2" style={{ borderStyle: 'dashed' }}>
                <ArrowDownToLine size={15} /> Bring over {yesterdayLeft.length} unfinished {yesterdayLeft.length === 1 ? 'task' : 'tasks'} from yesterday
              </button>
            )}
            {([2, 3] as Priority[]).map(p => {
              const list = tasks.filter(t => t.priority === p);
              return list.length ? (
                <div key={p}><h4 className="section-label mt-4 mb-1 ml-1">{PRIORITIES.find(x => x[0] === p)![1]}</h4><ol>{list.map(taskRow)}</ol></div>
              ) : null;
            })}
            {tasks.length === 0 && <p className="text-sm py-2" style={{ color: 'var(--text-muted)' }}>Nothing planned yet. Describe your day in one sentence above, or add tasks here.</p>}
          </section>
        </div>

        <div className="space-y-6 min-w-0">
          {/* timer */}
          <section className="journal-card text-center" style={{ padding: '1.5rem', background: 'linear-gradient(180deg, rgba(124,138,255,0.12), rgba(240,112,136,0.06))' }}>
            <h3 className="text-lg font-semibold mb-3">Focus timer</h3>
            <div className="flex flex-wrap justify-center gap-1.5">
              {([[25, 'focus', '25 min'], [50, 'focus', '50 min'], [5, 'break', 'Break']] as const).map(([m, k, label]) => (
                <button key={label} onClick={() => preset(m, k)} className={`tab-btn ${len === m * 60 && kind === k ? 'active' : ''}`}>{label}</button>
              ))}
            </div>
            <div className="relative mx-auto my-4" style={{ width: 200, height: 200 }}>
              <svg viewBox="0 0 120 120" className="progress-ring w-full h-full" style={{ filter: 'drop-shadow(0 0 16px rgba(240,112,136,0.3))' }}>
                <defs><linearGradient id="pl-tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c8aff" /><stop offset="1" stopColor="#f07088" /></linearGradient></defs>
                <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="7" />
                <circle cx="60" cy="60" r="52" fill="none" stroke="url(#pl-tg)" strokeWidth="7" strokeLinecap="round" pathLength={100} strokeDasharray="100" strokeDashoffset={100 * (1 - left / len)} style={{ transition: 'stroke-dashoffset .3s linear' }} />
              </svg>
              <div className="absolute inset-0 grid place-content-center">
                <div className="text-5xl font-bold" style={{ fontVariantNumeric: 'tabular-nums' }}>{String(Math.floor(L / 60)).padStart(2, '0')}:{String(L % 60).padStart(2, '0')}</div>
                <div className="text-sm" style={{ color: 'var(--text-muted)' }}>{kind === 'focus' ? 'Focus' : 'Break'}</div>
              </div>
            </div>
            <p className="text-sm font-medium break-words" style={{ color: 'var(--text-secondary)' }}>{timerTaskTitle ? `Working on: ${timerTaskTitle}` : 'Press play on a task to focus on it, or just start.'}</p>
            <div className="flex justify-center gap-2 mt-4">
              <button onClick={startPause} className="btn-primary flex items-center gap-2 min-w-[120px] justify-center">{running ? <><Pause size={16} /> Pause</> : <><Play size={16} /> {left < len ? 'Resume' : 'Start'}</>}</button>
              <button onClick={reset} className="btn-ghost flex items-center gap-2"><RotateCcw size={15} /> Reset</button>
            </div>
            <p className="text-sm mt-3 min-h-[1.25rem]" style={{ color: 'var(--text-secondary)' }} aria-live="polite">{timerMsg}</p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{hrs(day.focus)} focused today</p>
          </section>

          {/* water */}
          <section className="glass-card">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-lg font-semibold flex items-center gap-2"><Droplets size={18} style={{ color: '#38bdf8' }} /> Water</h3>
              <span className="text-sm" style={{ color: 'var(--text-muted)' }}>{day.water} of {settings.waterGoal} glasses</span>
            </div>
            <div className="flex flex-wrap gap-0.5">
              {Array.from({ length: Math.min(30, Math.max(settings.waterGoal, day.water >= settings.waterGoal ? day.water + 1 : settings.waterGoal)) }, (_, i) => {
                const on = i < day.water;
                return (
                  <button key={i} onClick={() => editDay(today, d => { d.water = d.water === i + 1 ? i : i + 1; })} aria-pressed={on} aria-label={`${i + 1} glasses`} className="w-10 h-12 p-1.5">
                    <svg viewBox="0 0 28 36" className="w-full h-full">
                      <defs><linearGradient id="pl-wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7dd3fc" /><stop offset="1" stopColor="#0ea5e9" /></linearGradient></defs>
                      <path d="M4.9 13h18.2l-1.9 18.1a1.4 1.4 0 0 1-1.4 1.3H8.2a1.4 1.4 0 0 1-1.4-1.3z" fill="url(#pl-wg)" style={{ opacity: on ? 1 : 0, transition: 'opacity .25s' }} />
                      <path d="M3 3h22l-2.6 28.4A2.5 2.5 0 0 1 19.9 34H8.1a2.5 2.5 0 0 1-2.5-2.3z" fill="none" stroke={on ? '#38bdf8' : 'rgba(255,255,255,0.2)'} strokeWidth="1.6" />
                    </svg>
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-2 mt-3 text-sm" style={{ color: 'var(--text-muted)' }}>
              Daily goal
              <select value={settings.waterGoal} onChange={e => { setSettings({ ...settings, waterGoal: +e.target.value }); bump(); }} className="input-glass py-1.5" style={{ width: 'auto' }}>
                {Array.from({ length: 17 }, (_, i) => i + 4).map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              glasses
            </label>
          </section>

          {/* habits */}
          <section className="glass-card">
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-lg font-semibold flex items-center gap-2"><Flame size={18} style={{ color: 'var(--accent-warm)' }} /> Habits</h3>
              <button className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }} onClick={() => goTab('habits')}>Manage</button>
            </div>
            {habits.length ? (
              <ul>
                {habits.map(h => {
                  const on = !!day.habits[h.id], s = streak(h.id, today);
                  return (
                    <li key={h.id} className="flex items-center gap-1">
                      <Tick on={on} onClick={() => editDay(today, d => { if (d.habits[h.id]) delete d.habits[h.id]; else d.habits[h.id] = true; })} label={h.name} />
                      <div className="py-2"><div className="font-medium">{h.name}</div><div className="text-xs" style={{ color: s ? 'var(--accent-warm)' : 'var(--text-muted)' }}>{s ? `${s}-day streak` : 'Start a streak today'}</div></div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No habits yet. <button className="font-medium" style={{ color: 'var(--accent-primary)' }} onClick={() => goTab('habits')}>Add one</button></p>}
          </section>

          <Link to="/journal" className="glass-card flex items-center gap-3 no-underline" style={{ color: 'var(--text-primary)' }}>
            <PenLine size={20} style={{ color: 'var(--accent-lavender)' }} />
            <div><div className="font-semibold">Close the day in your journal</div><div className="text-sm" style={{ color: 'var(--text-muted)' }}>Mood, wins and lessons live in Journal.</div></div>
          </Link>
        </div>
      </div>
    </div>
  );
}

function TaskEditor({ task, targets, bigFull, onSave, onCancel, onDelete }: {
  task: PlannerTask; targets: PlannerTarget[]; bigFull: boolean;
  onSave: (p: Partial<PlannerTask>) => void; onCancel: () => void; onDelete: () => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [time, setTime] = useState(task.time);
  const [minutes, setMinutes] = useState(task.minutes ? String(task.minutes) : '');
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [targetId, setTargetId] = useState(task.targetId);
  const [armed, setArmed] = useState(false);
  const save = () => {
    if (!title.trim()) return;
    onSave({ title: title.trim().slice(0, 140), time, minutes: Math.max(0, Math.min(600, Math.round(+minutes || 0))), priority: priority === 1 && bigFull ? task.priority : priority, targetId });
  };
  return (
    <div className="mx-2 mb-3 p-4 rounded-xl space-y-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
      <input value={title} onChange={e => setTitle(e.target.value)} className="input-glass" aria-label="Task" autoFocus />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <label className="text-xs" style={{ color: 'var(--text-muted)' }}>Time<input type="time" value={time} onChange={e => setTime(e.target.value)} className="input-glass mt-1" /></label>
        <label className="text-xs" style={{ color: 'var(--text-muted)' }}>Minutes<input type="number" min={0} max={600} step={5} value={minutes} onChange={e => setMinutes(e.target.value)} className="input-glass mt-1" /></label>
        <label className="text-xs" style={{ color: 'var(--text-muted)' }}>Priority
          <select value={priority} onChange={e => setPriority(+e.target.value as Priority)} className="input-glass mt-1">
            {PRIORITIES.map(([v, n]) => <option key={v} value={v} disabled={v === 1 && bigFull}>{n}{v === 1 && bigFull ? ' (full)' : ''}</option>)}
          </select>
        </label>
        <label className="text-xs" style={{ color: 'var(--text-muted)' }}>Moves target
          <select value={targetId} onChange={e => setTargetId(e.target.value)} className="input-glass mt-1">
            <option value="">None</option>
            {targets.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={save} className="btn-primary">Save</button>
        <button onClick={onCancel} className="btn-ghost">Cancel</button>
        <span className="flex-1" />
        <button onClick={() => (armed ? onDelete() : setArmed(true))} className="text-sm font-medium px-2" style={{ color: 'var(--accent-rose)' }}>{armed ? 'Click again to delete' : 'Delete'}</button>
      </div>
    </div>
  );
}

/* ================= HABITS ================= */
function HabitsView({ today, bump, editDay, say }: ViewProps & { editDay: EditDay; say: (m: string) => void }) {
  const habits = getHabits();
  const [name, setName] = useState('');
  const [per, setPer] = useState(7);
  const [armed, setArmed] = useState<string | null>(null);
  const mon = mondayOf(today), gridStart = addDays(mon, -21), heatStart = addDays(mon, -25 * 7);

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setHabits([...habits, { id: 'h_' + newId(), name: name.trim().slice(0, 80), perWeek: per, created: today }]);
    setName(''); setPer(7); bump();
  };
  const remove = (h: PlannerHabit) => {
    if (armed !== h.id) { setArmed(h.id); setTimeout(() => setArmed(a => (a === h.id ? null : a)), 4000); return; }
    setHabits(habits.filter(x => x.id !== h.id)); setArmed(null); bump(); say('Habit deleted.');
  };

  const heat = Array.from({ length: 26 * 7 }, (_, i) => {
    const d = addDays(heatStart, i);
    if (d > today) return { d, lv: -1 };
    if (!hasDay(d)) return { d, lv: 0 };
    const day = getDay(d), parts: number[] = [];
    if (day.tasks.length) parts.push(day.tasks.filter(t => t.done).length / day.tasks.length);
    const kept = habits.filter(h => day.habits[h.id]).length;
    const count = Math.max(kept, habits.filter(h => !isDateKey(h.created) || h.created <= d).length);
    if (count) parts.push(kept / count);
    const score = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
    return { d, lv: score > 0 ? Math.max(1, Math.ceil(score * 4)) : day.water ? 1 : 0 };
  });
  const heatColor = ['rgba(255,255,255,0.06)', 'rgba(124,138,255,0.25)', 'rgba(124,138,255,0.5)', 'rgba(124,138,255,0.75)', '#7c8aff'];

  return (
    <div className="space-y-6">
      <form onSubmit={add} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="New habit, for example: read 20 pages" aria-label="Habit name" className="input-glass col-span-2 sm:col-span-1" />
        <select value={per} onChange={e => setPer(+e.target.value)} aria-label="How often" className="input-glass" style={{ width: 'auto' }}>
          {[7, 6, 5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n === 7 ? 'Every day' : n === 1 ? 'Once a week' : `${n} days a week`}</option>)}
        </select>
        <button className="btn-primary flex items-center gap-1"><Plus size={16} /> Add habit</button>
      </form>

      <section className="glass-card">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h3 className="text-lg font-semibold">Your last six months</h3>
          <span className="text-sm" style={{ color: 'var(--text-muted)' }}>Each square is a day. Brighter means more habits and tasks done.</span>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="grid gap-1 w-max" style={{ gridTemplateRows: 'repeat(7, 13px)', gridAutoFlow: 'column', gridAutoColumns: '13px' }}>
            {heat.map(c => <div key={c.d} title={fmt(c.d, { weekday: 'short', day: 'numeric', month: 'short' })} className="rounded-[3px]"
              style={{ background: c.lv < 0 ? 'transparent' : heatColor[c.lv], outline: c.d === today ? '2px solid var(--accent-rose)' : 'none', outlineOffset: 1 }} />)}
          </div>
        </div>
        <div className="flex items-center gap-1 mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>Less {heatColor.map(c => <span key={c} className="w-3 h-3 rounded-[3px] inline-block" style={{ background: c }} />)} More</div>
      </section>

      {habits.length === 0 && <p style={{ color: 'var(--text-muted)' }}>No habits yet. Small and specific works best, like "Walk 20 minutes" rather than "Get fit".</p>}
      {habits.map(h => {
        let week = 0; for (let d = mon; d <= today; d = addDays(d, 1)) if (habitDone(h.id, d)) week++;
        const lo = addDays(today, -29), from = isDateKey(h.created) && h.created > lo ? h.created : lo;
        let n = 0, c = 0; for (let d = from; d <= today; d = addDays(d, 1)) { n++; if (habitDone(h.id, d)) c++; }
        const bFrom = isDateKey(h.created) && h.created < gridStart ? h.created : gridStart;
        return (
          <section key={h.id} className="glass-card grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_320px] gap-6">
            <div className="min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-xl font-semibold break-words">{h.name}</h3>
                <button onClick={() => remove(h)} className="text-sm font-medium shrink-0 flex items-center gap-1" style={{ color: 'var(--accent-rose)' }}>{armed === h.id ? 'Click again to delete' : <><X size={14} /> Delete</>}</button>
              </div>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Goal: {h.perWeek === 7 ? 'every day' : h.perWeek === 1 ? 'once a week' : `${h.perWeek} days a week`}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                {[[`${week}/${h.perWeek}`, 'this week'], [String(streak(h.id, today)), 'day streak'], [String(bestStreak(h.id, bFrom, today)), 'best streak'], [`${n ? Math.round((c / n) * 100) : 0}%`, 'of days, last 30']].map(([v, l]) => (
                  <div key={l}><div className="text-2xl font-bold">{v}</div><div className="text-xs" style={{ color: 'var(--text-muted)' }}>{l}</div></div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5 content-start" role="group" aria-label={`Last four weeks of ${h.name}`}>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d} className="text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>{d}</span>)}
              {Array.from({ length: 28 }, (_, i) => {
                const d = addDays(gridStart, i), on = habitDone(h.id, d), fut = d > today;
                return <button key={d} disabled={fut} aria-pressed={on} aria-label={fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                  onClick={() => editDay(d, x => { if (x.habits[h.id]) delete x.habits[h.id]; else x.habits[h.id] = true; })}
                  className="aspect-square rounded-lg transition-colors"
                  style={{ background: on ? 'var(--accent-sage)' : 'rgba(255,255,255,0.06)', opacity: fut ? 0.3 : 1, outline: d === today ? '2px solid var(--text-primary)' : 'none', outlineOffset: 1, boxShadow: on ? '0 0 8px rgba(107,203,139,0.35)' : 'none' }} />;
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ================= TARGETS ================= */
const emptyTarget = (today: string): PlannerTarget => ({ id: '', title: '', area: 'Health', why: '', unit: '', start: 0, current: 0, target: null, deadline: '2027-12-31', created: today, milestones: [], log: [], achieved: '' });

function TargetsView({ today, bump, say }: ViewProps & { say: (m: string) => void }) {
  const targets = getTargets();
  const [editing, setEditing] = useState<PlannerTarget | null>(null);
  const [logVal, setLogVal] = useState<Record<string, string>>({});
  const linked = (() => {
    const m: Record<string, number> = {};
    for (let d = '2026-01-01', i = 0; d <= today && i < 1200; d = addDays(d, 1), i++) {
      if (!hasDay(d)) continue;
      for (const t of getDay(d).tasks) if (t.targetId && t.done) m[t.targetId] = (m[t.targetId] || 0) + 1;
    }
    return m;
  })();
  const update = (id: string, fn: (t: PlannerTarget) => PlannerTarget) => { setTargets(getTargets().map(t => (t.id === id ? fn(t) : t))); bump(); };
  const logValue = (t: PlannerTarget, v: number) => update(t.id, x => ({ ...x, current: v, log: [...x.log, { date: today, value: v }].slice(-300) }));

  const stats = targets.map(t => targetStatus(t, today));
  const avg = targets.length ? Math.round((stats.reduce((a, s) => a + s.progress, 0) / targets.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="max-w-2xl text-sm" style={{ color: 'var(--text-secondary)' }}>
          Give each 2027 target a number to reach, or a few milestones. The coloured bar is how far you've come; the white line is where an even pace would put you today, so you see early if one is slipping. For your bigger goal tree, use <Link to="/goals" style={{ color: 'var(--accent-primary)' }}>Goals</Link>.
        </p>
        <button className="btn-primary flex items-center gap-1.5" onClick={() => setEditing(emptyTarget(today))}><Plus size={16} /> Add a target</button>
      </div>
      {targets.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Kpi value={`${avg}%`} label="average progress" />
          <Kpi value={String(stats.filter(s => s.state === 'on').length)} label="on track" />
          <Kpi value={String(stats.filter(s => s.state === 'behind').length)} label="behind pace" />
          <Kpi value={String(stats.filter(s => s.state === 'done').length)} label="achieved" />
        </div>
      )}
      {targets.length === 0 && <div className="glass-card text-center py-10" style={{ color: 'var(--text-muted)' }}>No targets yet. Three to five is plenty for a year, for example "Read 24 books" or "Save 3,00,000".</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {targets.map((t, i) => {
          const s = stats[i];
          const badge = { on: ['On track', 'var(--accent-sage-dim)', 'var(--accent-sage)'], behind: ['Behind pace', 'var(--accent-rose-dim)', 'var(--accent-rose)'], done: ['Achieved', 'var(--accent-primary-dim)', 'var(--accent-primary)'] }[s.state];
          return (
            <article key={t.id} className="glass-card flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="tag">{t.area}</span>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: badge[1], color: badge[2] }}>{badge[0]}</span>
              </div>
              <h3 className="text-xl font-semibold break-words">{t.title}</h3>
              {t.why && <p className="text-sm -mt-1" style={{ color: 'var(--text-muted)' }}>{t.why}</p>}
              <Bar value={s.progress} pace={s.state === 'done' ? undefined : s.pace} />
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {s.measured ? <><b className="text-lg" style={{ color: 'var(--text-primary)' }}>{fmtN(t.current)}</b> of {fmtN(t.target as number)} {t.unit}</> : t.milestones.length ? <><b className="text-lg" style={{ color: 'var(--text-primary)' }}>{t.milestones.filter(m => m.done).length}</b> of {t.milestones.length} milestones</> : 'Add a target number or milestones to track this'}
                {' · '}{Math.round(s.progress * 100)}%<span style={{ color: 'var(--text-muted)' }}> · pace {Math.round(s.pace * 100)}% · {s.daysLeft >= 0 ? `${s.daysLeft} days left` : `${-s.daysLeft} days past the deadline`}</span>
              </p>
              {t.milestones.length > 0 && (
                <ul>
                  {t.milestones.map((m, mi) => (
                    <li key={mi} className="flex items-center gap-1 text-sm">
                      <Tick small on={m.done} label={`Milestone: ${m.title}`} onClick={() => update(t.id, x => ({ ...x, milestones: x.milestones.map((y, yi) => (yi === mi ? { ...y, done: !y.done, doneAt: !y.done ? today : '' } : y)) }))} />
                      <span style={{ color: m.done ? 'var(--text-muted)' : 'var(--text-secondary)', textDecoration: m.done ? 'line-through' : 'none' }}>{m.title}</span>
                    </li>
                  ))}
                </ul>
              )}
              {s.measured && s.state !== 'done' && (
                <form className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2" onSubmit={e => { e.preventDefault(); const v = num(logVal[t.id] || ''); if (v === null) return; logValue(t, v); setLogVal({ ...logVal, [t.id]: '' }); }}>
                  <input type="number" step="any" value={logVal[t.id] || ''} onChange={e => setLogVal({ ...logVal, [t.id]: e.target.value })} placeholder={`New total${t.unit ? ` (${t.unit})` : ''}`} aria-label={`New total for ${t.title}`} className="input-glass" />
                  <button className="btn-ghost">Update</button>
                  <button type="button" className="btn-ghost" onClick={() => logValue(t, t.current + 1)} aria-label={`Add 1 to ${t.title}`}>+1</button>
                </form>
              )}
              <div className="flex items-center gap-3 mt-auto pt-1 text-sm">
                <span className="flex-1" style={{ color: 'var(--text-muted)' }}>{linked[t.id] ? `${linked[t.id]} ${linked[t.id] === 1 ? 'task' : 'tasks'} done toward this` : ''}</span>
                <button className="font-medium" style={{ color: 'var(--accent-primary)' }} onClick={() => update(t.id, x => ({ ...x, achieved: x.achieved ? '' : today }))}>{t.achieved ? 'Reopen' : 'Mark achieved'}</button>
                <button className="font-medium" style={{ color: 'var(--accent-primary)' }} onClick={() => setEditing(t)}>Edit</button>
              </div>
            </article>
          );
        })}
      </div>
      {editing && <TargetDialog value={editing} today={today} onClose={() => setEditing(null)}
        onSave={t => {
          const all = getTargets();
          setTargets(t.id ? all.map(x => (x.id === t.id ? t : x)) : [...all, { ...t, id: 't_' + newId() }]);
          setEditing(null); bump();
        }}
        onDelete={id => { setTargets(getTargets().filter(x => x.id !== id)); setEditing(null); bump(); say('Target deleted.'); }} />}
    </div>
  );
}

function TargetDialog({ value, today, onClose, onSave, onDelete }: { value: PlannerTarget; today: string; onClose: () => void; onSave: (t: PlannerTarget) => void; onDelete: (id: string) => void }) {
  const [f, setF] = useState({
    title: value.title, area: value.area, why: value.why, unit: value.unit, deadline: value.deadline,
    start: value.id ? String(value.start) : '', current: value.id ? String(value.current) : '', target: value.target === null ? '' : String(value.target),
    milestones: value.milestones.map(m => m.title).join('\n'),
  });
  const [armed, setArmed] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    const start = num(f.start) ?? 0, cur = num(f.current);
    const milestones = f.milestones.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 12).map(title => value.milestones.find(m => m.title === title) || { title, done: false });
    const current = cur ?? (value.id ? value.current : start);
    const log = value.id && cur !== null && cur !== value.current ? [...value.log, { date: today, value: cur }].slice(-300) : value.log;
    onSave({ ...value, title: f.title.trim().slice(0, 120), area: f.area, why: f.why.trim().slice(0, 200), unit: f.unit.trim().slice(0, 24), deadline: isDateKey(f.deadline) ? f.deadline : '2027-12-31', start, current, target: num(f.target), milestones, log });
  };
  const lab = 'block text-sm font-medium mt-3';
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-3" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label={value.id ? 'Edit target' : 'Add a target'} className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl p-6" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: '0 30px 80px -20px rgba(0,0,0,.7)' }}>
        <h2 className="text-2xl font-bold gradient-text">{value.id ? 'Edit target' : 'Add a 2027 target'}</h2>
        <label className={lab}>Target<input autoFocus value={f.title} onChange={set('title')} placeholder="Read 24 books" className="input-glass mt-1.5" /></label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
          <label className={lab}>Area<select value={f.area} onChange={set('area')} className="input-glass mt-1.5">{AREAS.map(a => <option key={a}>{a}</option>)}</select></label>
          <label className={lab}>Deadline<input type="date" value={f.deadline} onChange={set('deadline')} className="input-glass mt-1.5" /></label>
        </div>
        <label className={lab}>Why it matters to you<input value={f.why} onChange={set('why')} placeholder="I want to think more and scroll less" className="input-glass mt-1.5" /></label>
        <p className="text-sm font-medium mt-4" style={{ color: 'var(--text-secondary)' }}>Measure it (leave the target blank to track by milestones)</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-2">
          <label className={lab}>Start<input type="number" step="any" value={f.start} onChange={set('start')} placeholder="0" className="input-glass mt-1.5" /></label>
          <label className={lab}>Now at<input type="number" step="any" value={f.current} onChange={set('current')} placeholder="0" className="input-glass mt-1.5" /></label>
          <label className={lab}>Target<input type="number" step="any" value={f.target} onChange={set('target')} placeholder="24" className="input-glass mt-1.5" /></label>
          <label className={lab}>Unit<input value={f.unit} onChange={set('unit')} placeholder="books" className="input-glass mt-1.5" /></label>
        </div>
        <label className={lab}>Milestones, one per line<textarea rows={4} value={f.milestones} onChange={set('milestones')} placeholder={'6 books by March\n12 books by June\n18 books by September'} className="input-glass mt-1.5" /></label>
        <div className="flex flex-wrap items-center gap-2 mt-6">
          {value.id && <button type="button" onClick={() => (armed ? onDelete(value.id) : setArmed(true))} className="text-sm font-medium" style={{ color: 'var(--accent-rose)' }}>{armed ? 'Click again to delete' : 'Delete target'}</button>}
          <span className="flex-1" />
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button className="btn-primary">Save target</button>
        </div>
      </form>
    </div>
  );
}

/* ================= REVIEW ================= */
function ReviewView({ today, bump }: ViewProps) {
  const current = mondayOf(today);
  const [w0, setW0] = useState(current);
  const w6 = addDays(w0, 6);
  const habits = getHabits(), targets = getTargets();
  const week = getWeek(w0), next = getWeek(addDays(w0, 7));

  const rows = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(w0, i), day = getDay(d), tk = day.tasks;
    return {
      d, fut: d > today, focus: day.focus, n: tk.length, done: tk.filter(t => t.done).length,
      big: tk.filter(t => t.priority === 1).length, bigd: tk.filter(t => t.priority === 1 && t.done).length,
      hc: habits.filter(h => !isDateKey(h.created) || h.created <= d).length, hd: habits.filter(h => day.habits[h.id]).length,
      water: day.water, has: hasDay(d),
    };
  });
  const past = rows.filter(r => !r.fut), active = past.filter(r => r.has);
  const sum = (k: 'focus' | 'n' | 'done' | 'big' | 'bigd' | 'hc' | 'hd') => past.reduce((a, r) => a + r[k], 0);
  const water = active.length ? active.reduce((a, r) => a + r.water, 0) / active.length : 0;
  const max = Math.max(60, ...rows.map(r => r.focus));

  const moved = targets.map(t => {
    const log = [...t.log].filter(e => isDateKey(e.date)).sort((a, b) => a.date.localeCompare(b.date));
    const before = log.filter(e => e.date < w0).pop(), upto = log.filter(e => e.date <= w6).pop();
    const a = before ? before.value : t.start, b = upto ? upto.value : a;
    const ms = t.milestones.filter(m => m.done && isDateKey(m.doneAt) && m.doneAt >= w0 && m.doneAt <= w6).map(m => m.title);
    let tasks = 0; for (const r of rows) tasks += getDay(r.d).tasks.filter(x => x.targetId === t.id && x.done).length;
    return { t, s: targetStatus(t, today), delta: b - a, ms, tasks };
  });

  const saveWeek = (monday: string, patch: Partial<typeof week>) => { setWeek(monday, { ...getWeek(monday), ...patch }); bump(); };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button className="btn-ghost w-11 h-11 p-0 grid place-items-center" onClick={() => setW0(addDays(w0, -7))} aria-label="Previous week"><ChevronLeft size={18} /></button>
        <h2 className="text-2xl md:text-3xl font-bold">{w0 === current ? 'This week, ' : ''}{fmt(w0, { day: 'numeric', month: 'short' })} to {fmt(w6, { day: 'numeric', month: 'short' })}</h2>
        <button className="btn-ghost w-11 h-11 p-0 grid place-items-center disabled:opacity-30" disabled={w0 >= current} onClick={() => setW0(addDays(w0, 7))} aria-label="Next week"><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <Kpi value={`${sum('bigd')}/${sum('big')}`} label="Big 3 done" />
        <Kpi value={`${sum('done')}/${sum('n')}`} label="tasks done" />
        <Kpi value={hrs(sum('focus'))} label="focused" />
        <Kpi value={sum('hc') ? `${Math.round((sum('hd') / sum('hc')) * 100)}%` : '–'} label="habits kept" />
        <Kpi value={water ? water.toFixed(1) : '–'} label="glasses a day" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="glass-card">
          <div className="flex items-baseline justify-between mb-2"><h3 className="text-lg font-semibold">Day by day</h3><span className="text-xs" style={{ color: 'var(--text-muted)' }}>Bars show minutes of focus</span></div>
          {rows.map(r => (
            <div key={r.d} className="grid grid-cols-[4.5rem_minmax(0,1fr)_4rem] items-center gap-x-3 py-2.5" style={{ opacity: r.fut ? 0.4 : 1, borderBottom: '1px solid var(--border-subtle)' }}>
              <span className="font-semibold text-sm">{fmt(r.d, { weekday: 'short', day: 'numeric' })}</span>
              <div className="h-3 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}><div className="h-full rounded-full" style={{ width: `${(r.focus / max) * 100}%`, background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-rose))' }} /></div>
              <span className="text-sm text-right" style={{ fontVariantNumeric: 'tabular-nums' }}>{r.focus} min</span>
              <span className="col-start-2 col-span-2 text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>{r.fut ? 'Still to come' : `${r.done}/${r.n} tasks · Big 3 ${r.bigd}/${r.big} · habits ${r.hd}/${r.hc} · water ${r.water}`}</span>
            </div>
          ))}
        </section>
        <section className="glass-card">
          <h3 className="text-lg font-semibold mb-2">Targets this week</h3>
          {moved.length === 0 && <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Add 2027 targets to see how each week moves them.</p>}
          {moved.map(({ t, s, delta, ms, tasks }) => {
            const bits = [delta ? `${delta > 0 ? '+' : ''}${fmtN(delta)} ${t.unit}`.trim() : '', ms.length ? `Milestone: ${ms.join(', ')}` : '', tasks ? `${tasks} ${tasks === 1 ? 'task' : 'tasks'} done` : ''].filter(Boolean);
            return (
              <div key={t.id} className="py-3 space-y-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <div className="font-semibold break-words">{t.title}</div>
                <Bar value={s.progress} pace={s.state === 'done' ? undefined : s.pace} height={8} />
                <div className="text-xs" style={{ color: bits.length ? 'var(--accent-sage)' : 'var(--text-muted)' }}>{Math.round(s.progress * 100)}% done · {bits.length ? bits.join(' · ') : 'No movement this week'}</div>
              </div>
            );
          })}
        </section>
      </div>
      <section className="glass-card grid grid-cols-1 md:grid-cols-2 gap-x-6">
        <h3 className="text-lg font-semibold md:col-span-2">Reflect</h3>
        {([['This week\'s focus', w0, 'focus', week.focus], ['What went well', w0, 'well', week.well], ['What to change', w0, 'improve', week.improve], ['Focus for next week', addDays(w0, 7), 'focus', next.focus]] as const).map(([label, monday, field, v]) => (
          <label key={label} className="block text-sm font-medium mt-3">{label}
            <textarea rows={3} value={v} onChange={e => saveWeek(monday, { [field]: e.target.value.slice(0, 5000) })} className="input-glass mt-1.5" />
          </label>
        ))}
        <p className="text-xs mt-3 md:col-span-2" style={{ color: 'var(--text-muted)' }}>Saves as you type. "Focus for next week" shows on the Today tab once that week starts.</p>
      </section>
    </div>
  );
}
