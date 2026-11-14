import styles from "./ClassStrengthChart.module.css";

function toRows(data) {
  const rows = Array.isArray(data) ? data : data?.by_class || [];
  const rank = (name) => {
    const match = /\d+/.exec(String(name || ""));
    return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
  };
  return rows
    .map((row, index) => ({
      key: row?.class_id ?? row?.class_name ?? index,
      name: row?.class_name || row?.name || `Class ${index + 1}`,
      students: Number(row?.students ?? row?.student_count ?? row?.value ?? 0),
    }))
    .filter((row) => Number.isFinite(row.students))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
    .slice(0, 6);
}

function ClassStrengthChart({ data, onViewAll }) {
  const rows = toRows(data);

  if (!rows.length) {
    return (
      <div className={styles.empty} role="img" aria-label="No class strength data">
        <span>No class data for the selected period</span>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.headerRow} aria-hidden="true">
        <span>Class</span>
        <span>Students</span>
      </div>
      <ul className={styles.list} aria-label="Class-wise strength">
        {rows.map((row) => (
          <li key={row.key} className={styles.row}>
            <span className={styles.className}>{row.name}</span>
            <span className={styles.count}>{row.students}</span>
          </li>
        ))}
      </ul>
      {onViewAll && (
        <button type="button" className={styles.viewAll} onClick={onViewAll}>
          View full report <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
  );
}

export default ClassStrengthChart;
