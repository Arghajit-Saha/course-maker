import { useTheme } from "../context/ThemeContext";

export function ThemePicker() {
  const { theme, setTheme } = useTheme();

  return (
    <label className="inline-flex items-center gap-2">
      <span className="hidden sm:inline text-xs text-[var(--text-secondary)]">
        Theme
      </span>
      <select
        aria-label="Color theme"
        value={theme}
        onChange={(event) => setTheme(event.target.value as typeof theme)}
        className="w-24 sm:w-32 rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] px-2 text-xs font-medium text-[var(--text-primary)]"
      >
        <option value="paper">Paper</option>
        <option value="coastal">Coastal</option>
        <option value="meadow">Meadow</option>
        <option value="midnight">Midnight</option>
      </select>
    </label>
  );
}