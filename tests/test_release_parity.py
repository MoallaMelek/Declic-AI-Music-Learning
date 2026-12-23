"""A release must offer what the original offers: a sealed proof or a table lost on the way switches a feature off in silence."""
import hashlib
import json

import pytest

from deploy import release


def test_sealed_proof_keeps_the_bytes_its_producer_signed():
    for name, digest in release.SEALED.items():
        assert hashlib.sha256(release.content(name)).hexdigest() == digest


def test_altered_proof_stops_the_build(tmp_path, monkeypatch):
    name = next(iter(release.SEALED))
    (tmp_path/name).parent.mkdir(parents=True)
    (tmp_path/name).write_bytes(b'{"changed": true}\n')
    monkeypatch.setattr(release, 'ROOT', tmp_path)
    with pytest.raises(SystemExit):
        release.content(name)


def test_laboratory_results_travel_with_the_release():
    names = set(release.sources())
    assert {'artifacts/multimodal-gru/conclusion.md', 'artifacts/multimodal-gru/paired_bootstrap.csv',
            'artifacts/multimodal/violin-ar-20261207-v1/predictions.csv'} <= names
    assert not any(n.startswith('runtime/') or n.lower().endswith(('.wav', '.sqlite', '.env', '.pem', '.key')) for n in names)


def test_local_checkpoint_with_another_hash_is_refused(tmp_path):
    listed = json.loads((release.ROOT/'docs/multimodal/ARTIFACT_MANIFEST.json').read_text(encoding='utf8'))['files']
    name = next(n for n in listed if n.startswith(release.LOCAL))
    (tmp_path/'original'/name).parent.mkdir(parents=True)
    (tmp_path/'original'/name).write_bytes(b'other')
    with pytest.raises(SystemExit):
        release.bring_local(tmp_path/'target', tmp_path/'original')
    assert not (tmp_path/'target'/name).exists()
