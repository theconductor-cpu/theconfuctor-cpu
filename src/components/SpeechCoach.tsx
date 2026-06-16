'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { analyzeTranscript, generateFeedback, SpeechMetrics, SpeechFeedback, FILLER_WORDS } from '@/lib/speechAnalysis';
import MetricsPanel from './MetricsPanel';
import FeedbackReport from './FeedbackReport';


type Stage = 'idle' | 'recording' | 'results';

const PAUSE_THRESHOLD_MS = 2000;

export default function SpeechCoach() {
  const [stage, setStage] = useState<Stage>('idle');
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [duration, setDuration] = useState(0);
  const [liveWPM, setLiveWPM] = useState(0);
  const [liveFillers, setLiveFillers] = useState(0);
  const [livePauses, setLivePauses] = useState(0);
  const [metrics, setMetrics] = useState<SpeechMetrics | null>(null);
  const [feedback, setFeedback] = useState<SpeechFeedback | null>(null);
  const [error, setError] = useState('');
  const [browserSupported, setBrowserSupported] = useState(true);

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const isRecordingRef = useRef(false);
  const startTimeRef = useRef(0);
  const lastSpeechTimeRef = useRef(0);
  const pauseCountRef = useRef(0);
  const fullTranscriptRef = useRef('');
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const SR = typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;
    if (!SR) setBrowserSupported(false);
  }, []);

  const countLiveFillers = (text: string) => {
    const lower = text.toLowerCase();
    let count = 0;
    for (const filler of FILLER_WORDS) {
      const regex = new RegExp(`\\b${filler}\\b`, 'gi');
      const m = lower.match(regex);
      if (m) count += m.length;
    }
    return count;
  };

  const finishSession = useCallback(() => {
    isRecordingRef.current = false;

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const finalDuration = (Date.now() - startTimeRef.current) / 1000;
    const m = analyzeTranscript(fullTranscriptRef.current, finalDuration, pauseCountRef.current);
    const f = generateFeedback(m);
    setMetrics(m);
    setFeedback(f);
    setStage('results');
  }, []);

  const startRecording = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setError('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    // Reset state
    setError('');
    setTranscript('');
    setInterim('');
    setDuration(0);
    setLiveWPM(0);
    setLiveFillers(0);
    setLivePauses(0);
    setMetrics(null);
    setFeedback(null);
    fullTranscriptRef.current = '';
    pauseCountRef.current = 0;
    startTimeRef.current = Date.now();
    lastSpeechTimeRef.current = Date.now();
    isRecordingRef.current = true;

    const recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognitionRef.current = recognition;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const now = Date.now();

      // Detect pauses between recognition results
      if (now - lastSpeechTimeRef.current > PAUSE_THRESHOLD_MS) {
        pauseCountRef.current += 1;
        setLivePauses(pauseCountRef.current);
      }
      lastSpeechTimeRef.current = now;

      let finalChunk = '';
      let interimChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalChunk += result[0].transcript + ' ';
        } else {
          interimChunk += result[0].transcript;
        }
      }

      if (finalChunk) {
        fullTranscriptRef.current += finalChunk;
        setTranscript(fullTranscriptRef.current);
        setLiveFillers(countLiveFillers(fullTranscriptRef.current));
      }
      setInterim(interimChunk);

      // Live WPM
      const elapsedMin = (Date.now() - startTimeRef.current) / 60000;
      const wordCount = fullTranscriptRef.current.trim().split(/\s+/).filter(Boolean).length;
      if (elapsedMin > 0) setLiveWPM(Math.round(wordCount / elapsedMin));
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'no-speech') return;
      if (event.error === 'aborted') return;
      setError(`Speech recognition error: ${event.error}. Please try again.`);
      finishSession();
    };

    // Auto-restart on end if still recording (recognition has a ~60s time limit in Chrome)
    recognition.onend = () => {
      if (isRecordingRef.current && recognitionRef.current) {
        try {
          recognitionRef.current.start();
        } catch {
          // already started — ignore
        }
      }
    };

    recognition.start();
    setStage('recording');

    timerRef.current = setInterval(() => {
      setDuration(Math.round((Date.now() - startTimeRef.current) / 1000));
    }, 500);
  }, [finishSession]);

  const resetSession = () => {
    setStage('idle');
    setTranscript('');
    setInterim('');
    setDuration(0);
    setLiveWPM(0);
    setLiveFillers(0);
    setLivePauses(0);
    setMetrics(null);
    setFeedback(null);
    setError('');
    fullTranscriptRef.current = '';
    pauseCountRef.current = 0;
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isRecordingRef.current = false;
      recognitionRef.current?.stop();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-3xl mx-auto px-4 py-10">

        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold tracking-tight mb-2">Speech Coach AI</h1>
          <p className="text-gray-400 text-lg">
            Speak naturally. Get real-time metrics on pace, filler words, and pauses.
          </p>
        </div>

        {!browserSupported && (
          <div className="bg-yellow-900/40 border border-yellow-600/50 rounded-xl p-4 mb-6 text-yellow-300 text-sm">
            Your browser does not support the Web Speech API. Please use <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong> for full functionality.
          </div>
        )}

        {error && (
          <div className="bg-red-900/40 border border-red-600/50 rounded-xl p-4 mb-6 text-red-300 text-sm">
            {error}
          </div>
        )}

        {/* IDLE */}
        {stage === 'idle' && (
          <div className="space-y-6">
            <div className="bg-gray-900 rounded-2xl p-10 text-center">
              <div className="text-5xl mb-5">🎤</div>
              <h2 className="text-2xl font-semibold mb-3">Ready to improve your speech?</h2>
              <p className="text-gray-400 mb-8 max-w-md mx-auto">
                Hit record, speak on any topic, then receive a detailed analysis of your delivery
                — pace, filler words, pauses, and an overall score.
              </p>
              <button
                onClick={startRecording}
                disabled={!browserSupported}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-lg font-semibold px-10 py-4 rounded-full transition-colors"
              >
                Start Recording
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 text-center text-sm text-gray-400">
              {[
                { icon: '⚡', label: 'Pace Tracking', sub: 'Ideal: 130–160 WPM' },
                { icon: '🚫', label: 'Filler Detection', sub: 'um, uh, like, so…' },
                { icon: '⏱️', label: 'Pause Analysis', sub: 'Flags ≥ 2 s gaps' },
              ].map(({ icon, label, sub }) => (
                <div key={label} className="bg-gray-900 rounded-xl p-4">
                  <div className="text-2xl mb-2">{icon}</div>
                  <div className="font-medium text-white">{label}</div>
                  <div className="text-xs mt-1">{sub}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RECORDING */}
        {stage === 'recording' && (
          <div>
            {/* Recording indicator */}
            <div className="flex items-center gap-3 mb-6">
              <div className="relative flex items-center justify-center">
                <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse-ring absolute" />
                <div className="w-3 h-3 rounded-full bg-red-500" />
              </div>
              <span className="text-red-400 font-medium text-sm">Recording…</span>
            </div>

            <MetricsPanel
              wpm={liveWPM}
              duration={duration}
              fillerCount={liveFillers}
              pauseCount={livePauses}
            />

            {/* Live transcript */}
            <div className="bg-gray-900 rounded-xl p-6 mb-6 min-h-32">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">
                Live Transcript
              </div>
              <div className="text-base leading-relaxed">
                <span className="text-white">{transcript}</span>
                <span className="text-gray-400 italic">{interim}</span>
                {!transcript && !interim && (
                  <span className="text-gray-600">Start speaking…</span>
                )}
              </div>
            </div>

            <div className="text-center">
              <button
                onClick={finishSession}
                className="bg-red-600 hover:bg-red-500 text-white text-lg font-semibold px-10 py-4 rounded-full transition-colors"
              >
                Stop &amp; Analyze
              </button>
            </div>
          </div>
        )}

        {/* RESULTS */}
        {stage === 'results' && metrics && feedback && (
          <div>
            <FeedbackReport metrics={metrics} feedback={feedback} transcript={transcript} />
            <div className="text-center mt-8">
              <button
                onClick={resetSession}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-lg font-semibold px-10 py-4 rounded-full transition-colors"
              >
                New Session
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
