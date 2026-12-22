import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '../../components/ui/index.jsx';
import { useAuth, roleHome } from '../../context/AuthContext.jsx';

export function NotFoundBody({ plain }) {
  const { user } = useAuth();
  return (
    <div className={`notfound ${plain ? 'notfound--plain' : ''}`}>
      <div className="notfound__num" aria-hidden="true">
        4<em>0</em>4
      </div>
      <h1 className="notfound__title">This thread leads nowhere.</h1>
      <p className="notfound__text">
        The page you were looking for has moved, been donated to a better cause, or never existed. Let&apos;s get you back to something useful.
      </p>
      <div className="row row--wrap" style={{ justifyContent: 'center', gap: 10, marginTop: 8 }}>
        {user ? (
          <Button to={roleHome(user)} variant="primary" icon={<Compass size={16} />}>
            Back to my dashboard
          </Button>
        ) : (
          <Button to="/" variant="primary" icon={<ArrowLeft size={16} />}>
            Back to home
          </Button>
        )}
        <Button to="/ngos" variant="outline">
          Browse NGO partners
        </Button>
      </div>
      {user ? (
        <Link to="/" className="link tiny" style={{ marginTop: 4 }}>
          Or visit the public home page
        </Link>
      ) : null}
    </div>
  );
}

export default function NotFound() {
  return <NotFoundBody />;
}
