# Transcript and recording playback

This document describes the completed-meeting transcript UI and its connection
to recording playback. The behavior below is based on the current
implementation in [`completed-state.tsx`](../src/modules/meetings/ui/components/completed-state.tsx),
[`transcript.tsx`](../src/modules/meetings/ui/components/transcript.tsx),
[`format-transcript-timestamp.ts`](../src/modules/meetings/ui/components/format-transcript-timestamp.ts),
and [`procedures.ts`](../src/modules/meetings/server/procedures.ts).

## Transcript retrieval

`Transcript` calls the protected `meetings.getTranscript` query with the meeting
ID. The procedure first loads a meeting belonging to the authenticated user. A
missing meeting produces `NOT_FOUND`. If the meeting has no `transcriptUrl`, it
returns an empty array; the UI renders “No transcript is available for this
meeting.” This is distinct from a query error, which renders an error message
and a Retry button.

When a URL exists, the procedure downloads it with `fetchTranscriptText` from
`src/modules/meetings/server/fetch-transcript.ts`, with a 10 second timeout for
the whole download and a 2 MiB limit (`MAX_TRANSCRIPT_BYTES`). A larger file is
rejected with `PAYLOAD_TOO_LARGE`; it is never truncated.
Non-2xx responses and fetch failures become tRPC errors. A timeout is reported
as a gateway timeout; other fetch failures are reported as service unavailable.
The response body is treated as JSONL: it is split on CRLF or LF, blank lines
are discarded, and each remaining line is parsed as one transcript item. A
parse failure becomes a bad-gateway error. An empty file returns an empty array.

The procedure collects distinct `speaker_id` values and looks them up in both
the `user` and `agents` tables. User records keep their stored image when one
exists, otherwise they receive a DiceBear `initials` avatar. Agent records
receive a DiceBear `botttsNeutral` avatar. Each transcript item is then given a
`user` object containing the matched speaker name and image. If no matching
record exists, it uses the name `Unknown` and a DiceBear `initials` avatar
seeded with `Unknown`. Consequently, an otherwise valid transcript can contain
unknown speakers; it is not converted into an empty transcript.

## Timestamp formatting

`formatTranscriptTimestamp` accepts `start_ts` as milliseconds. It floors the
value to whole seconds, calculates total elapsed minutes, and returns `MM:SS`.
Minutes are not reduced modulo 60, so elapsed time beyond an hour remains
visible as total minutes.

Examples from the implementation:

| `start_ts` | Result |
| ---: | :--- |
| `0` | `00:00` |
| `65_000` | `01:05` |
| `3_600_000` | `60:00` |
| `65_999` | `01:05` |

Non-numbers, non-finite numbers, negative values, and values whose floored
seconds are not safe integers return `null`. The transcript only renders a
timestamp button when this formatter returns a non-null value.

## Bidirectional playback synchronization

`CompletedState` stores the video element in `videoRef` and the transcript’s
current playback position in `currentTimeMs`. The transcript passes each
timestamp click to `handleTimestampClick`:

1. The handler rejects a missing recording or an invalid/negative timestamp.
2. It stores the target in `pendingSeekRef` in seconds and immediately sets
   `currentTimeMs` to the clicked millisecond value.
3. It activates the recording tab.
4. If video metadata is already available, it calls `seekPendingTimestamp`
   immediately.

`seekPendingTimestamp` does nothing until a pending target exists and
`readyState >= 1`. When it can seek, it clamps the target to the known video
duration when that duration is finite, assigns `video.currentTime`, updates
`currentTimeMs`, and clears the pending target. If assignment throws, it clears
the pending target and shows a seek error. The effect watching `activeTab`
handles the case where the tab changes before the video metadata is ready, and
`onLoadedMetadata` retries the same operation when metadata arrives.

The recording content uses `<TabsContent value="recording" forceMount>`. This
keeps the video element mounted when another tab is selected, so its ref and
playback state remain available while transcript interaction switches to the
recording tab. `onTimeUpdate` converts `currentTime` from seconds to
milliseconds on every playback update. `onSeeked` performs the same conversion
after a seek. The transcript computes the active item from
`start_ts <= currentTimeMs < stop_ts`, so both clicking a timestamp and normal
video playback update the same active-segment calculation.

```mermaid
flowchart LR
  Click[Transcript timestamp click] --> Handler[handleTimestampClick]
  Handler -->|store seconds| Pending[pendingSeekRef]
  Handler -->|set milliseconds and open tab| State[currentTimeMs / recording tab]
  Pending --> Ready{Video metadata ready?}
  Ready -->|yes| Seek[seekPendingTimestamp]
  Ready -->|no| Metadata[onLoadedMetadata or recording-tab effect]
  Metadata --> Seek
  Seek --> Video[video.currentTime]
  Video --> Seeked[onSeeked]
  Video --> Update[onTimeUpdate]
  Seeked --> State
  Update --> State
  State --> Active[Active segment: start_ts <= time < stop_ts]
  Active --> Highlight[Highlight and optional scroll]
```

## Transcript functionality

### Search and speaker filtering

Search input is normalized by trimming and lowercasing. Filtering compares the
normalized query with each segment’s lowercased text. Matching text is rendered
with `react-highlight-words`; the highlight class is `bg-yellow-200`.

Speaker filters use `all`, `unknown`, or `speaker:<id>`. Missing or empty
`speaker_id` values map to `unknown`. Speaker options are built from the
returned transcript and use the enriched `user.name`, falling back to
`Unknown speaker` for the filter label. If multiple speaker IDs have the same
display name, each non-unknown option is disambiguated by appending the last
six characters of its `speaker:<id>` value, for example `Alex (12ab34)`.

The segment list reports the number of visible segments, supports clearing both
filters, and displays a no-match state when filtering removes every segment.
Filtering does not alter the underlying data used to determine the active
segment.

### Active segment and auto-scroll

The segment whose interval contains `currentTimeMs` receives
`aria-current="true"`
and blue border/background styling. Its DOM node is assigned to
`activeSegmentRef`. When auto-scroll is enabled, the active segment matches the
current search and speaker filters, and the active index changes, the component
calls `activeSegmentRef.current?.scrollIntoView({ behavior: "smooth", block:
"nearest" })`. It intentionally does not scroll on every `timeupdate`, and it
does not scroll an active segment hidden by the current filters. Auto-scroll can
be toggled independently of playback synchronization.

Other edge cases are represented explicitly: loading shows skeleton content,
retrieval errors offer retry, an empty successful result shows the unavailable
message, and an invalid formatter input produces no timestamp button. If a
recording is unavailable, timestamp clicks show an error and do not change
tabs. If playback is outside every segment interval, no segment is active.
