import RightDrawer from "../ui/RightDrawer";

/**
 * Shared details drawer for the Parent Portal. Delegates to RightDrawer so
 * every parent flow shares the same backdrop dismissal, Escape handling,
 * focus trapping and focus restoration.
 */
export default function ParentDrawer({ title, subtitle, eyebrow, onClose, footer, children }) {
  return (
    <RightDrawer open
      title={title}
      description={eyebrow ? `${eyebrow} · ${subtitle || ""}`.replace(/ · $/, "") : subtitle}
      onClose={onClose}
      closeLabel="Close details"
      footer={footer}
    >
      {children}
    </RightDrawer>
  );
}
