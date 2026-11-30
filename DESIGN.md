# Portal design

How the Mentor Portal (`/portal`) looks. Styles live in `src/styles/portal.css`, scoped to `.portal-root`. Extend this file before adding a pattern it doesn't cover.

## Basics

- Grey page (`#F4F4F2`), white cards with a 1px `#E3E2DE` border and 12px radius. One green: `#1F4D32`.
- Inter, 14px base.
- Buttons are white with a green border and green text. There are no solid green buttons. Solid green is only for bars: the top bar, chat headers, the events card header.
- No entry or stagger animations on lists or pages. Cached data stays on screen while it refreshes.

## Top bar

- Green, 64px tall. UPSA logo at 44px on the left, then the tabs, then search, the bell and Log out on the far right.
- No profile photo in the bar. My profile is reachable from Home.
- Under 900px there are two rows. Row 1 is the logo with the bell and Log out (icon only). Row 2 is the five tabs, each an icon with its label underneath. Search moves into Discover's filter bar.

## Member cards

Discover, Home and Connections all use `MemberCard`, a horizontal card. It has a 3px green top edge and light grey borders on the other sides.

- Left: the photo, 84px.
- Right, top to bottom:
  1. Name.
  2. Headline, up to two lines.
  3. Context lines with an icon, by status: a student gets "Student at Y" (graduation cap), a working member "Works at X" (briefcase), and someone working and studying gets both, "Works at X" first, then "Studying M at Y".
  4. Green ticked lines: "Open to mentoring" and/or "Open to referrals". If neither, a grey "Looking to connect". No pills on cards.
  5. A bottom row with mutual connections on the left ("1 mutual connection", "2 mutual connections") and the action on the right.

Cards in a row are the same height, and the bottom row sits on the card's bottom edge. Grids are 3 columns, then 2 under 1100px and 1 under 640px. On Home's narrow middle column, the cards stack one per row on desktop.

## Member rows

Home shows members in a row that scrolls sideways (`MemberRow`): up to 8 cards, each 340px wide or 86% of the row on phones. It snaps card by card. Arrow buttons show only when there's more in that direction, and touch screens swipe instead. The row scrolls inside its card, never the page.

## Profiles

Under the name, both profiles show what the member is open to as green tick lines, as on the cards. On my own profile, when both are off, a grey "Not open to mentoring or referrals right now" shows instead, and the mentoring and referral switches sit right there. They save immediately, the same as in Settings. The referral switch only shows for working members, matching Settings.

Onboarding and Edit profile both ask "What best describes you right now?" (`StatusFields`): Student (university, major, graduation year), Working (company, job title, and university as an optional alma mater) or Working and studying (company, job title, university, degree/major). Both profile headers show the same context lines as the cards.

Switching from Working, or Working and studying, to Student doesn't ask for confirmation. Students saving their profile see no note and get no experience entry. A small grey note under the choice says "Your current job will move to your Work experience as a past role, ending today", and that's what happens on save. If there's no experience entry for that job yet, an optional "When did you start at [company]?" month field appears. Switching to Working pre-fills company and job title from the most recent Work experience entry. A student's card and header never show a company.

Status changes keep Work experience and Education in step on the server: changing jobs ends the old entry and starts a new one, changing university while studying does the same for education, finishing study ends the education entry this year, and starting study adds or reopens one. The full table is in `docs/api-contract.md`. A graduation year can be from last year to six years ahead; a current education entry shows it as "2027 (expected)".

Confirmations use `ConfirmModal`, the portal's own modal, not the browser's confirm box.

Sections stack in one full-width column: About, Experience, Education, Licenses & certifications, Skills, then Discoverability (own profile only). No side-by-side boxes.

## Dates

Months and years are never typed. Use `MonthYearPicker` (shows "Nov 2026", stores "YYYY-MM", saved as the 1st of the month) or `YearPicker` from `_components/DatePickers.tsx`. Both open a small pop-up: a year (or a page of 12 years) with arrows, and a 3×4 grid. Values outside the allowed range are greyed out, the selected one is green, the current one has a light outline. "Currently working/studying" disables the end. Format dates for display with `_lib/dates.ts` (never `new Date("YYYY-MM-DD")`, which shifts a day in the Americas).

## Mobile

- One column under 900px.
- Nothing may be wider than the screen. Use `minmax(0, 1fr)` in grids and `min-width: 0` on flex children that hold text. `html`/`body` have `overflow-x: clip` as a safety net, not as the fix.
- Tap targets are at least 44px tall under 900px.

## Sign-in

- Desktop: the intro (logo, title, lede, four points, small print) on the left, and a white sign-in box on the right (16px radius, soft shadow).
- Behind it is the faded US map. It fills the screen (2% gap left and right, 4% top and bottom) and stretches to fit instead of being cut off: the land and lines are `public/images/portal/us-map.svg` (`preserveAspectRatio="none"`), and the city dots are drawn on top from `src/lib/us-map.ts`, so they stay round. Its animation stops under `prefers-reduced-motion`. The intro and box stay centred; part of the East Coast may sit behind the box.
- Under 900px there's no map, and everything is centered in one column with the box full width.
- Clerk's form is styled through `src/lib/portal-clerk-appearance.ts` only.
