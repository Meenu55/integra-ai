"use client";

import { useState } from "react";
import { CalendarDaysIcon, PlusIcon, XCircleIcon } from "lucide-react";
import { endOfDay, format, parseISO, startOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";

import { DEFAULT_PAGE } from "@/constants";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  getResetMeetingsFilters,
  hasActiveMeetingsFilters,
  isReversedDateRange,
  REVERSED_DATE_RANGE_MESSAGE,
} from "@/lib/filters";

import { StatusFilter } from "./status-filter";
import { AgentIdFilter } from "./agent-id-filter";
import { NewMeetingDialog } from "./new-meeting-dialog";
import { MeetingsSearchFilter } from "./meetings-search-filter";
import { useMeetingsFilters } from "../../hooks/use-meetings-filter";

export const MeetingsListHeader = () => {
  const [filters, setFilters] = useMeetingsFilters();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const selectedRange: DateRange | undefined =
    filters.from || filters.to
      ? {
          from: filters.from ? parseISO(filters.from) : undefined,
          to: filters.to ? parseISO(filters.to) : undefined,
        }
      : undefined;

  const isRangeReversed = isReversedDateRange(filters.from, filters.to);

  const isAnyFilterModified = hasActiveMeetingsFilters(filters);

  const onDateRangeChange = (range: DateRange | undefined) => {
    setFilters({
      from: range?.from ? startOfDay(range.from).toISOString() : "",
      to: range?.to ? endOfDay(range.to).toISOString() : "",
      page: DEFAULT_PAGE,
    });
  };

  const onClearFilters = () => {
    setFilters(getResetMeetingsFilters());
  };

  const dateLabel =
    selectedRange?.from && selectedRange?.to
      ? `${format(selectedRange.from, "LLL dd, y")} - ${format(selectedRange.to, "LLL dd, y")}`
      : selectedRange?.from
        ? format(selectedRange.from, "LLL dd, y")
        : selectedRange?.to
          ? `Until ${format(selectedRange.to, "LLL dd, y")}`
          : "Date range";

  return (
    <>
      <NewMeetingDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} />
      <div className="py-4 px-4 md:px-8 flex flex-col gap-y-4">
        <div className="flex items-center justify-between">
          <h5 className="font-medium text-xl">My Meetings</h5>
          <Button onClick={() => setIsDialogOpen(true)}>
            <PlusIcon />
            New Meeting
          </Button>
        </div>
        <ScrollArea>
          <div className="flex items-center gap-x-2 p-1">
            <MeetingsSearchFilter />
            <StatusFilter />
            <AgentIdFilter />
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  aria-label="Filter meetings by date range"
                  className={isRangeReversed ? "border-destructive" : undefined}
                >
                  <CalendarDaysIcon className="size-4" />
                  {dateLabel}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="range"
                  selected={selectedRange}
                  onSelect={onDateRangeChange}
                  numberOfMonths={2}
                  autoFocus
                />
                {isRangeReversed && (
                  <p className="border-t p-2 text-sm text-destructive">
                    {REVERSED_DATE_RANGE_MESSAGE}
                  </p>
                )}
                {(filters.from || filters.to) && (
                  <div className="border-t p-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full"
                      onClick={() => onDateRangeChange(undefined)}
                    >
                      Clear date range
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
            {isAnyFilterModified && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClearFilters}
                aria-label="Clear all meeting filters"
              >
                <XCircleIcon className="size-4" />
                Clear filters
              </Button>
            )}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>
    </>
  );
};
