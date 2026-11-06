// Tiếng nhảy trong phòng, tổng hợp bằng Web Audio (không cần tệp âm thanh): tiếng bật nhún lò xo cao
// dần theo sức nhảy, và tiếng kính vỡ khi siêu nhảy đâm thủng màn hình. Chỉ biết phát tiếng, không biết
// ai nhảy hay ai được nghe; việc đó do cảnh quyết.

const MASTER_VOLUME = 0.5;
const HOP_SECONDS = 0.22;
const HOP_BASE_HZ = 180;
const HOP_PEAK_HZ_MIN = 420;
const HOP_PEAK_HZ_MAX = 900;
// Cỡ cú nhảy cảnh báo (cùng thang với bụi tung): nhảy thấp nhất chừng 0.7, cao nhất chừng 1.6.
const HOP_SIZE_LOW = 0.7;
const HOP_SIZE_HIGH = 1.6;
const SHATTER_SECONDS = 1.4;
const SHARD_COUNT = 14;

export class JumpSounds {
    private context: AudioContext | null = null;
    private master: GainNode | null = null;
    private noise: AudioBuffer | null = null;

    // Bật lên: nhảy càng cao tiếng càng vút cao.
    hop(size: number): void {
        const output = this.output();
        if (!output) return;
        const { context, master } = output;
        const start = context.currentTime;
        const peakHz = HOP_PEAK_HZ_MIN + (HOP_PEAK_HZ_MAX - HOP_PEAK_HZ_MIN) * Math.min(Math.max((size - HOP_SIZE_LOW) / (HOP_SIZE_HIGH - HOP_SIZE_LOW), 0), 1);

        const oscillator = context.createOscillator();
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(HOP_BASE_HZ, start);
        oscillator.frequency.exponentialRampToValueAtTime(peakHz, start + HOP_SECONDS * 0.6);
        const envelope = this.envelope(context, start, 0.35, HOP_SECONDS);
        oscillator.connect(envelope).connect(master);
        oscillator.start(start);
        oscillator.stop(start + HOP_SECONDS);
    }

    // Màn hình vỡ: tiếng va mạnh, rồi tiếng kính rào rào và những mảnh vụn leng keng rơi xuống.
    shatter(): void {
        const output = this.output();
        if (!output) return;
        const { context, master } = output;
        const start = context.currentTime;

        const impactFilter = context.createBiquadFilter();
        impactFilter.type = 'lowpass';
        impactFilter.frequency.value = 400;
        this.noiseBurst(context, start, 0.25).connect(impactFilter).connect(this.envelope(context, start, 0.9, 0.25)).connect(master);

        const glassFilter = context.createBiquadFilter();
        glassFilter.type = 'highpass';
        glassFilter.frequency.value = 2500;
        this.noiseBurst(context, start, SHATTER_SECONDS * 0.6).connect(glassFilter).connect(this.envelope(context, start, 0.6, SHATTER_SECONDS * 0.6)).connect(master);

        for (let index = 0; index < SHARD_COUNT; index++) {
            const shardAt = start + 0.03 + Math.random() * SHATTER_SECONDS * 0.6;
            const shardSeconds = 0.08 + Math.random() * 0.25;
            const shard = context.createOscillator();
            shard.type = 'sine';
            shard.frequency.value = 2200 + Math.random() * 4800;
            shard.connect(this.envelope(context, shardAt, 0.08 + Math.random() * 0.12, shardSeconds)).connect(master);
            shard.start(shardAt);
            shard.stop(shardAt + shardSeconds);
        }
    }

    dispose(): void {
        void this.context?.close().catch(() => undefined);
        this.context = null;
        this.master = null;
        this.noise = null;
    }

    private output(): { context: AudioContext; master: GainNode } | null {
        if (!this.context) {
            const AudioContextClass = typeof window === 'undefined' ? undefined : window.AudioContext;
            if (!AudioContextClass) return null;
            this.context = new AudioContextClass();
            this.master = this.context.createGain();
            this.master.gain.value = MASTER_VOLUME;
            this.master.connect(this.context.destination);
        }
        if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
        return this.master ? { context: this.context, master: this.master } : null;
    }

    // Tắt dần theo hàm mũ từ mức `peak`: âm nghe tự nhiên, không bị bụp ở cuối.
    private envelope(context: AudioContext, start: number, peak: number, seconds: number): GainNode {
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
        return gain;
    }

    private noiseBurst(context: AudioContext, start: number, seconds: number): AudioBufferSourceNode {
        if (!this.noise) {
            this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * SHATTER_SECONDS), context.sampleRate);
            const samples = this.noise.getChannelData(0);
            for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
        }
        const source = context.createBufferSource();
        source.buffer = this.noise;
        source.start(start);
        source.stop(start + seconds);
        return source;
    }
}
