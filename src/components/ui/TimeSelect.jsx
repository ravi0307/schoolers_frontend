const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
import Select from "./Select";

export const EMPTY_TIME = { hour: "", minute: "", meridiem: "AM" };

export function isTimeEmpty({ hour, minute }) {
  return !hour && !minute;
}

/** True when exactly one of hour/minute is picked — not saveable, not "left blank" either. */
export function isTimeIncomplete(time) {
  return !isTimeEmpty(time) && !(time.hour && time.minute);
}

/** Builds the "7:50 AM" string the API stores, or "" when the time isn't fully picked. */
export function formatTime({ hour, minute, meridiem }) {
  if (!hour || !minute) return "";
  return `${hour}:${minute} ${meridiem}`;
}

export default function TimeSelect({ label, value, onChange, disabled = false }) {
  const set = (patch) => onChange({ ...value, ...patch });

  return (
    <div className="field">
      <label>{label}</label>
      <div className="grid3">
        <Select value={value.hour} onChange={(e) => set({ hour: e.target.value })} aria-label={`${label} hour`} disabled={disabled}>
          <option value="">Hour</option>
          {HOURS.map((h) => (
            <option key={h} value={h}>{h}</option>
          ))}
        </Select>
        <Select value={value.minute} onChange={(e) => set({ minute: e.target.value })} aria-label={`${label} minute`} disabled={disabled}>
          <option value="">Min</option>
          {MINUTES.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </Select>
        <Select value={value.meridiem} onChange={(e) => set({ meridiem: e.target.value })} aria-label={`${label} AM/PM`} disabled={disabled}>
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </Select>
      </div>
    </div>
  );
}
