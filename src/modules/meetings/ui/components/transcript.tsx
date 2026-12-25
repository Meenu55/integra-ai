
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, RefreshCw, SearchIcon, XCircleIcon } from "lucide-react";
import Highlighter from "react-highlight-words";
import { useQuery } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { generateAvatarUri } from "@/lib/avatar";
import { formatTranscriptTimestamp } from "./format-transcript-timestamp";

const ALL_SPEAKERS = "all";
const UNKNOWN_SPEAKER = "unknown";

const getSpeakerFilterValue = (speakerId: string | null | undefined) =>
  speakerId ? `speaker:${speakerId}` : UNKNOWN_SPEAKER;

interface Props {
  meetingId: string;
  currentTimeMs?: number | null;
  onTimestampClick?: (timestampMs: number) => void;
}

export const Transcript = ({
  meetingId,
  currentTimeMs = null,
  onTimestampClick,
}: Props) => {
  const trpc = useTRPC();

  const { data, error, isPending, isError, refetch, isRefetching } =
    useQuery(
      trpc.meetings.getTranscript.queryOptions({ id: meetingId })
    );
  // Asking again cannot help here, so this error has no Retry button.
  const isTooLarge = error?.data?.code === "PAYLOAD_TOO_LARGE";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSpeakerId, setSelectedSpeakerId] = useState(ALL_SPEAKERS);
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true);
  const activeSegmentRef = useRef<HTMLDivElement>(null);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();

  const speakerOptions = useMemo(() => {
    const speakers = new Map<string, string>();

    (data ?? []).forEach((item) => {
      const speakerId =
        typeof item.speaker_id === "string" && item.speaker_id.length > 0
          ? item.speaker_id
          : null;
      const filterValue = getSpeakerFilterValue(speakerId);
      const speakerName =
        typeof item.user?.name === "string" && item.user.name.trim()
          ? item.user.name
          : "Unknown speaker";

      if (!speakers.has(filterValue)) {
        speakers.set(filterValue, speakerName);
      }
    });

    const options = Array.from(speakers, ([value, label]) => ({
      value,
      label,
    }));
    const nameCounts = new Map<string, number>();

    options.forEach(({ label }) => {
      nameCounts.set(label, (nameCounts.get(label) ?? 0) + 1);
    });

    return options.map((option) => ({
      ...option,
      label:
        nameCounts.get(option.label)! > 1 && option.value.startsWith("speaker:")
          ? `${option.label} (${option.value.slice(-6)})`
          : option.label,
    }));
  }, [data]);

  const filteredData = useMemo(
    () =>
      (data ?? [])
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => {
          const speakerId =
            typeof item.speaker_id === "string" && item.speaker_id.length > 0
              ? item.speaker_id
              : null;
          const matchesSpeaker =
            selectedSpeakerId === ALL_SPEAKERS ||
            getSpeakerFilterValue(speakerId) === selectedSpeakerId;
          const matchesSearch = item.text
            .toLowerCase()
            .includes(normalizedSearchQuery);

          return matchesSpeaker && matchesSearch;
        }),
    [data, normalizedSearchQuery, selectedSpeakerId]
  );

  const activeSegmentIndex = useMemo(() => {
    if (typeof currentTimeMs !== "number" || !Number.isFinite(currentTimeMs)) {
      return -1;
    }

    return (
      data?.findIndex(
        (item) =>
          currentTimeMs >= item.start_ts && currentTimeMs < item.stop_ts
      ) ?? -1
    );
  }, [currentTimeMs, data]);

  const activeSegment = activeSegmentIndex >= 0
    ? data?.[activeSegmentIndex]
    : undefined;
  const hasActiveFilters =
    searchQuery.trim().length > 0 || selectedSpeakerId !== ALL_SPEAKERS;
  const clearFilters = () => {
    setSearchQuery("");
    setSelectedSpeakerId(ALL_SPEAKERS);
  };
  const activeSegmentMatchesFilters =
    Boolean(activeSegment) &&
    (!normalizedSearchQuery ||
      Boolean(activeSegment?.text.toLowerCase().includes(normalizedSearchQuery))) &&
    (selectedSpeakerId === ALL_SPEAKERS ||
      getSpeakerFilterValue(
        activeSegment?.speaker_id &&
          typeof activeSegment.speaker_id === "string"
          ? activeSegment.speaker_id
          : null
      ) === selectedSpeakerId);

  useEffect(() => {
    if (
      !autoScrollEnabled ||
      activeSegmentIndex < 0 ||
      !activeSegmentMatchesFilters
    ) {
      return;
    }

    // Only scroll when the active segment changes, not on every video timeupdate.
    activeSegmentRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [activeSegmentIndex, activeSegmentMatchesFilters, autoScrollEnabled]);

  return (
    <div className="bg-white rounded-lg border px-4 py-5 flex flex-col gap-y-4 w-full">
      <p className="text-sm font-medium">Transcript</p>

      {!isPending && !isError && data?.length !== 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Input
                placeholder="Search Transcript"
                aria-label="Search transcript"
                className="pl-7 h-9 w-[240px]"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <SearchIcon className="size-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            </div>

            <Select
              value={selectedSpeakerId}
              onValueChange={setSelectedSpeakerId}
            >
              <SelectTrigger
                aria-label="Filter transcript by speaker"
                className="h-9 w-[200px]"
              >
                <SelectValue placeholder="All speakers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_SPEAKERS}>All speakers</SelectItem>
                {speakerOptions.map((speaker) => (
                  <SelectItem key={speaker.value} value={speaker.value}>
                    {speaker.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <span className="text-sm text-muted-foreground" aria-live="polite">
              {hasActiveFilters
                ? `Showing ${filteredData.length} of ${data.length} segments`
                : `${data.length} segments`}
            </span>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
                aria-label="Clear transcript filters"
              >
                <XCircleIcon className="size-4" aria-hidden="true" />
                Clear filters
              </Button>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={autoScrollEnabled}
            aria-label="Toggle auto-scroll with playback"
            onClick={() => setAutoScrollEnabled((enabled) => !enabled)}
          >
            Auto-scroll with playback: {autoScrollEnabled ? "On" : "Off"}
          </Button>
        </div>
      )}

      <ScrollArea className="h-[min(70vh,600px)] w-full">
        <div className="flex flex-col gap-y-4">
          {isPending && (
            <div
              role="status"
              aria-label="Loading transcript"
              className="space-y-4"
            >
              <Loader2
                className="size-5 animate-spin text-muted-foreground"
                aria-hidden="true"
              />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          )}

          {isError && (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-md border p-4"
            >
              <p className="text-sm text-muted-foreground">
                {isTooLarge
                  ? error?.message
                  : "We couldn’t load this transcript. Please try again."}
              </p>

              {!isTooLarge && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isRefetching}
                >
                  <RefreshCw
                    className="mr-2 size-4"
                    aria-hidden="true"
                  />
                  {isRefetching ? "Retrying…" : "Retry"}
                </Button>
              )}
            </div>
          )}

          {!isPending && !isError && data?.length === 0 && (
            <p className="text-sm text-muted-foreground" role="status">
              No transcript is available for this meeting.
            </p>
          )}

          {!isPending &&
            !isError &&
            data?.length !== 0 &&
            filteredData.length === 0 && (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-muted-foreground" role="status">
                  No transcript segments match the selected filters. Try another speaker or clear your search.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                  aria-label="Clear transcript filters"
                >
                  <XCircleIcon className="size-4" aria-hidden="true" />
                  Clear filters
                </Button>
              </div>
            )}

          {filteredData.map(({ item, index }) => {
            const timestamp = formatTranscriptTimestamp(item.start_ts);
            const isActiveSegment = index === activeSegmentIndex;

            return (
              <div
                key={`${item.start_ts}-${index}`}
                ref={isActiveSegment ? activeSegmentRef : null}
                aria-current={isActiveSegment ? "true" : undefined}
                className={`flex flex-col gap-y-2 hover:bg-muted p-4 rounded-md border transition-colors ${
                  isActiveSegment
                    ? "border-blue-500 bg-blue-50 ring-1 ring-blue-200"
                    : ""
                }`}
              >
                <div className="flex gap-x-2 items-center">
                  <Avatar className="size-6">
                    <AvatarImage
                      src={
                        item.user.image ??
                        generateAvatarUri({
                          seed: item.user.name,
                          variant: "initials",
                        })
                      }
                      alt={item.user.name}
                    />
                  </Avatar>

                  <p className="text-sm font-medium">
                    {item.user.name}
                  </p>

                  {timestamp && (
                    <button
                      type="button"
                      onClick={() => onTimestampClick?.(item.start_ts)}
                      disabled={!onTimestampClick}
                      aria-label={`Jump to recording at ${timestamp}`}
                      title="Jump to this moment in the recording"
                      className="text-xs text-blue-600 font-medium underline underline-offset-2 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded disabled:cursor-default disabled:no-underline"
                    >
                      {timestamp}
                    </button>
                  )}
                </div>

                <Highlighter
                  className="text-sm text-neutral-700"
                  highlightClassName="bg-yellow-200"
                  searchWords={normalizedSearchQuery ? [normalizedSearchQuery] : []}
                  autoEscape={true}
                  textToHighlight={item.text}
                />
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
};
