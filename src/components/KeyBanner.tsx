"use client";

export default function KeyBanner({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}) {
  return (
    <section className="rounded-3xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950 p-4 shadow-sm sm:p-5">
      <h2 className="font-bold text-amber-900 dark:text-amber-100">Add your AI key to start</h2>
      <p className="mt-1 text-sm leading-relaxed text-amber-800 dark:text-amber-200">
        This free app uses <strong>your own</strong> AI API key — the site
        owner provides no key and pays nothing. Add your key once in
        Settings; it stays saved in this browser only.
      </p>
      <button
        type="button"
        onClick={onOpenSettings}
        className="mt-3 rounded-full bg-emerald-600 px-5 py-2.5 font-semibold text-white transition hover:bg-emerald-700"
      >
        Open Settings
      </button>
    </section>
  );
}
