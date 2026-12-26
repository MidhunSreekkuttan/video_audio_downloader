"""Vercel FastAPI service. Work finishes inside the request; files live in Blob."""
import json
import logging
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.parse import quote, urlparse
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
import storage

app = FastAPI()
HERE = Path(__file__).resolve().parent
log = logging.getLogger(__name__)


class Links(BaseModel):
    urls: list[str] = Field(min_length=1, max_length=10)

    @field_validator('urls')
    @classmethod
    def valid_urls(cls, urls):
        for url in urls:
            parsed = urlparse(url)
            if parsed.scheme not in ('http', 'https') or not parsed.hostname:
                raise ValueError('Enter valid HTTP or HTTPS links.')
        return urls


class Selection(BaseModel):
    audio: list[int] = Field(default_factory=list, max_length=4)
    video: list[int] = Field(default_factory=list, max_length=20)

    @field_validator('audio')
    @classmethod
    def audio_rates(cls, values):
        if any(v not in (128, 192, 256, 320) for v in values) or len(set(values)) != len(values):
            raise ValueError('Invalid audio bitrate.')
        return values

    @field_validator('video')
    @classmethod
    def video_heights(cls, values):
        if any(v < 1 or v > 8640 for v in values) or len(set(values)) != len(values):
            raise ValueError('Invalid video resolution.')
        return values


class Download(Links):
    selections: list[Selection] | None = None
    qualities: Selection | None = None


def write_json(path, data):
    path.write_text(json.dumps(data), encoding='utf-8')


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def run_script(script, directory, timeout):
    return subprocess.run([sys.executable, str(HERE / script), str(directory)],
                          env={**os.environ, 'PYTHONPATH': os.pathsep.join(sys.path)},
                          capture_output=True, timeout=timeout, check=True)


def checked_id(job_id):
    if not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}', job_id):
        raise HTTPException(404, 'Job not found.')
    return job_id


def load_job(job_id):
    checked_id(job_id)
    try:
        return storage.read_job(job_id)
    except Exception:
        raise HTTPException(404, 'Job not found or storage unavailable.') from None


@app.post('/api/inspect')
def inspect_links(request: Links):
    job_id = str(uuid4())
    with tempfile.TemporaryDirectory() as temp:
        directory = Path(temp)
        write_json(directory / 'status.json', {'id': job_id, 'status': 'queued', 'items': []})
        write_json(directory / 'request.json', request.model_dump())
        try:
            run_script('media_probe.py', directory, 180)
        except (subprocess.SubprocessError, OSError):
            log.exception('Inspection worker failed')
        result = read_json(directory / 'status.json')
        if result['status'] in ('queued', 'running'):
            result.update(status='failed', error='Inspection timed out or the worker stopped. Try fewer links.')
        return result


@app.post('/api/download')
def download(request: Download):
    selections = request.selections or ([request.qualities] * len(request.urls) if request.qualities else [])
    if len(selections) != len(request.urls) or any(not q or not (q.audio or q.video) for q in selections):
        raise HTTPException(400, 'Select qualities for each link.')
    audio = list(dict.fromkeys(q for selection in selections for q in selection.audio))
    video = list(dict.fromkeys(q for selection in selections for q in selection.video))
    mode = 'both' if audio and video else 'audio' if audio else 'video'
    job_id = str(uuid4())
    total = sum(len(q.audio) + len(q.video) for q in selections)
    job = {'id': job_id, 'mode': mode, 'qualities': {'audio': audio, 'video': video},
           'status': 'queued', 'total': total, 'current': 0, 'progress': 0, 'files': []}
    with tempfile.TemporaryDirectory() as temp:
        directory = Path(temp)
        (directory / 'files').mkdir()
        write_json(directory / 'status.json', job)
        write_json(directory / 'request.json', {
            'urls': request.urls, 'selections': [q.model_dump() for q in selections]
        })
        try:
            run_script('media_worker.py', directory, 225)
        except (subprocess.SubprocessError, OSError):
            log.exception('Download worker failed or timed out')
        job = read_json(directory / 'status.json')
        if job['status'] in ('queued', 'running'):
            job.update(status='partial' if job['files'] else 'failed',
                       error='The export exceeded the time limit or stopped. Try fewer qualities or links.')
        try:
            prefix = f'jobs/{job_id}'
            for index, name in enumerate(job['files']):
                storage.save_file(f'{prefix}/files/{index}', directory / 'files' / name, 'application/octet-stream')
            if job.get('bundle'):
                storage.save_file(f'{prefix}/bundle.zip', directory / 'bundle.zip', 'application/zip')
            storage.save_job(job)
        except Exception:
            log.exception('Could not store export in Vercel Blob')
            raise HTTPException(503, 'Connect a private Vercel Blob store to save downloads.') from None
    return job


@app.get('/api/jobs/{job_id}')
def get_job(job_id: str):
    return load_job(job_id)


def file_response(pathname, name, content_type):
    return StreamingResponse(storage.stream_file(pathname), media_type=content_type, headers={
        'Content-Disposition': "attachment; filename*=UTF-8''" + quote(name, safe=''),
        'Cache-Control': 'no-store'
    })


@app.get('/api/jobs/{job_id}/files/{index}')
def get_file(job_id: str, index: int):
    job = load_job(job_id)
    if index < 0 or index >= len(job['files']):
        raise HTTPException(404, 'File not found.')
    return file_response(f'jobs/{job_id}/files/{index}', job['files'][index], 'application/octet-stream')


@app.get('/api/jobs/{job_id}/bundle')
def get_bundle(job_id: str):
    job = load_job(job_id)
    if not job.get('bundle'):
        raise HTTPException(404, 'ZIP not found.')
    return file_response(f'jobs/{job_id}/bundle.zip', 'media-desk-downloads.zip', 'application/zip')
