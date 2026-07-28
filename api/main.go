package main

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strings"

	"system-monitor/tcp_server/database"
)

func main() {
	database.InitDB()
	database.InitUsersTable()
	database.EnsureAdminExists()

	http.HandleFunc("/api/login", withCORS(loginHandler))
	http.HandleFunc("/api/users", withCORS(requireAdmin(createUserHandler)))
	http.HandleFunc("/api/me", withCORS(requireAuth(meHandler)))
	http.HandleFunc("/api/export", withCORS(requireAuth(exportHandler)))
	http.HandleFunc("/api/servers", withCORS(requireAuth(serversHandler))) // cross origin resource sharing
	http.HandleFunc("/api/metrics", withCORS(requireAuth(metricsHandler)))

	log.Println("API server listening on :8081")
	log.Fatal(http.ListenAndServe(":8081", nil)) // starts the HTTP server and blocks if the server crashes
}

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
} 

type loginResponse struct {
	Token string          `json:"token"`
	User  database.User   `json:"user"`
}

// decodes JSON into username + pass
// correct -> JWT
// incorrect -> 401 Unauthorized
func loginHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req loginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}

	user, err := database.VerifyLogin(req.Username, req.Password)
	if err != nil {
		http.Error(w, "invalid username or password", http.StatusUnauthorized)
		return
	}

	token, err := database.GenerateToken(user.Username, user.Role)
	if err != nil {
		http.Error(w, "failed to generate token", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(loginResponse{Token: token, User: *user})
}

type createUserRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Role     string `json:"role"`
}

// admin creating user
func createUserHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req createUserRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}

	if req.Username == "" || req.Password == "" || req.Role == "" {
		http.Error(w, "username, password, and role are required", http.StatusBadRequest)
		return
	}

	if err := database.CreateUser(req.Username, req.Password, req.Role); err != nil {
		http.Error(w, "failed to create user: "+err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]string{"status": "user created"})
}

// tells username + role
// useful when checking to show "create user" page or not (only for admins)
func meHandler(w http.ResponseWriter, r *http.Request) {
	claims := r.Context().Value(claimsContextKey).(*database.Claims)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"username": claims.Username,
		"role":     claims.Role,
	})
}

func serversHandler(w http.ResponseWriter, r *http.Request) {
	ips, err := database.GetUniqueIPs()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(ips) // returns json for /api/servers
}

func metricsHandler(w http.ResponseWriter, r *http.Request) {
	server := r.URL.Query().Get("server")
	if server == "" {
		http.Error(w, "missing 'server' query parameter", http.StatusBadRequest)
		return
	}

	metrics, err := database.GetMetricsByIP(server)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(metrics)
}

// middleware
func withCORS(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		next(w, r)
	}
}

type contextKey string

const claimsContextKey contextKey = "claims"

// checks for a valid JWT and rejects the request if missing/invalid.
// Wrap any handler that should only work for logged-in users.
func requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		if !strings.HasPrefix(authHeader, "Bearer ") {
			http.Error(w, "missing or invalid authorization header", http.StatusUnauthorized)
			return
		}

		tokenString := strings.TrimPrefix(authHeader, "Bearer ")
		claims, err := database.ParseToken(tokenString)
		if err != nil {
			http.Error(w, "invalid or expired token", http.StatusUnauthorized)
			return
		}

		ctx := context.WithValue(r.Context(), claimsContextKey, claims)
		next(w, r.WithContext(ctx))
	}
}

// does everything requireAuth does, plus checks the role.
func requireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return requireAuth(func(w http.ResponseWriter, r *http.Request) {
		claims := r.Context().Value(claimsContextKey).(*database.Claims)
		if claims.Role != "admin" {
			http.Error(w, "admin access required", http.StatusForbidden)
			return
		}
		next(w, r)
	})
}