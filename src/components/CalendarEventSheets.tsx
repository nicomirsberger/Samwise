import { useEffect, useRef, useState } from 'react';
import { formatCalendarEventTime } from '../domain/calendarSeed';
import type {
  CalendarDisplayItem,
  CalendarEvent,
  CalendarEventCategory,
  CalendarEventInput,
} from '../domain/calendarTypes';
import {
  dayRangeText,
  listDateRange,
  longWeekday,
  marginDateRange,
  relativeDay,
  schoolYearOf,
} from '../domain/dateText';
import {
  Button,
  Field,
  Highlight,
  MarginList,
  MarginRow,
  MarginSection,
  MarginText,
  RowTitle,
  Segments,
  Sheet,
} from '../ui';
import { ConfirmButton } from './ConfirmButton';

export const CATEGORY_LABEL: Record<CalendarEventCategory | 'holiday', string> = {
  exam: 'Prüfung',
  event: 'Termin',
  class: 'Unterricht',
  deadline: 'Frist',
  holiday: 'Ferien',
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

function timeText(item: CalendarDisplayItem): string {
  return item.kind === 'holiday' ? 'Schulferien' : formatCalendarEventTime(item);
}

function daysUntil(item: CalendarDisplayItem, todayIso: string): string {
  if (item.date < todayIso && item.endDate >= todayIso) return 'läuft gerade';
  return `${longWeekday(item.date)}, ${relativeDay(item.date, todayIso)}`;
}

/** An event or holiday in a list. */
export function CalendarItemRow({
  item,
  todayIso,
  detailed = false,
  onSelect,
}: {
  item: CalendarDisplayItem;
  todayIso: string;
  /** The full date and the description instead of the days until then. */
  detailed?: boolean;
  onSelect: () => void;
}) {
  const dates = marginDateRange(item.date, item.endDate);
  return (
    <MarginRow
      note={<span className="text-zeile font-bold text-tinte">{dates}</span>}
      onSelect={onSelect}>
      <RowTitle tappable>{item.title}</RowTitle>
      <span className="block text-klein">
        {detailed
          ? listDateRange(item.date, item.endDate, schoolYearOf(todayIso))
          : daysUntil(item, todayIso)}
        {detailed && item.endDate < todayIso && ', vorbei'}
      </span>
      <span className="block text-klein">
        {item.kind === 'holiday'
          ? timeText(item)
          : `${CATEGORY_LABEL[item.category]}, ${timeText(item).replace(/^G/, 'g')}`}
      </span>
      {detailed && item.description && (
        <span className="line-clamp-1 text-klein">{item.description}</span>
      )}
    </MarginRow>
  );
}

interface CalendarEventDetailSheetProps {
  item: CalendarDisplayItem | null;
  todayIso: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onJumpToDate: (isoDate: string) => void;
  onEdit: (event: CalendarEvent) => void;
  onDelete: (eventId: string) => Promise<boolean>;
}

export function CalendarEventDetailSheet({
  item,
  todayIso,
  saving,
  error,
  onClose,
  onJumpToDate,
  onEdit,
  onDelete,
}: CalendarEventDetailSheetProps) {
  const [asking, setAsking] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  useEffect(() => {
    setAsking(false);
    setDeleteFailed(false);
  }, [item?.id]);

  if (!item) return null;

  return (
    <Sheet open onTop title={item.title} intro={CATEGORY_LABEL[item.category]} onClose={onClose}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
        <dt>Wann</dt>
        <dd className="font-semibold">
          {dayRangeText(item.date, item.endDate, schoolYearOf(todayIso))}
        </dd>
        <dt>Uhrzeit</dt>
        <dd className="font-semibold">
          {item.kind === 'holiday' ? 'Ferien (WebUntis)' : timeText(item)}
        </dd>
      </dl>
      <div>
        <h3 className="text-klein font-semibold">Beschreibung</h3>
        <p className="wrap-break-word whitespace-pre-line">
          {item.description || 'Keine weitere Beschreibung hinterlegt.'}
        </p>
      </div>
      {item.category === 'class' && longWeekday(item.date) === 'Samstag' && (
        <p className="text-klein">
          Hinweis: Samstags-Unterricht wird im Stundenplan angezeigt, aber nicht in die
          WebUntis-Anwesenheitsquote eingerechnet.
        </p>
      )}
      {deleteFailed && error && (
        <p role="alert">
          <Highlight>{error}</Highlight>
        </p>
      )}

      <div className="flex flex-wrap gap-2.5">
        {!asking && item.kind === 'event' && (
          <Button variant="primary" onClick={() => onEdit(item.event)}>
            Bearbeiten
          </Button>
        )}
        {!asking && (
          <Button
            onClick={() => {
              onJumpToDate(item.date);
              onClose();
            }}
          >
            Im Plan zeigen
          </Button>
        )}
        {item.kind === 'event' && (
          <ConfirmButton
            key={item.id}
            label="Löschen"
            confirmLabel="Endgültig löschen"
            question="Diesen Termin endgültig löschen?"
            disabled={saving}
            onAsk={setAsking}
            onConfirm={async () => {
              setDeleteFailed(false);
              const ok = await onDelete(item.event.id);
              if (ok) onClose();
              else setDeleteFailed(true);
              return ok;
            }}
          />
        )}
      </div>
    </Sheet>
  );
}

interface CalendarEventFormSheetProps {
  open: boolean;
  editingEvent: CalendarEvent | null;
  defaultDate: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (input: CalendarEventInput, existing?: CalendarEvent | null) => Promise<boolean>;
}

type FormField = 'title' | 'date' | 'start' | 'end';

const CATEGORY_OPTIONS: CalendarEventCategory[] = ['event', 'exam', 'class', 'deadline'];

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
  const [problem, setProblem] = useState<{ field: FormField; text: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!open) return;
    setProblem(null);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    const reject = (field: FormField, text: string) => {
      setProblem({ field, text });
      form.current?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
    };

    if (!title.trim()) {
      reject('title', 'Bitte gib ein kurzes Stichwort als Titel ein.');
      return;
    }
    if (!date) {
      reject('date', 'Bitte wähle ein Datum.');
      return;
    }

    let startTime: number | null = null;
    let endTime: number | null = null;
    if (!allDay) {
      startTime = timeInputToHhmm(startStr);
      endTime = timeInputToHhmm(endStr);
      if (startTime === null || endTime === null) {
        reject(
          startTime === null ? 'start' : 'end',
          'Bitte gib gültige Start- und Endzeiten an.'
        );
        return;
      }
      if (endTime <= startTime) {
        reject('end', 'Die Endzeit muss nach der Startzeit liegen.');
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

  const errorOf = (field: FormField) => (problem?.field === field ? problem.text : null);
  /** The message goes once the field changes. */
  const fieldProps = (field: FormField, setValue: (value: string) => void) => ({
    name: field,
    required: true,
    'aria-invalid': problem?.field === field || undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setValue(e.target.value);
      setProblem((current) => (current?.field === field ? null : current));
    },
  });

  return (
    <Sheet
      open={open}
      onTop
      title={editingEvent ? 'Termin bearbeiten' : 'Termin hinzufügen'}
      onClose={onClose}
    >
      <form
        ref={form}
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        // Keeps the label in view as well when a field is focused.
        className="space-y-4 [&_:is(input,textarea)]:scroll-mt-9"
      >
        {error && (
          <p role="alert">
            <Highlight>{error}</Highlight>
          </p>
        )}

        <Field label="Stichwort (Anzeige im Stundenplan)" error={errorOf('title')}>
          <input
            type="text"
            maxLength={60}
            value={title}
            {...fieldProps('title', setTitle)}
            placeholder="z. B. Mündl. Prüfung, Vortrag"
          />
        </Field>

        <Field label="Datum" error={errorOf('date')}>
          <input type="date" value={date} {...fieldProps('date', setDate)} />
        </Field>

        <div role="group" aria-labelledby="termin-kategorie">
          <p id="termin-kategorie" className="mb-1 font-medium">
            Kategorie
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {CATEGORY_OPTIONS.map((value) => (
              <Button key={value} pressed={category === value} onClick={() => setCategory(value)}>
                {CATEGORY_LABEL[value]}
              </Button>
            ))}
          </div>
        </div>

        <label className="flex min-h-11 items-start gap-3 py-1">
          <input
            type="checkbox"
            role="switch"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
            className="mt-px"
          />
          <span>
            <span className="block font-semibold">Ganztägig</span>
            <span className="block text-klein">
              {allDay
                ? 'Erscheint oben am Tag.'
                : 'Erscheint zur angegebenen Uhrzeit neben dem Unterricht.'}
            </span>
          </span>
        </label>

        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Von" error={errorOf('start')}>
              <input type="time" value={startStr} {...fieldProps('start', setStartStr)} />
            </Field>
            <Field label="Bis" error={errorOf('end')}>
              <input type="time" value={endStr} {...fieldProps('end', setEndStr)} />
            </Field>
          </div>
        )}

        <Field
          label="Zeit-Hinweis"
          hint="Optional, zum Beispiel „bis 12:00 Uhr“ oder „ab 9:45 Uhr“"
        >
          <input
            type="text"
            maxLength={40}
            value={timeLabel}
            onChange={(e) => setTimeLabel(e.target.value)}
            placeholder="Leer: automatisch"
          />
        </Field>

        <Field label="Beschreibung (alle Infos, Raum, Hinweise)">
          <textarea
            rows={3}
            maxLength={600}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ausführliche Infos zum Termin…"
            className="resize-none"
          />
        </Field>

        <div className="flex flex-wrap gap-2.5">
          <Button variant="primary" type="submit" disabled={saving}>
            {saving ? 'Speichert…' : editingEvent ? 'Änderungen speichern' : 'Termin speichern'}
          </Button>
          <Button onClick={onClose}>Abbrechen</Button>
        </div>
      </form>
    </Sheet>
  );
}

export type CalendarListTab = 'events' | 'holidays';

/** Events and holidays are never mixed in one list. */
export function CalendarTabs({
  value,
  eventCount,
  holidayCount,
  onChange,
}: {
  value: CalendarListTab;
  eventCount: number;
  holidayCount: number;
  onChange: (tab: CalendarListTab) => void;
}) {
  return (
    <Segments
      label="Termine oder Ferien"
      options={[
        { id: 'events', label: `Termine (${eventCount})` },
        { id: 'holidays', label: `Ferien (${holidayCount})` },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

interface CalendarEventsListSheetProps {
  open: boolean;
  initialTab: CalendarListTab;
  eventItems: CalendarDisplayItem[];
  holidayItems: CalendarDisplayItem[];
  todayIso: string;
  /** WebUntis is connected on this device. */
  canSync: boolean;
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
  canSync,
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

  const sourceItems = activeTab === 'events' ? eventItems : holidayItems;
  const filtered = showPast
    ? sourceItems
    : sourceItems.filter((item) => item.endDate >= todayIso);

  return (
    <Sheet
      open={open}
      wide
      title={activeTab === 'events' ? 'Alle Termine' : 'Schulferien (WebUntis)'}
      intro="Tippe auf einen Eintrag, um mehr zu sehen."
      onClose={onClose}
    >
      <CalendarTabs
        value={activeTab}
        eventCount={eventItems.length}
        holidayCount={holidayItems.length}
        onChange={setActiveTab}
      />
      <Button variant="text" onClick={() => setShowPast((shown) => !shown)}>
        {showPast ? 'Nur anstehende zeigen' : 'Auch vergangene zeigen'}
      </Button>
      <div className="-mx-seite">
        <MarginSection>
          {filtered.length === 0 ? (
            <MarginText>
              {activeTab === 'events'
                ? 'Keine Termine in dieser Ansicht.'
                : sourceItems.length > 0
                  ? 'Keine Ferien in dieser Ansicht.'
                  : `Keine Ferien geladen. Sie kommen aus WebUntis, wenn du ${
                      canSync ? 'im Plan auf „Aktualisieren“ tippst' : 'es verbindest'
                    }.`}
            </MarginText>
          ) : (
            <MarginList>
              {filtered.map((item) => (
                <CalendarItemRow
                  key={item.id}
                  item={item}
                  todayIso={todayIso}
                  detailed
                  onSelect={() => onSelectItem(item)}
                />
              ))}
            </MarginList>
          )}
        </MarginSection>
      </div>
      {activeTab === 'events' && <Button onClick={onOpenAdd}>Termin hinzufügen</Button>}
    </Sheet>
  );
}
