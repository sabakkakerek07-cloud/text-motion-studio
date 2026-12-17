/* Сборка MP4 через Mediabunny (MPL-2.0, github.com/Vanilagy/mediabunny).
 * Заменяет самодельный мультиплексор: H.264 из WebCodecs + звук исходника без перекодирования. */
import { Output, Mp4OutputFormat, BufferTarget, EncodedVideoPacketSource, EncodedAudioPacketSource,
  EncodedPacket, EncodedPacketSink, Input, BlobSource, MP4, QTFF } from 'mediabunny';

const TMS = (window.TMS = window.TMS || {});

/** Создаёт сборщик: addVideo(chunk, meta) на каждый кадр кодека, finish() -> { blob, note }. */
async function createMuxer({ fps, file, withAudio, duration }) {
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const vsrc = new EncodedVideoPacketSource('avc');
  output.addVideoTrack(vsrc, { frameRate: fps });

  let note = '', audio = null;
  if (withAudio && file) {
    let input = null;
    try {
      input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF] });
      const track = await input.getPrimaryAudioTrack();
      if (!track) { /* звука в исходнике нет */ }
      else if (!output.format.getSupportedAudioCodecs().includes(track.codec)) {
        note = 'Звук не перенесён: формат ' + track.codec + ' не подходит для MP4.';
      } else {
        const asrc = new EncodedAudioPacketSource(track.codec);
        output.addAudioTrack(asrc);
        audio = { input, track, asrc, config: await track.getDecoderConfig() };
      }
    } catch (e) {
      note = 'Звук не перенесён: ' + (e && e.message ? e.message : e) + '.';
    }
    if (!audio && input) { try { input.dispose(); } catch (e) { /* закрыт */ } }
  }

  await output.start();
  let chain = Promise.resolve(), failure = null, count = 0;
  return {
    get frames() { return count; },
    addVideo(chunk, meta) {
      count++;
      chain = chain.then(() => vsrc.add(EncodedPacket.fromEncodedChunk(chunk), meta)).catch((e) => { failure = failure || e; });
    },
    async finish() {
      await chain;
      if (failure) throw failure;
      vsrc.close();
      if (audio) {
        const sink = new EncodedPacketSink(audio.track);
        let first = true;
        for await (const p of sink.packets()) {
          if (p.timestamp > duration) break;
          await audio.asrc.add(p, first ? { decoderConfig: audio.config } : undefined);
          first = false;
        }
        audio.asrc.close();
      }
      await output.finalize();
      if (audio) { try { audio.input.dispose(); } catch (e) { /* закрыт */ } }
      return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), note };
    },
    async cancel() { try { await output.cancel(); } catch (e) { /* уже остановлен */ } }
  };
}

TMS.mbmux = { createMuxer };
