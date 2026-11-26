/**
 * Styles for the shared parent drawer shell.
 *
 * Kept in its own module so the Leave page only exports components, which
 * preserves React Fast Refresh while Trip History reuses the exact same
 * drawer classes.
 */
import styles from "./ParentLeave.module.css";

export { styles as parentDrawerStyles };
export default styles;
