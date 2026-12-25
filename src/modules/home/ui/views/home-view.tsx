"use client";

import { useState } from "react";
import Link from "next/link";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  ActivityIcon,
  ArrowUpRightIcon,
  BotIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  Clock3Icon,
  PlusIcon,
  VideoIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
} from "recharts";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { ErrorState } from "@/components/error-state";
import { LoadingState } from "@/components/loading-state";
import { NewMeetingDialog } from "@/modules/meetings/ui/components/new-meeting-dialog";
import { MeetingScheduleDisplay } from "@/modules/meetings/ui/components/meeting-schedule-display";
import { useTRPC } from "@/trpc/client";

const activityConfig = {
  meetings: { label: "Meetings", color: "var(--chart-1)" },
} satisfies ChartConfig;

const statusConfig = {
  upcoming: { label: "Upcoming", color: "var(--chart-1)" },
  active: { label: "Active", color: "var(--chart-2)" },
  completed: { label: "Completed", color: "var(--chart-3)" },
  processing: { label: "Processing", color: "var(--chart-4)" },
  cancelled: { label: "Cancelled", color: "var(--chart-5)" },
} satisfies ChartConfig;

type HomeViewProps = {
  userName?: string;
};

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours === 0) return `${minutes} min`;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
};

const formatDate = (value: Date | string) =>
  new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));

const statusVariant = (status: string) => {
  if (status === "completed") return "default" as const;
  if (status === "cancelled") return "destructive" as const;
  return "secondary" as const;
};

export const HomeView = ({ userName }: HomeViewProps) => {
  const [newMeetingOpen, setNewMeetingOpen] = useState(false);
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.dashboard.getOverview.queryOptions()
  );
  const { metrics } = data;

  const stats = [
    { label: "Total meetings", value: metrics.totalMeetings, detail: "All your sessions", icon: VideoIcon },
    { label: "Active & upcoming", value: metrics.activeAndUpcomingMeetings, detail: "In progress or waiting", icon: CalendarClockIcon },
    { label: "Completed", value: metrics.completedMeetings, detail: "Successfully finished", icon: CheckCircle2Icon },
    { label: "AI agents", value: metrics.totalAgents, detail: "Agents in your workspace", icon: BotIcon },
    { label: "Meeting time", value: formatDuration(metrics.totalDurationSeconds), detail: "Across recorded sessions", icon: Clock3Icon },
  ];

  return (
    <div className="min-w-0 flex-1 space-y-6 overflow-y-auto px-4 py-6 md:px-8">
      <NewMeetingDialog open={newMeetingOpen} onOpenChange={setNewMeetingOpen} />
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Your workspace</p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Welcome back{userName ? `, ${userName.split(" ")[0]}` : ""}!
          </h1>
          <p className="text-sm text-muted-foreground">
            Here’s what’s happening across your meetings and AI agents.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setNewMeetingOpen(true)}>
            <PlusIcon className="mr-2 size-4" />
            New meeting
          </Button>
          <Button asChild variant="outline">
            <Link href="/agents">
              <BotIcon className="mr-2 size-4" />
              Manage agents
            </Link>
          </Button>
        </div>
      </section>

      <section className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription>{stat.label}</CardDescription>
                <Icon className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums">
                  {typeof stat.value === "number" ? stat.value.toLocaleString() : stat.value}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{stat.detail}</p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ActivityIcon className="size-4 text-muted-foreground" />
              Meeting activity
            </CardTitle>
            <CardDescription>Meetings created over the last 14 days</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0 pl-2">
            {metrics.totalMeetings === 0 ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
                <ActivityIcon className="size-8 text-muted-foreground" />
                <p className="font-medium">Your activity will appear here</p>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Start your first meeting to see your activity over time.
                </p>
                <Button onClick={() => setNewMeetingOpen(true)} size="sm" className="mt-2">
                  Create a meeting
                </Button>
              </div>
            ) : (
              <ChartContainer config={activityConfig} className="h-[250px] w-full aspect-auto">
                <AreaChart data={data.activity} margin={{ left: 4, right: 12 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={24}
                    tickFormatter={(value: string) =>
                      new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })
                    }
                  />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                  <Area
                    dataKey="meetings"
                    type="monotone"
                    stroke="var(--color-meetings)"
                    fill="var(--color-meetings)"
                    fillOpacity={0.16}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">Meeting breakdown</CardTitle>
            <CardDescription>Distribution by current status</CardDescription>
          </CardHeader>
          <CardContent>
            {data.statusDistribution.length === 0 ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
                <VideoIcon className="size-8 text-muted-foreground" />
                <p className="font-medium">No meetings yet</p>
                <p className="text-sm text-muted-foreground">Your meeting statuses will show up here.</p>
              </div>
            ) : (
              <ChartContainer config={statusConfig} className="mx-auto h-[250px] w-full max-w-[360px] aspect-auto">
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent nameKey="status" />} />
                  <Pie
                    data={data.statusDistribution}
                    dataKey="total"
                    nameKey="status"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {data.statusDistribution.map((entry) => (
                      <Cell key={entry.status} fill={`var(--color-${entry.status})`} />
                    ))}
                  </Pie>
                  <ChartLegend content={<ChartLegendContent nameKey="status" />} />
                </PieChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Recent & upcoming meetings</CardTitle>
              <CardDescription>Your latest sessions and their current status</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/meetings">
                View all <ArrowUpRightIcon className="ml-1 size-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentMeetings.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <VideoIcon className="size-9 text-muted-foreground" />
                <div className="space-y-1">
                  <p className="font-medium">Your first meeting is one click away</p>
                  <p className="text-sm text-muted-foreground">
                    Create a meeting and invite one of your AI agents to get started.
                  </p>
                </div>
                <Button onClick={() => setNewMeetingOpen(true)} size="sm">
                  <PlusIcon className="mr-2 size-4" />
                  Create meeting
                </Button>
              </div>
            ) : (
              <div className="divide-y">
                {data.recentMeetings.map((meeting) => (
                  <Link
                    key={meeting.id}
                    href={`/meetings/${meeting.id}`}
                    className="flex min-w-0 items-center justify-between gap-3 py-3 transition-colors first:pt-0 last:pb-0 hover:bg-muted/40"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-medium">{meeting.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {meeting.agentName} ·{" "}
                        {meeting.scheduledAt
                          ? "Scheduled meeting"
                          : formatDate(meeting.createdAt)}
                      </p>
                      {meeting.scheduledAt && (
                        <MeetingScheduleDisplay
                          scheduledAt={meeting.scheduledAt}
                          className="items-start"
                        />
                      )}
                    </div>
                    <Badge variant={statusVariant(meeting.status)} className="shrink-0 capitalize">
                      {meeting.status}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">Top AI agents</CardTitle>
            <CardDescription>Ranked by meetings hosted</CardDescription>
          </CardHeader>
          <CardContent>
            {data.topAgents.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <BotIcon className="size-9 text-muted-foreground" />
                <div className="space-y-1">
                  <p className="font-medium">No AI agents yet</p>
                  <p className="text-sm text-muted-foreground">
                    Create an agent to bring AI into your next meeting.
                  </p>
                </div>
                <Button asChild size="sm">
                  <Link href="/agents">
                    <PlusIcon className="mr-2 size-4" />
                    Create AI agent
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {data.topAgents.map((agent, index) => (
                  <div key={agent.id} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                        {index + 1}
                      </span>
                      <span className="truncate text-sm font-medium">{agent.name}</span>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {agent.meetingCount} {agent.meetingCount === 1 ? "meeting" : "meetings"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
};

export const HomeViewLoading = () => (
  <LoadingState title="Loading your dashboard" description="Gathering your meeting analytics" />
);

export const HomeViewError = () => (
  <ErrorState
    title="Unable to load your dashboard"
    description="Please refresh the page and try again."
  />
);
