"use client";

export default function KeyBanner({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}) {
  return (
    <section className="glass-card-amber rounded-[28px] p-4 sm:p-5">
      <h2 className="font-bold text-amber-900 dark:text-amber-100">Add your AI key to start</h2>
      <p className="mt-1 text-sm leading-relaxed text-amber-800 dark:text-amber-200">
        This free app uses <strong>your own</strong> AI API key — the site
        owner provides no key and pays nothing. Add your key once in
        Settings; it stays saved in this browser only.
      </p>
      <button
        type="button"
        onClick={onOpenSettings}
        className="mt-3 btn-glass btn-glass-primary px-5 py-2.5 font-semibold text-white"
      >
        Open Settings
      </button>
    </section>
  );
}
