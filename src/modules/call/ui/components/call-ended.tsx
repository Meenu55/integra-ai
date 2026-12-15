import Link from "next/link";

import { Button } from "@/components/ui/button";

import "@stream-io/video-react-sdk/dist/css/styles.css";

interface Props {
  meetingName?: string;
}

export const CallEnded = ({ meetingName }: Props) => {
  const trimmedName = meetingName?.trim();

  return (
    <div className="flex flex-col items-center justify-center h-full bg-radial from-sidebar-accent to-sidebar">
      <div className="py-4 px-8 flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center justify-center gap-y-6 bg-background rounded-lg p-10 shadow-sm max-w-lg w-full">
          <div className="flex flex-col gap-y-2 text-center min-w-0 w-full">
            <h6 className="text-lg font-medium">You have ended the call</h6>
            {trimmedName ? (
              <p className="text-sm font-medium text-muted-foreground break-words">
                {trimmedName}
              </p>
            ) : null}
            <p className="text-sm">Summary will appear in a few minutes.</p>
          </div>
          <Button asChild>
            <Link href="/meetings">Back to meetings</Link>
          </Button>
        </div>
      </div>
    </div>
  );
};
