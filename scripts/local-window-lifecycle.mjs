export function localWindowLifecycle({ onIdle, startupMs = 90_000, idleMs = 5_000 }) {
  const windows = new Set()
  let timer = setTimeout(onIdle, startupMs)

  function track(response) {
    clearTimeout(timer)
    windows.add(response)
    response.once('close', () => {
      windows.delete(response)
      if (windows.size === 0) timer = setTimeout(onIdle, idleMs)
    })
  }

  function connect(response) {
    track(response)
    response.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-store', 'X-Accel-Buffering': 'no',
    })
    response.write(': connected\n\n')
  }

  return { connect, track }
}
