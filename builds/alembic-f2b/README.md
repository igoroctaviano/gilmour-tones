# Alembic F2b preamp

DIY schematic and layout for the Alembic F2b tube preamp — a dual-channel bass/guitar preamp based on the classic Fender tone stack.

![Alembic F2b Simulation Schematic](Alembic-F2b.png)

**Input:** 12VDC @ ~310mA (~150mA used for 12AX7/ECC83 heater)

## Circuit Details

<details>
<summary><strong>Expand circuit breakdown</strong></summary>

**True Bypass**

True bypass using `SW1` footswitch. R200 and C200 smooth the switch.

**Grid-Stopper**

`R5` is the grid-stopper along with `C0` (Miller capacitance). R5+C0 forms a low-pass filter attenuating frequencies >34kHz.

**Gain Stages**

- First stage: `R1`, `C1`, `R3`, `C3`
- Second stage: `R2`, `C2`, `R4`, `C9` — can saturate when Gain pot is at maximum

**Tone Stack (Fender-style)**

- Components: `C5`, `C6`, `C7`, `Bass`, `Midrange`, `Treble`
- `C8` used as bright mod
- `Sweep` moves mid frequencies (also affects bass/treble behavior) — default 0% (100kΩ)

**Impedance Adaptor**

- **Input:** `R200` = input impedance for instrument; `R7` = grid leak
- **Output:** `R9` and `R10` divide HT voltage by 2; AC signal from `C9` oscillates around 110VDC. `Q1` acts as cathode follower (no amplification, low impedance output)

**Heater Filtering**

`C100`, `L1`, `C101` filter voltage/current to minimize heater hum. Optional if using a high-quality power supply.

</details>

## VPump Voltage Converter

The TT VPump generates 90–220VDC from a 12VDC input — ideal HV supply for tube stompboxes and preamps without additional transformers.

| Spec | Value |
|------|-------|
| **Input** | 12VDC @ min 4VA |
| **Output** | 90–220VDC (adjustable) |
| **Max current** | 15mA @ 220VDC |

📄 **Layout:** [vpump_layout_v1_6.pdf](vpump_layout_v1_6.pdf)

<sub>Source: [Tube Town — TT VPump](https://www.tube-town.net/ttstore/tt-vpump-voltage-converter.html)</sub>

## Downloads

| File | Description |
|------|-------------|
| [Alembic_F2b_bass_preamp_schema.pdf](Alembic_F2b_bass_preamp_schema.pdf) | Full schematic |
| [Alembic_F2b_bass_preamp_layout.pdf](Alembic_F2b_bass_preamp_layout.pdf) | PCB layout |
| [F2B_manual.pdf](F2B_manual.pdf) | Original F2B manual |

## Resources

- [Valve Wizard](http://www.valvewizard.co.uk/index.html) — tube amp design
- [Amp Books Calculators](https://www.ampbooks.com/mobile/amplifier-calculators) — cathode capacitor, etc.
- [Guitar Science Tonestack Calculator](http://www.guitarscience.net/tsc/info.htm)

<sub>Inspired by: [the7line — Alembic F2b](https://the7line.clan.su/publ/diystompbox/alembic_f2b/2-1-0-58), [the7line — Bass Tube Preamp](https://the7line.clan.su/publ/diystompbox/bass_tube_preamp_alembik_bassman/2-1-0-38)</sub>
