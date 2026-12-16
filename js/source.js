/* Text Motion Studio — последовательное декодирование исходного видео (WebCodecs).
 * Вместо перемотки HTML-элемента на каждый кадр кадры читаются подряд: это быстрее и точнее.
 * Если браузер или кодек не поддерживают — экспорт идёт через перемотку (медленнее, но работает). */
(function (root) {
  'use strict';
  const TMS = (root.TMS = root.TMS || {});
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  class SourceReader {
    constructor(file, tbl) {
      this.file = file;
      this.tbl = tbl;
      this.queue = [];
      this.lastOut = -Infinity;
      this.next = 0;
      this.err = null;
      this.flushed = false;
      this.closed = false;
      this.dec = new root.VideoDecoder({
        output: (frame) => {
          if (this.closed) { frame.close(); return; }
          this.queue.push(frame);
          if (frame.timestamp > this.lastOut) this.lastOut = frame.timestamp;
        },
        error: (e) => { this.err = e; }
      });
      this.dec.configure({ codec: tbl.codec, codedWidth: tbl.width, codedHeight: tbl.height, description: tbl.description });
      this.rotation = tbl.rotation;
      this.rot = null;
      if (this.rotation) {
        this.rot = root.document.createElement('canvas');
        const swap = this.rotation % 180 !== 0;
        this.rot.width = swap ? tbl.height : tbl.width;
        this.rot.height = swap ? tbl.width : tbl.height;
      }
    }

    // кадр для времени t (сек от первого кадра); возвращает VideoFrame или canvas с учётом поворота
    // убирает кадры, которые уже не понадобятся (оставляет последний кадр <= tu)
    trim(tu) {
      while (this.queue.length > 1 && this.queue[1].timestamp <= tu) this.queue.shift().close();
    }

    async frameAt(t) {
      const tu = t * 1e6;
      const n = this.tbl.samples.length;
      while (this.lastOut < tu && this.next < n && !this.err) {
        this.trim(tu);
        while (this.dec.decodeQueueSize > 8 && !this.err) await sleep(1);
        const s = this.tbl.samples[this.next++];
        const data = await this.file.slice(s.off, s.off + s.size).arrayBuffer();
        this.dec.decode(new root.EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: s.pts, duration: s.dur, data }));
      }
      if (this.next >= n && !this.flushed) { this.flushed = true; await this.dec.flush(); }
      if (this.err) throw this.err;
      this.trim(tu);
      const frame = this.queue[0];
      if (!frame) throw new Error('декодер не вернул кадр');
      if (!this.rot) return frame;
      const ctx = this.rot.getContext('2d');
      const w = this.tbl.width, h = this.tbl.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.rot.width, this.rot.height);
      ctx.translate(this.rot.width / 2, this.rot.height / 2);
      ctx.rotate(this.rotation * Math.PI / 180);
      ctx.drawImage(frame, -w / 2, -h / 2, w, h);
      return this.rot;
    }

    close() {
      this.closed = true;
      for (const f of this.queue) { try { f.close(); } catch (e) { /* уже закрыт */ } }
      this.queue = [];
      try { this.dec.close(); } catch (e) { /* уже закрыт */ }
    }
  }

  // null — если последовательное декодирование недоступно (тогда экспорт пойдёт через перемотку)
  async function openSource(file) {
    if (!root.VideoDecoder || !root.EncodedVideoChunk || !TMS.mp4 || !TMS.mp4.readVideoTable) return { reason: 'нет WebCodecs' };
    let tbl;
    try { tbl = await TMS.mp4.readVideoTable(file); }
    catch (e) { return { reason: e.message }; }
    const cfg = { codec: tbl.codec, codedWidth: tbl.width, codedHeight: tbl.height, description: tbl.description };
    try {
      const sup = await root.VideoDecoder.isConfigSupported(cfg);
      if (!sup.supported) return { reason: 'кодек ' + tbl.codec + ' не поддерживается декодером браузера' };
    } catch (e) { return { reason: e.message }; }
    return { reader: new SourceReader(file, tbl), codec: tbl.codec, hevc: tbl.isHevc };
  }

  TMS.source = { open: openSource, SourceReader };
})(window);
