import {
  MONTH_OPTIONS,
  anchorFromParts,
  isAfterMonthAnchor,
  monthAnchorParts,
  yearOptions,
} from "../../utils/accountsFlow";
import Select from "./Select";

/** Years between a window's two ends, or the usual list when it has none. */
function boundedYears(yearValue, startAt, stopAt) {
  const firstYear = monthAnchorParts(startAt)?.year;
  const lastYear = monthAnchorParts(stopAt)?.year;
  if (firstYear && lastYear && lastYear >= firstYear) {
    return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);
  }
  return yearOptions(String(yearValue), { current: stopAt || undefined });
}

/**
 * A month and a year, as two dropdowns.
 *
 * A native month input draws its own month and year spinners, so how it looks
 * is the browser's decision rather than ours; it also differs between platforms,
 * and on several of them the field is a text box that will read a half-typed
 * year as a real one. A pair of `<select>`s can only ever hold valid values,
 * which means nothing downstream can be pointed at a month that does not exist,
 * and both pick up the page's own styling.
 *
 * Each half is resolved against the other, so this is one control split in two:
 * picking April in 2027 when the value is September 2026 is April 2027, not an
 * April that failed to leave 2026 behind.
 *
 * `stopAt` is the boundary a picker that holds no future values should stop at.
 * It is passed in rather than read from the clock here, because whether the
 * future is reachable is the caller's decision -- the fee grid can read months
 * a deposit has written ahead, the salary grid cannot.
 *
 * `startAt` is the other half of a bounded window: a financial year's first
 * month. With both ends supplied the picker only offers the months that year
 * actually contains, so a period can never be read against the wrong year.
 */
export default function MonthYearPicker({
  value,
  onChange,
  disabled = false,
  startAt = "",
  stopAt = "",
  monthLabel = "Month",
  yearLabel = "Year",
}) {
  // Falls back to the stop rather than to nothing: a picker with no value has to
  // render *something* selected, and the stop is the only month it is willing to
  // stand on.
  const parts = monthAnchorParts(value) || monthAnchorParts(stopAt) || { year: "", month: "" };
  const lower = monthAnchorParts(startAt) ? startAt : "";
  const upper = monthAnchorParts(stopAt) ? stopAt : "";
  const years = boundedYears(parts.year, lower, upper);

  // No boundary means no bound: with nothing to stop at or start from, every
  // month of every listed year is a legal value.
  const monthUnavailable = (month) => {
    const candidate = anchorFromParts(parts.year, month);
    if (upper && isAfterMonthAnchor(candidate, upper)) return true;
    return Boolean(lower) && isAfterMonthAnchor(lower, candidate);
  };
  // A year is tested on its FIRST month for the upper bound and its LAST for the
  // lower one. January of next year is the only month that can put a whole year
  // ahead of the stop, and a year is out of the lower bound only once its
  // December is still before the window opens.
  const yearUnavailable = (year) => {
    if (upper && isAfterMonthAnchor(anchorFromParts(year, 1), upper)) return true;
    return Boolean(lower) && isAfterMonthAnchor(lower, anchorFromParts(year, 12));
  };

  function onPickMonth(month) {
    const next = anchorFromParts(parts.year, month);
    if (next) onChange(next);
  }

  function onPickYear(year) {
    const next = anchorFromParts(year, parts.month);
    if (next) onChange(next);
  }

  return (
    <>
      <Select
        className="week-selector-pick week-selector-month"
        value={String(parts.month).padStart(2, "0")}
        onChange={(event) => onPickMonth(event.target.value)}
        disabled={disabled}
        aria-label={monthLabel}
      >
        {MONTH_OPTIONS.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={monthUnavailable(option.value)}
          >
            {option.label}
          </option>
        ))}
      </Select>
      <Select
        className="week-selector-pick week-selector-year"
        value={String(parts.year)}
        onChange={(event) => onPickYear(event.target.value)}
        disabled={disabled}
        aria-label={yearLabel}
      >
        {years.map((year) => (
          <option key={year} value={year} disabled={yearUnavailable(year)}>
            {year}
          </option>
        ))}
      </Select>
    </>
  );
}
