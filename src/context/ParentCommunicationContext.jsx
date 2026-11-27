import { createContext, useContext } from "react";

/**
 * Shared communication actions for the Parent Portal shell and its routes.
 * Mutations on communication pages use this to refresh the shell's unread
 * badge immediately instead of waiting for the bell to be opened.
 */
export const ParentCommunicationContext = createContext({
  refreshUnreadCount: () => {},
});

export function useParentCommunication() {
  return useContext(ParentCommunicationContext);
}
