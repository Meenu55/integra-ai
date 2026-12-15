"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircleIcon,
  CameraIcon,
  HeadphonesIcon,
  LogInIcon,
  MicIcon,
} from "lucide-react";
import {
  DefaultVideoPlaceholder,
  StreamVideoParticipant,
  ToggleAudioPreviewButton,
  ToggleVideoPreviewButton,
  useCallStateHooks,
  VideoPreview,
} from "@stream-io/video-react-sdk";

import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { generateAvatarUri } from "@/lib/avatar";

import "@stream-io/video-react-sdk/dist/css/styles.css";

interface Props {
  onJoin: () => void;
}

const DisabledVideoPreview = () => {
  const { data } = authClient.useSession();

  return (
    <DefaultVideoPlaceholder
      participant={
        {
          name: data?.user.name ?? "",
          image:
            data?.user.image ??
            generateAvatarUri({
              seed: data?.user.name ?? "",
              variant: "initials",
            }),
        } as StreamVideoParticipant
      }
    />
  );
};

const AudioLevelMeter = ({
  mediaStream,
  isMuted,
}: {
  mediaStream?: MediaStream | null;
  isMuted: boolean;
}) => {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    if (!mediaStream || isMuted || mediaStream.getAudioTracks().length === 0) {
      setLevel(0);
      return;
    }

    const AudioContextConstructor =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioContextConstructor) return;

    const audioContext = new AudioContextConstructor();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    const source = audioContext.createMediaStreamSource(mediaStream);
    source.connect(analyser);

    const samples = new Uint8Array(analyser.fftSize);
    let animationFrame = 0;
    let active = true;

    const measureLevel = () => {
      if (!active) return;

      analyser.getByteTimeDomainData(samples);
      let sum = 0;

      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        sum += normalized * normalized;
      }

      const rms = Math.sqrt(sum / samples.length);
      setLevel(Math.min(100, Math.round(rms * 320)));
      animationFrame = window.requestAnimationFrame(measureLevel);
    };

    void audioContext.resume().then(measureLevel).catch(() => setLevel(0));

    return () => {
      active = false;
      window.cancelAnimationFrame(animationFrame);
      source.disconnect();
      analyser.disconnect();
      void audioContext.close();
    };
  }, [mediaStream, isMuted]);

  return (
    <div className="flex items-center gap-3" aria-label={`Microphone input level ${level} percent`}>
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={level}
        aria-label="Microphone input level"
      >
        <div
          className="h-full rounded-full bg-emerald-500 transition-[width] duration-75"
          style={{ width: `${level}%` }}
        />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">
        {isMuted ? "Muted" : `${level}%`}
      </span>
    </div>
  );
};

export const CallLobby = ({ onJoin }: Props) => {
  const { useCameraState, useMicrophoneState, useSpeakerState } =
    useCallStateHooks();

  const {
    camera,
    devices: cameraDevices = [],
    selectedDevice: selectedCamera,
    hasBrowserPermission: hasCameraPermission,
  } = useCameraState();

  const {
    microphone,
    devices: microphoneDevices = [],
    selectedDevice: selectedMicrophone,
    mediaStream,
    isMute: isMicrophoneMuted,
    hasBrowserPermission: hasMicPermission,
  } = useMicrophoneState();

  const {
    speaker,
    devices: speakerDevices = [],
    selectedDevice: selectedSpeaker,
    isDeviceSelectionSupported,
  } = useSpeakerState();

  const [deviceError, setDeviceError] = useState("");

  const selectDevice = async (
    action: () => Promise<unknown>,
    deviceName: string,
  ) => {
    setDeviceError("");

    try {
      await action();
    } catch (error) {
      console.error(`Failed to select ${deviceName}:`, error);
      setDeviceError(`Could not switch ${deviceName}. Check device permissions and try again.`);
    }
  };

  const hasBrowserMediaPermission = hasCameraPermission && hasMicPermission;

  return (
    <div className="flex h-full flex-col items-center justify-center bg-radial from-sidebar-accent to-sidebar">
      <div className="flex flex-1 items-center justify-center px-4 py-4">
        <div className="flex w-full max-w-xl flex-col items-center justify-center gap-y-5 rounded-lg bg-background p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-y-2 text-center">
            <h6 className="text-lg font-medium">Ready to join?</h6>
            <p className="text-sm text-muted-foreground">
              Check your camera, microphone, and speaker before joining.
            </p>
          </div>

          <div className="w-full max-w-md overflow-hidden rounded-lg bg-muted">
            <VideoPreview
              DisabledVideoPreview={
                hasBrowserMediaPermission
                  ? DisabledVideoPreview
                  : () => (
                      <div className="flex min-h-48 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                        <AlertCircleIcon className="size-6" />
                        Allow camera and microphone permissions in your browser
                        to preview your devices.
                      </div>
                    )
              }
            />
          </div>

          <div className="flex items-center gap-x-2">
            <ToggleAudioPreviewButton />
            <ToggleVideoPreviewButton />
          </div>

          <div className="w-full space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <MicIcon className="size-4" />
                <label htmlFor="lobby-microphone">Microphone</label>
              </div>
              <Select
                value={selectedMicrophone || ""}
                onValueChange={(deviceId) =>
                  selectDevice(
                    () => microphone.select(deviceId),
                    "microphone",
                  )
                }
                disabled={!hasMicPermission || microphoneDevices.length === 0}
              >
                <SelectTrigger id="lobby-microphone" className="w-full">
                  <SelectValue
                    placeholder={
                      hasMicPermission
                        ? "No microphone found"
                        : "Microphone permission required"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {microphoneDevices.map((device, index) => (
                    <SelectItem
                      key={device.deviceId}
                      value={device.deviceId}
                    >
                      {device.label || `Microphone ${index + 1}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <AudioLevelMeter
                mediaStream={mediaStream}
                isMuted={isMicrophoneMuted}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <CameraIcon className="size-4" />
                <label htmlFor="lobby-camera">Camera</label>
              </div>
              <Select
                value={selectedCamera || ""}
                onValueChange={(deviceId) =>
                  selectDevice(() => camera.select(deviceId), "camera")
                }
                disabled={!hasCameraPermission || cameraDevices.length === 0}
              >
                <SelectTrigger id="lobby-camera" className="w-full">
                  <SelectValue
                    placeholder={
                      hasCameraPermission
                        ? "No camera found"
                        : "Camera permission required"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {cameraDevices.map((device, index) => (
                    <SelectItem
                      key={device.deviceId}
                      value={device.deviceId}
                    >
                      {device.label || `Camera ${index + 1}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isDeviceSelectionSupported && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <HeadphonesIcon className="size-4" />
                  <label htmlFor="lobby-speaker">Speaker</label>
                </div>
                <Select
                  value={selectedSpeaker || ""}
                  onValueChange={(deviceId) =>
                    selectDevice(() => speaker.select(deviceId), "speaker")
                  }
                  disabled={speakerDevices.length === 0}
                >
                  <SelectTrigger id="lobby-speaker" className="w-full">
                    <SelectValue placeholder="No speaker output devices found" />
                  </SelectTrigger>
                  <SelectContent>
                    {speakerDevices.map((device, index) => (
                      <SelectItem
                        key={device.deviceId}
                        value={device.deviceId}
                      >
                        {device.label || `Speaker ${index + 1}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {!hasMicPermission && (
              <p className="text-xs text-muted-foreground">
                Microphone access is unavailable. Check your browser site
                permissions to enable audio input.
              </p>
            )}

            {deviceError && (
              <p role="alert" className="text-sm text-destructive">
                {deviceError}
              </p>
            )}
          </div>

          <div className="flex w-full justify-between gap-x-2">
            <Button asChild variant="ghost">
              <Link href="/meetings">Cancel</Link>
            </Button>
            <Button onClick={onJoin}>
              <LogInIcon />
              Join Call
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
