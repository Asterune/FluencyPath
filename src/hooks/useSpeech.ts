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

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

export function useSpeech(accent: 'en-US' | 'en-GB' = 'en-US', rate = 1.0) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sttError, setSttError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const sttSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopSpeaking = useCallback(() => {
    if (!ttsSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setSpeakingText(null);
  }, [ttsSupported]);

  const speak = useCallback(
    (text: string) => {
      if (!ttsSupported || !text.trim()) return;
      window.speechSynthesis.cancel();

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

      utterance.onstart = () => {
        setIsSpeaking(true);
        setSpeakingText(text);
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        setSpeakingText(null);
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        setSpeakingText(null);
      };

      window.speechSynthesis.speak(utterance);
    },
    [accent, rate, ttsSupported]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors when already inactive
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (onFinalTranscript: (transcript: string) => void) => {
      if (!sttSupported) {
        setSttError('当前浏览器暂不支持语音识别，请直接输入英文或改用 Chrome / Edge / Safari。');
        return;
      }

      stopSpeaking();
      setSttError(null);
      setInterimTranscript('');

      const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Ctor) return;

      const recognition = new Ctor();
      recognition.lang = accent;
      recognition.continuous = false;
      recognition.interimResults = true;

      let finalText = '';

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += chunk + ' ';
          } else {
            interim += chunk;
          }
        }
        setInterimTranscript((finalText + interim).trim());
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setSttError('麦克风权限未开启，请在浏览器设置中允许麦克风访问。');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setSttError('语音识别暂时中断，请再试一次或直接输入文字。');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        const committed = finalText.trim();
        setInterimTranscript('');
        if (committed) {
          onFinalTranscript(committed);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
        setSttError('无法启动麦克风录音，请重试。');
      }
    },
    [accent, stopSpeaking, sttSupported]
  );

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (ttsSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [ttsSupported]);

  return {
    sttSupported,
    ttsSupported,
    isListening,
    isSpeaking,
    speakingText,
    interimTranscript,
    sttError,
    speak,
    stopSpeaking,
    startListening,
    stopListening,
    clearSttError: () => setSttError(null),
  };
}
