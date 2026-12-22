/**
 * Apply the least-privilege role to application users provisioned in Stream.
 * Keep this server-side so callers cannot choose an elevated role.
 */
export function withRegularStreamRole<T extends { id: string }>(user: T) {
  return {
    ...user,
    role: "user" as const,
  };
}
