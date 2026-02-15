export default function Footer() {
  return (
    <footer className="relative z-10 border-t border-white/5 py-3 mt-auto">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-white/30 text-sm">
            <span className="text-gradient font-semibold">LinkVault</span>
            <span className="mx-2 text-white/10">|</span>
            Secure sharing with expiring links
          </p>
          <p className="text-white/20 text-xs">
            Built with care &bull; End-to-end secure
          </p>
        </div>
      </div>
    </footer>
  );
}
