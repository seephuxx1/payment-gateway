export function WalletSkeleton() {
  return (
    <div className="w-full max-w-md animate-pulse space-y-4" aria-busy>
      <div className="h-44 rounded-3xl bg-black/[0.06]" />
      <div className="h-72 rounded-3xl bg-black/[0.05]" />
    </div>
  );
}
