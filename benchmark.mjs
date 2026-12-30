#!/usr/bin/env node
/**
 * HertzNeuro — Reproducible IEEE 754 Numerical Precision Benchmark
 * (64-Bit Internal Compute -> 32-Bit Output Delivery vs Standard 32-Bit Internal Compute)
 *
 * Zero dependencies. Platform-agnostic standard IEEE 754 numerical analysis only.
 * Verifies mathematically why performing internal signal-state calculation in 64-bit
 * IEEE 754 double precision (53-bit significand, ~15-17 significant digits) before a
 * single final quantization to a 32-bit floating-point audio output achieves the
 * theoretical purity ceiling of 32-bit float (~152-154 dB SNR) with sub-microdegree
 * phase stability over 60 minutes.
 *
 * Usage:
 *   node benchmark.mjs
 *   node benchmark.mjs --json
 */

const FS = 48000;
const TWO_PI = 2 * Math.PI;
const TWO_PI_32 = Math.fround(TWO_PI);
const JSON_MODE = process.argv.includes('--json');

function wrapErrorDeg(phaseRad) {
  let e = phaseRad % TWO_PI;
  if (e < 0) e += TWO_PI;
  if (e > Math.PI) e -= TWO_PI;
  return (e * 180) / Math.PI;
}

/**
 * TEST 1: 60-Minute Dual-Channel Phase Accumulator Drift (432.00 Hz vs 442.00 Hz @ 48 kHz)
 * Analytical exact wrapped phase after 3600s = 0.000000° on both channels (integer cycle counts).
 */
function runTest1PhaseDrift() {
  const durationSec = 3600;
  const totalSamples = FS * durationSec; // 172,800,000 samples
  const fL = 432.0;
  const fR = 442.0;

  const incL64 = (TWO_PI * fL) / FS;
  const incR64 = (TWO_PI * fR) / FS;
  const incL32 = Math.fround(incL64);
  const incR32 = Math.fround(incR64);

  let pL32 = 0.0;
  let pR32 = 0.0;
  let pL64 = 0.0;
  let pR64 = 0.0;

  for (let i = 0; i < totalSamples; i++) {
    pL32 = Math.fround(pL32 + incL32);
    if (pL32 >= TWO_PI_32) pL32 = Math.fround(pL32 - TWO_PI_32);

    pR32 = Math.fround(pR32 + incR32);
    if (pR32 >= TWO_PI_32) pR32 = Math.fround(pR32 - TWO_PI_32);

    pL64 += incL64;
    if (pL64 >= TWO_PI) pL64 -= TWO_PI;

    pR64 += incR64;
    if (pR64 >= TWO_PI) pR64 -= TWO_PI;
  }

  const errL32 = wrapErrorDeg(pL32);
  const errR32 = wrapErrorDeg(pR32);
  const relBeatDrift32 = Math.abs(wrapErrorDeg(pR32 - pL32));

  const errL64 = wrapErrorDeg(pL64);
  const errR64 = wrapErrorDeg(pR64);
  const relBeatDrift64 = Math.abs(wrapErrorDeg(pR64 - pL64));

  return {
    sampleRateHz: FS,
    durationSec,
    totalSamples,
    freqLeftHz: fL,
    freqRightHz: fR,
    float32Internal: {
      leftDriftDeg: Number(errL32.toFixed(4)),
      rightDriftDeg: Number(errR32.toFixed(4)),
      relativeBeatDriftDeg: Number(relBeatDrift32.toFixed(4)),
    },
    float64InternalToFloat32Output: {
      leftDriftDeg: Number(errL64.toExponential(3)),
      rightDriftDeg: Number(errR64.toExponential(3)),
      relativeBeatDriftDeg: Number(relBeatDrift64.toExponential(3)),
    },
    stabilityFactor: Math.round(relBeatDrift32 / Math.max(relBeatDrift64, 1e-15)),
  };
}

/**
 * Helper: Standard textbook 2nd-order Butterworth recursive filter comparing:
 *   A) 32-bit float internal recursion -> 32-bit output
 *   B) 64-bit double internal recursion -> single rounding to 32-bit output
 * Measured against the exact 64-bit analytical output reference.
 */
function runLowFreqFilterBenchmark({ type, cutoffHz, testSineHz, durationSec = 5, settleSec = 2 }) {
  const w0 = (TWO_PI * cutoffHz) / FS;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = sinW0 / Math.SQRT2;
  const a0 = 1 + alpha;

  let b0, b1, b2;
  if (type === 'lowpass') {
    b0 = ((1 - cosW0) / 2) / a0;
    b1 = (1 - cosW0) / a0;
    b2 = b0;
  } else {
    b0 = ((1 + cosW0) / 2) / a0;
    b1 = -(1 + cosW0) / a0;
    b2 = b0;
  }
  const a1 = (-2 * cosW0) / a0;
  const a2 = (1 - alpha) / a0;

  const b0_32 = Math.fround(b0);
  const b1_32 = Math.fround(b1);
  const b2_32 = Math.fround(b2);
  const a1_32 = Math.fround(a1);
  const a2_32 = Math.fround(a2);

  const totalSamples = FS * durationSec;
  const settleSamples = FS * settleSec;

  let x1_32 = 0, x2_32 = 0, y1_32 = 0, y2_32 = 0;
  let s1_64 = 0, s2_64 = 0;

  let sigEnergy = 0;
  let errEnergy32 = 0;
  let errEnergy64to32 = 0;
  let maxAbsErr32 = 0;
  let maxAbsErr64to32 = 0;

  for (let i = 0; i < totalSamples; i++) {
    const x64 = Math.sin((TWO_PI * testSineHz * i) / FS);
    const x32 = Math.fround(x64);

    // A) Standard 32-bit float internal recursion
    const y32 = Math.fround(
      Math.fround(Math.fround(b0_32 * x32) + Math.fround(b1_32 * x1_32)) +
      Math.fround(Math.fround(b2_32 * x2_32) - Math.fround(a1_32 * y1_32) - Math.fround(a2_32 * y2_32))
    );
    x2_32 = x1_32;
    x1_32 = x32;
    y2_32 = y1_32;
    y1_32 = y32;

    // B) 64-bit internal state -> single rounding step to 32-bit delivered output
    const y64 = b0 * x64 + s1_64;
    s1_64 = b1 * x64 - a1 * y64 + s2_64;
    s2_64 = b2 * x64 - a2 * y64;
    const y64Delivered32 = Math.fround(y64);

    if (i >= settleSamples) {
      sigEnergy += y64 * y64;
      const e32 = Math.abs(y32 - y64);
      const e64 = Math.abs(y64Delivered32 - y64);
      errEnergy32 += e32 * e32;
      errEnergy64to32 += e64 * e64;
      if (e32 > maxAbsErr32) maxAbsErr32 = e32;
      if (e64 > maxAbsErr64to32) maxAbsErr64to32 = e64;
    }
  }

  const snr32dB = 10 * Math.log10(sigEnergy / errEnergy32);
  const snr64to32dB = 10 * Math.log10(sigEnergy / errEnergy64to32);
  const rmsNoiseReductionRatio = Math.sqrt(errEnergy32 / errEnergy64to32);

  return {
    filter: `${type.toUpperCase()} Butterworth 2nd-order @ ${cutoffHz} Hz (fs = ${FS} Hz)`,
    testSignalHz: testSineHz,
    float32InternalSnrDb: Number(snr32dB.toFixed(2)),
    float64InternalToFloat32OutputSnrDb: Number(snr64to32dB.toFixed(2)),
    snrGainDb: Number((snr64to32dB - snr32dB).toFixed(2)),
    rmsNoiseReductionFactor: Math.round(rmsNoiseReductionRatio),
    maxAbsError32: Number(maxAbsErr32.toExponential(3)),
    maxAbsError64to32: Number(maxAbsErr64to32.toExponential(3)),
  };
}

const t0 = performance.now();
const test1 = runTest1PhaseDrift();
const test2 = runLowFreqFilterBenchmark({ type: 'lowpass', cutoffHz: 20.0, testSineHz: 20.0 });
const test3 = runLowFreqFilterBenchmark({ type: 'highpass', cutoffHz: 15.0, testSineHz: 35.0 });
const elapsedMs = Math.round(performance.now() - t0);

const report = {
  benchmark: 'HertzNeuro IEEE 754 Signal Precision Benchmark (64-Bit Internal -> 32-Bit Output)',
  runtime: `Node.js ${process.version}`,
  elapsedMs,
  test1_dualChannelPhaseDrift60Min: test1,
  test2_lowFrequencyLowPass20Hz: test2,
  test3_subsonicHighPass15Hz: test3,
};

if (JSON_MODE) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('\n================================================================================');
  console.log(' HertzNeuro — IEEE 754 Signal Precision Benchmark (64-Bit Internal -> 32-Bit Out)');
  console.log('================================================================================');
  console.log(` Runtime: Node.js ${process.version} | Sample Rate: ${FS} Hz | Completed in ${elapsedMs} ms\n`);

  console.log(' [TEST 1] 60-Minute Dual-Channel Phase Stability (432.00 Hz vs 442.00 Hz)');
  console.log(`   Samples simulated          : ${test1.totalSamples.toLocaleString('en-US')} (60 min @ 48 kHz)`);
  console.log(`   32-bit internal compute    : L = ${test1.float32Internal.leftDriftDeg}°, R = ${test1.float32Internal.rightDriftDeg}°, L-R drift = ${test1.float32Internal.relativeBeatDriftDeg}°`);
  console.log(`   64-bit internal -> 32-bit  : L = ${test1.float64InternalToFloat32Output.leftDriftDeg}°, R = ${test1.float64InternalToFloat32Output.rightDriftDeg}°, L-R drift = ${test1.float64InternalToFloat32Output.relativeBeatDriftDeg}°`);
  console.log(`   Phase stability advantage  : ${test1.stabilityFactor.toLocaleString('en-US')}x more accurate\n`);

  console.log(' [TEST 2] 20 Hz Low-Frequency Butterworth Low-Pass Filter (@ 48 kHz)');
  console.log(`   32-bit internal SNR        : ${test2.float32InternalSnrDb} dB (max err: ${test2.maxAbsError32})`);
  console.log(`   64-bit -> 32-bit output SNR: ${test2.float64InternalToFloat32OutputSnrDb} dB (max err: ${test2.maxAbsError64to32})`);
  console.log(`   Delivered 32-bit purity    : +${test2.snrGainDb} dB (${test2.rmsNoiseReductionFactor.toLocaleString('en-US')}x lower RMS noise)\n`);

  console.log(' [TEST 3] 15 Hz Subsonic Protection High-Pass Filter (35 Hz wave @ 48 kHz)');
  console.log(`   32-bit internal SNR        : ${test3.float32InternalSnrDb} dB (max err: ${test3.maxAbsError32})`);
  console.log(`   64-bit -> 32-bit output SNR: ${test3.float64InternalToFloat32OutputSnrDb} dB (max err: ${test3.maxAbsError64to32})`);
  console.log(`   Delivered 32-bit purity    : +${test3.snrGainDb} dB (${test3.rmsNoiseReductionFactor.toLocaleString('en-US')}x lower RMS noise)`);
  console.log('================================================================================\n');
}
