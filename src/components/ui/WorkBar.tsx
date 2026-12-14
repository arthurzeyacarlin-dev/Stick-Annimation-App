import styles from "./WorkBar.module.css";

/** The one loading bar of the app. `pct` null = the number is not known, so none is shown: the blue glides along. */
export function WorkBar({ pct, label, size, className }: { pct: number | null; label?: string; size?: "thin" | "small"; className?: string }) {
  const known = pct === null ? null : Math.max(2, Math.min(100, pct));
  return (
    <span className={className ? `${styles.bar} ${className}` : styles.bar} data-waiting={known === null ? "" : undefined} data-thin={size === "thin" ? "" : undefined} data-small={size === "small" ? "" : undefined}
      {...(label ? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, ...(known === null ? {} : { "aria-valuenow": Math.round(known) }) } : { "aria-hidden": true })}>
      <i style={known === null ? undefined : { width: `${known}%` }} />
    </span>
  );
}
