# Security warning and production checklist

**Current v0.1 is a localhost development MVP, not a production service.** No login, MFA, tenant isolation, end-user audit trail, antivirus, queue-level resource isolation or mature backup mechanism is implemented. Exposing port 8000 or 3000 to the internet is unsafe. Docker Compose binds both to `127.0.0.1` by default.

Production prerequisites:

1. OIDC SSO / MFA with server-side authorization for all API routes.
2. Organization/project-level isolation, scoped roles, and ownership on report downloads.
3. TLS 1.2+/1.3, reverse proxy, security headers, CSRF protection, secure session cookies, rate limiting.
4. Upload validation, file quarantine, antivirus, image/PDF parser sandbox. Current importer supports only validated CSV, max 1 MB.
5. Async solver workers, per-user quotas, CPU/memory limit, job timeout and cancellation.
6. Restricted object storage; encrypted backups, restore testing and secret manager.
7. Vulnerability scanning (dependencies, containers), SAST, DAST, API authorization tests, penetration testing, incident response.
8. Set AI endpoint to a governed provider; data minimization, opt-in, no credentials in frontend, prompt injection testing.
9. Reproducibility and audit log: immutable scenario snapshots, source curve hashes, solver settings, approval.
10. Requirements baseline: OWASP ASVS Level 2 as *target*, NIST SSDF for secure development. This build is not ASVS certified.

No MQTT, BACnet, Modbus, or writes to real BAS controllers are included. Any future OT integration requires a separate safety/security architecture.
