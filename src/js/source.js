/* Text Motion Studio — последовательное декодирование исходного видео через Mediabunny (WebCodecs).
 * Кадры читаются подряд, без перемотки HTML-элемента: быстрее и точнее. Поворот из метаданных применяется сам.
 * Если браузер или кодек не поддерживают — экспорт идёт через перемотку (медленнее, но работает). */
import { Input, BlobSource, CanvasSink, MP4, QTFF } from 'mediabunny';

const TMS = (window.TMS = window.TMS || {});

class SourceReader {
  constructor(input, sink) {
    this.input = input;
    this.it = sink.canvases(0)[Symbol.asyncIterator]();
    this.cur = null; this.nxt = null; this.base = 0; this.started = false; this.ended = false;
  }

  async pull() {
    const r = await this.it.next();
    return r.done ? null : r.value;
  }

  // Канвас кадра для времени t (сек от первого кадра). Время должно только расти.
  async frameAt(t) {
    if (!this.started) {
      this.cur = await this.pull();
      if (!this.cur) throw new Error('В исходном видео нет кадров');
      this.nxt = await this.pull();
      this.base = this.cur.timestamp;
      this.started = true;
    }
    const tt = t + this.base;
    while (this.nxt && this.nxt.timestamp <= tt + 1e-6) {
      this.cur = this.nxt;
      this.nxt = await this.pull();
    }
    return this.cur.canvas;
  }

  close() {
    try { this.it.return && this.it.return(); } catch (e) { /* уже закрыт */ }
    try { this.input.dispose(); } catch (e) { /* уже закрыт */ }
  }
}

// { reader, codec, hevc } или { reason } — тогда экспорт пойдёт через перемотку
async function openSource(file) {
  const W = window;
  if (!W.VideoDecoder || !W.EncodedVideoChunk) return { reason: 'нет WebCodecs' };
  let input = null;
  try {
    input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF] });
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('в файле нет видеодорожки');
    if (!(await track.canDecode())) {
      const c = track.codec || 'неизвестный';
      throw new Error('кодек ' + c + ' не поддерживается декодером браузера');
    }
    const sink = new CanvasSink(track, { poolSize: 3 });
    return { reader: new SourceReader(input, sink), codec: track.codec, hevc: track.codec === 'hevc' };
  } catch (e) {
    if (input) { try { input.dispose(); } catch (x) { /* закрыт */ } }
    return { reason: e && e.message ? e.message : String(e) };
  }
}

TMS.source = { open: openSource, SourceReader };
