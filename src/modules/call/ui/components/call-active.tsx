"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

import {
  CallControls,
  SpeakerLayout,
  useCallStateHooks,
} from "@stream-io/video-react-sdk";

import { formatCallDuration } from "../../utils/call-duration";

interface Props {
  onLeave: () => Promise<void>;
  meetingName: string;
  agentId: string;
  agentName: string;
}

const StatusBadge = ({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className: string;
  label: string;
}) => (
  <span
    aria-label={label}
    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-xs font-medium ${className}`}
  >
    {children}
  </span>
);

export const CallActive = ({
  onLeave,
  meetingName,
  agentId,
  agentName,
}: Props) => {
  const router = useRouter();
  const {
    useParticipants,
    useCallSession,
    useIsCallRecordingInProgress,
    useIsCallTranscribingInProgress,
  } = useCallStateHooks();

  const participants = useParticipants();
  const session = useCallSession();
  const isRecording = useIsCallRecordingInProgress();
  const isTranscribing = useIsCallTranscribingInProgress();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const mountedAt = useRef(Date.now());

  useEffect(() => {
    const sessionStartedAt = session?.started_at
      ? new Date(String(session.started_at)).getTime()
      : Number.NaN;
    const startedAt = Number.isFinite(sessionStartedAt)
      ? sessionStartedAt
      : mountedAt.current;

    const updateDuration = () => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
      );
    };

    updateDuration();
    const intervalId = window.setInterval(updateDuration, 1000);

    return () => window.clearInterval(intervalId);
  }, [session?.started_at]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  const agentParticipant = participants.find(
    (participant) => participant.userId === agentId
  );
  const agentStatus = !agentParticipant
    ? "Connecting…"
    : agentParticipant.isSpeaking
      ? "Speaking"
      : "Listening";

  const handleNavigation = async () => {
    if (!window.confirm("Are you sure you want to leave this meeting?")) {
      return;
    }

    try {
      await onLeave();
      router.push("/");
    } catch (error) {
      console.error("Failed to leave meeting:", error);
    }
  };

  return (
    <div className="flex h-full flex-col justify-between gap-3 p-3 text-white sm:gap-4 sm:p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl bg-[#101213] p-3 sm:gap-4 sm:rounded-full sm:p-4">
        <button
          type="button"
          onClick={handleNavigation}
          aria-label="Leave meeting and return home"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 p-1"
        >
          <Image src="/logo.svg" width={22} height={22} alt="Logo" />
        </button>

        <h4
          title={meetingName}
          className="min-w-0 flex-1 basis-32 truncate text-sm sm:max-w-md sm:text-base"
        >
          {meetingName}
        </h4>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StatusBadge
            label={`Call duration ${formatCallDuration(elapsedSeconds)}`}
            className="border-white/10 bg-white/5 font-mono tabular-nums text-white/90"
          >
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-emerald-400"
            />
            <span>{formatCallDuration(elapsedSeconds)}</span>
          </StatusBadge>

          {isRecording && (
            <StatusBadge
              label="Call recording is active"
              className="border-red-400/20 bg-red-500/10 text-red-200"
            >
              <span
                aria-hidden="true"
                className="size-1.5 animate-pulse rounded-full bg-red-400"
              />
              REC
            </StatusBadge>
          )}

          {isTranscribing && (
            <StatusBadge
              label="Live transcription is active"
              className="border-sky-400/20 bg-sky-500/10 text-sky-200"
            >
              CC
            </StatusBadge>
          )}

          <StatusBadge
            label={`${agentName}: ${agentStatus}`}
            className="max-w-full border-violet-300/20 bg-violet-400/10 text-violet-100"
          >
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full bg-violet-300"
            />
            <span className="max-w-28 truncate sm:max-w-40">
              {agentName}: {agentStatus}
            </span>
          </StatusBadge>
          <span
            className="sr-only"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {agentName} is {agentStatus}
          </span>
        </div>
      </div>

      <SpeakerLayout />

      <div className="rounded-full bg-[#101213] px-4">
        <CallControls onLeave={onLeave} />
      </div>
    </div>
  );
};
