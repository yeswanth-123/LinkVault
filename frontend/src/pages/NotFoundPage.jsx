import { Link } from 'react-router-dom';

// Display 404 error page when user navigates to undefined route
export default function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-20 sm:py-28 text-center animate-fade-in-up">
      <div className="glass rounded-3xl p-8 sm:p-12">
        <div className="text-8xl sm:text-9xl font-bold text-gradient mb-4 leading-none">404</div>
        <h2 className="text-xl sm:text-2xl font-bold text-white mb-3">Lost in the void</h2>
        <p className="text-white/40 mb-8 text-sm sm:text-base">The page you&apos;re looking for has vanished into thin air.</p>
        <Link
          to="/"
          className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
          Back to Home
        </Link>
      </div>
    </div>
  );
}
