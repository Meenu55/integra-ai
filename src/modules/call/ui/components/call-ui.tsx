"use client";

import { useRef, useState } from "react";
import { CallingState, StreamTheme, useCall } from "@stream-io/video-react-sdk";

import { CallLobby } from "./call-lobby";
import { CallActive } from "./call-active";
import { CallEnded } from "./call-ended";

interface Props {
  meetingName: string;
  agentId: string;
  agentName: string;
}

export const CallUI = ({ meetingName, agentId, agentName }: Props) => {
  const call = useCall();
  const [show, setShow] = useState<"lobby" | "call" | "ended">("lobby");
  const leaving = useRef(false);

  const handleJoin = async () => {
    if (!call) return;

    await call.join();
    setShow("call");
  };

  const handleLeave = async () => {
    if (!call || leaving.current) return;

    leaving.current = true;

    try {
      if (call.state.callingState !== CallingState.LEFT) {
        // Only the host ends the meeting for everyone. Anyone else just
        // leaves, so the rest of the call keeps going.
        if (call.isCreatedByMe) {
          try {
            await call.endCall();
          } catch (error) {
            console.error("Failed to end Stream call:", error);
          }
        }

        if (call.state.callingState !== CallingState.LEFT) {
          try {
            await call.leave();
          } catch (error) {
            console.error("Failed to leave Stream call:", error);
          }
        }
      }
    } finally {
      setShow("ended");
    }
  };

  return (
    <StreamTheme className="h-full">
      {show === "lobby" && <CallLobby onJoin={handleJoin} />}
      {show === "call" && (
        <CallActive
          onLeave={handleLeave}
          meetingName={meetingName}
          agentId={agentId}
          agentName={agentName}
        />
      )}
      {show === "ended" && <CallEnded meetingName={meetingName} />}
    </StreamTheme>
  );
};
