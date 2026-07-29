import { useState, useEffect } from 'react'; // stores data , runs code when smth happens
import { Routes, Route, useNavigate, useParams } from 'react-router-dom'; // Routes/Route = map URL to component, useNavigate = change URL in code, useParams = read URL params
import './App.css';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Navigate } from 'react-router-dom';
import { isLoggedIn, clearToken, authFetch } from './auth';
import Login from './Login';
import CreateUser from './CreateUser';

const API_BASE = 'http://localhost:8081';
const ROWS_PER_PAGE = 10;

function ServerListPage() {
  const navigate = useNavigate(); // to change URL when a card is clicked
  const [servers, setServers] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    authFetch(`${API_BASE}/api/servers`)
      .then((res) => res.json())
      .then((data) => setServers(data));
  }, []);

  useEffect(() => {
    authFetch(`${API_BASE}/api/me`)
      .then((res) => res.json())
      .then((data) => setIsAdmin(data.role === "admin"))
      .catch(() => setIsAdmin(false));
  }, []);

  const handleLogout = () => {
    clearToken();
    navigate('/login');
  };

  return (
    <div className="page">
      {isAdmin && (
        <button className="back-button" onClick={() => navigate('/create-user')}>
          Create user
        </button>
      )}
      &nbsp;&nbsp;
      <button className="back-button" onClick={handleLogout}>Log out</button>      <h1 className="heading">Server Metrics</h1>
      <div className="grid">
        {servers.map((ip, index) => (
          <div
            key={ip}
            onClick={() => navigate(`/server/${ip}`)} // changes URL
            className="card"
          >
            <div className="card-title">Server {index + 1}</div>
            <div>{ip}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ServerDetailPage() {
  const { ip } = useParams(); // reads the ip from the URL
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState([]);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(0);
  const [timeRange, setTimeRange] = useState('6h'); // for chart dropdown

  useEffect(() => {
    const fetchMetrics = () => {
      authFetch(`${API_BASE}/api/metrics?server=${ip}`) // gets json for this specific server
        .then((res) => res.json()) // converts to JS array
        .then((data) => setMetrics(data)) // stores array
        .catch((err) => setError(err.message)); // stores error if any
    };

    fetchMetrics();                                      // run once immediately
    const intervalId = setInterval(fetchMetrics, 10000);  // then every 10s
    return () => clearInterval(intervalId);                // cleanup - stops polling if ip changes or page leaves
  }, [ip]); // run every time the URL's ip param changes

  const parseTimestamp = (ts) => new Date(ts.replace(' ', 'T')); // timestamp to JS date object

  // filters the full metrics list down to just the selected time window
  const filteredMetrics = (() => {
    if (timeRange === 'all') return metrics;

    const hoursMap = { '1h': 1, '6h': 6, '12h': 12 };
    const hours = hoursMap[timeRange];
    const cutoff = Date.now() - hours * 60 * 60 * 1000; // cutoff = hours ago in ms

    return metrics.filter((m) => parseTimestamp(m.timestamp).getTime() >= cutoff);
  })();

  const handleExport = () => {
  // authFetch so the Authorization header is attached, same as every other protected call
  authFetch(`${API_BASE}/api/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // sends exactly what the charts/table currently show - same time range, same rows
    body: JSON.stringify({ server: ip, metrics: filteredMetrics }),
  })
    .then((res) => {
      if (!res.ok) throw new Error('Export failed');
      return res.blob(); // read the response as raw binary data, not JSON
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob); // temporary browser-only URL pointing at the blob
      const a = document.createElement('a'); // an invisible link element, created purely in memory
      a.href = url;
      a.download = `metrics_${ip}.xlsx`; // suggested filename for the download dialog
      document.body.appendChild(a); // has to be in the DOM for .click() to work in all browsers
      a.click(); // triggers the "save file" browser behavior
      a.remove(); // clean up the temporary element
      URL.revokeObjectURL(url); // free the browser-held memory for the blob
    })
    .catch((err) => setError(err.message));
};

  const totalPages = Math.ceil(filteredMetrics.length / ROWS_PER_PAGE);
  const pageRows = filteredMetrics.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
  const chartData = [...filteredMetrics].reverse(); // copy of metrics array, oldest-first for charts (table stays newest-first)

  return (
    <div className="page">
      <button className="back-button" onClick={() => navigate('/')}> {/* navigate back to grid instead of setState */}
        &larr; Back to servers
      </button>
      <h2 className="heading">{ip}</h2>

      <select
        className="time-range-select"
        value={timeRange}
        onChange={(e) => { setTimeRange(e.target.value); setPage(0); }} // reset to page 1 when range changes
      >
        <option value="1h">Last 1 hour</option>
        <option value="6h">Last 6 hours</option>
        <option value="12h">Last 12 hours</option>
        <option value="all">All time</option>
      </select>

      &nbsp;&nbsp;

      <button className="back-button" onClick={handleExport}>
        Export to Excel
      </button>

      <br /> <br />

      <div className="detail-layout">
        <div className="chart-section">
          <div className="chart-block">
            <h4>CPU %</h4>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#3a3f4b" />
                <XAxis dataKey="timestamp" tick={{ fontSize: 9 }} minTickGap={30} stroke="#7a8091" />
                <YAxis tick={{ fontSize: 10 }} stroke="#7a8091" />
                <Tooltip contentStyle={{ background: '#22262f', border: '1px solid #3a3f4b' }} />
                <Line type="monotone" dataKey="cpu_usage" stroke="#5b8def" dot={false} name="CPU %" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-block">
            <h4>Memory %</h4>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#3a3f4b" />
                <XAxis dataKey="timestamp" tick={{ fontSize: 9 }} minTickGap={30} stroke="#7a8091" />
                <YAxis tick={{ fontSize: 10 }} stroke="#7a8091" />
                <Tooltip contentStyle={{ background: '#22262f', border: '1px solid #3a3f4b' }} />
                <Line type="monotone" dataKey="memory_usage" stroke="#82ca9d" dot={false} name="Memory %" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-block">
            <h4>Disk %</h4>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#3a3f4b" />
                <XAxis dataKey="timestamp" tick={{ fontSize: 9 }} minTickGap={30} stroke="#7a8091" />
                <YAxis tick={{ fontSize: 10 }} stroke="#7a8091" />
                <Tooltip contentStyle={{ background: '#22262f', border: '1px solid #3a3f4b' }} />
                <Line type="monotone" dataKey="disk_usage" stroke="#ffc658" dot={false} name="Disk %" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-block">
            <h4>All usages</h4>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#3a3f4b" />
                <XAxis dataKey="timestamp" tick={{ fontSize: 9 }} minTickGap={30} stroke="#7a8091" />
                <YAxis tick={{ fontSize: 10 }} stroke="#7a8091" />
                <Tooltip contentStyle={{ background: '#22262f', border: '1px solid #3a3f4b' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="cpu_usage" stroke="#5b8def" dot={false} name="CPU %" />
                <Line type="monotone" dataKey="memory_usage" stroke="#82ca9d" dot={false} name="Memory %" />
                <Line type="monotone" dataKey="disk_usage" stroke="#ffc658" dot={false} name="Disk %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="table-section">
          <table className="metrics-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>CPU %</th>
                <th>Memory %</th>
                <th>Disk %</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((m) => (
                <tr key={m.id}>
                  <td>{m.id}</td>
                  <td>{m.cpu_usage.toFixed(2)}</td>
                  <td>{m.memory_usage.toFixed(2)}</td>
                  <td>{m.disk_usage.toFixed(2)}</td>
                  <td>{m.timestamp}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* table pages */}
          <div className="pagination">
            <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {totalPages || 1}</span>
            <button disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// wrapper
// redirects to /login if there's no token; otherwise renders the page normally
function ProtectedRoute({ children }) {
  if (!isLoggedIn()) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

// top-level component - fetches the server list once, and decides which page to render based on the URL
function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><ServerListPage /></ProtectedRoute>} />
      <Route path="/server/:ip" element={<ProtectedRoute><ServerDetailPage /></ProtectedRoute>} />
      <Route path="/create-user" element={<ProtectedRoute><CreateUser /></ProtectedRoute>} />
    </Routes>
  );
}


export default App;