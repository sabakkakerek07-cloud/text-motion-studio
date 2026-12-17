/* Text Motion Studio — экспорт видео (покадровый и в реальном времени) и окно экспорта. */
(function (root) {
  'use strict';
  const TMS = (root.TMS = root.TMS || {});
  const $ = (id) => root.document.getElementById(id);
  const LW = TMS.LOGICAL_W;

  // Окружение отрисовки: одно и то же для превью и экспорта
  function makeEnv(canvas, video, logicalH) {
    const mctx = root.document.createElement('canvas').getContext('2d');
    return {
      ctx: canvas.getContext('2d'),
      canvas,
      logicalW: LW,
      logicalH,
      pixelScale: canvas.width / LW,
      measure(font, ch) { if (mctx.font !== font) mctx.font = font; return mctx.measureText(ch).width; },
      cache: new TMS.SpriteCache(160 * 1024 * 1024),
      video: video || null,
      videoReady: false
    };
  }
  TMS.makeEnv = makeEnv;

  const even = (x) => 2 * Math.round(x / 2);
  // размер кадра экспорта: короткая сторона = выбранное разрешение, пропорции исходника
  function exportDims(w, h, res) {
    const short = res === 'original' ? Math.min(w, h) : Number(res);
    if (w >= h) return [even(short * w / h), even(short)];
    return [even(short), even(short * h / w)];
  }

  // Ждём кадр для точного времени t (видео — источник кадров для экспорта)
  function seekFrame(video, t) {
    return new Promise((resolve, reject) => {
      if (Math.abs(video.currentTime - t) < 1e-4 && !video.seeking && video.readyState >= 2) { resolve(); return; }
      const cleanup = () => { clearTimeout(timer); video.removeEventListener('seeked', ok); };
      const ok = () => { cleanup(); resolve(); };
      const timer = setTimeout(() => { cleanup(); reject(new Error('Не удалось прочитать кадр видео')); }, 8000);
      video.addEventListener('seeked', ok);
      video.currentTime = t;
    });
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  class Cancelled extends Error {}

  // ---------- звук для предпросмотра и записи в реальном времени ----------
  const audio = {
    ctx: null, gain: null, dest: null,
    ensure(video) {
      if (!this.ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        const src = this.ctx.createMediaElementSource(video);
        this.gain = this.ctx.createGain();
        this.dest = this.ctx.createMediaStreamDestination();
        src.connect(this.gain);
        this.gain.connect(this.ctx.destination);
        src.connect(this.dest);
      }
      this.ctx.resume();
      return true;
    }
  };
  TMS.audio = audio;

  // ---------- покадровый экспорт (точный, WebCodecs + исходный AAC) ----------
  async function preciseExport(o, ui) {
    const M = TMS.media, S = TMS.store.S;
    if (!root.VideoEncoder || !root.VideoFrame) throw new Error('Покадровый режим не поддерживается этим браузером. Выбери быстрый режим.');
    const hasVideo = !!M.file;
    const dur = hasVideo ? M.duration : S.duration;
    const srcW = hasVideo ? M.width : 1920, srcH = hasVideo ? M.height : 1080;
    const [W, H] = exportDims(srcW, srcH, o.resolution);
    const fps = o.fps;
    const n = Math.ceil(dur * fps);
    if (n > 40000) throw new Error('Слишком длинное видео для покадрового режима. Выбери быстрый.');

    let audioData = null, note = '';
    if (o.audio && hasVideo) {
      ui.progress(0, 'Проверяю звук исходного файла…');
      const r = await TMS.mp4.readSourceAudio(M.file);
      if (r.reason) { if (!r.none) note = 'Звук не перенесён: ' + r.reason + '.'; }
      else audioData = r;
    }

    let config = null;
    for (const codec of ['avc1.640033', 'avc1.640028', 'avc1.4d0028', 'avc1.42e01f']) {
      const c = { codec, width: W, height: H, bitrate: o.bitrate * 1e6, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } };
      try { if ((await root.VideoEncoder.isConfigSupported(c)).supported) { config = c; break; } } catch (e) { /* следующий кодек */ }
    }
    if (!config) throw new Error(`H.264 не поддерживается для ${W}×${H}. Выбери 1080p или 720p.`);

    const samples = [];
    let avcc = null, encErr = null;
    const encoder = new root.VideoEncoder({
      output(chunk, meta) {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        samples.push({ data, key: chunk.type === 'key' });
        const d = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (d && !avcc) avcc = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)) : new Uint8Array(d.slice(0));
      },
      error(e) { encErr = e; }
    });

    const cv = root.document.createElement('canvas');
    cv.width = W; cv.height = H;
    const env = makeEnv(cv, hasVideo ? M.video : null, LW * srcH / srcW);
    const video = M.video;
    video.pause();

    // чтение исходника: последовательный декодер (быстро) или перемотка по кадрам (медленно)
    let reader = null, decoderNote = '';
    if (hasVideo) {
      const src = await TMS.source.open(M.file);
      if (src.reader) { reader = src.reader; decoderNote = 'декодер WebCodecs' + (src.hevc ? ' (HEVC)' : ''); }
      else decoderNote = 'перемотка по кадрам, медленнее (' + src.reason + ')';
    }
    try {
      encoder.configure(config);
      for (let i = 0; i < n; i++) {
        if (ui.cancelled()) throw new Cancelled();
        if (encErr) throw encErr;
        const t = i / fps;
        if (hasVideo) {
          if (reader) {
            env.video = await reader.frameAt(t);
          } else {
            await seekFrame(video, Math.min(t, Math.max(0, M.duration - 1e-3)));
            env.video = video;
          }
          env.videoReady = true;
        }
        TMS.renderFrame(env, S.layers, t, {});
        const ts = Math.round(i * 1e6 / fps);
        const frame = new root.VideoFrame(cv, { timestamp: ts, duration: Math.round((i + 1) * 1e6 / fps) - ts });
        encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
        frame.close();
        while (encoder.encodeQueueSize > 6) await sleep(4);
        if (i % 5 === 0 || i === n - 1) ui.progress((i + 1) / n, `Кадр ${i + 1} из ${n}`);
        if (i % 3 === 0) await sleep(0);
      }
      await encoder.flush();
      if (encErr) throw encErr;
      if (samples.length !== n) throw new Error(`Кодек вернул ${samples.length} кадров вместо ${n}`);
      if (!avcc) throw new Error('Кодек не передал параметры H.264');
      ui.progress(1, 'Собираю файл…');
      const blob = TMS.mp4.makeMP4(samples, avcc, W, H, fps, audioData);
      return { blob, ext: 'mp4', note: [note, decoderNote].filter(Boolean).join(' ') };
    } finally {
      try { encoder.close(); } catch (e) { /* уже закрыт */ }
      if (reader) reader.close();
    }
  }

  // ---------- экспорт в реальном времени (MediaRecorder) ----------
  async function liveExport(o, ui) {
    const M = TMS.media, S = TMS.store.S;
    if (!root.MediaRecorder || !root.HTMLCanvasElement.prototype.captureStream) throw new Error('Этот браузер не умеет записывать canvas. Нужен Chrome или Edge.');
    if (!M.file) throw new Error('Для быстрого экспорта сначала открой видео.');
    const [W, H] = exportDims(M.width, M.height, o.resolution);
    const cv = root.document.createElement('canvas');
    cv.width = W; cv.height = H;
    const env = makeEnv(cv, M.video, LW * M.height / M.width);
    const video = M.video;
    video.pause();
    let tracks = [];
    let note = '';
    if (o.audio) {
      if (audio.ensure(video)) {
        audio.gain.gain.value = 0;
        tracks = audio.dest.stream.getAudioTracks();
      } else note = 'Звук недоступен в этом браузере.';
    }
    const stream = cv.captureStream(o.fps);
    const rec = new root.MediaRecorder(new root.MediaStream([...stream.getVideoTracks(), ...tracks]), {
      mimeType: ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => root.MediaRecorder.isTypeSupported(m)),
      videoBitsPerSecond: o.bitrate * 1e6
    });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise((resolve, reject) => {
      rec.onstop = resolve;
      rec.onerror = (e) => reject(e.error || new Error('Ошибка записи'));
    });

    let frameId = 0, finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frameId);
      video.pause();
      if (rec.state !== 'inactive') rec.stop();
    };
    const draw = () => {
      if (finished) return;
      env.videoReady = video.readyState >= 2;
      TMS.renderFrame(env, S.layers, video.currentTime, {});
      ui.progress(Math.min(1, video.currentTime / M.duration), `Запись: ${video.currentTime.toFixed(1)} из ${M.duration.toFixed(1)} с`);
      if (ui.cancelled()) finish();
      else frameId = requestAnimationFrame(draw);
    };
    video.addEventListener('ended', finish);
    try {
      await new Promise((resolve) => {
        if (Math.abs(video.currentTime) < 1e-3) resolve();
        else { video.addEventListener('seeked', resolve, { once: true }); video.currentTime = 0; }
      });
      rec.start(500);
      await video.play();
      frameId = requestAnimationFrame(draw);
      await stopped;
    } finally {
      video.removeEventListener('ended', finish);
      if (audio.gain) audio.gain.gain.value = 1;
      finish();
    }
    if (ui.cancelled()) throw new Cancelled();
    const type = rec.mimeType || (chunks[0] && chunks[0].type) || 'video/webm';
    const blob = new Blob(chunks, { type });
    if (!blob.size) throw new Error('Запись пуста. Попробуй 720p и 30 FPS.');
    return { blob, ext: type.includes('mp4') ? 'mp4' : 'webm', note };
  }

  // ---------- сохранение файла ----------
  async function saveBlob(blob, name) {
    if (root.tmsDesktop && root.tmsDesktop.saveFile) {
      return root.tmsDesktop.saveFile(name, await blob.arrayBuffer());
    }
    if (root.navigator.canShare && root.matchMedia && root.matchMedia('(pointer: coarse)').matches) {
      try {
        const file = new File([blob], name, { type: blob.type || 'video/mp4' });
        if (root.navigator.canShare({ files: [file] })) {
          await root.navigator.share({ files: [file] });
          return true;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return false; // пользователь закрыл меню
      }
    }
    const url = URL.createObjectURL(blob);
    const a = root.document.createElement('a');
    a.href = url; a.download = name;
    root.document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }
  TMS.saveBlob = saveBlob;

  // ---------- окно экспорта ----------
  let busy = false, cancelFlag = false, resultURL = '';
  const ui = {
    progress(frac, text) {
      $('expProgress').value = Math.max(0, Math.min(1, frac));
      $('expText').textContent = text || '';
    },
    cancelled() { return cancelFlag; }
  };

  function openExport() {
    const S = TMS.store.S;
    const fps = [24, 25, 30, 50, 60].reduce((best, f) => (Math.abs(f - S.fps) < Math.abs(best - S.fps) ? f : best), 30);
    $('expFps').value = String(fps);
    $('expModal').hidden = false;
  }
  function closeExport() { if (!busy) $('expModal').hidden = true; }

  async function startExport() {
    if (busy) return;
    if (!TMS.media.file && TMS.store.S.layers.length === 0) {
      $('expError').textContent = 'Сначала открой видео или добавь текст.';
      return;
    }
    busy = true; cancelFlag = false;
    TMS.exporting = true;
    $('expStart').disabled = true;
    $('expCancel').hidden = false;
    $('expResult').replaceChildren();
    $('expError').textContent = '';
    ui.progress(0, 'Подготовка…');
    const opts = {
      mode: $('expMode').value,
      resolution: $('expRes').value,
      fps: Number($('expFps').value),
      bitrate: Number($('expBitrate').value),
      audio: $('expAudio').checked
    };
    try {
      if (TMS.media && TMS.media.video) TMS.media.video.pause();
      const r = opts.mode === 'precise' ? await preciseExport(opts, ui) : await liveExport(opts, ui);
      if (resultURL) URL.revokeObjectURL(resultURL);
      resultURL = URL.createObjectURL(r.blob);
      const name = `Text_Motion_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${r.ext}`;
      const v = root.document.createElement('video');
      v.controls = true; v.src = resultURL;
      const info = root.document.createElement('div');
      info.className = 'muted';
      info.textContent = `${(r.blob.size / 1048576).toFixed(1)} МБ · ${r.ext.toUpperCase()}${r.note ? ' · ' + r.note : ''}`;
      const btn = root.document.createElement('button');
      btn.className = 'primary';
      btn.textContent = 'Сохранить файл…';
      btn.onclick = () => saveBlob(r.blob, name).catch((e) => { $('expError').textContent = 'Не удалось сохранить: ' + e.message; });
      $('expResult').append(v, info, btn);
      ui.progress(1, 'Готово. Проверь видео и сохрани файл.');
    } catch (e) {
      if (e instanceof Cancelled || cancelFlag) ui.progress(0, 'Экспорт отменён');
      else $('expError').textContent = e.message || 'Ошибка экспорта';
    } finally {
      busy = false;
      TMS.exporting = false;
      $('expStart').disabled = false;
      $('expCancel').hidden = true;
    }
  }

  function cancelExport() { cancelFlag = true; }

  $('expBtnOpen') && $('expBtnOpen').addEventListener('click', openExport);
  TMS.exporter = { open: openExport, close: closeExport, start: startExport, cancel: cancelExport, dims: exportDims };
})(window);
