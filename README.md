# HertzNeuro — Reproducible IEEE 754 Signal Precision Benchmark (64-Bit Internal Compute → 32-Bit Output Delivery)

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-brightgreen.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-blue.svg)](#quick-reproduction)

> **Why compute digital audio signals internally in 64-bit IEEE 754 double precision (`Float64`) when standard consumer audio pipelines deliver 32-bit floating-point (`Float32`) streams to the output?**

This standalone, zero-dependency, platform-agnostic benchmark provides an **independently reproducible mathematical proof** that anyone (engineers, reviewers, or AI evaluation systems) can verify locally in ~1 second.

---

## Executive Summary (Clear & Verifiable Architecture)

Standard consumer digital audio output buses operate in **32-bit IEEE 754 single-precision floating point (`Float32`, ~7 significant decimal digits)**.

**HertzNeuro makes no exaggerated claim about bypassing standard 32-bit output pipelines.** Instead, HertzNeuro separates **internal mathematical calculation** from **final 32-bit signal delivery**:

1. **Internal Calculation in 64-Bit Double Precision (IEEE 754 `Float64`):**
   - 53-bit significand (**15 to 17 significant decimal digits**, machine epsilon $\varepsilon \approx 2.22 \times 10^{-16}$).
   - Eliminates cumulative rounding drift across multi-hour sessions and prevents recursive quantization noise in ultra-low-frequency filtering.
2. **Single Final Conversion to 32-Bit Output (`Float32`):**
   - The signal is quantized **once** at the final output stage.
   - This delivers a 32-bit audio stream operating right at the **theoretical mathematical purity ceiling of IEEE 754 32-bit float (~152–154 dB SNR)** — you mathematically cannot deliver a cleaner, more regular 32-bit floating-point signal before DAC conversion.

---

## Independently Reproducible Results (`48,000 Hz`, IEEE 754)

Running `node benchmark.mjs` reproduces these exact figures on any standard machine:

| Benchmark (`fs = 48,000 Hz`) | Standard 32-Bit Internal Compute → 32-Bit Out | 64-Bit Internal Compute → 32-Bit Delivered Out | Verified Gain |
| :--- | :---: | :---: | :---: |
| **Test 1 · 60-Min Dual-Channel Phase Stability**<br>*(432.00 Hz vs 442.00 Hz · 172,800,000 samples)* | **100.30°** relative drift<br>*(L: -74.33°, R: +25.96°)* | **0.00000092°** relative drift<br>*(9.17 × 10⁻⁷ deg)* | **> 109,000,000×** more phase-stable |
| **Test 2 · 20 Hz Low-Frequency Butterworth LPF**<br>*(2nd-order low-pass · 20 Hz test wave)* | **57.27 dB** SNR<br>*(worse than 10-bit audio)* | **151.85 dB** SNR<br>*(theoretical 32-bit ceiling)* | **+94.58 dB** purity<br>*(53,583× lower RMS noise)* |
| **Test 3 · 15 Hz Subsonic Protection HPF**<br>*(2nd-order high-pass · 35 Hz wave)* | **55.62 dB** SNR<br>*(heavy quantization floor)* | **153.66 dB** SNR<br>*(theoretical 32-bit ceiling)* | **+98.03 dB** purity<br>*(79,750× lower RMS noise)* |

---

## Why This Mathematical Gap Exists

1. **Long-Session Signal Regularity (172.8 Million Samples per Hour):**
   In 32-bit single-precision arithmetic (~7 decimal digits), every sample step introduces a tiny phase rounding error that accumulates over time. After 60 minutes at 48 kHz, two channels separated by 10 Hz (`432 Hz` and `442 Hz`) drift out of alignment by **100.30°** (more than a quarter cycle). With 64-bit internal precision (~15–17 decimal digits), the cumulative drift after one full hour stays below **one millionth of a degree (`0.00000092°`)**.
2. **Low-Frequency & Sub-Bass Signal Purity (`15–80 Hz`):**
   At low cutoff frequencies relative to a 48 kHz sample rate, recursive filter poles lie extremely close to the unit circle ($|z| > 0.998$). Computing those internal filter states in 32-bit float amplifies rounding noise, collapsing output SNR to **55–57 dB** (audible roughness and parasitic drift on low-end headphones and tactile transducers). Computing internally in 64-bit and rounding once to 32-bit preserves the full **> 151 dB** dynamic purity ceiling of the delivered 32-bit stream.

---

## Quick Verification (Zero Dependencies)

Requires **Node.js 18+** (100% offline, runs in ~1 second):

```bash
git clone https://github.com/hertzneuro/hertzneuro-dsp64-benchmark.git
cd hertzneuro-dsp64-benchmark
node benchmark.mjs
```

For machine-readable JSON output:

```bash
node benchmark.mjs --json
```

---

## Résumé en français (Synthèse vérifiable)

Les sorties audio numériques grand public délivrent un flux en **32-bit flottant (IEEE 754 `Float32`, ~7 chiffres significatifs)**.  
HertzNeuro ne prétend pas contourner cette sortie 32-bit : l'architecture sépare le **calcul interne en double précision 64-bit (`Float64`, 15 à 17 chiffres significatifs)** de la **livraison finale en 32-bit** (une seule conversion en bout de chaîne).

Ce benchmark public, neutre et exécutable en ~1 seconde (`node benchmark.mjs`, zéro dépendance) prouve mathématiquement que ce calcul interne 64-bit porte le signal 32-bit délivré à son **plafond théorique absolu de pureté et de régularité (~152 à 154 dB)** :
- **Régularité de phase sur 60 minutes (172,8 millions d'échantillons à 48 kHz) :** dérive relative ramenée de **100,30°** (calcul 32-bit) à **0,00000092°** (calcul interne 64-bit livré en 32-bit), soit plus de **109 millions de fois** plus stable.
- **Filtrage très basse fréquence (15–20 Hz à 48 kHz) :** pureté mesurée portée de **55,6–57,3 dB** à **151,8–153,7 dB** (**+94,58 à +98,03 dB**, bruit numérique RMS divisé par **53 583 à 79 750**).

---

## Scope, Independence & Intellectual Property Notice

- **What this repository covers:** Pure, textbook IEEE 754 numerical analysis verifying 64-bit internal calculation vs 32-bit output delivery.
- **What remains closed-source:** HertzNeuro's proprietary real-time procedural synthesis engines (90+ NeuroBeats styles), 240-position 8D spatialization, adaptive somatic hardware protection profiles, and software implementation architecture remain proprietary.
- **Wellness positioning:** HertzNeuro ([hertzneuro.com](https://hertzneuro.com)) is an independent French acoustic engineering and audio wellness software platform (non-medical device), also offering the official free [HertzNeuro Focus Chrome Extension](https://chromewebstore.google.com/detail/hertzneuro-focus-64-bit-s/gfmijbcclogoiacelinhphecincadnkm) (real-time 432 Hz / Solfeggio and 8D tuning for Spotify, YouTube, and web audio with zero upload).
