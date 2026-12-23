import React, { useState, useEffect, useCallback } from 'react';
import { Volume2, Square } from 'lucide-react';

interface SpeakButtonProps {
  text: string;
  language: 'en' | 'hi';
  labelEn?: string;
  labelHi?: string;
  className?: string;
}

/**
 * Bilingual Audio Read-Aloud button (Web Speech API) for elderly and low-literacy citizens.
 * Silently hides itself when the browser does not support speechSynthesis.
 */
export default function SpeakButton({
  text,
  language,
  labelEn = 'Listen',
  labelHi = 'सुनें',
  className = '',
}: SpeakButtonProps) {
  const [speaking, setSpeaking] = useState(false);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const isHi = language === 'hi';

  const stop = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore browser speech errors
    }
    setSpeaking(false);
  }, [supported]);

  useEffect(() => {
    return () => {
      if (supported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [supported]);

  if (!supported || !text.trim()) return null;

  const handleToggle = () => {
    if (speaking) {
      stop();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = isHi ? 'hi-IN' : 'en-IN';
      utterance.rate = 0.92;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeaking(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={speaking ? (isHi ? 'पढ़ना रोकें' : 'Stop reading') : isHi ? labelHi : labelEn}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer print:hidden ${
        speaking
          ? 'border-[#f4511e] bg-orange-50 text-[#f4511e]'
          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
      } ${className}`}
    >
      {speaking ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
      <span>{speaking ? (isHi ? 'रोकें' : 'Stop') : isHi ? labelHi : labelEn}</span>
    </button>
  );
}
