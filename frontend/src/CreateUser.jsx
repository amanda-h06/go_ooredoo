import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authFetch } from './auth';

const API_BASE = 'http://localhost:8081';

function CreateUser() {
  const navigate = useNavigate();
  const [me, setMe] = useState(null);       // who's currently logged in
  const [checked, setChecked] = useState(false); // have we finished checking yet
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('user');
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  // check who's logged in as soon as this page loads
  useEffect(() => {
    authFetch(`${API_BASE}/api/me`)
      .then((res) => {
        if (!res.ok) throw new Error('not logged in');
        return res.json();
      })
      .then((data) => setMe(data))
      .catch(() => setMe(null))
      .finally(() => setChecked(true));
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    authFetch(`${API_BASE}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, role }),
    })
      .then((res) => {
        if (!res.ok) return res.text().then((t) => { throw new Error(t); });
        return res.json();
      })
      .then(() => {
        setMessage(`User "${username}" created.`);
        setUsername('');
        setPassword('');
        setRole('user');
      })
      .catch((err) => setError(err.message));
  };

  // wait until we actually know the role before deciding what to show —
  // avoids a flash of the form before the check comes back
  if (!checked) return null;

  if (!me || me.role !== 'admin') {
    return (
      <div className="page">
        <h2 className="heading">Access denied</h2>
        <p>Only admins can create new accounts.</p>
        <button className="back-button" onClick={() => navigate('/')}>
          &larr; Back to servers
        </button>
      </div>
    );
  }

  return (
    <div className="page">
      <button className="back-button" onClick={() => navigate('/')}>
        &larr; Back to servers
      </button>
      <h2 className="heading">Create user</h2>

      {message && <p style={{ color: '#82ca9d' }}>{message}</p>}
      {error && <p style={{ color: '#ff6b6b' }}>{error}</p>}

      <form onSubmit={handleSubmit} className="login-form">
        <input
          type="text"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="user">user</option>
          <option value="admin">admin</option>
        </select>
        <button type="submit">Create user</button>
      </form>
    </div>
  );
}

export default CreateUser;