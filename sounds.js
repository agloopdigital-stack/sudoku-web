// ============================================================
//  SOUNDS — Web Audio API, no external files
// ============================================================

const SoundEngine = (() => {
    let ctx = null;
    let enabled = true;

    function getCtx() {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    function osc({ type = 'sine', freq, gain = 0.3, start = 0, duration = 0.15, rampTo, rampFreq } = {}) {
        const c = getCtx();
        const o = c.createOscillator();
        const g = c.createGain();
        o.connect(g);
        g.connect(c.destination);
        o.type = type;
        o.frequency.setValueAtTime(freq, c.currentTime + start);
        if (rampFreq !== undefined) o.frequency.exponentialRampToValueAtTime(rampFreq, c.currentTime + start + duration);
        g.gain.setValueAtTime(gain, c.currentTime + start);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + start + duration);
        o.start(c.currentTime + start);
        o.stop(c.currentTime + start + duration + 0.02);
    }

    function noise(duration = 0.1, gain = 0.1) {
        const c = getCtx();
        const bufLen = c.sampleRate * duration;
        const buf = c.createBuffer(1, bufLen, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource();
        src.buffer = buf;
        const g = c.createGain();
        g.gain.setValueAtTime(gain, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
        src.connect(g);
        g.connect(c.destination);
        src.start();
        src.stop(c.currentTime + duration + 0.05);
    }

    const sounds = {
        select() {
            if (!enabled) return;
            osc({ type: 'sine', freq: 440, gain: 0.08, duration: 0.08 });
        },

        place() {
            if (!enabled) return;
            osc({ type: 'triangle', freq: 523, gain: 0.2, duration: 0.12 });
            osc({ type: 'triangle', freq: 659, gain: 0.15, duration: 0.1, start: 0.05 });
        },

        error() {
            if (!enabled) return;
            osc({ type: 'sawtooth', freq: 180, gain: 0.25, duration: 0.08 });
            osc({ type: 'sawtooth', freq: 150, gain: 0.2, duration: 0.1, start: 0.06 });
            noise(0.15, 0.07);
        },

        hint() {
            if (!enabled) return;
            [523, 659, 784, 1047].forEach((f, i) =>
                osc({ type: 'sine', freq: f, gain: 0.18, duration: 0.12, start: i * 0.08 })
            );
        },

        complete() {
            if (!enabled) return;
            // chord arpeggio
            [261, 329, 392, 523].forEach((f, i) =>
                osc({ type: 'triangle', freq: f, gain: 0.2, duration: 0.25, start: i * 0.07 })
            );
        },

        victory() {
            if (!enabled) return;
            const melody = [523, 659, 784, 1047, 784, 1047, 1319];
            melody.forEach((f, i) =>
                osc({ type: 'triangle', freq: f, gain: 0.25, duration: 0.18, start: i * 0.14 })
            );
            // harmonics
            [261, 329, 392].forEach((f, i) =>
                osc({ type: 'sine', freq: f, gain: 0.12, duration: 0.8, start: 0.9 + i * 0.06 })
            );
        },

        erase() {
            if (!enabled) return;
            osc({ type: 'triangle', freq: 300, gain: 0.12, duration: 0.08, rampFreq: 200 });
        },
    };

    return {
        ...sounds,
        toggle() { enabled = !enabled; return enabled; },
        isEnabled() { return enabled; },
    };
})();
