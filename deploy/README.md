---
title: Declic Jury
sdk: docker
app_port: 7860
---
Private, temporary single-presenter deployment. Keep this directory private. Do not publish the image. Set JURY_HOST to the external hostname without scheme and JURY_PASSWORD to a newly generated secret (at least 32 characters). Require HTTPS at the edge. The only account is jury. /healthz is process liveness only. Use authenticated /api/readiness and the acceptance procedure before presentation. Restart clears the session.
