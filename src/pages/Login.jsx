import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GoogleButton } from '../components/GoogleButton';
import { MissionStage } from '../components/MissionStage';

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
    <div className="auth-shell">
      <MissionStage>
        <ImageIcon size={22} strokeWidth={1.5} />
        <span>Mission visual — image placeholder</span>
      </MissionStage>

      <main className="auth-console">
        <div className="auth-console-inner fade-up">
          <span className="auth-console-brand auth-brand">
            <img src="/deryk-mark.png" alt="" aria-hidden="true" className="auth-brand-mark" />
            <img src="/deryk-logo.png" alt="DERYK" className="auth-brand-word" />
          </span>
          <span className="auth-eyebrow">
            <span className="dot" /> Operator access
          </span>
          <h1 className="auth-title">Sign in to Mission Control</h1>
          <p className="auth-sub">Continue to your simulation workspace.</p>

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

          <p className="auth-foot">Authorised operators only. Sessions are logged.</p>
          <p className="auth-alt">
            New here? <Link to="/signup">Create an account</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
