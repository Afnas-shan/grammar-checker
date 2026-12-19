"use client";

/**
 * Shared "🗑️ Clear" button for every tab: one tap resets the current
 * screen (inputs + result) so the user can start fresh without
 * backspacing everything. It never touches saved history.
 * Style matches the Scan tab's Clear button.
 */
export default function ClearButton({
  onClick,
  disabled = false,
  label = "Clear current text and result",
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="rounded-full border border-red-300 dark:border-red-800 px-5 py-3 text-sm font-semibold text-red-600 dark:text-red-400 transition hover:bg-red-50 dark:hover:bg-red-950 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
    >
      🗑️ Clear
    </button>
  );
}
