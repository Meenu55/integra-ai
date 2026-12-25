
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Markdown from "react-markdown";
import { toast } from "sonner";
import {
  BookOpenTextIcon,
  FileTextIcon,
  FileVideoIcon,
  ClockFadingIcon,
  SparklesIcon,
  CopyIcon,
  ListChecksIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GeneratedAvatar } from "@/components/generated-avatar";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { MeetingGetOne } from "../../types";
import { format } from "date-fns";
import { formatDuration } from "@/lib/utils";
import { Transcript } from "./transcript";
import { ChatProvider } from "./chat-provider";
import { DecisionRegister } from "./decision-register";

interface Props {
  data: MeetingGetOne;
}

export const CompletedState = ({ data }: Props) => {
  const [activeTab, setActiveTab] = useState("summary");
  const [currentTimeMs, setCurrentTimeMs] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingSeekRef = useRef<number | null>(null);

  const seekPendingTimestamp = useCallback((video: HTMLVideoElement) => {
    const targetSeconds = pendingSeekRef.current;

    if (targetSeconds === null || video.readyState < 1) {
      return;
    }

    try {
      const duration = video.duration;
      const seekTime = Number.isFinite(duration)
        ? Math.min(targetSeconds, Math.max(0, duration))
        : targetSeconds;

      video.currentTime = seekTime;
      setCurrentTimeMs(seekTime * 1000);
      pendingSeekRef.current = null;
    } catch {
      pendingSeekRef.current = null;
      toast.error("Unable to seek to this recording timestamp.");
    }
  }, []);

  const handleTimestampClick = (timestampMs: number) => {
    if (!data.recordingUrl) {
      toast.error("Recording is not available for this meeting.");
      return;
    }

    if (!Number.isFinite(timestampMs) || timestampMs < 0) {
      toast.error("Invalid transcript timestamp.");
      return;
    }

    // Transcript timestamps are in milliseconds.
    pendingSeekRef.current = timestampMs / 1000;
    setCurrentTimeMs(timestampMs);

    // Open the recording tab.
    setActiveTab("recording");

    // Seek immediately if video metadata is already available.
    const video = videoRef.current;

    if (video && video.readyState >= 1) {
      seekPendingTimestamp(video);
    }
  };

  // Handle cases where the video becomes ready after switching tabs.
  useEffect(() => {
    if (activeTab !== "recording") {
      return;
    }

    const video = videoRef.current;

    if (video && video.readyState >= 1) {
      seekPendingTimestamp(video);
    }
  }, [activeTab, seekPendingTimestamp]);

  const handleCopySummary = useCallback(async () => {
    const summary = data.summary;

    if (typeof summary !== "string" || summary.trim().length === 0) {
      toast.error("There is no meeting summary to copy.");
      return;
    }

    if (
      typeof navigator === "undefined" ||
      typeof navigator.clipboard?.writeText !== "function"
    ) {
      toast.error("Clipboard access is unavailable in this browser.");
      return;
    }

    try {
      // Copy the original Markdown source, not the rendered React Markdown.
      await navigator.clipboard.writeText(summary);
      toast.success("Meeting summary copied to clipboard.");
    } catch {
      toast.error(
        "Could not copy the meeting summary. Check clipboard permissions and try again."
      );
    }
  }, [data.summary]);

  const handleVideoError = () => {
    pendingSeekRef.current = null;
    toast.error("Unable to load the meeting recording.");
  };

  return (
    <div className="flex flex-col gap-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="bg-white rounded-lg border px-3">
          <ScrollArea>
            <TabsList className="p-0 bg-background justify-start rounded-none h-12">
              <TabsTrigger
                value="summary"
                className="text-muted-foreground rounded-none bg-background data-[state=active]:shadow-none border-b-2 border-transparent data-[state=active]:border-b-primary data-[state=active]:text-accent-foreground h-full hover:text-accent-foreground"
              >
                <BookOpenTextIcon />
                Summary
              </TabsTrigger>

              <TabsTrigger
                value="transcript"
                className="text-muted-foreground rounded-none bg-background data-[state=active]:shadow-none border-b-2 border-transparent data-[state=active]:border-b-primary data-[state=active]:text-accent-foreground h-full hover:text-accent-foreground"
              >
                <FileTextIcon />
                Transcript
              </TabsTrigger>

              <TabsTrigger
                value="recording"
                className="text-muted-foreground rounded-none bg-background data-[state=active]:shadow-none border-b-2 border-transparent data-[state=active]:border-b-primary data-[state=active]:text-accent-foreground h-full hover:text-accent-foreground"
              >
                <FileVideoIcon />
                Recording
              </TabsTrigger>

              <TabsTrigger
                value="chat"
                disabled={!data.agent}
                className="text-muted-foreground rounded-none bg-background data-[state=active]:shadow-none border-b-2 border-transparent data-[state=active]:border-b-primary data-[state=active]:text-accent-foreground h-full hover:text-accent-foreground"
              >
                <SparklesIcon />
                Ask AI
              </TabsTrigger>

              <TabsTrigger
                value="decisions"
                className="text-muted-foreground rounded-none bg-background data-[state=active]:shadow-none border-b-2 border-transparent data-[state=active]:border-b-primary data-[state=active]:text-accent-foreground h-full hover:text-accent-foreground"
              >
                <ListChecksIcon />
                Decisions
              </TabsTrigger>
            </TabsList>

            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </div>

        <TabsContent value="chat">
          {data.agent && <ChatProvider meetingId={data.id} meetingName={data.name} />}
        </TabsContent>

        <TabsContent value="decisions">
          <DecisionRegister meetingId={data.id} />
        </TabsContent>

        <TabsContent value="transcript">
          <Transcript
            meetingId={data.id}
            currentTimeMs={currentTimeMs}
            onTimestampClick={handleTimestampClick}
          />
        </TabsContent>

        <TabsContent value="recording" forceMount>
          <div className="bg-white rounded-lg border px-4 py-5">
            {data.recordingUrl ? (
              <video
                ref={videoRef}
                src={data.recordingUrl}
                className="w-full rounded-lg"
                controls
                preload="metadata"
                onLoadedMetadata={(event) =>
                  seekPendingTimestamp(event.currentTarget)
                }
                onTimeUpdate={(event) =>
                  setCurrentTimeMs(event.currentTarget.currentTime * 1000)
                }
                onSeeked={(event) =>
                  setCurrentTimeMs(event.currentTarget.currentTime * 1000)
                }
                onError={handleVideoError}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Recording is not available for this meeting.
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="summary">
          <div className="bg-white rounded-lg border">
            <div className="px-4 py-5 gap-y-5 flex flex-col col-span-5">
              <h2 className="text-2xl font-medium capitalize">
                {data.name}
              </h2>

              <div className="flex gap-x-2 items-center">
                {data.agent ? (
                  <Link
                    href={`/agents/${data.agent.id}`}
                    className="flex items-center gap-x-2 underline underline-offset-4 capitalize"
                  >
                    <GeneratedAvatar
                      variant="botttsNeutral"
                      seed={data.agent.name}
                      className="size-5"
                    />
                    {data.agent.name}
                  </Link>
                ) : (
                  <span className="text-sm text-muted-foreground">Agent deleted</span>
                )}
                <p>{data.startedAt ? format(data.startedAt, "PPP") : ""}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-x-2 items-center">
                  <SparklesIcon className="size-4" />
                  <p>General summary</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopySummary()}
                  aria-label="Copy meeting summary as Markdown"
                >
                  <CopyIcon aria-hidden="true" />
                  Copy summary
                </Button>
              </div>

              <Badge
                variant="outline"
                className="flex items-center gap-x-2 [&>svg]:size-4"
              >
                <ClockFadingIcon className="text-blue-700" />
                {data.duration ? formatDuration(data.duration) : "No duration"}
              </Badge>

              <div>
                <Markdown
                  components={{
                    h1: (props) => (
                      <h1 className="text-2xl font-medium mb-6" {...props} />
                    ),
                    h2: (props) => (
                      <h2 className="text-xl font-medium mb-6" {...props} />
                    ),
                    h3: (props) => (
                      <h3 className="text-lg font-medium mb-6" {...props} />
                    ),
                    h4: (props) => (
                      <h4 className="text-base font-medium mb-6" {...props} />
                    ),
                    p: (props) => (
                      <p className="mb-6 leading-relaxed" {...props} />
                    ),
                    ul: (props) => (
                      <ul className="list-disc list-inside mb-6" {...props} />
                    ),
                    ol: (props) => (
                      <ol
                        className="list-decimal list-inside mb-6"
                        {...props}
                      />
                    ),
                    li: (props) => <li className="mb-1" {...props} />,
                    strong: (props) => (
                      <strong className="font-semibold" {...props} />
                    ),
                    code: (props) => (
                      <code
                        className="bg-gray-100 px-1 py-0.5 rounded"
                        {...props}
                      />
                    ),
                    blockquote: (props) => (
                      <blockquote
                        className="border-l-4 pl-4 italic my-4"
                        {...props}
                      />
                    ),
                  }}
                >
                  {data.summary}
                </Markdown>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};
