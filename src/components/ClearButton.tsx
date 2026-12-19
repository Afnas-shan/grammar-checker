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
      className="btn-glass btn-glass-danger inline-flex h-12 items-center justify-center px-4 text-sm font-semibold text-red-600 dark:text-red-400"
    >
      🗑️ Clear
    </button>
  );
}
