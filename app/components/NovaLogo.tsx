export function NovaLogo({ withText = true }: { withText?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-indigo-600 text-xs font-bold text-white">
        N
      </div>
      {withText && (
        <span className="text-lg font-semibold leading-none text-indigo-200">Nova</span>
      )}
    </div>
  );
}
