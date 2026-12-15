"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  KeyRoundIcon,
  LaptopIcon,
  Loader2Icon,
  ShieldCheckIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { GeneratedAvatar } from "@/components/generated-avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface SessionRecord {
  id: string;
  token: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: Date | string;
  expiresAt: Date | string;
}

interface SettingsViewProps {
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
  currentSessionToken: string;
  initialSessions: SessionRecord[];
}

export const SettingsView = ({
  user,
  currentSessionToken,
  initialSessions,
}: SettingsViewProps) => {
  const router = useRouter();

  // Profile state
  const [name, setName] = useState(user.name);
  const [image, setImage] = useState(user.image ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOtherOnPasswordChange, setRevokeOtherOnPasswordChange] =
    useState(true);
  const [savingPassword, setSavingPassword] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<SessionRecord[]>(initialSessions);
  const [revokingToken, setRevokingToken] = useState<string | null>(null);
  const [revokingAllOthers, setRevokingAllOthers] = useState(false);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Display name cannot be empty.");
      return;
    }

    setSavingProfile(true);
    try {
      const { error } = await authClient.updateUser({
        name: trimmedName,
        image: image.trim() || undefined,
      });
      if (error) {
        toast.error(error.message || "Failed to update profile.");
        return;
      }
      toast.success("Profile updated.");
      router.refresh();
    } catch {
      toast.error("Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Current password is required.");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: revokeOtherOnPasswordChange,
      });
      if (error) {
        toast.error(error.message || "Failed to update password.");
        return;
      }
      toast.success("Password updated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (revokeOtherOnPasswordChange) {
        await refreshSessions();
      }
    } catch {
      toast.error("Failed to update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  const refreshSessions = async () => {
    const { data } = await authClient.listSessions();
    if (Array.isArray(data)) {
      setSessions(data as SessionRecord[]);
    }
  };

  const handleRevokeSession = async (token: string) => {
    setRevokingToken(token);
    try {
      const { error } = await authClient.revokeSession({ token });
      if (error) {
        toast.error(error.message || "Failed to revoke session.");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.token !== token));
      toast.success("Session revoked.");
    } catch {
      toast.error("Failed to revoke session.");
    } finally {
      setRevokingToken(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setRevokingAllOthers(true);
    try {
      const { error } = await authClient.revokeOtherSessions();
      if (error) {
        toast.error(error.message || "Failed to revoke other sessions.");
        return;
      }
      setSessions((prev) =>
        prev.filter((s) => s.token === currentSessionToken)
      );
      toast.success("All other sessions revoked.");
    } catch {
      toast.error("Failed to revoke other sessions.");
    } finally {
      setRevokingAllOthers(false);
    }
  };

  const otherSessionsCount = sessions.filter(
    (s) => s.token !== currentSessionToken
  ).length;

  return (
    <div className="flex-1 py-6 px-4 md:px-8 max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Account Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage your profile details, password, and active login sessions.
        </p>
      </div>

      {/* Profile Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserIcon className="size-4" />
            Profile
          </CardTitle>
          <CardDescription>
            Update how your name and avatar appear across meetings and chats.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div className="flex items-center gap-4">
              {image.trim() ? (
                <Avatar className="size-12">
                  <AvatarImage src={image.trim()} alt={name || user.name} />
                </Avatar>
              ) : (
                <GeneratedAvatar
                  seed={name || user.name}
                  variant="initials"
                  className="size-12"
                />
              )}
              <div className="text-sm">
                <p className="font-medium">{user.name}</p>
                <p className="text-muted-foreground">{user.email}</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="settings-name">Display Name</Label>
                <Input
                  id="settings-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-email">Email</Label>
                <Input
                  id="settings-email"
                  value={user.email}
                  disabled
                  className="bg-muted"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="settings-image">Avatar URL (optional)</Label>
              <Input
                id="settings-image"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="https://example.com/avatar.png"
              />
            </div>

            <Button type="submit" disabled={savingProfile}>
              {savingProfile && (
                <Loader2Icon className="size-4 animate-spin" />
              )}
              Save Profile
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Password Update */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <KeyRoundIcon className="size-4" />
            Password
          </CardTitle>
          <CardDescription>
            Change your password to keep your account secure.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="current-password">Current Password</Label>
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="revoke-others"
                checked={revokeOtherOnPasswordChange}
                onCheckedChange={(checked) =>
                  setRevokeOtherOnPasswordChange(checked === true)
                }
              />
              <Label
                htmlFor="revoke-others"
                className="text-sm font-normal cursor-pointer"
              >
                Sign out all other active sessions after changing password
              </Label>
            </div>

            <Button type="submit" disabled={savingPassword}>
              {savingPassword && (
                <Loader2Icon className="size-4 animate-spin" />
              )}
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Active Sessions */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheckIcon className="size-4" />
              Active Sessions
            </CardTitle>
            <CardDescription>
              Devices currently signed into your account.
            </CardDescription>
          </div>
          {otherSessionsCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRevokeOtherSessions}
              disabled={revokingAllOthers}
            >
              {revokingAllOthers && (
                <Loader2Icon className="size-4 animate-spin" />
              )}
              Revoke All Others ({otherSessionsCount})
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No active sessions found.
            </p>
          ) : (
            sessions.map((sess) => {
              const isCurrent = sess.token === currentSessionToken;
              return (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-4 rounded-lg border p-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <LaptopIcon className="size-5 mt-0.5 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium truncate">
                          {sess.userAgent || "Unknown device"}
                        </p>
                        {isCurrent && (
                          <Badge variant="secondary">Current session</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        IP: {sess.ipAddress || "Unavailable"} · Started{" "}
                        {new Date(sess.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  {!isCurrent && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRevokeSession(sess.token)}
                      disabled={revokingToken === sess.token}
                      aria-label="Revoke session"
                    >
                      {revokingToken === sess.token ? (
                        <Loader2Icon className="size-4 animate-spin" />
                      ) : (
                        <Trash2Icon className="size-4 text-destructive" />
                      )}
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
};
