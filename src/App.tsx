import { useCallback, useEffect, useRef, useState } from 'react'
import { Logo } from './components/Logo'
import { engine } from './audio/engine'
import { useEngineState } from './audio/hooks'
import type { SelectResult } from './tone3000/client'
import { handleCallback } from './tone3000/client'
import { SongMode } from './modes/SongMode'
import { JamMode } from './modes/JamMode'
import { TunerMode } from './modes/TunerMode'
import { LessonsMode } from './modes/LessonsMode'
import { ToneMode } from './modes/ToneMode'
import { GigMode } from './modes/GigMode'
import { RecordMode } from './modes/RecordMode'
import { TheoryMode } from './modes/TheoryMode'
import { KidsMode } from './modes/KidsMode'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useScreenAwake } from './gig/wakeLock'
import { AudioPanel, AudioStatus } from './components/AudioPanel'
import { AccountMenu } from './account/ui/AccountMenu'
import { AiTeacher } from './components/AiTeacher'
import { LiveCoachBar } from './lessons/ui/LiveCoachBar'
import { stopLiveCoach } from './lessons/liveCoach'
import { ThemeToggle } from './components/ThemeToggle'
import { ChordCard } from './components/ChordName'
import { onOpenProgress } from './practice/progressLink'
import { setPracticeTab } from './account/activity'
import { Icon } from './components/Icon'

type Mode = 'song' | 'jam' | 'songs' | 'tune' | 'tone' | 'gig' | 'record' | 'lessons' | 'theory' | 'kids'

export default function App() {
  const [mode, setMode] = useState<Mode>(() => {
    try {
      return (localStorage.getItem('mode') as Mode) || 'song'
    } catch {
      return 'song'
    }
  })
  const [panel, setPanel] = useState(false)
  const pick = (m: Mode) => {
    setMode(m)
    try {
      localStorage.setItem('mode', m)
    } catch {
      /* storage unavailable */
    }
  }
  // A lesson in another tuning sends the player to the Tuner (it has the lesson's tuning ready).
  useEffect(() => {
    const toTuner = () => {
      setMode('tune')
      try {
        localStorage.setItem('mode', 'tune')
        // On the song's tuning (the lesson's), not whatever the Tuner was left on.
        localStorage.setItem('tuner-tuning', 'song')
      } catch {
        /* storage unavailable */
      }
    }
    window.addEventListener('fretwise-open-tuner', toTuner)
    // Any tab, from inside another (Jam sends the player to Songs to set a song up).
    const toTab = (ev: Event) => {
      const m = (ev as CustomEvent<Mode>).detail
      setMode(m)
      setPanel(false)
      try {
        localStorage.setItem('mode', m)
      } catch {
        /* storage unavailable */
      }
    }
    window.addEventListener('fretwise-open-tab', toTab)
    return () => {
      window.removeEventListener('fretwise-open-tuner', toTuner)
      window.removeEventListener('fretwise-open-tab', toTab)
    }
  }, [])
  // The header button already shows the active tone's name.
  const onToneLabel = useCallback(() => {}, [])
  // The screen stays on in the Gig and Record tabs and in Kids mode.
  useScreenAwake(mode === 'gig' || mode === 'record' || mode === 'kids')
  // Guitar playing counts in the practice log under the tab it is played on.
  useEffect(() => setPracticeTab(mode), [mode])
  // Kids mode takes the whole window: no tabs, account or coach for a child to wander into.
  const kids = mode === 'kids'
  useEffect(() => {
    if (kids) stopLiveCoach()
  }, [kids])
  const showSong = useCallback(() => setMode('song'), [])
  const e = useEngineState()

  // "What's sticking" in the practice dialog: over to Lessons, as the tab does (LessonsMode opens its progress screen).
  useEffect(
    () =>
      onOpenProgress(() => {
        setMode('lessons')
        try {
          localStorage.setItem('mode', 'lessons')
        } catch {
          /* storage unavailable */
        }
      }),
    [],
  )

  // Reconnect the guitar automatically if it was connected before this page load.
  useEffect(() => {
    void engine.autoConnect()
  }, [])

  // Returning from TONE3000's tone picker: finish sign-in and hand the result to Song mode.
  const [t3kResult, setT3kResult] = useState<SelectResult | null>(null)
  const t3kHandled = useRef(false)
  const clearT3k = useCallback(() => setT3kResult(null), [])
  useEffect(() => {
    if (t3kHandled.current) return
    t3kHandled.current = true
    void handleCallback().then((r) => {
      if (!r) return
      setPanel(true)
      setT3kResult(r)
    })
  }, [])

  return (
    <div className="app">
      <ChordCard />
      {!kids && <header className="topbar">
        <Logo />
        <nav className="tabs">
          <button className={mode === 'song' ? 'on' : ''} onClick={() => pick('song')}>
            Learn a song
          </button>
          <button className={mode === 'jam' ? 'on' : ''} onClick={() => pick('jam')}>
            Jam
          </button>
          <button className={mode === 'record' ? 'on' : ''} onClick={() => pick('record')}>
            Record
          </button>
          <button className={mode === 'songs' ? 'on' : ''} onClick={() => pick('songs')}>
            Songs
          </button>
          <button className={mode === 'tune' ? 'on' : ''} onClick={() => pick('tune')}>
            Tuner
          </button>
          <button className={mode === 'tone' ? 'on' : ''} onClick={() => pick('tone')}>
            Tone builder
          </button>
          <button className={mode === 'gig' ? 'on' : ''} onClick={() => pick('gig')}>
            Gig
          </button>
          <button className={mode === 'lessons' ? 'on' : ''} onClick={() => pick('lessons')}>
            Lessons
          </button>
          <button className={mode === 'theory' ? 'on' : ''} onClick={() => pick('theory')}>
            Theory
          </button>
          <button onClick={() => pick('kids')}>Kids</button>
        </nav>
        <div className="topbar-right">
          <AudioStatus onOpen={() => setPanel(true)} />
          <ThemeToggle />
          <AiTeacher />
          <AccountMenu />
        </div>
      </header>}
      {e.running && e.needsResume && (
        <button className="resume-bar" onClick={() => void engine.ensureContext()}>
          <Icon name="guitar" /> Guitar reconnected. Click anywhere to turn the sound back on.
        </button>
      )}
      <main>
        {/* Song mode stays mounted so the loaded song survives switching to Jam. */}
        <div hidden={mode !== 'song'} className="mode-wrap">
          <ErrorBoundary name="Learn a song">
            <SongMode onToneLabel={onToneLabel} onImported={showSong} onEditTone={() => setPanel(true)} suspend={kids} />
          </ErrorBoundary>
        </div>
        {/* One jam engine (clock, band, live session) serves both the Jam and Songs tabs. */}
        <div hidden={mode !== 'jam' && mode !== 'songs'} className="mode-wrap">
          <ErrorBoundary name="Jam">
            <JamMode view={mode === 'songs' ? 'songs' : 'jam'} active={mode === 'jam' || mode === 'songs'} suspend={mode === 'lessons' || mode === 'theory' || kids} />
          </ErrorBoundary>
        </div>
        {mode === 'tune' && (
          <div className="mode-wrap">
            <ErrorBoundary name="The tuner">
            <TunerMode onConnect={() => setPanel(true)} />
          </ErrorBoundary>
          </div>
        )}
        {mode === 'tone' && (
          <div className="mode-wrap">
            <ErrorBoundary name="The Tone builder">
            <ToneMode onConnect={() => setPanel(true)} />
          </ErrorBoundary>
          </div>
        )}
        {mode === 'gig' && (
          <div className="mode-wrap">
            <ErrorBoundary name="The Gig tab">
            <GigMode onConnect={() => setPanel(true)} />
          </ErrorBoundary>
          </div>
        )}
        {mode === 'record' && (
          <div className="mode-wrap">
            <ErrorBoundary name="The Record tab">
              <RecordMode onConnect={() => setPanel(true)} />
            </ErrorBoundary>
          </div>
        )}
        {mode === 'theory' && (
          <div className="mode-wrap">
            <ErrorBoundary name="The Theory tab">
            <TheoryMode />
          </ErrorBoundary>
          </div>
        )}
        {kids && (
          <div className="mode-wrap">
            <ErrorBoundary name="Kids mode">
              <KidsMode onExit={() => pick('lessons')} />
            </ErrorBoundary>
          </div>
        )}
        {mode === 'lessons' && (
          <div className="mode-wrap">
            <ErrorBoundary name="Lessons">
            <LessonsMode
              onConnect={() => setPanel(true)}
              onOpenSong={(id) => {
                pick('song')
                window.dispatchEvent(new CustomEvent('fretwise-open-song', { detail: id }))
              }}
            />
            </ErrorBoundary>
          </div>
        )}
      </main>
      {/* The live coach: one conversation for the whole app, from Lessons to Learn a song and Jam. */}
      {!kids && (
        <ErrorBoundary name="The live coach">
          <LiveCoachBar />
        </ErrorBoundary>
      )}
      {panel && (
        <ErrorBoundary name="The audio panel">
          <AudioPanel onClose={() => setPanel(false)} t3kResult={t3kResult} onT3kDone={clearT3k} />
        </ErrorBoundary>
      )}
    </div>
  )
}
