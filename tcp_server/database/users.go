package database

import (
	"time"

	"golang.org/x/crypto/bcrypt"
)

type User struct {
	ID        int    `json:"id"`
	Username  string `json:"username"`
	Role      string `json:"role"`
	CreatedAt string `json:"created_at"`
}

// InitUsersTable creates the users table if it doesn't exist
// Called once at startup
func InitUsersTable() {
	query := `
	CREATE TABLE IF NOT EXISTS users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT UNIQUE,
		password_hash TEXT,
		role TEXT,
		created_at TEXT
	);
	`
	DB.Exec(query)
}

// creates a default admin account if no admin exists
func EnsureAdminExists() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users WHERE role = 'admin'").Scan(&count)
	if err != nil {
		return err
	}

	if count > 0 {
		return nil // admin already exists
	}

	return CreateUser("admin", "admin123", "admin")
}

// CreateUser hashes the password and inserts a new user row.
func CreateUser(username, password, role string) error {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	_, err = DB.Exec(
		`INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)`,
		username, string(hash), role, time.Now().Format("2006-01-02 15:04:05"),
	)
	return err
}

// checks a username/password pair against the stored hash.
func VerifyLogin(username, password string) (*User, error) {
	var u User
	var hash string

	err := DB.QueryRow(
		"SELECT id, username, password_hash, role, created_at FROM users WHERE username = ?",
		username,
	).Scan(&u.ID, &u.Username, &hash, &u.Role, &u.CreatedAt)
	if err != nil {
		return nil, err // no user
	}

	if err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)); err != nil {
		return nil, err // password didn't match
	}

	return &u, nil
}