import styles from "./Tooltip.module.css";
import { useState, useRef, useEffect } from "react";

export default function Tooltip({ children, content, position = "top", className, ...rest }) {
  const [visible, setVisible] = useState(false);
  const tooltipRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setVisible(false);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const positions = {
    top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
    bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
    left: "right-full top-1/2 -translate-y-1/2 mr-2",
    right: "left-full top-1/2 -translate-y-1/2 ml-2",
  };

  return (
    <div
      ref={triggerRef}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      {...rest}
    >
      {children}
      {visible && content && (
        <div
          ref={tooltipRef}
          className={`${styles.tooltip} ${styles[position]} ${className || ""}`.trim()}
          role="tooltip"
        >
          {content}
        </div>
      )}
    </div>
  );
}