export const FILLER_WORDS = [
  'um', 'uh', 'er', 'ah', 'like', 'so', 'basically', 'literally',
  'actually', 'right', 'you know', 'i mean', 'kind of', 'sort of', 'hmm',
];

export interface SpeechMetrics {
  totalWords: number;
  duration: number;
  wpm: number;
  fillerWordCount: number;
  fillerWordRate: number;
  fillerWordsFound: Record<string, number>;
  pauseCount: number;
}

export interface SpeechFeedback {
  paceRating: 'too slow' | 'good' | 'too fast';
  paceMessage: string;
  fillerMessage: string;
  overallScore: number;
  tips: string[];
}

export function analyzeTranscript(
  transcript: string,
  durationSeconds: number,
  pauseCount: number
): SpeechMetrics {
  const words = transcript.trim().split(/\s+/).filter((w) => w.length > 0);
  const totalWords = words.length;
  const wpm = durationSeconds > 0 ? Math.round((totalWords / durationSeconds) * 60) : 0;

  const fillerWordsFound: Record<string, number> = {};
  let fillerWordCount = 0;
  const lowerTranscript = transcript.toLowerCase();

  for (const filler of FILLER_WORDS) {
    const regex = new RegExp(`\\b${filler}\\b`, 'gi');
    const matches = lowerTranscript.match(regex);
    if (matches && matches.length > 0) {
      fillerWordsFound[filler] = matches.length;
      fillerWordCount += matches.length;
    }
  }

  const fillerWordRate = totalWords > 0 ? (fillerWordCount / totalWords) * 100 : 0;

  return {
    totalWords,
    duration: durationSeconds,
    wpm,
    fillerWordCount,
    fillerWordRate,
    fillerWordsFound,
    pauseCount,
  };
}

export function generateFeedback(metrics: SpeechMetrics): SpeechFeedback {
  const tips: string[] = [];

  let paceRating: 'too slow' | 'good' | 'too fast';
  let paceMessage: string;

  if (metrics.wpm === 0 || metrics.totalWords < 5) {
    paceRating = 'too slow';
    paceMessage = 'Not enough speech detected to measure pace.';
  } else if (metrics.wpm < 110) {
    paceRating = 'too slow';
    paceMessage = `Your pace of ${metrics.wpm} WPM is too slow. Aim for 130–160 WPM for natural, engaging delivery.`;
    tips.push('Speak with more energy — project your voice and reduce over-long pauses between words.');
    tips.push('Practice reading passages aloud at a brisk but comfortable tempo.');
  } else if (metrics.wpm > 180) {
    paceRating = 'too fast';
    paceMessage = `Your pace of ${metrics.wpm} WPM is too fast. Slow down to 130–160 WPM so listeners can follow along.`;
    tips.push('Pause intentionally after key points — silence gives your audience time to absorb the message.');
    tips.push('Take a breath between major ideas to naturally regulate your pace.');
  } else {
    paceRating = 'good';
    paceMessage = `Great pace! Your ${metrics.wpm} WPM is in the ideal 130–160 WPM range.`;
  }

  let fillerMessage: string;
  if (metrics.fillerWordRate > 10) {
    fillerMessage = `High filler usage: ${metrics.fillerWordCount} filler words (${metrics.fillerWordRate.toFixed(1)}% of total). Replace fillers with intentional silence.`;
    tips.push('When you feel the urge to say "um" or "uh," pause silently instead — a pause sounds confident, a filler does not.');
    tips.push('Record yourself daily and track filler counts — awareness is the first step to elimination.');
  } else if (metrics.fillerWordRate > 5) {
    fillerMessage = `Moderate filler usage: ${metrics.fillerWordCount} filler words detected. You're on the right track — keep reducing them.`;
    tips.push('Prepare your key points in advance so you feel confident and reach for fewer fillers mid-sentence.');
  } else if (metrics.fillerWordCount > 0) {
    fillerMessage = `Good job keeping filler words low: only ${metrics.fillerWordCount} detected (${metrics.fillerWordRate.toFixed(1)}%).`;
  } else {
    fillerMessage = 'Excellent! Zero filler words detected — clean, confident delivery.';
  }

  // Score: 100 base, deduct for pace, fillers, and short sessions
  let score = 100;

  if (metrics.totalWords < 10) {
    score -= 30;
  } else {
    if (metrics.wpm < 100 || metrics.wpm > 200) score -= 25;
    else if (metrics.wpm < 120 || metrics.wpm > 175) score -= 15;
    else if (metrics.wpm < 130 || metrics.wpm > 162) score -= 5;

    if (metrics.fillerWordRate > 15) score -= 35;
    else if (metrics.fillerWordRate > 10) score -= 25;
    else if (metrics.fillerWordRate > 5) score -= 12;
    else if (metrics.fillerWordRate > 2) score -= 4;

    // Excessive pausing relative to word count
    const pauseRatio = metrics.totalWords > 0 ? metrics.pauseCount / metrics.totalWords : 0;
    if (pauseRatio > 0.3) score -= 10;
  }

  score = Math.max(0, Math.round(score));

  return { paceRating, paceMessage, fillerMessage, overallScore: score, tips };
}
