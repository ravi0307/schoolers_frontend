import styles from "./Drawer.module.css";
import { useState, useEffect, useRef } from "react";

export function useDrawer() {
  const [hasOpened, setHasOpened] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  return {
    open: () => { setIsOpen(true); setHasOpened(true); },
    close: () => setIsOpen(false),
    hasOpened,
    isOpen,
  };
}

export default function Drawer({ children, open = false, onOpenChange, className = "", ...rest }) {
  useEffect(() => {
    if (onOpenChange) onOpenChange(open);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <div className={`${styles.drawer} ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}