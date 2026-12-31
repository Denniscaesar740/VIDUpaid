import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Radio } from 'lucide-react';

export function LegalPage() {
  const location = useLocation();
  const isPrivacy = location.pathname === '/privacy';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-white/10 bg-zinc-950/80 backdrop-blur-xl">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center">
              <Radio className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm text-white">Vidu S3 Studio</span>
          </Link>
          <Link
            to="/signup"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Sign Up
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 space-y-6">
        <h1 className="text-3xl font-bold text-white">
          {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
        </h1>
        <p className="text-xs text-zinc-500">Last updated: December 2026</p>

        {isPrivacy ? (
          <div className="space-y-4 text-sm text-zinc-300 leading-relaxed">
            <p>
              We collect only the account information needed to operate your studio: your full name,
              email address, securely hashed password (scrypt with random salt), your server-issued
              API key, and your credit transaction history.
            </p>
            <p>
              All master upstream credentials remain strictly on our backend server and are never
              shared with or exposed to client browsers.
            </p>
            <p>
              You may rotate your personal API key at any time from your Billing &amp; Credits page.
            </p>
          </div>
        ) : (
          <div className="space-y-4 text-sm text-zinc-300 leading-relaxed">
            <p>
              By creating an account, you agree to use real-time character transformation and avatar
              streaming responsibly and in compliance with applicable laws.
            </p>
            <p>
              Each account receives a personal server-issued API key linked to a prepaid credit
              balance. Credits are deducted per live session started through the platform.
            </p>
            <p>
              Abuse, automated scraping, or unauthorized attempts to bypass authentication or rate
              limits may result in immediate key revocation or account suspension.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
