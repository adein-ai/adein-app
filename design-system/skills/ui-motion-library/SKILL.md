---
name: ui-motion-library
description: Rules and recipes for UI motion: timing, easing, menus, modals, hover, press, toasts, charts, reduced motion and UX laws. Use when adding or reviewing animation.
---

# UI Motion Library

From Charles Liu's "20 Principles of UX & Animation" reel, extended with Emil Kowalski's rules for interface animation, the motion techniques in Josh Puckett's Interface Craft, and more of the laws of UX. Built on Disney's 12 principles of animation (Frank Thomas and Ollie Johnston, *The Illusion of Life*), Raphael Salaja's userinterface.wiki and Jon Yablonski's Laws of UX.

Every interaction answers five questions, in this order: should it move, where should the eye go, how should it move, can people find it, hit it and choose it, and can they finish. Walk them in that order every time. A later answer never rescues an earlier one: the perfect curve on an animation that shouldn't exist is still wrong.

## Run it

1. **Match the stack.** Find what the project already animates with (CSS transitions, Tailwind, Motion as `motion` or `framer-motion`, React Spring, WAAPI) and write in that. State changes stay in CSS transitions. If Motion is installed, use it only for what CSS can't do: animating an element out as it unmounts, layout changes, and springs that follow a finger. Never add a library for what a CSS transition does, and never hand-roll a spring where Motion is installed. Why: two systems animating the same kind of change drift apart in timing and in how they handle interruption.
2. **List the interactions** in scope. For each, write down what triggers it (pointer, touch, keyboard, network, scroll), how often one person fires it, and what it has to tell them. Then cut, or in a review flag, every element and step that doesn't serve the task (Occam's razor, question 5) before polishing anything. Why: restyling something that's about to be deleted is wasted work.
3. **Walk questions 1–5** below, question by question, checking every interaction against each rule. Each subsection says when it applies; skip it when nothing in scope can trigger it (if nothing travels across the screen, skip Arcs).
4. **Name the numbers.** Durations, curves and springs live in named tokens at the top of the file or in the theme, and every animation uses them. A sequence of three or more stages gets a storyboard: a comment listing when each stage starts, a `TIMING` object, and one config object per element ([storyboards](#storyboards)). When you can run the app, tune the values live (a dev-only control panel), then hard-code what works. Why: a number nobody can find is a number nobody tunes.
5. **Verify** with the checks at the end.

Recipes with exact values for modals, drawers, popovers, tooltips, toasts, entrances, exits, expanders, icon swaps, async buttons, numbers, sliders and carousels are in Appendix A (Recipes), with code wherever a value isn't enough. Curves, springs, interruptibility, arcs, mapping one value to another, rubber banding, loops, masks, cross-fades, storyboards, timelines and performance are in Appendix B (Techniques). Both appendices open with a list of their sections; read the section a rule points to.

**Reviewing instead of building?** Open the report with the interaction list from step 2. Then write one table row per finding: severity, principle, where (file and line, or frame), before, after. Severity is **broken** (a wrong result, lost input, a blocked or skipped step), **friction** (slower or more confusing than it needs to be) or **polish**. Sort by severity, then by the five questions; a Verify finding goes under the question it serves (reduced motion and animated properties under 3). Bugs no principle covers go in a list after the table.

## 1. Should it move?

### Frequency of use

```
How often will one person trigger this?
├── Many times a session, or from the keyboard (shortcuts, arrow keys, ⌘K, tabs, focus moving)
│     → no transition. The new state shows on the next frame.
├── A few times a session (menu, popover, modal, drawer, toast, saving a form)
│     → animate, within the timing table in question 3.
└── Rarely: a milestone the person won't repeat this session (onboarding, a first success, finishing a big task)
      → may be choreographed: each move up to 500ms, the whole sequence up to about 2.5s.

Then: does the motion answer a question? (Where did this come from? Did my action register? What changed? What caused it?)
├── No  → cut it.
└── Yes → keep it, and make the motion say the answer (question 3, "Make it mean something").
```

Press and hover feedback is exempt: it keeps its 100–150ms transition at every frequency, because it's the response itself. When hover and a keyboard highlight share a style, put the transition on the hover rule only, so the keys stay instant. Marketing pages can run longer and showier; product UI stays inside the timing table. Why: the hundredth time someone sees an animation, it stops informing and starts delaying. Keyboard users act faster than any transition, so a highlight that glides falls behind the keys.

Nothing that is already at rest when the page first paints plays an entrance: motion is for the changes people cause afterward. In Motion, set `initial={false}` on `AnimatePresence` around toggles, tabs and icon swaps, and never around a first-run entrance whose whole point is to play.

### Doherty threshold

People stay in flow when the interface answers within 400ms.

- The pressed state shows on the same frame as the input, never after a network round trip.
- Update optimistically when an action almost never fails: like, favorite, toggle, reorder, mark as read, send a message, remove an item. The change starts on the same frame (a motion that starts at once counts), and rolls back with a message if the server refuses.
- In a multi-step flow, a step that passes validation in the browser saves in the background while people move on, and a failed save shows a toast with Retry that keeps their new place. The exception is a step whose result the next one needs (shipping and tax depend on the saved address): it waits like a final submit.
- Everything else, including every final submit (paying, placing an order): disable the trigger at once against double submits, and show "Saving…" or a spinner only after 300ms, held at least 500ms once shown ([async buttons](#async-buttons)). Why: fast responses never flash a spinner, and slow ones don't flicker.
- Past 1s, if the result appears somewhere (a list, a page), show a skeleton the size of the content there. If it doesn't, the trigger's pending state is enough.
- Reads show what the person saw last time, from a local cache, then reconcile. Never render a default that flips when the fetch lands, like a bookmark icon jumping from empty to filled.
- Work that takes seconds and can't be skipped (a first import, processing a file) runs in the background, or behind something worth watching, like an onboarding step that shows what the product does. Never a bare spinner. Why: a wait spent reading feels shorter than one spent watching something spin.

## 2. Where should the eye go?

- **Staging.** One primary motion at a time: the element the person touched, or the one that answers them. Everything else holds still or recedes (a 40–50% black scrim behind an expanded card, siblings at 0.5 opacity). When one action sets off several motions, chain them, each starting as the one before lands (the image reaches the cart, then the badge bumps); never run them side by side. Why: the eye follows one thing; two motions at once split attention and neither lands.
- **Stagger.** Only for content that arrives on its own (a list loading in, a page's sections). Content riding in on a container that's already moving (a drawer's rows, a modal's body) arrives with it, in one piece. Copies of one element (list rows, cards, menu items) enter 30–50ms apart, and only the first 6 do; the rest arrive with the sixth. Distinct pieces of a section (the heading, then the copy, then the actions) enter 80–100ms apart. Never move a whole section as one block. Why: small offsets read as one gesture with an order, a block reads as a slide, and a stagger inside a moving container competes with the container.
- **Von Restorff effect.** One element per view breaks the pattern around it: the primary action, filled in the accent color. Never two. Pair the color with size, weight or position, because color alone fails people who can't see it. Motion is the strongest difference there is, so whatever moves gets noticed: spend it on the thing that matters. Why: people notice and remember the one item that differs, and two "different" items cancel each other out.
- **Serial position effect.** People remember the first and last items of a sequence best. Put the most important items at the ends (the first and last tabs, the top of a menu) and the least-used in the middle, and open every screen with what it's for. Why: attention dips in the middle.
- **Secondary action.** Only on top of a primary motion, never alone. It starts with the primary or up to 100ms after, ends within 150ms of it, and moves at most a third as much. Example: the check draws in, then a ring scales from 1 to 1.4 while fading out. Only in the "rarely" branch of question 1. Why: it backs the main action up; as soon as it's as big or as long, it competes with it.
- **Exaggeration.** Only where a moment must register: an error on submit, a failed attempt (wrong password, declined card), a first success. An error shake moves the field that's wrong through translateX 0, −10, 10, −6, 6, −3, 0px over 360ms, puts focus there, and shows the message beside it. Never on blur, and never on neutral transitions like opening a menu or switching tabs. Why: exaggeration is a volume knob; if everything is loud, nothing is.

## 3. How should it move?

### Timing

| What | Duration |
| --- | --- |
| Press, hover, color | 100–150ms |
| Tooltip | 125ms |
| Dropdown, popover | 150–250ms |
| Modal, drawer, sheet, toast | 200–300ms |
| Moving or resizing in place (a progress fill, rows closing a gap, a reorder, an expander) | 200–300ms |
| Page transition, shared-element move, flip, something flying to a new place | 300–400ms |
| Rare, choreographed moment | up to 500ms per move |

Menus, popovers, modals, drawers and toasts take 300ms or less; only the spatial moves take longer. Within a range, larger elements and longer distances take the longer end. If it feels slow, cut the duration before touching the curve. Why: duration is the feel; the same move feels sluggish at 500ms and instant at 150ms.

**Exits** are 20–30% shorter than their entrance, and quieter: a fade with at most a small move, either a nudge of 8–16px toward where the element is going or back to the scale it entered from, never its full height. The exception is something whose destination is the point (a drawer or sheet closing, a card swiped away): it leaves the way it came. Never an instant `display: none`, which loses where it went. Anything kept mounted so it can animate out is inert while closed (`pointer-events: none` and the `inert` attribute), so it can't catch clicks or focus. Why: by the time something leaves, attention has already moved on.

### Slow in and slow out

```
Follows a finger, or can be thrown or redirected mid-gesture (drag, swipe, sheet, slider, carousel)?
      → spring: Motion { type: "spring", duration: 0.5, bounce: 0 }.
        Bounce 0.1–0.3 only for physical, playful objects; never more.
Appearing (popover, menu, modal, toast, page)? → ease-out: cubic-bezier(0.32, 0.72, 0, 1)
Leaving?                                       → ease-in: cubic-bezier(0.55, 0, 1, 0.45), on the shorter exit duration
Moving or resizing while on screen?            → ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)
Hover or color?                                → ease, 150ms
Constant rate, where the motion is time itself (spinner, marquee, countdown, hold-to-confirm ring)? → linear
```

- Never ease-in for an entrance: the slow start reads as lag.
- Never the bare `ease-out` or `ease-in-out` keywords for anything that moves or scales: they're too weak to read as a decision. Use the curves above; [curves](#curves) has softer and stronger ones.
- Never `transition: all`. Name each property.
- Anything that can be toggled or interrupted uses a CSS transition or a spring, which turns around from where the element is ([interruptibility](#interruptibility)). Keyframes are only for one-shots nothing can interrupt: an entrance on first paint, a loader, a celebration.

Why: ease-out moves most at the start, so the response feels instant; ease-in gets out of the way at the end; real objects speed up and slow down, so linear only fits things that are time.

### Origin

Popovers, dropdowns and tooltips scale from their trigger, never from their center: `transform-origin: var(--radix-popper-transform-origin)` in Radix, `var(--transform-origin)` in Base UI, or the trigger's side set by hand. Anything that scales in starts at `scale(0.95)` (0.97 for small elements) with `opacity: 0`, never at `scale(0)`. Paired elements (modal and overlay, drawer and backdrop, tooltip and arrow) share one duration and one curve. Why: things grow out of what made them, real objects always have a shape, and two halves of one object on different clocks look broken.

### Arcs

When something travels between two points that differ on both axes by more than 40px (a product image flying to the cart, a thrown card, a floating button moving to a corner), move it on a curve that bulges 10–20% of the distance off the straight line ([code](#arcs)). For depth, scale it up to at most 1.3 at the top of the arc and fade in a larger shadow with it, so it lifts off the page instead of sliding across it. Single-axis moves (drawers, list reorders) stay straight. Why: thrown and falling things travel in arcs, and a straight diagonal reads as mechanical.

### Anticipation

- A wind-up belongs to the "rarely" branch of question 1: before a launch or a flip the person sets off (confetti on a first success, a card sent off at the end of onboarding, a card turning over), move 5–10% of the travel the opposite way, or scale to 0.95, over 80–120ms, then go. Never before anything people do often, because the wind-up is added latency.
- The everyday form is the press. Buttons, icon buttons and chips scale to 0.96 on `:active` (never below 0.95) with a 150ms ease-out transition, so letting go mid-press glides back. Surfaces wider than 200px (cards, rows) change background on press and on hover instead of scaling, because 4% of a wide surface is a jump. Dense, high-frequency controls (toolbars, editor chrome) skip the scale, so give the button component an opt-out. Put the scale on a wrapper when the element already has a transform. Why: it confirms the press before the result arrives.
- Hover motion runs only where a real pointer hovers: wrap it in `@media (hover: hover) and (pointer: fine)` (Tailwind v4's `hover:` variant already checks `hover: hover`). When a hover moves the element out from under the cursor, it flickers, so animate a child and keep the parent's hover area still. Why: touch screens fire hover on tap.

### Follow through

When a container stops, the non-text parts inside it settle a beat later: a toast's icon, a sheet's grabber, a dragged card's image. Drive them with a softer spring than the parent (damping ratio 0.7–0.85) or start them 20–40ms after it, with overshoot under 4% of the travel. Text never lags or wobbles, so an all-text panel arrives in one piece, and nothing in the "many times" branch of question 1 gets follow-through. In a rare moment, the final settle of the hero object may rebound for up to 1s, because by then the person already knows what happened. Why: parts that all stop on the same frame read as one rigid sticker.

### Squash and stretch

Only for objects that behave physically: something that bounces, lands, or is dropped or caught (a dock icon, a badge landing, a drag-and-drop drop, an envelope that hops). Use it at an impact, or as a springboard: a squash just before a jump stores the energy that launches the next move. Squash the shape, never the text in it. Stretch along the direction of travel at speed and squash on impact, by at most 15%, recovering within 150–200ms, and keep the volume: scaleX × scaleY ≈ 1 (scaleY 0.87 with scaleX 1.15). Never on inputs, layout containers, or anything read while it moves. Why: it shows weight and give; on rigid UI it looks broken.

### Pose to pose

Define the states (closed and open, idle and pressed and done) or keyframes at explicit offsets, and let the engine interpolate between them. Write frame-by-frame code (straight ahead) only for motion driven live by input: drag, scroll, cursor. Why: poses make motion predictable and tunable in one place.

### Solid drawing

Anything that flips, tilts or turns gets real depth:

```css
.scene { perspective: 800px; }   /* 600–1000px at card size; lower values exaggerate the depth */
.card  { transform-style: preserve-3d; transition: transform 400ms cubic-bezier(0.77, 0, 0.175, 1); }
.face  { backface-visibility: hidden; }
.back, .card.flipped { transform: rotateY(180deg); }
```

Press feedback goes on `.scene`, so it never overwrites the rotation. Light it: an overlay that darkens the face turning away, up to 30% black at 90°, and a shadow that shrinks as the object lifts. Never fake a flip with `scaleX`. In a 3D carousel, leave more space around the center item than between the items behind it, so rotated items never cut through each other, even on a slow drag. Why: without `perspective`, a rotation renders as a flat squeeze.

### Make it mean something

Motion carries the meaning of the change, so it needs no words:

- A changing number rolls only the digits that change, upward when it grows and downward when it shrinks, in `tabular-nums` so nothing shifts.
- An item leaves toward where it went: a deleted row collapses, an archived one slides toward the archive, a sent message rises.
- Something drawn as a physical object (a card, a letter, an envelope, a ticket) moves like one: it never fades in or out while in view, never passes through another object, and clears its container's edges before it moves toward the viewer.
- Finished things recede: a completed task collapses, fades back or stacks away, so what's left stands out.
- A hint shows the gesture instead of describing it: a looping hand that swipes, drags or scratches, gone the moment the person hovers or touches.

Why: motion that matches the metaphor reads at once, and motion that's only decoration has to earn a reason it doesn't have.

### Replacements

When one element replaces another in place (a label becomes a spinner, copy becomes a check, one card replaces the next), animate both at once; never wait for the old one to finish leaving. Stack them in the same spot (one grid cell) so nothing around them shifts. In Motion, `AnimatePresence mode="popLayout"` takes a leaving element out of layout at once, so siblings close the gap while it exits. Icons swap through a deep scale (0.3 → 1), opacity and a 3px blur on a spring with no bounce ([icon swaps](#icon-swaps)). Something that's traveling or changing shape stays one element for the whole move; never swap it for another element mid-move. Why: a sequential swap doubles the wait for no new information, and a swap mid-move twitches.

### Interruptible

Never block input while something animates. When the person changes their mind halfway, the motion turns around from where it is, at the speed it has. Clicks assist: snap to the likely value (a slider click lands on the nearest 10%) and spring there. Drags are direct: the element stays 1:1 under the finger with no easing, and a spring takes over on release, carrying the release velocity. At a bound, rubber-band with diminishing returns after a small dead zone, never a hard stop ([rubber banding](#rubber-banding)). Why: an interface that makes you wait for its animation is slower than one with none, and people overshoot on purpose to reach an end.

### Compound motion and loops

Only for ambient objects and rare moments (a hero object, an idle hint, a floating badge): layer a small loop on top of the main motion, a y drift within ±10px and a 1–3% scale, out of phase with each other. Drive every loop with a sine wave rather than keyframes, and offset each item's phase rather than delaying it ([loops](#loops)). Pause loops while they're off screen. Never loop anything people are reading or aiming at. Why: a simple loop stacked on simple motion looks alive, and a keyframe loop shows a seam where it turns around.

## 4. Can people find it, hit it and choose it?

### Law of proximity

Space is the first grouping signal people read. Things that belong together sit closer to each other than to anything else: the gap between groups is at least twice the gap inside one, and a label sits closer to its own field than to the field above. Why: distance reads as relationship before a single word does.

### Law of similarity

Elements that look alike are read as working alike. Give each role one look and keep it everywhere: every link styled the same, every destructive action in one style, every card of a type with the same anatomy. Things that work differently look different. Motion follows the same rule: elements that behave alike share duration and curve tokens. Why: a pattern learned once works everywhere, and an odd one out reads as a bug.

### Uniform connectedness

A shared container or a connecting line groups more strongly than proximity or similarity. Tie a label, its value and its action together with one background or border, join the steps of a stepper or timeline with a line, and never put unrelated items in one container. Why: an edge around things says "these are one" before anything else does.

### Law of Prägnanz

People read a layout in its simplest possible form. Before adding a border, divider, card or icon, check whether spacing and alignment already show the structure; if they do, leave it out. Use the fewest alignment lines, sizes and colors that do the job, and simple, regular shapes. Why: every extra container is one more thing to parse before the content.

### Fitts's law

The bigger and closer a target, the faster it's hit. The primary action is the largest target and sits nearest where the pointer or thumb already is: beside the field it submits, at the bottom of the screen on mobile. Destructive actions sit away from the primary action, so a miss can't trigger them. In a confirmation for a destructive action, Cancel takes the default focus, and the destructive button is never larger than Cancel and names the verb ("Delete address"). Targets are at least 44×44px on touch and 40×40px with a pointer.

### Hit area

When the visual has to stay small (16–24px icons, close buttons, checkboxes, slider thumbs), make the clickable zone bigger than it looks, never the visual:

```css
.icon-button { position: relative; }
.icon-button::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: max(100%, 44px);   /* 40px where the only input is a mouse */
  height: max(100%, 44px);
  translate: -50% -50%;
}
```

Where two zones would overlap, shrink both equally, never below 24×24px (the WCAG 2.2 floor); if they'd still overlap, space the items apart or move one action elsewhere. Icon buttons inside a clickable card sit above the card's link and stop the click from reaching it. When a whole row acts as one link, the whole row is the target. Why: people aim at the center and land near it, and a zone bigger than the visual absorbs the miss.

### Hick's law

Decision time grows with the number of choices. For options people weigh against each other (plans, sort orders, settings, onboarding choices), cut the ones few people pick, and keep each group to 7 or fewer under a heading, so people pick a group and then an item. Put search first when people already know what they want (command palettes, country and font pickers): that's a lookup, and search makes length irrelevant. One decision per step in onboarding and checkout. Mark one option as recommended only when you have a real recommendation, and never pre-select anything that costs money or shares data.

### Miller's law

Working memory holds a handful of items, so chunk anything people read, compare or type that runs past 5 units: card numbers by scheme (4-4-4-4, Amex 4-6-5), phone numbers in their national format, one-time codes as 3 + 3, long forms in sections of at most 5 fields, top-level navigation at 7 items or fewer. Fixed-pattern numbers format as people type. Never make people carry something from one screen to the next; show it where it's needed. Why: a chunk counts as one item, so 16 digits become 4.

### Jakob's law

People spend most of their time in other products, and expect yours to work the same way. Keep the conventions: the logo top-left links home; account and cart sit top-right; ⌘K or Ctrl+K opens the command palette; Esc closes the top layer; Enter submits a single-field form; swiping from the left edge goes back on iOS; a magnifier means search and a gear means settings; links look like links. Put the novelty in the content and the craft, not in where things live or what gestures do. If you must break a convention, teach it the first time and keep the conventional path working.

## 5. Can people finish?

### Tesler's law

Every task carries complexity that can't be removed, only moved, so the product takes it on. Pre-fill what you can infer (the country from the account or locale, the city from the postcode, the name and email from the account), default every choice to what most people pick, and never ask for something you already know. When an option costs extra or shares data, the default is the free, private one (standard delivery, sharing off). Why: whatever the product doesn't absorb, every person pays for, every time.

### Parkinson's law

A task expands to fill the time it's given, so shrink the time. Turn on autofill (`autocomplete` attributes), remember last-used values, offer the common answer as one tap, and keep optional fields off the main path. Say up front how long a long task takes ("About 2 minutes"). Why: every extra field is an invitation to deliberate.

### Occam's razor and progressive disclosure

Of two designs that both work, ship the one with fewer parts, and delete every element and step that doesn't serve the task. This is the cut in step 2 of "Run it", done before any polish. Then reveal complexity gradually: show the options most people need, put the rest behind "More options" or an expander, and show a follow-up field only once the answer that needs it is given. Never hide something most visits need. Why: complexity shown before it's needed is complexity everyone pays for.

### Pareto principle

Most use comes from a few features. Find them (from usage data, or from the product's core task) and give them the prime spots, the defaults and the first polish; move the rest one level down. Why: polish spread evenly is mostly spent where few people look.

### Postel's law

Accept messy input and give back one clean format. A date people choose from a range you know (a delivery day, a booking, a meeting) uses a picker limited to valid days. Anything people type from what they already know (a birthday, a date from a document, a phone or card number, an email) is a text field that parses every common form: dates ("15 jan 2026", "2026-01-15", "1/15/26" in the person's locale), phone and card numbers with spaces, dashes or brackets, emails with stray spaces or capitals, pasted values with trailing whitespace. Free-form values like dates are parsed on blur and shown back normalized ("Thursday, 15 January 2026"). Validate on blur or submit, never while someone is still typing a field for the first time; once an error shows, re-check on every keystroke so it clears the moment it's fixed. When parsing truly fails, keep what they typed and name the format that works, with an example. Never reject input you could have parsed. Why: a strict format moves your work onto the person.

### Errors: prevent, then recover

- **Prevent.** Constrain input to what's valid (a picker limited to valid days, a stepper for counts), disable impossible options with the reason beside them, and show the expected format before people type, not after they fail. Confirm only destructive actions that can't be undone, and name the action on the button ("Delete 3 files").
- **Recover.** Anything reversible gets Undo instead of a confirmation: a toast with Undo for at least 5 seconds after a delete, archive or send. The item leaves the screen at once, and the request goes out when the Undo window closes (or when the page is hidden), so Undo only has to put it back. When something fails, keep everything the person entered, and say what happened and how to fix it in plain words, beside the field or action that failed.

Why: people click through a confirmation dialog by habit, so it prevents nothing, and undo still works after the mistake.

### Zeigarnik effect and goal gradient

Unfinished tasks stay on people's minds, and people speed up as a goal gets close. Show where they are and what's left ("Step 2 of 4", "3 fields left", a checklist with finished items ticked), save partial progress, and offer to continue where they stopped. Count work already done: a step the person finished (creating the account) shows as done, and progress never reads 0% once they've done something. A step progress bar grows from its last value with `scaleX` from the left edge (never `width`), on the ease-in-out curve, and never jumps backward. Why: visible remaining work pulls people back, and a goal that looks close gets finished.

### Peak-end rule

People judge an experience by its most intense moment and by its end. End every flow on a confirmation that says what happened and what comes next, never on a bare redirect. Save celebration for real milestones (the "rarely" branch of question 1); routine completions get a quiet confirmation. Fix the worst moment (an error, a long wait) before polishing an average one. Why: the end is what people remember and tell others about.

## Verify

Run every check you can. In a code-only review, don't build a harness: after the findings, list the checks you couldn't run and what each would catch.

- [ ] **Scrub** every animation at 10% speed (DevTools → Animations, or a frame-by-frame capture). The first frame responds, the last frame settles with no pop, and only one thing leads at a time.
- [ ] **Interrupt** each one halfway. It turns around from where it is.
- [ ] **Hammer the keyboard** through every list and shortcut. Nothing lags behind the keys.
- [ ] **Slow the network** to 1s or more. Presses register at once, nothing flashes a spinner under 300ms, and slow results show progress where they'll land.
- [ ] **Tap the edges** of every small target on a phone. No hover motion fires on tap.
- [ ] **Paste messy input** into every field, and **force each failure** (offline, a server error, invalid data). The person keeps what they typed and can recover.
- [ ] **Finish every flow** once as a new person. Defaults are filled in, progress is visible, and the last screen says what happened.
- [ ] **Reduced motion** (`prefers-reduced-motion: reduce`; `useReducedMotion()` in Motion): every animation is off, fades included, and every end state and every piece of information is the same as with motion on. The one exception is an indicator that work is still happening (a spinner, a progress bar), which keeps moving, because a frozen spinner looks like a hang.
- [ ] **Switch the theme.** No color transitions fire across the page.
- [ ] **Properties:** movement and size changes use only `transform` and `opacity`; color and `stroke-dashoffset` are fine, and blur stays under 20px. Never animate width, height, top, left or margin: collapse a removed row with FLIP (measure, then animate the transform), and open an expander with the grid-rows recipe ([expanders](#expanders)). An element that shifts 1px at the start or end of a move gets `will-change: transform`.
- [ ] **Tenth use:** once everything else is done, run each animation at full speed as someone seeing it for the tenth time today. Cut or shorten the one that starts to feel slow.

**Appeal** is what you get when everything above holds. You can't add it at the end, only fail to lose it. Final pass: one set of named curves and durations used everywhere; every state designed (empty, loading, error, success, offline); nothing appears from nothing.

---

## Appendix A — Recipes

Sections: [the curves](#the-curves) · [exit timing in CSS](#exit-timing-in-css) · [modal](#modal) · [drawer and sheet](#drawer-and-sheet) · [popover and dropdown](#popover-and-dropdown) · [tooltip](#tooltip) · [toast](#toast) · [entrances](#entrances-split-then-stagger) · [exits](#exits) · [expanders](#expanders) · [icon swaps](#icon-swaps) · [async buttons](#async-buttons) · [press](#press) · [numbers](#numbers) · [sliders](#sliders) · [carousels](#carousels) · [theme switch](#theme-switch)

Exact values for common components. They follow SKILL.md: ease-out to appear, ease-in to leave, exits 20–30% shorter than entrances, and only `transform`, `opacity` and blurs under 20px animate (plus `grid-template-rows` for an expander). Every one is off under reduced motion. Keep the values and write them in the project's stack.

### The curves

```css
:root {
  --ease-out: cubic-bezier(0.32, 0.72, 0, 1);      /* appearing */
  --ease-in: cubic-bezier(0.55, 0, 1, 0.45);       /* leaving */
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);  /* moving or resizing on screen */
}
```

In a Tailwind v4 project, read [curves](#curves) before putting these in `@theme`.

### Exit timing in CSS

The transition declared on the state an element is moving to is the one that runs. Put the entrance's duration and curve on the open state and the shorter exit on the closed state. Every recipe below does this.

### Modal

220ms in, 160ms out: opacity 0 → 1 and scale 0.97 → 1. The overlay uses the same durations and curves. Never slide a modal in from off screen, grow it from 0, or bounce it: a dialog interrupts, so it arrives quietly.

```css
.overlay, .modal {
  opacity: 0;
  pointer-events: none;
  transition: opacity 160ms var(--ease-in), transform 160ms var(--ease-in);
}
.modal { transform: scale(0.97); }
.overlay[data-open], .modal[data-open] {
  opacity: 1;
  pointer-events: auto;
  transition-duration: 220ms;
  transition-timing-function: var(--ease-out);
}
.modal[data-open] { transform: scale(1); }
```

Set `inert` on the modal while it's closed.

### Drawer and sheet

280ms in, 200ms out, sliding all the way back to its edge, because where it goes is the point. The backdrop fades on the same timings, and the drawer's contents arrive with it, in one piece. It slides on a transition, never keyframes, because people close drawers mid-open. A sheet people drag uses a spring, `{ type: "spring", duration: 0.5, bounce: 0 }`, so the release velocity carries into the motion. Dismiss on a fast flick (release velocity, distance ÷ time, above about 0.1px/ms) even when it has barely moved, not only past a distance threshold.

```css
.drawer { transform: translateX(100%); transition: transform 200ms var(--ease-in); }
.drawer[data-open] { transform: translateX(0); transition: transform 280ms var(--ease-out); }
```

Set `inert` on the drawer while it's closed.

### Popover and dropdown

160ms in, 120ms out: fade and scale from 0.95, from the trigger, with a 4px nudge in the direction it opens. Arrow keys move the highlight inside it instantly.

```css
.dropdown {
  transform-origin: var(--radix-dropdown-menu-content-transform-origin, var(--transform-origin, top));
  opacity: 0;
  transform: translateY(-4px) scale(0.95);
  transition: opacity 120ms var(--ease-in), transform 120ms var(--ease-in);
}
.dropdown[data-open] {
  opacity: 1;
  transform: translateY(0) scale(1);
  transition-duration: 160ms;
  transition-timing-function: var(--ease-out);
}
```

### Tooltip

125ms in, 90ms out: fade and scale from 0.97, from the trigger. The first tooltip waits for its hover delay and animates; while one is open, moving to a neighbor shows it at once, with no delay and no animation (Base UI marks this with `data-instant`, Radix with `data-state="instant-open"`). The attributes below are Base UI's; with Radix, animate on `data-state`.

```css
.tooltip {
  transform-origin: var(--transform-origin, var(--radix-tooltip-content-transform-origin));
  transition: opacity 125ms var(--ease-out), transform 125ms var(--ease-out);
}
.tooltip[data-starting-style],
.tooltip[data-ending-style] { opacity: 0; transform: scale(0.97); }
.tooltip[data-ending-style] { transition-duration: 90ms; transition-timing-function: var(--ease-in); }
.tooltip[data-instant],
.tooltip[data-state="instant-open"] { transition-duration: 0ms; }
```

### Toast

240ms in, 170ms out, rising 16px from its screen edge with a fade, and leaving the same way. Stacked toasts shift with `transform` on the same curve, never by re-layout. Swipe-to-dismiss uses a spring. A toast with an action (Undo, Retry) stays at least 5s.

```css
.toast {
  opacity: 0;
  transform: translateY(16px);
  transition: opacity 170ms var(--ease-in), transform 170ms var(--ease-in);
}
.toast[data-open] {
  opacity: 1;
  transform: translateY(0);
  transition-duration: 240ms;
  transition-timing-function: var(--ease-out);
}
```

### Entrances: split, then stagger

Only for content that arrives on its own, never inside a container that's already moving. Never move one wrapper. Split the content into its pieces: a section's heading, copy and actions 80–100ms apart; a hero headline word by word, 80ms apart; copies of one element 30–50ms apart, first 6 only. The softest entrance pairs the fade with an 8px rise and a 2px blur that clears.

```tsx
// Motion
const section = { show: { transition: { staggerChildren: 0.09 } } };
const piece = {
  hide: { opacity: 0, y: 8, filter: "blur(2px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.35, ease: [0.32, 0.72, 0, 1] } },
};

<motion.section variants={section} initial="hide" animate="show">
  {pieces.map((p) => <motion.div key={p.id} variants={piece}>{p.content}</motion.div>)}
</motion.section>
```

```css
/* CSS: set --i on each piece (0, 1, 2…) */
.entrance > * {
  opacity: 0;
  translate: 0 8px;
  filter: blur(2px);
  animation: rise-in 350ms var(--ease-out) forwards;
  animation-delay: calc(var(--i, 0) * 90ms);
}
@keyframes rise-in { to { opacity: 1; translate: 0 0; filter: blur(0); } }
```

### Exits

Fade with a nudge of about 8px toward where it's going, optionally with a 2px blur, in about 150ms ease-in. A full slide off screen is only for things whose destination is the point (a closing drawer, a swiped-away card). Grouped exits (list items, toasts, tags) use `AnimatePresence mode="popLayout"`, so the siblings close the gap with transforms while it leaves.

```tsx
<motion.div exit={{ opacity: 0, y: -8, filter: "blur(2px)", transition: { duration: 0.15, ease: [0.55, 0, 1, 0.45] } }} />
```

### Expanders

The one layout animation allowed: the rows of a one-cell grid go from `0fr` to `1fr`, so the content's real height animates without measuring. Keep it to the element that expands. It resizes in place, so it uses ease-in-out, 250ms open and 190ms closed.

```css
.expander { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 190ms var(--ease-in-out); }
.expander[data-open] { grid-template-rows: 1fr; transition-duration: 250ms; }
.expander > .inner { min-height: 0; overflow: hidden; }
```

Set `inert` on `.inner` while it's closed.

### Icon swaps

Icons that change with state (play and pause, copy and check, like and liked) cross-fade through a deep scale, never a visibility toggle:

- scale 0.3 → 1: a deep scale reads as a swap, while a timid one (0.8, 0.9) reads as a glitch
- opacity 0 → 1, alongside the scale
- blur 3px → 0
- a spring with no bounce, `{ type: "spring", duration: 0.35, bounce: 0 }`, because icons aren't toys

```tsx
<AnimatePresence mode="popLayout" initial={false}>
  <motion.span
    key={copied ? "check" : "copy"}
    initial={{ scale: 0.3, opacity: 0, filter: "blur(3px)" }}
    animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
    exit={{ scale: 0.3, opacity: 0, filter: "blur(3px)" }}
    transition={{ type: "spring", duration: 0.35, bounce: 0 }}
  >
    {copied ? <CheckIcon /> : <CopyIcon />}
  </motion.span>
</AnimatePresence>
```

Without Motion, render both icons at once, one absolutely positioned over the other, and swap classes to cross-fade them with `cubic-bezier(0.25, 0.1, 0, 1)` over about 300ms. Nothing unmounts, so both directions animate, and the icon left in normal flow sets the size. Use it on state toggles, actions revealed on hover, contextual toolbars and loading-to-success indicators; never on permanent navigation icons or text labels.

### Async buttons

States: idle → pending → success or error, plus retry and reset. Design the transition for each pair, and build a dev-only playground that shows every state, with a switch that forces the failure, so the error path gets designed too.

- The button disables on press and keeps its size: the label, the spinner and the check sit in one grid cell, so a swap never changes the width.
- The spinner appears only after 300ms and stays at least 500ms once shown.
- Each swap cross-fades both at once in 150ms, the leaving one scaling to 0.9 as it fades and the arriving one growing from 0.9.
- Success swaps to the check. An error swaps back to the label and puts the message beside the button.
- Hide the inactive layers from screen readers (`aria-hidden`) and announce the result in an `aria-live` region.

```css
.async-button { display: inline-grid; }
.async-button > * {
  grid-area: 1 / 1;
  place-self: center;
  opacity: 0;
  scale: 0.9;
  transition: opacity 150ms var(--ease-out), scale 150ms var(--ease-out);
}
.async-button[data-state="idle"] > .label,
.async-button[data-state="pending"] > .spinner,
.async-button[data-state="success"] > .check { opacity: 1; scale: 1; }
```

```js
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Show the spinner only after 300ms, then keep it at least 500ms.
async function run(button, action) {
  button.disabled = true;
  let shownAt = 0;
  const timer = setTimeout(() => { button.dataset.state = "pending"; shownAt = performance.now(); }, 300);
  const holdSpinner = () => (shownAt ? wait(Math.max(0, 500 - (performance.now() - shownAt))) : null);
  try {
    await action();
    clearTimeout(timer);
    await holdSpinner();
    button.dataset.state = "success";
  } catch (error) {
    clearTimeout(timer);
    await holdSpinner();
    button.dataset.state = "idle"; // and show the message beside the button
    throw error;
  } finally {
    button.disabled = false;
  }
}
```

### Press

The press rule from SKILL.md, with the opt-out built into the button:

```tsx
function Button({ still = false, className, ...props }) {
  return (
    <button
      className={cn(
        "transition-[scale] duration-150 ease-[cubic-bezier(0.32,0.72,0,1)]",
        !still && "active:not-disabled:scale-[0.96]",
        className,
      )}
      {...props}
    />
  );
}
```

### Numbers

Roll only the digits that change. Each digit is a 0–9 column in a window one digit tall with `overflow: hidden`, moved with `translateY` on the ease-in-out curve over 300–400ms: up when the value grows, down when it shrinks. A carry from 9 to 0 keeps rolling the same way (give the column a second 0 after the 9). Set the number in `tabular-nums` so widths never shift.

### Sliders

- The whole track is the target. The label and the value sit inside it, the value in `tabular-nums` or a monospace face so the digits don't jump.
- A click snaps to the nearest 10% and springs there. A drag is continuous and 1:1, with no easing.
- The handle appears on hover or drag by scaling in on its x axis, not by fading. When it passes the label or the value, they fade and shrink out of its way, then spring back.
- Hover or drag brightens the track slightly. Ticks at every 10% show only on hover.
- Past 0 or 100%, after a small dead zone, the whole control stretches toward the pull with diminishing returns, and springs back on release ([rubber banding](#rubber-banding)).
- Holding the value for about 800ms turns it into an input for an exact number.
- Keyboard: `role="slider"` with `aria-valuenow`, `aria-valuemin` and `aria-valuemax`; arrow keys move one step, Shift+arrows or Page Up and Page Down move 10%, Home and End go to the ends. Reduced motion drops the spring and the stretch.

### Carousels

- A drag is 1:1; on release, a spring carries the velocity to the nearest item.
- In 3D, leave more space around the center item than between the items behind it, so rotated items never intersect, even on a slow drag.
- Items farther from the center fade through their wrapper, not child by child ([cross-fades and groups](#cross-fades-and-groups)).

### Theme switch

Turn transitions off for the frame the theme changes, then back on, so the colors don't each fade at their own speed:

```css
.theme-switching *,
.theme-switching *::before,
.theme-switching *::after { transition: none !important; }
```

```js
const root = document.documentElement;
root.classList.add("theme-switching");
applyTheme(next);
requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
```

---

## Appendix B — Techniques

Sections: [curves](#curves) · [springs](#springs) · [interruptibility](#interruptibility) · [arcs](#arcs) · [mapping one value to another](#mapping-one-value-to-another) · [rubber banding](#rubber-banding) · [loops](#loops) · [masks and reveals](#masks-and-reveals) · [cross-fades and groups](#cross-fades-and-groups) · [storyboards](#storyboards) · [timelines and live tuning](#timelines-and-live-tuning) · [performance](#performance) · [debugging](#debugging)

### Curves

Start with the defaults: ease-out `cubic-bezier(0.32, 0.72, 0, 1)` for appearing, ease-in `cubic-bezier(0.55, 0, 1, 0.45)` for leaving, and ease-in-out `cubic-bezier(0.77, 0, 0.175, 1)` for moving on screen. Use the library below only when a default feels too soft or too sharp for one element: quart and stronger are snappier, quad and cubic are softer. The bare CSS keywords are too weak for anything that moves; `ease` is fine for hover and color fades.

```css
/* ease-out: appearing, responding to input */
--ease-out-quad:  cubic-bezier(0.25, 0.46, 0.45, 0.94);
--ease-out-cubic: cubic-bezier(0.215, 0.61, 0.355, 1);
--ease-out-quart: cubic-bezier(0.165, 0.84, 0.44, 1);
--ease-out-quint: cubic-bezier(0.23, 1, 0.32, 1);
--ease-out-expo:  cubic-bezier(0.19, 1, 0.22, 1);
--ease-out-circ:  cubic-bezier(0.075, 0.82, 0.165, 1);

/* ease-in-out: moving or resizing on screen */
--ease-in-out-quad:  cubic-bezier(0.455, 0.03, 0.515, 0.955);
--ease-in-out-cubic: cubic-bezier(0.645, 0.045, 0.355, 1);
--ease-in-out-quart: cubic-bezier(0.77, 0, 0.175, 1);
--ease-in-out-quint: cubic-bezier(0.86, 0, 0.07, 1);
--ease-in-out-expo:  cubic-bezier(1, 0, 0, 1);
--ease-in-out-circ:  cubic-bezier(0.785, 0.135, 0.15, 0.86);
```

`linear` is only for constant rates, where the motion is time itself: marquees, tickers, countdowns, a hold-to-delete ring.

In Tailwind v4, overriding `--ease-out`, `--ease-in` and `--ease-in-out` in `@theme` retimes every `ease-*` utility in the app. Do that only when the change is meant for the whole app. For one component, add the curves under new names (`--ease-enter`, `--ease-exit`, `--ease-move`).

### Springs

Use the duration-and-bounce form, `{ type: "spring", duration: 0.5, bounce: 0 }` in Motion. Use the physics form (`stiffness`, `damping`, `mass`) only to match an existing animation; starting points there are 300 and 30 for containers and cards, 350 and 28 for slides and entrances, and 500 and 25 for badges and pop-ins. Bounce stays 0 in product UI, and 0.1–0.3 for playful, physical things. A spring keeps its velocity when it's interrupted, which is why everything that follows a finger uses one.

### Interruptibility

A transition heads from wherever the element is to its newest target, so interrupting it turns it around mid-flight. A keyframe animation plays a fixed timeline, so interrupting it jumps to the start and replays. Anything the person can toggle gets a transition or a spring.

```css
/* Interruptible: closing mid-open turns around from where it is */
.panel { transform: translateX(100%); transition: transform 200ms var(--ease-in); }
.panel[data-open] { transform: translateX(0); transition: transform 280ms var(--ease-out); }

/* Not interruptible: closing mid-open jumps */
.panel[data-open] { animation: panel-in 280ms var(--ease-out) forwards; }
```

### Arcs

Move x straight and lift y by a sine that peaks halfway:

```js
// t: 0 → 1, already eased. peak: px off the straight line, 10–20% of the distance.
function arc(from, to, peak, t) {
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * peak,
  };
}
```

In CSS, put x and y on two nested wrappers with different curves over the same duration: the outer moves x with ease-out, the inner moves y with ease-in, `cubic-bezier(0.55, 0, 1, 0.45)`. Or keyframe a midpoint 10–20% of the distance off the straight line. If the installed Motion exports `arc` (`import { arc } from "motion/react"`), pass it as the transition's `path`, for example `path: arc({ strength: 0.35, peak: 0.5 })`; check the export first.

For depth, scale up toward 1.3 at the top of the arc and back, and fade in a larger shadow on a pseudo-element at the same time, rather than animating `box-shadow`:

```css
.flyer { position: relative; }
.flyer::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: 0 24px 32px rgb(0 0 0 / 0.22);
  opacity: 0;
}
.flyer.is-flying::after { animation: lift 360ms var(--ease-in-out); }
@keyframes lift { 50% { opacity: 1; } }
```

### Mapping one value to another

Most effects that respond to scroll, the pointer or a value are one number driving another:

```js
// Clamp the fraction, not the result.
const mapRange = (value, [inLow, inHigh], [outLow, outHigh], clamp = true) => {
  let t = (value - inLow) / (inHigh - inLow);
  if (clamp) t = Math.min(1, Math.max(0, t));
  return outLow + t * (outHigh - outLow);
};
```

- To ease a mapping, map to 0–1, run that through an easing function, then map it to the output.
- A collapsing header maps scroll 0–128px to the large title's scale, 1 → 0.5, from its left edge.
- A pointer tilt maps the pointer's position across the card to rotateY −14° → 14° and rotateX 14° → −14°, centered on 0 so the middle means no tilt, smoothed with a spring.
- Dock magnification maps each icon's distance from the pointer, eased, to a scale from 1 up to the maximum.
- A value mapped to a color mixes through several stops (green → amber → red), in OKLCH so the midpoints don't go muddy.

Whenever you're about to write an if/else ladder to change a visual across a range, write a mapRange instead.

### Rubber banding

Past a bound, the pull goes further with diminishing returns toward a ceiling it never reaches, after a dead zone where it simply holds at the bound:

```js
const DEAD_ZONE = 12;    // px of overshoot that just holds at the bound
const RESISTANCE = 150;  // px of pull that reaches half the ceiling; larger feels stiffer
const CEILING = 64;      // px the stretch approaches but never reaches

const over = Math.max(0, pull - DEAD_ZONE);
const stretch = CEILING * (over / (over + RESISTANCE));
```

On release, spring back to the bound. Why the dead zone: people overshoot on purpose to reach 0 or 100%, and that shouldn't stretch anything.

### Loops

Drive loops with a sine wave: it's smooth at every point and repeats with no seam.

```js
// t in seconds, frequency in cycles per second, phase in cycles (0–1).
const wave = (t, frequency, phase = 0) => Math.sin(2 * Math.PI * (frequency * t + phase)); // −1 … 1
const y = wave(t, 0.8) * 10;                                         // drift ±10px
const scale = mapRange(wave(t, 0.8, 0.25), [-1, 1], [0.98, 1.02]);  // out of phase with y
```

- For many items, give each the same wave with its own phase (`index × 0.08` cycles) instead of a delay; it reads like breathing.
- For organic drift, average octaves: `(sin(2πt) + 0.5·sin(4πt) + 0.25·sin(8πt)) / 1.75`.
- To cycle a color, drive the hue within a narrow range (±20°), never around the whole wheel.
- Pause every loop off screen, with an `IntersectionObserver` or `animation-play-state: paused`.

### Masks and reveals

- `clip-path` gives crisp edges: a wipe goes from `inset(0 100% 0 0)` to `inset(0)`, an iris from `circle(0% at 50% 50%)` to `circle(75% at 50% 50%)`.
- `mask-image` gives soft edges. Fade the ends of a scrolling row instead of clipping them hard: `mask-image: linear-gradient(to right, transparent, #000 14%, #000 86%, transparent)`.
- Fade content out (a "read more" fade) with a mask, never with an overlay painted in the background color: the overlay breaks on any other background, including dark mode.
- To put something into a slot, clip away the part that's inside with `clip-path: inset()` as it crosses the opening, and draw the slot's front edge above it.

### Cross-fades and groups

- Two images cross-fading at partial opacity let the background through, so the midpoint looks washed out. Put both in a group with `isolation: isolate` and give both `mix-blend-mode: plus-lighter`; their opacities (a and 1 − a) then add up to full coverage.
- Fade a group through its wrapper, never child by child, or overlapping children show through each other.
- When two states look disconnected, a 2px blur during the change bridges them.

### Storyboards

A sequence of three or more stages reads like a script:

```tsx
/* ─────────────────────────────────────────────
 * ANIMATION STORYBOARD (ms after the trigger)
 *
 *    0ms   card rises, scale 0.95 → 1
 *  180ms   heading highlights
 *  300ms   rows slide up, 40ms apart
 *  520ms   button fades in
 * ───────────────────────────────────────────── */
const TIMING = {
  card:    0,    // card rises
  heading: 180,  // heading highlights
  rows:    300,  // rows start
  button:  520,  // button fades in
};

const CARD = { from: 0.95, spring: { type: "spring", duration: 0.5, bounce: 0 } };
const ROWS = { stagger: 0.04, offsetY: 8 }; // seconds between rows, px each row rises

const [stage, setStage] = useState(0);
useEffect(() => {
  setStage(0);
  const timers = [TIMING.card, TIMING.heading, TIMING.rows, TIMING.button]
    .map((at, i) => setTimeout(() => setStage(i + 1), at));
  return () => timers.forEach(clearTimeout);
}, [replay]);
// In JSX: animate={{ scale: stage >= 1 ? 1 : CARD.from }} transition={CARD.spring}
```

- The comment matches `TIMING` exactly. Times count from the trigger, not from the previous stage.
- Every value lives in a config object named after its element, so the JSX has no bare numbers.
- One `stage` integer, compared with `>=`, so stages add up. Repeated items are arrays rendered with `.map()`.
- A `replay` value in the effect's dependencies replays the sequence while tuning.

### Timelines and live tuning

- Choreography with overlapping tracks (an envelope flips while a letter rises out of it) is tuned on a scrubbable timeline, such as DialKit's Timeline (React, Solid, Svelte, Vue or plain JavaScript), not with delay sliders and timers.
- Plan the big steps first and group the properties by object, then refine each step.
- Put changes that can't animate (a z-index swap, an element swap, a sound) on the same timeline as events, and scrub to the frame where they land unseen. Too early or too late, and a z-index swap shows as a jump.
- Scrub for the earliest start that doesn't make anything clip or intersect.
- While tuning, expose durations, curves and springs as live controls (DialKit panels), then hard-code the results as named constants and keep the tuning UI out of production. DialKit is a new dependency, so add it only with the person's OK.

### Performance

- Animate `transform` and `opacity`. Keep blur under 20px (it's worst in Safari), and never animate a CSS custom property that's read deep in a tree, because changing it restyles everything below.
- In React, never drive a per-frame animation through state, which re-renders every frame. Use refs and direct style writes, WAAPI, or the library's own loop. In Motion, a full transform string (`animate={{ transform: "translateX(100px)" }}`) can run on the compositor while `x: 100` runs on the main thread, so use the string for things that move while the page is busy.
- CSS transitions keep running smoothly when the main thread is busy; JS engines run on `requestAnimationFrame` and are needed for springs, gestures and values computed live. Use the simplest one that does the job.
- A spinner that feels slow spins faster: perceived speed is real speed to the person waiting.

### Debugging

| Symptom | Fix |
| --- | --- |
| Feels off, can't say why | Record it and scrub frame by frame |
| Jitters at the start or end | `will-change: transform` on that element only |
| Flickers on hover | Animate a child; the parent's hover area stays still |
| Two states look disconnected | A 2px blur during the change |
| Hover animations fire on phones | `@media (hover: hover) and (pointer: fine)` |
| Every color fades on a theme switch | Turn transitions off for the switch ([recipe](#theme-switch)) |
| Neighboring tooltips each wait | Delay only the first; the rest open instantly |
| Feels slow | Cut the duration before touching the curve |

---

Source: adapted from Charles Liu's charles-ux-animation skill (github.com/LemonFace0309/charles-skills), built on Disney's 12 principles of animation, Raphael Salaja's userinterface.wiki, Jon Yablonski's Laws of UX, Emil Kowalski's animation rules and Josh Puckett's Interface Craft.
