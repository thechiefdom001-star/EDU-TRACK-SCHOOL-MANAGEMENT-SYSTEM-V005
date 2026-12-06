import { useEffect, useRef } from 'react'

function App() {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => { if (frame.current) frame.current.title = 'EduTrack campus workspace and annotated examination papers' }, [])
  return <iframe ref={frame} src="./index.html" style={{ border: 0, width: '100%', height: '100dvh' }} />
}

export default App
