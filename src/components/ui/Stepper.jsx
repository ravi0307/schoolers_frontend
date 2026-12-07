import styles from "./Stepper.module.css";

/**
 * Horizontal stepper — compact, accessible, matches Schoolers visual language.
 * The current step is highlighted; completed steps show a checkmark.
 */
export default function Stepper({ steps, current }) {
  return (
    <nav className={styles.stepper} aria-label="Onboarding progress">
      <ol className={styles.steps}>
        {steps.map((step, idx) => (
          <li key={step.key} className={`${styles.step} ${idx < current ? styles.complete : ""} ${idx === current ? styles.active : ""}`}>
            <button
              type="button"
              className={styles.button}
              onClick={() => {}}
              disabled
              aria-current={idx === current ? "step" : undefined}
            >
              <span className={styles.marker} aria-hidden="true">
                {idx < current ? "✓" : idx + 1}
              </span>
              <div className={styles.labels}>
                <span className={styles.title}>{step.title}</span>
                {step.subtitle && <span className={styles.subtitle}>{step.subtitle}</span>}
              </div>
            </button>
            {idx < steps.length - 1 && <span className={styles.connector} aria-hidden="true" />}
          </li>
        ))}
      </ol>
    </nav>
  );
}