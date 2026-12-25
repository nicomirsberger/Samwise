import {
  Calendar,
  CalendarDays,
  Clock,
  GraduationCap,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatCalendarEventTime,
  formatIsoDateGerman,
  formatIsoDateWeekdayGerman,
} from '../domain/calendarSeed';
import type {
  CalendarDisplayItem,
  CalendarEvent,
  CalendarEventCategory,
  CalendarEventInput,
} from '../domain/calendarTypes';

export const CATEGORY_META: Record<
  CalendarEventCategory | 'holiday',
  {
    label: string;
    badgeBg: string;
    badgeText: string;
    chipBg: string;
    chipBorder: string;
    chipText: string;
    dot: string;
  }
> = {
  exam: {
    label: 'Prüfung',
    badgeBg: 'bg-rose-100 dark:bg-rose-500/20',
    badgeText: 'text-rose-800 dark:text-rose-200',
    chipBg: 'bg-rose-50/95 dark:bg-rose-950/75',
    chipBorder: 'border-rose-300 dark:border-rose-500/50',
    chipText: 'text-rose-900 dark:text-rose-100',
    dot: 'bg-rose-500 dark:bg-rose-400',
  },
  event: {
    label: 'Termin',
    badgeBg: 'bg-teal-100 dark:bg-teal-500/20',
    badgeText: 'text-teal-800 dark:text-teal-200',
    chipBg: 'bg-teal-50/95 dark:bg-teal-950/75',
    chipBorder: 'border-teal-300 dark:border-teal-500/50',
    chipText: 'text-teal-900 dark:text-teal-100',
    dot: 'bg-teal-500 dark:bg-teal-400',
  },
  class: {
    label: 'Unterricht',
    badgeBg: 'bg-indigo-100 dark:bg-indigo-500/20',
    badgeText: 'text-indigo-800 dark:text-indigo-200',
    chipBg: 'bg-indigo-50/95 dark:bg-indigo-950/75',
    chipBorder: 'border-indigo-300 dark:border-indigo-500/50',
    chipText: 'text-indigo-900 dark:text-indigo-100',
    dot: 'bg-indigo-500 dark:bg-indigo-400',
  },
  deadline: {
    label: 'Frist',
    badgeBg: 'bg-amber-100 dark:bg-amber-500/20',
    badgeText: 'text-amber-900 dark:text-amber-200',
    chipBg: 'bg-amber-50/95 dark:bg-amber-950/75',
    chipBorder: 'border-amber-300 dark:border-amber-500/50',
    chipText: 'text-amber-950 dark:text-amber-100',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
  holiday: {
    label: 'Ferien',
    badgeBg: 'bg-emerald-100 dark:bg-emerald-500/20',
    badgeText: 'text-emerald-800 dark:text-emerald-200',
    chipBg: 'bg-emerald-50/95 dark:bg-emerald-950/75',
    chipBorder: 'border-emerald-300 dark:border-emerald-500/50',
    chipText: 'text-emerald-900 dark:text-emerald-100',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
  },
};

function hhmmToTimeInput(hhmm: number | null, fallback: string): string {
  if (hhmm === null || !Number.isFinite(hhmm)) return fallback;
  const h = Math.floor(hhmm / 100);
  const m = hhmm % 100;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function timeInputToHhmm(val: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(val.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 100 + mm;
}

/* -------------------------------------------------------------------------- */
/*  1. Single Termin Detail Sheet                                             */
/* -------------------------------------------------------------------------- */

interface CalendarEventDetailSheetProps {
  item: CalendarDisplayItem | null;
  saving: boolean;
  onClose: () => void;
  onJumpToDate: (isoDate: string) => void;
  onEdit: (event: CalendarEvent) => void;
  onDelete: (eventId: string) => Promise<boolean>;
}

export function CalendarEventDetailSheet({
  item,
  saving,
  onClose,
  onJumpToDate,
  onEdit,
  onDelete,
}: CalendarEventDetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [item?.id]);

  if (!item) return null;

  const meta = CATEGORY_META[item.category];
  const weekday = formatIsoDateWeekdayGerman(item.date);
  const dateLabel =
    item.endDate && item.endDate !== item.date
      ? `${weekday}, ${formatIsoDateGerman(item.date)} – ${formatIsoDateGerman(item.endDate)}`
      : `${weekday}, ${formatIsoDateGerman(item.date)}`;
  const timeText =
    item.kind === 'holiday'
      ? 'Ferien (WebUntis)'
      : formatCalendarEventTime({
          allDay: item.allDay,
          startTime: item.startTime,
          endTime: item.endTime,
          timeLabel: item.timeLabel,
        });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
              {meta.label}
            </span>
            <h3 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-snug">
              {item.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                Wann
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">{dateLabel}</div>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Uhrzeit / Stunde
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">{timeText}</div>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Beschreibung
            </div>
            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {item.description || 'Keine weitere Beschreibung hinterlegt.'}
            </p>
          </div>

          {item.kind === 'event' && item.category === 'class' && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Hinweis: Samstags-Unterricht wird im Stundenplan angezeigt, aber nicht in die
              WebUntis-Anwesenheitsquote eingerechnet.
            </p>
          )}
        </div>

        <div className="px-5 py-4 bg-slate-50/70 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onJumpToDate(item.date);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <CalendarDays className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            Im Plan zeigen
          </button>

          {item.kind === 'event' && (
            <div className="flex items-center gap-2">
              {confirmDelete ? (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      const ok = await onDelete(item.event.id);
                      if (ok) onClose();
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 text-white px-3 py-2 text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Endgültig löschen
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(item.event)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Bearbeiten
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Termin löschen"
                    className="inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 p-2 hover:bg-rose-100 dark:hover:bg-rose-500/25 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  2. Create / Edit Termin Form Sheet                                        */
/* -------------------------------------------------------------------------- */

interface CalendarEventFormSheetProps {
  open: boolean;
  editingEvent: CalendarEvent | null;
  defaultDate: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (input: CalendarEventInput, existing?: CalendarEvent | null) => Promise<boolean>;
}

const CATEGORY_OPTIONS: Array<{ value: CalendarEventCategory; label: string }> = [
  { value: 'event', label: 'Termin' },
  { value: 'exam', label: 'Prüfung' },
  { value: 'class', label: 'Unterricht' },
  { value: 'deadline', label: 'Frist' },
];

export function CalendarEventFormSheet({
  open,
  editingEvent,
  defaultDate,
  saving,
  error,
  onClose,
  onSave,
}: CalendarEventFormSheetProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [allDay, setAllDay] = useState(true);
  const [startStr, setStartStr] = useState('08:00');
  const [endStr, setEndStr] = useState('09:30');
  const [timeLabel, setTimeLabel] = useState('');
  const [category, setCategory] = useState<CalendarEventCategory>('event');
  const [description, setDescription] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    if (editingEvent) {
      setTitle(editingEvent.title);
      setDate(editingEvent.date);
      setAllDay(editingEvent.allDay);
      setStartStr(hhmmToTimeInput(editingEvent.startTime, '08:00'));
      setEndStr(hhmmToTimeInput(editingEvent.endTime, '09:30'));
      setTimeLabel(editingEvent.timeLabel ?? '');
      setCategory(editingEvent.category);
      setDescription(editingEvent.description);
    } else {
      setTitle('');
      setDate(defaultDate);
      setAllDay(true);
      setStartStr('08:00');
      setEndStr('09:30');
      setTimeLabel('');
      setCategory('event');
      setDescription('');
    }
  }, [open, editingEvent, defaultDate]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!title.trim()) {
      setLocalError('Bitte gib ein kurzes Stichwort als Titel ein.');
      return;
    }
    if (!date) {
      setLocalError('Bitte wähle ein Datum.');
      return;
    }

    let startTime: number | null = null;
    let endTime: number | null = null;
    if (!allDay) {
      startTime = timeInputToHhmm(startStr);
      endTime = timeInputToHhmm(endStr);
      if (startTime === null || endTime === null) {
        setLocalError('Bitte gib gültige Start- und Endzeiten an.');
        return;
      }
      if (endTime <= startTime) {
        setLocalError('Die Endzeit muss nach der Startzeit liegen.');
        return;
      }
    }

    const ok = await onSave(
      {
        title: title.trim(),
        description: description.trim(),
        date,
        allDay,
        startTime,
        endTime,
        timeLabel: timeLabel.trim() || null,
        category,
      },
      editingEvent
    );
    if (ok) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-5 pt-5 pb-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 z-10">
          <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {editingEvent ? 'Termin bearbeiten' : 'Termin hinzufügen'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="px-5 py-4 space-y-4">
          {(localError || error) && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-300 font-medium"
            >
              {localError ?? error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Stichwort (Anzeige im Stundenplan)
            </label>
            <input
              type="text"
              maxLength={60}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. Mündl. Prüfung, Vortrag, Exkursion"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Datum
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kategorie
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {CATEGORY_OPTIONS.map((opt) => {
                  const active = category === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCategory(opt.value)}
                      className={`rounded-xl px-2.5 py-2 text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Ganztägig</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {allDay
                    ? 'Erscheint oben am Tag als Termin-Banner.'
                    : 'Erscheint zur angegebenen Uhrzeit (50/50 neben Unterricht).'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={allDay}
                onClick={() => setAllDay((v) => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer shrink-0 ${
                  allDay ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-slate-900 shadow-xs transition ${
                    allDay ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {!allDay && (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Von
                  </label>
                  <input
                    type="time"
                    required
                    value={startStr}
                    onChange={(e) => setStartStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Bis
                  </label>
                  <input
                    type="time"
                    required
                    value={endStr}
                    onChange={(e) => setEndStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Optionaler Zeit-Hinweis (z. B. „bis 12:00 Uhr“ oder „ab 09:45 Uhr“)
              </label>
              <input
                type="text"
                maxLength={40}
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                placeholder="Leer lassen für automatische Anzeige"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Beschreibung (alle Infos, Raum, Hinweise)
            </label>
            <textarea
              rows={3}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ausführliche Infos zum Termin…"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 text-white px-5 py-2.5 text-xs font-semibold shadow-xs hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Speichert…' : editingEvent ? 'Änderungen speichern' : 'Termin speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  3. Full Termine / Ferien Tabbed List Sheet                                */
/* -------------------------------------------------------------------------- */

export type CalendarListTab = 'events' | 'holidays';

interface CalendarEventsListSheetProps {
  open: boolean;
  initialTab: CalendarListTab;
  eventItems: CalendarDisplayItem[];
  holidayItems: CalendarDisplayItem[];
  todayIso: string;
  onClose: () => void;
  onSelectItem: (item: CalendarDisplayItem) => void;
  onOpenAdd: () => void;
}

export function CalendarEventsListSheet({
  open,
  initialTab,
  eventItems,
  holidayItems,
  todayIso,
  onClose,
  onSelectItem,
  onOpenAdd,
}: CalendarEventsListSheetProps) {
  const [activeTab, setActiveTab] = useState<CalendarListTab>(initialTab);
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const sourceItems = activeTab === 'events' ? eventItems : holidayItems;
  const filtered = showPast
    ? sourceItems
    : sourceItems.filter((item) => item.endDate >= todayIso);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {activeTab === 'events' ? 'Alle Termine' : 'Schulferien (WebUntis)'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {filtered.length}{' '}
              {activeTab === 'events'
                ? 'Termine · Tippe auf einen Termin für Details'
                : 'Ferienzeiträume · Tippe für Details & Plan-Sprung'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {activeTab === 'events' && (
              <button
                type="button"
                onClick={onOpenAdd}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 text-white px-3 py-2 text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Termin hinzufügen
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Schließen"
              className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Dedicated Termine | Ferien tab bar + Anstehend/Alle filter */}
        <div className="px-5 py-2.5 bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/75 dark:bg-slate-800/80 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('events')}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                activeTab === 'events'
                  ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Termine ({eventItems.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('holidays')}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                activeTab === 'holidays'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Ferien ({holidayItems.length})
            </button>
          </div>

          <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800/70 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setShowPast(false)}
              className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                !showPast ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Anstehend
            </button>
            <button
              type="button"
              onClick={() => setShowPast(true)}
              className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                showPast ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Alle ({sourceItems.length})
            </button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800 px-3 py-2">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2 px-4">
              <Sparkles className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {activeTab === 'events'
                  ? 'Keine Termine in dieser Ansicht.'
                  : 'Keine Ferien geladen. Tippe im Stundenplan einmal auf „Sync“, um Ferien aus WebUntis zu übernehmen.'}
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const meta = CATEGORY_META[item.category];
              const isPast = item.endDate < todayIso;
              const weekday = formatIsoDateWeekdayGerman(item.date);
              const dateRange =
                item.endDate !== item.date
                  ? `${formatIsoDateGerman(item.date)} – ${formatIsoDateGerman(item.endDate)}`
                  : `${weekday}, ${formatIsoDateGerman(item.date)}`;
              const timeStr =
                item.kind === 'holiday'
                  ? 'Schulferien'
                  : formatCalendarEventTime({
                      allDay: item.allDay,
                      startTime: item.startTime,
                      endTime: item.endTime,
                      timeLabel: item.timeLabel,
                    });

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className={`w-full text-left px-3 py-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/80 transition flex items-start justify-between gap-3 cursor-pointer ${
                    isPast ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${meta.dot}`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{dateRange}</span>
                        <span>·</span>
                        <span>{timeStr}</span>
                      </div>
                      {item.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>
                  {item.category === 'exam' && (
                    <GraduationCap className="w-4 h-4 text-rose-500 shrink-0 mt-1" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
