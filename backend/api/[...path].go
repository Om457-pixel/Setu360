// Package handler exposes the Setu360 API as a Vercel Go function.
package handler

import (
	"net/http"

	"github.com/gofiber/fiber/v2/middleware/adaptor"

	"setu360/internal/httpapi"
)

var serve = adaptor.FiberApp(httpapi.New())

// Handler adapts the shared Fiber application to Vercel's net/http runtime.
func Handler(w http.ResponseWriter, r *http.Request) {
	serve.ServeHTTP(w, r)
}
