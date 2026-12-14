import styles from "./Drawer.module.css";
import { useState, useEffect, useRef, useCallback } from "react";

export function useDrawer() {
  const [hasOpened, setHasOpened] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback(() => {
    setIsOpen(true);
    setHasOpened(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  return {
    open,
    close,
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