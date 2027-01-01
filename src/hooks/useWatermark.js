import { useState, useEffect, useRef, useCallback } from "react";

export function useWatermark({
  activeModule,
  currentQuestionIndex,
  isFinished,
  isReviewing,
}) {
  const [watermarkOffset, setWatermarkOffset] = useState({ x: 0, y: 0 });
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.012);
  const hideTimerRef = useRef(null);

  // FUNC-010: Stable callback identity + cleanup of pending hide timer.
  const triggerWatermarkVisibility = useCallback(() => {
    setWatermarkOpacity(0.35);
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = setTimeout(() => {
      setWatermarkOpacity(0.012);
      hideTimerRef.current = null;
    }, 15000);
  }, []);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const isTestActive = activeModule && currentQuestionIndex >= 0 && !isFinished && !isReviewing;
    if (isTestActive) {
      const interval = setInterval(() => {
        setWatermarkOffset({
          x: Math.floor(Math.random() * 40) - 20,
          y: Math.floor(Math.random() * 40) - 20,
        });
      }, 20000);
      return () => clearInterval(interval);
    }
  }, [activeModule, currentQuestionIndex, isFinished, isReviewing]);

  return {
    watermarkOffset,
    watermarkOpacity,
    triggerWatermarkVisibility,
  };
}
