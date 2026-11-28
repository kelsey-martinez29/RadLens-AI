import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function TrendChart({ points = [], height = 200 }) {
  if (points.length === 0) {
    return (
      <p style={{ fontSize: 12.5, color: "var(--as1-text-2)", padding: "12px 0" }}>
        No measured lesions yet — run an analysis on a study to start the trend.
      </p>
    );
  }

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 14, bottom: 4, left: -18 }}>
          <CartesianGrid stroke="#1c2640" strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: "#7f91b0", fontSize: 10, fontFamily: "JetBrains Mono, monospace" }}
            axisLine={{ stroke: "#1c2640" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "#7f91b0", fontSize: 10, fontFamily: "JetBrains Mono, monospace" }}
            axisLine={false}
            tickLine={false}
            width={52}
            unit=" mm"
          />
          <Tooltip
            contentStyle={{
              background: "#0b1120",
              border: "1px solid #1c2640",
              borderRadius: 4,
              fontSize: 11,
              fontFamily: "JetBrains Mono, monospace",
            }}
            labelStyle={{ color: "#f0f4fa" }}
            itemStyle={{ color: "#00e5ff" }}
            formatter={(v) => [`${Number(v).toFixed(1)} mm`, "Diameter"]}
          />
          <Line
            type="monotone"
            dataKey="diameter"
            stroke="#00e5ff"
            strokeWidth={1.6}
            dot={{ r: 3, fill: "#00e5ff", strokeWidth: 0 }}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}