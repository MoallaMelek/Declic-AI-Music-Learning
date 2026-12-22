# DÉCLIC jury operations · 22 December 2026

**Current decision from Melek. Zero-cost self-hosting only. Hugging Face is permanently excluded for this mission.** No subscription, paid compute, upload, tunnel or public share. The old cloud procedure remains in Git history for provenance only. Do not run first_upload.py, serve.py, space_check.py or provision a Space. No remote deployment has passed acceptance. Use CLAUDE_HANDOVER.md in the parent repository as the transfer record.

## Launch the tested local copy

From PowerShell in C:\Users\moall\Documents\Codex\2026-12-21\new-chat run:

    & .\jury\deploy\Jury-Local.cmd

Enter the displayed credentials privately. This uses stage, independent of the unfinished evaluation branch. The personal launcher and the original Jury.cmd must never be exposed. No secrets in logs. To check the tested stage without a persistent service:

    $py = (Resolve-Path '.\work\env\Scripts\python.exe').Path
    & $py -I -B .\stage\scripts\check_release.py
    & $py -I -B .\stage\deploy\controls.py
    & $py -I -B .\stage\deploy\present.py --smoke

## Rebuilding later

stage.py reads the Git index for file names and copies current bytes. It omits untracked modules. The existing omr-stage is incomplete and contains an older worker. Never launch it as the verified jury. Do not touch stage. Only after the new modules have been reviewed and explicitly tracked on the experimental branch, use a fresh nonexistent destination:

    $src='C:\Users\moall\Documents\Codex\2026-12-14\new-chat\pupitre'
    & $py -I -B .\jury\deploy\stage.py $src .\native-review-01 --native
    & $py -I -B .\native-review-01\scripts\check_release.py

The machine uses Python 3.13.5 plus system and user site packages. The local venv adds mido 1.3.3. Do not reinstall globally. Keep runtime data private. Never run a training script. All hf-* folders are retired.

## Limits and recovery
One trusted operator only. The in-process databases are temporary and shared across that operator’s profiles. Force-killing a native process can leave residual temp files. Application isolation does not sandbox the Windows account. No anonymous traffic. One Atelier worker, three active or queued tasks, 12 retained jobs. The gateway rejects overlapping heavy submissions with 429. History, frame delivery, completion and cancellation remain accessible. Three uploads at most, single heavy coordination or ensemble write, 24 Uvicorn concurrent connections. Clip 48 MB, reference and performance 0.5 MB each, Atelier body 49.1 MB, scan 8 MB, ensemble 66 MB, coordination 17 MB. Upload receive deadline 120 s, native worker 180 s, written score 300 s, live 180 s. Platform limits can be tighter. Prefer short solo inputs.

For local fallback double-click jury\deploy\Jury-Local.cmd. It opens a console with a loopback URL and temporary credentials. Open the URL manually in a private browser window, use jury and the displayed code, keep the console private. Stop with Ctrl+C. The launcher retries one abnormal exit, creating a fresh database, URL and password. A Windows restart needs manual relaunch. Stay on AC, disable scheduled restarts during the demo, keep the lid open. The process requests prevention of idle sleep only during the session. No permanent power-policy edits.

Optional private self-hosting needs two enrolled devices and a restricted Tailscale policy allowing only the presenter to reach HTTPS on this machine. Verify no existing Serve or Funnel routes conflict. Start the staged present.py with --private-host machine.tailnet.ts.net, then use foreground tailscale serve http://127.0.0.1:8766 in a second console. Verify the exact host, HTTPS and authentication from the second device with deploy/verify.py HOSTNAME APPROVED.wav (Python + httpx). Stop Serve first, then the app. The host needs uninterrupted power and internet. No public Funnel or Quick Tunnel. Do not run legacy serve.py for the jury.

## Timed demonstration
Warm up both environments 30 minutes before the slot. Carry an approved WAV, reference score and the team video. Start a fresh profile. Minutes 0–2 show workflow, 2–4 run piano and inspect notes, 4–7 start violin and show history or exports while it computes, 7–9 review GraphNet and human correction. Stop by 9 minutes. If remote access fails, switch promptly to the already-open local instance and label it local. Use the recorded demonstration only as an explicitly labelled backup. Keep presentation plus demo below 20 minutes.


## Remote acceptance gate

No Tailscale network is configured. Use only an approved zero-cost private route. Ensure policy exposes only this app to the presenter and no other local services. Confirm the professor's access requirements. Check exact external Host, trusted TLS, rejection of anonymous requests, authenticated readiness, empty learners, real inference and exports from a second device on a different network, media permissions, revocation, restart and fallback before claiming a URL. No external service receives personal databases, proprietary files or credentials. A private remote demo requires the PC awake, connected and supervised. Review any use of third-party infrastructure with Melek first.
