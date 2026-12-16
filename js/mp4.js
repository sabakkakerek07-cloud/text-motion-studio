/* Text Motion Studio — минимальный MP4-мультиплексор для покадрового экспорта.
 * Видео: H.264 из WebCodecs. Звук: исходная AAC-дорожка копируется без перекодирования
 * (только для MP4/MOV с AAC, фрагментированные файлы не поддерживаются). */
(function (root) {
  'use strict';
  const TMS = (root.TMS = root.TMS || {});
  const enc = new TextEncoder();
  const ascii = (s) => enc.encode(s);
  const zero = (n) => new Uint8Array(n);
  const bytes = (...parts) => {
    const n = parts.reduce((a, b) => a + b.length, 0);
    const r = new Uint8Array(n);
    let p = 0;
    for (const b of parts) { r.set(b, p); p += b.length; }
    return r;
  };
  function num(n, k) {
    const r = new Uint8Array(k), v = new DataView(r.buffer);
    if (k === 2) v.setUint16(0, n);
    else if (k === 4) v.setUint32(0, n);
    else if (k === 8) v.setBigUint64(0, BigInt(n));
    return r;
  }
  const u16 = (n) => num(n, 2), u32 = (n) => num(n, 4), u64 = (n) => num(n, 8);
  function box(type, ...p) { const data = bytes(...p); return bytes(u32(data.length + 8), ascii(type), data); }
  function full(type, flags, ...p) { return box(type, u32(flags), ...p); }
  const ident = bytes(u32(65536), zero(4), zero(4), zero(4), u32(65536), zero(4), zero(4), zero(4), u32(0x40000000));
  const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const read32 = (b, o) => dv(b).getUint32(o);
  const read64 = (b, o) => Number(dv(b).getBigUint64(o));
  const typeAt = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

  function boxes(b, a = 0, end = b.length) {
    const arr = [];
    for (let i = a; i + 8 <= end;) {
      let n = read32(b, i), h = 8;
      if (n === 1) { if (i + 16 > end) throw new Error('Неверный MP4'); n = read64(b, i + 8); h = 16; }
      else if (n === 0) n = end - i;
      if (n < h || i + n > end) throw new Error('Неверная структура MP4');
      arr.push({ type: typeAt(b, i + 4), start: i, data: i + h, end: i + n });
      i += n;
    }
    return arr;
  }
  const child = (b, p, t) => boxes(b, p.data, p.end).find((x) => x.type === t);
  function must(b, p, t) { const r = child(b, p, t); if (!r) throw new Error('MP4: отсутствует ' + t); return r; }

  // Читает AAC-дорожку исходного файла. Возвращает null, если перенести звук нельзя (причина в reason).
  async function readSourceAudio(file) {
    try {
      let moov = null;
      for (let off = 0; off + 8 <= file.size;) {
        const hdr = new Uint8Array(await file.slice(off, off + 16).arrayBuffer());
        let n = read32(hdr, 0), h = 8;
        if (n === 1) { n = read64(hdr, 8); h = 16; }
        else if (n === 0) n = file.size - off;
        if (n < h || off + n > file.size) throw new Error('Не удалось прочитать контейнер');
        const typ = typeAt(hdr, 4);
        if (typ === 'moov') {
          if (n > 32 * 1024 * 1024) throw new Error('Слишком большой индекс видео');
          moov = new Uint8Array(await file.slice(off, off + n).arrayBuffer());
        }
        if (typ === 'moof') throw new Error('фрагментированный MP4');
        off += n;
      }
      if (!moov) throw new Error('нет индекса moov (не MP4/MOV)');
      const root0 = boxes(moov)[0];
      const mv = must(moov, root0, 'mvhd');
      const ts = read32(moov, mv.data + (moov[mv.data] === 1 ? 20 : 12));
      if (!ts) throw new Error('неверная шкала времени');
      const track = boxes(moov, root0.data, root0.end).find((t) => {
        if (t.type !== 'trak') return false;
        const m = child(moov, t, 'mdia'), hd = m && child(moov, m, 'hdlr');
        return hd && typeAt(moov, hd.data + 8) === 'soun';
      });
      if (!track) return { reason: 'в файле нет звуковой дорожки', none: true };
      const b = moov.slice(track.start, track.end);
      const tr = boxes(b)[0];
      const md = must(b, tr, 'mdia'), mi = must(b, md, 'minf'), st = must(b, mi, 'stbl'), sd = must(b, st, 'stsd');
      if (typeAt(b, sd.data + 12) !== 'mp4a') throw new Error('звук не AAC');
      const sz = must(b, st, 'stsz'), sc = must(b, st, 'stsc');
      const co = child(b, st, 'stco') || must(b, st, 'co64');
      const tk = must(b, tr, 'tkhd');
      const trackId = read32(b, tk.data + (b[tk.data] === 1 ? 20 : 12));
      const fixed = read32(b, sz.data + 4), count = read32(b, sz.data + 8);
      const chunksN = read32(b, co.data + 4), entries = read32(b, sc.data + 4);
      const is64 = co.type === 'co64';
      if (!chunksN || !entries || count > 10000000) throw new Error('не удалось прочитать индекс звука');
      const chunks = [];
      let si = 0, k = 0;
      for (let i = 0; i < chunksN; i++) {
        while (k + 1 < entries && read32(b, sc.data + 8 + (k + 1) * 12) <= i + 1) k++;
        const samples = read32(b, sc.data + 12 + k * 12);
        const at = co.data + 8 + i * (is64 ? 8 : 4);
        const off = is64 ? read64(b, at) : read32(b, at);
        let len = 0;
        if (si + samples > count) throw new Error('неверный индекс звука');
        for (let j = 0; j < samples; j++, si++) len += fixed || read32(b, sz.data + 12 + si * 4);
        if (off + len > file.size) throw new Error('неверный адрес звука');
        chunks.push({ blob: file.slice(off, off + len), at, len });
      }
      if (si !== count) throw new Error('неполный индекс звука');
      return { ts, chunks, trak: b, trackId, is64 };
    } catch (e) {
      return { reason: e.message, none: false };
    }
  }

  // ---------- таблица кадров видеодорожки (для последовательного декодирования) ----------
  async function findMoov(file) {
    for (let off = 0; off + 8 <= file.size;) {
      const hdr = new Uint8Array(await file.slice(off, off + 16).arrayBuffer());
      let n = read32(hdr, 0), h = 8;
      if (n === 1) { n = read64(hdr, 8); h = 16; }
      else if (n === 0) n = file.size - off;
      if (n < h || off + n > file.size) throw new Error('не удалось прочитать контейнер');
      const typ = typeAt(hdr, 4);
      if (typ === 'moov') {
        if (n > 64 * 1024 * 1024) throw new Error('слишком большой индекс видео');
        return new Uint8Array(await file.slice(off, off + n).arrayBuffer());
      }
      if (typ === 'moof') throw new Error('фрагментированный MP4');
      off += n;
    }
    throw new Error('нет индекса moov (не MP4/MOV)');
  }
  const hex2 = (n) => (n & 255).toString(16).padStart(2, '0');
  function hevcCodecString(c) {
    // hvcC: байт1 = profile_space(2)|tier(1)|profile_idc(5); байты2-5 = флаги совместимости; байт12 = level_idc
    const profileSpace = c[1] >> 6, tier = (c[1] >> 5) & 1, profileIdc = c[1] & 31;
    let compat = 0;
    for (let i = 0; i < 4; i++) compat = (compat << 8) | c[2 + i];
    let rev = 0;
    for (let i = 0; i < 32; i++) { rev = (rev << 1) | ((compat >>> i) & 1); }
    const space = profileSpace ? 'ABC'[profileSpace - 1] : '';
    const cons = Array.from(c.subarray(6, 12));
    while (cons.length && cons[cons.length - 1] === 0) cons.pop();
    const consStr = cons.length ? '.' + cons.map((b, i) => (i === 0 ? 'B' : '') + b.toString(16).toUpperCase()).join('.') : '';
    return `hvc1.${space}${profileIdc}.${(rev >>> 0).toString(16)}.${tier ? 'H' : 'L'}${c[12]}${consStr}`;
  }

  // Возвращает: codec, description (avcC/hvcC), width, height, rotation (0/90/180/270), samples [{off,size,pts,dur,key}] в µs
  async function readVideoTable(file) {
    const moov = await findMoov(file);
    const root0 = boxes(moov)[0];
    const trak = boxes(moov, root0.data, root0.end).find((t) => {
      if (t.type !== 'trak') return false;
      const m = child(moov, t, 'mdia'), hd = m && child(moov, m, 'hdlr');
      return hd && typeAt(moov, hd.data + 8) === 'vide';
    });
    if (!trak) throw new Error('нет видеодорожки');
    const mdia = must(moov, trak, 'mdia');
    const mdhd = must(moov, mdia, 'mdhd');
    const ts = read32(moov, mdhd.data + (moov[mdhd.data] === 1 ? 20 : 12));
    const stbl = must(moov, must(moov, mdia, 'minf'), 'stbl');
    const sd = must(moov, stbl, 'stsd');
    const entry = boxes(moov, sd.data + 8, sd.end)[0];
    if (!entry || !/^(avc1|avc3|hvc1|hev1)$/.test(entry.type)) throw new Error('видеокодек ' + (entry ? entry.type : '?') + ' не поддерживается покадровым экспортом');
    const width = (moov[entry.data + 24] << 8) | moov[entry.data + 25];
    const height = (moov[entry.data + 26] << 8) | moov[entry.data + 27];
    const cfg = boxes(moov, entry.data + 78, entry.end).find((x) => x.type === 'avcC' || x.type === 'hvcC');
    if (!cfg) throw new Error('нет параметров кодека (avcC/hvcC)');
    const payload = moov.slice(cfg.data, cfg.end);
    const isHevc = cfg.type === 'hvcC';
    const codec = isHevc ? hevcCodecString(payload) : `avc1.${hex2(payload[1])}${hex2(payload[2])}${hex2(payload[3])}`;

    // поворот из матрицы tkhd
    const tk = must(moov, trak, 'tkhd');
    const mo = tk.data + (moov[tk.data] === 1 ? 52 : 40);
    const dvm = dv(moov);
    const ma = dvm.getInt32(mo) / 65536, mb = dvm.getInt32(mo + 4) / 65536;
    let rotation = (Math.round(Math.atan2(mb, ma) * 180 / Math.PI) + 360) % 360;
    rotation = [0, 90, 180, 270].reduce((best, r) => (Math.abs(r - rotation) < Math.abs(best - rotation) ? r : best), 0);

    // таблицы выборок
    const stts = must(moov, stbl, 'stts');
    const deltas = [];
    for (let i = 0, cnt = read32(moov, stts.data + 4); i < cnt; i++) {
      const c = read32(moov, stts.data + 8 + i * 8), d = read32(moov, stts.data + 12 + i * 8);
      for (let k = 0; k < c; k++) deltas.push(d);
    }
    const cttsBox = child(moov, stbl, 'ctts');
    const offsets = [];
    if (cttsBox) {
      const signed = moov[cttsBox.data] === 1;
      for (let i = 0, cnt = read32(moov, cttsBox.data + 4); i < cnt; i++) {
        const c = read32(moov, cttsBox.data + 8 + i * 8);
        const o = signed ? dvm.getInt32(cttsBox.data + 12 + i * 8) : read32(moov, cttsBox.data + 12 + i * 8);
        for (let k = 0; k < c; k++) offsets.push(o);
      }
    }
    const stss = child(moov, stbl, 'stss');
    const keySet = stss ? new Set(Array.from({ length: read32(moov, stss.data + 4) }, (_, i) => read32(moov, stss.data + 8 + i * 4))) : null;
    const sz = must(moov, stbl, 'stsz');
    const fixed = read32(moov, sz.data + 4), count = read32(moov, sz.data + 8);
    const sc = must(moov, stbl, 'stsc');
    const co = child(moov, stbl, 'stco') || must(moov, stbl, 'co64');
    const is64 = co.type === 'co64';
    const chunkN = read32(moov, co.data + 4), scN = read32(moov, sc.data + 4);
    const raw = [];
    let si = 0, k = 0;
    for (let i = 0; i < chunkN; i++) {
      while (k + 1 < scN && read32(moov, sc.data + 8 + (k + 1) * 12) <= i + 1) k++;
      const spc = read32(moov, sc.data + 12 + k * 12);
      const at = co.data + 8 + i * (is64 ? 8 : 4);
      let off = is64 ? read64(moov, at) : read32(moov, at);
      for (let j = 0; j < spc && si < count; j++, si++) {
        const size = fixed || read32(moov, sz.data + 12 + si * 4);
        raw.push({ off, size, idx: si });
        off += size;
      }
    }
    if (raw.length !== count) throw new Error('неполная таблица кадров');
    let dts = 0, pts0 = Infinity;
    const list = raw.map((s) => {
      const dur = deltas[s.idx] || 0;
      const cts = dts + (offsets[s.idx] || 0);
      dts += dur;
      pts0 = Math.min(pts0, cts);
      return { off: s.off, size: s.size, cts, dur, key: keySet ? keySet.has(s.idx + 1) : true };
    });
    const samples = list.map((s) => ({ off: s.off, size: s.size, key: s.key, pts: Math.round((s.cts - pts0) * 1e6 / ts), dur: Math.round(s.dur * 1e6 / ts) }));
    return { codec, description: payload.slice().buffer, width, height, rotation, samples, isHevc };
  }

  function videoTrack(w, h, fps, n, samples, avcc, offset, ts, trackId) {
    const dur = Math.round(n / fps * ts);
    const tk = full('tkhd', 7, zero(8), u32(trackId), zero(4), u32(dur), zero(8), zero(8), ident, u32(w * 65536), u32(h * 65536));
    const md = full('mdhd', 0, zero(8), u32(fps * 1000), u32(n * 1000), u16(0x55c4), zero(2));
    const hd = full('hdlr', 0, zero(4), ascii('vide'), zero(12), ascii('VideoHandler\0'));
    const vm = full('vmhd', 1, zero(8));
    const dinf = box('dinf', full('dref', 0, u32(1), full('url ', 1)));
    const avc = box('avc1', zero(6), u16(1), zero(16), u16(w), u16(h), u32(0x00480000), u32(0x00480000), zero(4), u16(1), zero(32), u16(24), u16(65535), box('avcC', avcc));
    const keys = samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean);
    const sizes = new Uint8Array(n * 4), ds = dv(sizes);
    samples.forEach((s, i) => ds.setUint32(i * 4, s.data.length));
    const stbl = box('stbl',
      full('stsd', 0, u32(1), avc),
      full('stts', 0, u32(1), u32(n), u32(1000)),
      full('stsc', 0, u32(1), u32(1), u32(n), u32(1)),
      full('stsz', 0, u32(0), u32(n), sizes),
      full('stco', 0, u32(1), u32(offset)),
      full('stss', 0, u32(keys.length), ...keys.map(u32)));
    return box('trak', tk, box('mdia', md, hd, box('minf', vm, dinf, stbl)));
  }

  function makeMP4(samples, avcc, w, h, fps, audio) {
    const ft = box('ftyp', ascii('isom'), u32(512), ascii('isomiso2avc1mp41'));
    const vbytes = samples.reduce((a, b) => a + b.data.length, 0);
    const abytes = audio && audio.chunks ? audio.chunks.reduce((a, b) => a + b.len, 0) : 0;
    const mdatSize = vbytes + abytes + 8;
    if (mdatSize > 0xffffffff) throw new Error('Файл превышает 4 ГБ');
    const offset = ft.length + 8;
    let pos = offset + vbytes;
    const hasAudio = !!(audio && audio.trak);
    if (hasAudio) {
      const view = dv(audio.trak);
      for (const chunk of audio.chunks) {
        if (audio.is64) view.setBigUint64(chunk.at, BigInt(pos));
        else view.setUint32(chunk.at, pos);
        pos += chunk.len;
      }
    }
    const ts = (audio && audio.ts) || 1000;
    const tid = hasAudio && audio.trackId === 1 ? 2 : 1;
    const dur = Math.round(samples.length / fps * ts);
    const mv = full('mvhd', 0, zero(8), u32(ts), u32(dur), u32(65536), u16(256), zero(10), ident, zero(24), u32(Math.max(tid, (hasAudio && audio.trackId) || 0) + 1));
    const moov = box('moov', mv, videoTrack(w, h, fps, samples.length, samples, avcc, offset, ts, tid), ...(hasAudio ? [audio.trak] : []));
    const parts = [ft, u32(mdatSize), ascii('mdat'), ...samples.map((s) => s.data)];
    if (hasAudio) for (const c of audio.chunks) parts.push(c.blob);
    parts.push(moov);
    return new Blob(parts, { type: 'video/mp4' });
  }

  TMS.mp4 = { readSourceAudio, readVideoTable, makeMP4 };
})(window);
