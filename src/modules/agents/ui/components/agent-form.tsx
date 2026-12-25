"use client";

import { z } from "zod";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { GeneratedAvatar } from "@/components/generated-avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

import { AGENT_TEMPLATES } from "../../constants/templates";
import { AgentGetOne } from "../../types";
import { agentsInsertSchema, AGENT_VOICES } from "../../schemas";

const VOICE_LABELS: Record<(typeof AGENT_VOICES)[number], string> = {
  alloy: "Alloy — balanced and neutral",
  ash: "Ash — clear and direct",
  ballad: "Ballad — warm and expressive",
  coral: "Coral — friendly and conversational",
  echo: "Echo — smooth and confident",
  sage: "Sage — calm and thoughtful",
  shimmer: "Shimmer — bright and gentle",
  verse: "Verse — lively and expressive",
};

interface AgentFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  initialValues?: AgentGetOne;
}

export const AgentForm = ({
  onSuccess,
  onCancel,
  initialValues,
}: AgentFormProps) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const isEdit = !!initialValues?.id;

  const createAgent = useMutation(
    trpc.agents.create.mutationOptions({
      onSuccess: async () => {
        toast.success(isEdit ? "Agent updated!" : "Agent created!");
        await Promise.all([
          queryClient.invalidateQueries(trpc.agents.getMany.queryOptions({})),
          queryClient.invalidateQueries(trpc.dashboard.getOverview.queryOptions()),
        ]);
        onSuccess?.();
      },
      onError: (error) => toast.error(error.message),
    })
  );

  const updateAgent = useMutation(
    trpc.agents.update.mutationOptions({
      onSuccess: async () => {
        toast.success("Agent updated!");
        await Promise.all([
          queryClient.invalidateQueries(trpc.agents.getMany.queryOptions({})),
          queryClient.invalidateQueries(trpc.dashboard.getOverview.queryOptions()),
        ]);
        if (initialValues?.id) {
          await queryClient.invalidateQueries(
            trpc.agents.getOne.queryOptions({ id: initialValues.id })
          );
        }
        onSuccess?.();
      },
      onError: (error) => toast.error(error.message),
    })
  );

  const form = useForm<z.infer<typeof agentsInsertSchema>>({
    resolver: zodResolver(agentsInsertSchema),
    defaultValues: {
      name: initialValues?.name ?? "",
      instructions: initialValues?.instructions ?? "",
      voice: initialValues?.voice ?? "alloy",
    },
  });

  const isPending = createAgent.isPending || updateAgent.isPending;

  const applyTemplate = (templateId: string) => {
    const template = AGENT_TEMPLATES.find((item) => item.id === templateId);

    if (!template) return;

    form.setValue("name", template.defaultName, {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("instructions", template.instructions, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const onSubmit = (values: z.infer<typeof agentsInsertSchema>) => {
    if (isEdit) {
      updateAgent.mutate({ ...values, id: initialValues.id });
    } else {
      createAgent.mutate(values);
    }
  };

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
        {!isEdit && (
          <section className="space-y-3" aria-labelledby="agent-templates-heading">
            <div className="space-y-1">
              <h3 id="agent-templates-heading" className="text-sm font-medium">
                Start with a template
              </h3>
              <p className="text-muted-foreground text-xs">
                Choose a persona to prefill the form. You can customize it before saving.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {AGENT_TEMPLATES.map((template) => {
                const Icon = template.icon;

                return (
                  <Button
                    key={template.id}
                    type="button"
                    variant="outline"
                    className="h-auto min-h-24 justify-start whitespace-normal p-3 text-left"
                    onClick={() => applyTemplate(template.id)}
                    disabled={isPending}
                    aria-label={`Use ${template.title} template`}
                  >
                    <span className="flex w-full items-start gap-3">
                      <span className="mt-0.5 rounded-md bg-muted p-2">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 space-y-1">
                        <span className="block text-sm font-medium">
                          {template.title}
                        </span>
                        <span className="block text-muted-foreground text-xs font-normal">
                          {template.description}
                        </span>
                      </span>
                    </span>
                  </Button>
                );
              })}
            </div>
          </section>
        )}
        <GeneratedAvatar
          seed={form.watch("name")}
          variant="botttsNeutral"
          className="border size-16"
        />
        <FormField
          name="name"
          control={form.control}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder="Enter agent name (e.g., Study Buddy)"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          name="instructions"
          control={form.control}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Instructions</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  placeholder="Describe what this agent should do (e.g., 'You are a math tutor who explains concepts in simple steps.')"
                  rows={10}
                  className="min-h-48 resize-y"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          name="voice"
          control={form.control}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Voice persona</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger aria-label="Select AI agent voice">
                    <SelectValue placeholder="Choose a voice" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {AGENT_VOICES.map((voice) => (
                    <SelectItem key={voice} value={voice}>
                      {VOICE_LABELS[voice]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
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
  );
};
