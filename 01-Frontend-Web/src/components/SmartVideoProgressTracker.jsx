import React, { useState, useEffect, useRef, useCallback } from "react";
import { apiService } from "../services/api";
import { useLanguage, useBilingualText } from "../contexts/LanguageContext";
import { computeVideoCompletion } from "../utils/phase1Helpers";

/**
 * SmartVideoProgressTracker
 * Observes nested <video> playback events (loadedmetadata, timeupdate, pause, ended),
 * persists genuine watch progress to the backend every 10 seconds and on pause/end/unmount,
 * offers a working resume prompt, and tracks lesson completion (>=85% watched).
 */
export function SmartVideoProgressTracker({
  contentId,
  roomId,
  courseId,
  totalDurationSeconds = 0,
  onProgressUpdate,
  children
}) {
  const { direction } = useLanguage();
  const bt = useBilingualText();
  const [lastPosition, setLastPosition] = useState(0);
  const [completionPercentage, setCompletionPercentage] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const [showResumeBanner, setShowResumeBanner] = useState(false);

  const containerRef = useRef(null);
  const currentSecondsRef = useRef(0);
  const maxWatchedSecondsRef = useRef(0);
  const durationSecondsRef = useRef(Number(totalDurationSeconds) || 0);
  const lastSavedSecondsRef = useRef(0);

  const persistProgress = useCallback(
    (force = false) => {
      if (!contentId) return;
      const currentPos = Math.floor(currentSecondsRef.current);
      const watched = Math.floor(Math.max(maxWatchedSecondsRef.current, currentPos));
      const total = Math.floor(durationSecondsRef.current || totalDurationSeconds || 0);

      if (!force && (watched < 5 || Math.abs(currentPos - lastSavedSecondsRef.current) < 3)) {
        return;
      }
      if (watched <= 0) {
        return;
      }

      lastSavedSecondsRef.current = currentPos;

      const localMetrics = computeVideoCompletion(watched, total);
      setCompletionPercentage((prev) => Math.max(prev, localMetrics.percentage));
      if (localMetrics.isCompleted) {
        setIsCompleted(true);
      }

      apiService
        .saveVideoProgress({
          contentId,
          roomId,
          courseId,
          watchedSeconds: watched,
          totalDurationSeconds: total > 0 ? total : watched,
          lastPositionSeconds: currentPos
        })
        .then((res) => {
          if (res && typeof res.completionPercentage === "number") {
            setCompletionPercentage(res.completionPercentage);
          }
          if (res && typeof res.isCompleted === "boolean") {
            setIsCompleted(res.isCompleted);
          }
          if (onProgressUpdate) onProgressUpdate(res);
        })
        .catch(() => {});
    },
    [contentId, roomId, courseId, totalDurationSeconds, onProgressUpdate]
  );

  // Load saved progress when content changes
  useEffect(() => {
    if (!contentId) return;
    let active = true;
    currentSecondsRef.current = 0;
    maxWatchedSecondsRef.current = 0;
    lastSavedSecondsRef.current = 0;
    durationSecondsRef.current = Number(totalDurationSeconds) || 0;
    setShowResumeBanner(false);

    apiService
      .getVideoProgress(contentId)
      .then((res) => {
        if (!active || !res) return;
        const savedPos = Number(res.lastPositionSeconds || 0);
        const savedWatched = Number(res.watchedSeconds || savedPos);
        maxWatchedSecondsRef.current = savedWatched;
        if (savedPos > 15 && !res.isCompleted) {
          setLastPosition(savedPos);
          setShowResumeBanner(true);
        }
        setCompletionPercentage(Number(res.completionPercentage || 0));
        setIsCompleted(Boolean(res.isCompleted));
      })
      .catch(() => {});

    const interval = window.setInterval(() => {
      persistProgress(false);
    }, 10000);

    return () => {
      active = false;
      window.clearInterval(interval);
      persistProgress(true);
    };
  }, [contentId, totalDurationSeconds, persistProgress]);

  // Attach listeners to the rendered <video> element inside children
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const findVideo = () => container.querySelector("video");
    const video = findVideo();
    if (!video) return;

    const handleLoadedMetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        durationSecondsRef.current = Math.round(video.duration);
      }
    };

    const handleTimeUpdate = () => {
      if (Number.isFinite(video.currentTime)) {
        currentSecondsRef.current = video.currentTime;
        if (video.currentTime > maxWatchedSecondsRef.current) {
          maxWatchedSecondsRef.current = video.currentTime;
        }
      }
      if (Number.isFinite(video.duration) && video.duration > 0) {
        durationSecondsRef.current = Math.round(video.duration);
      }
    };

    const handlePause = () => persistProgress(true);
    const handleEnded = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        durationSecondsRef.current = Math.round(video.duration);
        currentSecondsRef.current = video.duration;
        maxWatchedSecondsRef.current = video.duration;
      }
      persistProgress(true);
    };

    if (Number.isFinite(video.duration) && video.duration > 0) {
      durationSecondsRef.current = Math.round(video.duration);
    }

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("pause", handlePause);
    video.addEventListener("ended", handleEnded);

    return () => {
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("ended", handleEnded);
    };
  }, [contentId, children, persistProgress]);

  const handleResume = () => {
    setShowResumeBanner(false);
    const video = containerRef.current?.querySelector("video");
    if (video) {
      try {
        video.currentTime = lastPosition;
        video.play?.().catch(() => {});
      } catch {
        // Ignore browser autoplay restrictions
      }
    } else if (typeof window.__ainVideoPlayerSeek === "function") {
      window.__ainVideoPlayerSeek(lastPosition);
    }
  };

  const formatSeconds = (sec) => {
    const mins = Math.floor(sec / 60);
    const remainingSecs = Math.floor(sec % 60);
    return `${mins}:${remainingSecs < 10 ? "0" : ""}${remainingSecs}`;
  };

  return (
    <div ref={containerRef} className="space-y-3" dir={direction}>
      {/* Resume Banner */}
      {showResumeBanner && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 bg-blue-950/80 border border-blue-500/30 rounded-2xl text-xs backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span>⏱️</span>
            <span className="text-slate-300">
              {bt("لقد توقفت في المشاهدة السابقة عند الدقيقة ", "You previously stopped at ")}
              <strong className="text-white font-mono">{formatSeconds(lastPosition)}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResume}
              className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-xs shadow-md transition-colors"
            >
              {bt("استئناف من هنا", "Resume Playback")}
            </button>
            <button
              type="button"
              onClick={() => setShowResumeBanner(false)}
              className="text-slate-400 hover:text-white px-2 py-1 transition-colors"
            >
              {bt("بدء من البداية", "Start Over")}
            </button>
          </div>
        </div>
      )}

      {/* Progress & Completion Bar */}
      <div className="flex items-center justify-between text-xs px-2">
        <div className="flex items-center gap-2">
          <div className="w-32 bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                isCompleted ? "bg-emerald-500" : "bg-blue-500"
              }`}
              style={{ width: `${completionPercentage}%` }}
            />
          </div>
          <span className="font-mono text-slate-400">
            {completionPercentage}% {bt("مكتمل", "completed")}
          </span>
        </div>

        {isCompleted ? (
          <span className="flex items-center gap-1 text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
            {bt("✓ تم إكمال الدرس", "✓ Lesson Completed")}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">
            {bt("يُعتمد الدرس عند إكمال 85% من الفيديو", "Marked complete at 85% watched")}
          </span>
        )}
      </div>

      {children}
    </div>
  );
}


