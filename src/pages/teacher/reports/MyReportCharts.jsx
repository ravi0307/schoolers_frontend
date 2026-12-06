/**
 * Charts for the My Reports module, built on the recharts dependency the
 * project already ships. Each component is purely presentational: it receives
 * data from the report API and never derives payroll or attendance rules.
 */
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const CHART_COLORS = {
  teal: "#0e8c8c",
  tealDark: "#0a6f6f",
  tealSoft: "#bfe9e6",
  green: "#2bb673",
  greenSoft: "#d9f5e7",
  red: "#e05252",
  redSoft: "#fbe0e0",
  amber: "#e8a33d",
  amberSoft: "#fdf0d9",
  blue: "#3b82c4",
  blueSoft: "#dcebfa",
  purple: "#7c5cd6",
  purpleSoft: "#eae4fb",
  slate: "#8194a6",
};

const tooltipStyle = {
  background: "#ffffff",
  border: "1px solid #dbe7ef",
  borderRadius: 10,
  boxShadow: "0 10px 28px rgba(13, 42, 66, 0.12)",
  padding: "8px 12px",
  fontSize: 12,
  color: "#1c3a52",
};

function EmptyChart({ children }) {
  return (
    <div
      style={{
        display: "grid",
        minHeight: 160,
        placeItems: "center",
        color: "#7a8ea0",
        fontSize: 13,
        textAlign: "center",
        padding: "1rem",
      }}
    >
      {children}
    </div>
  );
}

/** Monthly attendance percentage line with a soft teal fill. */
export function AttendanceTrendChart({ data = [], height = 230, domain = [80, 100] }) {
  const points = data
    .filter((row) => row?.percentage !== null && row?.percentage !== undefined)
    .map((row) => ({
      label: row.label || row.month || "",
      percentage: Number(row.percentage),
    }));

  if (!points.length) {
    return <EmptyChart>No attendance trend data for the selected period</EmptyChart>;
  }
  const values = points.map((point) => point.percentage);
  const low = Math.max(0, Math.floor((Math.min(...values) - 5) / 5) * 5);
  const high = Math.min(100, Math.ceil((Math.max(...values) + 5) / 5) * 5);

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <AreaChart data={points} margin={{ top: 12, right: 18, left: -10, bottom: 0 }}>
          <defs>
            <linearGradient id="attendanceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(14,140,140,0.28)" />
              <stop offset="100%" stopColor="rgba(14,140,140,0.02)" />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e6eef3" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6b8091" }} axisLine={false} tickLine={false} dy={8} />
          <YAxis
            tick={{ fontSize: 11, fill: "#6b8091" }}
            axisLine={false}
            tickLine={false}
            domain={[low || domain[0], high || domain[1]]}
            tickCount={5}
            tickFormatter={(value) => `${value}%`}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value) => [`${Number(value).toFixed(1)}%`, "Attendance"]}
          />
          <Area
            type="monotone"
            dataKey="percentage"
            stroke={CHART_COLORS.teal}
            strokeWidth={2.5}
            fill="url(#attendanceFill)"
            dot={{ r: 3, fill: "#fff", stroke: CHART_COLORS.teal, strokeWidth: 2 }}
            activeDot={{ r: 5, fill: CHART_COLORS.teal, stroke: "#fff", strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const STATUS_VALUE = { Present: 100, "Half day": 50, Absent: 0, "On leave": 0 };
const STATUS_COLOR = {
  Present: CHART_COLORS.teal,
  "Half day": CHART_COLORS.blue,
  Absent: CHART_COLORS.red,
  "On leave": CHART_COLORS.amber,
};
const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function dayLabel(iso) {
  const day = Number(String(iso || "").slice(8, 10));
  const month = Number(String(iso || "").slice(5, 7));
  if (!day || !month) return String(day || "");
  return `${day} ${SHORT_MONTHS[month - 1]}`;
}

function StatusDot({ cx, cy, payload }) {
  const color = STATUS_COLOR[payload?.status] || CHART_COLORS.teal;
  return <circle cx={cx} cy={cy} r={3.5} fill={color} stroke="#fff" strokeWidth={1.5} />;
}

/** Per-day attendance status area used on the My Attendance page. */
export function DailyAttendanceChart({ days = [], height = 210 }) {
  const data = days.map((day) => ({
    label: dayLabel(day.date),
    value: STATUS_VALUE[day.status] ?? 100,
    status: day.status,
  }));
  if (!data.length) {
    return <EmptyChart>No attendance rows for the selected period</EmptyChart>;
  }
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 12, right: 18, left: -10, bottom: 0 }}>
          <defs>
            <linearGradient id="dailyAttendanceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(14,140,140,0.26)" />
              <stop offset="100%" stopColor="rgba(14,140,140,0.03)" />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e6eef3" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#6b8091" }}
            axisLine={false}
            tickLine={false}
            dy={8}
            interval={Math.max(0, Math.ceil(data.length / 7) - 1)}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 20, 40, 60, 80, 100]}
            tick={{ fontSize: 11, fill: "#6b8091" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value) => `${value}%`}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(_value, _name, item) => [item?.payload?.status || "", "Status"]}
            labelFormatter={(label) => label}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={CHART_COLORS.teal}
            strokeWidth={2}
            fill="url(#dailyAttendanceFill)"
            dot={<StatusDot />}
            activeDot={<StatusDot />}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Weekly teaching periods by weekday. */
export function WeekdayBarChart({ data = [], height = 220 }) {
  if (!data.length) {
    return <EmptyChart>No timetable entries for the current week</EmptyChart>;
  }
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 18, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e6eef3" />
          <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#6b8091" }} axisLine={false} tickLine={false} dy={6} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#6b8091" }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: "rgba(14,140,140,0.06)" }}
            contentStyle={tooltipStyle}
            formatter={(value) => [`${value} periods`, "Teaching"]}
          />
          <Bar dataKey="periods" radius={[6, 6, 0, 0]} fill={CHART_COLORS.teal} barSize={34} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Donut used for attendance, leave and subject distributions. */
export function DonutChart({
  data = [],
  height = 210,
  centerLabel,
  centerValue,
  colors = [CHART_COLORS.teal, CHART_COLORS.tealSoft, CHART_COLORS.amber, CHART_COLORS.red],
  showCenter = true,
}) {
  const total = data.reduce((sum, item) => sum + Number(item.value || 0), 0);
  if (!total) {
    return <EmptyChart>No data to chart</EmptyChart>;
  }
  return (
    <div style={{ position: "relative", width: "100%", height }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="88%"
            paddingAngle={2}
            stroke="#fff"
            strokeWidth={2}
          >
            {data.map((entry, index) => (
              <Cell key={entry.name || index} fill={entry.color || colors[index % colors.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value, name) => [
              `${value} (${Math.round((Number(value) / total) * 100)}%)`,
              name,
            ]}
          />
        </PieChart>
      </ResponsiveContainer>
      {showCenter && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeContent: "center",
            pointerEvents: "none",
            textAlign: "center",
          }}
        >
          <span style={{ color: "#122f4b", fontSize: 20, fontWeight: 800, lineHeight: 1.1 }}>
            {centerValue ?? total}
          </span>
          {centerLabel && (
            <span style={{ color: "#6b8091", fontSize: 11, marginTop: 2 }}>{centerLabel}</span>
          )}
        </div>
      )}
    </div>
  );
}
