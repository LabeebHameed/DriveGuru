# DriveGuru design language

DriveGuru uses **Scout's** design language. Every value below was taken from Scout's
web app (`Scout/apps/web/src`): `globals.css`, `components/ui/*`, and the Run,
Sources and Postings screens. When this doc and Scout disagree, Scout wins: copy
the Scout code and update this doc.

**Where DriveGuru is today:** the tokens (`src/app/globals.css`), fonts (Geist), `Button`
and the Tailwind v4 + tw-animate-css + Base UI stack already match Scout. The shell,
lists, filters, detail views, spacing and motion do not. This doc fixes all of them.

Contents: 1 Color · 2 Type · 3 Spacing · 4 Sizes · 5 Radius & depth · 6 Layout ·
7 Components · 8 Motion · 9 Timing · 10 States · 11 Voice · 12 Migration

---

## 1. Color

Use tokens only. Never use raw hex, and never use Tailwind palette colors for meaning (the exceptions are listed below).

| Role | Class | Light | Dark |
|---|---|---|---|
| Page ground | `bg-background` | `#f4f4f1` | `#121211` |
| Surfaces (cards, rows, panels) | `bg-surface` / `bg-card` | `#ffffff` | `#1b1b1a` |
| Floating (menus, dialogs, toasts) | `bg-popover` | `#ffffff` | `#1b1b1a` |
| Hairline | `border-line` (= `border`) | `#e3e2dc` | `#2a2a28` |
| Inside-panel divider | `border-muted` | `#efeee9` | `#242422` |
| Input border | `border-input` | `#d3d2ca` | `#3a3a37` |
| Text | `text-foreground` | `#151515` | `#f1f1ec` |
| Secondary text | `text-ink-2` | `#4a4a46` | `#c4c4bd` |
| Tertiary text | `text-muted-foreground` | `#6b6b66` | `#9a9a93` |
| Hover fill | `bg-muted/50` | | |
| Selected fill | `bg-muted` | `#efeee9` | `#242422` |
| Menu item focus | `bg-accent` | `#f2f1ec` | `#242422` |
| Brand / good / primary action | `text-primary`, `bg-primary`, `bg-accent-tint` | `#17603f` / `#e3f0e8` | `#3fa574` / `#173326` |
| Warning | `text-warn`, `bg-warn-tint` | `#7a4f00` / `#fbf0d9` | `#e0b04f` / `#33280f` |
| Bad | `text-bad`, `bg-bad-tint`, `destructive` | `#9a2f27` / `#fbe6e3` | `#ef8a80` / `#3a1c19` |
| Focus ring | `ring-ring/50` | primary at 50% | |
| Dialog backdrop | `bg-black/80` + `backdrop-blur-xs` | | |

Rules
- **Green only means good or the primary action.**
- Status = **tint fill + same-hue ink** (`bg-warn-tint text-warn`). Solid fills only for the single primary action and the `strong` pill.
- Inverted UI (active filter tab, tooltip, done step) is `bg-foreground text-background`.
- Allowed palette exceptions, all from Scout: `sky` for info (`bg-sky-100 text-sky-800`, dark `bg-sky-950 text-sky-300`), `amber-600` for the 7px "needs you" dot, and the `emerald` tones in `StatusPill`.
- Links in green text: `text-primary dark:text-emerald-400 underline-offset-4 hover:underline`.

---

## 2. Type

Geist Sans for everything, and Geist Mono only for IDs, logs and code. `antialiased` on `<html>`.

| Use | Classes |
|---|---|
| Hero title (start screens) | `text-[34px] leading-[1.15] font-semibold tracking-tight` |
| Page title | `text-2xl font-medium tracking-tight` |
| Big number (score, stat) | `text-[40px] leading-none font-semibold tracking-tight tabular-nums` (smaller stats `text-[28px]`/`text-[22px]`) |
| Panel / dialog title | `text-lg leading-[1.3] font-semibold` (dialog: `text-base leading-none font-medium`) |
| Card / section title | `text-base font-medium` |
| Lead paragraph | `text-base text-ink-2 max-w-[600px]` |
| Body, row title, button, input | `text-sm` (row title `font-medium truncate`) |
| Row meta, hints, pager | `text-[13px] text-ink-2` (or `text-muted-foreground`), parts joined with ` · ` |
| Pills, counts, captions | `text-xs` (pill `font-medium`) |
| Micro labels (step names, tiny tags) | `text-[11px]` |

Frequency in Scout: `text-xs` ≈ `text-[13px]` ≈ `text-sm`, then a long way after them `text-base`. The UI is **small**. Default to `text-sm` and step down.

Rules
- Weights: `font-normal`, `font-medium` (the most common), `font-semibold`. Never bold.
- `tabular-nums` on every number that can change.
- Body line-height default; `leading-relaxed` only for long help text; `text-balance` on centered empty states.
- No uppercase eyebrows. Sentence case everywhere.

---

## 3. Spacing

Tailwind 4px scale. Scout uses a small set of values. Use only these:

**Gaps (by frequency):** `gap-2` (8) › `gap-1.5` (6) › `gap-2.5` (10) › `gap-3` (12) › `gap-4` (16) › `gap-1` (4) › `gap-6` (24) › `gap-5` (20) › `gap-3.5` (14) › `gap-8` (32).

| Relationship | Gap |
|---|---|
| Icon ↔ label in a control | `gap-1.5` (button) / `gap-2` (tab, pill) / `gap-2.5` (menu item) |
| Title ↔ meta line, label ↔ input | `gap-1.5`–`gap-2` (Field: `gap-2`) |
| Items inside a row | `gap-x-3.5 gap-y-2` |
| Controls in a toolbar / chips in a row | `gap-1.5` (tabs) · `gap-2` (buttons) · `gap-2.5` (toolbar groups) |
| Fields in a form | `gap-5` (FieldGroup) |
| Cards / blocks in a section | `gap-3`–`gap-4` |
| List ↔ side panel | `gap-4` |
| Sections on a page | `gap-4 md:gap-6` (work pages) · `gap-8` (start/run screens) · `gap-[22px]` (Sources) |
| Dialog content | `gap-6`; footer buttons `gap-2` |
| Top bar groups | `gap-x-4 sm:gap-x-7` |

**Padding**

| Element | Padding |
|---|---|
| Work page (`PageShell`) | `p-4 md:p-6` |
| Start / reading page | `px-5 pt-10 sm:pt-14 pb-16` (loading: `pt-16 pb-16`) |
| Top bar | `px-5 py-1.5` |
| Card | `--card-spacing` 24px (`size="sm"` → 16px), applied as `py-` on card and `px-` on its parts |
| Inline block card (start screen) | `px-5 py-[18px]` |
| List row | `px-4 py-3 sm:px-[18px]` |
| Panel section | `p-[18px]`; key-number strip `px-[18px] py-4` |
| Pager | `px-4 py-2.5 sm:px-[18px]` |
| In-list empty message | `px-[18px] py-10` |
| Empty state (page) | `p-12` |
| Dialog | `p-6` |
| Menu / select popup | `p-1`; item `px-3 py-2` (with check `pr-8`); group label `px-3 py-2.5`; inset `pl-9.5` |
| Toast | `p-4` |
| Tooltip | `px-3 py-1.5` |
| Button | `px-3` (sm `px-3`, lg `px-4`, xs `px-2.5`); with icon the icon side drops by 2px |
| Input | `px-3 py-1` · Textarea `px-3 py-3` |
| Filter tab | `px-3` · Nav item `px-2.5 py-2 sm:px-3` · Step chip `px-3` |
| Pill | `px-2 py-0.5` (outlined row pill `px-[9px] py-[3px]`) |
| Table cell | `p-3`; header `h-12 px-3` |

**The 18px rule:** anything that lives inside a list or panel insets by `18px` (`sm:px-[18px]`, `p-[18px]`, `py-[18px]`). That shared inset is why Scout's lists and panels line up.

**Margins:** avoid them. Use `gap` on the parent. The only margins Scout uses are `mt-0.5`/`mt-1` (nudging a meta line), `mb-2` (an icon above a title) and `m-0` (resetting `ol`/`ul`/`p`).

---

## 4. Sizes

| Element | Size |
|---|---|
| Top bar | `min-h-14` (56) |
| Control height: button, input, select, filter tab | `h-9` (36). sm `h-8`, lg `h-10`, xs `h-6` |
| Step chip | `h-8` |
| Badge | `h-5` |
| List row | `py-3` + 44px leading visual ≈ **68px** |
| Leading visual (ring, avatar) | `size-11` (44) with a `size-9` (36) core |
| Step number circle | `size-7` |
| Pager arrow | `size-[34px]` |
| Empty-state icon tile | `size-10 rounded-lg bg-muted`, icon `size-6` |
| Alert-dialog media | `size-16 rounded-full bg-muted`, icon `size-8` |
| Small icon buttons | `size-8` / `size-9` |
| Status dot | `size-[7px]` · tiny dots `size-2` |
| Icons | `size-4` default · `size-3.5` in dense meta · `size-3` in xs / badge |
| Textarea min | `min-h-16`, `field-sizing-content` (grows) |
| Menu min width | `min-w-48` (dropdown) · `min-w-36` (select, sub-menu) |
| Toast width | `max-w-sm` |
| Tooltip width | `max-w-xs` |
| Dialog width | `sm:max-w-md` (alert sm: `max-w-xs`) |
| Empty state min height | `min-h-64` (lists) / `min-h-80` |

**Page widths**

| Screen type | Width |
|---|---|
| App frame (top bar + main) | `max-w-[1200px]` centered |
| List + panel work screens (Students, Instructors, Vehicles, Schedule) | `max-w-[1280px]` |
| Start / home / single flow | `max-w-[720px]` |
| Wide step content | `max-w-[860px]`–`max-w-[960px]` |
| Lead paragraph | `max-w-[600px]` |
| Side panel | `max-w-[440px] flex-[1_1_360px]` (narrow variant `max-w-[420px] flex-[1_1_340px]`) |
| Inline form beside a list | `max-w-[520px] flex-[1_1_420px]` |
| Side column (inbox) | `max-w-[360px] flex-[1_1_300px]` |
| List column | `min-w-0 flex-[999_1_540px]` |

Use `min-w-0` on every flex child that holds text (Scout has 63 of them), or `truncate` will fail.

---

## 5. Radius & depth

`--radius: 0.625rem` (10px). Scale: `sm` 6 · `md` 8 · `lg` 10 · `xl` 14 · `2xl` 18 · `3xl` 22 · `4xl` 26.

| Thing | Radius |
|---|---|
| Buttons, inputs, selects, badges, dialogs | `rounded-4xl` (pill / very round) |
| Pills, filter tabs, chips, dots, avatars | `rounded-full` |
| Cards, list containers, panels, menus, toasts, tooltips | `rounded-2xl` |
| Menu items, skeleton, textarea | `rounded-xl` |
| Nav items, pager arrows, empty icon tile | `rounded-lg` |

Depth
- **Resting surfaces are flat:** `border border-line bg-surface` (Card uses `ring-1 ring-foreground/10`). No shadow.
- **Floating layers only:** menus and selects `shadow-2xl ring-1 ring-foreground/5` (`dark:ring-foreground/10`), toasts `shadow-lg border`, dialogs `ring-1 ring-foreground/5` over an 80% black, blurred backdrop.
- Never lift on hover.

---

## 6. Layout

### App shell: top bar, not sidebar
```
┌───────────────────────────────────────────────────────────────┐
│ ◆ DriveGuru   Dashboard  Students  Instructors  Vehicles …  ⚙ │  min-h-14 · border-b border-line · bg-background
└───────────────────────────────────────────────────────────────┘
        main: mx-auto w-full max-w-[1200px] min-w-0 flex-1, on bg-background
```
- Root: `flex min-h-svh flex-col bg-background`.
- Logo link: `flex items-center gap-2`, wordmark `text-base font-semibold tracking-tight`.
- Nav: `flex gap-1`. Item `rounded-lg border px-2.5 py-2 text-sm sm:px-3`. Active: `border-line bg-surface font-medium text-foreground`. Idle: `border-transparent text-ink-2 hover:text-foreground`.
- Gear menu (dropdown) holds sign-out, theme, and "Courses & settings".
- The page title is rendered by the page (`PageHeader`). There is no second header bar.
- Mobile `/student` and `/instructor` keep bottom tabs but follow every rule here.

### Page anatomy (work screen)
```
PageShell (p-4 md:p-6, gap-4 md:gap-6, mx-auto max-w-[1280px])
├─ PageHeader         title + description (gap-2) · action on the right, flex-wrap justify-between gap-4
├─ Toolbar            filter tabs (gap-1.5) ··· search + add (gap-2), flex-wrap justify-between gap-2.5
└─ Split              flex flex-wrap items-start gap-4
   ├─ List            rounded-2xl border border-line bg-surface overflow-hidden, flex-[999_1_540px]
   └─ Panel           max-w-[440px] flex-[1_1_360px]
```
The flex-basis trick (`999_1_540px` vs `1_1_360px`) puts the panel under the list on narrow screens without breakpoints. Use it rather than `grid-cols`.

### Page anatomy (start / single-flow screen)
`mx-auto flex w-full max-w-[720px] flex-col gap-8 px-5 pt-10 pb-16 sm:pt-14`. Hero title, lead paragraph, then `rounded-2xl` blocks with `px-5 py-[18px] gap-3.5`.

### Selection lives in the URL
Opening an item sets `?student=<id>` with `scroll={false}`, and filters, search and page are also query params. Back and forward work and links can be shared. Full detail routes stay for editing and deep history.

---

## 7. Components

Copy these from Scout `components/ui` unchanged: `alert-dialog`, `dialog`, `dropdown-menu`, `select`, `tooltip`, `toast`, `skeleton`, `empty`, `textarea`, `table`. Also copy `confirm-dialog.tsx`, `toast-provider.tsx`, `theme-provider.tsx`, `page-shell.tsx`, `run/pill.tsx` and `status-pill.tsx`. DriveGuru already has `button`, `input`, `field`, `label`, `card`, `badge` and `spinner`.

### List row
```tsx
<ul>
  <li className="border-b border-line">
    <Link href={…} scroll={false} aria-current={selected ? "true" : undefined}
      className={cn(
        "flex flex-wrap items-center gap-x-3.5 gap-y-2 px-4 py-3 sm:px-[18px]",
        "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset",
        selected ? "bg-muted" : "bg-surface hover:bg-muted/50",
      )}>
      <Leading />  {/* size-11 */}
      <span className="min-w-0 flex-[1_1_220px]">
        <span className="block truncate font-medium">{title}</span>
        <span className="block truncate text-[13px] text-ink-2">{a} · {b} · {c}</span>
      </span>
      <span className="rounded-full border border-line px-[9px] py-[3px] text-xs whitespace-nowrap">{outcome}</span>
    </Link>
  </li>
</ul>
```
- Leading visual: a `size-11 rounded-full` ring drawn with `conic-gradient` (progress in the tone colour, rest in `--muted`) around a `size-9` core. The core is `bg-surface`, or `bg-muted` when the row is selected, and holds `text-[13px] font-semibold tabular-nums`.
  - Student → lessons done / total. Instructor → initials on `bg-muted`. Vehicle → type icon on `bg-muted`.
- Meta line order: most important → least. Dates: "today" within 24h, otherwise "Oct 18".
- **One** pill per row, on the right. Its text colour is the tone (`text-primary` / `text-warn` / `text-ink-2`).
- Use tables (Scout `table.tsx`: `h-12` header, `p-3` cells, `hover:bg-muted/50`) only for dense numbers such as invoices, payroll and reports.

### Pager
`flex items-center justify-between gap-2.5 px-4 py-2.5 sm:px-[18px]`. Left: `1–50 of 312` in `text-[13px] tabular-nums text-muted-foreground`, `aria-live="polite"`. Right: `flex gap-1.5` with two `size-[34px] rounded-lg border border-input bg-surface` arrows (chevron `size-4`). A disabled arrow is a `span` with `opacity-40 aria-disabled`.

### Side panel
`rounded-2xl border border-line bg-surface overflow-hidden`, divided into sections with `border-b border-muted`:
1. **Header** `p-[18px] flex flex-col gap-2`: a pill and `text-[13px] text-muted-foreground` meta (`gap-2`), then the title `text-lg leading-[1.3] font-semibold break-words`, the subtitle `text-foreground/80`, and a link `text-[13px] text-primary`.
2. **Key number** `px-[18px] py-4 flex items-center gap-4`: the number in `text-[40px]`, its explanation in `text-[13px] text-ink-2`.
3. **Body sections** `p-[18px]`, then actions.

When nothing is selected, show `rounded-2xl border border-line bg-surface p-[18px] text-sm text-ink-2` with one sentence.

### Filter tabs
```
nav: flex flex-wrap gap-1.5
tab: flex h-9 items-center gap-2 rounded-full border px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50
  on:  border-foreground bg-foreground text-background
  off: border-line bg-surface text-ink-2 hover:text-foreground
count: text-xs tabular-nums opacity-80
needs-you dot: size-[7px] rounded-full bg-amber-600 (aria-label="needs you")
```
Tabs are `<Link>`s with `aria-current="page"`.

### Search
Debounced input that writes to `?q=` with `router.replace(…, { scroll: false })` inside `startTransition` (see §9). Container `relative w-full sm:min-w-56 sm:flex-1`, search icon absolutely placed on the left.

### Pills (status)
`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap`

| Tone | Classes | DriveGuru use |
|---|---|---|
| good | `bg-accent-tint text-primary` | Active, Paid, Passed, Licence valid |
| warn | `bg-warn-tint text-warn` | Follow-up today, Dues, Test this week, Expiring |
| bad | `bg-bad-tint text-bad` | Overdue, Failed, Expired, Lost |
| neutral | `bg-muted text-ink-2` | Completed, Not started, Draft |
| info | `bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300` | Booked, Scheduled |
| outline | `border border-line text-ink-2` | Source, vehicle type, category |

Use `StatusPill` (tones `ok / error / muted / pending / checking / info / strong`, on Badge `h-5 rounded-4xl`) for live or system state. `checking` pulses.

### Stepper (multi-step flows: enquiry → convert → enrol)
- Row `flex items-center`, connectors flex between steps.
- Current step: chip `h-8 gap-2 rounded-full border border-foreground bg-surface px-3 font-medium`, with a `size-[7px]` dot (`animate-pulse bg-primary` while running, otherwise `bg-foreground`).
- Done: `size-7 rounded-full bg-foreground text-background text-xs font-semibold`.
- Next / upcoming: `size-7 rounded-full border-2 border-primary bg-surface text-primary text-xs font-semibold`.

### Stat card
Card `size="sm"`: label `text-[13px] text-ink-2`, value in the big-number style, hint `text-xs text-muted-foreground`, inner `gap-1.5`. A clickable stat is a whole-card link with `hover:bg-muted/50` and a focus ring.

### Callout
`rounded-2xl bg-warn-tint text-warn p-[18px] flex flex-col gap-2` (bad → `bg-bad-tint text-bad`, good → `bg-accent-tint text-primary`). Title `text-sm font-medium`, rows `text-sm` with `gap-3`.

### Buttons
`rounded-4xl text-sm font-medium`. Variants: `default` (green, `hover:bg-primary/80`), `outline` (`border-border bg-input/30`), `secondary`, `ghost` (`hover:bg-muted`), `destructive` (`bg-destructive/10 text-destructive`, a tint and not solid red), `link`. **One `default` button per view.** Everything else is outline, ghost or secondary. Order: primary last on the right; in dialog footers `flex-col-reverse sm:flex-row sm:justify-end gap-2`.

### Inputs
Input `h-9 rounded-4xl border-input bg-input/30 px-3 text-base md:text-sm`. Textarea `rounded-xl px-3 py-3 min-h-16 field-sizing-content resize-none`. Select trigger matches Input (`h-9`, `rounded-4xl`). Invalid: `aria-invalid` gives `border-destructive ring-[3px] ring-destructive/20`. Forms use `FieldGroup gap-5` › `Field gap-2` › `Label text-sm font-medium leading-none` + control + `FieldDescription text-sm text-muted-foreground` / `FieldError text-sm text-destructive`.

### Menus & select popups
`rounded-2xl bg-popover p-1 shadow-2xl ring-1 ring-foreground/5 min-w-48`. Items `rounded-xl px-3 py-2 text-sm gap-2.5 focus:bg-accent`. Destructive item `text-destructive focus:bg-destructive/10`. Separator `-mx-1 my-1 h-px bg-border/50`. Group label `px-3 py-2.5 text-xs text-muted-foreground`.

### Dialogs
Backdrop `bg-black/80 backdrop-blur-xs`. Content centered, `rounded-4xl bg-popover p-6 gap-6 ring-1 ring-foreground/5 sm:max-w-md`. Title `text-base font-medium` (alert: `text-lg`). Description `text-sm text-muted-foreground`. Confirm destructive actions through `useConfirm()` (Scout `confirm-dialog.tsx`), never `window.confirm`.

### Toasts
Bottom-right (`bottom-4 right-4`, full width with `inset-x-4` on mobile), `max-w-sm`, `rounded-2xl border bg-popover shadow-lg p-4 gap-3`. They stack with 0.75rem gap and peek, and each card behind scales down by 0.1. Swipe in any direction to dismiss. Use them for "Saved", "Sent" and errors after server actions.

### Tooltip
`rounded-2xl bg-foreground text-background px-3 py-1.5 text-xs max-w-xs` with a `size-2.5` rotated arrow. Use it for icon-only buttons and truncated text only.

### Empty states
- Whole page / no data yet: Scout `Empty` with `min-h-64 border`: a `size-10` icon tile, a `text-lg font-medium tracking-tight` title, one `text-sm/relaxed text-muted-foreground` line, and one primary button.
- Inside a list (filters matched nothing): `px-[18px] py-10 text-center text-ink-2` with one sentence saying how to fix it.

### Loading
Every section gets a `loading.tsx` drawing **the final layout** with `Skeleton` (`animate-pulse rounded-xl bg-muted`): title `h-9 w-72`, lead `h-4 max-w-xl`, cards `rounded-2xl h-44`/`h-32`, rows `h-[68px]`. `Spinner` goes only inside a pending button.

---

## 8. Motion

Scout's motion is **fast, small and directional**. Things appear from where they were triggered, and nothing bounces. Two speeds and one curve.

### Tokens
| Name | Value | Used for |
|---|---|---|
| fast | **100ms** (`duration-100`) | every popup, menu, select, tooltip, dialog and backdrop, in and out |
| toast | **250ms** opacity, **500ms** transform, **150ms** height | toasts |
| ease-out | **`cubic-bezier(0.22, 1, 0.36, 1)`** (ease-out-quint) | toasts and any custom transform |
| colour transitions | Tailwind default `transition-colors` (150ms) | inputs, rows, tabs, nav, table rows |

Add the curve to `globals.css` `@theme` so it can be reused:
```css
--ease-out-quint: cubic-bezier(0.22, 1, 0.36, 1);
```
and use them as `ease-(--ease-out-quint)`.

### Recipes
| Element | Enter | Exit |
|---|---|---|
| Dropdown, select, sub-menu | `data-open:animate-in fade-in-0 zoom-in-95` + slide 2 (0.5rem) **from the trigger side**: `data-[side=bottom]:slide-in-from-top-2`, `top→from-bottom-2`, `left→from-right-2`, `right→from-left-2`; `origin-(--transform-origin)`; `duration-100` | `data-closed:animate-out fade-out-0 zoom-out-95` |
| Select aligned over trigger | `data-[align-trigger=true]:animate-none` (no motion when the list opens over the field) | n/a |
| Tooltip | same as menu, also on `data-[state=delayed-open]` | same |
| Dialog / alert dialog | content `fade-in-0 zoom-in-95 duration-100`, centered; backdrop `fade-in-0 duration-100` | `fade-out-0 zoom-out-95` |
| Toast | from `translateY(150%)` (bottom); stack transform `500ms ease-out-quint`, opacity `500ms`, height `150ms`; content opacity `250ms ease-out-quint` (hidden when behind, shown when expanded) | back to `translateY(150%)`, or ±150% in the swipe direction |
| Button press | `active:translate-y-px` (not on menu triggers: `not-aria-[haspopup]`) | |
| Row / tab / nav hover | colour only: `hover:bg-muted/50`, `hover:text-foreground` | |
| Selected row | instant `bg-muted`, no transition | |
| Focus | `focus-visible:ring-[3px] ring-ring/50` (+ `border-ring` on inputs, `ring-inset` in lists) | |
| Live state | `animate-pulse` on a 7px dot or a `checking` pill | |
| Loading | `animate-pulse` skeletons; `animate-spin` spinner in buttons | |

### Rules
- Nothing longer than **250ms** for UI chrome (toast stacking at 500ms is the one exception).
- Only animate `opacity` and `transform` (and toast `height`). Never animate width, top or margins.
- No spring or bounce, no hover lift or scale, no page-transition or route animations, no staggered list entrances.
- Lists update in place: filtering and paging swap rows instantly while `startTransition` keeps the old rows visible.
- `prefers-reduced-motion`: tw-animate-css respects it. Any custom keyframe must add `motion-reduce:animate-none`.

---

## 9. Timing (behaviour)

| What | Value |
|---|---|
| Search debounce before updating the URL | **300ms** |
| Toast auto-dismiss | **4000ms** (success / info) · **8000ms** (error / warning) |
| Transient inline hint (e.g. "already added") | **600ms** |
| Live polling (status, logs) | **2000ms** |
| Auto-follow dwell (keep showing a finished step before moving on) | **3000ms** |
| Long-running lookup timeout | 3 min |

---

## 10. States

| State | Treatment |
|---|---|
| Hover | `bg-muted/50` (rows) · `text-foreground` (tabs, nav) · `bg-primary/80` (primary button) |
| Selected / current | `bg-muted` + `aria-current` |
| Active filter | inverted `bg-foreground text-background` |
| Focus | 3px ring at 50% of `--ring` |
| Disabled | `opacity-50 pointer-events-none` (pager arrows: `opacity-40`) |
| Invalid | `border-destructive ring-[3px] ring-destructive/20` + `FieldError` |
| Pending | spinner in the button + button disabled; list keeps old data under `startTransition` |
| Needs attention | 7px `bg-amber-600` dot |
| Empty | see Empty states (§7) |

---

## 11. Voice

Short and plain, in sentence case, and always says what to do next ("Nothing matches. Clear the search or pick another filter."). Counts sit beside labels, not inside sentences. `–` means an unknown number, `—` an empty cell. Use "today" for the last 24h, otherwise "Oct 18". Use ₹ via `formatInr`.

---

## 12. Migration checklist

1. Copy the Scout primitives and providers listed in §7; wire `ToastProvider`, `ConfirmDialogProvider`, `TooltipProvider` and `ThemeProvider` in `layout.tsx`. Add `--ease-out-quint` to `@theme`.
2. Replace `AdminShell` (sidebar + header bar) with `TopBar` + gear menu + `max-w-[1200px]` main.
3. Wrap pages in `PageShell` + `PageHeader`, with the widths from §4.
4. Replace `FilterChips` with filter tabs (counts and the needs-you dot).
5. Convert the Students, Enquiries, Instructors and Vehicles tables to list rows + side panel + pager, with selection in the URL.
6. Replace `Badge` status usage with `Pill` tones (§7).
7. Swap the amber callouts and stat cards to the token versions.
8. Add `loading.tsx` skeletons per admin section.
9. Debounce search at 300ms; show a toast after every server action.
10. Apply the same tokens, rows, pills and motion to the mobile `/student` and `/instructor` screens.
