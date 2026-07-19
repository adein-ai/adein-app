package auth

import (
	"net/http"
	"strings"
)

func UserFromRequest(r *http.Request, supabaseURL, apiKey string) (*User, error) {
	header := strings.TrimSpace(r.Header.Get("Authorization"))
	if !strings.HasPrefix(strings.ToLower(header), "bearer ") {
		return nil, ErrUnauthorized
	}
	token := strings.TrimSpace(header[7:])
	return UserFromBearerToken(token, supabaseURL, apiKey)
}
