import EmptyState from "./EmptyState";
import LoadingState from "./LoadingState";
import Modal from "./Modal";
import Select from "./Select";
import Drawer, { useDrawer } from "./Drawer";
import DrawerOverlay from "./DrawerOverlay";
import DrawerContent from "./DrawerContent";
import DrawerHeader from "./DrawerHeader";
import DrawerTitle from "./DrawerTitle";
import DrawerDescription from "./DrawerDescription";
import DrawerClose from "./DrawerClose";
import DrawerFooter from "./DrawerFooter";

export { Modal, Select, Drawer, DrawerOverlay, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerClose, DrawerFooter, useDrawer };

export function Avatar({ name, size = 40, className, src }) {
  const initials = name?.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
  const hue = name ? Math.abs(name.split("").reduce((a, c) => a + c.charCodeAt(0), 0)) % 360 : 0;

  if (src) {
    return (
      <img
        src={src}
        alt=""
        className={["avatar", className].filter(Boolean).join(" ")}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <div
      className={["avatar", className].filter(Boolean).join(" ")}
      style={{
        width: size,
        height: size,
        background: `hsl(${hue}, 60%, 45%)`,
        color: "white",
        fontSize: size * 0.35,
        fontWeight: 600,
      }}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

export function Spinner({ label = "Loading..." }) {
  return <LoadingState label={label} />;
}

export function ErrorBanner({ message }) {
  if (!message) return null;
  return <div className="error-banner" role="alert">{message}</div>;
}

export function Empty({ icon, title, description, children }) {
  return (
    <EmptyState>
      {icon && <div className="empty-icon" aria-hidden="true">{icon}</div>}
      {title && <h3 className="empty-title">{title}</h3>}
      {description && <p className="empty-description">{description}</p>}
      {children}
    </EmptyState>
  );
}

export function Kpi({ n, label, onClick }) {
  const Content = (
    <>
      <div className="n">{n}</div>
      <div className="l">{label}</div>
    </>
  );
  if (onClick) {
    return <button className="kpi kpi-interactive" type="button" onClick={onClick}>{Content}</button>;
  }
  return (
    <div className="kpi">{Content}</div>
  );
}

export function Pill({ tone = "mute", children }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

export function initials(name = "") {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

export function ConfirmDialog({ open, title, message, confirmLabel = "Remove", destructive = true, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <Modal
      onClose={onCancel}
      titleId="confirm-title"
      overlayClassName="confirm-overlay"
      panelClassName="confirm-box"
    >
        <div className="confirm-title" id="confirm-title">{title}</div>
        <div className="confirm-message">{message}</div>
        <div className="confirm-actions">
          <button className="btn ghost" type="button" onClick={onCancel}>Cancel</button>
          <button className={destructive ? "btn danger" : "btn primary"} type="button" onClick={onConfirm}>{confirmLabel}</button>
        </div>
    </Modal>
  );
}
