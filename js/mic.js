// The microphone, brought down to what speech needs: 16,000 values a second, 16 bit, in pieces of a tenth of a second
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.pos = 0; this.sum = 0; this.n = 0; this.out = new Int16Array(1600); this.i = 0; this.on = false; this.port.onmessage = (e) => { const was = this.on; this.on = e.data; if (was && !this.on) { this.flush(); this.port.postMessage('end'); } }; }
  flush() { if (!this.i) return; const b = this.out.slice(0, this.i).buffer; this.i = 0; this.port.postMessage(b, [b]); }
  process([input]) { const x = input[0]; if (x && this.on) for (let j = 0; j < x.length; j++) { this.sum += x[j]; this.n++; if (++this.pos >= this.step) { this.pos -= this.step; const v = Math.max(-1, Math.min(1, this.sum / this.n)); this.out[this.i++] = v * 32767; this.sum = this.n = 0; if (this.i === 1600) this.flush(); } } return true; }
}
registerProcessor('mic', Mic);
