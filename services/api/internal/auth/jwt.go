package auth

import (
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"
)

type User struct {
	ID    string
	Email string
}

type jwtPayload struct {
	Sub   string `json:"sub"`
	Email string `json:"email"`
	Exp   int64  `json:"exp"`
	Iss   string `json:"iss"`
	Role  string `json:"role"`
}

func UserFromBearerToken(token, supabaseURL string) (*User, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return nil, ErrUnauthorized
	}

	payload, err := decodeJWT(token)
	if err != nil {
		return nil, ErrUnauthorized
	}
	if payload.Sub == "" {
		return nil, ErrUnauthorized
	}

	if payload.Exp > 0 && time.Unix(payload.Exp, 0).Before(time.Now()) {
		return nil, ErrUnauthorized
	}

	expectedIssuer := strings.TrimRight(supabaseURL, "/") + "/auth/v1"
	if payload.Iss != "" && payload.Iss != expectedIssuer {
		return nil, ErrUnauthorized
	}
	if payload.Role != "" && payload.Role != "authenticated" {
		return nil, ErrUnauthorized
	}

	email := ""
	if payload.Email != "" {
		email = payload.Email
	}

	return &User{ID: payload.Sub, Email: email}, nil
}

func decodeJWT(token string) (*jwtPayload, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, ErrUnauthorized
	}

	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, err
	}

	var payload jwtPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, err
	}
	return &payload, nil
}
