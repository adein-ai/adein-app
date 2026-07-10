package llm

import "fmt"

type RequestError struct {
	Provider  string
	Message   string
	Status    int
	Code      string
	Retryable bool
}

func (e *RequestError) Error() string {
	if e.Message != "" {
		return e.Message
	}
	return fmt.Sprintf("%s request failed (%d)", e.Provider, e.Status)
}
