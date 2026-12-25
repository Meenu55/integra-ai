"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  formatLiveCaptionsForCopy,
  formatLiveCaptionTimestamp,
  type LiveCaption,
} from "../../utils/live-captions";

interface Props {
  captions: LiveCaption[];
  onClear: () => void;
}

export const LiveCaptionsPanel = ({ captions, onClear }: Props) => {
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true);
  const [isCopying, setIsCopying] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);

  useEffect(() => {
    if (autoScrollEnabled && scrollContainerRef.current) {
      const container = scrollContainerRef.current;
      container.scrollTop = container.scrollHeight;
      lastScrollTopRef.current = container.scrollTop;
    }
  }, [autoScrollEnabled, captions]);

  const handleCopy = async () => {
    if (isCopying || captions.length === 0) return;

    if (typeof navigator.clipboard?.writeText !== "function") {
      toast.error("Clipboard access is unavailable in this browser.");
      return;
    }

    setIsCopying(true);
    try {
      await navigator.clipboard.writeText(formatLiveCaptionsForCopy(captions));
      toast.success("Live captions copied to clipboard.");
    } catch {
      toast.error(
        "Could not copy the live captions. Check clipboard permissions and try again."
      );
    } finally {
      setIsCopying(false);
    }
  };

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const scrolledUp = container.scrollTop < lastScrollTopRef.current;
    lastScrollTopRef.current = container.scrollTop;

    if (scrolledUp) {
      setAutoScrollEnabled(false);
    } else if (distanceFromBottom < 40) {
      setAutoScrollEnabled(true);
    }
  };

  const scrollToLatest = () => {
    setAutoScrollEnabled(true);
    if (scrollContainerRef.current) {
      const container = scrollContainerRef.current;
      container.scrollTop = container.scrollHeight;
      lastScrollTopRef.current = container.scrollTop;
    }
  };

  return (
    <section
      id="live-captions-panel"
      aria-labelledby="live-captions-heading"
      className="flex h-[min(34vh,280px)] min-h-40 w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101213] sm:h-full sm:min-h-0 sm:w-80"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <h2
            id="live-captions-heading"
            className="text-sm font-semibold text-white"
          >
            Live captions
          </h2>
          <p className="text-xs text-white/60" aria-live="polite">
            {captions.length} {captions.length === 1 ? "caption" : "captions"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={captions.length === 0 || isCopying}
            aria-label="Copy live captions"
            className="rounded-md px-2 py-1 text-xs text-white/80 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            {isCopying ? "Copying…" : "Copy"}
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={captions.length === 0}
            aria-label="Clear live captions"
            className="rounded-md px-2 py-1 text-xs text-white/80 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            Clear
          </button>
        </div>
      </header>

      <div
        ref={scrollContainerRef}
        role="log"
        aria-label="Live caption transcript"
        aria-relevant="additions"
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
      >
        {captions.length === 0 ? (
          <p className="py-5 text-center text-sm text-white/55" role="status">
            Captions will appear here as people speak.
          </p>
        ) : (
          <ol className="flex flex-col gap-4">
            {captions.map((caption, index) => {
              const timestamp = formatLiveCaptionTimestamp(caption.startTime);
              const isValidTimestamp = Number.isFinite(
                new Date(caption.startTime).getTime()
              );

              return (
                <li
                  key={`${caption.speakerId}/${caption.startTime}/${index}`}
                  className="flex flex-col gap-1"
                >
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-xs font-semibold text-sky-200">
                      {caption.speakerName}
                    </span>
                    <time
                      className="shrink-0 text-[11px] tabular-nums text-white/50"
                      dateTime={
                        isValidTimestamp ? caption.startTime : undefined
                      }
                      aria-label={`Caption at ${timestamp}`}
                    >
                      {timestamp}
                    </time>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-white/90">
                    {caption.text}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {!autoScrollEnabled && captions.length > 0 && (
        <button
          type="button"
          onClick={scrollToLatest}
          className="shrink-0 border-t border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200"
        >
          Jump to latest captions
        </button>
      )}
    </section>
  );
};
