import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import Card from "../ui/Card";
import styles from "./AccountsStatCard.module.css";

/**
 * One summary figure on an Accounts tab.
 *
 * The value is always a server-derived figure passed in by the caller. There is
 * no default, no placeholder amount and no invented figure: a card that has
 * nothing honest to show renders no value and no trend.
 *
 * `trend` compares two recorded months, never an expected one. `good` decides
 * the colour: a rising fee collection is green, a rising pending count is red,
 * so the arrow direction and the colour can disagree without lying.
 */
export default function AccountsStatCard({
  icon: Icon,
  label,
  value,
  sub,
  note,
  tone = "neutral",
  trend,
}) {
  const Arrow = trend?.direction === "down" ? ArrowDownRight : ArrowUpRight;
  const trendClass = trend?.good ? styles.trendGood : styles.trendBad;

  return (
    <Card className={`${styles.card} ${styles[tone] || ""}`.trim()}>
      <div className={styles.top}>
        <span className={styles.icon} aria-hidden="true">
          {Icon && <Icon size={20} />}
        </span>
        <span className={styles.label}>{label}</span>
      </div>
      <span className={styles.value}>{value}</span>
      {sub && <span className={styles.sub}>{sub}</span>}
      {trend && (
        <div className={styles.trendRow}>
          <span className={`${styles.trendPill} ${trendClass}`}>
            <Arrow size={13} aria-hidden="true" />
            {trend.text}
          </span>
          {trend.label && <span className={styles.trendLabel}>{trend.label}</span>}
        </div>
      )}
      {note && <span className={styles.note}>{note}</span>}
    </Card>
  );
}
