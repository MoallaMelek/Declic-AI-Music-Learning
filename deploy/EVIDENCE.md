# DÉCLIC | Technical evidence for the team
21 December 2026 · Engineering record only. No interview, student rating, peer review or reflection is represented here.

## What we can demonstrate

- Local isolated build on the Windows CPU. A real piano WAV produced 123 detected notes. A 30 s violin excerpt produced 48 detected notes and GraphNet evaluated 50 reference attacks. These are different quantities. Do not divide them to claim accuracy. The tests exercised MIDI, MusicXML, JSON and archive. They say nothing about fairness across instruments, proficiency, environments or users.
- The deployed code path uses the existing weights. No training, threshold change or replacement of MultimodalGRU, Elo or the learning engine. A 36-resource integrity check is evidence of expected bytes and prerequisites, not proof of model quality.
- The first staged readiness response was 200 even with mido absent. A real job then failed with 503. This is evidence that a green dashboard alone was insufficient. Restored the dependency in an isolated environment, required an Atelier inventory before serving, then repeated inference. Use the actual job result for the demonstration.
- A local mock of the old authentication gate rejected the valid presenter after the failed-login budget was reached. The same controls.py assertion passed after moving the throttle to invalid credentials only. Failed requests still reach 429. This does not prevent network saturation.
- In-process acceptance rejected unauthenticated pages, mismatched host, absent/wrong write origin, invalid scan, schema and database URLs. The gateway regression suite uses an eight-byte test boundary for the same body middleware, with declared and streamed bodies. Production limits are in the runbook. Local tests do not certify an external TLS endpoint.
- The bundled trio was byte-identical after decoding. Repeated loads were faster. The cache is shared only for the fixed demo input inside this one process. The input contains recordings. No distribution permission is implied. No public hosting, anonymous visitors or unrelated users.
- Human oversight remains necessary. A musician should review the score and onset alignment before using recommendations. Record a genuine correction example yourselves. Bias, privacy of research inputs and performance on unseen recordings require separate evidence. No remote webcam, microphone or multi-user validation has been established.

## Official activity | team work still required

Use Sonia Mesbeh’s original DOCX, pages 3–4 for the exact English prompts. Do not use this engineering thread as the official chat. The Team Brief section 4 confirms an individual Reflection Activity #15 using the team outputs. The brief does not supply a separate reflection questionnaire.

1. Dec 21. Assign coordinator, Snapshot owner, chat operator, plan owner and quality checker. Book another team. Each member independently rates C1–C8 from 1 (not addressed) to 5 (handled with evidence). Agree and freeze the initial values before opening the official chat. Write your own 4–6 sentences about users, AI, humans and approval points, plus done / in progress / not started. Remove names and private data from the chat copy.
2. Dec 22. One tool, one new conversation, temporary if possible. Paste Setup Prompt with Template 1, wait for Ready, then each original prompt separately. Rotate real respondents. Skeptical User (C1,C2,C5,C6), Bias and Safety Auditor (C3,C4,C7), Demo Day Judge (C8, Week 16). Three questions one at a time per round, about ten minutes per round. Save each answer, Survived/Wounded/Defeated with reasons, three risks per round with card and severity, and the final score /10.
3. Dec 23–24. Split every claim, including assumptions. Each member verifies 1–2 risks using a test, code, or documentation. Record real and critical, real but minor, or AI got it wrong with one sentence of evidence. Agree verdicts, re-rate all eight, identify the largest drop and one real moment you almost accepted a claim unchecked.
4. Dec 25. Select 3–5 priorities by severity then urgency. Record risk, responsible person, deadline, expected result and observable completion criterion. Keep a full buffer day.
5. Dec 26–28. Exchange plans with another team. Record their actual difficult question, your answer or revision, agreed check-in and remaining risks. One team file with Templates 1–5, complete transcript or working link, tool name and attribution of AI assistance. Each member writes their own #15. Target Dec 28, leave Dec 29 for contingencies.
6. Separately, the comprehensive report needs a table of completed tasks and actual responsible members. The group has 20 minutes including at most 10 minutes live on Dec 30. Do not claim remote validation until you have external evidence.

## Further technical evidence, 21 December
The following controls ran on an isolated, authenticated native test instance with two disposable profiles. The simulated Space hostname did not contact Hugging Face. No security claims extend to the provider or to other workloads.

| Check | Observed |
| --- | --- |
| Invalid audio container | 415 before job creation |
| Silent 5 s synthetic WAV | job refused, no result |
| Second profile requesting the first profile’s job | 404 |
| Additional ensemble request while Atelier busy | 429 |
| Read history while busy | 200 |
| Archive unfinished job | 409 |
| Read deleted job | 404 |
| Offline Space login | missing origin 403, wrong password 401, oversized form 413, valid login 303 |
| Expired session | 401 |
| Upload guard fixtures | rejected public, static, nonempty, persistent storage, requested upgrade, GPU and unknown hardware |

A fresh authenticated HTTP piano test under concurrent system load returned 123 notes in 24.21 s, three exports, and 29 history probes with median 37.37 ms. The faster 4.67 s result is a different run. Report observed variability. These durations exclude user interaction and are not provider service guarantees.

### CPU rehearsal
Windows process affinity limited the application to two logical CPUs. A dedicated acceptance test verified that the worker inherited the restriction. The separate extended test used two other logical CPUs. The machine was shared with other tasks. No Linux cgroup, 16 GB memory ceiling or remote network was emulated. RSS is sampled and summed across processes and may include shared pages. It is neither a worst-case bound nor a whole-machine measurement.

| Input and output | Seconds | Sampled MB |
| --- | ---: | ---: |
| Piano, 123 notes | 11.97 | 907 |
| Violin 30 s, 48 notes and 50 GraphNet reference attacks | 106.93 | 1868 |
| Guitar, 13 positions | 150.55 | 1672 |
| Piano video with MIDI, 42 notes with finger assignments | 89.48 | 895 |
| Recorded posture, 9 samples | 59.40 | 1172 |
| Optical score, 8 staves, 560 symbols, review required | 60.71 | 857 |

Repeating the full violin task with one torch thread took 151.73 s. Another two-thread run exceeded the old 180 s deadline while other work was active. No scientific equivalence claim is based on the failed run. Kept two threads, bounded simultaneous heavy work and set a 300 s deadline for non-live CPU Basic workers. A longer deadline does not improve speed. Do not perform every workflow live. Rehearse a short approved clip on the actual server before committing to the demo.

The written-score run completed in 178.86 s with sampled RSS 1398 MB, 123 detected notes and 127 pitch elements in measured notation. The score converter produced an engraving result. Pitch elements are not an accuracy measurement. A separate trio check returned 200 in 15.30 s with sampled RSS 519 MB, 3 analyzed members, a model digest, metrics and 49 events. The earlier check looked for an absent summary key. The corrected test verifies the actual response contract.

## Optical recovery handoff · 22 December

The original three optical inputs produced 8, 7 and 10 staves and 4, 3 and 5 regions. All 25 staff predictions failed the minimum-token confidence gate at 0.19 or 0.20 against 0.50. Both networks and OCR were available. Optical symbols are observations. No full optical score was accepted. The three clean Bach development excerpts failed with all three inference checkpoints. Six further excerpts failed the deployed decoder as well.

The original project also has a notehead draft path. The pending review helper reduced pooled letter-and-octave edit distance from 27 to 2 over 136 reference pitches across nine controlled renders. This is a preliminary pitch-only result. It ignores accidentals, rests, timing and duration. No automatic MusicXML accuracy, physical-scan performance or pedagogical validity follows. The additional six excerpts were generated before their scores were tabulated, but the development process was exploratory. Treat them as a secondary check. No independent blind validation. One handwritten input string passed a native XML timeline round trip. Compressed import, UI and endpoint integration are unverified. Details and exact per-piece counts are in CLAUDE_HANDOVER.md. No new runs at transfer.

Historic cloud experiments are evidence only. Self-hosting is now the only deployment target. Official interviews, risk ratings, peer review and individual work remain uncompleted by this agent.

## Evidence added on 23 December

| Claim the team can defend | Evidence | Limit to state |
| --- | --- | --- |
| Printed scores are read | 98.7% of 1,574 notes exact on 60 unseen pages, 0 of 92 regions with the original decoder | Clean engraving, mostly Bach. No real photographs measured |
| The app knows when it is unsure | Bars it calls correct were exact 96.9% of the time (one voice), 99.3% (four voices) | 82% on published piano, 66% on a handwriting-style font |
| Access is controlled | Six anonymous addresses refused, wrong code 401, foreign origin 403, checked through the public address at each update | Same author wrote and tested it. No external penetration test |
| A green dashboard is not enough | Duo and ensemble analysis were silently off online because Git changed line endings in a sealed proof. Every deployment check now fails if an analysis is missing | Found by comparing answers with the original, not by a user |
| Regression control | 867 tests passed, 5 skipped for missing external files, 0 failed | Linux run on the same computer |

Useful for C1 to C8: each row is a before, an after and a limit. The ratings, interviews, votes, peer review and reflections must come from the team. None are written here.
