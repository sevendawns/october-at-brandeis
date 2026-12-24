// Playwright serializes these functions into the player page. Keep them standalone.
// Select a camera pose before rendering. Read a fresh canvas only after that render.
// The campus still has its own animation loop, wall clock, weather and shadows.
export function prepareCamera() {
  function beforeRender(now) {
    window.onTourExposure?.(now)
    requestAnimationFrame(beforeRender)
  }
  requestAnimationFrame(beforeRender)
}

export async function recordCamera({route, start, trim, count}) {
  const {state, renderer, frames, sample, stop} = window.campus
  const canvas = renderer.domElement
  const fps = 60
  const config = {
    codec: 'avc1.64002a', width: canvas.width, height: canvas.height,
    framerate: fps, bitrate: 38_000_000, latencyMode: 'realtime',
    hardwareAcceleration: 'prefer-hardware', avc: {format: 'annexb'}
  }
  if (!window.VideoEncoder || !(await VideoEncoder.isConfigSupported(config)).supported) {
    throw Error('This capture needs hardware H.264 at 1080p60. Omit --camera60 to use VP9.')
  }
  const chunks = [], stamps = [], simStamps = [], camFrames = [], outputPTS = []
  let problem, backlog = 0
  const encoder = new VideoEncoder({
    output(chunk) {
      outputPTS.push(chunk.timestamp)
      const data = new Uint8Array(chunk.byteLength)
      chunk.copyTo(data)
      chunks.push(data)
    },
    error(e) { problem = e }
  })

  // This mode records one independent image per exposure. It does not duplicate
  // a prior frame if the browser misses a deadline. Expose the delay in takes.json.
  function capture(i) {
    const vf = new VideoFrame(canvas, {
      timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps)
    })
    try { encoder.encode(vf, {keyFrame: i <= 1 || (i - 1) % (fps * 2) === 0}) }
    finally { vf.close() }
  }

  let first, clock, initialFrames
  try {
    encoder.configure(config)
    // Start the GPU encoder on a still frame. Its output is discarded.
    await new Promise((resolve, reject) => requestAnimationFrame(() => {
      try { capture(0); resolve() } catch (e) { reject(e) }
    }))
    await encoder.flush()
    chunks.length = outputPTS.length = 0
    stop()
    state.custom = route
    initialFrames = frames()
    clock = state.clock
    await new Promise((resolve, reject) => {
      let scheduled = -1, lastFrame = initialFrames, timeout, begin
      function finish(error) {
        cancelAnimationFrame(begin)
        delete window.onTourExposure
        clearTimeout(timeout)
        if (error) reject(error)
        else resolve()
      }
      // Register the readback behind the player's recurring frame callback.
      function afterRender(now) {
        if (!window.onTourExposure) return
        try {
          if (problem) throw problem
          if (scheduled === now && frames() !== lastFrame) {
            capture(stamps.length + 1)
            lastFrame = frames()
            backlog = Math.max(backlog, encoder.encodeQueueSize)
            stamps.push(now - first)
            simStamps.push((state.clock - clock) * 1000)
            camFrames.push([state.x, state.y, state.az, state.pitch])
          }
          if (stamps.length === count) finish()
          else requestAnimationFrame(afterRender)
        } catch (e) { finish(e) }
      }
      timeout = setTimeout(() => finish(Error('The capture fell behind. Try a quieter GPU.')),
        1000 * (trim + count / fps + 4))
      begin = requestAnimationFrame(ms => {
        first = ms
        window.onTourExposure = now => {
          try {
            const elapsed = (now - first) / 1000
            const target = trim + stamps.length / fps
            if (elapsed >= target) {
              scheduled = now
              sample(start + target)
            } else if (!stamps.length) sample(start + elapsed)
          } catch (e) { finish(e) }
        }
        requestAnimationFrame(afterRender)
      })
    })
    const info = {
      frames: frames() - initialFrames, ms: stamps.at(-1), sim: state.clock - clock,
      trim, backlog, config, stamps, simStamps, camFrames, outputPTS
    }
    await encoder.flush()
    if (problem) throw problem
    if (outputPTS.length !== count ||
        outputPTS.some((pt, i) => pt !== Math.round((i + 1) * 1e6 / fps))) {
      throw Error('Encoder dropped or reordered a frame. Re-record the shot.')
    }
    // Save after the shot. Serializing while recording can itself cause a hitch.
    const video = new Blob(chunks)
    const size = 768 * 1024
    for (let i = 0; i < video.size; i += size) {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(video.slice(i, i + size))
      })
      await window.writeVideoChunk(data.split(',')[1])
    }
    return info
  } finally {
    delete window.onTourExposure
    delete state.custom
    if (encoder.state !== 'closed') encoder.close()
  }
}
