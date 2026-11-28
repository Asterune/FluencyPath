import {useCallback, useEffect, useRef, useState} from 'react';

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: {transcript: string};
    };
  };
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onend: (() => void) | null;
}

const BAR_COUNT = 16;
const IDLE_BARS = new Array<number>(BAR_COUNT).fill(0.14);

export function useVoiceCall(accent: 'en-US' | 'en-GB' = 'en-US', rate = 1.0) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sttError, setSttError] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>(IDLE_BARS);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalBufferRef = useRef('');
  const interimBufferRef = useRef('');
  const commitCallbackRef = useRef<((text: string) => void) | null>(null);
  const manualStopRef = useRef(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const speakAnimRef = useRef<number | null>(null);
  const speakFallbackTimerRef = useRef<number | null>(null);

  const sttSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const getAudioContext = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;
      if (Ctx) {
        audioCtxRef.current = new Ctx();
      }
    }
    if (audioCtxRef.current?.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playTone = useCallback(
    (freqs: number[], durationSec = 0.14, gainPeak = 0.04) => {
      try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.09);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
          gain.gain.exponentialRampToValueAtTime(gainPeak, now + idx * 0.09 + 0.02);
          gain.gain.exponentialRampToValueAtTime(
            0.0001,
            now + idx * 0.09 + durationSec
          );
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.09);
          osc.stop(now + idx * 0.09 + durationSec + 0.02);
        });
      } catch {
        // Ignore autoplay restrictions before user gesture
      }
    },
    [getAudioContext]
  );

  const playConnectTone = useCallback(() => {
    playTone([523.25, 659.25], 0.16, 0.045);
  }, [playTone]);

  const playListenCue = useCallback(() => {
    playTone([587.33], 0.09, 0.03);
  }, [playTone]);

  const playEndCallTone = useCallback(() => {
    playTone([523.25, 392.0], 0.18, 0.045);
  }, [playTone]);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setAudioLevels(IDLE_BARS);
  }, []);

  const startMicMeter = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return;
    }
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      mediaStreamRef.current = stream;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const half = BAR_COUNT / 2;

      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        const nextBars = new Array<number>(BAR_COUNT);
        for (let i = 0; i < half; i++) {
          const bin = Math.min(dataArray.length - 1, i + 1);
          const norm = Math.max(0.14, Math.min(1, dataArray[bin] / 185));
          // Mirror symmetrically from center outward for an authentic voice call wave
          nextBars[half - 1 - i] = norm;
          nextBars[half + i] = norm;
        }
        setAudioLevels(nextBars);
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Fallback gracefully if getUserMedia visualizer isn't granted separately
    }
  }, [getAudioContext]);

  const stopSpeakWave = useCallback(() => {
    if (speakAnimRef.current !== null) {
      cancelAnimationFrame(speakAnimRef.current);
      speakAnimRef.current = null;
    }
    setAudioLevels(IDLE_BARS);
  }, []);

  const startSpeakWave = useCallback(() => {
    stopSpeakWave();
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const nextBars = Array.from({length: BAR_COUNT}, (_, i) => {
        const distFromCenter = Math.abs(i - (BAR_COUNT - 1) / 2) / (BAR_COUNT / 2);
        const envelope = 1 - distFromCenter * 0.62;
        const wave =
          0.42 +
          0.32 * Math.sin(t * 7.2 + i * 0.65) +
          0.2 * Math.cos(t * 11.4 - i * 0.4);
        return Math.max(0.14, Math.min(0.98, wave * envelope));
      });
      setAudioLevels(nextBars);
      speakAnimRef.current = requestAnimationFrame(tick);
    };
    speakAnimRef.current = requestAnimationFrame(tick);
  }, [stopSpeakWave]);

  const stopSpeaking = useCallback(() => {
    if (speakFallbackTimerRef.current !== null) {
      window.clearTimeout(speakFallbackTimerRef.current);
      speakFallbackTimerRef.current = null;
    }
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    stopSpeakWave();
    setIsSpeaking(false);
  }, [stopSpeakWave, ttsSupported]);

  const speak = useCallback(
    (text: string, onComplete?: () => void) => {
      if (!ttsSupported || !text.trim()) {
        onComplete?.();
        return;
      }

      stopSpeaking();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = accent;
      utterance.rate = rate;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find(
          (v) =>
            v.lang.toLowerCase() === accent.toLowerCase() &&
            /natural|google|samantha|daniel|alex|aria|serena/i.test(v.name)
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(accent.toLowerCase())) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (preferred) {
        utterance.voice = preferred;
      }

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (speakFallbackTimerRef.current !== null) {
          window.clearTimeout(speakFallbackTimerRef.current);
          speakFallbackTimerRef.current = null;
        }
        stopSpeakWave();
        setIsSpeaking(false);
        onComplete?.();
      };

      utterance.onstart = () => {
        setIsSpeaking(true);
        startSpeakWave();
      };
      utterance.onend = finish;
      utterance.onerror = finish;

      // Safety timer in case mobile Safari/Chrome drops onend
      const estimatedMs = Math.max(4000, Math.round((text.length / 11) * (1000 / rate)) + 4500);
      speakFallbackTimerRef.current = window.setTimeout(finish, estimatedMs);

      setIsSpeaking(true);
      startSpeakWave();
      window.speechSynthesis.speak(utterance);
    },
    [accent, rate, startSpeakWave, stopSpeakWave, stopSpeaking, ttsSupported]
  );

  const stopListening = useCallback(
    (commitIfPresent = false) => {
      manualStopRef.current = !commitIfPresent;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopMeter();
      setIsListening(false);
    },
    [stopMeter]
  );

  const startListening = useCallback(
    (onFinalTranscript: (transcript: string) => void) => {
      if (!sttSupported) {
        setSttError(
          '当前浏览器暂不支持麦克风语音识别，可点击下方键盘按钮输入文字，或使用 Chrome / Edge / Safari 体验完整语音通话。'
        );
        return;
      }

      stopSpeaking();
      setSttError(null);
      finalBufferRef.current = '';
      interimBufferRef.current = '';
      commitCallbackRef.current = onFinalTranscript;
      manualStopRef.current = false;
      setInterimTranscript('');

      const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Ctor) return;

      const recognition = new Ctor();
      recognition.lang = accent;
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalBufferRef.current = `${finalBufferRef.current} ${chunk}`.trim();
          } else {
            interim += chunk;
          }
        }
        interimBufferRef.current = interim.trim();
        setInterimTranscript(
          `${finalBufferRef.current} ${interimBufferRef.current}`.trim()
        );
      };

      recognition.onerror = (event) => {
        stopMeter();
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setSttError('请允许浏览器使用麦克风权限，以开启实时语音通话。');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setSttError('收音暂时中断，请轻点麦克风继续说话。');
        }
      };

      recognition.onend = () => {
        stopMeter();
        setIsListening(false);
        const combined = `${finalBufferRef.current} ${interimBufferRef.current}`.trim();
        finalBufferRef.current = '';
        interimBufferRef.current = '';
        setInterimTranscript('');
        if (!manualStopRef.current && combined && commitCallbackRef.current) {
          commitCallbackRef.current(combined);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setIsListening(true);
        playListenCue();
        void startMicMeter();
      } catch {
        setIsListening(false);
        setSttError('麦克风启动失败，请重试。');
      }
    },
    [accent, playListenCue, startMicMeter, stopMeter, stopSpeaking, sttSupported]
  );

  const cleanup = useCallback(() => {
    manualStopRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }
    stopSpeaking();
    stopMeter();
    setIsListening(false);
    setInterimTranscript('');
  }, [stopMeter, stopSpeaking]);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    sttSupported,
    ttsSupported,
    isListening,
    isSpeaking,
    interimTranscript,
    sttError,
    audioLevels,
    speak,
    stopSpeaking,
    startListening,
    stopListening,
    playConnectTone,
    playEndCallTone,
    cleanup,
    clearSttError: () => setSttError(null),
  };
}
