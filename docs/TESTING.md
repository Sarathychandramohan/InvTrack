# InvTrack Testing Record

This is an evidence record, not an assertion that an automated suite exists. The repository contains no test scripts or test cases for the current foundation. Results marked developer-reported come from supplied history and were not reproduced during this documentation task.

## Recorded checks

| Test | Objective | Command/procedure | Expected result | Actual result | Status | Evidence |
|---|---|---|---|---|---|---|
| Node syntax validation | Check backend JavaScript parses | `node --check .\server\src\server.js` and reported syntax checks | Exit code 0 | Passed | Passed, developer-reported | Supplied Stage 1 history; source inspected. |
| Environment validation | Load valid configuration/reject invalid values | Start server with `.env` based on example | Loads or reports validation error | No independent output recorded | Not Independently Verified | Source review. |
| MongoDB connection | Establish Mongoose connection | Start backend with MongoDB available | `MongoDB connected` | Connected successfully | Passed, developer-reported | Supplied history. |
| Backend startup | Connect then listen | `cd server; npm start` | Listens on configured port | Started locally on 5000 | Passed, developer-reported | Supplied history. |
| Health endpoint | Check versioned route | `Invoke-WebRequest http://localhost:5000/api/v1/health` | HTTP 200 JSON | HTTP 200 | Passed, developer-reported | Supplied history. |
| Malformed JSON | Check parser error path | Send malformed JSON with JSON content type | HTTP 400 JSON error | HTTP 400 | Passed, developer-reported | Supplied history. |
| Unknown routes | Check 404 forwarding | Request unregistered path | HTTP 404 JSON error | HTTP 404 | Passed, developer-reported | Supplied history. |
| Rate limiting | Check request cap | Repeat requests in configured window | HTTP 429 after threshold | One run 100 success/10 limited; later 99/11 because an earlier request consumed one slot | Passed, developer-reported | Supplied history; source limit 100/15 minutes/IP. |
| Environment ignore rules | Keep local env out of Git | Git ignore checks | `.env` ignored, `.env.example` allowed | Passed | Passed, developer-reported | Supplied history; `.gitignore` inspected. |
| `node_modules` ignore rules | Keep dependencies out of Git | Git ignore checks for server/client | Dependency folders ignored | Passed | Passed, developer-reported | Supplied history; ignore rules inspected. |
| Error-handler static review | Check status, masking, logging, stack exposure | Inspect `server/src/app.js` | Valid 4xx/5xx and generic production 500 | Reviewed behavior present | Reviewed | Static source review; no production runtime test. |
| Production HTTP 500 runtime test | Verify production response | Start with `NODE_ENV=production`, trigger internal 500 | Generic 500 without details | No runtime result | Not independently verified | Supplied history says static review only. |
| HTTP listen-failure MongoDB cleanup runtime test | Verify disconnect after listen failure | Connect DB, force occupied port, observe cleanup | Disconnect attempted; original error preserved | Not run | **Pending / Not Run** | Source remediation inspected; history explicitly says incomplete. |

## Recommended future tests

- Add unit tests for environment validation, status selection, production masking, and shutdown.
- Add integration tests for malformed JSON, 404, CORS, rate limiting, and health.
- Complete the occupied-port cleanup test with observable database state.
- Verify frontend `npm run build` and `npm run lint` in a clean dependency environment.
- Add database integration tests after models and transaction requirements exist.

No automated test-suite pass is claimed.
