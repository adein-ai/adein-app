package auth

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"
)

// SECURITY: a JWT payload is attacker-controlled until its signature is
// verified. This package deliberately does NOT decode-and-trust: it verifies
// every token against the Supabase Auth server, which checks the signature,
// expiry and revocation. Decoding locally without the signing key would let
// anyone forge a `sub` and impersonate any user.

type User struct {
	ID    string
	Email string
}

var httpClient = &http.Client{Timeout: 10 * time.Second}

type authUserResponse struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Role  string `json:"role"`
	Aud   string `json:"aud"`
}

// UserFromBearerToken verifies the access token with the Supabase Auth server
// and returns the authenticated user. apiKey is the project's service-role (or
// anon) key, required by the Auth API.
func UserFromBearerToken(token, supabaseURL, apiKey string) (*User, error) {
	token = strings.TrimSpace(token)
	supabaseURL = strings.TrimRight(strings.TrimSpace(supabaseURL), "/")
	apiKey = strings.TrimSpace(apiKey)

	// Fail closed: without a URL and key we cannot verify, so we authenticate
	// no one rather than falling back to trusting the token.
	if token == "" || supabaseURL == "" || apiKey == "" {
		return nil, ErrUnauthorized
	}

	req, err := http.NewRequest(http.MethodGet, supabaseURL+"/auth/v1/user", nil)
	if err != nil {
		return nil, ErrUnauthorized
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("apikey", apiKey)

	resp, err := httpClient.Do(req)
	if err != nil {
		return nil, ErrUnauthorized
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, ErrUnauthorized
	}

	var payload authUserResponse
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, ErrUnauthorized
	}
	if payload.ID == "" {
		return nil, ErrUnauthorized
	}
	// Mandatory check — never "only if present".
	if payload.Role != "authenticated" {
		return nil, ErrUnauthorized
	}

	return &User{ID: payload.ID, Email: payload.Email}, nil
}
