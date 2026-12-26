"""Test the Vercel API with a local silent clip and an in-memory Blob substitute."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

import imageio_ffmpeg
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'vercel-backend'))
import main
import storage


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class VercelApiTest(unittest.TestCase):
    def test_inspect_export_and_retrieve(self):
        objects = {}
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-hide_banner', '-loglevel', 'error',
                            '-f', 'lavfi', '-i', 'color=c=purple:s=64x64:d=1',
                            '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-shortest',
                            '-c:v', 'libx264', '-c:a', 'aac', '-y', str(root / 'sample.mp4')], check=True)
            server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=temp))
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            url = f'http://127.0.0.1:{server.server_port}/sample.mp4'

            def save_file(key, file, _):
                objects[key] = file.read_bytes()

            def save_job(job):
                objects[job['id']] = json.dumps(job)

            try:
                with patch.object(storage, 'save_file', save_file), \
                     patch.object(storage, 'save_job', save_job), \
                     patch.object(storage, 'read_job', lambda key: json.loads(objects[key])), \
                     patch.object(storage, 'stream_file', lambda key: iter([objects[key]])), \
                     TestClient(main.app) as client:
                    result = client.post('/api/inspect', json={'urls': [url]}).json()
                    self.assertEqual(result['status'], 'completed', result)
                    self.assertIn(64, result['items'][0]['qualities']['video'])
                    response = client.post('/api/download', json={
                        'urls': [url], 'selections': [{'audio': [128], 'video': [64]}]
                    })
                    self.assertEqual(response.status_code, 200, response.text)
                    job = response.json()
                    self.assertEqual(job['status'], 'completed', job)
                    self.assertEqual(len(job['files']), 2)
                    self.assertEqual(client.get(f"/api/jobs/{job['id']}").json()['id'], job['id'])
                    self.assertTrue(client.get(f"/api/jobs/{job['id']}/files/0").content)
                    self.assertTrue(client.get(f"/api/jobs/{job['id']}/bundle").content)
            finally:
                server.shutdown()
                server.server_close()


if __name__ == '__main__':
    unittest.main()
