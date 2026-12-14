import { createContext, useContext } from "react";

/**
 * Shared communication actions for the Parent Portal shell and its routes.
 * Mutations on communication pages use this to refresh the shell's unread
 * badge immediately instead of waiting for the bell to be opened.
 */
export const ParentCommunicationContext = createContext({
  refreshUnreadCount: () => {},
  // Incremented after a mark-all-read mutation so mounted communication views
  // can refetch their own scoped data, not just the shell badge.
  communicationVersion: 0,
});

export function useParentCommunication() {
  return useContext(ParentCommunicationContext);
}
