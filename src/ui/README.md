# Building blocks

Language: `DESIGN.md`. Import everything from `../ui`. Do not build a second version of something listed here; if a block is missing or wrong, change it here.

## Rules in one minute

- Red handwriting (`by="school"`) only for grades. A cancelled or changed lesson is red in the normal font. Dates are blue in the normal font. Blue (`by="me"`, `text-tinte`) for what belongs to the user and for everything tappable. Pencil (`by="calc"`, `text-bleistift`) for calculated values, on squared paper. Grey is never used for side text: make it smaller (`text-klein`), not paler.
- Red never warns. A real warning is a sentence in `Highlight`.
- Pages are full width: `<main>` has no padding. Every block brings its own `px-seite` (16 px, 27 px from 1040 px). Plain content of yours needs `px-seite` too.
- One column of at most 720 px at every width: this is a phone app that also runs on a PC. `desk:` (1040 px) only centres sheets.

## Tokens (Tailwind classes)

They switch with `.dark` on their own, so `dark:` is not needed.

| Kind | Names |
|---|---|
| Colours `bg- text- border- fill- stroke-` | `blatt` `druck` `rotstift` `tinte` `bleistift` `marker` `kaestchen` (thin lines) `linie` (lines of the timetable only) `rand` (margin line only) `auf-tinte` `auf-marker` (text on those surfaces) `taste` (pressed or hovered row) |
| Text sizes | `text-satz` 36 (h1) `text-fach` 30 `text-titel` 21 (h2) `text-zeile` 18 `text-text` 17 (default) `text-klein` 15 `text-mini` 13 (times only) |
| Spaces | `px-seite` page padding, `*-rand` width of the margin, `*-k` one square (18 px) |
| Font | `font-hand`, only through `Mark`, `Hand` |
| Surface | `kariert` (through `Squared`), `sticky-bar` (buttons that stay at the top) |

A size with its own line height (`text-titel/[18px]`) loses the weight of the token: add `font-bold`.

## Page

```tsx
<PageHead title="Du kannst noch 96 Stunden frei planen.">
  <p>Bisher warst du 91,8 % da, nötig sind 70 %.</p>
</PageHead>

```

`PageHead` holds the only `h1`. Sections follow each other in one column, never side by side.

## Margin

```tsx
<MarginSection title="Was ansteht" intro="Die nächsten vier Wochen">
  <MarginList>
    <MarginRow note={<span className="text-zeile font-bold text-tinte">14.1.</span>} onSelect={() => open(event)}>
      <RowTitle tappable>Schulaufgabe Physik</RowTitle>
      <span className="block text-klein">Donnerstag, morgen</span>
    </MarginRow>
  </MarginList>
  <MarginText>Text that keeps clear of the line.</MarginText>
</MarginSection>
```

- `onSelect` turns the row into a button. Its content must then be `span`s without other controls; one extra control (up to 44 px) goes into `action`. Without `onSelect` the row may hold anything.
- `compact` for lower rows, `wide` on the section for the large grade of a subject.
- `RowTitle` lets long compounds break. For other headings with subject names use `softHyphens(name)` and `lang="de" hyphens-auto wrap-break-word`. The soft hyphens are part of `textContent`: in screenshot scripts search for a short part of the name.

## Mark, Hand

```tsx
<Mark value={2} tilt={index} label="Notenschluss 2" />
<Mark value={3} by="calc" size="sm" />
<Mark value={1} size="xl" fixed label="Endnote 1" />
<Hand>2</Hand>
```

`value={null}` prints "noch keine". `fixed` draws the circle: the grade can no longer change. A 1 gets its swash by itself. `fresh` writes the grade once. The font has a slashed zero, `Hand` draws an O and keeps the real text for screen readers, so pass text as a plain string.

## Squared

```tsx
<Squared title="Zielnote">
  <SquaredLabel>Am Ende will ich eine</SquaredLabel>
  <GradeKeys label="Zielnote" value={target} onChange={setTarget} />
  <SquaredGap />
  <SquaredRow result={<Mark value={3} by="calc" size="sm" />}>Nächste Schulaufgabe</SquaredRow>
  <SquaredRow result="jede Note reicht">Nächste Ex</SquaredRow>
  <SquaredText>Longer text on an opaque block.</SquaredText>
</Squared>
```

`SquaredLabel` holds the words above keys or an input. Title, labels and text cover the squares over the full width, so do not put bare text on them.

`SquaredRow`, `SquaredText` and the title round their height up to whole squares, also when the text changes. For an own block use heights and widths in multiples of 18 px and `kaestchen-breit` for the full width. Inside a `Sheet` give `Squared` the class `-mx-seite`.

## HourGrid

```tsx
<HourGrid
  limit={forecast.allowedHours}
  segments={[
    { kind: 'missed', hours: 18 },
    { kind: 'registered', hours: 12 },
    { kind: 'planned', hours: 22 },
    { kind: 'buffer', hours: 30 },
    { kind: 'free', hours: 150 },
  ]}
  label="232 Kästchen, jedes steht für eine Stunde: 18 gefehlt, 12 eingetragen, ..."
/>
<HourSign kind="planned" /> Von dir geplant
```

Parts of an hour are fine. Hours beyond `limit` turn yellow. The numbers must also stand next to it as text.

## GradeKeys, GradeAddKeys

```tsx
<GradeKeys label="Note" by="school" value={value} onChange={setValue} />
<GradeKeys label="Mündliche Note" by="calc" value={oral} onChange={setOral}
  none={{ label: 'keine', onSelect: () => setOral(null) }} />
<GradeAddKeys label="Schulaufgabe dazudenken" onAdd={(value) => add('SA', value)} />
```

`GradeKeys` are radio buttons (one stays selected), `GradeAddKeys` are plain buttons (each tap adds one). Where a tap saves at once, use `GradeAddKeys` with `value` and `busy`: the arrow keys of radio buttons would save every grade on the way. `grades={[1, 2, 3, 4, 5]}` limits the choice. Six keys fit into 360 px.

## Button, IconButton, Segments

```tsx
<Button variant="primary" type="submit" disabled={saving}>Speichern</Button>
<Button onClick={openPoints}>Punkterechner</Button>
<Button variant="text" onClick={edit}>Verbindung ändern</Button>
<Button variant="pencil" onClick={erase}>Radieren</Button>
<Button pressed={type === 'SA'} onClick={() => setType('SA')}>Schulaufgabe</Button>
<IconButton aria-label="Vorige Woche" onClick={back}><ChevronLeft /></IconButton>
<a className={buttonClass('secondary')} href={url}>Im Browser öffnen</a>
<Segments label="Zeitraum" options={[{ id: 'week', label: 'Woche' }]} value={view} onChange={setView} />
```

One primary button per page or sheet. `pressed` is for a choice between buttons, `Segments` for another view of the same page: the chosen one is black on a thick bar, never blue and underlined like a text button. Put actions such as "Heute" elsewhere. A disabled button gets the dashed pencil outline of a disabled field; say next to it what is missing. `type` is `button` unless set.

## Field

```tsx
<Field label="Datum" hint="Optional" error={error}>
  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
</Field>
```

Inputs, selects and textareas are styled in `index.css` and need no classes. `error` is read out as an alert.

## Highlight

```tsx
<p><Highlight>Fehlzeiten aus WebUntis fehlen, das Ergebnis ist zu günstig.</Highlight></p>
```

## Sheet

```tsx
<Sheet open={open} title="Neue Note eintragen" intro="Nur gerechnet" onClose={onClose}>
  <form className="space-y-4">...</form>
</Sheet>
```

Brings the dialog role, title, close button, Escape for the topmost sheet, closing by a tap beside it, focus into the sheet, inside it and back to where it was. Do not call `useEscapeKey` for it again. `onTop` for a sheet above another sheet, `wide` for 576 px. The content is mounted only while it is open.

## EmptyState

```tsx
<EmptyState title="Noch keine Termine" actions={<Button variant="primary">Termin eintragen</Button>}>
  Trag deine nächste Schulaufgabe ein.
</EmptyState>
```

## cx

`cx('a', active && 'b')` joins class names; it does not resolve conflicts between classes.

## rememberFocus

`const restore = rememberFocus(element)` before something is removed; `restore()` focuses the element again or, if it is gone, the next control on the page. `Sheet` and `ConfirmButton` do this on their own.

## Info

A small "i" that opens an explanation. The parent is `flex flex-wrap`.

```tsx
<Info label="Wie Noten zählen">Schulaufgaben zählen doppelt, Exen einfach.</Info>
```
