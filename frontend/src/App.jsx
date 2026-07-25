import { useState, useEffect } from 'react'; // stores data , runs code when smth happens
import './App.css'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
const API_BASE = 'http://localhost:8081';
const ROWS_PER_PAGE = 10;

function App() {
  const [servers, setServers] = useState([]); // var + the function to change it since empty
  const [selectedServer, setSelectedServer] = useState('');
  const [metrics, setMetrics] = useState([]);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(0); 

  useEffect(() => { // runs after page loads
    fetch(`${API_BASE}/api/servers`) // gets json
      .then((res) => res.json()) // converts to JS array
      .then((data) => setServers(data)) // stores array
      .catch((err) => setError(err.message)); // stores error if any
  }, []); // [] empty dependency array - "run only once"

  useEffect(() => {
  if (!selectedServer) return;

  const fetchMetrics = () => {
    fetch(`${API_BASE}/api/metrics?server=${selectedServer}`)
      .then((res) => res.json())
      .then((data) => setMetrics(data))
      .catch((err) => setError(err.message));
  };

  fetchMetrics();                              // run once immediately
  const intervalId = setInterval(fetchMetrics, 10000); // then every 10s

  return () => clearInterval(intervalId);       // cleanup
}, [selectedServer]); // run every time selectedServer changes

  // table view if server is selected
  if (selectedServer) {
    const totalPages = Math.ceil(metrics.length / ROWS_PER_PAGE);
    const pageRows = metrics.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
    const chartData = [...metrics].reverse(); // copy of metrics array

    return (
      <div className="page">
        <button 
          className="back-button"
          onClick={() => { setSelectedServer(null); setPage(0); }}
        >
          &larr; Back to servers
        </button>
        <br /><br />
        <h2 className="heading">{selectedServer}</h2>
        <br />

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

  // if no server selected - show grid cards
  return (
  <div className="page">
    <h1 className="heading">Server Metrics</h1>
    <br></br>
    <div className="grid">
      {servers.map((ip, index) => (
        <div 
        key={ip} 
        onClick={() => setSelectedServer(ip)} className="card">
            <div style={{ fontWeight: 'bold', marginBottom: '0.5rem' }}>Server {index + 1}</div>
            <div>{ip}</div>
        </div>
      ))}
    </div>
  </div>
);
}

export default App;