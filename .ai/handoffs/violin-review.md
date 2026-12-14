# Review request · Atelier violin

Objective — Review local CPU transcription of solo violin alongside piano.
Constraints — Read only, no tools or actions, no training, no model changes, no profile access.
Files — axis7/atelier/{api,worker,violin,notation,score}.py, scripts/install_violin.py, web/ds/pages/atelier.js.
Design — A bounded worker hashes the installed inference subset and weights, strictly loads the base and three URMP heads with weights_only, uses the original note times for MIDI and matching, and stores a separate quantized grid for MusicXML. Optional GraphNet uses the original recording and an independent part. Results are ungraded, opt-in, profile scoped.
Tests — An isolated API run found 48 notes on 30 seconds of URMP, matched 44 of 50 expected attacks, exported all formats and denied a second profile. Corrupt input and silence were refused.
Risks — Alignment drift, accidental cross-profile associations, cold CPU latency, limited preview fidelity and missing assets.
Request — Review the design from this summary alone. Include risks, recommendation, alternatives considered and confidence level.
