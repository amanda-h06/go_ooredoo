import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveToken } from './auth';

const API_BASE = 'http://localhost:8081';

function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault(); // stops the browser's default full-page-reload form submit

    fetch(`${API_BASE}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('Invalid username or password');
        return res.json();
      })
      .then((data) => {
        saveToken(data.token);
        navigate('/'); // send them to the server grid after logging in
      })
      .catch((err) => setError(err.message));
  };

  return (
    <div className="page">
      <h1 className="heading">Login</h1>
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
        <button type="submit">Log in</button>
      </form>
    </div>
  );
}

export default Login;