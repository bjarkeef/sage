# Sage design system

Sage 2.0 answers at a glance. Every page opens with the answer, as a figure or a
short sentence, and the charts and lists under it are the evidence. Light and dark are equals; a new visitor gets whichever their device
asks for.

Live values are in `src/styles/tokens.css` and `src/styles/globals.css`. This
file says what they are for.

## 1. The rules that matter most

1. **Open with the answer.** One answer can be a sentence. Several figures stand
   apart, each under its own name, as at the top of Home: nobody should have to
   read a figure out of a paragraph. Card titles do the same where they can: "€128 arrives in January",
   not "Upcoming payments". If a title could sit on anyone's page, look for the
   figure it should have held.
2. **One page, one question.** Lead with one figure. Before adding another, name
   the question it answers and check that nothing on the page answers it already.
   Two figures that answer one question by different methods do not share a
   screen, and one screen never shows the same figure with two values.
3. **Say which basis a figure has.** Before or after tax, a year or a month,
   declared or estimated. In words, next to the figure.
4. **Space separates, lines do not.** If two things are hard to tell apart, move
   them further apart before drawing anything between them.
5. **Colour carries meaning or it is not there.** See §3.

## 2. Type

Two families. There is no monospace and there are no capitals.

| Role                       | How                                   | Spec                                                          |
| -------------------------- | ------------------------------------- | ------------------------------------------------------------- |
| The sentence a page opens  | `lead-sentence`                       | Newsreader 400, 34 to 54px. One per page, and it is the `h1`  |
| Page title                 | `PageHeader`                          | Newsreader 400, 36px (`text-title`)                           |
| Card and section title     | `CardTitle`, `SectionHeader`          | Newsreader 500, 24px (`text-heading`)                         |
| The first figure on Home   | `lead-num`                            | Newsreader 400, 56 to 76px. One per page                      |
| Large figure               | `hero-num`, `stat-num` through `Stat` | Newsreader, 44px and 30px                                     |
| The line under a sentence  | `text-lead`                           | Hanken Grotesk, 18px                                          |
| Body                       | `text-base`                           | 16px                                                          |
| Rows and controls          | `text-sm`, `text-data`                | 15px                                                          |
| Column headers, small text | `label-quiet`, `text-xs`              | **14px, the smallest text in the app**                        |
| The phone's bottom bar     | `text-tab`                            | 13px, the one exception, with 13px chart axes on older charts |

- Figures in columns are `tabular-nums`. Figures in a sentence are not.
- `label-quiet` names a figure or a column. **It is never a form label**: forms
  use `Field`, which draws a real `<label>`.
- Dates are written for people (`May 11, 2026`), through `formatDate`.

## 3. Colour

The ground is neutral in both themes: warm off-white, and near-black for dark. It
is never tinted green, because green is a meaning. In dark, a card is one step
lighter than the ground, and what floats is one step lighter again.

| Token                            | Means                                                                   |
| -------------------------------- | ----------------------------------------------------------------------- |
| `--income`, `--certainty-*`      | **Green is dividends.** Nothing else in the app is this green           |
| `--chart-line`, `--chart-area`   | **Blue is what the portfolio is worth**                                 |
| `--gain`, `--loss`               | Small change figures only. Never a large figure, an area or a status    |
| `--primary`                      | The filled button and a switch that is on                               |
| `--seg-1` to `--seg-7`, seg-rest | Categories, in fixed order. A colour follows its category, not its rank |
| `--foreground`, `--link-rule`    | A text link is ink with a quiet rule under it (`text-link`), not a hue  |

- The category colours were checked for colour blindness as a set, in both
  themes. Changing one means checking all of them again. `--seg-5` is just under
  3:1 on a light card, so a chart that uses it also names its parts in text.
- A saved change is confirmed in neutral words. Green would say that deleting a
  row was good news.
- An asset's own price line may take the direction of the range it shows,
  because on that page the line answers "how did this go".

### Certainty is Sage's signature

Every payment is **paid**, **declared** or **estimated**, and the mark says so:

| State     | Mark                                                 |
| --------- | ---------------------------------------------------- |
| Paid      | Solid                                                |
| Declared  | Lighter                                              |
| Estimated | An outline. The fill is nearly the card's own colour |

Take the marks from `components/charts/certainty-bars.tsx` in the web app
(`CERTAINTY_STYLE`, `CertaintyLegend`). The estimated fill must always be drawn
with its line; alone it cannot be seen. The word is "Declared", never
"Confirmed". Do not use opacity to say how sure something is.

## 4. Space and surfaces

| Thing         | Value                                                                   |
| ------------- | ----------------------------------------------------------------------- |
| Page          | `PageShell`: 1304px at most, gutters of 16px on a phone and 32px above  |
| Narrow page   | `<PageShell width="narrow">`: 720px, for Settings                       |
| Card          | `rounded-card` 20px, 32px of padding, 24px on a phone or with `compact` |
| Between cards | 24px                                                                    |
| Buttons       | 44px tall, fully round                                                  |
| Fields        | 48px tall, `rounded-control`, filled. `fieldClass` for a `<select>`     |
| Segments      | 36px                                                                    |

- **A card is a solid sheet on the ground. It has no border and no shadow.** Only
  things that float over other content (`Popover`, `Dialog`, `Toast`) have an
  edge.
- Inside a card, rows may have a hairline between them. Nothing is boxed.
- A border may still show a _state_: a dashed drop zone, the danger zone.
- The only radii are `rounded-card`, `rounded-control`, `rounded-badge` and
  `rounded-full`.
- A `Callout` sits a shade off the ground, so it can also be used inside a card.

### Phones

- The top bar's places move to `MobileNav` below `md`. Both read
  `lib/nav.ts`; never add a route to one of them.
- **The page never scrolls sideways, and `document` cannot tell you.** The
  scroller is the `.h-dvh` element around the page: compare its `scrollWidth`
  with its `clientWidth`.
- Content that is truly wider than a phone scrolls in its own
  `overflow-x-auto`, and the flex or grid child that holds it needs `min-w-0`.
  Better: give the row a second line, as the activity list does.
- Heights near the viewport use `dvh`. Anything fixed to the bottom pads by
  `env(safe-area-inset-bottom)`.
- A control that appears on hover must also show on a touch screen and on
  keyboard focus.

## 5. Charts

- The title says what the chart shows. The axis starts at zero for bars.
- Three or four grid lines, no vertical ones, money on the axis in the user's
  currency.
- Label lines at their ends rather than in a legend when there is room.
- Every chart answers a pointer, the arrow keys and a screen reader. The
  monthly chart is the pattern to copy: a focusable group, a live region, and
  the figures in a visually hidden table.
- Draw what has happened and what is expected differently, and mark today.
- One scale per chart.
- Axis labels come from `axisMoney`, which takes a currency code off the figures
  and writes it once above them. A value axis comes from `valueRange`, so a quiet
  month is not drawn as a storm.
- The readout stands beside what it describes, never on top of it.

## 6. Motion

A page fades up once (`PageShell`). Hover and state changes take 120 to 200ms.
Nothing else moves, figures under a pointer change at once, and all of it is off
when the device asks for reduced motion.

A hover state is a promise. Only something that responds may change under the
pointer.

## 7. Contracts

**Readable rows.** Lists with columns have column headers, at most four columns
of data, and two-line cells. Everything further belongs on the asset page.

```tsx
<RowGrid columns="1.6fr 1fr 1fr 0.8fr">
  <RowHeader cells={["Holding", "Value", "Return", "Weight"]} />
  <DataRow>
    <RowCell variant="text" primary="AAPL" secondary="Apple Inc." />
    <RowCell align="right" primary="$12,480.00" secondary="120 sh" />
    <RowCell align="right" primary={<Delta value={412.5} percent={3.42} />} />
    <RowCell align="right" primary="8.1%" />
  </DataRow>
</RowGrid>
```

**Changes** are signed text through `Delta`: `+$412.50 (+3.42%)`. No triangles.

**Forms** use `Field` and `FieldRow`. A placeholder is never the only name of a
control: it disappears on the first keystroke.

**Nothing to say, nothing to show.** A section without content is not rendered. A
list that is empty inside a section that stays uses `EmptyState`.

**A write is confirmed; a failure is explained where it can be fixed.** Success
raises a `useToast()` that names what changed. Failure stays inline, next to the
field.

## 8. Primitives

| Primitive                                    | Use                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| `PageShell`, `PageHeader`, `SectionHeader`   | Every page's frame                                                        |
| `Card`, `CardTitle`                          | The one card. `CardTitle meta` for a link or a legend, `as` for its level |
| `Stat`, `StatStrip`                          | A named figure, and several in a row                                      |
| `RowGrid`, `RowHeader`, `DataRow`, `RowCell` | Readable rows                                                             |
| `Table*`                                     | A plain HTML table for short, simple data                                 |
| `Delta`, `Chip`                              | Changes; status and type                                                  |
| `Button`, `SegmentedControl`, `Switch`       | Actions, choices, settings                                                |
| `Field`, `FieldRow`, `Input`, `fieldClass`   | Forms                                                                     |
| `Popover`, `Dialog`, `InfoTooltip`           | Overlays. `InfoTooltip` explains a figure in one or two sentences         |
| `Callout`, `ErrorState`, `EmptyState`        | Status in the page, a failed load, nothing yet                            |
| `ToastProvider`, `useToast`                  | A change was saved                                                        |
| `Skeleton`, `ChartSkeleton`                  | Placeholders in the shape of what is coming                               |
| `AllocationBars`, `RelativeScale`            | Shares of a whole; a ratio against a benchmark                            |
| `ThemeProvider`, `ThemeToggle`, `SageMark`   | Theme and brand                                                           |

## 9. Enforcement

`sage-design/no-off-token-classes` (in `tooling/eslint-config`) refuses arbitrary
font sizes, radii outside the tokens, raw Tailwind palette classes and hex
colours in class strings.
