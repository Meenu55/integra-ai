interface MeetingAgendaProps {
  agenda: string | null;
}

export const MeetingAgenda = ({ agenda }: MeetingAgendaProps) => {
  if (!agenda?.trim()) {
    return null;
  }

  return (
    <section
      aria-labelledby="meeting-agenda-heading"
      className="rounded-lg border bg-white px-4 py-5"
    >
      <h2 id="meeting-agenda-heading" className="mb-2 text-lg font-medium">
        Meeting Agenda / Context Notes
      </h2>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
        {agenda.trim()}
      </p>
    </section>
  );
};
