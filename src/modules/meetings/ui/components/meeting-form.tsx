import { z } from "zod";
import { toast } from "sonner";
import { useState } from "react";
import { format } from "date-fns";
import { CalendarDaysIcon, XIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { CommandSelect } from "@/components/command-select";
import { GeneratedAvatar } from "@/components/generated-avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

import { MeetingGetOne } from "../../types";
import { meetingsInsertSchema } from "../../schemas";
import {
  combineLocalDateAndTime,
  parseScheduledAt,
} from "../../utils/meeting-schedule";

import { NewAgentDialog } from "@/modules/agents/ui/components/new-agent-dialog";

interface MeetingFormProps {
  onSuccess?: (id?: string) => void;
  onCancel?: () => void;
  initialValues?: MeetingGetOne;
}

export const MeetingForm = ({
  onSuccess,
  onCancel,
  initialValues,
}: MeetingFormProps) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const [openNewAgentDialog, setOpenNewAgentDialog] = useState(false);
  const [agentSearch, setAgentSearch] = useState("");
  const [scheduledDatePickerOpen, setScheduledDatePickerOpen] = useState(false);

  const agents = useQuery(
    trpc.agents.getMany.queryOptions({
      pageSize: 100,
      search: agentSearch,
    })
  );

  const createMeeting = useMutation(
    trpc.meetings.create.mutationOptions({
      onSuccess: async (data) => {
        toast.success("Meeting created!");
        await Promise.all([
          queryClient.invalidateQueries(trpc.meetings.getMany.queryOptions({})),
          queryClient.invalidateQueries(trpc.dashboard.getOverview.queryOptions()),
        ]);

        // TODO: Invalidate free tier usage

        onSuccess?.(data.id);
      },
      onError: (error) => {
        toast.error(error.message);

        // TODO: Check if error is "FORBIDDEN", redirect to "/upgrade"
      },
    })
  );

  const updateMeeting = useMutation(
    trpc.meetings.update.mutationOptions({
      onSuccess: async () => {
        toast.success("Meeting updated!");
        const agentIds = [initialValues?.agentId, form.getValues("agentId")].filter(
          (id, index, ids): id is string => !!id && ids.indexOf(id) === index
        );

        await Promise.all([
          queryClient.invalidateQueries(trpc.meetings.getMany.queryOptions({})),
          queryClient.invalidateQueries(trpc.dashboard.getOverview.queryOptions()),
          ...(agentIds.map((id) =>
            queryClient.invalidateQueries(trpc.agents.getOne.queryOptions({ id }))
          )),
        ]);

        if (initialValues?.id) {
          await queryClient.invalidateQueries(
            trpc.meetings.getOne.queryOptions({ id: initialValues.id })
          );
        }
        onSuccess?.();
      },
      onError: (error) => {
        toast.error(error.message);

        // TODO: Check uf error is "FORBIDDEN", redirect to "/upgrade"
      },
    })
  );

  const form = useForm<z.infer<typeof meetingsInsertSchema>>({
    resolver: zodResolver(meetingsInsertSchema),
    defaultValues: {
      name: initialValues?.name ?? "",
      agentId: initialValues?.agentId ?? "",
      agenda: initialValues?.agenda ?? "",
      scheduledAt: initialValues?.scheduledAt?.toISOString() ?? null,
    },
  });

  const isEdit = !!initialValues?.id;
  const isPending = createMeeting.isPending || updateMeeting.isPending;

  const onSubmit = (values: z.infer<typeof meetingsInsertSchema>) => {
    if (isEdit) {
      updateMeeting.mutate({ ...values, id: initialValues.id });
    } else {
      createMeeting.mutate(values);
    }
  };

  return (
    <>
    <NewAgentDialog open={openNewAgentDialog} onOpenChange={setOpenNewAgentDialog} />
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <FormField
            name="name"
            control={form.control}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Name</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="Enter meeting name (e.g., Math Cosultations)"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            name="agentId"
            control={form.control}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Agent</FormLabel>
                <FormControl>
                  <CommandSelect
                    options={(agents.data?.items ?? []).map((agent) => ({
                      id: agent.id,
                      value: agent.id,
                      children: (
                        <div className="flex items-center gap-x-2">
                          <GeneratedAvatar
                            seed={agent.name}
                            variant="botttsNeutral"
                            className="border size-6"
                          />
                          <span>{agent.name}</span>
                        </div>
                      ),
                    }))}
                    onSelect={field.onChange}
                    onSearch={setAgentSearch}
                    value={field.value}
                    placeholder="Select an agent"
                  />
                </FormControl>
                <FormDescription>
                  Not found what you&apos;re looking for?{" "}
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setOpenNewAgentDialog(true)}
                  >Create new agent</button>
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            name="agenda"
            control={form.control}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Meeting Agenda / Context Notes</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    value={field.value ?? ""}
                    maxLength={4_000}
                    placeholder="Add topics, goals, or context for the AI assistant"
                    rows={5}
                  />
                </FormControl>
                <FormDescription>
                  Optional. Up to 4,000 characters.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            name="scheduledAt"
            control={form.control}
            render={({ field }) => {
              const scheduledDate = parseScheduledAt(field.value);

              const handleDateSelect = (date: Date | undefined) => {
                if (!date) {
                  field.onChange(null);
                  return;
                }

                const time = scheduledDate
                  ? format(scheduledDate, "HH:mm")
                  : format(new Date(), "HH:mm");
                const nextDate = combineLocalDateAndTime(date, time);
                if (!nextDate) {
                  toast.error(
                    "That local time does not exist on the selected date. Choose another time."
                  );
                  return;
                }

                field.onChange(nextDate.toISOString());
                setScheduledDatePickerOpen(false);
              };

              const handleTimeChange = (time: string) => {
                if (!time) {
                  field.onChange(null);
                  return;
                }
                if (!scheduledDate) return;

                const nextDate = combineLocalDateAndTime(scheduledDate, time);
                if (!nextDate) {
                  toast.error(
                    "That local time does not exist on the selected date. Choose another time."
                  );
                  return;
                }

                field.onChange(nextDate.toISOString());
              };

              return (
                <FormItem>
                  <FormLabel>Scheduled start (optional)</FormLabel>
                  <div className="flex flex-wrap items-center gap-2">
                    <Popover
                      open={scheduledDatePickerOpen}
                      onOpenChange={setScheduledDatePickerOpen}
                    >
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          aria-label="Select scheduled meeting date"
                          aria-expanded={scheduledDatePickerOpen}
                        >
                          <CalendarDaysIcon className="size-4" />
                          {scheduledDate
                            ? format(scheduledDate, "MMM d, yyyy")
                            : "Choose date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={scheduledDate ?? undefined}
                          onSelect={handleDateSelect}
                          autoFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <Input
                      type="time"
                      aria-label="Scheduled meeting time in your local time zone"
                      value={
                        scheduledDate ? format(scheduledDate, "HH:mm") : ""
                      }
                      onChange={(event) =>
                        handleTimeChange(event.target.value)
                      }
                      disabled={!scheduledDate}
                      className="w-36"
                    />
                    {field.value && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => field.onChange(null)}
                        aria-label="Clear scheduled meeting time"
                      >
                        <XIcon className="size-4" />
                      </Button>
                    )}
                  </div>
                  <FormDescription>
                    The selected date and time use your local time zone and are
                    saved as the corresponding UTC instant.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              );
            }}
          />
          <div className="flex justify-between gap-x-2">
            {onCancel && (
              <Button
                variant="ghost"
                disabled={isPending}
                type="button"
                onClick={() => onCancel()}
              >
                Cancel
              </Button>
            )}
            <Button disabled={isPending} type="submit">
              {isEdit ? "Update" : "Create"}
            </Button>
          </div>
        </form>
      </Form>
    </>
  );
};
