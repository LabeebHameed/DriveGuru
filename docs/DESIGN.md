# DriveGuru design language

DriveGuru uses **Scout's** design language: the vhadheeb Scout
(`Projects/Archive/Scout`, remote `github.com/vhadheeb/scout`), **not** the older
`Projects/Scout` (labeeb-hameed-v). Every value here was read from
`Archive/Scout/apps/web/src`: `app/globals.css`, `lib/table-ui.ts`,
`components/app-sidebar.tsx`, `components/page-shell.tsx`, `components/table/*`,
`components/ui/*`, `components/dashboard/cards.tsx`. When this doc and that Scout
disagree, Scout wins: copy the Scout code and update this doc.

The feel in one line: **quiet and dense, in DriveGuru's own warm light palette.** Flat surfaces joined by
hairlines, small light type, one bright action per area, depth only on controls, and
slow, soft motion.

Contents: 1 Color · 2 Type · 3 Spacing & sizes · 4 Radius & depth · 5 Layout ·
6 Lists & tables · 7 Chips · 8 Components · 9 Motion · 10 States · 11 Voice ·
12 DriveGuru mapping · 13 Migration

---

## 1. Color

**DriveGuru keeps its own palette.** Do not copy Scout's colours. The tokens in
`src/app/globals.css` (as committed) are final: warm off-white ground, white surfaces,
warm greys, green primary. Light is the home theme. Take only Scout's *structure*
(layout, sizes, type, lists, motion); wherever Scout uses a colour, use the DriveGuru
token in the same role.

| Role | Class | Light | Dark |
|---|---|---|---|
| Page ground | `bg-background` | `#f4f4f1` | `#121211` |
| Sidebar rail (Scout's `bg-rail`) | `bg-secondary` | `#efeee9` | `#242422` |
| Surfaces (cards, panels, tool buttons) | `bg-surface` / `bg-card` / `bg-popover` | `#ffffff` | `#1b1b1a` |
| Controls, hover, selected | `bg-secondary` / `bg-muted` | `#efeee9` | `#242422` |
| Menu item focus | `bg-accent` | `#f2f1ec` | `#242422` |
| Hairline | `border-line` (= `border`) | `#e3e2dc` | `#2a2a28` |
| Input border | `border-input` | `#d3d2ca` | `#3a3a37` |
| Text | `text-foreground` | `#151515` | `#f1f1ec` |
| Secondary text | `text-ink-2` | `#4a4a46` | `#c4c4bd` |
| Tertiary text, headers, counts | `text-muted-foreground` | `#6b6b66` | `#9a9a93` |
| Primary action, good, "new" dot | `bg-primary`, `text-primary`, `bg-accent-tint` | `#17603f` / `#e3f0e8` | `#3fa574` / `#173326` |
| Warning | `text-warn`, `bg-warn-tint` | `#7a4f00` / `#fbf0d9` | `#e0b04f` / `#33280f` |
| Bad / destructive | `text-bad`, `bg-bad-tint` | `#9a2f27` / `#fbe6e3` | `#ef8a80` / `#3a1c19` |
| Focus ring | `ring-ring` | `#17603f` | `#3fa574` |
| Overlay backdrop | `bg-black/25` + `backdrop-blur-[3px]` | | |

Where Scout uses foreground opacities in the shell, keep them (they follow our
foreground): `/45` group labels and counts, `/55` idle icons, `/85` idle nav text;
fills `foreground/[0.05]` hover, `/[0.09]` active nav item.

Scout's raised-control shadow is structure, not colour, so keep it in light form:
`shadow-raised` = `inset 0 1px 0 rgb(255 255 255 / 0.6), 0 1px 3px rgb(0 0 0 / 0.08)`.
Nothing else is added to the palette.

Form controls: Scout's custom checkbox (14px, 4px radius, `border-line`, foreground
tick) and grey radios; copy the base styles, they use our tokens.

## 2. Type

- **Font:** Inter (`next/font/google`, `--font-inter`) for everything, headings
  included; Geist Mono for code. Replace DriveGuru's Geist Sans with Inter.
- **Body is 13px** (`body { @apply text-[13px] }`).

| Use | Size / weight |
|---|---|
| Logo wordmark | 16px semibold, `tracking-[-0.03em]` |
| Page bar title | 15px medium, `tracking-tight` |
| Page header title (settings-style pages) | 20px medium, `tracking-tight` |
| Dialog / sheet title | 14px medium |
| Nav item, body, buttons, card titles | 13px (medium for buttons/titles) |
| Tool buttons, menu items, toasts, filter labels | 12px |
| **Tables**: header and cells | **11px light**; headers `font-normal text-muted-foreground` |
| Field labels, pager, table foot, secondary lines | 11px `text-muted-foreground` |
| Chips | 10px medium |

Numbers: `tabular-nums` always; counts beside titles also `tracking-tighter`.
Sentence case everywhere, including group labels and table headers (not uppercase).

## 3. Spacing & sizes

The vertical rhythm is the **36px row** (`h-9`). The page bar and the sidebar logo
block are both **56px** (`h-14`) so their hairlines meet.

| Element | Size |
|---|---|
| Sidebar expanded / collapsed | `232px` / `50px` |
| Nav item | `h-[30px]`, `px-2`, `gap-2.5`, 1px between items, icon `size-3.5` |
| Page bar | `h-14`, `px-5` |
| Toolbar under the bar | `px-5 py-2.5` (`px-3.5` inside lists), `gap-2` |
| Table header and row | `h-9`, cells `px-3`; checkbox column `w-9 pl-3.5` |
| Table foot / pager | `h-9` / `px-3.5 py-2` |
| Buttons | `h-8` default, `h-7` sm, `h-6` xs, `h-10` lg; icon `size-8` |
| Tool button | `h-8 px-2.5 text-[12px]`, icon `size-3.5` |
| Input | `h-8 px-2.5` |
| Chip / badge | `h-5 px-1.5` |
| Avatar | `30px`, `rounded-lg`; status dot 10px |
| Dashboard card header | `h-14`; icon tile `size-8` |
| Sheet width | `sm:w-[420px]` |
| Padded pages (`PageShell`) | `p-4 gap-4`, `md:p-6 md:gap-6` |

## 4. Radius & depth

`--radius: 0.5rem`. `rounded-md` nav items, buttons, chips; `rounded-lg` inputs, tool
buttons, avatar, icon tiles; `rounded-xl` skeletons, filter menus; `rounded-2xl`
dashboard cards, dropdown menus, tooltips.

Depth rules: the page is flat; content sits in `rounded-2xl border-line bg-surface` cards. Only
controls get `shadow-raised`. Floating things (menus, sheets) get a big soft shadow
(`shadow-2xl ring-1 ring-foreground/10`; sheet `shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]`).
The main column casts a faint shadow onto the rail (light: lower to `/0.12`):
`md:shadow-[-8px_0_20px_-16px_rgb(0_0_0/0.45)]`.

## 5. Layout

```
┌─rail 232px──────┬─PageBar h-14 ─ title · count ────── search · actions ─┐
│ Logo•      [▣] │─Toolbar ─ filters/tabs ───────────────── tool buttons ─│
├─────────────────┤ ☐ Header   Header      Header           (11px, h-9)  │
│ Nav (no label)  │ ☐ row …                                    ⋯         │
├─────────────────┤ ☐ row …                                    ⋯         │
│ Group label     │                                                       │
│  item      12   │─TableFoot: cell │ cell │ cell ─────────────────────────│
├─────────────────┤─Pager: "1–50 of 230" ───────────────────── ‹ › ─────│
│      (flex)     │                                                       │
├─────────────────┤                                                       │
│ Settings        │                                                       │
├─────────────────┤                                                       │
│ (AV) Name    ⇥ │                                                       │
└─────────────────┴───────────────────────────────────────────────────────┘
```

**Shell** (`(app)/layout.tsx`): `flex min-h-svh flex-col bg-background md:flex-row`;
sidebar then `<main className="w-full min-w-0 flex-1 md:relative md:z-30 …shadow">`.
Pages take full width: no centred reading column.

**Sidebar** (`app-sidebar.tsx`), a flat bordered column on `bg-secondary` with `border-r`:
- Logo block `h-14 border-b pl-[18px]`: wordmark + a 5px `bg-primary` dot. The
  collapse button (`size-7`, panel icon) sits at its right.
- Nav groups split by full-width hairlines, `px-2.5`; padding tuned so each group's
  bottom hairline lands on the table's 36px row lines. Group label: 12px
  `text-foreground/45`, sentence case.
- Nav item: idle `text-foreground/85`, icon `/55`; hover `bg-foreground/[0.05]`;
  active `bg-foreground/[0.09] text-foreground`, icon `/85`. A count sits at the right,
  12px `/45` tabular. A live dot replaces the count while something is running.
- Foot: Settings links, then the account card (avatar with initials on
  `bg-foreground`, name 13px medium, a 11px status line, sign-out icon button).
- Collapse: width animates `duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]`; labels
  fade (`opacity`, 200ms), icons stay put. Choice kept in a cookie and read on the
  server so the first paint is right.
- Below `md`: a sticky horizontal scrolling strip with `border-b`.

**PageBar** (`page-shell.tsx`): sticky `top-0 z-20 h-14 border-b bg-background px-5`;
title 15px medium, then a grey count (`"10"`, `"3 of 10"`); right side: global search,
then the page's one main button. Pages with a toolbar pass `search={false}` and put
search in the toolbar.

**Toolbar**: full-width row under the bar, `border-b px-5 py-2.5`, tabs/filters left,
tool buttons right.

**TableFoot**: a spreadsheet-style summary strip, `h-9`, cells split by `border-r`,
11px muted.

**PageShell / PageHeader** are only for padded pages (settings, forms, dashboards).

## 6. Pages are workspaces, not lists

**A DriveGuru page is never just a list.** Each section (Students, Instructors,
Vehicles, Schedule) is its own dashboard and the place to enter things for it:

- **Top:** the section's key numbers as stat cards (`DashCard` / stat tiles), and what
  needs attention now (due follow-ups, expiring licences, vehicles due service).
- **Middle:** the section's working areas as cards side by side — e.g. Students:
  enquiries to follow up, tests coming up, dues; Vehicles: fleet status, due soon, fines.
- **Entry:** adding and editing happen right on the page (an Add menu in the page bar,
  inline forms or a sheet), not on a separate bare form screen.
- **The list** is one card among others on the page (a Scout table inside a
  `rounded-2xl` card with a "View all" link), not the whole page.

Keep the layout the earlier DriveGuru pages already have; apply Scout's type, sizes,
chips and motion to it.

### Tables (inside cards)

Every table in DriveGuru uses Scout's table rules. Shared constants live in one file
(`src/lib/table-ui.ts`, copied from Scout) and are never redefined per table:

```ts
TABLE      = "w-full border-collapse text-[11px] font-light"
TH         = "h-9 px-3 text-left text-[11px] font-normal whitespace-nowrap text-muted-foreground"
TD         = "h-9 px-3 align-middle whitespace-nowrap"
TD_CHECK   = "w-9 pr-0 pl-3.5"
TABLE_WRAP = "overflow-x-auto border-b border-line"
ROW        = "group border-b border-secondary last:border-b-0 hover:bg-muted/40 data-[selected=true]:bg-muted/60"
STICKY_LEFT / STICKY_RIGHT  // checkbox and actions columns stay put on sideways scroll, bg mixed to match hover/selected
TOOL_BUTTON = "flex h-8 … rounded-lg border border-line bg-surface px-2.5 text-[12px] … hover:bg-secondary active:scale-[0.97]"
```

Rules:
- **One line per cell, always.** Extra detail goes in a `title` tooltip or the next
  column. Use `table-fixed` with a `<colgroup>` of fixed widths.
- Column order: checkbox → main fields → a 44px (`w-11`) row-menu column (`⋯`).
- Row separators are `border-secondary` (softer than `border-line`); the header has
  `border-b border-line`.
- Click a row to open its detail (a sheet or side panel); links inside the row stop
  propagation. Selected row: `data-selected` + `aria-current`.
- Cell patterns (`components/table/cells.tsx`): a text-sized favicon/initial
  (`size-3.5 rounded-[3px]`); **name then one grey word** (`Asha K  Instructor`);
  amount in full colour then detail in grey; dates as `today` / `Oct 18`;
  a 6px `bg-primary` **new dot** at the right end of the name cell for today's rows;
  `text-muted-foreground` "Not set yet" for empty values.
- Columns can be dragged to reorder (order saved in a cookie). A dropped column's
  cells slide in 12px from the side it came from, `420ms cubic-bezier(0.22,1,0.36,1)`
  (`components/table/motion.css`). Optional for DriveGuru v1.
- Body rows do **not** animate in (Scout removed the staggered entrance on
  2026-12-13). Loading uses skeleton rows of the same shape instead (§10).
- Pager under the table: `"1–50 of 230"` 11px tabular left, two chevron icon links
  right (disabled = `opacity-40`).

## 7. Chips

```ts
CHIP = "inline-flex h-5 items-center gap-1 rounded-md border border-line bg-foreground/10 px-1.5
        text-[10px] font-medium whitespace-nowrap text-foreground/60 shadow-[0_1px_1px_rgb(0_0_0/0.12)]"
```

Tones: keep Scout's recipe (a ~15% fill, the hue as text, a faint matching border) but
build them from our tokens: green = `bg-accent-tint text-primary`, amber =
`bg-warn-tint text-warn`, red = `bg-bad-tint text-bad`, grey = `bg-muted text-ink-2`. Inside a
clickable parent (`group/chip`) the chip steps up ~half again on hover (`CHIP_HOVER`).
A chip can lead with a 6px dot in the same hue.

No Tailwind palette colours (emerald, sky, violet…). If a status needs a fourth hue, ask first.

## 8. Components

Copy from `Archive/Scout/apps/web/src/components/ui/` (same Base UI + cva stack as
DriveGuru) and replace DriveGuru's versions:

- **Button:** keep DriveGuru's colours; take Scout's shape: `h-8 rounded-md text-[13px] font-medium`,
  `transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-150 ease-out`,
  `active:scale-[0.97]`. Variants: `default` (primary + `shadow-raised`), `outline` /
  `secondary` (`border-line bg-secondary shadow-raised`), `bar` (`bg-surface`, for the
  page bar), `ghost`, `destructive` (`bg-destructive/10 text-destructive`), `link`.
- **Input:** `h-8 rounded-lg border-input bg-secondary px-2.5 text-[13px]`, focus
  `border-ring ring-2 ring-ring/40`. Sheet-form inputs: `bg-surface border-line text-[12px]`,
  focus `border-foreground/[0.12]`. Field label: 11px muted above, `gap-1.5`.
- **Badge:** `h-5 rounded-md px-1.5 text-[11px] font-normal`. Prefer `CHIP` for status.
- **Dropdown menu:** `rounded-2xl bg-popover p-1 shadow-2xl ring-1 ring-foreground/10`;
  items `h-8 rounded-lg text-[12px]`; opens with scale 90%→100% + fade, 150ms, from the
  trigger's origin; modal menus put a `bg-black/25 backdrop-blur-[3px]` backdrop behind.
- **Filter dropdown** (toolbar): a `TOOL_BUTTON` showing `label` muted then the value,
  chevron right; menu `w-48 rounded-xl`, radio items.
- **Sheet** (detail and edit panels): from the right, `sm:w-[420px] border-l bg-popover`;
  header `px-5 py-4 border-b` (14px title, 12px description, a `size-7` bordered close
  button); body `px-5 py-4`; footer `px-5 py-3 border-t`, buttons right-aligned.
- **Dialog / AlertDialog:** same backdrop; confirmations go through a
  `ConfirmDialogProvider` (never `window.confirm`).
- **Tooltip:** inverted (`bg-foreground text-background`), `rounded-2xl px-3 py-1.5 text-xs`,
  fade + zoom-in-95.
- **Toast:** bottom-centre stack (`inset-x-4 bottom-5 max-w-md`), 12px title + muted
  description, stacked peeking cards, `transform 500ms cubic-bezier(0.22,1,0.36,1)`.
  Show one after every server action.
- **Dashboard card** (`DashCard`): `rounded-2xl border-line bg-surface`; header
  `mx-4 h-14 border-b` with a `size-8` icon tile (`rounded-lg border-line bg-secondary
  shadow-raised`, icon `text-ink-2`), 13px medium title, a "View all ›" 11px link and an
  optional delta pill (`+24%` green / `−12%` red); body `p-4`; optional legend footer.
- **Empty:** centred, `max-w-sm`, a title and one sentence that says what to do next.
- **Icons:** lucide at `size-3.5` in tables/tool buttons, `size-4` in buttons; nav uses
  filled 24px paths at `size-3.5`. Close/chevron icons use `stroke-[2.25]`.

## 9. Motion

Soft and slightly slow. Two curves:

| Name | Curve | Used for |
|---|---|---|
| Out-expo | `cubic-bezier(0.22, 1, 0.36, 1)` | sheets (300ms), toasts (500ms), column landing (420ms) |
| Drawer | `cubic-bezier(0.32, 0.72, 0, 1)` | sidebar collapse (300ms) |
| In-out | `cubic-bezier(0.65, 0, 0.35, 1)` | rolling text (380ms) |
| `ease-out` | | buttons/menus 150ms, backdrops 300ms, label fades 200ms |

Effects to copy from Scout's `globals.css`:
- **Press:** every button and tool button `active:scale-[0.97]` (not on menu triggers).
- **Shimmer** (`.shimmer`): a soft highlight sweeps across text, 1.8s linear, for "working…"
  labels (e.g. "Checking availability…"). Pair with the 14px `ProgressRing`.
- **Roll text** (`RollText` + `roll-in-anim` / `roll-out-anim`): when a value changes,
  only the changed word rolls up like a mechanical counter (`Lesson 3` → `Lesson 4`).
  Use for counts and statuses that update in place.
- **Slow loaders:** `spin-slow` (3.5s) for working rings, `pulse-slow` (4s breathe to
  45%) for skeletons. Nothing spins fast.
- **Typing reveal** (optional): a cell types out found text at 25ms/char with a 2px caret.
- **Reduced motion:** the global `prefers-reduced-motion` block finishes every animation
  and transition at once. Keep it.

## 10. States

- **Loading:** every route has `loading.tsx` with a skeleton of the *same* page: the
  page bar, toolbar and table rows at real column widths (`page-skeletons.tsx`). Text
  bars are `h-2.5` with widths varying by row (78%, 64%, 50%), chips `h-5 w-16`,
  avatars stacked. Skeleton = `pulse-slow rounded-xl bg-muted`. The shell paints
  first; sidebar badges stream in after (grey bars for the user, never a guess).
- **Hover:** rows `bg-muted/40`; nav `foreground/[0.05]`; tool buttons `bg-secondary`.
- **Selected:** rows `bg-muted/60`; nav `foreground/[0.09]`.
- **Focus:** `ring-2 ring-ring/50` (our green). Never the browser blue.
- **Disabled:** `opacity-50 pointer-events-none`.
- **Live:** a small glowing dot (`LiveDot`) beside the nav item while work runs.

## 11. Voice

Short, plain, sentence case; say what to do next ("Nothing matches. Clear the search
or pick another filter."). Counts sit beside titles, not inside sentences. Dates:
`today`, otherwise `Oct 18`. Empty cells: "Not set yet" in muted text; `—` for none.
Money in ₹ via `formatInr`.

## 12. DriveGuru mapping

| DriveGuru | Scout pattern |
|---|---|
| `AdminShell` / `admin-nav.tsx` | `AppSidebar` (rail, groups, counts, collapse cookie) + `PageBar` |
| Admin nav | Overview, Schedule, Students, Instructors, Vehicles only; foot: Settings (courses) |
| Nav counts | new enquiries, lessons today, unpaid invoices |
| Students / Instructors / Vehicles / Schedule | a workspace page (§6): stat cards, attention cards, entry actions, and the table as one card |
| Student / instructor / vehicle profile | sheet for quick view; full page uses `PageShell` + `DashCard`s |
| Forms (new student, book lesson, leave, invoice) | sheet with 11px labels and `h-8` inputs; footer buttons |
| Status (enquiry, lesson, invoice, licence) | `CHIP` with token tones: done/paid/booked=green, due/pending=amber, overdue/cancelled=red, new/draft=grey |
| Schedule timeline | 36px row grid, hairlines `border-line`, lesson blocks as tinted chips |
| `/admin` overview | `DashCard` grid with delta pills |
| `/student`, `/instructor` (mobile) | same tokens, 13px body, 36px rows, chips; the bottom tab bar on `bg-secondary` with `border-t border-line` |
| Login, `/share/[token]` | centred `max-w-sm` card on `bg-background`, Inter, primary button |

## 13. Migration

1. `globals.css`: **keep every colour token.** Add only `--shadow-raised`, the
   checkbox/radio base styles, `body` 13px and the motion utilities. Add
   `components/table/motion.css`.
2. `layout.tsx`: Inter + Geist Mono (stay light), `TooltipProvider`,
   `ToastProvider`, `ConfirmDialogProvider`.
3. Copy `components/ui/*`, `lib/table-ui.ts`, `components/table/{cells,pager}.tsx`,
   `roll-text.tsx`, `page-shell.tsx`, `dashboard/cards.tsx`.
4. Rebuild the admin shell as the Scout sidebar + `PageBar`.
5. Keep each section's dashboard layout; restyle its cards and tables (§6).
6. Replace status badges with chips.
7. Add `loading.tsx` skeletons per section.
8. Apply the tokens, rows and chips to the mobile student/instructor screens.
