'use client';

import { useState } from 'react';
import { SpeechMetrics, SpeechFeedback, FILLER_WORDS } from '@/lib/speechAnalysis';

interface FeedbackReportProps {
  metrics: SpeechMetrics;
  feedback: SpeechFeedback;
  transcript: string;
}

function highlightFillers(text: string): string {
  let result = text;
  // Sort by length descending so multi-word phrases match before single words
  const sorted = [...FILLER_WORDS].sort((a, b) => b.length - a.length);
  for (const filler of sorted) {
    const escaped = filler.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(
      new RegExp(`\\b(${escaped})\\b`, 'gi'),
      '<mark class="bg-red-900/70 text-red-300 rounded px-0.5">$1</mark>'
    );
  }
  return result;
}

function ScoreRing({ score }: { score: number }) {
  const color =
    score >= 80 ? '#34d399' : score >= 60 ? '#facc15' : '#f87171';
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  return (
    <div className="flex flex-col items-center">
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="#1f2937" strokeWidth="12" />
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 70 70)"
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
        <text x="70" y="70" textAnchor="middle" dominantBaseline="central" fill={color} fontSize="28" fontWeight="bold">
          {score}
        </text>
      </svg>
      <div className="text-gray-400 text-sm -mt-1">out of 100</div>
    </div>
  );
}

export default function FeedbackReport({ metrics, feedback, transcript }: FeedbackReportProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [ttsNote, setTtsNote] = useState('');

  const cleanedTranscript = transcript
    .split(/\s+/)
    .filter((w) => !FILLER_WORDS.includes(w.toLowerCase().replace(/[^a-z ]/g, '')))
    .join(' ');

  const playCleanVersion = async () => {
    if (isPlaying) {
      window.speechSynthesis?.cancel();
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    setTtsNote('');

    // Try Google TTS first
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanedTranscript || 'No transcript available.', speakingRate: 0.85 }),
      });
      if (res.ok) {
        const { audio } = await res.json();
        const el = new Audio(`data:audio/mp3;base64,${audio}`);
        el.onended = () => setIsPlaying(false);
        await el.play();
        return;
      }
    } catch {
      // fall through
    }

    // Browser TTS fallback
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      setTtsNote('Using browser TTS — add GOOGLE_TTS_API_KEY for higher quality audio.');
      const utterance = new SpeechSynthesisUtterance(cleanedTranscript || 'No transcript available.');
      utterance.rate = 0.85;
      utterance.lang = 'en-US';
      utterance.onend = () => setIsPlaying(false);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } else {
      setIsPlaying(false);
    }
  };

  const labelColor =
    feedback.overallScore >= 80 ? 'text-emerald-400' : feedback.overallScore >= 60 ? 'text-yellow-400' : 'text-red-400';

  return (
    <div className="space-y-5">
      {/* Score header */}
      <div className="bg-gray-900 rounded-2xl p-8 flex flex-col sm:flex-row items-center gap-6">
        <ScoreRing score={feedback.overallScore} />
        <div>
          <div className={`text-2xl font-bold mb-1 ${labelColor}`}>
            {feedback.overallScore >= 80
              ? 'Excellent delivery!'
              : feedback.overallScore >= 60
              ? 'Good progress — keep practicing.'
              : 'Room to grow — review the tips below.'}
          </div>
          <div className="text-gray-400 text-sm">
            {metrics.totalWords} words · {Math.round(metrics.duration)}s · {metrics.pauseCount} pause{metrics.pauseCount !== 1 ? 's' : ''} detected
          </div>
        </div>
      </div>

      {/* Pace + Fillers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-gray-900 rounded-xl p-5">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Pace</div>
          <div className="text-2xl font-bold mb-1">{metrics.wpm} WPM</div>
          <div
            className={`text-sm font-medium mb-2 ${
              feedback.paceRating === 'good' ? 'text-emerald-400' : 'text-yellow-400'
            }`}
          >
            {feedback.paceRating === 'too slow' ? '⬇ Too Slow' : feedback.paceRating === 'too fast' ? '⬆ Too Fast' : '✓ Good Pace'}
          </div>
          <p className="text-sm text-gray-400">{feedback.paceMessage}</p>
        </div>

        <div className="bg-gray-900 rounded-xl p-5">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Filler Words</div>
          <div className="text-2xl font-bold mb-1">{metrics.fillerWordCount} detected</div>
          <div className="text-sm text-gray-500 mb-2">{metrics.fillerWordRate.toFixed(1)}% of all words</div>
          <p className="text-sm text-gray-400">{feedback.fillerMessage}</p>
        </div>
      </div>

      {/* Filler word breakdown */}
      {Object.keys(metrics.fillerWordsFound).length > 0 && (
        <div className="bg-gray-900 rounded-xl p-5">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Filler Breakdown</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(metrics.fillerWordsFound)
              .sort(([, a], [, b]) => b - a)
              .map(([word, count]) => (
                <span key={word} className="bg-red-900/50 text-red-300 rounded-full px-3 py-1 text-sm">
                  &ldquo;{word}&rdquo; &times; {count}
                </span>
              ))}
          </div>
        </div>
      )}

      {/* Tips */}
      {feedback.tips.length > 0 && (
        <div className="bg-gray-900 rounded-xl p-5">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Improvement Tips</div>
          <ul className="space-y-2">
            {feedback.tips.map((tip, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <span className="text-emerald-400 mt-0.5 shrink-0">→</span>
                <span className="text-gray-300">{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Transcript with playback */}
      {transcript && (
        <div className="bg-gray-900 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Your Transcript</div>
            <button
              onClick={playCleanVersion}
              className="text-sm bg-blue-900/60 hover:bg-blue-800/70 text-blue-300 px-3 py-1 rounded-full transition-colors"
            >
              {isPlaying ? '⏹ Stop' : '🔊 Hear Clean Version'}
            </button>
          </div>
          <div
            className="text-sm leading-relaxed text-gray-300"
            dangerouslySetInnerHTML={{ __html: highlightFillers(transcript) }}
          />
          <p className="text-xs text-gray-600 mt-3">Filler words highlighted in red</p>
          {ttsNote && <p className="text-xs text-yellow-600 mt-1">{ttsNote}</p>}
        </div>
      )}
    </div>
  );
}
