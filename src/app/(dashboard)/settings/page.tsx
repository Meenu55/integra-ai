import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import {
  SessionRecord,
  SettingsView,
} from "@/modules/settings/ui/views/settings-view";

const Page = async () => {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({
    headers: requestHeaders,
  });

  if (!session) {
    redirect("/sign-in");
  }

  let activeSessions: SessionRecord[] = [];
  try {
    const listed = await auth.api.listSessions({
      headers: requestHeaders,
    });
    if (Array.isArray(listed)) {
      activeSessions = listed;
    }
  } catch {
    activeSessions = [];
  }

  return (
    <SettingsView
      user={session.user}
      currentSessionToken={session.session.token}
      initialSessions={activeSessions}
    />
  );
};

export default Page;
