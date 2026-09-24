# Spike: Component Library Selection

**Issue:** [#4 — 1.4 Evaluate and select component library](https://github.com/llwebconsulting/prism/issues/4)
**Decision:** Reka UI (`reka-ui` v2.x)
**Status:** Decided

---

## Candidates

| | Reka UI (formerly Radix Vue) | PrimeVue 4 |
|---|---|---|
| **npm package** | `reka-ui` | `primevue` |
| **Style approach** | Headless — you bring Tailwind | Styled by default; unstyled mode via passthrough API |
| **Component count** | 40+ accessible primitives | 90+ full components |
| **Tailwind compat** | Native — no adapter needed | Requires `tailwindcss-primeui` plugin + passthrough config |
| **Accessibility** | WAI-ARIA baked in (Radix model) | Good, improving in v4 |
| **Bundle** | Minimal — tree-shaken logic only | Larger; individually importable |
| **Ecosystem** | Foundation for shadcn-vue, Nuxt UI | Standalone ecosystem |
| **License** | MIT | MIT |
| **Weekly downloads** | Growing rapidly | ~480k |

---

## Evaluation

### Accessibility

Both libraries have acceptable accessibility. Reka UI is built on the Radix UI primitives model — accessibility is the design constraint, not an afterthought. Focus management, keyboard navigation, ARIA roles, and live regions are handled at the primitive level. PrimeVue has improved in v4 but accessibility is an add-on to its component model rather than the foundation.

**Winner: Reka UI**

### Tailwind compatibility

This project uses Tailwind 4 exclusively. Reka UI components are completely unstyled — you write Tailwind classes directly on the root and slot elements. No adapter, no plugin, no CSS variable conflicts.

PrimeVue 4 has an unstyled mode, but using it requires configuring a passthrough API or a Tailwind preset (`tailwindcss-primeui`). Every styled component's internal DOM must be configured to accept Tailwind classes through the passthrough system — workable, but significant configuration overhead and a non-trivial learning curve.

**Winner: Reka UI**

### Bundle size

Reka UI ships logic and state only. No bundled CSS, no default themes. What you install is what gets shipped.

PrimeVue even with tree-shaking carries theme tokens and component styles by default. In unstyled mode that overhead decreases, but the passthrough API itself adds weight.

For a tool that will be vendored into a Rails gem (issue #35), a leaner default bundle is a significant advantage.

**Winner: Reka UI**

### API ergonomics

Reka UI uses a composable slot model consistent with Radix:

```vue
<DialogRoot v-model:open="open">
  <DialogTrigger as-child>
    <Button>Open</Button>
  </DialogTrigger>
  <DialogPortal>
    <DialogOverlay class="fixed inset-0 bg-black/50" />
    <DialogContent class="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white p-6 rounded">
      <DialogTitle>Title</DialogTitle>
      <slot />
    </DialogContent>
  </DialogPortal>
</DialogRoot>
```

This is more verbose than PrimeVue's `<Dialog v-model:visible="open">`, but each part is individually composable and styleable without fighting the library. The verbosity is acceptable for a project that values control and accessibility.

PrimeVue's API is more concise for standard use cases, but its unstyled mode erodes that advantage — you end up writing equivalent amounts of configuration either way.

**Winner: Reka UI (slight edge; PrimeVue is fine ergonomically)**

---

## Decision: Reka UI

Reka UI is the better fit for this project:

1. **Tailwind 4 native** — no integration layer, no CSS conflicts to debug
2. **A11y from the ground up** — satisfies issue #30 without extra effort
3. **Leaner bundle** — important for the eventual gem distribution (issue #35)
4. **Vue 3 idioms** — composable slots, no magic props
5. **Strong ecosystem** — shadcn-vue and Nuxt UI validate the model

PrimeVue would be the better choice if we needed rapid access to 90+ pre-built components (data tables, date pickers, virtual scroll) and were not prioritising bundle size. That is not this project.

---

## Installation

```bash
npm install reka-ui
```

No additional configuration is required. Import primitives directly:

```ts
import { DialogRoot, DialogTrigger, DialogContent } from 'reka-ui'
```

---

## Open questions

None. The decision is clear and no further spike is needed.
