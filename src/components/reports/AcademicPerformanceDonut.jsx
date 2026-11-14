import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import styles from "./AcademicPerformanceDonut.module.css";

const SEGMENTS = [
  { key: "excellent", label: "≥ 90% (Excellent)", color: "#2f9e7f" },
  { key: "good", label: "75% – 89% (Good)", color: "#86cfad" },
  { key: "average", label: "50% – 74% (Average)", color: "#f0b089" },
  { key: "below", label: "< 50% (Needs Support)", color: "#ef8a8a" },
];

function AcademicPerformanceDonut({ data, height = 168 }) {
  const buckets = data || {};
  const segments = SEGMENTS.map((segment) => ({
    ...segment,
    value: Number(buckets[segment.key] || 0),
  }));
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);

  if (!total) {
    return (
      <div className={styles.empty} role="img" aria-label="No academic performance data">
        <span>No academic data for the selected period</span>
      </div>
    );
  }

  const chartData = segments
    .filter((segment) => segment.value > 0)
    .map((segment) => ({
      ...segment,
      percentage: Math.round((segment.value / total) * 100),
    }));

  const legendData = segments.map((segment) => ({
    ...segment,
    percentage: total ? Math.round((segment.value / total) * 100) : 0,
  }));

  return (
    <div className={styles.container}>
      <div className={styles.chart} style={{ height, width: height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius="64%"
              outerRadius="94%"
              paddingAngle={1}
              stroke="#ffffff"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {chartData.map((segment) => (
                <Cell key={segment.key} fill={segment.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [`${value} students`, name]}
              contentStyle={{
                background: "#ffffff",
                border: "1px solid #dce7ea",
                borderRadius: "8px",
                boxShadow: "0 8px 24px rgba(7, 28, 47, 0.12)",
                padding: "8px 12px",
                fontSize: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className={styles.center} aria-hidden="true">
          <span className={styles.centerValue}>{total.toLocaleString()}</span>
          <span className={styles.centerLabel}>Students</span>
        </div>
      </div>

      <ul className={styles.legend} aria-label="Academic performance bands">
        {legendData.map((segment) => (
          <li key={segment.key} className={styles.legendItem}>
            <span className={styles.dot} style={{ background: segment.color }} />
            <span className={styles.legendLabel}>{segment.label}</span>
            <span className={styles.legendPercent}>
              {segment.value ? `${segment.percentage}%` : "—"}
            </span>
            <span className={styles.legendCount}>({segment.value})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default AcademicPerformanceDonut;
