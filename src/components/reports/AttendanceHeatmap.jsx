import { buildHeatmap, toneFor } from "../../utils/attendanceHeatmap";
import { formatMonth } from "../../utils/reporting";
import styles from "./AttendanceHeatmap.module.css";

/**
 * One month's calendar grid, rendered as a wall-calendar-style heatmap.
 *
 * Each column is a month in the period; each cell is a day that exists in the
 * register. Days nobody marked are not cells -- there is nothing to show for
 * them, and a blank square reads as a missed day rather than an unmarked one.
 */
function MonthColumn({ month, weeks }) {
  return (
    <div className={styles.month}>
      <div className={styles.monthLabel}>{formatMonth(month)}</div>
      <div className={styles.grid}>
        {weeks.map((week, w) => (
          <div className={styles.week} key={w}>
            {week.map((status, d) => (
              <span
                key={d}
                className={`${styles.cell} ${status ? styles[toneFor(status)] : styles.unmarked}`}
                title={status || "No record"}
                aria-label={status || "No record"}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AttendanceHeatmap({ attendance, className }) {
  const { months, legend, empty } = buildHeatmap(attendance);

  if (empty) {
    return (
      <div className={[styles.heatmap, className].filter(Boolean).join(" ")}>
        <p className={styles.empty}>
          No attendance has been recorded for this period. This is not a grid of
          absences -- it is an absence of records.
        </p>
      </div>
    );
  }

  return (
    <div className={[styles.heatmap, className].filter(Boolean).join(" ")}>
      <div className={styles.columns}>
        {months.map((m) => (
          <MonthColumn key={m.month} month={m.month} weeks={m.weeks} />
        ))}
      </div>
      <ul className={styles.legend} aria-label="Attendance legend">
        {legend.map((item) => (
          <li key={item.tone} className={styles.legendItem}>
            <span className={[styles.swatch, styles[item.tone]].join(" ")} />
            <span>{item.label}</span>
          </li>
        ))}
        <li className={styles.legendItem}>
          <span className={[styles.swatch, styles.notMarked].join(" ")} />
          <span>Not marked</span>
        </li>
      </ul>
    </div>
  );
}