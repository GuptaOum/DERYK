import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GoogleButton } from '../components/GoogleButton';

export default function Login() {
  const { signIn, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <header className="auth-nav">
        <span className="auth-brand">
          <img src="/deryk-mark.png" alt="" aria-hidden="true" className="auth-brand-mark" />
          <img src="/deryk-logo.png" alt="DERYK" className="auth-brand-word" />
        </span>
        <p className="text-sm text-white/50">
          New here?{' '}
          <Link to="/signup" className="text-white/80 underline-offset-4 hover:underline">
            Create an account
          </Link>
        </p>
      </header>

      <main className="auth-main">
        <section className="auth-col fade-up">
          <h1 className="auth-title">
            Rehearse every mission <span className="auth-title-soft">before it flies</span>
          </h1>
          <p className="auth-sub">Sign in to DERYK Mission Control</p>

          <div className="auth-card">
            <GoogleButton onClick={handleGoogle} disabled={googleLoading}>
              {googleLoading ? 'Signing in…' : 'Continue with Google'}
            </GoogleButton>

            <div className="auth-or">
              <span className="auth-or-line" />
              <span className="auth-or-text">or</span>
              <span className="auth-or-line" />
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
              <input
                type="email"
                required
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="lg-field"
              />
              <input
                type="password"
                required
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="lg-field"
              />
              {error && <p className="auth-error">{error}</p>}
              <button type="submit" disabled={submitting} className="auth-primary">
                {submitting ? 'Signing in…' : 'Continue with email'}
              </button>
            </form>
          </div>

          <p className="auth-foot">Authorised operators only. Sessions are logged.</p>
        </section>

        <section className="auth-visual" aria-hidden="true">
          <div className="auth-photo">
            <ImageIcon size={22} strokeWidth={1.5} />
            <span>Image placeholder</span>
          </div>
        </section>
      </main>
    </div>
  );
}
