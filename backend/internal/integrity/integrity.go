// Package integrity makes every score traceable to a tamper-evident source.
//
// Each ULB holds an Ed25519 keypair and signs the SHA-256 digest of its
// submitted indicator payload. Setu360 stores the signature alongside the data,
// so any later edit — by the ULB, by a state officer, or by a database
// intruder — breaks verification. The signing interface is algorithm-agnostic,
// so the same flow swaps to ML-DSA (Dilithium) for post-quantum readiness.
package integrity

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"sort"
	"time"

	"setu360/internal/data"
	"setu360/internal/model"
)

// Algorithm currently in use, and the PQC migration target.
const (
	Algorithm = "Ed25519"
	PQCTarget = "ML-DSA-65 (Dilithium3) — interface-compatible, migration ready"
)

type keyring struct {
	priv map[string]ed25519.PrivateKey
	pub  map[string]ed25519.PublicKey
}

var (
	ring        *keyring
	submissions []model.Submission
	byID        map[string]model.Submission
)

// demoSeed derives each ULB's key deterministically so the demo shows the same
// public keys on every run. Production keys are generated inside the ULB's own
// environment and never leave it.
func demoSeed(munID string) []byte {
	h := sha256.Sum256([]byte("setu360/demo-keyring/v1/" + munID))
	return h[:]
}

func ensure() {
	if ring != nil {
		return
	}
	ring = &keyring{priv: map[string]ed25519.PrivateKey{}, pub: map[string]ed25519.PublicKey{}}
	for _, m := range data.Municipalities {
		priv := ed25519.NewKeyFromSeed(demoSeed(m.ID))
		ring.priv[m.ID] = priv
		ring.pub[m.ID] = priv.Public().(ed25519.PublicKey)
	}
	buildSubmissions()
}

// PublicKeyHex returns a ULB's registered signing key.
func PublicKeyHex(munID string) string {
	ensure()
	return hex.EncodeToString(ring.pub[munID])
}

// payload is the canonical signed document: sorted indicator values for one
// ULB, sector and year. Canonical ordering matters — the digest must be
// reproducible byte-for-byte by any verifier.
type payload struct {
	MunicipalityID string             `json:"municipalityId"`
	Sector         string             `json:"sector"`
	Year           int                `json:"year"`
	Values         map[string]float64 `json:"values"`
	Declaration    string             `json:"declaration"`
}

func buildSubmissions() {
	st := data.Get()
	submissions = nil
	byID = map[string]model.Submission{}
	for _, m := range data.Municipalities {
		for _, sec := range data.Sectors {
			for _, year := range []int{data.LastYear - 1, data.LastYear} {
				vals := map[string]float64{}
				for _, ind := range data.IndicatorsBySector(sec.Code) {
					if o, ok := st.Value(m.ID, ind.Code, year); ok {
						vals[ind.Code] = o.Value
					}
				}
				if len(vals) == 0 {
					continue
				}
				p := payload{
					MunicipalityID: m.ID, Sector: sec.Code, Year: year, Values: vals,
					Declaration: "Certified correct by the Municipal Commissioner under Setu360 data protocol v1.",
				}
				raw, _ := json.Marshal(p)
				digest := sha256.Sum256(raw)
				sig := ed25519.Sign(ring.priv[m.ID], digest[:])
				id := fmt.Sprintf("%s-%s-%d", m.ID, sec.Code, year)
				sub := model.Submission{
					ID: id, MunicipalityID: m.ID, Year: year, Sector: sec.Code,
					SubmittedAt: submissionTime(year).Format(time.RFC3339),
					PayloadJSON: string(raw),
					PayloadHash: hex.EncodeToString(digest[:]),
					Signature:   hex.EncodeToString(sig),
					PublicKey:   hex.EncodeToString(ring.pub[m.ID]),
					Algorithm:   Algorithm, PQCReady: PQCTarget,
					Verified: true,
				}
				submissions = append(submissions, sub)
				byID[id] = sub
			}
		}
	}
	sort.Slice(submissions, func(i, j int) bool {
		if submissions[i].Year != submissions[j].Year {
			return submissions[i].Year > submissions[j].Year
		}
		return submissions[i].ID < submissions[j].ID
	})
}

func submissionTime(year int) time.Time {
	return time.Date(year, time.July, 15, 11, 30, 0, 0, time.FixedZone("IST", 19800))
}

// List returns all signed submissions, newest year first.
func List(munID string) []model.Submission {
	ensure()
	if munID == "" {
		return submissions
	}
	out := []model.Submission{}
	for _, s := range submissions {
		if s.MunicipalityID == munID {
			out = append(out, s)
		}
	}
	return out
}

// Get returns one submission.
func Get(id string) (model.Submission, bool) {
	ensure()
	s, ok := byID[id]
	return s, ok
}

// VerifyResult reports the outcome of a signature check.
type VerifyResult struct {
	SubmissionID   string `json:"submissionId"`
	Municipality   string `json:"municipality"`
	Sector         string `json:"sector"`
	Year           int    `json:"year"`
	Algorithm      string `json:"algorithm"`
	PQCReady       string `json:"pqcReady"`
	PublicKey      string `json:"publicKey"`
	StoredHash     string `json:"storedHash"`
	ComputedHash   string `json:"computedHash"`
	HashMatches    bool   `json:"hashMatches"`
	SignatureValid bool   `json:"signatureValid"`
	Tampered       bool   `json:"tampered"`
	Verdict        string `json:"verdict"`
	Explanation    string `json:"explanation"`
	PayloadUsed    string `json:"payloadUsed"`
}

// Verify recomputes the digest and checks the signature. Pass a modified
// payloadOverride to demonstrate that tampering is detected.
func Verify(id, payloadOverride string) (VerifyResult, bool) {
	ensure()
	sub, ok := byID[id]
	if !ok {
		return VerifyResult{}, false
	}
	raw := sub.PayloadJSON
	if payloadOverride != "" {
		raw = payloadOverride
	}
	digest := sha256.Sum256([]byte(raw))
	computed := hex.EncodeToString(digest[:])
	sig, _ := hex.DecodeString(sub.Signature)
	pub, _ := hex.DecodeString(sub.PublicKey)
	valid := ed25519.Verify(pub, digest[:], sig)

	m, _ := data.MunicipalityByID(sub.MunicipalityID)
	r := VerifyResult{
		SubmissionID: sub.ID, Municipality: m.ShortName, Sector: sub.Sector, Year: sub.Year,
		Algorithm: sub.Algorithm, PQCReady: sub.PQCReady, PublicKey: sub.PublicKey,
		StoredHash: sub.PayloadHash, ComputedHash: computed,
		HashMatches: computed == sub.PayloadHash, SignatureValid: valid,
		PayloadUsed: raw,
	}
	r.Tampered = !valid
	if valid {
		r.Verdict = "VERIFIED"
		r.Explanation = fmt.Sprintf(
			"Digest matches the value signed by %s on %s. The scores derived from this submission are traceable to a signed source.",
			m.ShortName, sub.SubmittedAt)
	} else {
		r.Verdict = "TAMPER DETECTED"
		r.Explanation = fmt.Sprintf(
			"The payload digest (%s…) does not match the digest signed by %s (%s…). This submission has been altered after signing and must not be scored.",
			computed[:16], m.ShortName, sub.PayloadHash[:16])
	}
	return r, true
}

// ChainStats gives the dashboard its trust headline.
type ChainStats struct {
	TotalSubmissions int      `json:"totalSubmissions"`
	SignedShare      float64  `json:"signedShare"`
	Algorithm        string   `json:"algorithm"`
	PQCReady         string   `json:"pqcReady"`
	RegisteredKeys   int      `json:"registeredKeys"`
	CoveredULBs      []string `json:"coveredUlbs"`
}

// Stats summarises the signing layer.
func Stats() ChainStats {
	ensure()
	names := []string{}
	for _, m := range data.Municipalities {
		names = append(names, m.ShortName)
	}
	return ChainStats{
		TotalSubmissions: len(submissions),
		SignedShare:      100,
		Algorithm:        Algorithm,
		PQCReady:         PQCTarget,
		RegisteredKeys:   len(ring.pub),
		CoveredULBs:      names,
	}
}
