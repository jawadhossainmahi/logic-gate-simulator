# Logic Gate & Circuit Simulator

A mixed-signal circuit simulator that runs entirely in your browser. Drag parts onto a canvas, wire them together
and watch the circuit work live. Digital logic (gates, flip-flops, counters, memory) and basic analog electronics
(resistors, capacitors, LEDs, transistors) run **together in the same circuit**, with live voltages, logic levels
and animated current flow on every wire.

There is no backend and no sign-up: everything runs and is saved in the browser.

![A logic clock switching an NPN transistor that drives an LED, with animated current flow](docs/screenshots/mixed-signal.png)

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [How to use it](#how-to-use-it)
- [Component library](#component-library)
- [How the simulation works](#how-the-simulation-works)
- [Project structure](#project-structure)
- [Adding a new component](#adding-a-new-component)
- [Tech stack](#tech-stack)
- [Known limitations](#known-limitations)

## Features

- **78 parts in 12 categories:** every common gate, flip-flops, adders, multiplexers, decoders, counters, shift
  registers, RAM/ROM, displays, power sources, passives, diodes, LEDs, BJTs, MOSFETs, switches, relays and instruments.
- **Real analog simulation:** Modified Nodal Analysis with Newton–Raphson for diodes and transistors, and transient
  simulation for capacitors and inductors.
- **Mixed-signal:** a logic gate can drive a resistor and LED, and an analog voltage can feed a gate input
  (a threshold of 2.5 V gives logic 1).
- **Live feedback:**
  - wires are coloured by logic level or voltage
  - moving dots show the direction and size of the current
  - the oscilloscope and logic analyzer draw waveforms live
  - meters show voltage, current and resistance
- **Four-state logic (0, 1, X, Z):** unconnected inputs, bus conflicts and tri-state buses are shown instead of hidden.
- **Truth table generator** with minimised Boolean expressions (Quine–McCluskey).
- **Custom blocks:** turn a group of parts into a reusable sub-circuit with its own pins.
- **Editor:** drag and drop, 90° rotation, multi-select, copy/paste, undo/redo, snap to grid, minimap, dark and light theme.
- **Saving and sharing:**
  - your work is saved automatically in the browser
  - named projects
  - `.circuit.json` import/export
  - PNG export
  - share links that contain the whole circuit
- **9 example circuits** to start from.

## Screenshots

| Digital: counter, hex display, logic analyzer | Analog: RC charging on the oscilloscope |
|---|---|
| ![Counter](docs/screenshots/digital-counter.png) | ![Oscilloscope](docs/screenshots/oscilloscope.png) |
| **Current flow through an LED and an ammeter** | **Truth table with simplified expressions** |
| ![Current flow](docs/screenshots/current-flow.png) | ![Truth table](docs/screenshots/truth-table.png) |

## Getting started

Requirements: [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/jawadhossainmahi/logic-gate-simulator.git
cd logic-gate-simulator
npm install
npm run dev        # open http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server with hot reload |
| `npm test` | Run the simulation engine tests (Vitest) |
| `npm run build` | Type-check and build a static site into `dist/` |
| `npm run preview` | Serve the production build locally |

The build is a plain static site, so `dist/` can be hosted on GitHub Pages, Netlify, Vercel or any web server.

## How to use it

### Building a circuit
1. **Add parts:** drag them from the palette on the left, or double-click a palette item. The search box matches
   names and keywords (for example "flip flop", "7447", "mosfet").
2. **Wire:** drag from one pin dot to another. A pin can have any number of wires.
3. **Edit:** select a part to change its properties in the right-hand panel. Number fields accept engineering
   suffixes: `4.7k`, `100n`, `2M`, `10u`.
4. **Interact:** click toggle switches, DIP switches, keypads and SPST/SPDT switches. Hold push buttons. Drag the
   wiper of a potentiometer.

### Keyboard shortcuts

| Key | Action |
|---|---|
| `R` | Rotate the selection by 90° |
| `Delete` / `Backspace` | Delete the selection |
| `Ctrl+C` / `Ctrl+V` | Copy / paste |
| `Ctrl+D` | Duplicate |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+A` | Select all |
| `Shift` + drag | Box select |

### Reading the circuit

| What you see | Meaning |
|---|---|
| Green wire | Logic 1 |
| Dark green wire | Logic 0 |
| Red wire | Unknown (X), or two outputs fighting |
| Blue wire | Floating (Z), nothing drives it |
| Amber wire (brighter = higher) | Positive analog voltage |
| Magenta wire | Negative analog voltage |
| Moving dots | Conventional current (+ to −). Faster dots mean more current (log scale) |

Select a part to see its live readings (voltage, current, power) and the state of every pin. Select a wire to see
its voltage and current. The ⚡ **Current** button turns the dots on or off.

### Simulation controls
The toolbar has **run/pause**, **single step**, **reset** (time 0, memories and capacitors cleared) and a **speed**
selector from 1 µs per second (to watch fast analog effects) up to 10× real time. A clock set to 1 Hz ticks once
per second at 1× speed.

### Truth tables
Open **Truth table**. Every Toggle Switch is an input and every Logic LED is an output, both sorted from top to
bottom (give them labels to name the columns). The table lists every input combination and a simplified
sum-of-products expression for each output.

### Custom blocks (sub-circuits)
1. Build the circuit and add **Sub-circuit Pin** parts (category *Wiring*) for its inputs and outputs.
   Set each pin's name, and *Left* for inputs or *Right* for outputs.
2. Select everything and click **Create sub-circuit** in the right-hand panel.
3. The block appears in the palette under **Custom** and can be used like any other part, including inside other blocks.

### Saving and sharing
- The current circuit is saved automatically in your browser.
- 💾 saves a named copy. The 📂 dialog lists, opens and deletes them.
- ⬇ / ⬆ export and import `.circuit.json` files (custom blocks are included).
- 🖼 exports the canvas as a PNG.
- 🔗 copies a link that contains the whole circuit, compressed, so others can open it without any server.

## Component library

| Category | Parts |
|---|---|
| **Inputs** | Toggle switch, push button, clock, constant 0/1, DIP switch, hex keypad, random bit |
| **Outputs** | Logic LED, RGB LED, 7-segment display, hex display, number display (signed/unsigned), 8×8 LED matrix, buzzer (plays sound) |
| **Gates** | AND, OR, NOT, NAND, NOR, XOR, XNOR (2–8 inputs), buffer, tri-state buffer |
| **Flip-flops** | SR latch, gated D latch, D, JK and T flip-flops (rising or falling edge, asynchronous PRE/CLR) |
| **Combinational** | Half adder, full adder, N-bit adder, magnitude comparator, multiplexer (2/4/8:1), demultiplexer, decoder (up to 4:16), encoder, priority encoder, BCD/hex to 7-segment decoder |
| **Sequential** | N-bit register, universal shift register (SIPO/PISO), up/down counter with modulo (e.g. decade counter), ring/Johnson counter, RAM, ROM (contents typed in hex) |
| **Sources** | DC voltage source, current source, function generator (sine, square, triangle, sawtooth), ground, supply rail |
| **Passives** | Resistor, potentiometer, capacitor, inductor, light bulb |
| **Semiconductors** | Diode, Zener diode, LED (6 colours, burns out above ~100 mA), NPN/PNP transistors, N/P-channel MOSFETs |
| **Switches** | SPST, SPDT, push switch (NO/NC), relay |
| **Instruments** | Voltmeter, ammeter, ohmmeter, 2-channel oscilloscope, 8-channel logic analyzer |
| **Wiring** | Junction, net label (tunnel), sub-circuit pin, text note |

## How the simulation works

The engine is plain TypeScript and runs in a **Web Worker**, so the editor stays smooth while it computes.
About 30 times per second it sends the UI a snapshot of every net's logic level and voltage, every wire's
current, and each part's display state.

1. **Netlist.** Pins joined by wires (and tunnels with the same label, and all ground symbols) are merged into
   *nets* with a union-find. Sub-circuits are flattened recursively. A net is *analog* when any analog terminal
   touches it, otherwise it is *digital*.
2. **Digital engine.** It is event driven and evaluates in waves: every part whose inputs changed is evaluated
   against the same snapshot of the nets, then all outputs are applied at once. Because of this, chains of
   flip-flops clocked together behave correctly (no races in shift registers). Values are 0, 1, X and Z. When two
   outputs drive one net with different values the net becomes X. Feedback that never settles is reported as an
   oscillation.
3. **Analog engine.** It uses **Modified Nodal Analysis** with a dense LU solver.
   - Capacitors and inductors use backward-Euler companion models.
   - Diodes, LEDs, BJTs (Ebers–Moll) and MOSFETs (square law) are solved with **Newton–Raphson**, using SPICE-style
     junction voltage limiting so the solve converges.
   - A tiny conductance from every node to ground keeps floating parts solvable.
4. **Mixed-signal bridge.** A logic output that drives an analog net acts as a 5 V / 0 V source with 25 Ω output
   resistance. A logic input on an analog net reads 1 above 2.5 V. Each time step settles the digital side, solves
   the analog side, re-applies the thresholds, and repeats until both sides agree.
5. **Wire currents.** The solver treats a net as one node, so it knows each pin's current but not the current in
   each wire.
   - Each pin's current is found by re-evaluating that part's equations at the solution.
   - Each wire is given a tiny resistance proportional to its routed length, like real copper, and Kirchhoff's laws
     are solved inside the net. In a tree of wires the result is exact and does not depend on the resistances.
   - In loops of wires the current divides like in a resistor network, so shorter paths carry more.
6. **Time step.** The step follows the fastest clock or source and the speed setting. If a circuit is too heavy
   for the chosen speed, the toolbar shows the real percentage achieved.

The engine is covered by unit tests in `src/engine/*.test.ts`, including:
- gate truth tables and flip-flop race tests
- an RC time constant within 1%
- diode forward voltage
- an LED driven by a logic gate through a transistor
- a MOSFET inverter
- sub-circuits
- wire currents (direction, parallel splits, loops)
- a performance check

## Project structure

```
src/
├── engine/                 simulation core (no React, runs in a Web Worker)
│   ├── types.ts              logic values, pins, component and circuit types
│   ├── netlist.ts            pins → nets, sub-circuit flattening, tunnels, ground
│   ├── engine.ts             digital settle + mixed-signal time stepping
│   ├── analog.ts             MNA solver, Newton–Raphson, terminal currents
│   ├── lu.ts                 LU decomposition with partial pivoting
│   ├── currents.ts           per-wire currents (KCL over each net's wire graph)
│   ├── geometry.ts           pin positions and rotation
│   ├── truthTable.ts         truth tables + Quine–McCluskey minimisation
│   ├── worker.ts             Web Worker loop and messages
│   └── *.test.ts             unit tests
├── library/                every component: pins, properties, behaviour
│   ├── helpers.ts            chip() builder for digital blocks, bus helpers
│   ├── gates.ts  io.ts  flipflops.ts  combinational.ts  sequential.ts
│   ├── analogParts.ts        sources, passives, semiconductors, switches
│   ├── instruments.ts        meters, oscilloscope, logic analyzer, wiring parts
│   └── index.ts              registry + custom sub-circuit definitions
├── store/
│   ├── circuitStore.ts       editor state, undo/redo, projects, persistence
│   └── simStore.ts           bridge to the worker, live simulation state
├── ui/                     React components
│   ├── Canvas.tsx            React Flow canvas, drag and drop, shortcuts
│   ├── PartNode.tsx          renders a part with rotated pins
│   ├── WireEdge.tsx          coloured wires + current animation
│   ├── symbols.tsx           SVG drawing of every part
│   ├── Palette.tsx  PropertiesPanel.tsx  Toolbar.tsx  TruthTable.tsx  ProjectsDialog.tsx
│   └── App.tsx
└── examples/               example circuits
```

## Adding a new component

A component is a single `ComponentDef` object. A digital block is a few lines with the `chip()` helper:

```ts
// src/library/combinational.ts
chip({
  type: 'majority',
  label: 'Majority Gate',
  category: 'Combinational',
  title: 'MAJ',
  description: 'Output is 1 when at least two inputs are 1.',
  inputs: () => ['a', 'b', 'c'],
  outputs: () => ['y'],
  evaluate: (ctx) => {
    const ones = ['a', 'b', 'c'].filter((p) => ctx.get(p) === 1).length;
    return { y: ones >= 2 ? 1 : 0 };
  },
}),
```

An analog part provides `analog.stamp()`, which adds its conductances, currents or voltage sources to the MNA
matrix (see `resistor` and `diode` in `src/library/analogParts.ts`). It appears in the palette automatically.
For a custom look, add a symbol to `src/ui/symbols.tsx`. Otherwise it is drawn as a generic chip.

## Tech stack

| Area | Choice |
|---|---|
| UI | React 19, TypeScript |
| Canvas, drag and drop, wiring | React Flow (`@xyflow/react`) |
| State and persistence | Zustand (+ `persist` → localStorage) |
| Styling and icons | Tailwind CSS 4, Lucide icons |
| Build and tests | Vite, Vitest |
| Sharing and export | lz-string (share links), html-to-image (PNG) |

## Known limitations

- Analog models are for teaching, not for SPICE-accurate design. For example, transistors have no capacitances
  and there is no temperature modelling.
- The analog solver uses dense matrices. It is fast for classroom-sized circuits (tens of nodes) but slows down
  for hundreds of analog nodes.
- Saved circuits live in your browser's local storage. Export important work to `.circuit.json`.
