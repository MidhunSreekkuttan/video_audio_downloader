"""Vercel Blob storage for completed exports and job manifests."""
import json
from vercel.blob import sync as blob


def save_file(pathname, file, content_type):
    size = file.stat().st_size
    if size < 8 * 1024 * 1024:
        with file.open('rb') as source:
            blob.put_blob(pathname, source.read(), access='private', content_type=content_type)
        return
    with blob.multipart_upload_blob(pathname, access='private', content_type=content_type) as upload:
        with file.open('rb') as source:
            while part := source.read(8 * 1024 * 1024):
                upload.upload_part(part)


def save_job(job):
    blob.put_blob(f"jobs/{job['id']}/status.json", json.dumps(job).encode(),
                  access='private', content_type='application/json')


def read_job(job_id):
    return json.loads(blob.get_blob(f'jobs/{job_id}/status.json', access='private').body)


def stream_file(pathname):
    with blob.stream_blob(pathname, access='private') as download:
        yield from download
