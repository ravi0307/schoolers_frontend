import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Card from "../ui/Card";
import styles from "./AccountsStatCard.module.css";

/**
 * One summary figure on an Accounts tab.
 *
 * The value is always a server-derived figure passed in by the caller. There is
 * no default, no placeholder amount and no invented figure: a card that has
 * nothing honest to show renders no value and no trend.
 *
 * `unit` names what is being counted when the figure is not money, so a card
 * never reads as a currency balance it cannot support.
 *
 * `trend` compares two recorded months, never an expected one. `good` decides
 * the colour: a rising fee collection is green, a rising pending count is red,
 * so the arrow direction and the colour can disagree without lying. A flat
 * trend (no entries in the newest month, no change between months) is neutral.
 */
export default function AccountsStatCard({
  icon: Icon,
  label,
  value,
  unit,
  sub,
  note,
  tone = "neutral",
  trend,
}) {
  const flat = trend?.direction === "flat";
  const Arrow = trend?.direction === "down" ? ArrowDownRight : ArrowUpRight;
  const trendClass =
    trend?.good === true
      ? styles.trendGood
      : trend?.good === false
        ? styles.trendBad
        : styles.trendNeutral;

  return (
    <Card className={`${styles.card} ${styles[tone] || ""}`.trim()}>
      <div className={styles.top}>
        <span className={styles.icon} aria-hidden="true">
          {Icon && <Icon size={20} />}
        </span>
        <span className={styles.label}>{label}</span>
      </div>
      <span className={styles.valueRow}>
        <span className={styles.value}>{value}</span>
        {unit && <span className={styles.unit}>{unit}</span>}
      </span>
      {sub && <span className={styles.sub}>{sub}</span>}
      {trend && (
        <div className={styles.trendRow}>
          <span className={`${styles.trendPill} ${trendClass}`}>
            {flat ? (
              <Minus size={13} aria-hidden="true" />
            ) : (
              <Arrow size={13} aria-hidden="true" />
            )}
            {trend.text}
          </span>
          {trend.label && <span className={styles.trendLabel}>{trend.label}</span>}
        </div>
      )}
      {note && <span className={styles.note}>{note}</span>}
    </Card>
  );
}
