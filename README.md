# Logic Gate & Circuit Simulator

A browser-only, mixed-signal circuit simulator: drag parts onto a canvas, wire them up and watch them work live.
Digital logic (gates, flip-flops, counters, memories…) and basic analog electronics (resistors, capacitors,
diodes, LEDs, transistors…) run together in one circuit. There is no backend: everything is saved in your browser.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # engine unit tests
npm run build    # production build in dist/
```

## Using it

- **Add parts:** drag from the left palette (or double-click a palette item). Use the search box to find parts.
- **Wire:** drag from one pin dot to another. Click a wire and press Delete to remove it.
- **Interact:** click toggle switches, DIP switches, keypads and SPST/SPDT switches. Hold push buttons. Drag a potentiometer’s wiper.
- **Edit values:** select a part to see its properties, live readings and pin states on the right. Number fields accept SI suffixes (`4.7k`, `100n`, `2M`).
- **Keys:** `R` rotate · `Del` delete · `Ctrl+C/V` copy/paste · `Ctrl+D` duplicate · `Ctrl+Z/Y` undo/redo · `Ctrl+A` select all · `Shift`+drag box-select.
- **Simulation:** play/pause, single step, reset, and a speed selector (1 µs/s … 10×) in the toolbar.
- **Truth table:** generates the table and minimized Boolean expressions (inputs are the Toggle Switches, outputs are the Logic LEDs).
- **Custom blocks:** place *Sub-circuit Pin* parts on the inputs/outputs, select everything, then click **Create sub-circuit**. The block appears in the palette under *Custom*.
- **Save/share:** autosaves to localStorage. Named projects are under the folder icon. Export/import `.circuit.json`, export PNG, or copy a share link (the whole circuit is compressed into the URL).

### Wire colours and current flow
Green = 1 · dark green = 0 · red = unknown (X) or conflict · blue = floating (Z) · amber/magenta = analog voltage (+/−).

Moving dots show **conventional current** (+ to −) on every wire of an analog net. Faster dots mean more current
(log scale, so both µA and A are visible). Toggle them with the ⚡ **Current** button. Select a wire to read its current.

## Parts

| Category | Parts |
|---|---|
| Inputs | Toggle switch, push button, clock, constant, DIP switch, hex keypad, random bit |
| Outputs | Logic LED, RGB LED, 7-segment, hex display, number display, 8×8 LED matrix, buzzer |
| Gates | AND, OR, NOT, NAND, NOR, XOR, XNOR (2–8 inputs), buffer, tri-state buffer |
| Flip-flops | SR latch, gated D latch, D, JK, T (rising or falling edge, PRE/CLR) |
| Combinational | Half/full adder, N-bit adder, comparator, MUX, DEMUX, decoder, encoder, priority encoder, BCD→7-seg |
| Sequential | Register, shift register (SIPO/PISO), up/down counter with modulo, ring/Johnson counter, RAM, ROM |
| Sources | DC voltage source, current source, function generator (sine/square/triangle/saw), ground, VCC rail |
| Passives | Resistor, potentiometer, capacitor, inductor, light bulb |
| Semiconductors | Diode, Zener, LED (it burns out above ~100 mA), NPN/PNP BJT (Ebers–Moll), N/P-MOSFET (square law) |
| Switches | SPST, SPDT, push switch (NO/NC), relay |
| Instruments | Voltmeter, ammeter, ohmmeter, 2-channel oscilloscope, 8-channel logic analyzer |
| Wiring | Junction, net label (tunnel), sub-circuit pin, text note |

## Architecture

```
src/
  engine/        simulation core (pure TypeScript, runs in a Web Worker)
    netlist.ts     pins -> nets (union-find), flattens sub-circuits, tunnels, ground
    engine.ts      event-driven digital settle (0/1/X/Z) + mixed-signal loop
    analog.ts      Modified Nodal Analysis, Newton–Raphson, SPICE-style junction limiting
    currents.ts    per-wire currents from terminal currents + KCL over a spanning tree of each net
    lu.ts          dense LU solver with partial pivoting
    worker.ts      runs the engine off the UI thread, streams snapshots (~30 fps)
    truthTable.ts  truth-table enumeration + Quine–McCluskey minimisation
  library/       every component: pins, properties, digital evaluate() and/or analog stamp()
  store/         Zustand stores: circuit (undo/redo, persistence, projects), simulation bridge
  ui/            React Flow canvas, SVG part symbols, palette, properties panel, toolbar
  examples/      bundled example circuits
```

**Mixed-signal bridge:** a net is analog when any analog terminal touches it. A logic output that drives an analog net
is modelled as a 5 V / 0 V source with 25 Ω output resistance. A logic input on an analog net reads 1 above 2.5 V.
Each time step settles the digital part, solves the analog part, re-applies the thresholds, and repeats until stable.

### Adding a component
Add a `ComponentDef` to one of the files in `src/library/` (see `helpers.ts → chip()` for digital blocks), then add
a symbol in `src/ui/symbols.tsx` if the generic chip drawing is not enough.
