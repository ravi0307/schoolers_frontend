import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import styles from "./AttendanceTrendChart.module.css";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const LINE = "#2f9e7f";
const GRADIENT_START = "rgba(47, 158, 127, 0.22)";
const GRADIENT_END = "rgba(47, 158, 127, 0)";

/** "2026-09" -> "Sep". Anything else is trimmed to three characters. */
function shortMonth(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value || ""));
  if (match) {
    const index = Number(match[2]) - 1;
    if (MONTHS[index]) return MONTHS[index];
  }
  return String(value || "").slice(0, 3);
}

function toPoints(data) {
  const rows = Array.isArray(data) ? data : data?.monthly || [];
  return rows
    .map((row, index) => ({
      name: shortMonth(row?.month || row?.label || `M${index + 1}`),
      value: row?.percentage !== undefined && row?.percentage !== null
        ? Number(row.percentage)
        : row?.value,
      raw: row,
    }))
    .filter((point) => Number.isFinite(point.value));
}

function domainFor(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = Math.max(2, (max - min) * 0.35);
  let lower = Math.max(0, Math.floor((min - padding) / 5) * 5);
  let upper = Math.min(100, Math.ceil((max + padding) / 5) * 5);
  if (upper - lower < 10) {
    lower = Math.max(0, lower - 5);
    upper = Math.min(100, upper + 5);
  }
  if (upper <= lower) upper = Math.min(100, lower + 10);
  return [lower, upper];
}

function AttendanceTrendChart({ data, height = 190 }) {
  const points = toPoints(data);

  if (!points.length) {
    return (
      <div className={styles.empty} role="img" aria-label="No attendance trend data">
        <span>No attendance data for the selected period</span>
      </div>
    );
  }

  const domain = domainFor(points.map((point) => point.value));

  return (
    <div className={styles.container} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id="attendanceTrendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={GRADIENT_START} />
              <stop offset="100%" stopColor={GRADIENT_END} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 4"
            vertical={false}
            horizontal
            stroke="#e6eef0"
          />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: "#6b7f8a" }}
            axisLine={false}
            tickLine={false}
            dy={6}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#6b7f8a" }}
            axisLine={false}
            tickLine={false}
            domain={domain}
            tickCount={5}
            tickFormatter={(value) => `${value}%`}
          />
          <Tooltip
            cursor={{ stroke: "#cfdfe3", strokeWidth: 1 }}
            formatter={(value) => [`${value}%`, "Attendance"]}
            labelFormatter={(label) => label}
            contentStyle={{
              background: "#ffffff",
              border: "1px solid #dce7ea",
              borderRadius: "8px",
              boxShadow: "0 8px 24px rgba(7, 28, 47, 0.12)",
              padding: "8px 12px",
              fontSize: "12px",
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={LINE}
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#attendanceTrendFill)"
            dot={{ r: 3, fill: "#ffffff", stroke: LINE, strokeWidth: 2 }}
            activeDot={{ r: 5, fill: LINE, strokeWidth: 2, stroke: "#ffffff" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default AttendanceTrendChart;
