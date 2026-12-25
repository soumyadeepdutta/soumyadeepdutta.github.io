import styles from './Navbar.module.css'

export default function ThemeToggle({
  theme,
  toggleTheme,
  className = '',
  tabIndex,
}) {
  const next = theme === 'dark' ? 'light' : 'dark'
  const label = theme === 'dark' ? 'Light' : 'Dark'

  return (
    <button
      type="button"
      className={`${styles.themeToggle} ${className}`.trim()}
      onClick={(e) => {
        e.stopPropagation()
        toggleTheme()
      }}
      tabIndex={tabIndex}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <span className={styles.themeLabel}>{label}</span>
      <svg
        className={styles.themeIcon}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {next === 'light' ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" />
          </>
        ) : (
          <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2Z" />
        )}
      </svg>
    </button>
  )
}
